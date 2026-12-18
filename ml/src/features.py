from __future__ import annotations

import functools
import numpy as np
import pandas as pd

from config import (
    CIRCUITS_CSV,
    DRIVER_OVERRIDES_CSV,
    PU_MANUFACTURERS_CSV,
    REGULATIONS_CSV,
    TEAM_REBRANDS_CSV,
)



TEAM_CANONICAL_MAP = {
    "toro rosso": "Racing Bulls",
    "scuderia toro rosso": "Racing Bulls",
    "alphatauri": "Racing Bulls",
    "scuderia alphatauri": "Racing Bulls",
    "rb": "Racing Bulls",
    "visa cash app rb": "Racing Bulls",
    "racing bulls": "Racing Bulls",
    "force india": "Aston Martin",
    "racing point": "Aston Martin",
    "aston martin": "Aston Martin",
    "renault": "Alpine",
    "alpine": "Alpine",
    "sauber": "Audi",
    "alfa romeo": "Audi",
    "alfa romeo racing": "Audi",
    "kick sauber": "Audi",
    "stake f1 team kick sauber": "Audi",
    "audi": "Audi",
    "red bull": "Red Bull Racing",
    "red bull racing": "Red Bull Racing",
    "haas": "Haas F1 Team",
    "haas f1 team": "Haas F1 Team",
    "ferrari": "Ferrari",
    "scuderia ferrari": "Ferrari",
    "mercedes": "Mercedes",
    "mclaren": "McLaren",
    "williams": "Williams",
    "cadillac": "Cadillac",
}


@functools.lru_cache(maxsize=4)
def _cached_team_rebrand_map(mtime: float) -> dict[str, str]:
    mapping = dict(TEAM_CANONICAL_MAP)
    if TEAM_REBRANDS_CSV.exists():
        rb = pd.read_csv(TEAM_REBRANDS_CSV)
        for _, row in rb.iterrows():
            old_n = str(row.get("old_name", "")).strip().lower()
            can_n = str(row.get("canonical_name", "")).strip()
            if old_n and can_n and old_n != "nan" and can_n != "nan":
                mapping[old_n] = can_n
    return mapping


def load_team_rebrand_map() -> dict[str, str]:
    mtime = TEAM_REBRANDS_CSV.stat().st_mtime if TEAM_REBRANDS_CSV.exists() else 0.0
    return _cached_team_rebrand_map(mtime)


def canonical_team_name(team: str) -> str:
    t = str(team).strip().lower()
    mapping = load_team_rebrand_map()
    if t in mapping:
        return mapping[t]
    for key, val in mapping.items():
        if key in t:
            return val
    return str(team).strip()


def load_driver_overrides() -> pd.DataFrame:
    if not DRIVER_OVERRIDES_CSV.exists():
        return pd.DataFrame(columns=["year", "driver", "team", "force", "notes"])
    df = pd.read_csv(DRIVER_OVERRIDES_CSV)
    if df.empty:
        return df
    df["year"] = pd.to_numeric(df["year"], errors="coerce").fillna(0).astype(int)
    df["driver"] = df["driver"].astype(str).str.strip().str.upper()
    df["team"] = df["team"].astype(str).str.strip()
    df["force"] = pd.to_numeric(df.get("force", 0), errors="coerce").fillna(0).astype(int)
    return df[(df["driver"] != "") & (df["driver"] != "NAN") & (df["team"] != "") & (df["team"] != "NAN")]


def get_reg_era(year: int) -> str:
    if REGULATIONS_CSV.exists():
        regs = pd.read_csv(REGULATIONS_CSV)
        if "era_id" in regs.columns and "year" in regs.columns:
            match = regs[pd.to_numeric(regs["year"], errors="coerce") == int(year)]
            if not match.empty and pd.notna(match.iloc[0]["era_id"]):
                return str(match.iloc[0]["era_id"]).strip()
    if year >= 2026:
        return "2026+"
    if year >= 2022:
        return "2022-2025"
    return "2018-2021"


def get_dynamic_csv_feature_columns() -> list[str]:
    """Auto-discover any numeric columns in regulations_pu, pu_manufacturers, and circuit_metadata CSVs."""
    excluded = {"year", "lat", "lon", "hardest_c_number"}
    discovered: list[str] = []
    for path in (REGULATIONS_CSV, PU_MANUFACTURERS_CSV, CIRCUITS_CSV):
        if not path.exists():
            continue
        df_csv = pd.read_csv(path)
        for col in df_csv.columns:
            if col in excluded or col.startswith("Unnamed"):
                continue
            if pd.api.types.is_numeric_dtype(df_csv[col]) and col not in discovered:
                discovered.append(col)
    return discovered


