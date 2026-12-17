from __future__ import annotations

import pandas as pd
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

from config import (
    CALENDAR_OVERRIDES_CSV,
    CIRCUITS_CSV,
    DRIVER_OVERRIDES_CSV,
    PU_MANUFACTURERS_CSV,
    REGULATIONS_CSV,
    TEAM_REBRANDS_CSV,
)
from src.ingestion import get_season_schedule, is_sprint_format

console = Console()


def _prompt(msg: str, default: str | None = None) -> str:
    suffix = f" [{default}]" if default is not None else ""
    val = input(f"{msg}{suffix}: ").strip()
    return val if val else (default or "")


def _prompt_int(msg: str, default: int) -> int:
    raw = _prompt(msg, str(default))
    try:
        return int(raw)
    except ValueError:
        return default


def _prompt_float(msg: str, default: float) -> float:
    raw = _prompt(msg, str(default))
    try:
        return float(raw)
    except ValueError:
        return default


def _read_csv_safe(path, columns: list[str]) -> pd.DataFrame:
    if path.exists():
        df = pd.read_csv(path)
        for c in columns:
            if c not in df.columns:
                df[c] = ""
        return df
    return pd.DataFrame(columns=columns)


def _upsert_driver_override(year: int, driver: str, team: str, force: int = 0, notes: str = "") -> None:
    cols = ["year", "driver", "team", "force", "notes"]
    df = _read_csv_safe(DRIVER_OVERRIDES_CSV, cols)
    driver = driver.strip().upper()
    team = team.strip()
    if not df.empty:
        df["year"] = pd.to_numeric(df["year"], errors="coerce").fillna(0).astype(int)
        df["driver"] = df["driver"].astype(str).str.strip().str.upper()
        df = df[~((df["year"] == year) & (df["driver"] == driver))]
    new_row = pd.DataFrame([{"year": year, "driver": driver, "team": team, "force": force, "notes": notes}])
    df = pd.concat([df, new_row], ignore_index=True)
    df.to_csv(DRIVER_OVERRIDES_CSV, index=False)


def _transfer_or_add_driver(is_new: bool = False) -> None:
    year = _prompt_int("Target year (e.g., 2026, 2028, or 0 for all years)", 2026)
    driver = _prompt("3-letter Driver code (e.g., HAM, VER, ANT)").upper()
    if not driver:
        return
    team = _prompt("Team name (e.g., Ferrari, Mercedes, Cadillac)")
    if not team:
        return
    force = _prompt_int("Force override even if FP data exists? (0=No, 1=Yes)", 0)
    note = "New driver" if is_new else "Driver transfer"
    _upsert_driver_override(year, driver, team, force=force, notes=note)
    console.print(f"[green]Saved:[/green] {driver} -> {team} for year {year}.")


def _remove_driver() -> None:
    year = _prompt_int("Target year (e.g., 2026, 2028)", 2026)
    driver = _prompt("3-letter Driver code to remove").upper()
    if not driver:
        return
    _upsert_driver_override(year, driver, "REMOVE", force=0, notes="Removed/retired driver")
    console.print(f"[green]Removed:[/green] {driver} will be excluded in {year} pre-weekend predictions.")


def _add_team() -> None:
    year = _prompt_int("Start year for new team (e.g., 2026, 2028)", 2028)
    team = _prompt("New team name (e.g., Andretti Cadillac)")
    if not team:
        return
    pu_mfg = _prompt("PU Manufacturer / Supplier", team)
    deficit = _prompt_float("PU Deficit % (0.0 = strongest)", 1.0)
    rel = _prompt_float("PU Reliability score (0.0 - 1.0)", 0.92)

    df = _read_csv_safe(
        PU_MANUFACTURERS_CSV,
        ["year", "team", "pu_manufacturer", "pu_deficit_pct", "pu_reliability_score", "notes"],
    )
    df["year"] = pd.to_numeric(df["year"], errors="coerce").fillna(0).astype(int)
    df = df[~((df["year"] == year) & (df["team"].astype(str).str.lower() == team.lower()))]
    new_row = pd.DataFrame(
        [
            {
                "year": year,
                "team": team,
                "pu_manufacturer": pu_mfg,
                "pu_deficit_pct": deficit,
                "pu_reliability_score": rel,
                "notes": "Added via Data Manager",
            }
        ]
    )
    df = pd.concat([df, new_row], ignore_index=True)
    df.to_csv(PU_MANUFACTURERS_CSV, index=False)

    rb = _read_csv_safe(TEAM_REBRANDS_CSV, ["old_name", "canonical_name", "notes"])
    if team.lower() not in rb["old_name"].astype(str).str.lower().values:
        rb = pd.concat(
            [rb, pd.DataFrame([{"old_name": team, "canonical_name": team, "notes": "New team"}])],
            ignore_index=True,
        )
        rb.to_csv(TEAM_REBRANDS_CSV, index=False)
    console.print(f"[green]Added team:[/green] {team} (PU: {pu_mfg}, deficit {deficit:.2f}%) for {year}.")


