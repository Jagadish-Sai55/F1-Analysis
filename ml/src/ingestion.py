from __future__ import annotations

import builtins
import contextlib
import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

import fastf1
from fastf1.exceptions import RateLimitExceededError
import numpy as np
import pandas as pd
import requests

from config import (
    CACHE_DIR,
    CALENDAR_OVERRIDES_CSV,
    CIRCUITS_CSV,
    CREDENTIALS_FILE,
    FULL_THROTTLE_MIN_PCT,
    MEDIUM_CORNER_MAX_KMH,
    PROCESSED_DIR,
    SLOW_CORNER_MAX_KMH,
)

logger = logging.getLogger(__name__)


def _load_f1_credentials() -> None:
    if not CREDENTIALS_FILE.exists():
        return
    try:
        creds = json.loads(CREDENTIALS_FILE.read_text(encoding="utf-8"))
        email = str(creds.get("f1_email", "")).strip()
        password = str(creds.get("f1_password", "")).strip()
        if email and password:
            os.environ["F1_USERNAME"] = email
            os.environ["F1_PASSWORD"] = password
    except Exception:
        pass


_load_f1_credentials()
fastf1.Cache.configure(cache_dir=str(CACHE_DIR))
fastf1.set_log_level("ERROR")

USER_AGENT = (
    "Mozilla/5.0 (compatible; Google-Agent; "
    "+https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"
)


def is_sprint_format(event_format: Any) -> bool:
    return "sprint" in str(event_format).lower()


@contextlib.contextmanager
def _no_interactive_prompts() -> Iterator[None]:
    orig_input = builtins.input

    def _blocked_input(prompt: str = "") -> str:
        raise RuntimeError(f"Blocked interactive prompt: {prompt}")

    builtins.input = _blocked_input
    try:
        yield
    finally:
        builtins.input = orig_input


def load_circuit_metadata() -> pd.DataFrame:
    return pd.read_csv(CIRCUITS_CSV)


def match_circuit_row(event_name: str, location: str, country: str) -> Optional[pd.Series]:
    circuits = load_circuit_metadata()
    haystack = f"{event_name} {location} {country}".lower()
    for _, row in circuits.iterrows():
        key = str(row["circuit_key"]).replace("_", " ").lower()
        gp = str(row["gp_name"]).lower()
        if key in haystack or gp in haystack or str(row["country"]).lower() in haystack:
            return row
    for _, row in circuits.iterrows():
        tokens = str(row["gp_name"]).lower().split()
        if any(tok in haystack for tok in tokens if len(tok) > 4):
            return row
    return None


def apply_calendar_overrides(sched: pd.DataFrame, year: int) -> pd.DataFrame:
    """Apply user mid-season or future calendar edits from data/calendar_overrides.csv."""
    if not CALENDAR_OVERRIDES_CSV.exists():
        return sched
    ov = pd.read_csv(CALENDAR_OVERRIDES_CSV)
    if ov.empty:
        return sched
    ov["year"] = pd.to_numeric(ov["year"], errors="coerce").fillna(0).astype(int)
    yr_ov = ov[ov["year"] == int(year)]
    if yr_ov.empty:
        return sched

    out = sched.copy()
    out["RoundNumber"] = pd.to_numeric(out["RoundNumber"], errors="coerce").fillna(0).astype(int)
    for _, row in yr_ov.iterrows():
        rnd = int(pd.to_numeric(row["round_number"], errors="coerce"))
        action = str(row.get("action", "UPSERT")).strip().upper()
        if action == "REMOVE":
            out = out[out["RoundNumber"] != rnd]
            continue
        new_entry = {
            "RoundNumber": rnd,
            "EventName": str(row.get("event_name", f"Round {rnd} Grand Prix")).strip(),
            "OfficialEventName": str(row.get("event_name", f"Round {rnd} Grand Prix")).strip(),
            "Country": str(row.get("country", "")).strip(),
            "Location": str(row.get("location", "")).strip(),
            "EventDate": str(row.get("event_date", f"{year}-06-01")).strip(),
            "EventFormat": str(row.get("event_format", "conventional")).strip().lower(),
        }
        if rnd in out["RoundNumber"].values:
            idx = out.index[out["RoundNumber"] == rnd][0]
            for k, v in new_entry.items():
                if k in out.columns and v and v.lower() != "nan":
                    out.at[idx, k] = v
        else:
            out = pd.concat([out, pd.DataFrame([new_entry])], ignore_index=True)

    return out.sort_values("RoundNumber").reset_index(drop=True)


