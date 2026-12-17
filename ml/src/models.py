from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import joblib
import lightgbm as lgb
import numpy as np
import optuna
import pandas as pd
import shap
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from config import MODELS_DIR
from src.features import get_all_feature_columns

optuna.logging.set_verbosity(optuna.logging.WARNING)

TARGET_COLS = ["lap_time_sec", "s1_sec", "s2_sec", "s3_sec"]
BASELINE_MAP = {
    "lap_time_sec": "circuit_baseline_lap_time_sec",
    "s1_sec": "circuit_baseline_s1_sec",
    "s2_sec": "circuit_baseline_s2_sec",
    "s3_sec": "circuit_baseline_s3_sec",
}


@dataclass
class SessionModelBundle:
    session_type: str
    models: dict[str, lgb.LGBMRegressor]
    ridge_models: dict[str, Any]
    lgb_weights: dict[str, float]
    feature_cols: list[str]
    cv_r2: dict[str, float]
    train_r2: dict[str, float]
    test_r2: dict[str, float]
    test_mae: dict[str, float]
    cv_mae: dict[str, float]


def _adaptive_lgb_params(n_races: int, strict: bool = False) -> dict[str, Any]:
    if strict:
        return {
            "n_estimators": 120,
            "learning_rate": 0.025,
            "max_depth": 2,
            "num_leaves": 4,
            "min_child_samples": 18,
            "subsample": 0.7,
            "subsample_freq": 1,
            "colsample_bytree": 0.55,
            "reg_alpha": 8.0,
            "reg_lambda": 30.0,
            "random_state": 42,
            "n_jobs": -1,
            "verbose": -1,
        }
    if n_races < 25:
        return {
            "n_estimators": 180,
            "learning_rate": 0.03,
            "max_depth": 3,
            "num_leaves": 7,
            "min_child_samples": 12,
            "subsample": 0.75,
            "subsample_freq": 1,
            "colsample_bytree": 0.65,
            "reg_alpha": 4.0,
            "reg_lambda": 15.0,
            "random_state": 42,
            "n_jobs": -1,
            "verbose": -1,
        }
    return {
        "n_estimators": 450,
        "learning_rate": 0.03,
        "max_depth": 4,
        "num_leaves": 15,
        "min_child_samples": 18,
        "subsample": 0.8,
        "subsample_freq": 1,
        "colsample_bytree": 0.7,
        "reg_alpha": 2.0,
        "reg_lambda": 10.0,
        "random_state": 42,
        "n_jobs": -1,
        "verbose": -1,
    }


ERA_STEP_COLS = {
    "ice_hp",
    "electric_kw",
    "electric_hp_equiv",
    "total_hp",
    "ice_electric_ratio",
    "mgu_h_enabled",
    "active_aero",
    "fuel_flow_limit_kg_hr",
    "min_car_weight_kg",
    "tyre_rim_inches",
    "power_x_ice_ratio",
    "power_x_total_hp",
    "downforce_x_weight",
    "pu_deficit_pct",
    "pu_efficiency_index",
    "pu_track_penalty",
    "fp_best_lap",
    "fp_best_s1",
    "fp_best_s2",
    "fp_best_s3",
    "circuit_baseline_lap_time_sec",
    "circuit_baseline_s1_sec",
    "circuit_baseline_s2_sec",
    "circuit_baseline_s3_sec",
}


class EraSafeRidge:
    """Ridge regressor that excludes step-change regulation columns and clips residuals to training bounds."""

    def __init__(self, alpha: float = 50.0, pad: float = 0.5) -> None:
        self.alpha = alpha
        self.pad = pad
        self.pipe = Pipeline(
            [
                ("imputer", SimpleImputer(strategy="median", keep_empty_features=True)),
                ("scaler", StandardScaler()),
                ("ridge", Ridge(alpha=alpha)),
            ]
        )
        self.cols_: list[str] | None = None
        self.clip_min_: float = -10.0
        self.clip_max_: float = 10.0

    def fit(self, X: pd.DataFrame, y: pd.Series | np.ndarray) -> "EraSafeRidge":
        cols = [c for c in X.columns if c not in ERA_STEP_COLS]
        self.cols_ = cols if cols else list(X.columns)
        y_arr = np.asarray(y, dtype=float)
        self.clip_min_ = float(np.nanmin(y_arr) - self.pad)
        self.clip_max_ = float(np.nanmax(y_arr) + self.pad)
        self.pipe.fit(X[self.cols_], y_arr)
        return self

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        cols = self.cols_ if self.cols_ is not None else list(X.columns)
        preds = self.pipe.predict(X[cols])
        return np.clip(preds, self.clip_min_, self.clip_max_)