def _remove_team() -> None:
    year = _prompt_int("Year to remove team from (or 0 for all years)", 2028)
    team = _prompt("Team name to remove")
    if not team:
        return
    df = _read_csv_safe(
        PU_MANUFACTURERS_CSV,
        ["year", "team", "pu_manufacturer", "pu_deficit_pct", "pu_reliability_score", "notes"],
    )
    before = len(df)
    t_low = team.lower()
    if year == 0:
        df = df[df["team"].astype(str).str.lower() != t_low]
    else:
        df["year"] = pd.to_numeric(df["year"], errors="coerce").fillna(0).astype(int)
        df = df[~((df["year"] == year) & (df["team"].astype(str).str.lower() == t_low))]
    df.to_csv(PU_MANUFACTURERS_CSV, index=False)
    removed = before - len(df)
    console.print(f"[green]Removed {removed} row(s)[/green] for team '{team}' from pu_manufacturers.csv.")
    console.print("[dim]Tip: If this team's drivers are still in the latest cached race, remove or transfer them via options 1 or 3.[/dim]")


def _rebrand_team() -> None:
    old_name = _prompt("Previous / old team name (e.g., Kick Sauber)")
    new_name = _prompt("New / canonical team name (e.g., Audi)")
    if not old_name or not new_name:
        return
    rb = _read_csv_safe(TEAM_REBRANDS_CSV, ["old_name", "canonical_name", "notes"])
    rb = rb[rb["old_name"].astype(str).str.lower() != old_name.lower()]
    rb = pd.concat(
        [rb, pd.DataFrame([{"old_name": old_name, "canonical_name": new_name, "notes": "User rebrand"}])],
        ignore_index=True,
    )
    if new_name.lower() not in rb["old_name"].astype(str).str.lower().values:
        rb = pd.concat(
            [rb, pd.DataFrame([{"old_name": new_name, "canonical_name": new_name, "notes": "Canonical name"}])],
            ignore_index=True,
        )
    rb.to_csv(TEAM_REBRANDS_CSV, index=False)

    apply_year = _prompt_int("Also copy PU entry to new name for year (0 to skip)", 0)
    if apply_year > 0:
        pu = _read_csv_safe(
            PU_MANUFACTURERS_CSV,
            ["year", "team", "pu_manufacturer", "pu_deficit_pct", "pu_reliability_score", "notes"],
        )
        pu["year"] = pd.to_numeric(pu["year"], errors="coerce").fillna(0).astype(int)
        src = pu[(pu["year"] == apply_year) & (pu["team"].astype(str).str.lower() == old_name.lower())]
        if not src.empty:
            row = src.iloc[0].to_dict()
            row["team"] = new_name
            pu = pu[~((pu["year"] == apply_year) & (pu["team"].astype(str).str.lower() == new_name.lower()))]
            pu = pd.concat([pu, pd.DataFrame([row])], ignore_index=True)
            pu.to_csv(PU_MANUFACTURERS_CSV, index=False)

    console.print(f"[green]Rebrand saved:[/green] '{old_name}' -> '{new_name}' (history preserved automatically).")