def get_all_feature_columns(df: pd.DataFrame | None = None) -> list[str]:
    """Return core FEATURE_COLUMNS plus any new numeric columns discovered from user-edited CSVs."""
    cols = list(FEATURE_COLUMNS)
    for col in get_dynamic_csv_feature_columns():
        if col not in cols and (df is None or col in df.columns):
            cols.append(col)
    return cols


def load_regulations() -> pd.DataFrame:
    df = pd.read_csv(REGULATIONS_CSV)
    df["year"] = df["year"].astype(int)
    return df


def load_pu_manufacturers() -> pd.DataFrame:
    df = pd.read_csv(PU_MANUFACTURERS_CSV)
    df["year"] = df["year"].astype(int)
    return df


def _merge_pu_data(df: pd.DataFrame) -> pd.DataFrame:
    pu = load_pu_manufacturers()
    pu_num_cols = [
        c for c in pu.columns
        if c not in {"year", "team", "pu_manufacturer", "notes"} and pd.api.types.is_numeric_dtype(pu[c])
    ]
    merged = df.merge(
        pu[["year", "team"] + pu_num_cols],
        on=["year", "team"],
        how="left",
    )
    missing_mask = merged["pu_deficit_pct"].isna()
    if missing_mask.any() and not pu.empty:
        latest_pu = (
            pu.sort_values("year")
            .groupby("team", as_index=False)
            .last()[["team"] + pu_num_cols]
        )
        fallback_vals = merged.loc[missing_mask, ["team"]].merge(
            latest_pu, on="team", how="left"
        )
        for col in pu_num_cols:
            merged.loc[missing_mask, col] = fallback_vals[col].values
        missing_mask = merged["pu_deficit_pct"].isna()
    if missing_mask.any():
        merged.loc[missing_mask, "pu_deficit_pct"] = np.where(
            merged.loc[missing_mask, "year"] <= 2025, 0.3, 2.0
        )
        merged.loc[missing_mask, "pu_reliability_score"] = 0.93
    merged["pu_efficiency_index"] = 1.0 - (merged["pu_deficit_pct"] / 100.0)
    return merged


def _encode_pirelli_compound(df: pd.DataFrame) -> pd.Series:
    hardest = df["hardest_c_number"].fillna(2.0).astype(float)
    comp = df["compound"].fillna("SOFT").astype(str).str.upper()
    out = pd.Series(hardest + 2.0, index=df.index, dtype=float)
    out = np.where(comp == "HARD", hardest, out)
    out = np.where(comp == "MEDIUM", hardest + 1.0, out)
    out = np.where(comp == "SOFT", hardest + 2.0, out)
    out = np.where(comp == "INTERMEDIATE", 6.0, out)
    out = np.where(comp == "WET", 7.0, out)
    return pd.Series(out, index=df.index, dtype=float)