def _make_ridge_pipeline() -> EraSafeRidge:
    return EraSafeRidge(alpha=50.0, pad=0.5)


def _fit_lgb_with_es(
    model: lgb.LGBMRegressor,
    X_tr: pd.DataFrame,
    y_tr: pd.Series,
    X_va: pd.DataFrame,
    y_va: pd.Series,
    sample_weight: np.ndarray,
) -> None:
    try:
        model.fit(
            X_tr,
            y_tr,
            sample_weight=sample_weight,
            eval_X=X_va,
            eval_y=y_va,
            callbacks=[lgb.early_stopping(35, verbose=False)],
        )
    except TypeError:
        model.fit(
            X_tr,
            y_tr,
            sample_weight=sample_weight,
            eval_set=[(X_va, y_va)],
            callbacks=[lgb.early_stopping(35, verbose=False)],
        )


def _compute_sample_weights(df: pd.DataFrame) -> np.ndarray:
    if "has_fp_data" in df.columns:
        return np.where(df["has_fp_data"].fillna(0.0) > 0.5, 1.5, 1.0)
    return np.ones(len(df), dtype=float)


def _chronological_folds(
    groups: pd.Series,
    ordered_unique_groups: list[str],
    max_splits: int = 5,
) -> list[tuple[np.ndarray, np.ndarray]]:
    """Expanding chronological race folds: training races always precede validation races."""
    n_races = len(ordered_unique_groups)
    if n_races < 3:
        return []
    n_chunks = min(max_splits + 1, n_races)
    chunks = [list(c) for c in np.array_split(ordered_unique_groups, n_chunks) if len(c) > 0]
    if len(chunks) < 2:
        return []
    folds: list[tuple[np.ndarray, np.ndarray]] = []
    tr_groups: list[str] = list(chunks[0])
    for va_chunk in chunks[1:]:
        tr_idx = np.where(groups.isin(tr_groups).values)[0]
        va_idx = np.where(groups.isin(va_chunk).values)[0]
        if len(tr_idx) > 0 and len(va_idx) > 0:
            folds.append((tr_idx, va_idx))
        tr_groups.extend(va_chunk)
    return folds


def _internal_es_split(
    groups_sub: pd.Series,
    val_frac: float = 0.15,
) -> tuple[np.ndarray, np.ndarray]:
    """Split off the latest races inside a training fold for early stopping (never using val/test)."""
    ordered_sub = list(dict.fromkeys(groups_sub.tolist()))
    if len(ordered_sub) < 3:
        all_idx = np.arange(len(groups_sub))
        return all_idx, np.array([], dtype=int)
    n_va = max(1, int(round(len(ordered_sub) * val_frac)))
    va_groups = set(ordered_sub[-n_va:])
    va_mask = groups_sub.isin(va_groups).values
    tr_idx = np.where(~va_mask)[0]
    va_idx = np.where(va_mask)[0]
    if len(tr_idx) == 0 or len(va_idx) == 0:
        all_idx = np.arange(len(groups_sub))
        return all_idx, np.array([], dtype=int)
    return tr_idx, va_idx