def _manage_pu_supplier(mode: str) -> None:
    df = _read_csv_safe(
        PU_MANUFACTURERS_CSV,
        ["year", "team", "pu_manufacturer", "pu_deficit_pct", "pu_reliability_score", "notes"],
    )
    df["year"] = pd.to_numeric(df["year"], errors="coerce").fillna(0).astype(int)

    if mode == "add_supplier":
        year = _prompt_int("Year (e.g., 2028)", 2028)
        pu_mfg = _prompt("New PU Manufacturer name (e.g., Porsche, Toyota)")
        team = _prompt("Assign to team name", pu_mfg)
        deficit = _prompt_float("PU Deficit % (0.0 = fastest)", 0.5)
        rel = _prompt_float("PU Reliability (0.0 - 1.0)", 0.94)
        df = df[~((df["year"] == year) & (df["team"].astype(str).str.lower() == team.lower()))]
        df = pd.concat(
            [
                df,
                pd.DataFrame(
                    [
                        {
                            "year": year,
                            "team": team,
                            "pu_manufacturer": pu_mfg,
                            "pu_deficit_pct": deficit,
                            "pu_reliability_score": rel,
                            "notes": "Added PU supplier",
                        }
                    ]
                ),
            ],
            ignore_index=True,
        )
        df.to_csv(PU_MANUFACTURERS_CSV, index=False)
        console.print(f"[green]Added PU supplier:[/green] {pu_mfg} on {team} ({year}).")

    elif mode == "change_team_pu":
        year = _prompt_int("Year", 2026)
        team = _prompt("Team name to update")
        pu_mfg = _prompt("New PU Manufacturer")
        deficit = _prompt_float("PU Deficit %", 0.5)
        rel = _prompt_float("PU Reliability (0.0 - 1.0)", 0.95)
        mask = (df["year"] == year) & (df["team"].astype(str).str.lower() == team.lower())
        if mask.any():
            df.loc[mask, "pu_manufacturer"] = pu_mfg
            df.loc[mask, "pu_deficit_pct"] = deficit
            df.loc[mask, "pu_reliability_score"] = rel
        else:
            df = pd.concat(
                [
                    df,
                    pd.DataFrame(
                        [
                            {
                                "year": year,
                                "team": team,
                                "pu_manufacturer": pu_mfg,
                                "pu_deficit_pct": deficit,
                                "pu_reliability_score": rel,
                                "notes": "Updated team PU",
                            }
                        ]
                    ),
                ],
                ignore_index=True,
            )
        df.to_csv(PU_MANUFACTURERS_CSV, index=False)
        console.print(f"[green]Updated:[/green] {team} now uses {pu_mfg} in {year}.")

    elif mode == "remove_supplier":
        year = _prompt_int("Year (0 for all years)", 2028)
        pu_mfg = _prompt("PU Manufacturer name to remove")
        before = len(df)
        if year == 0:
            df = df[df["pu_manufacturer"].astype(str).str.lower() != pu_mfg.lower()]
        else:
            df = df[~((df["year"] == year) & (df["pu_manufacturer"].astype(str).str.lower() == pu_mfg.lower()))]
        df.to_csv(PU_MANUFACTURERS_CSV, index=False)
        console.print(f"[green]Removed {before - len(df)} row(s)[/green] for PU supplier '{pu_mfg}'.")

    elif mode == "edit_perf":
        year = _prompt_int("Year to inspect/edit", 2026)
        yr_df = df[df["year"] == year]
        if not yr_df.empty:
            tbl = Table(title=f"{year} PU Performance Table", show_header=True)
            tbl.add_column("Team")
            tbl.add_column("PU Supplier")
            tbl.add_column("Deficit %", justify="right")
            tbl.add_column("Reliability", justify="right")
            for _, r in yr_df.iterrows():
                tbl.add_row(str(r["team"]), str(r["pu_manufacturer"]), str(r["pu_deficit_pct"]), str(r["pu_reliability_score"]))
            console.print(tbl)
        pu_mfg = _prompt("PU Manufacturer (or Team name) to edit")
        new_def = _prompt_float("New PU Deficit % (0.0 = strongest)", 0.5)
        new_rel = _prompt_float("New PU Reliability (0.0 - 1.0)", 0.95)
        mask = (df["year"] == year) & (
            (df["pu_manufacturer"].astype(str).str.lower() == pu_mfg.lower())
            | (df["team"].astype(str).str.lower() == pu_mfg.lower())
        )
        if mask.any():
            df.loc[mask, "pu_deficit_pct"] = new_def
            df.loc[mask, "pu_reliability_score"] = new_rel
            df.to_csv(PU_MANUFACTURERS_CSV, index=False)
            console.print(f"[green]Updated {mask.sum()} row(s)[/green] in {year}.")
        else:
            console.print("[yellow]No matching PU/Team found for that year.[/yellow]")


