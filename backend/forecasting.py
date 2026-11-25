"""
Forecasting module.
  1. Baseline model  – simple moving average (fallback / comparison)
  2. ARIMA model     – statsmodels.tsa.arima.model.ARIMA

Forecast horizon: 14 days (HORIZON below).
"""
import pandas as pd
import numpy as np
from datetime import date, timedelta
from typing import List

from database import UsageLog

HORIZON = 14   # days


# ---------------------------------------------------------------------------
def _build_series(db, blood_bank_id: int, blood_group: str) -> pd.Series:
    """Return a daily time-series of usage for one bank + group."""
    rows = (
        db.query(UsageLog.date, UsageLog.quantity_used)
        .filter(
            UsageLog.blood_bank_id == blood_bank_id,
            UsageLog.blood_group == blood_group,
        )
        .order_by(UsageLog.date)
        .all()
    )
    if len(rows) < 10:
        return pd.Series(dtype=float)

    s = pd.Series(
        [r[1] for r in rows],
        index=pd.date_range(rows[0][0], rows[-1][0], freq="D"),
    )
    s = s.reindex(pd.date_range(rows[0][0], rows[-1][0], freq="D"), fill_value=0)
    return s


# ---------------------------------------------------------------------------
def baseline_forecast(series: pd.Series, horizon: int) -> List[dict]:
    """Simple moving-average baseline (last 14 days)."""
    if series.empty:
        return []
    window = min(14, len(series))
    base = series.tail(window).mean()
    return [
        {
            "predicted_demand": round(float(base), 2),
            "confidence_low": round(float(base * 0.75), 2),
            "confidence_high": round(float(base * 1.25), 2),
            "model": "Baseline (Moving Average)",
        }
        for _ in range(horizon)
    ]


def arima_forecast(series: pd.Series, horizon: int) -> List[dict]:
    """
    ARIMA(2,1,2) forecast. Falls back to baseline on error.
    Returns a list of dicts: one per forecast day.
    """
    if series.empty or len(series) < 30:
        return baseline_forecast(series, horizon)

    try:
        from statsmodels.tsa.arima.model import ARIMA

        model = ARIMA(series, order=(2, 1, 2), trend="c")
        fitted = model.fit()

        result = fitted.forecast(steps=horizon)
        conf = fitted.conf_int(alpha=0.2)   # 80% CI
        conf = np.array(conf)

        preds = []
        for i in range(horizon):
            point = float(result.iloc[i])
            lo = float(conf[i][0]) if i < len(conf) else point * 0.8
            hi = float(conf[i][1]) if i < len(conf) else point * 1.2
            point = max(0, round(point, 2))
            lo = max(0, round(lo, 2))
            hi = max(0, round(hi, 2))
            preds.append({
                "predicted_demand": point,
                "confidence_low": lo,
                "confidence_high": hi,
                "model": "ARIMA(2,1,2)",
            })
        return preds

    except Exception:
        return baseline_forecast(series, horizon)


# ---------------------------------------------------------------------------
def forecast_all(db, blood_bank_id: int, horizon: int = HORIZON) -> List[dict]:
    """
    Forecast every blood group for a given blood bank.
    Returns a flat list of dicts, one per (blood_group, forecast_day).
    """
    blood_groups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]
    all_forecasts = []
    today = date.today()

    for group in blood_groups:
        series = _build_series(db, blood_bank_id, group)
        if series.empty:
            continue

        fc = arima_forecast(series, horizon)

        for i, entry in enumerate(fc):
            all_forecasts.append({
                "blood_bank_id": blood_bank_id,
                "blood_group": group,
                "component": "Whole Blood",
                "forecast_date": today + timedelta(days=i + 1),
                "predicted_demand": entry["predicted_demand"],
                "confidence_low": entry["confidence_low"],
                "confidence_high": entry["confidence_high"],
                "model_used": entry["model"],
            })

    return all_forecasts
