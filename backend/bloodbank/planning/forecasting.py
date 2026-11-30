"""Daily demand forecasts by facility, blood group, and component."""
from collections import defaultdict
from datetime import date, timedelta
from functools import lru_cache
from math import isfinite
import warnings

import pandas as pd
from sqlalchemy import func
from statsmodels.tools.sm_exceptions import ConvergenceWarning
from statsmodels.tsa.arima.model import ARIMA

from ..database import UsageLog

HORIZON = 14
HISTORY_DAYS = 90
MAX_HISTORY_GAP_DAYS = 14


@lru_cache(maxsize=512)
def _forecast_daily(history, horizon):
    """Reuse model fits while the daily history for this series is unchanged."""
    dates, quantities = zip(*history)
    series = pd.Series(quantities, index=pd.DatetimeIndex(dates), dtype=float)
    series = series.asfreq("D", fill_value=0)
    average = float(series.tail(14).mean())
    baseline = ((round(average, 2), None, None, "Moving average"),) * horizon
    if len(series) < 30 or series.nunique() == 1:
        return baseline

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", ConvergenceWarning)
            warnings.filterwarnings("ignore", message="Non-(stationary|invertible) starting")
            fitted = ARIMA(series, order=(2, 1, 2)).fit()
        if not fitted.mle_retvals.get("converged"):
            return baseline
        forecast = fitted.get_forecast(steps=horizon)
        rows = zip(forecast.predicted_mean, forecast.conf_int(alpha=0.2).itertuples(index=False, name=None))
        predictions = []
        for point, (low, high) in rows:
            if not all(isfinite(value) for value in (point, low, high)):
                return baseline
            predictions.append((*[round(max(0, value), 2) for value in (point, low, high)], "ARIMA(2,1,2)"))
        return tuple(predictions)
    except (ValueError, ArithmeticError):
        return baseline


def forecast_all(db, blood_bank_id=None, horizon=HORIZON, *, today=None):
    """Read all relevant usage with one grouped query, then forecast each series."""
    today = today or date.today()
    component = func.coalesce(UsageLog.component, "Whole Blood")
    query = db.query(
        UsageLog.blood_bank_id, UsageLog.blood_group, component, UsageLog.date,
        func.sum(UsageLog.quantity_used),
    ).filter(
        UsageLog.date >= today - timedelta(days=HISTORY_DAYS),
        UsageLog.date < today,
        UsageLog.quantity_used >= 0,
    )
    if blood_bank_id is not None:
        query = query.filter(UsageLog.blood_bank_id == blood_bank_id)
    fields = (UsageLog.blood_bank_id, UsageLog.blood_group, component, UsageLog.date)
    histories = defaultdict(list)
    for bank_id, group, product, usage_date, quantity in query.group_by(*fields).order_by(*fields):
        histories[bank_id, group, product].append((usage_date, quantity))

    forecasts = []
    for (bank_id, group, product), history in histories.items():
        if len(history) < 10 or (today - history[-1][0]).days > MAX_HISTORY_GAP_DAYS:
            continue
        for offset, (predicted, low, high, model) in enumerate(_forecast_daily(tuple(history), horizon), 1):
            forecasts.append({
                "blood_bank_id": bank_id,
                "blood_group": group,
                "component": product,
                "forecast_date": today + timedelta(days=offset),
                "predicted_demand": predicted,
                "confidence_low": low,
                "confidence_high": high,
                "model_used": model,
            })
    return forecasts