def _edit_regulations() -> None:
    df = pd.read_csv(REGULATIONS_CSV)
    year = _prompt_int("Regulation year to add/edit (e.g., 2028, 2029, 2030)", 2028)
    existing = df[pd.to_numeric(df["year"], errors="coerce") == year]
    base = existing.iloc[0].to_dict() if not existing.empty else df.sort_values("year").iloc[-1].to_dict()

    era_id = _prompt("Regulation Era ID", str(base.get("era_id", f"era_{year}")))
    aero = _prompt("Aero Concept (e.g., active_aero, ground_effect, aero_2028)", str(base.get("aero_concept", "active_aero")))
    ice_hp = _prompt_float("ICE Horsepower", float(base.get("ice_hp", 555)))
    elec_kw = _prompt_float("Electric Power (kW)", float(base.get("electric_kw", 350)))
    elec_hp = round(elec_kw * 1.34102, 1)
    total_hp = round(ice_hp + elec_hp, 1)
    ice_ratio = round(ice_hp / max(total_hp, 1.0), 3)
    mgu_h = _prompt_int("MGU-H Enabled? (1=Yes, 0=No)", int(base.get("mgu_h_enabled", 0)))
    active_aero = _prompt_int("Active Aero Enabled? (1=Yes, 0=No)", int(base.get("active_aero", 1)))
    fuel_flow = _prompt_float("Fuel flow limit (kg/hr)", float(base.get("fuel_flow_limit_kg_hr", 70.0)))
    weight = _prompt_float("Min car weight (kg)", float(base.get("min_car_weight_kg", 768.0)))
    rim = _prompt_int("Tyre rim inches", int(base.get("tyre_rim_inches", 18)))

    row = dict(base)
    row.update(
        {
            "year": year,
            "era_id": era_id,
            "aero_concept": aero,
            "ice_hp": ice_hp,
            "electric_kw": elec_kw,
            "electric_hp_equiv": elec_hp,
            "total_hp": total_hp,
            "ice_electric_ratio": ice_ratio,
            "mgu_h_enabled": mgu_h,
            "active_aero": active_aero,
            "fuel_flow_limit_kg_hr": fuel_flow,
            "min_car_weight_kg": weight,
            "tyre_rim_inches": rim,
            "notes": f"Configured for {year}",
        }
    )
    df = df[pd.to_numeric(df["year"], errors="coerce") != year]
    df = pd.concat([df, pd.DataFrame([row])], ignore_index=True).sort_values("year")
    df.to_csv(REGULATIONS_CSV, index=False)
    console.print(f"[green]Saved {year} regulations[/green] (Total HP: {total_hp}, Weight: {weight} kg, Era: {era_id}).")


def _add_custom_feature_column() -> None:
    console.print("Choose which dataset to add a new numeric feature column to:")
    console.print("  1. Regulations (regulations_pu.csv)")
    console.print("  2. PU Manufacturers (pu_manufacturers.csv)")
    console.print("  3. Circuit Metadata (circuit_metadata.csv)")
    choice = _prompt("Choice", "1")
    target_path = {"1": REGULATIONS_CSV, "2": PU_MANUFACTURERS_CSV, "3": CIRCUITS_CSV}.get(choice, REGULATIONS_CSV)
    col_name = _prompt("New numeric column name (snake_case, e.g., battery_mj_limit)").strip().replace(" ", "_")
    if not col_name:
        return
    default_val = _prompt_float(f"Default numeric value for existing rows in {target_path.name}", 0.0)
    df = pd.read_csv(target_path)
    df[col_name] = default_val
    df.to_csv(target_path, index=False)
    console.print(f"[green]Added column '{col_name}' to {target_path.name}[/green] — the ML pipeline will auto-discover it on the next run!")


