from __future__ import annotations

import argparse
import json
import math
import sys
import threading
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from config import MODELS_DIR, PROCESSED_DIR  # noqa: E402
from src.features import build_feature_dataset, canonical_team_name  # noqa: E402
from src.ingestion import get_season_schedule, get_season_schedule_with_meta, is_sprint_format  # noqa: E402
from src.models import explain_top_driver, predict_with_reconciliation, train_session_bundle  # noqa: E402
from src.predictor import (  # noqa: E402
    _softmax_probs,
    build_inference_grid,
    compute_car_performance_summary,
    compute_top_performance_drivers,
    format_lap_time,
    get_driver_circuit_history,
    refresh_weekend_sessions,
)

# ---------------------------------------------------------------------------
# Lazy in-memory cache for fast FastAPI responses
# ---------------------------------------------------------------------------
_CACHE: dict[str, Any] = {
    "raw_laps": None,
    "featured": None,
    "bundles": {},
    "schedules": {},
    "sync_attempted": set(),
    "sync_lock": threading.Lock(),
}


def _trigger_background_sync(year: int, round_number: int, is_sprint: bool) -> None:
    key = (int(year), int(round_number))
    if key in _CACHE["sync_attempted"]:
        return
    _CACHE["sync_attempted"].add(key)

    def _worker() -> None:
        try:
            with _CACHE["sync_lock"]:
                raw_laps, _ = _load_laps_and_features()
                updated_laps, _ = refresh_weekend_sessions(
                    int(year), int(round_number), raw_laps, is_sprint=is_sprint
                )
                if len(updated_laps) > len(raw_laps):
                    new_featured = build_feature_dataset(updated_laps)
                    _CACHE["raw_laps"] = updated_laps
                    _CACHE["featured"] = new_featured
                    if not new_featured.empty:
                        target_codes = ["SQ", "S", "Q", "R"] if is_sprint else ["Q", "R"]
                        for code in target_codes:
                            _CACHE["bundles"][code] = train_session_bundle(new_featured, code, tune=False)
        except Exception:
            pass

    threading.Thread(target=_worker, daemon=True).start()


def _safe_float(val: Any, default: float | None = None) -> float | None:
    if val is None:
        return default
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return f
    except Exception:
        return default


def _team_id_slug(team_name: str) -> str:
    s = canonical_team_name(team_name).lower()
    if "mclaren" in s:
        return "mclaren"
    if "ferrari" in s:
        return "ferrari"
    if "red bull" in s and "racing bulls" not in s:
        return "red-bull-racing"
    if "racing bulls" in s or "rb" == s or "vcarb" in s:
        return "racing-bulls"
    if "mercedes" in s:
        return "mercedes"
    if "aston" in s:
        return "aston-martin"
    if "williams" in s:
        return "williams"
    if "alpine" in s:
        return "alpine"
    if "haas" in s:
        return "haas"
    if "audi" in s or "sauber" in s or "kick" in s:
        return "audi"
    if "cadillac" in s:
        return "cadillac"
    return s.replace(" ", "-")


def _load_laps_and_features() -> tuple[pd.DataFrame, pd.DataFrame]:
    if _CACHE["raw_laps"] is None or _CACHE["featured"] is None:
        laps_path = PROCESSED_DIR / "sessions_laps.parquet"
        if not laps_path.exists():
            raise FileNotFoundError(f"Missing processed telemetry at {laps_path}")
        raw_laps = pd.read_parquet(laps_path)
        featured = build_feature_dataset(raw_laps)
        _CACHE["raw_laps"] = raw_laps
        _CACHE["featured"] = featured
    return _CACHE["raw_laps"], _CACHE["featured"]


def _load_bundle(code: str):
    if code not in _CACHE["bundles"]:
        model_path = MODELS_DIR / f"model_{code}.joblib"
        if not model_path.exists():
            raise FileNotFoundError(f"Missing trained model at {model_path}")
        _CACHE["bundles"][code] = joblib.load(model_path)
    return _CACHE["bundles"][code]