def build_feature_dataset(raw_laps: pd.DataFrame) -> pd.DataFrame:
    """Transform raw FastF1 session laps into leak-free ML features for Q, R, SQ, and S."""
    if raw_laps.empty:
        return pd.DataFrame()

    df = raw_laps.copy()
    df["year"] = df["year"].astype(int)
    df["round_number"] = df["round_number"].astype(int)
    team_map = {t: canonical_team_name(t) for t in df["team"].dropna().unique()}
    df["team_canonical"] = df["team"].map(team_map).fillna(df["team"])
    era_map = {int(y): get_reg_era(int(y)) for y in df["year"].unique()}
    df["reg_era"] = df["year"].map(era_map)
    if "weekend_format" not in df.columns:
        df["weekend_format"] = np.where(df["session_type"].isin(["SQ", "S"]), "sprint", "normal")

    # Infer sprint weekend if SQ/S exists in that (year, round)
    sprint_rounds = set(
        zip(
            df.loc[df["session_type"].isin(["SQ", "S"]) | (df["weekend_format"] == "sprint"), "year"],
            df.loc[df["session_type"].isin(["SQ", "S"]) | (df["weekend_format"] == "sprint"), "round_number"],
        )
    )
    df["is_sprint_weekend"] = [
        1.0 if (y, r) in sprint_rounds else 0.0
        for y, r in zip(df["year"], df["round_number"])
    ]

    regs = load_regulations()
    circuits = pd.read_csv(CIRCUITS_CSV)

    regs_clean = regs.drop(columns=["notes"], errors="ignore")
    df = df.merge(regs_clean, on="year", how="left")
    if not regs_clean.empty and df["ice_hp"].isna().any():
        latest_reg = regs_clean.sort_values("year").iloc[-1]
        for col in regs_clean.columns:
            if col != "year" and col in df.columns:
                df[col] = df[col].fillna(latest_reg[col])
    df = _merge_pu_data(df)
    circ_num_cols = [
        c for c in circuits.columns
        if c not in {"circuit_key", "gp_name", "country", "lat", "lon", "notes"}
        and pd.api.types.is_numeric_dtype(circuits[c])
    ]
    df = df.merge(
        circuits[["circuit_key"] + circ_num_cols],
        on="circuit_key",
        how="left",
    )

    df["altitude_m"] = df["altitude_m"].fillna(100.0)
    df["power_sensitivity"] = df["power_sensitivity"].fillna(0.70)
    df["downforce_sensitivity"] = df["downforce_sensitivity"].fillna(0.70)
    df["tyre_stress"] = df["tyre_stress"].fillna(0.65)
    df["hardest_c_number"] = df["hardest_c_number"].fillna(2.0)

    df["pirelli_c_rating"] = _encode_pirelli_compound(df)
    df["track_temp_delta"] = df["track_temp"] - df["air_temp"]
    df["air_density_proxy"] = np.exp(-df["altitude_m"] / 8400.0) * (
        288.15 / (273.15 + df["air_temp"].clip(-10, 60))
    )
    df["power_x_ice_ratio"] = df["power_sensitivity"] * df["ice_electric_ratio"]
    df["power_x_total_hp"] = df["power_sensitivity"] * df["total_hp"]
    df["pu_track_penalty"] = df["pu_deficit_pct"] * df["power_sensitivity"]
    df["downforce_x_weight"] = df["downforce_sensitivity"] * df["min_car_weight_kg"]
    df["aero_x_density"] = df["downforce_sensitivity"] * df["air_density_proxy"]

    sess_best = df.groupby(["year", "round_number", "session_type"])["lap_time_sec"].transform("min")
    df["pct_off_session_best"] = (df["lap_time_sec"] - sess_best) / sess_best.clip(lower=1.0) * 100.0

    for col in ("max_speed_kmh", "high_corner_avg_kmh", "slow_corner_avg_kmh"):
        med = df.groupby(["year", "round_number", "session_type"])[col].transform("median")
        df[f"{col}_vs_field"] = df[col] - med

    # Practice aggregation: on Sprint weekends, ONLY use FP1 (ignore FP2/FP3 if present)
    fp_mask = df["session_type"].isin(["FP1", "FP2", "FP3"]) & (
        (df["is_sprint_weekend"] == 0.0) | (df["session_type"] == "FP1")
    )
    fp_df = df[fp_mask].copy()
    fp_pivot = pd.DataFrame()
    if not fp_df.empty:
        fp_agg = (
            fp_df.sort_values(["year", "round_number", "session_type"])
            .groupby(["year", "round_number", "driver"])
            .agg(
                fp_best_lap=("lap_time_sec", "min"),
                fp_best_s1=("s1_sec", "min"),
                fp_best_s2=("s2_sec", "min"),
                fp_best_s3=("s3_sec", "min"),
                fp_max_speed=("max_speed_kmh", "max"),
                fp_slow_corner_kmh=("slow_corner_avg_kmh", "mean"),
                fp_med_corner_kmh=("medium_corner_avg_kmh", "mean"),
                fp_high_corner_kmh=("high_corner_avg_kmh", "mean"),
                fp_full_throttle_pct=("full_throttle_pct", "mean"),
                fp_rainfall=("rainfall", "mean"),
                fp_sessions_count=("session_type", "nunique"),
            )
            .reset_index()
        )
        fp1 = fp_df[fp_df["session_type"] == "FP1"][["year", "round_number", "driver", "lap_time_sec"]].rename(
            columns={"lap_time_sec": "fp1_lap"}
        )
        fp_agg = fp_agg.merge(fp1, on=["year", "round_number", "driver"], how="left")
        fp_agg["fp_evolution_sec"] = (fp_agg["fp1_lap"] - fp_agg["fp_best_lap"]).fillna(0.0)
        fp_pivot = fp_agg

    targets = df[df["session_type"].isin(["Q", "R", "SQ", "S"])].copy()
    if targets.empty:
        return pd.DataFrame()

    targets["is_sprint_session"] = targets["session_type"].isin(["SQ", "S"]).astype(float)
    targets.sort_values(["year", "round_number", "session_type", "driver"], inplace=True)

    # Team rolling 3-race EMA (categorized strictly by session_type & canonical team!)
    team_race = (
        targets.groupby(["year", "round_number", "session_type", "team_canonical"], as_index=False)
        .agg(
            team_pct_off=("pct_off_session_best", "min"),
            team_spd_vs_field=("max_speed_kmh_vs_field", "mean"),
            team_high_vs_field=("high_corner_avg_kmh_vs_field", "mean"),
            team_slow_vs_field=("slow_corner_avg_kmh_vs_field", "mean"),
        )
        .sort_values(["team_canonical", "session_type", "year", "round_number"])
    )
    for src_col, out_col in [
        ("team_pct_off", "team_upgrade_pace_ema3"),
        ("team_spd_vs_field", "team_top_speed_delta_ema3"),
        ("team_high_vs_field", "team_high_corner_delta_ema3"),
        ("team_slow_vs_field", "team_slow_corner_delta_ema3"),
    ]:
        team_race[out_col] = (
            team_race.groupby(["team_canonical", "session_type"])[src_col]
            .transform(lambda s: s.shift(1).ewm(span=3, min_periods=1).mean())
        )

    targets = targets.merge(
        team_race[
            [
                "year",
                "round_number",
                "session_type",
                "team_canonical",
                "team_upgrade_pace_ema3",
                "team_top_speed_delta_ema3",
                "team_high_corner_delta_ema3",
                "team_slow_corner_delta_ema3",
            ]
        ],
        on=["year", "round_number", "session_type", "team_canonical"],
        how="left",
    )

    # Categorized strictly by session_type (Q vs R vs SQ vs S) with shift(1)
    targets["driver_track_hist_pct"] = (
        targets.sort_values(["year", "round_number"])
        .groupby(["driver", "circuit_key", "session_type"])["pct_off_session_best"]
        .transform(lambda s: s.shift(1).expanding().mean())
    )
    targets["team_track_hist_pct"] = (
        targets.sort_values(["year", "round_number"])
        .groupby(["team_canonical", "circuit_key", "session_type"])["pct_off_session_best"]
        .transform(lambda s: s.shift(1).expanding().mean())
    )

    # Historical circuit baseline (prefer same regulation era first, then any era)
    for col in ("lap_time_sec", "s1_sec", "s2_sec", "s3_sec"):
        era_base = (
            targets.sort_values(["year", "round_number"])
            .groupby(["circuit_key", "session_type", "reg_era"])[col]
            .transform(lambda s: s.shift(1).expanding().median())
        )
        all_base = (
            targets.sort_values(["year", "round_number"])
            .groupby(["circuit_key", "session_type"])[col]
            .transform(lambda s: s.shift(1).expanding().median())
        )
        targets[f"hist_baseline_{col}"] = era_base.fillna(all_base)

    if not fp_pivot.empty:
        targets = targets.merge(fp_pivot, on=["year", "round_number", "driver"], how="left")
        grp = targets.groupby(["year", "round_number", "session_type", "team"])["fp_best_lap"]
        tm_sum = grp.transform("sum")
        tm_cnt = grp.transform("count")
        other_tm_avg = (tm_sum - targets["fp_best_lap"]) / (tm_cnt - 1).replace(0, np.nan)
        targets["driver_vs_teammate_fp_delta"] = np.where(
            tm_cnt >= 2,
            targets["fp_best_lap"] - other_tm_avg,
            0.0,
        )
        targets.loc[targets["fp_best_lap"].isna(), "driver_vs_teammate_fp_delta"] = np.nan
        targets["has_fp_data"] = targets["fp_best_lap"].notna().astype(float)

        # CONSISTENT BASELINE: Prefer weekend FP median first (matches inference!), then historical circuit median, then track length
        fp_col_map = {
            "lap_time_sec": "fp_best_lap",
            "s1_sec": "fp_best_s1",
            "s2_sec": "fp_best_s2",
            "s3_sec": "fp_best_s3",
        }
        fp_wet = targets["fp_rainfall"].fillna(0.0) > 0.5
        tgt_wet = targets["rainfall"].fillna(0.0) > 0.5
        weather_mismatch = fp_wet ^ tgt_wet
        for col, fp_col in fp_col_map.items():
            wk_med = targets.groupby(["year", "round_number", "session_type"])[fp_col].transform("median")
            wk_med = wk_med.where(~weather_mismatch, np.nan)
            targets[f"circuit_baseline_{col}"] = wk_med.fillna(targets[f"hist_baseline_{col}"])
    else:
        for col in (
            "fp_best_lap",
            "fp_best_s1",
            "fp_best_s2",
            "fp_best_s3",
            "fp_max_speed",
            "fp_slow_corner_kmh",
            "fp_med_corner_kmh",
            "fp_high_corner_kmh",
            "fp_full_throttle_pct",
            "fp_evolution_sec",
            "driver_vs_teammate_fp_delta",
        ):
            targets[col] = np.nan
        targets["has_fp_data"] = 0.0
        for col in ("lap_time_sec", "s1_sec", "s2_sec", "s3_sec"):
            targets[f"circuit_baseline_{col}"] = targets[f"hist_baseline_{col}"]

    len_est = targets["track_length_km"].fillna(5.0) * 16.5
    targets["circuit_baseline_lap_time_sec"] = targets["circuit_baseline_lap_time_sec"].fillna(len_est)
    targets["circuit_baseline_s1_sec"] = targets["circuit_baseline_s1_sec"].fillna(len_est * 0.33)
    targets["circuit_baseline_s2_sec"] = targets["circuit_baseline_s2_sec"].fillna(len_est * 0.34)
    targets["circuit_baseline_s3_sec"] = targets["circuit_baseline_s3_sec"].fillna(len_est * 0.33)

    # Track-length-invariant FP pace deltas
    targets["fp_delta_vs_baseline"] = targets["fp_best_lap"] - targets["circuit_baseline_lap_time_sec"]
    targets["fp_s1_delta_vs_baseline"] = targets["fp_best_s1"] - targets["circuit_baseline_s1_sec"]
    targets["fp_s2_delta_vs_baseline"] = targets["fp_best_s2"] - targets["circuit_baseline_s2_sec"]
    targets["fp_s3_delta_vs_baseline"] = targets["fp_best_s3"] - targets["circuit_baseline_s3_sec"]
    wk_fp_min = targets.groupby(["year", "round_number", "session_type"])["fp_best_lap"].transform("min")
    targets["fp_pct_off_best"] = (targets["fp_best_lap"] - wk_fp_min) / wk_fp_min.clip(lower=1.0) * 100.0

    return targets.reset_index(drop=True)