def _manage_calendar(action_mode: str) -> None:
    year = _prompt_int("Season year (e.g., 2026, 2028, 2029, 2030)", 2026)
    if action_mode == "view":
        sched = get_season_schedule(year)
        tbl = Table(title=f"{year} Effective F1 Calendar (Live + Overrides)", show_header=True)
        tbl.add_column("Round", justify="right")
        tbl.add_column("Grand Prix")
        tbl.add_column("Format")
        tbl.add_column("Location")
        tbl.add_column("Date")
        for _, r in sched.iterrows():
            fmt = "SPRINT" if is_sprint_format(r.get("EventFormat", "conventional")) else "NORMAL"
            tbl.add_row(str(r["RoundNumber"]), str(r["EventName"]), fmt, str(r["Location"]), str(r["EventDate"])[:10])
        console.print(tbl)
        return

    cols = ["year", "round_number", "action", "event_name", "location", "country", "event_date", "event_format", "notes"]
    ov = _read_csv_safe(CALENDAR_OVERRIDES_CSV, cols)
    if not ov.empty:
        ov["year"] = pd.to_numeric(ov["year"], errors="coerce").fillna(0).astype(int)
        ov["round_number"] = pd.to_numeric(ov["round_number"], errors="coerce").fillna(0).astype(int)

    rnd = _prompt_int("Round number", 1)
    if action_mode == "remove":
        ov = ov[~((ov["year"] == year) & (ov["round_number"] == rnd))]
        ov = pd.concat(
            [
                ov,
                pd.DataFrame(
                    [
                        {
                            "year": year,
                            "round_number": rnd,
                            "action": "REMOVE",
                            "event_name": "",
                            "location": "",
                            "country": "",
                            "event_date": "",
                            "event_format": "",
                            "notes": "Cancelled/removed mid-season",
                        }
                    ]
                ),
            ],
            ignore_index=True,
        )
        ov.to_csv(CALENDAR_OVERRIDES_CSV, index=False)
        console.print(f"[green]Removed Round {rnd} from {year} calendar.[/green]")
    else:
        ev_name = _prompt("Grand Prix name (e.g., Madrid Grand Prix)")
        loc = _prompt("City / Location (e.g., Madrid)")
        country = _prompt("Country (e.g., Spain)")
        ev_date = _prompt("Event Date (YYYY-MM-DD)", f"{year}-09-13")
        fmt_choice = _prompt("Weekend Format (normal / sprint)", "normal").lower()
        ev_fmt = "sprint_qualifying" if "sprint" in fmt_choice else "conventional"
        ov = ov[~((ov["year"] == year) & (ov["round_number"] == rnd))]
        ov = pd.concat(
            [
                ov,
                pd.DataFrame(
                    [
                        {
                            "year": year,
                            "round_number": rnd,
                            "action": "UPSERT",
                            "event_name": ev_name,
                            "location": loc,
                            "country": country,
                            "event_date": ev_date,
                            "event_format": ev_fmt,
                            "notes": "Mid-season / future calendar update",
                        }
                    ]
                ),
            ],
            ignore_index=True,
        )
        ov.to_csv(CALENDAR_OVERRIDES_CSV, index=False)
        console.print(f"[green]Saved Round {rnd} ({ev_name}, {fmt_choice.upper()}) for {year}.[/green]")


def run_data_manager() -> None:
    while True:
        console.print(
            Panel.fit(
                "[bold cyan]F1 Data & Configuration Manager[/bold cyan]\n"
                "[bold]Drivers:[/bold]\n"
                "  1. Transfer driver to another team\n"
                "  2. Add a new driver / rookie\n"
                "  3. Remove / retire a driver\n"
                "[bold]Teams:[/bold]\n"
                "  4. Add a new team\n"
                "  5. Remove a team\n"
                "  6. Rebrand / rename a team\n"
                "[bold]Power Units (PU):[/bold]\n"
                "  7. Add a new PU manufacturer / supplier\n"
                "  8. Change a team's PU manufacturer\n"
                "  9. Remove a PU supplier\n"
                " 10. Edit PU performance (deficit % / reliability)\n"
                "[bold]Regulations & Features (2028, 2029, 2030+):[/bold]\n"
                " 11. Add / update Aero & PU regulations for a year\n"
                " 12. Add a new custom numeric feature column\n"
                "[bold]Race Calendar (Auto-Sync + Mid-Season Edits):[/bold]\n"
                " 13. View / refresh race calendar for a year\n"
                " 14. Add, reschedule, or change Sprint/Normal format of a GP\n"
                " 15. Cancel / remove a GP mid-season\n"
                "  0. Done (Back / Go to Prediction)",
                title="Make Changes to Data",
            )
        )
        choice = _prompt("Select an option", "0")
        if choice == "0":
            break
        elif choice == "1":
            _transfer_or_add_driver(is_new=False)
        elif choice == "2":
            _transfer_or_add_driver(is_new=True)
        elif choice == "3":
            _remove_driver()
        elif choice == "4":
            _add_team()
        elif choice == "5":
            _remove_team()
        elif choice == "6":
            _rebrand_team()
        elif choice == "7":
            _manage_pu_supplier("add_supplier")
        elif choice == "8":
            _manage_pu_supplier("change_team_pu")
        elif choice == "9":
            _manage_pu_supplier("remove_supplier")
        elif choice == "10":
            _manage_pu_supplier("edit_perf")
        elif choice == "11":
            _edit_regulations()
        elif choice == "12":
            _add_custom_feature_column()
        elif choice == "13":
            _manage_calendar("view")
        elif choice == "14":
            _manage_calendar("upsert")
        elif choice == "15":
            _manage_calendar("remove")
        else:
            console.print("[yellow]Invalid option, please choose 0–15.[/yellow]")