def get_schedule_json(year: int) -> dict[str, Any]:
    cached = _CACHE["schedules"].get(year)
    now = time.time()
    if cached is not None and (now - cached.get("_ts", 0)) < 3600:
        return cached["data"]

    sched, meta = get_season_schedule_with_meta(int(year))
    announced = bool(meta.get("calendar_announced", False))
    races = []
    for _, row in sched.iterrows():
        rnd = int(row["RoundNumber"])
        if rnd <= 0:
            continue
        fmt = str(row.get("EventFormat", "conventional"))
        races.append(
            {
                "round": rnd,
                "name": str(row["EventName"]),
                "location": str(row["Location"]),
                "country": str(row["Country"]),
                "date": str(row["EventDate"])[:10] if announced else None,
                "isSprint": bool(is_sprint_format(fmt)),
                "format": "SPRINT" if is_sprint_format(fmt) else "NORMAL",
            }
        )
    data = {
        "year": int(year),
        "calendarAnnounced": announced,
        "referenceYear": meta.get("reference_year"),
        "races": races,
    }
    _CACHE["schedules"][year] = {"_ts": now, "data": data}
    return data


def predict_gp_json(
    year: int,
    round_number: int,
    weather_override: dict[str, float] | None = None,
) -> dict[str, Any]:
    sched = get_season_schedule(int(year))
    matches = sched[sched["RoundNumber"] == int(round_number)]
    if matches.empty:
        raise ValueError(f"Round {round_number} not found in {year} schedule.")
    match = matches.iloc[0]

    gp_name = str(match.get("EventName") or f"Round {round_number} Grand Prix")
    location = str(match.get("Location") or "")
    country = str(match.get("Country") or "")
    raw_event_date = match.get("EventDate")
    event_date = (
        str(raw_event_date)[:10]
        if raw_event_date is not None and pd.notna(raw_event_date)
        else f"{year}-06-01"
    )
    sprint = bool(is_sprint_format(match.get("EventFormat", "conventional")))

    raw_laps, featured = _load_laps_and_features()
    target_codes = ["SQ", "S", "Q", "R"] if sprint else ["Q", "R"]

    # Trigger non-blocking background sync if the event date is past/imminent so /predict never times out
    current_yr = pd.Timestamp.utcnow().year
    today_plus_3 = (pd.Timestamp.utcnow() + pd.Timedelta(days=3)).strftime("%Y-%m-%d")
    if int(year) <= current_yr and event_date and event_date not in ("NaT", "None") and event_date <= today_plus_3:
        _trigger_background_sync(int(year), int(round_number), sprint)

    bundles = {code: _load_bundle(code) for code in target_codes}

    grids: dict[str, pd.DataFrame] = {}
    meta: dict[str, Any] = {}
    for idx, code in enumerate(target_codes):
        grid_df, m = build_inference_grid(
            raw_laps,
            featured,
            int(year),
            int(round_number),
            gp_name,
            location,
            country,
            event_date,
            code,
            is_sprint=sprint,
            allow_manual_weather=False,
        )
        if idx == 0:
            meta = m
        else:
            for k in ("air_temp", "track_temp", "humidity", "wind_speed", "rainfall"):
                grid_df[k] = grids[target_codes[0]][k].iloc[0]
            grid_df["track_temp_delta"] = grid_df["track_temp"] - grid_df["air_temp"]

        if weather_override is not None:
            for k in ("air_temp", "track_temp", "humidity", "wind_speed", "rainfall"):
                if k in weather_override and weather_override[k] is not None:
                    grid_df[k] = float(weather_override[k])
            grid_df["track_temp_delta"] = grid_df["track_temp"] - grid_df["air_temp"]
            grid_df["air_density_proxy"] = np.exp(-grid_df["altitude_m"] / 8400.0) * (
                288.15 / (273.15 + grid_df["air_temp"].clip(-10, 60))
            )
            grid_df["aero_x_density"] = grid_df["downforce_sensitivity"] * grid_df["air_density_proxy"]
            hardest_c = float(m["circuit"].get("hardest_c_number", 2.0))
            grid_df["pirelli_c_rating"] = np.where(grid_df["rainfall"] > 0, 6.0, hardest_c + 2.0)

        grids[code] = grid_df

    if weather_override is not None:
        for k in ("air_temp", "track_temp", "humidity", "wind_speed", "rainfall"):
            if k in weather_override and weather_override[k] is not None:
                meta["weather"][k] = float(weather_override[k])
        meta["weather"]["weather_source"] = "manual_input"

    preds_by_session: dict[str, pd.DataFrame] = {}
    for sess_code, grid_df in grids.items():
        df_p = pd.concat(
            [
                grid_df[["driver", "team"]],
                predict_with_reconciliation(bundles[sess_code], grid_df),
            ],
            axis=1,
        )
        df_p.sort_values("pred_lap_sec", inplace=True)
        df_p["prob_pct"] = _softmax_probs(df_p["pred_lap_sec"].values) * 100.0
        preds_by_session[sess_code] = df_p

    q_grid = grids["Q"]
    q_preds = preds_by_session["Q"]
    r_preds = preds_by_session["R"]

    # Best suitable team
    team_scores = (
        q_preds.groupby("team", as_index=False)["pred_lap_sec"]
        .min()
        .sort_values("pred_lap_sec")
        .reset_index(drop=True)
    )
    best_car = str(team_scores.iloc[0]["team"])
    total_teams = len(team_scores)

    season_car_rank = None
    season_year_ref = None
    if not featured.empty:
        latest_yr = int(featured["year"].max())
        season_year_ref = latest_yr
        per_race_best = (
            featured[(featured["year"] == latest_yr) & (featured["session_type"] == "Q")]
            .groupby(["round_number", "team"], as_index=False)["pct_off_session_best"]
            .min()
        )
        season_pace = (
            per_race_best.groupby("team", as_index=False)["pct_off_session_best"]
            .mean()
            .sort_values("pct_off_session_best")
            .reset_index(drop=True)
        )
        if not season_pace.empty and best_car in season_pace["team"].values:
            season_car_rank = int(season_pace[season_pace["team"] == best_car].index[0]) + 1

    # Extract car strengths for best_car from telemetry summary
    best_car_strengths: list[str] = []
    best_car_pu = "Unknown"
    perf_yr = int(year)
    perf_summary = compute_car_performance_summary(raw_laps, perf_yr)
    if perf_summary.empty and not raw_laps.empty:
        perf_summary = compute_car_performance_summary(raw_laps, int(raw_laps["year"].max()))
    if not perf_summary.empty:
        best_canon = canonical_team_name(best_car)
        matched_team = perf_summary[perf_summary["team_canonical"] == best_canon]
        if not matched_team.empty:
            t_row = matched_team.iloc[0]
            best_car_pu = str(t_row["pu_manufacturer"])
            best_car_strengths = [
                s.strip()
                for s in str(t_row["strengths"]).split(",")
                if s.strip() and s.strip() != "N/A"
            ]

    # Best suitable driver
    drv_suit = q_grid[["driver", "team", "driver_track_hist_pct", "driver_vs_teammate_fp_delta"]].copy()
    drv_suit = drv_suit.merge(q_preds[["driver", "pred_lap_sec"]], on="driver")
    drv_suit["suit_score"] = (
        drv_suit["pred_lap_sec"]
        + drv_suit["driver_track_hist_pct"].fillna(0.5) * 0.3
        + drv_suit["driver_vs_teammate_fp_delta"].fillna(0.0) * 0.5
    )
    drv_suit.sort_values("suit_score", inplace=True)
    best_driver_row = drv_suit.iloc[0]
    best_driver = str(best_driver_row["driver"])
    best_driver_team = str(best_driver_row["team"])

    # Driver prior circuit history
    drv_hist_df = get_driver_circuit_history(featured, best_driver, meta["circuit_key"], int(year), int(round_number))
    driver_history = []
    for _, hrow in drv_hist_df.head(6).iterrows():
        driver_history.append(
            {
                "year": int(hrow["year"]),
                "session": str(hrow["session_type"]),
                "team": str(hrow["team"]),
                "teamId": _team_id_slug(str(hrow["team"])),
                "carRank": int(hrow["car_rank"]),
                "totalCars": int(hrow["total_cars"]),
                "lapTime": format_lap_time(float(hrow["lap_time_sec"])),
                "gapPct": round(float(hrow["pct_off_session_best"]), 2),
            }
        )

    # Standout performance drivers
    perf_top2_df = compute_top_performance_drivers(q_grid, top_n=2)
    standout_drivers = []
    for rank, (_, prow) in enumerate(perf_top2_df.iterrows(), start=1):
        standout_drivers.append(
            {
                "rank": rank,
                "driver": str(prow["driver"]),
                "team": str(prow["team"]),
                "teamId": _team_id_slug(str(prow["team"])),
                "puDeficitPct": round(float(prow["pu_deficit_pct"]), 1),
                "teammateFpGap": _safe_float(prow["driver_vs_teammate_fp_delta"]),
                "trackHistGap": _safe_float(prow["driver_track_hist_pct"]),
            }
        )

    # Format session predictions (Top 3 + full grid)
    sessions_out: dict[str, Any] = {}
    for sess_code in target_codes:
        df_out = preds_by_session[sess_code]
        bundle = bundles[sess_code]
        grid_df = grids[sess_code]

        top_idx = df_out.index[0]
        shap_raw = explain_top_driver(bundle, grid_df.loc[[top_idx]], top_k=4)
        shap_factors = [
            {"feature": str(name), "impactSec": round(float(val), 3)}
            for name, val in shap_raw
        ]

        top3 = []
        for rank, (_, row) in enumerate(df_out.head(3).iterrows(), start=1):
            top3.append(
                {
                    "rank": rank,
                    "code": str(row["driver"]),
                    "team": str(row["team"]),
                    "teamId": _team_id_slug(str(row["team"])),
                    "lapTime": format_lap_time(float(row["pred_lap_sec"])),
                    "lapSec": round(float(row["pred_lap_sec"]), 3),
                    "s1Sec": round(float(row["pred_s1_sec"]), 3),
                    "s2Sec": round(float(row["pred_s2_sec"]), 3),
                    "s3Sec": round(float(row["pred_s3_sec"]), 3),
                    "winProbPct": round(float(row["prob_pct"]), 1),
                }
            )

        sessions_out[sess_code] = {
            "top3": top3,
            "shapDrivers": shap_factors,
            "testR2": _safe_float(bundle.test_r2.get("lap_time_sec")),
            "cvR2": _safe_float(bundle.cv_r2.get("lap_time_sec")),
            "testMae": _safe_float(bundle.test_mae.get("lap_time_sec")),
        }

    # Overall Win Probability Top 3 (blended Race + Qualifying pace probability)
    r_prob_map = {str(r["driver"]): float(r["prob_pct"]) for _, r in r_preds.iterrows()}
    q_prob_map = {str(r["driver"]): float(r["prob_pct"]) for _, r in q_preds.iterrows()}
    overall_rows = []
    for _, row in r_preds.iterrows():
        code = str(row["driver"])
        team = str(row["team"])
        blended = 0.65 * r_prob_map.get(code, 0.0) + 0.35 * q_prob_map.get(code, 0.0)
        overall_rows.append(
            {
                "code": code,
                "team": team,
                "teamId": _team_id_slug(team),
                "winProbPct": round(blended, 1),
                "raceLapTime": format_lap_time(float(row["pred_lap_sec"])),
                "qualiLapTime": format_lap_time(
                    float(q_preds[q_preds["driver"] == code]["pred_lap_sec"].iloc[0])
                )
                if not q_preds[q_preds["driver"] == code].empty
                else "N/A",
                "s1Sec": round(float(row["pred_s1_sec"]), 3),
                "s2Sec": round(float(row["pred_s2_sec"]), 3),
                "s3Sec": round(float(row["pred_s3_sec"]), 3),
            }
        )
    overall_rows.sort(key=lambda x: x["winProbPct"], reverse=True)
    for i, item in enumerate(overall_rows[:3], start=1):
        item["rank"] = i

    w = meta["weather"]
    c = meta["circuit"]

    return {
        "year": int(year),
        "round": int(round_number),
        "gpName": gp_name,
        "location": location,
        "country": country,
        "eventDate": event_date,
        "isSprint": sprint,
        "hasFp": bool(meta.get("has_fp", False)),
        "weather": {
            "source": str(w.get("weather_source", "Historical")),
            "available": str(w.get("weather_source", "")) != "default_fallback",
            "isCustom": weather_override is not None,
            "airTemp": round(float(w["air_temp"]), 1),
            "trackTemp": round(float(w["track_temp"]), 1),
            "humidity": round(float(w["humidity"]), 0),
            "windSpeed": round(float(w["wind_speed"]), 1),
            "rainfall": bool(float(w["rainfall"]) > 0.5),
        },
        "circuit": {
            "powerSensitivity": round(float(c["power_sensitivity"]), 2),
            "downforceSensitivity": round(float(c["downforce_sensitivity"]), 2),
            "altitudeM": round(float(c["altitude_m"]), 0),
        },
        "bestTeam": {
            "name": best_car,
            "teamId": _team_id_slug(best_car),
            "trackRank": 1,
            "totalTeams": total_teams,
            "seasonRank": season_car_rank,
            "seasonYearRef": season_year_ref,
            "puManufacturer": best_car_pu,
            "strengths": best_car_strengths,
        },
        "bestDriver": {
            "code": best_driver,
            "team": best_driver_team,
            "teamId": _team_id_slug(best_driver_team),
            "history": driver_history,
        },
        "standoutDrivers": standout_drivers,
        "top3Overall": overall_rows[:3],
        "sessions": sessions_out,
    }


