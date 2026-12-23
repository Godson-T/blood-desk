"""Reproduce the project report on a fresh, isolated synthetic database.

Run python -m tools.report_scenarios from backend with the backend requirements installed.
It never opens the working database, even if BLOODBANK_DB_PATH is set.
"""

import json
import os
from collections import Counter
from contextlib import redirect_stdout
from datetime import date, datetime, timedelta
from math import sqrt
from statistics import mean, median
from time import perf_counter
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

CUTOFF = datetime(2026, 11, 30, 18)
TODAY = CUTOFF.date()


class ScenarioDate(date):
    @classmethod
    def today(cls):
        return TODAY


def backtest(db):
    """Score the shipped forecast and two benchmarks on the same complete synthetic panel."""
    from bloodbank.database import UsageLog
    from bloodbank.planning.forecasting import HORIZON, forecast_all

    usage = Counter()
    for entry in db.query(UsageLog):
        key = (entry.blood_bank_id, entry.blood_group, entry.component, entry.date)
        usage[key] += entry.quantity_used

    series = {key[:3] for key in usage}
    errors = {"application": [], "mean_14": [], "weekday_4": []}
    actual = 0
    folds = []
    for window in range(4, 0, -1):
        origin = TODAY - timedelta(days=HORIZON * window + 1)
        predicted = forecast_all(db, today=origin)
        if len(predicted) != len(series) * HORIZON:
            raise ValueError("The complete seeded panel is required for this evaluation.")
        absolute = Counter()
        for row in predicted:
            product = (row["blood_bank_id"], row["blood_group"], row["component"])
            target = row["forecast_date"]

            def observed(day):
                key = (*product, day)
                if key not in usage:
                    raise ValueError(f"Missing seeded observation for {key}")
                return usage[key]

            # Each method sees only days strictly before this forecast origin.
            last_weekday = target - timedelta(days=7)
            while last_weekday >= origin:
                last_weekday -= timedelta(days=7)
            estimates = {
                "application": row["predicted_demand"],
                "mean_14": mean(observed(origin - timedelta(days=i)) for i in range(1, 15)),
                "weekday_4": mean(observed(last_weekday - timedelta(weeks=i)) for i in range(4)),
            }
            truth = observed(target)
            actual += truth
            for method, estimate in estimates.items():
                error = round(estimate, 2) - truth
                errors[method].append(error)
                absolute[method] += abs(error)
        folds.append({
            "origin": origin.isoformat(),
            "mae": {k: round(v / len(predicted), 4) for k, v in absolute.items()},
        })
    return {
        "folds": folds,
        "observations": len(errors["application"]),
        "actual_units": actual,
        "metrics": {
            method: {
                "mae": round(mean(abs(e) for e in values), 4),
                "rmse": round(sqrt(mean(e ** 2 for e in values)), 4),
                "wape_percent": round(100 * sum(abs(e) for e in values) / actual, 2),
            }
            for method, values in errors.items()
        },
    }


def evaluate(db):
    from sqlalchemy import func
    from bloodbank.database import BloodBank, BloodRequest, UsageLog
    from bloodbank.planning.forecasting import forecast_all
    from bloodbank.planning.redistribution import (
        expiry_alerts, live_batches, project_inventory, redistribution_recs, scheduled_runs,
    )

    names = dict(db.query(BloodBank.id, BloodBank.name).all())
    batches = live_batches(db, TODAY)
    started = perf_counter()
    forecasts = forecast_all(db, today=TODAY)
    cold_seconds = perf_counter() - started
    repeated = []
    for _ in range(5):
        started = perf_counter()
        again = forecast_all(db, today=TODAY)
        repeated.append(perf_counter() - started)
        if again != forecasts:
            raise AssertionError("A repeated call changed forecasts without a change in history.")
    alerts, supplies, deficits = project_inventory(batches, names, forecasts, orders=db.query(BloodRequest).all(), today=TODAY)
    schedule = Path(__file__).resolve().parents[1] / "bloodbank" / "planning" / "courier_schedule.json"
    runs = scheduled_runs(TODAY, path=schedule, now=CUTOFF)
    short = sum(row["shortage_amount"] for row in alerts)

    def solve(available_runs):
        return redistribution_recs(names, supplies, deficits, TODAY, runs=available_runs, lead_days=1)

    def summarize(plan):
        units = sum(row["recommended_quantity"] for row in plan)
        departures = {(row["courier_code"], row["departure_at"]) for row in plan}
        return dict(proposals=len(plan), units=units, runs=len(departures), uncovered=short - units)

    plan = solve(runs)
    by_capacity = {}
    for capacity in (0, 1, 2, 3, 4, 5, 8, 10, 20):
        scenario = [(*run[:5], capacity) for run in runs] if capacity else []
        by_capacity[capacity] = summarize(solve(scenario))

    def breakdown(bank=None, group=None):
        def matches(bank_id, blood_group):
            return (bank is None or bank == bank_id) and (group is None or group == blood_group)

        stock = sum(b.quantity for b in batches if matches(b.blood_bank_id, b.blood_group))
        gap = sum(a["shortage_amount"] for a in alerts if matches(a["blood_bank_id"], a["blood_group"]))
        incoming = sum(r["recommended_quantity"] for r in plan if matches(r["to_bank_id"], r["blood_group"]))
        outgoing = sum(r["recommended_quantity"] for r in plan if matches(r["from_bank_id"], r["blood_group"]))
        return dict(stock=stock, gap=gap, incoming=incoming, outgoing=outgoing, residual=gap - incoming)

    usage = db.query(func.count(UsageLog.id), func.sum(UsageLog.quantity_used)).one()
    baseline = summarize(solve(None))
    baseline["runs"] = None
    return {
        "cutoff": CUTOFF.isoformat(),
        "usage_rows": usage[0],
        "usage_units": usage[1],
        "models_by_forecast_row": Counter(row["model_used"] for row in forecasts),
        "forecast_units": round(sum(row["predicted_demand"] for row in forecasts), 2),
        "batches": len(batches),
        "inventory": sum(b.quantity for b in batches),
        "expiring_in_seven_days": sum(
            row["quantity_at_risk"] for row in expiry_alerts(batches, names, TODAY)
            if row["days_until_expiry"] <= 7
        ),
        "shortage_pairs": len(alerts),
        "gap": short,
        "unallocated_after_local_use": sum(q for rows in supplies.values() for _, q in rows),
        "scheduled_runs": len(runs),
        "default_plan": summarize(plan),
        "by_facility": {name: breakdown(bank=key) for key, name in names.items()},
        "by_group": {group: breakdown(group=group) for group in sorted({r["blood_group"] for r in forecasts})},
        "by_capacity": by_capacity,
        "without_lane": {
            code: summarize(solve([r for r in runs if r[0] != code]))
            for code in sorted({r[0] for r in runs})
        },
        "one_day_unlimited": baseline,
        "forecast_timing_ms": {
            "first": round(cold_seconds * 1000, 1),
            "median_of_five_repeats": round(median(repeated) * 1000, 1),
        },
        "backtest": backtest(db),
    }


def main():
    # Configure the database before importing the application's SQLAlchemy engine.
    with TemporaryDirectory() as folder:
        os.environ["BLOODBANK_DB_PATH"] = str(Path(folder) / "scenario.db")
        from bloodbank import seed
        from bloodbank.database import SessionLocal, engine

        try:
            with patch.object(seed, "date", ScenarioDate), redirect_stdout(StringIO()):
                seed.seed()
            with SessionLocal() as db:
                print(json.dumps(evaluate(db), indent=2))
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
