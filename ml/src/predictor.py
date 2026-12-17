from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from config import CIRCUITS_CSV, PROCESSED_DIR
from src.features import (
    canonical_team_name,
    get_all_feature_columns,
    get_reg_era,
    load_driver_overrides,
    load_pu_manufacturers,
    load_regulations,
)
from src.ingestion import extract_session_rows, match_circuit_row, resolve_weather
from src.models import (
    SessionModelBundle,
    explain_top_driver,
    predict_with_reconciliation,
)

console = Console()


def format_lap_time(seconds: float) -> str:
    if pd.isna(seconds):
        return "N/A"
    mins = int(seconds // 60)
    rem = seconds - mins * 60
    return f"{mins}:{rem:06.3f}"


def _softmax_probs(times: np.ndarray, temperature: float = 0.25) -> np.ndarray:
    best = np.min(times)
    scores = np.exp(-(times - best) / max(temperature, 1e-4))
    return scores / np.sum(scores)


def refresh_weekend_sessions(
    year: int,
    round_number: int,
    raw_laps: pd.DataFrame,
    is_sprint: bool = False,
) -> tuple[pd.DataFrame, list[str]]:
    """Auto-fetch newly completed sessions for the target GP (FP1-only practice for Sprint)."""
    laps_path = PROCESSED_DIR / "sessions_laps.parquet"
    completed: list[str] = []
    updated = raw_laps.copy()
    wk_fmt = "sprint" if is_sprint else "normal"
    target_sessions = ("FP1", "SQ", "S", "Q", "R") if is_sprint else ("FP1", "FP2", "FP3", "Q", "R")

    for sess_code in target_sessions:
        already = False
        if not updated.empty:
            mask = (
                (updated["year"] == year)
                & (updated["round_number"] == round_number)
                & (updated["session_type"] == sess_code)
            )
            already = bool(mask.any())
        if already:
            completed.append(sess_code)
            continue
        try:
            df_sess, _ = extract_session_rows(
                year, round_number, sess_code, include_telemetry=True, weekend_format=wk_fmt
            )
            if not df_sess.empty:
                updated = pd.concat([updated, df_sess], ignore_index=True)
                updated.drop_duplicates(
                    subset=["year", "round_number", "session_type", "driver"],
                    keep="last",
                    inplace=True,
                )
                updated.to_parquet(laps_path, index=False)
                completed.append(sess_code)
                console.print(f"[green]Auto-updated session:[/green] {year} R{round_number:02d} {sess_code}")
        except Exception:
            pass

    return updated, completed


def compute_top_performance_drivers(q_grid: pd.DataFrame, top_n: int = 2) -> pd.DataFrame:
    """Identify top drivers by cornering, FP pace, track history, and capped teammate gap."""
    perf = q_grid[["driver", "team", "pu_deficit_pct", "driver_vs_teammate_fp_delta", "driver_track_hist_pct"]].copy()

    # Cap teammate gap so beating a weak teammate doesn't overshadow evenly-matched elite teammates
    tm_score = (-perf["driver_vs_teammate_fp_delta"].fillna(0.0)).clip(-0.4, 0.4)
    hist_score = -perf["driver_track_hist_pct"].fillna(0.5)

    fp_pace_z = pd.Series(0.0, index=q_grid.index)
    if "fp_best_lap" in q_grid.columns and q_grid["fp_best_lap"].notna().sum() >= 2:
        s = -q_grid["fp_best_lap"]
        if s.std() > 1e-6:
            fp_pace_z = ((s - s.mean()) / s.std()).fillna(0.0)

    corner_cols = [c for c in ("fp_high_corner_kmh", "fp_slow_corner_kmh") if c in q_grid.columns]
    if corner_cols and q_grid[corner_cols].notna().any().any():
        corner_z = pd.Series(0.0, index=q_grid.index)
        for col in corner_cols:
            s = q_grid[col]
            if s.notna().sum() >= 2 and s.std() > 1e-6:
                corner_z += (s - s.mean()) / s.std()
        perf["corner_z"] = corner_z.fillna(0.0)
    else:
        perf["corner_z"] = 0.0

    perf["performance_index"] = tm_score * 1.2 + fp_pace_z * 1.2 + perf["corner_z"] * 1.0 + hist_score * 1.0
    perf.sort_values("performance_index", ascending=False, inplace=True)
    return perf.head(top_n).reset_index(drop=True)


def get_driver_circuit_history(
    featured_df: pd.DataFrame,
    driver: str,
    circuit_key: str,
    target_year: int,
    target_round: int,
) -> pd.DataFrame:
    """Return a driver's prior results at this circuit along with their car's pace rank back then."""
    if featured_df.empty:
        return pd.DataFrame()

    team_pace = (
        featured_df.groupby(["year", "round_number", "session_type", "team"], as_index=False)["lap_time_sec"]
        .min()
    )
    team_pace["car_rank"] = (
        team_pace.groupby(["year", "round_number", "session_type"])["lap_time_sec"]
        .rank(method="min")
        .astype(int)
    )
    team_pace["total_cars"] = (
        team_pace.groupby(["year", "round_number", "session_type"])["team"]
        .transform("count")
        .astype(int)
    )

    prior_mask = (featured_df["year"] < target_year) | (
        (featured_df["year"] == target_year) & (featured_df["round_number"] < target_round)
    )
    drv_hist = featured_df[
        prior_mask
        & (featured_df["driver"] == driver)
        & (featured_df["circuit_key"] == circuit_key)
    ].copy()
    if drv_hist.empty:
        return pd.DataFrame()

    drv_hist = drv_hist.merge(
        team_pace[["year", "round_number", "session_type", "team", "car_rank", "total_cars"]],
        on=["year", "round_number", "session_type", "team"],
        how="left",
    )
    drv_hist.sort_values(["year", "session_type"], ascending=[False, True], inplace=True)
    return drv_hist[
        ["year", "session_type", "team", "car_rank", "total_cars", "lap_time_sec", "pct_off_session_best"]
    ].reset_index(drop=True)


def _filter_fp_reserve_drivers(
    weekend_fp: pd.DataFrame,
    raw_laps: pd.DataFrame,
    target_year: int,
    round_number: int,
    is_sprint: bool,
) -> pd.DataFrame:
    """Exclude FP1-only reserve/rookie drivers when a team runs >2 drivers in practice."""
    if weekend_fp.empty:
        return weekend_fp

    fp = weekend_fp.copy()
    fp["team_canonical"] = fp["team"].map(canonical_team_name)
    prior_comp = raw_laps[
        (raw_laps["session_type"].isin(["Q", "R", "SQ", "S"]))
        & (
            (raw_laps["year"] < target_year)
            | ((raw_laps["year"] == target_year) & (raw_laps["round_number"] < round_number))
        )
    ].copy()
    if not prior_comp.empty:
        prior_comp["team_canonical"] = prior_comp["team"].map(canonical_team_name)

    kept_drivers: set[str] = set()
    replaced_rows: list[dict[str, Any]] = []
    for team_can, grp in fp.groupby("team_canonical"):
        drvs = grp["driver"].dropna().unique().tolist()
        if len(drvs) <= 2:
            # Even with 2 drivers in FP1-only, swap out a 0-race FP1 rookie if a recent regular teammate sat out FP1
            has_fp23 = grp["session_type"].isin(["FP2", "FP3"]).any()
            if not has_fp23 and not prior_comp.empty:
                team_hist = prior_comp[prior_comp["team_canonical"] == team_can].sort_values(["year", "round_number"])
                if not team_hist.empty:
                    recent_keys = team_hist[["year", "round_number"]].drop_duplicates().tail(2)
                    team_recent = team_hist.merge(recent_keys, on=["year", "round_number"], how="inner")
                    recent_regs = team_recent["driver"].dropna().unique().tolist()
                    all_comp_drvs = set(prior_comp["driver"].dropna().unique())
                    missing_regs = [r for r in recent_regs if r not in drvs]
                    rookie_drvs = [d for d in drvs if d not in all_comp_drvs]
                    if len(rookie_drvs) == 1 and len(missing_regs) == 1:
                        kept_drivers.update(d for d in drvs if d != rookie_drvs[0])
                        replaced_rows.append({"driver": missing_regs[0], "team": grp["team"].iloc[0]})
                        continue
            kept_drivers.update(drvs)
            continue

        if not is_sprint:
            fp23_drvs = grp[grp["session_type"].isin(["FP2", "FP3"])]["driver"].dropna().unique().tolist()
            if len(fp23_drvs) >= 2:
                kept_drivers.update(fp23_drvs)
                continue

        # Sprint / FP1-only fallback: prefer regular drivers with prior competitive Q/R/SQ/S history
        scores: list[tuple[int, int, int, int, float, str]] = []
        for d in drvs:
            d_best = float(grp.loc[grp["driver"] == d, "lap_time_sec"].min())
            if not prior_comp.empty:
                d_hist = prior_comp[prior_comp["driver"] == d]
                d_yr = d_hist[d_hist["year"] == target_year]
                d_yr_team = d_yr[d_yr["team_canonical"] == team_can]
                yr_team_cnt = int(d_yr_team[["year", "round_number"]].drop_duplicates().shape[0])
                yr_cnt = int(d_yr[["year", "round_number"]].drop_duplicates().shape[0])
                yr_last_rnd = int(d_yr["round_number"].max()) if not d_yr.empty else 0
                tot_cnt = int(d_hist[["year", "round_number"]].drop_duplicates().shape[0])
            else:
                yr_team_cnt, yr_cnt, yr_last_rnd, tot_cnt = 0, 0, 0, 0
            scores.append((yr_team_cnt, yr_cnt, yr_last_rnd, tot_cnt, -d_best, d))

        scores.sort(reverse=True)
        kept_drivers.update(item[-1] for item in scores[:2])

    out = fp[fp["driver"].isin(kept_drivers)].drop(columns=["team_canonical"]).copy()
    out.attrs["replaced_regulars"] = replaced_rows
    return out


def build_inference_grid(
    raw_laps: pd.DataFrame,
    featured_df: pd.DataFrame,
    target_year: int,
    round_number: int,
    event_name: str,
    location: str,
    country: str,
    event_date: str,
    target_session: str,
    is_sprint: bool = False,
    allow_manual_weather: bool = True,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Construct leak-free inference rows for every active driver for the target GP and session."""
    if raw_laps is None:
        raw_laps = pd.DataFrame()
    if featured_df is None:
        featured_df = pd.DataFrame()

    circuit_row = match_circuit_row(event_name, location, country)
    circuit_key = (
        str(circuit_row["circuit_key"])
        if circuit_row is not None
        else location.lower().replace(" ", "_")
    )
    lat = float(circuit_row["lat"]) if circuit_row is not None else None
    lon = float(circuit_row["lon"]) if circuit_row is not None else None

    weather = resolve_weather(
        session_weather=None,
        lat=lat,
        lon=lon,
        target_date=event_date,
        allow_manual_prompt=allow_manual_weather,
    )

    # Sprint weekends use ONLY FP1; normal weekends use FP1, FP2, FP3
    allowed_fp = ["FP1"] if is_sprint else ["FP1", "FP2", "FP3"]
    weekend_fp = raw_laps[
        (raw_laps["year"] == target_year)
        & (raw_laps["round_number"] == round_number)
        & (raw_laps["session_type"].isin(allowed_fp))
    ]
    has_fp = not weekend_fp.empty

    # Strictly exclude target race from historical lookup so target never leaks into its own features
    hist_df = featured_df[
        (featured_df["year"] < target_year)
        | ((featured_df["year"] == target_year) & (featured_df["round_number"] < round_number))
    ]
    if hist_df.empty:
        hist_df = featured_df

    if has_fp:
        weekend_fp = _filter_fp_reserve_drivers(
            weekend_fp, raw_laps, target_year, round_number, is_sprint
        )
        grid = weekend_fp[["driver", "team"]].drop_duplicates(subset=["driver"]).reset_index(drop=True)
        replaced_regs = weekend_fp.attrs.get("replaced_regulars", [])
        if replaced_regs:
            grid = pd.concat([grid, pd.DataFrame(replaced_regs)], ignore_index=True).drop_duplicates(subset=["driver"]).reset_index(drop=True)
    else:
        latest_year = raw_laps["year"].max()
        latest_rnd = raw_laps[raw_laps["year"] == latest_year]["round_number"].max()
        latest_sub = raw_laps[(raw_laps["year"] == latest_year) & (raw_laps["round_number"] == latest_rnd)]
        comp_sub = latest_sub[latest_sub["session_type"].isin(["Q", "R", "SQ", "S"])]
        use_sub = comp_sub if not comp_sub.empty else latest_sub
        grid = (
            use_sub[["driver", "team"]]
            .drop_duplicates(subset=["driver"])
            .reset_index(drop=True)
        )

    # Apply no-code driver swaps / new driver entries from data/driver_overrides.csv
    overrides = load_driver_overrides()
    if not overrides.empty:
        yr_ov = overrides[(overrides["year"] == target_year) | (overrides["year"] == 0)]
        if has_fp:
            yr_ov = yr_ov[yr_ov["force"] == 1]
        for _, ov in yr_ov.iterrows():
            drv_code, new_team = ov["driver"], ov["team"]
            if new_team.upper() in {"REMOVE", "RETIRED", "NONE", "DROP"}:
                grid = grid[grid["driver"] != drv_code].reset_index(drop=True)
            elif drv_code in grid["driver"].values:
                grid.loc[grid["driver"] == drv_code, "team"] = new_team
            else:
                grid = pd.concat(
                    [grid, pd.DataFrame([{"driver": drv_code, "team": new_team}])],
                    ignore_index=True,
                )

    regs = load_regulations()
    reg_row = regs[regs["year"] == target_year]
    if reg_row.empty:
        reg_row = regs.sort_values("year").tail(1)
    reg_dict = reg_row.iloc[0].to_dict()

    pu_df = load_pu_manufacturers()
    pu_num_cols = [
        c for c in pu_df.columns
        if c not in {"year", "team", "pu_manufacturer", "notes"} and pd.api.types.is_numeric_dtype(pu_df[c])
    ]
    pu_cols = ["team", "pu_manufacturer"] + pu_num_cols
    pu_yr = pu_df[pu_df["year"] == target_year][pu_cols]
    if pu_yr.empty:
        pu_yr = (
            pu_df.sort_values("year")
            .groupby("team", as_index=False)
            .last()[pu_cols]
        )
    grid = grid.merge(pu_yr, on="team", how="left")
    grid["pu_deficit_pct"] = grid["pu_deficit_pct"].fillna(1.5 if target_year >= 2026 else 0.3)
    grid["pu_reliability_score"] = grid["pu_reliability_score"].fillna(0.92)
    grid["pu_efficiency_index"] = 1.0 - (grid["pu_deficit_pct"] / 100.0)

    circuits = pd.read_csv(CIRCUITS_CSV)
    c_meta = circuits[circuits["circuit_key"] == circuit_key]
    c_dict = c_meta.iloc[0].to_dict() if not c_meta.empty else {
        "altitude_m": 100.0,
        "power_sensitivity": 0.70,
        "downforce_sensitivity": 0.70,
        "tyre_stress": 0.65,
        "hardest_c_number": 2.0,
    }

    target_era = get_reg_era(target_year)
    hist_circ_all = hist_df[
        (hist_df["circuit_key"] == circuit_key)
        & (hist_df["session_type"] == target_session)
    ]
    if not hist_circ_all.empty and "reg_era" in hist_circ_all.columns:
        era_match = hist_circ_all[hist_circ_all["reg_era"] == target_era]
        hist_circ = era_match if not era_match.empty else hist_circ_all
    else:
        hist_circ = hist_circ_all
    if hist_circ.empty:
        hist_sess = hist_df[hist_df["session_type"] == target_session]
        if not hist_sess.empty and "reg_era" in hist_sess.columns:
            era_sess = hist_sess[hist_sess["reg_era"] == target_era]
            hist_circ = era_sess if not era_sess.empty else hist_sess
        else:
            hist_circ = hist_sess
    if hist_circ.empty:
        fallback_type = "Q" if target_session == "SQ" else "R"
        hist_circ = hist_df[hist_df["session_type"] == fallback_type]

    track_len = float(hist_circ["track_length_km"].median()) if ("track_length_km" in hist_circ and not hist_circ.empty) else 5.0
    slow_cnt = float(hist_circ["slow_corner_count"].median()) if ("slow_corner_count" in hist_circ and not hist_circ.empty) else 4.0
    med_cnt = float(hist_circ["medium_corner_count"].median()) if ("medium_corner_count" in hist_circ and not hist_circ.empty) else 6.0
    high_cnt = float(hist_circ["high_corner_count"].median()) if ("high_corner_count" in hist_circ and not hist_circ.empty) else 4.0

    fp_agg = pd.DataFrame()
    if has_fp:
        fp_agg = (
            weekend_fp.groupby("driver", as_index=False)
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
            )
        )
        fp1 = weekend_fp[weekend_fp["session_type"] == "FP1"][["driver", "lap_time_sec"]].rename(
            columns={"lap_time_sec": "fp1_lap"}
        )
        fp_agg = fp_agg.merge(fp1, on="driver", how="left")
        fp_agg["fp_evolution_sec"] = (fp_agg["fp1_lap"] - fp_agg["fp_best_lap"]).fillna(0.0)

        fp_rain = float(weekend_fp["rainfall"].mean()) if "rainfall" in weekend_fp and weekend_fp["rainfall"].notna().any() else 0.0
        fp_wet = fp_rain > 0.5
        tgt_wet = float(weather.get("rainfall", 0.0)) > 0.5
        if (fp_wet ^ tgt_wet) and not hist_circ.empty:
            base_lap = float(hist_circ["lap_time_sec"].median())
            base_s1 = float(hist_circ["s1_sec"].median())
            base_s2 = float(hist_circ["s2_sec"].median())
            base_s3 = float(hist_circ["s3_sec"].median())
        else:
            # Match training baseline definition identically: weekend FP median first!
            base_lap = float(fp_agg["fp_best_lap"].median())
            base_s1 = float(fp_agg["fp_best_s1"].median())
            base_s2 = float(fp_agg["fp_best_s2"].median())
            base_s3 = float(fp_agg["fp_best_s3"].median())
    elif not hist_circ.empty:
        base_lap = float(hist_circ["lap_time_sec"].median())
        base_s1 = float(hist_circ["s1_sec"].median())
        base_s2 = float(hist_circ["s2_sec"].median())
        base_s3 = float(hist_circ["s3_sec"].median())
    else:
        base_lap = track_len * 16.5
        base_s1 = base_lap * 0.33
        base_s2 = base_lap * 0.34
        base_s3 = base_lap * 0.33

    base_sess_lookup = "Q" if target_session == "SQ" else ("R" if target_session == "S" else target_session)
    latest_team_src = hist_df[hist_df["session_type"] == target_session]
    if latest_team_src.empty:
        latest_team_src = hist_df[hist_df["session_type"] == base_sess_lookup]
    grid["team_canonical"] = grid["team"].map(canonical_team_name)
    if "team_canonical" not in latest_team_src.columns:
        latest_team_src = latest_team_src.copy()
        latest_team_src["team_canonical"] = latest_team_src["team"].map(canonical_team_name)
    latest_team = (
        latest_team_src.sort_values(["year", "round_number"])
        .groupby("team_canonical", as_index=False)
        .last()[
            [
                "team_canonical",
                "team_upgrade_pace_ema3",
                "team_top_speed_delta_ema3",
                "team_high_corner_delta_ema3",
                "team_slow_corner_delta_ema3",
            ]
        ]
    )

    drv_track = (
        hist_df[
            (hist_df["circuit_key"] == circuit_key)
            & (hist_df["session_type"] == target_session)
        ]
        .groupby("driver", as_index=False)["pct_off_session_best"]
        .mean()
        .rename(columns={"pct_off_session_best": "driver_track_hist_pct"})
    )
    hist_team_src = hist_df[
        (hist_df["circuit_key"] == circuit_key)
        & (hist_df["session_type"] == target_session)
    ].copy()
    if "team_canonical" not in hist_team_src.columns:
        hist_team_src["team_canonical"] = hist_team_src["team"].map(canonical_team_name)
    team_track = (
        hist_team_src.groupby("team_canonical", as_index=False)["pct_off_session_best"]
        .mean()
        .rename(columns={"pct_off_session_best": "team_track_hist_pct"})
    )

    grid = grid.merge(latest_team, on="team_canonical", how="left")
    grid = grid.merge(drv_track, on="driver", how="left")
    grid = grid.merge(team_track, on="team_canonical", how="left")
    if not fp_agg.empty:
        grid = grid.merge(fp_agg, on="driver", how="left")
        grp = grid.groupby("team")["fp_best_lap"]
        tm_sum = grp.transform("sum")
        tm_cnt = grp.transform("count")
        other_tm_avg = (tm_sum - grid["fp_best_lap"]) / (tm_cnt - 1).replace(0, np.nan)
        grid["driver_vs_teammate_fp_delta"] = np.where(
            tm_cnt >= 2,
            grid["fp_best_lap"] - other_tm_avg,
            0.0,
        )
        grid.loc[grid["fp_best_lap"].isna(), "driver_vs_teammate_fp_delta"] = np.nan
        grid["has_fp_data"] = np.where(grid["fp_best_lap"].notna(), 1.0, 0.0)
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
            grid[col] = np.nan
        grid["has_fp_data"] = 0.0

    grid["fp_delta_vs_baseline"] = grid["fp_best_lap"] - base_lap
    grid["fp_s1_delta_vs_baseline"] = grid["fp_best_s1"] - base_s1
    grid["fp_s2_delta_vs_baseline"] = grid["fp_best_s2"] - base_s2
    grid["fp_s3_delta_vs_baseline"] = grid["fp_best_s3"] - base_s3
    if grid["fp_best_lap"].notna().any():
        fp_min = float(grid["fp_best_lap"].min())
        grid["fp_pct_off_best"] = (grid["fp_best_lap"] - fp_min) / max(fp_min, 1.0) * 100.0
    else:
        grid["fp_pct_off_best"] = np.nan

    grid["track_length_km"] = track_len
    grid["altitude_m"] = float(c_dict["altitude_m"])
    grid["power_sensitivity"] = float(c_dict["power_sensitivity"])
    grid["downforce_sensitivity"] = float(c_dict["downforce_sensitivity"])
    grid["tyre_stress"] = float(c_dict["tyre_stress"])
    grid["slow_corner_count"] = slow_cnt
    grid["medium_corner_count"] = med_cnt
    grid["high_corner_count"] = high_cnt
    grid["is_sprint_weekend"] = 1.0 if is_sprint else 0.0
    grid["is_sprint_session"] = 1.0 if target_session in ("SQ", "S") else 0.0

    for k, val in reg_dict.items():
        if k in {"year", "era_id", "aero_concept", "notes"}:
            continue
        if isinstance(val, (int, float, np.number)) and not pd.isna(val):
            grid[k] = float(val)
    for k, val in c_dict.items():
        if k in {"circuit_key", "gp_name", "country", "lat", "lon", "hardest_c_number", "notes"}:
            continue
        if k not in grid.columns and isinstance(val, (int, float, np.number)) and not pd.isna(val):
            grid[k] = float(val)

    grid["air_temp"] = weather["air_temp"]
    grid["track_temp"] = weather["track_temp"]
    grid["track_temp_delta"] = weather["track_temp"] - weather["air_temp"]
    grid["humidity"] = weather["humidity"]
    grid["wind_speed"] = weather["wind_speed"]
    grid["rainfall"] = weather["rainfall"]
    grid["air_density_proxy"] = np.exp(-grid["altitude_m"] / 8400.0) * (
        288.15 / (273.15 + grid["air_temp"].clip(-10, 60))
    )
    grid["power_x_ice_ratio"] = grid["power_sensitivity"] * grid["ice_electric_ratio"]
    grid["power_x_total_hp"] = grid["power_sensitivity"] * grid["total_hp"]
    grid["pu_track_penalty"] = grid["pu_deficit_pct"] * grid["power_sensitivity"]
    grid["downforce_x_weight"] = grid["downforce_sensitivity"] * grid["min_car_weight_kg"]
    grid["aero_x_density"] = grid["downforce_sensitivity"] * grid["air_density_proxy"]

    hardest_c = float(c_dict.get("hardest_c_number", 2.0))
    grid["pirelli_c_rating"] = 6.0 if weather["rainfall"] > 0 else hardest_c + 2.0
    grid["tyre_life"] = 1.0 if target_session in ("Q", "SQ") else 3.0
    grid["fuel_remaining_proxy"] = 0.02 if target_session in ("Q", "SQ") else 0.12

    grid["circuit_baseline_lap_time_sec"] = base_lap
    grid["circuit_baseline_s1_sec"] = base_s1
    grid["circuit_baseline_s2_sec"] = base_s2
    grid["circuit_baseline_s3_sec"] = base_s3

    for col in get_all_feature_columns(featured_df):
        if col not in grid.columns:
            grid[col] = np.nan

    return grid, {"weather": weather, "circuit": c_dict, "circuit_key": circuit_key, "has_fp": has_fp}


def generate_weekend_report(
    gp_name: str,
    year: int,
    round_number: int,
    is_sprint: bool,
    completed_sessions: list[str],
    bundles: dict[str, SessionModelBundle],
    grids: dict[str, pd.DataFrame],
    meta: dict[str, Any],
    featured_df: pd.DataFrame | None = None,
) -> None:
    """Print Weekend Type, Weather, Test/CV/Train R2, Car Rank, Driver History, and Session Predictions."""
    weekend_label = "SPRINT" if is_sprint else "NORMAL"
    allowed_fp = ("FP1",) if is_sprint else ("FP1", "FP2", "FP3")
    loaded_fp = [s for s in completed_sessions if s in allowed_fp]

    if loaded_fp:
        fp_msg = (
            f"[green]Free practice telemetry loaded ({', '.join(loaded_fp)}) "
            "— prioritizing weekend pace, cornering speeds, and track evolution.[/green]"
        )
    else:
        fp_msg = (
            "[yellow]The free practice session data was not available — predicting directly "
            "from historical form, PU/regulation specs, track profile, and weather.[/yellow]"
        )

    preds_by_session: dict[str, pd.DataFrame] = {}
    for sess_code, grid_df in grids.items():
        df_p = pd.concat([grid_df[["driver", "team"]], predict_with_reconciliation(bundles[sess_code], grid_df)], axis=1)
        df_p.sort_values("pred_lap_sec", inplace=True)
        df_p["prob_pct"] = _softmax_probs(df_p["pred_lap_sec"].values) * 100.0
        preds_by_session[sess_code] = df_p

    q_grid = grids["Q"]
    q_preds = preds_by_session["Q"]

    # Car suitability ranking & accurate Season Pace Rank (using best car per team per race)
    team_scores = (
        q_preds.groupby("team", as_index=False)["pred_lap_sec"]
        .min()
        .sort_values("pred_lap_sec")
        .reset_index(drop=True)
    )
    best_car = str(team_scores.iloc[0]["team"])
    total_teams = len(team_scores)

    season_car_rank_str = "N/A"
    if featured_df is not None and not featured_df.empty:
        latest_yr = featured_df["year"].max()
        per_race_best = (
            featured_df[(featured_df["year"] == latest_yr) & (featured_df["session_type"] == "Q")]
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
            s_rank = int(season_pace[season_pace["team"] == best_car].index[0]) + 1
            season_car_rank_str = f"#{s_rank} of {len(season_pace)} in {latest_yr} Season Pace"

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

    perf_top2 = compute_top_performance_drivers(q_grid, top_n=2)

    w = meta["weather"]
    c = meta["circuit"]
    sess_str = ", ".join(completed_sessions) if completed_sessions else "Pre-Weekend (No FP yet)"
    qb, rb = bundles["Q"], bundles["R"]

    console.print(
        Panel.fit(
            f"[bold cyan]{year} {gp_name}[/bold cyan]  |  Weekend Format: [bold yellow]{weekend_label}[/bold yellow]  |  Sessions Loaded: [bold]{sess_str}[/bold]\n"
            f"{fp_msg}\n"
            f"Weather Report ({w['weather_source']}): Air {w['air_temp']:.1f}°C, Track {w['track_temp']:.1f}°C, "
            f"Humidity {w['humidity']:.0f}%, Wind {w['wind_speed']:.1f} m/s, Rain: {'Yes' if w['rainfall'] else 'No'}\n"
            f"Track Profile: Power {c['power_sensitivity']:.2f} | Downforce {c['downforce_sensitivity']:.2f} | "
            f"Altitude {c['altitude_m']:.0f} m\n"
            f"Quali Fit — Test R²: [green]{qb.test_r2.get('lap_time_sec', 'N/A')}[/green] "
            f"(CV R²: {qb.cv_r2.get('lap_time_sec', 'N/A')}, Train R²: {qb.train_r2.get('lap_time_sec', 'N/A')}, "
            f"Test MAE ±{qb.test_mae.get('lap_time_sec', 0):.3f}s)\n"
            f"Race Fit  — Test R²: [green]{rb.test_r2.get('lap_time_sec', 'N/A')}[/green] "
            f"(CV R²: {rb.cv_r2.get('lap_time_sec', 'N/A')}, Train R²: {rb.train_r2.get('lap_time_sec', 'N/A')}, "
            f"Test MAE ±{rb.test_mae.get('lap_time_sec', 0):.3f}s)",
            title="F1 Fastest Lap & Track Suitability Report",
        )
    )

    console.print(
        f"\n[bold yellow]Most Suitable Car for Track:[/bold yellow] {best_car} "
        f"(Track Suitability Rank: #1 of {total_teams} | {season_car_rank_str})"
    )
    console.print(
        f"[bold yellow]Most Suitable Driver (Track Success + Form):[/bold yellow] "
        f"{best_driver} ({best_driver_row['team']})"
    )

    if featured_df is not None:
        drv_hist = get_driver_circuit_history(featured_df, best_driver, meta["circuit_key"], year, round_number)
        if not drv_hist.empty:
            hist_tbl = Table(
                title=f"{best_driver}'s Previous Results at {gp_name} & Car Rank",
                show_header=True,
                header_style="bold blue",
            )
            hist_tbl.add_column("Year", justify="right")
            hist_tbl.add_column("Session")
            hist_tbl.add_column("Team")
            hist_tbl.add_column("Car Rank", justify="right")
            hist_tbl.add_column("Fastest Lap", justify="right")
            hist_tbl.add_column("Gap to Best", justify="right")
            for _, hrow in drv_hist.head(6).iterrows():
                hist_tbl.add_row(
                    str(int(hrow["year"])),
                    str(hrow["session_type"]),
                    str(hrow["team"]),
                    f"#{int(hrow['car_rank'])}/{int(hrow['total_cars'])}",
                    format_lap_time(float(hrow["lap_time_sec"])),
                    f"+{float(hrow['pct_off_session_best']):.2f}%",
                )
            console.print(hist_tbl)
        else:
            console.print(f"[dim]No prior-year results cached for {best_driver} at {gp_name} yet.[/dim]")

    perf_tbl = Table(
        title="Top 2 Standout Performance Drivers (Irrespective of Lap Time)",
        show_header=True,
        header_style="bold green",
    )
    perf_tbl.add_column("Rank", justify="right")
    perf_tbl.add_column("Driver")
    perf_tbl.add_column("Team")
    perf_tbl.add_column("PU Deficit", justify="right")
    perf_tbl.add_column("Teammate FP Gap", justify="right")
    perf_tbl.add_column("Track Hist Gap", justify="right")
    for rank, (_, prow) in enumerate(perf_top2.iterrows(), start=1):
        tm_gap = f"{prow['driver_vs_teammate_fp_delta']:+.3f}s" if pd.notna(prow["driver_vs_teammate_fp_delta"]) else "N/A"
        hist_gap = f"{prow['driver_track_hist_pct']:+.2f}%" if pd.notna(prow["driver_track_hist_pct"]) else "N/A"
        perf_tbl.add_row(
            str(rank),
            str(prow["driver"]),
            str(prow["team"]),
            f"{prow['pu_deficit_pct']:.1f}%",
            tm_gap,
            hist_gap,
        )
    console.print(perf_tbl)

    session_titles = [
        ("SQ", "Sprint Qualifying Fastest Lap Predictions (Top 3)"),
        ("S", "Sprint Race Fastest Lap Predictions (Top 3)"),
        ("Q", "Qualifying Fastest Lap Predictions (Top 3)"),
        ("R", "Race Fastest Lap Predictions (Top 3)"),
    ]
    for sess_code, title in session_titles:
        if sess_code not in preds_by_session:
            continue
        df_out = preds_by_session[sess_code]
        bundle = bundles[sess_code]
        grid_df = grids[sess_code]

        tbl = Table(title=title, show_header=True, header_style="bold magenta")
        tbl.add_column("Rank", justify="right")
        tbl.add_column("Driver")
        tbl.add_column("Team")
        tbl.add_column("Predicted Lap", justify="right")
        tbl.add_column("S1", justify="right")
        tbl.add_column("S2", justify="right")
        tbl.add_column("S3", justify="right")
        tbl.add_column("Win Prob", justify="right")

        for rank, (_, row) in enumerate(df_out.head(3).iterrows(), start=1):
            tbl.add_row(
                str(rank),
                str(row["driver"]),
                str(row["team"]),
                format_lap_time(row["pred_lap_sec"]),
                f"{row['pred_s1_sec']:.3f}s",
                f"{row['pred_s2_sec']:.3f}s",
                f"{row['pred_s3_sec']:.3f}s",
                f"{row['prob_pct']:.1f}%",
            )
        console.print(tbl)

        top_idx = df_out.index[0]
        shap_top = explain_top_driver(bundle, grid_df.loc[[top_idx]], top_k=4)
        shap_str = ", ".join(f"{name}: {val:+.3f}s" for name, val in shap_top)
        console.print(f"[dim]Key SHAP drivers ({df_out.iloc[0]['driver']}): {shap_str}[/dim]\n")

    log_path = PROCESSED_DIR / "prediction_drift_log.csv"
    log_entry = pd.DataFrame(
        [
            {
                "timestamp_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "year": year,
                "round_number": round_number,
                "gp_name": gp_name,
                "weekend_format": weekend_label,
                "sessions_loaded": "|".join(completed_sessions),
                "suitable_car": best_car,
                "suitable_driver": best_driver,
                "perf_driver_1": str(perf_top2.iloc[0]["driver"]) if len(perf_top2) > 0 else "",
                "perf_driver_2": str(perf_top2.iloc[1]["driver"]) if len(perf_top2) > 1 else "",
                "q_driver": str(q_preds.iloc[0]["driver"]),
                "q_lap_sec": round(float(q_preds.iloc[0]["pred_lap_sec"]), 3),
                "r_driver": str(preds_by_session["R"].iloc[0]["driver"]),
                "r_lap_sec": round(float(preds_by_session["R"].iloc[0]["pred_lap_sec"]), 3),
            }
        ]
    )
    if log_path.exists():
        prev = pd.read_csv(log_path)
        pd.concat([prev, log_entry], ignore_index=True).to_csv(log_path, index=False)
    else:
        log_entry.to_csv(log_path, index=False)


def compute_car_performance_summary(raw_laps: pd.DataFrame, year: int) -> pd.DataFrame:
    """Summarize each team's pace rank, corner/straight deltas, PU spec, strengths, and weaknesses for a year."""
    if raw_laps.empty:
        return pd.DataFrame()
    df_yr = raw_laps[raw_laps["year"] == int(year)].copy()
    if df_yr.empty:
        return pd.DataFrame()

    # Prefer Qualifying for pure single-lap car comparison; fall back to all sessions if Q not cached yet
    q_yr = df_yr[df_yr["session_type"] == "Q"]
    src = q_yr.copy() if not q_yr.empty else df_yr.copy()
    src["team_canonical"] = src["team"].map(canonical_team_name)

    # Per-race session benchmarks so slow and fast circuits average fairly
    sess_best_lap = src.groupby(["round_number", "session_type"])["lap_time_sec"].transform("min")
    src["pct_off_best"] = (src["lap_time_sec"] - sess_best_lap) / sess_best_lap.clip(lower=1.0) * 100.0

    for col in ("slow_corner_avg_kmh", "medium_corner_avg_kmh", "high_corner_avg_kmh", "max_speed_kmh"):
        if col in src.columns:
            med = src.groupby(["round_number", "session_type"])[col].transform("median")
            src[f"{col}_delta"] = src[col] - med
        else:
            src[f"{col}_delta"] = np.nan

    # Use best car per team per race for pace gap, mean for telemetry profile
    per_race = (
        src.sort_values(["round_number", "session_type"])
        .groupby(["round_number", "session_type", "team_canonical"], as_index=False)
        .agg(
            team=("team", "last"),
            pct_off_best=("pct_off_best", "min"),
            slow_delta=("slow_corner_avg_kmh_delta", "mean"),
            med_delta=("medium_corner_avg_kmh_delta", "mean"),
            high_delta=("high_corner_avg_kmh_delta", "mean"),
            straight_delta=("max_speed_kmh_delta", "mean"),
        )
    )

    summary = (
        per_race.groupby("team_canonical", as_index=False)
        .agg(
            team=("team", "last"),
            races=("round_number", "nunique"),
            pct_off_best=("pct_off_best", "mean"),
            slow_delta=("slow_delta", "mean"),
            med_delta=("med_delta", "mean"),
            high_delta=("high_delta", "mean"),
            straight_delta=("straight_delta", "mean"),
        )
        .sort_values("pct_off_best")
        .reset_index(drop=True)
    )
    summary["rank"] = range(1, len(summary) + 1)

    pu_df = load_pu_manufacturers()
    pu_yr = pu_df[pu_df["year"] == int(year)].copy()
    if pu_yr.empty:
        pu_yr = pu_df.sort_values("year").groupby("team", as_index=False).last()
    pu_yr["team_canonical"] = pu_yr["team"].map(canonical_team_name)
    pu_yr = pu_yr.drop_duplicates(subset=["team_canonical"])[
        ["team_canonical", "pu_manufacturer", "pu_deficit_pct"]
    ]
    summary = summary.merge(pu_yr, on="team_canonical", how="left")
    summary["pu_manufacturer"] = summary["pu_manufacturer"].fillna("Unknown")
    summary["pu_deficit_pct"] = summary["pu_deficit_pct"].fillna(0.0)

    zone_labels = [
        ("slow_delta", "Slow Corners"),
        ("med_delta", "Med Corners"),
        ("high_delta", "High Corners"),
        ("straight_delta", "Straights"),
    ]
    strengths, weaknesses = [], []
    for _, row in summary.iterrows():
        vals = [(label, float(row[col])) for col, label in zone_labels if pd.notna(row[col])]
        if not vals:
            strengths.append("N/A")
            weaknesses.append("N/A")
            continue
        vals_sorted = sorted(vals, key=lambda x: x[1], reverse=True)
        top_pos = [f"{lbl} ({v:+.1f})" for lbl, v in vals_sorted[:2] if v > 0.2]
        if not top_pos:
            lbl, v = vals_sorted[0]
            top_pos = [f"{lbl} ({v:+.1f})"]
        bot_neg = [f"{lbl} ({v:+.1f})" for lbl, v in reversed(vals_sorted[-2:]) if v < -0.2]
        if not bot_neg:
            lbl, v = vals_sorted[-1]
            bot_neg = [f"{lbl} ({v:+.1f})"]
        if float(row["pu_deficit_pct"]) >= 1.5:
            bot_neg.append(f"PU (-{float(row['pu_deficit_pct']):.1f}%)")
        elif float(row["pu_deficit_pct"]) <= 0.2:
            top_pos.append("PU Power")
        strengths.append(", ".join(top_pos[:2]))
        weaknesses.append(", ".join(bot_neg[:2]))

    summary["strengths"] = strengths
    summary["weaknesses"] = weaknesses
    return summary


def show_car_performance_monitoring(year: int, raw_laps: pd.DataFrame | None = None) -> None:
    """Display season car performance table ranked by pace with corner/straight/PU strengths & weaknesses."""
    if raw_laps is None:
        laps_path = PROCESSED_DIR / "sessions_laps.parquet"
        if laps_path.exists():
            raw_laps = pd.read_parquet(laps_path)
        else:
            raw_laps = pd.DataFrame()

    summary = compute_car_performance_summary(raw_laps, year)
    if summary.empty:
        console.print(
            f"[yellow]No cached telemetry found for {year} yet.[/yellow] "
            "Run Option 2 (Predict results) or sync sessions first to populate data."
        )
        return

    tbl = Table(
        title=f"{year} Car Performance Monitoring (Telemetry & Engine Profile)",
        show_header=True,
        header_style="bold cyan",
    )
    tbl.add_column("Rank", justify="right")
    tbl.add_column("Team")
    tbl.add_column("Races", justify="right")
    tbl.add_column("Pace Gap", justify="right")
    tbl.add_column("Slow (<120)", justify="right")
    tbl.add_column("Med (120-200)", justify="right")
    tbl.add_column("High (>200)", justify="right")
    tbl.add_column("Straights", justify="right")
    tbl.add_column("Engine (PU)")
    tbl.add_column("Strong In", style="green")
    tbl.add_column("Weak In", style="yellow")

    def _fmt_kmh(val: float) -> str:
        return f"{val:+.1f} km/h" if pd.notna(val) else "N/A"

    for _, r in summary.iterrows():
        pu_str = f"{r['pu_manufacturer']} ({float(r['pu_deficit_pct']):.1f}%)"
        tbl.add_row(
            f"#{int(r['rank'])}",
            str(r["team"]),
            str(int(r["races"])),
            f"+{float(r['pct_off_best']):.2f}%",
            _fmt_kmh(r["slow_delta"]),
            _fmt_kmh(r["med_delta"]),
            _fmt_kmh(r["high_delta"]),
            _fmt_kmh(r["straight_delta"]),
            pu_str,
            str(r["strengths"]),
            str(r["weaknesses"]),
        )
    console.print(tbl)