def get_performance_json(year: int) -> dict[str, Any]:
    raw_laps, _ = _load_laps_and_features()

    # Trigger non-blocking background sync for the latest completed round if needed
    current_yr = pd.Timestamp.utcnow().year
    if int(year) <= current_yr:
        try:
            sched, meta = get_season_schedule_with_meta(int(year))
            if meta.get("calendar_announced") and not sched.empty:
                today_str = pd.Timestamp.utcnow().strftime("%Y-%m-%d")
                valid = sched[sched["RoundNumber"] > 0]
                past = valid[valid["EventDate"].astype(str).str[:10] <= today_str]
                if not past.empty:
                    latest_row = past.iloc[-1]
                    rnd = int(latest_row["RoundNumber"])
                    sprint = bool(is_sprint_format(latest_row.get("EventFormat", "conventional")))
                    _trigger_background_sync(int(year), rnd, sprint)
        except Exception:
            pass

    summary = compute_car_performance_summary(raw_laps, int(year))
    if summary.empty:
        return {"year": int(year), "teams": [], "availableYears": sorted(int(y) for y in raw_laps["year"].unique())}

    rows = []
    for _, r in summary.iterrows():
        team_name = str(r["team"])
        rows.append(
            {
                "rank": int(r["rank"]),
                "team": team_name,
                "teamId": _team_id_slug(team_name),
                "races": int(r["races"]),
                "paceGapPct": round(float(r["pct_off_best"]), 2),
                "slowDeltaKmh": _safe_float(r["slow_delta"]),
                "medDeltaKmh": _safe_float(r["med_delta"]),
                "highDeltaKmh": _safe_float(r["high_delta"]),
                "straightDeltaKmh": _safe_float(r["straight_delta"]),
                "puManufacturer": str(r["pu_manufacturer"]),
                "puDeficitPct": round(float(r["pu_deficit_pct"]), 1),
                "strengths": [s.strip() for s in str(r["strengths"]).split(",") if s.strip() and s.strip() != "N/A"],
                "weaknesses": [w.strip() for w in str(r["weaknesses"]).split(",") if w.strip() and w.strip() != "N/A"],
            }
        )

    return {
        "year": int(year),
        "availableYears": sorted(int(y) for y in raw_laps["year"].unique()),
        "teams": rows,
    }