def _fit_lgb_leakfree(
    params: dict[str, Any],
    X_tr: pd.DataFrame,
    y_tr: pd.Series,
    groups_tr: pd.Series,
    weights_tr: np.ndarray,
) -> lgb.LGBMRegressor:
    """Determine early-stopping iteration on an internal training tail, then refit on all X_tr."""
    es_tr, es_va = _internal_es_split(groups_tr)
    if len(es_va) >= 30 and len(es_tr) >= 60:
        probe = lgb.LGBMRegressor(**params)
        _fit_lgb_with_es(
            probe,
            X_tr.iloc[es_tr],
            y_tr.iloc[es_tr],
            X_tr.iloc[es_va],
            y_tr.iloc[es_va],
            weights_tr[es_tr],
        )
        best_n = max(60, int(getattr(probe, "best_iteration_", None) or params.get("n_estimators", 180)))
        refit_params = dict(params)
        refit_params["n_estimators"] = best_n
        model = lgb.LGBMRegressor(**refit_params)
    else:
        model = lgb.LGBMRegressor(**params)
    model.fit(X_tr, y_tr, sample_weight=weights_tr)
    return model


def _tune_params(
    X: pd.DataFrame,
    y_res: pd.Series,
    groups: pd.Series,
    sample_weight: np.ndarray,
    n_trials: int = 20,
) -> dict[str, Any]:
    ordered_groups = list(dict.fromkeys(groups.tolist()))
    n_races = len(ordered_groups)
    folds = _chronological_folds(groups, ordered_groups, max_splits=5)
    if not folds:
        return _adaptive_lgb_params(n_races)

    def objective(trial: optuna.Trial) -> float:
        params = {
            "n_estimators": trial.suggest_int("n_estimators", 120, 600),
            "learning_rate": trial.suggest_float("learning_rate", 0.015, 0.06, log=True),
            "max_depth": trial.suggest_int("max_depth", 2, 5),
            "num_leaves": trial.suggest_int("num_leaves", 5, 24),
            "min_child_samples": trial.suggest_int("min_child_samples", 10, 35),
            "subsample": trial.suggest_float("subsample", 0.65, 0.9),
            "subsample_freq": 1,
            "colsample_bytree": trial.suggest_float("colsample_bytree", 0.5, 0.85),
            "reg_alpha": trial.suggest_float("reg_alpha", 1.0, 15.0, log=True),
            "reg_lambda": trial.suggest_float("reg_lambda", 2.0, 30.0, log=True),
            "random_state": 42,
            "n_jobs": -1,
            "verbose": -1,
        }
        maes = []
        for tr_idx, va_idx in folds:
            model = _fit_lgb_leakfree(
                params,
                X.iloc[tr_idx],
                y_res.iloc[tr_idx],
                groups.iloc[tr_idx],
                sample_weight[tr_idx],
            )
            preds = model.predict(X.iloc[va_idx])
            maes.append(mean_absolute_error(y_res.iloc[va_idx], preds))
        return float(np.mean(maes))

    study = optuna.create_study(direction="minimize")
    study.optimize(objective, n_trials=n_trials)
    best = _adaptive_lgb_params(n_races)
    best.update(study.best_params)
    return best