FEATURE_COLUMNS = [
    "track_length_km",
    "altitude_m",
    "power_sensitivity",
    "downforce_sensitivity",
    "tyre_stress",
    "slow_corner_count",
    "medium_corner_count",
    "high_corner_count",
    "is_sprint_weekend",
    "is_sprint_session",
    "ice_hp",
    "electric_kw",
    "total_hp",
    "ice_electric_ratio",
    "mgu_h_enabled",
    "active_aero",
    "fuel_flow_limit_kg_hr",
    "min_car_weight_kg",
    "tyre_rim_inches",
    "pu_deficit_pct",
    "pu_efficiency_index",
    "pu_reliability_score",
    "pu_track_penalty",
    "power_x_ice_ratio",
    "power_x_total_hp",
    "downforce_x_weight",
    "aero_x_density",
    "air_temp",
    "track_temp",
    "track_temp_delta",
    "humidity",
    "wind_speed",
    "rainfall",
    "air_density_proxy",
    "pirelli_c_rating",
    "tyre_life",
    "fuel_remaining_proxy",
    "has_fp_data",
    "fp_best_lap",
    "fp_best_s1",
    "fp_best_s2",
    "fp_best_s3",
    "fp_max_speed",
    "fp_slow_corner_kmh",
    "fp_med_corner_kmh",
    "fp_high_corner_kmh",
    "fp_full_throttle_pct",
    "fp_evolution_sec",
    "fp_delta_vs_baseline",
    "fp_s1_delta_vs_baseline",
    "fp_s2_delta_vs_baseline",
    "fp_s3_delta_vs_baseline",
    "fp_pct_off_best",
    "driver_vs_teammate_fp_delta",
    "team_upgrade_pace_ema3",
    "team_top_speed_delta_ema3",
    "team_high_corner_delta_ema3",
    "team_slow_corner_delta_ema3",
    "driver_track_hist_pct",
    "team_track_hist_pct",
    "circuit_baseline_lap_time_sec",
    "circuit_baseline_s1_sec",
    "circuit_baseline_s2_sec",
    "circuit_baseline_s3_sec",
]
