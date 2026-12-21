"""Forecast published monthly issues. Never manufacture daily or group observations."""
from datetime import date
from statistics import mean


def replay(values, target_year=2024):
    """Fixed origin. Only preceding calendar years are passed to the estimator."""
    if len(values) != 36:
        raise ValueError("Two complete training years and one evaluation year are required")
    first, previous, actual = values[:12], values[12:24], values[24:]
    prediction = [mean(pair) for pair in zip(first, previous)]
    errors = [p - y for p, y in zip(prediction, actual)]
    baseline = [abs(p - y) for p, y in zip(previous, actual)]
    return {
        "origin": date(target_year - 1, 12, 31),
        "start": date(target_year, 1, 1), "end": date(target_year, 12, 31),
        "observations": 12, "series_seen": 1, "series_scored": 1,
        "mae": round(mean(map(abs, errors)), 3), "bias": round(mean(errors), 3),
        "baseline_mae": round(mean(baseline), 3),
        "wape_pct": round(100 * sum(map(abs, errors)) / sum(actual), 2) if sum(actual) else None,
        "intervals": 0, "coverage_pct": None, "frequency": "month",
        "months": [dict(month=date(target_year, month, 1), predicted=p, observed=y, baseline=b)
                   for month, (p, y, b) in enumerate(zip(prediction, actual, previous), 1)],
    }


def redistribution_review(stock, forecasts, outside, study):
    """Screen evidence before routing. Aggregate issues aren't itemized transport orders."""
    unknown_expiry = sum(row["total_quantity"] for row in stock if row["expiry_date_soonest"] is None)
    missing = []
    if not stock:
        missing.append("No local stock report")
    elif unknown_expiry:
        missing.append(f"{unknown_expiry} reported units have no batch expiry")
    if not forecasts or any(row["frequency"] != "day" for row in forecasts):
        missing.append("No matching daily demand by group")
    if not {r["blood_bank_id"] for r in stock} & {r["blood_bank_id"] for r in forecasts}:
        missing.append("No facility with both records")
    # A historical report can never authorize a booking, even if all counts are present.
    missing.append("No dated courier capacity or reservations")
    return dict(
        status="blocked", reasons=missing, units_without_expiry=unknown_expiry,
        external_issues=outside, benchmark=study,
        delay_share_of_failures_pct=round(100 * study["delay_failures"] / study["failed_shipments"], 1),
    )