def sync_and_retrain_json(year: int, round_number: int | None = None) -> dict[str, Any]:
    """Fetch newly completed sessions for a GP, append to parquet, and retrain ensembles."""
    raw_laps, _ = _load_laps_and_features()
    sched = get_season_schedule(int(year))

    if round_number is None:
        # Pick the most recent event up to today (or round 1)
        today_str = pd.Timestamp.utcnow().strftime("%Y-%m-%d")
        valid = sched[sched["RoundNumber"] > 0].copy()
        past = valid[valid["EventDate"].astype(str).str[:10] <= today_str]
        target_row = past.iloc[-1] if not past.empty else valid.iloc[0]
        round_number = int(target_row["RoundNumber"])
    else:
        matches = sched[sched["RoundNumber"] == int(round_number)]
        if matches.empty:
            raise ValueError(f"Round {round_number} not found in {year} schedule.")
        target_row = matches.iloc[0]

    sprint = bool(is_sprint_format(target_row.get("EventFormat", "conventional")))
    updated_laps, completed_sessions = refresh_weekend_sessions(
        int(year), int(round_number), raw_laps, is_sprint=sprint
    )

    retrained: list[str] = []
    if len(updated_laps) > len(raw_laps) or not _CACHE["bundles"]:
        featured = build_feature_dataset(updated_laps)
        _CACHE["raw_laps"] = updated_laps
        _CACHE["featured"] = featured
        if not featured.empty:
            target_codes = ["SQ", "S", "Q", "R"] if sprint else ["Q", "R"]
            for code in target_codes:
                _CACHE["bundles"][code] = train_session_bundle(featured, code, tune=False)
                retrained.append(code)

    return {
        "year": int(year),
        "round": int(round_number),
        "gpName": str(target_row["EventName"]),
        "completedSessions": completed_sessions,
        "totalRows": int(len(updated_laps)),
        "newRowsAdded": int(max(0, len(updated_laps) - len(raw_laps))),
        "retrainedModels": retrained,
    }