F1CALENDAR_URL = "https://raw.githubusercontent.com/sportstimes/f1/main/_db/f1/{year}.json"


def _fetch_f1calendar_schedule(year: int) -> Optional[pd.DataFrame]:
    """Fetch official/announced season schedule from sportstimes/f1 calendar JSON."""
    try:
        resp = requests.get(
            F1CALENDAR_URL.format(year=int(year)),
            headers={"User-Agent": USER_AGENT},
            timeout=10,
        )
        if not resp.ok:
            return None
        payload = resp.json()
        races = payload.get("races") if isinstance(payload, dict) else None
        if not races:
            return None
        rows = []
        for idx, race in enumerate(races, start=1):
            if not isinstance(race, dict):
                continue
            sessions = race.get("sessions") or {}
            gp_time = sessions.get("gp") or sessions.get("qualifying") or sessions.get("fp1")
            if not gp_time:
                continue
            raw_name = str(race.get("name") or f"Round {idx}").strip()
            event_name = raw_name if "grand prix" in raw_name.lower() else f"{raw_name} Grand Prix"
            location = str(race.get("location") or "").strip()
            circ = match_circuit_row(event_name, location, "")
            country = str(circ["country"]).strip() if circ is not None and pd.notna(circ.get("country")) else location
            is_sprint = bool(sessions.get("sprint") or sessions.get("sprintQualifying"))
            rows.append(
                {
                    "RoundNumber": int(race.get("round") or idx),
                    "EventName": event_name,
                    "OfficialEventName": event_name,
                    "Country": country,
                    "Location": location,
                    "EventDate": str(gp_time)[:10],
                    "EventFormat": "sprint_qualifying" if is_sprint else "conventional",
                }
            )
        if not rows:
            return None
        return pd.DataFrame(rows).sort_values("RoundNumber").reset_index(drop=True)
    except Exception:
        return None


def _fetch_schedule_for_year(year: int) -> Optional[pd.DataFrame]:
    """Try FastF1, Ergast, and sportstimes/f1 calendar JSON for a given year."""
    cols = ["RoundNumber", "EventName", "OfficialEventName", "Country", "Location", "EventDate", "EventFormat"]
    for backend in ("fastf1", "ergast"):
        try:
            with _no_interactive_prompts():
                sched = fastf1.get_event_schedule(year, include_testing=False, backend=backend)
            if sched is not None and not sched.empty:
                available = [c for c in cols if c in sched.columns]
                out = sched[available].reset_index(drop=True)
                if "EventFormat" not in out.columns:
                    out["EventFormat"] = "conventional"
                return out
        except RateLimitExceededError:
            break
        except Exception:
            continue
    return _fetch_f1calendar_schedule(year)


