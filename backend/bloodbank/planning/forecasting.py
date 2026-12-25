"""Daily demand forecasts by facility, blood group, and component."""
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from math import isfinite
from statistics import mean
from typing import NamedTuple
import warnings

import numpy as np
import pandas as pd
from sqlalchemy import case, func, or_
from statsmodels.tsa.arima.model import ARIMA

from ..constants import BLOOD_GROUPS
from ..database import UsageLog

HORIZON = 14
HISTORY_DAYS = 90
MIN_REPORT_DAYS = 14


@lru_cache(maxsize=512)
def _forecast_daily(history, horizon):
    """Reuse model fits while the daily history for this series is unchanged."""
    dates, quantities = zip(*history)
    series = pd.Series(quantities, index=pd.DatetimeIndex(dates), dtype=float)
    # Only complete calendar sequences enter this function. Never impute a
    # missing hospital report as a confirmed zero.
    series = series.asfreq("D")
    if series.isna().any():
        raise ValueError("The forecast requires a complete daily series.")
    average = float(series.tail(14).mean())
    baseline = ((round(average, 2), None, None, "Moving average"),) * horizon
    # A single recent issue can drive a large extrapolation in integrated
    # models. Use the full observed rate for intermittent series instead.
    if len(series) >= 30 and (series > 0).sum() < MIN_REPORT_DAYS:
        return ((round(float(series.mean()), 2), None, None, "Historical daily rate"),) * horizon
    if len(series) < 30 or series.nunique() == 1:
        return baseline

    try:
        with warnings.catch_warnings():
            # Fit in bounded time across the network. Retain statsmodels'
            # stationarity and invertibility checks, which raise ValueError.
            warnings.filterwarnings("ignore", message="Provided .* has been differenced")
            fitted = ARIMA(series, order=(2, 1, 2)).fit(method="hannan_rissanen")
        # Yesterday is the last observation. Step one estimates today, while
        # the first planning date is tomorrow. Skip today for bounds as well.
        forecast = fitted.get_forecast(steps=horizon + 1)
        rows = zip(forecast.predicted_mean.iloc[1:],
                   forecast.conf_int(alpha=0.2).iloc[1:].itertuples(index=False, name=None))
        predictions = []
        for point, (low, high) in rows:
            if not all(isfinite(value) for value in (point, low, high)):
                return baseline
            predictions.append((*[round(max(0, value), 2) for value in (point, low, high)], "ARIMA(2,1,2)"))
        return tuple(predictions)
    except (ValueError, ArithmeticError, np.linalg.LinAlgError):
        return baseline


class DailyReport(NamedTuple):
    day: date
    units: int
    invalid: int
    incomplete: int
    source: str
    last_source: str


def _daily_reports(db, start, end, as_of, blood_bank_id, component, group):
    """Read [start, end) as known at as_of. Exclude later deliveries of historical data."""
    # Raw issues may repeat on the same date. A bad line invalidates the day
    # even if other entries sum to a nonnegative total.
    event = (UsageLog.source == "fulfillment") & (UsageLog.report_status == "event")
    complete = (UsageLog.report_status == "complete") & (UsageLog.source != "fulfillment")
    # The demo creates extra issue events for user actions. Only the demo
    # feed may include those events, and a real daily report must exist too.
    source = case((event, "demo"), else_=UsageLog.source)
    invalid_line = or_(UsageLog.quantity_used < 0, UsageLog.source.is_(None),
                       func.trim(UsageLog.source) == "",
                       (UsageLog.source != "demo") & UsageLog.available_at.is_(None))
    query = db.query(
        UsageLog.blood_bank_id, UsageLog.blood_group, UsageLog.component, UsageLog.date,
        func.sum(UsageLog.quantity_used),
        func.max(case((invalid_line, 1), else_=0)),
        func.max(case((or_(complete, event), 0), else_=1)),
        func.min(source), func.max(source),
        func.max(case((complete, 1), else_=0)),
    ).filter(
        UsageLog.date >= start,
        UsageLog.date < end,
        or_(UsageLog.available_at.is_(None), UsageLog.available_at <= as_of),
    )
    if blood_bank_id is not None:
        query = query.filter(UsageLog.blood_bank_id == blood_bank_id)
    if component is not None:
        query = query.filter(UsageLog.component == component)
    if group is not None:
        query = query.filter(UsageLog.blood_group == group)
    fields = (UsageLog.blood_bank_id, UsageLog.blood_group, UsageLog.component, UsageLog.date)
    histories = defaultdict(list)
    for site, blood_group, product, *report in query.group_by(*fields).order_by(*fields):
        day, quantity, invalid, incomplete, first, last, reported = report
        histories[site, blood_group, product].append(
            DailyReport(day, quantity, invalid, incomplete or not reported, first, last)
        )
    return histories