def _eval_and_fit_target(
    X: pd.DataFrame,
    y: pd.Series,
    baseline: pd.Series,
    groups: pd.Series,
    weights: np.ndarray,
    params: dict[str, Any],
    lgb_weight: float,
    ordered_unique_groups: list[str],
) -> tuple[lgb.LGBMRegressor, Any, float, float, float, float, float]:
    y_res = y - baseline
    n_races = len(ordered_unique_groups)

    # 1. Expanding chronological CV across races (strictly past -> future, no val leakage into ES)
    folds = _chronological_folds(groups, ordered_unique_groups, max_splits=5)
    if folds:
        oof_res = np.zeros(len(X))
        oof_mask = np.zeros(len(X), dtype=bool)
        for tr_idx, va_idx in folds:
            m = _fit_lgb_leakfree(params, X.iloc[tr_idx], y_res.iloc[tr_idx], groups.iloc[tr_idx], weights[tr_idx])
            r_m = _make_ridge_pipeline()
            r_m.fit(X.iloc[tr_idx], y_res.iloc[tr_idx])
            oof_res[va_idx] = lgb_weight * m.predict(X.iloc[va_idx]) + (1.0 - lgb_weight) * r_m.predict(X.iloc[va_idx])
            oof_mask[va_idx] = True
        oof_abs = baseline.values[oof_mask] + oof_res[oof_mask]
        cv_r2_val = round(float(r2_score(y.iloc[oof_mask], oof_abs)), 4)
        cv_mae_val = round(float(mean_absolute_error(y.iloc[oof_mask], oof_abs)), 4)
    else:
        cv_r2_val = np.nan
        cv_mae_val = np.nan

    # 2. Chronological holdout Test R² (latest 20% of races, never touched by ES or tuning)
    if n_races >= 5:
        n_test_races = max(1, int(round(n_races * 0.2)))
        test_groups = set(ordered_unique_groups[-n_test_races:])
        te_mask = groups.isin(test_groups).values
        tr_mask = ~te_mask
        m_te = _fit_lgb_leakfree(params, X.iloc[tr_mask], y_res.iloc[tr_mask], groups.iloc[tr_mask], weights[tr_mask])
        r_te = _make_ridge_pipeline()
        r_te.fit(X.iloc[tr_mask], y_res.iloc[tr_mask])
        te_pred_abs = baseline.values[te_mask] + (
            lgb_weight * m_te.predict(X.iloc[te_mask]) + (1.0 - lgb_weight) * r_te.predict(X.iloc[te_mask])
        )
        test_r2_val = round(float(r2_score(y.iloc[te_mask], te_pred_abs)), 4)
        test_mae_val = round(float(mean_absolute_error(y.iloc[te_mask], te_pred_abs)), 4)
    else:
        test_r2_val = cv_r2_val
        test_mae_val = cv_mae_val

    # 3. Final production fit on 100% of cached data
    final_model = lgb.LGBMRegressor(**params)
    final_model.fit(X, y_res, sample_weight=weights)
    final_ridge = _make_ridge_pipeline()
    final_ridge.fit(X, y_res)

    in_sample_abs = baseline.values + (
        lgb_weight * final_model.predict(X) + (1.0 - lgb_weight) * final_ridge.predict(X)
    )
    train_r2_val = round(float(r2_score(y, in_sample_abs)), 4)
    return final_model, final_ridge, cv_r2_val, train_r2_val, test_r2_val, test_mae_val, cv_mae_val


def train_session_bundle(
    df: pd.DataFrame,
    session_type: str,
    tune: bool = False,
) -> SessionModelBundle:
    """Train residual LightGBM + Ridge ensemble with Test R2 evaluation and overfitting guard."""
    if session_type in ("SQ", "S"):
        # Pool SQ with Q (or S with R) when fewer than 3 Sprint weekends are cached so models never underfit
        base_type = "Q" if session_type == "SQ" else "R"
        sub_exact = df[df["session_type"] == session_type].dropna(subset=TARGET_COLS)
        if sub_exact["round_number"].nunique() < 3:
            sub = df[df["session_type"].isin([session_type, base_type])].dropna(subset=TARGET_COLS).copy()
        else:
            sub = sub_exact.copy()
    else:
        sub = df[df["session_type"] == session_type].dropna(subset=TARGET_COLS).copy()

    if sub.empty:
        raise ValueError(f"No training rows available for session_type={session_type}")

    sub.sort_values(["year", "round_number"], inplace=True)
    avail_cols = [c for c in get_all_feature_columns(sub) if c in sub.columns and sub[c].notna().any()]
    X = sub[avail_cols].astype(float)
    groups = sub["year"].astype(str) + "_" + sub["round_number"].astype(str).str.zfill(2)
    ordered_unique_groups = list(dict.fromkeys(groups.tolist()))
    n_races = len(ordered_unique_groups)
    weights = _compute_sample_weights(sub)

    models: dict[str, lgb.LGBMRegressor] = {}
    ridge_models: dict[str, Any] = {}
    cv_r2: dict[str, float] = {}
    train_r2: dict[str, float] = {}
    test_r2: dict[str, float] = {}
    test_mae: dict[str, float] = {}
    cv_mae: dict[str, float] = {}
    lgb_weights: dict[str, float] = {}

    for target in TARGET_COLS:
        base_col = BASELINE_MAP[target]
        baseline = sub[base_col].astype(float)
        y = sub[target].astype(float)

        if tune and target == "lap_time_sec":
            if n_races >= 5:
                n_test_races = max(1, int(round(n_races * 0.2)))
                tr_tune_mask = ~groups.isin(set(ordered_unique_groups[-n_test_races:])).values
                params = _tune_params(
                    X.iloc[tr_tune_mask],
                    (y - baseline).iloc[tr_tune_mask],
                    groups.iloc[tr_tune_mask],
                    weights[tr_tune_mask],
                )
            else:
                params = _tune_params(X, y - baseline, groups, weights)
        else:
            params = _adaptive_lgb_params(n_races, strict=False)
        target_lgb_w = 0.85
        m, r_m, c_r2, t_r2, te_r2, te_mae, c_mae = _eval_and_fit_target(
            X, y, baseline, groups, weights, params, lgb_weight=target_lgb_w, ordered_unique_groups=ordered_unique_groups
        )
        if pd.notna(c_r2) and (t_r2 - c_r2) > 0.12:
            strict_params = _adaptive_lgb_params(n_races, strict=True)
            m_s, r_s, c_r2_s, t_r2_s, te_r2_s, te_mae_s, c_mae_s = _eval_and_fit_target(
                X, y, baseline, groups, weights, strict_params, lgb_weight=0.7, ordered_unique_groups=ordered_unique_groups
            )
            if c_r2_s >= c_r2:
                m, r_m, c_r2, t_r2, te_r2, te_mae, c_mae = m_s, r_s, c_r2_s, t_r2_s, te_r2_s, te_mae_s, c_mae_s
                target_lgb_w = 0.7
        lgb_weights[target] = target_lgb_w

        models[target] = m
        ridge_models[target] = r_m
        cv_r2[target] = c_r2
        train_r2[target] = t_r2
        test_r2[target] = te_r2
        test_mae[target] = te_mae
        cv_mae[target] = c_mae

    bundle = SessionModelBundle(
        session_type=session_type,
        models=models,
        ridge_models=ridge_models,
        lgb_weights=lgb_weights,
        feature_cols=avail_cols,
        cv_r2=cv_r2,
        train_r2=train_r2,
        test_r2=test_r2,
        test_mae=test_mae,
        cv_mae=cv_mae,
    )
    joblib.dump(bundle, MODELS_DIR / f"model_{session_type}.joblib")
    return bundle