# ---------------------------------------------------------------------------
# FastAPI App (deployable microservice)
# ---------------------------------------------------------------------------
app = FastAPI(title="F1 Fastest Lap ML API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _warmup_cache() -> None:
    try:
        _load_laps_and_features()
        for code in ("Q", "R"):
            _load_bundle(code)
    except Exception:
        pass


@app.on_event("startup")
def _on_startup():
    threading.Thread(target=_warmup_cache, daemon=True).start()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/schedule")
def api_schedule(year: int = Query(2026, ge=2018, le=2100)):
    try:
        return get_schedule_json(year)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/predict")
def api_predict(
    year: int = Query(2026, ge=2018, le=2100),
    round: int = Query(..., ge=1, le=30),
    air_temp: float | None = Query(None),
    track_temp: float | None = Query(None),
    humidity: float | None = Query(None),
    wind_speed: float | None = Query(None),
    rainfall: float | None = Query(None),
):
    try:
        override = None
        if any(v is not None for v in (air_temp, track_temp, humidity, wind_speed, rainfall)):
            override = {
                "air_temp": air_temp if air_temp is not None else 24.0,
                "track_temp": track_temp if track_temp is not None else 35.0,
                "humidity": humidity if humidity is not None else 50.0,
                "wind_speed": wind_speed if wind_speed is not None else 3.0,
                "rainfall": rainfall if rainfall is not None else 0.0,
            }
        return predict_gp_json(year, round, weather_override=override)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/performance")
def api_performance(year: int = Query(2026, ge=2018, le=2100)):
    try:
        return get_performance_json(year)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/sync-retrain")
@app.get("/sync-retrain")
def api_sync_retrain(
    year: int = Query(2026, ge=2018, le=2100),
    round: int | None = Query(None, ge=1, le=30),
):
    try:
        return sync_and_retrain_json(year, round)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# CLI Entrypoint (used as local fallback when FastAPI server isn't running)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="F1 ML JSON Bridge")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_sched = sub.add_parser("schedule")
    p_sched.add_argument("year", type=int)

    p_pred = sub.add_parser("predict")
    p_pred.add_argument("year", type=int)
    p_pred.add_argument("round", type=int)
    p_pred.add_argument("--air-temp", type=float, default=None)
    p_pred.add_argument("--track-temp", type=float, default=None)
    p_pred.add_argument("--humidity", type=float, default=None)
    p_pred.add_argument("--wind-speed", type=float, default=None)
    p_pred.add_argument("--rainfall", type=float, default=None)

    p_perf = sub.add_parser("performance")
    p_perf.add_argument("year", type=int)

    p_sync = sub.add_parser("sync-retrain")
    p_sync.add_argument("year", type=int)
    p_sync.add_argument("--round", type=int, default=None)

    args = parser.parse_args()
    if args.cmd == "schedule":
        print(json.dumps(get_schedule_json(args.year)))
    elif args.cmd == "predict":
        override = None
        if any(v is not None for v in (args.air_temp, args.track_temp, args.humidity, args.wind_speed, args.rainfall)):
            override = {
                "air_temp": args.air_temp if args.air_temp is not None else 24.0,
                "track_temp": args.track_temp if args.track_temp is not None else 35.0,
                "humidity": args.humidity if args.humidity is not None else 50.0,
                "wind_speed": args.wind_speed if args.wind_speed is not None else 3.0,
                "rainfall": args.rainfall if args.rainfall is not None else 0.0,
            }
        print(json.dumps(predict_gp_json(args.year, args.round, weather_override=override)))
    elif args.cmd == "performance":
        print(json.dumps(get_performance_json(args.year)))
    elif args.cmd == "sync-retrain":
        print(json.dumps(sync_and_retrain_json(args.year, args.round)))