def get_season_schedule_with_meta(year: int) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Fetch season schedule with announcement status and reference year metadata."""
    base_sched = _fetch_schedule_for_year(int(year))
    calendar_announced = base_sched is not None and not base_sched.empty
    reference_year: Optional[int] = int(year) if calendar_announced else None

    if not calendar_announced:
        base_sched = None
        max_search_year = min(year - 1, datetime.now(timezone.utc).year + 1)
        for prev_year in range(max_search_year, 2023, -1):
            prev_sched = _fetch_schedule_for_year(prev_year)
            if prev_sched is not None and not prev_sched.empty:
                out = prev_sched.copy()
                if "EventDate" in out.columns:
                    out["EventDate"] = pd.to_datetime(out["EventDate"], errors="coerce") + pd.Timedelta(
                        days=364 * (year - prev_year)
                    )
                base_sched = out
                reference_year = int(prev_year)
                break

    if base_sched is None:
        circuits = load_circuit_metadata()
        base_sched = pd.DataFrame(
            {
                "RoundNumber": range(1, len(circuits) + 1),
                "EventName": circuits["gp_name"],
                "Country": circuits["country"],
                "Location": circuits["gp_name"].str.replace(" Grand Prix", "", regex=False),
                "EventDate": pd.date_range(f"{year}-03-01", periods=len(circuits), freq="14D"),
                "EventFormat": "conventional",
            }
        )

    return apply_calendar_overrides(base_sched, year), {
        "calendar_announced": calendar_announced,
        "reference_year": reference_year,
    }


def get_season_schedule(year: int) -> pd.DataFrame:
    """Fetch season schedule (auto-updating when published, falling back cleanly for future years) + user overrides."""
    sched, _ = get_season_schedule_with_meta(year)
    return sched


def fetch_open_meteo_weather(
    lat: float, lon: float, target_date: str
) -> Optional[dict[str, float]]:
    try:
        dt = pd.to_datetime(target_date).date()
        today = datetime.now(timezone.utc).date()
        base_url = (
            "https://api.open-meteo.com/v1/forecast"
            if (dt - today).days >= -5
            else "https://archive-api.open-meteo.com/v1/archive"
        )
        params = {
            "latitude": lat,
            "longitude": lon,
            "hourly": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation",
            "start_date": str(dt),
            "end_date": str(dt),
            "timezone": "auto",
        }
        resp = requests.get(
            base_url,
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=12,
        )
        resp.raise_for_status()
        hourly = (resp.json() or {}).get("hourly") or {}
        temps = hourly.get("temperature_2m") or []
        if not temps:
            return None
        idx = slice(12, 17) if len(temps) >= 17 else slice(None)
        air_temp = float(np.nanmean(temps[idx]))
        hum_list = hourly.get("relative_humidity_2m") or [50.0]
        wind_list = hourly.get("wind_speed_10m") or [10.0]
        precip_list = hourly.get("precipitation") or [0.0]
        humidity = float(np.nanmean(hum_list[idx]))
        wind = float(np.nanmean(wind_list[idx]))
        precip = float(np.nanmax(precip_list[idx]))
        return {
            "air_temp": round(air_temp, 2),
            "track_temp": round(air_temp + (12.0 if precip < 0.2 else 3.0), 2),
            "humidity": round(humidity, 2),
            "wind_speed": round(wind / 3.6, 2),
            "rainfall": 1.0 if precip >= 0.2 else 0.0,
            "weather_source": "open-meteo",
        }
    except Exception:
        return None


def prompt_manual_weather() -> dict[str, float]:
    print("\nWeather forecast unavailable. Please enter track conditions manually:")

    def _ask(label: str, default: float) -> float:
        raw = input(f"  {label} [{default}]: ").strip()
        return float(raw) if raw else default

    air = _ask("Air temperature (°C)", 24.0)
    track = _ask("Track temperature (°C)", air + 11.0)
    humidity = _ask("Humidity (%)", 50.0)
    wind = _ask("Wind speed (m/s)", 3.0)
    rain_raw = input("  Rain expected? (y/n) [n]: ").strip().lower()
    rainfall = 1.0 if rain_raw in ("y", "yes", "1", "true") else 0.0
    return {
        "air_temp": air,
        "track_temp": track,
        "humidity": humidity,
        "wind_speed": wind,
        "rainfall": rainfall,
        "weather_source": "manual",
    }


def resolve_weather(
    session_weather: Optional[pd.DataFrame],
    lat: Optional[float],
    lon: Optional[float],
    target_date: str,
    allow_manual_prompt: bool = True,
) -> dict[str, float]:
    if session_weather is not None and not session_weather.empty:
        return {
            "air_temp": float(session_weather["AirTemp"].median()),
            "track_temp": float(session_weather["TrackTemp"].median()),
            "humidity": float(session_weather["Humidity"].median()),
            "wind_speed": float(session_weather["WindSpeed"].median()),
            "rainfall": float(session_weather["Rainfall"].astype(float).max() > 0),
            "weather_source": "fastf1_session",
        }
    if lat is not None and lon is not None:
        forecast = fetch_open_meteo_weather(lat, lon, target_date)
        if forecast is not None:
            return forecast
    if allow_manual_prompt:
        return prompt_manual_weather()
    return {
        "air_temp": 24.0,
        "track_temp": 35.0,
        "humidity": 50.0,
        "wind_speed": 3.0,
        "rainfall": 0.0,
        "weather_source": "default_fallback",
    }


def _extract_corner_regime_metrics(
    car_data: pd.DataFrame, corners_df: Optional[pd.DataFrame]
) -> dict[str, float]:
    if car_data is None or car_data.empty:
        return {
            "slow_corner_count": 0.0,
            "medium_corner_count": 0.0,
            "high_corner_count": 0.0,
            "slow_corner_avg_kmh": np.nan,
            "medium_corner_avg_kmh": np.nan,
            "high_corner_avg_kmh": np.nan,
            "full_throttle_pct": np.nan,
            "max_speed_kmh": np.nan,
            "avg_brake_pct": np.nan,
            "drs_usage_pct": np.nan,
        }

    speed = car_data["Speed"].astype(float)
    throttle = car_data["Throttle"].astype(float)
    brake = car_data["Brake"].astype(float)
    drs = car_data["DRS"].astype(float) if "DRS" in car_data.columns else pd.Series(0.0, index=car_data.index)

    full_throttle_pct = float((throttle >= FULL_THROTTLE_MIN_PCT).mean() * 100.0)
    max_speed_kmh = float(speed.max())
    avg_brake_pct = float((brake > 0).mean() * 100.0)
    drs_usage_pct = float((drs >= 10).mean() * 100.0)

    slow_speeds, med_speeds, high_speeds = [], [], []
    if corners_df is not None and not corners_df.empty and "Distance" in car_data.columns:
        dist = car_data["Distance"].values
        spd_vals = speed.values
        for _, c in corners_df.iterrows():
            c_dist = float(c["Distance"])
            mask = (dist >= c_dist - 35.0) & (dist <= c_dist + 35.0)
            if not np.any(mask):
                continue
            apex_kmh = float(np.min(spd_vals[mask]))
            if apex_kmh < SLOW_CORNER_MAX_KMH:
                slow_speeds.append(apex_kmh)
            elif apex_kmh < MEDIUM_CORNER_MAX_KMH:
                med_speeds.append(apex_kmh)
            else:
                high_speeds.append(apex_kmh)

    return {
        "slow_corner_count": float(len(slow_speeds)),
        "medium_corner_count": float(len(med_speeds)),
        "high_corner_count": float(len(high_speeds)),
        "slow_corner_avg_kmh": float(np.mean(slow_speeds)) if slow_speeds else np.nan,
        "medium_corner_avg_kmh": float(np.mean(med_speeds)) if med_speeds else np.nan,
        "high_corner_avg_kmh": float(np.mean(high_speeds)) if high_speeds else np.nan,
        "full_throttle_pct": full_throttle_pct,
        "max_speed_kmh": max_speed_kmh,
        "avg_brake_pct": avg_brake_pct,
        "drs_usage_pct": drs_usage_pct,
    }


def extract_session_rows(
    year: int,
    round_number: int,
    session_type: str,
    include_telemetry: bool = True,
    weekend_format: str = "normal",
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Load one FastF1 session (handling SQ/SS aliases) without prompting for credentials."""
    session = None
    canonical_type = session_type
    candidates = ["SQ", "SS"] if session_type == "SQ" else [session_type]

    with _no_interactive_prompts():
        for cand in candidates:
            try:
                s = fastf1.get_session(year, round_number, cand, backend="fastf1")
                s.load(laps=True, telemetry=include_telemetry, weather=True, messages=False)
                session = s
                break
            except RateLimitExceededError:
                raise
            except Exception:
                continue

    if session is None:
        return pd.DataFrame(), pd.DataFrame()

    laps = session.laps
    if laps is None or laps.empty:
        return pd.DataFrame(), pd.DataFrame()

    clean_laps = laps.pick_wo_box().pick_accurate()
    if clean_laps.empty:
        clean_laps = laps.dropna(subset=["LapTime"])
    if clean_laps.empty:
        return pd.DataFrame(), pd.DataFrame()

    event = session.event
    event_name = str(event.get("EventName", ""))
    location = str(event.get("Location", ""))
    country = str(event.get("Country", ""))
    event_date = str(event.get("EventDate", ""))[:10]

    circuit_row = match_circuit_row(event_name, location, country)
    lat = float(circuit_row["lat"]) if circuit_row is not None else None
    lon = float(circuit_row["lon"]) if circuit_row is not None else None
    weather = resolve_weather(
        getattr(session, "weather_data", None),
        lat=lat,
        lon=lon,
        target_date=event_date,
        allow_manual_prompt=False,
    )

    try:
        circuit_info = session.get_circuit_info()
        corners_df = circuit_info.corners if circuit_info is not None else None
    except Exception:
        corners_df = None

    total_laps_session = float(laps["LapNumber"].max()) if "LapNumber" in laps.columns else 1.0
    driver_rows: list[dict[str, Any]] = []
    corner_rows: list[dict[str, Any]] = []

    for drv in clean_laps["Driver"].dropna().unique():
        drv_laps = clean_laps.pick_drivers(drv)
        if drv_laps.empty:
            continue
        fastest = drv_laps.pick_fastest()
        if fastest is None or pd.isna(fastest.get("LapTime")):
            continue

        lap_sec = fastest["LapTime"].total_seconds()
        s1 = fastest["Sector1Time"].total_seconds() if pd.notna(fastest.get("Sector1Time")) else np.nan
        s2 = fastest["Sector2Time"].total_seconds() if pd.notna(fastest.get("Sector2Time")) else np.nan
        s3 = fastest["Sector3Time"].total_seconds() if pd.notna(fastest.get("Sector3Time")) else np.nan

        if np.isnan(s1) or np.isnan(s2) or np.isnan(s3):
            continue

        telemetry_metrics = {
            "slow_corner_count": 0.0,
            "medium_corner_count": 0.0,
            "high_corner_count": 0.0,
            "slow_corner_avg_kmh": np.nan,
            "medium_corner_avg_kmh": np.nan,
            "high_corner_avg_kmh": np.nan,
            "full_throttle_pct": np.nan,
            "max_speed_kmh": np.nan,
            "avg_brake_pct": np.nan,
            "drs_usage_pct": np.nan,
        }
        track_length_m = np.nan

        if include_telemetry:
            try:
                car_data = fastest.get_car_data().add_distance()
                if car_data is not None and not car_data.empty:
                    track_length_m = float(car_data["Distance"].max())
                    telemetry_metrics = _extract_corner_regime_metrics(car_data, corners_df)
                    if corners_df is not None and not corners_df.empty:
                        dist = car_data["Distance"].values
                        spd = car_data["Speed"].values
                        for _, c in corners_df.iterrows():
                            c_dist = float(c["Distance"])
                            mask = (dist >= c_dist - 35.0) & (dist <= c_dist + 35.0)
                            if np.any(mask):
                                corner_rows.append(
                                    {
                                        "year": year,
                                        "round_number": round_number,
                                        "session_type": canonical_type,
                                        "driver": str(drv),
                                        "team": str(fastest.get("Team", "")),
                                        "corner_number": int(c["Number"]),
                                        "apex_speed_kmh": float(np.min(spd[mask])),
                                    }
                                )
            except Exception:
                pass

        lap_num = float(fastest.get("LapNumber", 1.0) or 1.0)
        row = {
            "year": int(year),
            "round_number": int(round_number),
            "gp_name": event_name,
            "circuit_key": str(circuit_row["circuit_key"]) if circuit_row is not None else location.lower().replace(" ", "_"),
            "weekend_format": weekend_format,
            "session_type": canonical_type,
            "event_date": event_date,
            "driver": str(drv),
            "team": str(fastest.get("Team", "")),
            "lap_time_sec": float(lap_sec),
            "s1_sec": float(s1),
            "s2_sec": float(s2),
            "s3_sec": float(s3),
            "compound": str(fastest.get("Compound", "SOFT")),
            "tyre_life": float(fastest.get("TyreLife", 1.0) or 1.0),
            "lap_number": lap_num,
            "fuel_remaining_proxy": max(0.0, 1.0 - (lap_num / max(total_laps_session, 1.0))),
            "speed_st": float(fastest.get("SpeedST", np.nan)) if pd.notna(fastest.get("SpeedST")) else np.nan,
            "track_length_km": track_length_m / 1000.0 if pd.notna(track_length_m) else np.nan,
            **weather,
            **telemetry_metrics,
        }
        driver_rows.append(row)

    return pd.DataFrame(driver_rows), pd.DataFrame(corner_rows)