def predict_with_reconciliation(
    bundle: SessionModelBundle,
    X_pred: pd.DataFrame,
) -> pd.DataFrame:
    X = X_pred[bundle.feature_cols].astype(float)
    weights_map = getattr(bundle, "lgb_weights", None)
    fallback_w = getattr(bundle, "lgb_weight", 0.7)

    def _pred_abs(target: str) -> np.ndarray:
        w = weights_map.get(target, fallback_w) if isinstance(weights_map, dict) else fallback_w
        base = X_pred[BASELINE_MAP[target]].astype(float).values
        res = w * bundle.models[target].predict(X) + (1.0 - w) * bundle.ridge_models[target].predict(X)
        return base + res

    lap_pred = _pred_abs("lap_time_sec")
    s1_pred = _pred_abs("s1_sec")
    s2_pred = _pred_abs("s2_sec")
    s3_pred = _pred_abs("s3_sec")

    sector_sum = s1_pred + s2_pred + s3_pred
    scale = lap_pred / np.clip(sector_sum, 1e-3, None)

    return pd.DataFrame(
        {
            "pred_lap_sec": lap_pred,
            "pred_s1_sec": s1_pred * scale,
            "pred_s2_sec": s2_pred * scale,
            "pred_s3_sec": s3_pred * scale,
        },
        index=X_pred.index,
    )


def explain_top_driver(
    bundle: SessionModelBundle,
    row_X: pd.DataFrame,
    top_k: int = 5,
) -> list[tuple[str, float]]:
    try:
        explainer = shap.TreeExplainer(bundle.models["lap_time_sec"])
        shap_vals = explainer.shap_values(row_X[bundle.feature_cols].astype(float))
        if shap_vals is None or len(shap_vals) == 0:
            return []
        vals = shap_vals[0]
        pairs = sorted(
            zip(bundle.feature_cols, vals),
            key=lambda x: abs(x[1]),
            reverse=True,
        )
        return [(name, round(float(val), 4)) for name, val in pairs[:top_k]]
    except Exception:
        return []
