"""Compare the former date offset with the corrected ARIMA replay on demo data.

Both arms use the current estimator, seed and quality rules. Only the
assignment of prediction steps to planning dates differs.
"""
import json
import os
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from . import report_scenarios as scenario


def compare(db):
    from bloodbank.planning import forecasting
    from statsmodels.tsa.arima.model import ARIMAResults

    original = ARIMAResults.get_forecast

    def former_offset(model, *args, **kwargs):
        result = original(model, *args, **kwargs)
        # The corrected code skips step one (today). Move step one into
        # tomorrow's position to reproduce the old labels for this arm only.
        return SimpleNamespace(
            predicted_mean=result.predicted_mean.shift(1),
            conf_int=lambda alpha: result.conf_int(alpha=alpha).shift(1),
        )

    def run():
        result = scenario.evaluate(db)
        return {k: result[k] for k in ("backtest", "gap", "default_plan", "one_day_unlimited")}

    forecasting._forecast_daily.cache_clear()
    try:
        with patch.object(ARIMAResults, "get_forecast", former_offset):
            baseline = run()
    finally:
        forecasting._forecast_daily.cache_clear()
    corrected = run()
    return {"data": "Synthetic. Complete daily reports only.", "cutoff": scenario.CUTOFF.isoformat(),
            "former_offset": baseline, "date_aligned_replay": corrected}


def main():
    with TemporaryDirectory() as directory:
        os.environ["BLOODBANK_DB_PATH"] = str(Path(directory) / "audit.db")
        from bloodbank import seed
        from bloodbank.database import SessionLocal, engine

        try:
            with patch.object(seed, "date", scenario.ScenarioDate), redirect_stdout(StringIO()):
                seed.seed()
            with SessionLocal() as db:
                print(json.dumps(compare(db), indent=2))
        finally:
            engine.dispose()


if __name__ == "__main__":
    main()