def _quality(key, reports, today):
    bank_id, group, product = key
    latest = reports[-1].day
    missing = (today - reports[0].day).days - len(reports)
    sources = {source for row in reports for source in (row.source, row.last_source)}
    status = "ready"
    if (not product or not product.strip() or group not in BLOOD_GROUPS
            or len(sources) != 1 or any(row.invalid for row in reports)):
        status = "invalid"
    elif latest != today - timedelta(days=1):
        status = "stale"
    elif missing or any(row.incomplete for row in reports):
        status = "incomplete"
    elif len(reports) < MIN_REPORT_DAYS:
        status = "insufficient"
    return {
        "blood_bank_id": bank_id, "blood_group": group, "component": product,
        "status": status, "last_report": latest, "days_reported": len(reports),
        "missing_days": missing,
    }


def forecast_all(db, blood_bank_id=None, horizon=HORIZON, *, today=None, quality=None,
                 as_of=None, component=None, group=None):
    """Use only completed daily reports through yesterday to forecast tomorrow onward."""
    today = today or date.today()
    as_of = as_of or min(datetime.now(), datetime.combine(today, time.max))
    histories = _daily_reports(db, today - timedelta(days=HISTORY_DAYS), today, as_of,
                               blood_bank_id, component, group)
    # A facility that stopped reporting before the training window must
    # remain visible to the operator without fitting on historical data.
    if quality is not None:
        keys = (UsageLog.blood_bank_id, UsageLog.blood_group, UsageLog.component)
        older = db.query(*keys, func.max(UsageLog.date)).filter(
            UsageLog.date < today - timedelta(days=HISTORY_DAYS),
            or_(UsageLog.available_at.is_(None), UsageLog.available_at <= as_of),
        )
        for column, value in zip(keys, (blood_bank_id, group, component)):
            if value is not None:
                older = older.filter(column == value)
        for site, blood_group, product, latest in older.group_by(*keys):
            if (site, blood_group, product) not in histories:
                quality.append({
                    "blood_bank_id": site, "blood_group": blood_group, "component": product,
                    "status": "stale", "last_report": latest, "days_reported": 0,
                    "missing_days": HISTORY_DAYS,
                })
    return _predict(histories, today, horizon, quality)


def _predict(histories, today, horizon, quality=None):
    forecasts = []
    for key, reports in histories.items():
        state = _quality(key, reports, today)
        if quality is not None:
            quality.append(state)
        if state["status"] != "ready":
            continue
        bank_id, blood_group, product = key
        history = tuple((row.day, row.units) for row in reports)
        for offset, (predicted, low, high, model) in enumerate(_forecast_daily(history, horizon), 1):
            forecasts.append({
                "blood_bank_id": bank_id,
                "blood_group": blood_group,
                "component": product,
                "forecast_date": today + timedelta(days=offset),
                "predicted_demand": predicted,
                "confidence_low": low,
                "confidence_high": high,
                "model_used": model,
            })
    return forecasts


def forecast_monitoring(db, *, component, blood_bank_id=None, group=None, now=None):
    """Replay one forecast as of the equivalent reporting time 15 days ago.

    Only complete site/group series with all 14 actuals are scored. This
    measures held-out usage, not unmet requests or historical saved decisions.
    """
    now = now or db.info.get("clock") or datetime.now()
    cutoff = now - timedelta(days=HORIZON + 1)
    origin = cutoff.date()
    start = origin + timedelta(days=1)
    training = _daily_reports(db, origin - timedelta(days=HISTORY_DAYS), origin, cutoff,
                              blood_bank_id, component, group)
    actuals = _daily_reports(db, start, now.date(), now, blood_bank_id, component, group)
    matched = {}
    for key, history in training.items():
        observed = actuals.get(key, [])
        if (len(observed) == HORIZON and _quality(key, observed, now.date())["status"] == "ready"
                and observed[0].source == history[0].source):
            matched[key] = history

    predictions = _predict(matched, origin, HORIZON)
    daily_means = {key: round(mean(day.units for day in reports[-14:]), 2)
                   for key, reports in matched.items()}
    errors, baseline_errors, covered = [], [], []
    for prediction in predictions:
        key = prediction["blood_bank_id"], prediction["blood_group"], prediction["component"]
        actual = actuals[key][(prediction["forecast_date"] - start).days].units
        errors.append(prediction["predicted_demand"] - actual)
        baseline_errors.append(abs(daily_means[key] - actual))
        low, high = prediction["confidence_low"], prediction["confidence_high"]
        if low is not None and high is not None:
            covered.append(low <= actual <= high)
    return {
        "origin": origin, "start": start, "end": now.date() - timedelta(days=1),
        "observations": len(errors), "series_scored": len(errors) // HORIZON,
        "series_seen": len(set(training) | set(actuals)),
        "mae": round(mean(map(abs, errors)), 3) if errors else None,
        "bias": round(mean(errors), 3) if errors else None,
        "baseline_mae": round(mean(baseline_errors), 3) if errors else None,
        "intervals": len(covered),
        "coverage_pct": round(100 * mean(covered), 1) if covered else None,
    }