def _save_progress(
    existing_laps: pd.DataFrame,
    new_laps: list[pd.DataFrame],
    existing_corners: pd.DataFrame,
    new_corners: list[pd.DataFrame],
) -> tuple[pd.DataFrame, pd.DataFrame]:
    laps_path = PROCESSED_DIR / "sessions_laps.parquet"
    corners_path = PROCESSED_DIR / "corner_telemetry.parquet"

    if new_laps:
        existing_laps = pd.concat([existing_laps, *new_laps], ignore_index=True)
        existing_laps.drop_duplicates(
            subset=["year", "round_number", "session_type", "driver"], keep="last", inplace=True
        )
        existing_laps.to_parquet(laps_path, index=False)

    if new_corners:
        existing_corners = pd.concat([existing_corners, *new_corners], ignore_index=True)
        existing_corners.drop_duplicates(
            subset=["year", "round_number", "session_type", "driver", "corner_number"],
            keep="last",
            inplace=True,
        )
        existing_corners.to_parquet(corners_path, index=False)

    return existing_laps, existing_corners


def sync_sessions(
    start_year: int,
    end_year: int,
    max_events_per_year: Optional[int] = None,
    include_telemetry: bool = True,
    max_new_sessions: int = 50,
    auto_wait_on_limit: bool = False,
) -> pd.DataFrame:
    """Incrementally fetch recent-first sessions (supporting Sprint vs Normal weekends)."""
    laps_path = PROCESSED_DIR / "sessions_laps.parquet"
    corners_path = PROCESSED_DIR / "corner_telemetry.parquet"

    existing_laps = pd.read_parquet(laps_path) if laps_path.exists() else pd.DataFrame()
    existing_corners = pd.read_parquet(corners_path) if corners_path.exists() else pd.DataFrame()

    cached_keys: set[tuple[int, int, str]] = set()
    if not existing_laps.empty:
        cached_keys = set(
            zip(
                existing_laps["year"].astype(int),
                existing_laps["round_number"].astype(int),
                existing_laps["session_type"].astype(str),
            )
        )

    now_date = datetime.now(timezone.utc).date()
    fetched_count = 0

    for yr in range(end_year, start_year - 1, -1):
        try:
            sched = get_season_schedule(yr)
        except Exception:
            continue

        if max_events_per_year:
            sched = sched.head(max_events_per_year)

        for _, ev in sched.iloc[::-1].iterrows():
            rnd = int(ev["RoundNumber"])
            if rnd <= 0:
                continue
            ev_date = pd.to_datetime(ev["EventDate"]).date()
            if (ev_date - now_date).days > 4:
                continue

            sprint = is_sprint_format(ev.get("EventFormat", "conventional"))
            wk_fmt = "sprint" if sprint else "normal"
            if sprint:
                yr_sessions = ("FP1", "SQ", "S", "Q", "R") if yr >= end_year - 2 else ("SQ", "S", "Q", "R")
            else:
                yr_sessions = ("FP1", "FP2", "FP3", "Q", "R") if yr >= end_year - 2 else ("Q", "R")

            gp_laps: list[pd.DataFrame] = []
            gp_corners: list[pd.DataFrame] = []

            for sess_code in yr_sessions:
                if (yr, rnd, sess_code) in cached_keys:
                    continue
                if not auto_wait_on_limit and fetched_count >= max_new_sessions:
                    existing_laps, _ = _save_progress(existing_laps, gp_laps, existing_corners, gp_corners)
                    print(
                        f"Saved {fetched_count} new sessions cleanly "
                        f"({len(existing_laps)} total driver-session rows cached). Proceeding to training..."
                    )
                    return existing_laps

                while True:
                    try:
                        df_laps, df_corners = extract_session_rows(
                            yr, rnd, sess_code, include_telemetry=include_telemetry, weekend_format=wk_fmt
                        )
                        fetched_count += 1
                        if not df_laps.empty:
                            gp_laps.append(df_laps)
                            print(
                                f"  [+] Cached {yr} R{rnd:02d} {ev['EventName']} [{wk_fmt.upper()}] "
                                f"({sess_code}): {len(df_laps)} drivers"
                            )
                        if not df_corners.empty:
                            gp_corners.append(df_corners)
                        time.sleep(0.5)
                        break
                    except RateLimitExceededError:
                        existing_laps, existing_corners = _save_progress(
                            existing_laps, gp_laps, existing_corners, gp_corners
                        )
                        gp_laps, gp_corners = [], []
                        if auto_wait_on_limit:
                            print("  [i] Pausing 61 min for FastF1 window reset to finish full 2018+ archive...")
                            time.sleep(3660)
                            continue
                        print(
                            f"Saved {fetched_count} new sessions cleanly "
                            f"({len(existing_laps)} total driver-session rows cached). Proceeding to training..."
                        )
                        return existing_laps
                    except Exception:
                        break

            if gp_laps or gp_corners:
                existing_laps, existing_corners = _save_progress(
                    existing_laps, gp_laps, existing_corners, gp_corners
                )

    return existing_laps
