from datetime import datetime, timedelta
from unittest import TestCase
from unittest.mock import patch

import pandas as pd
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from bloodbank.database import Base, BloodBank, UsageLog, User
from bloodbank.planning import forecasting as fc
from bloodbank.routers.monitoring import monitoring

NOW = datetime(2026, 11, 30, 12)
TODAY = NOW.date()
PRODUCT = "Whole Blood"


class ForecastChecks(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.addCleanup(fc._forecast_daily.cache_clear)

    def log(self, age, quantity=2, **kwargs):
        fields = dict(blood_bank_id=1, blood_group="O+", component=PRODUCT,
                      date=TODAY - timedelta(days=age), quantity_used=quantity)
        self.db.add(UsageLog(**{**fields, **kwargs}))

    def test_correct_prediction_step_for_estimate_and_limits(self):
        for age in range(1, 41):
            self.log(age, age % 7)
        self.log(0, 300)
        self.log(-1, 500)
        with patch.object(fc, "ARIMA") as model:
            fitted = model.return_value.fit.return_value
            forecast = fitted.get_forecast.return_value
            forecast.predicted_mean = pd.Series([99, 4, 7])
            forecast.conf_int.return_value = pd.DataFrame([[95, 101], [-1, 8], [3, 10]])
            rows = fc.forecast_all(self.db, today=TODAY, horizon=2)
            self.assertEqual(TODAY - timedelta(days=1), model.call_args.args[0].index[-1].date())
            fitted.get_forecast.assert_called_once_with(steps=3)
            forecast.conf_int.assert_called_once_with(alpha=0.2)
        self.assertEqual([
            (TODAY + timedelta(days=1), 4, 0, 8),
            (TODAY + timedelta(days=2), 7, 3, 10),
        ], [(r["forecast_date"], r["predicted_demand"], r["confidence_low"],
             r["confidence_high"]) for r in rows])

    def test_only_complete_consistent_series_are_used(self):
        for age in range(1, 16):
            self.log(age)
            if age != 5:
                self.log(age, blood_bank_id=2)
            self.log(age + 1, blood_bank_id=3)
            self.log(age, blood_bank_id=4, report_status="partial" if age == 6 else "complete")
            self.log(age, blood_bank_id=5)
            self.log(age, blood_bank_id=6, source="partner", available_at=NOW)
            self.log(age, blood_bank_id=7, source="partner")
        self.log(1, -1, blood_bank_id=5)
        self.log(1, blood_bank_id=6)
        self.log(1, blood_bank_id=8)
        self.log(105, blood_bank_id=9)
        self.log(1, source="fulfillment", report_status="event", available_at=NOW)
        quality = []
        rows = fc.forecast_all(self.db, today=TODAY, as_of=NOW, quality=quality)
        self.assertEqual({1: "ready", 2: "incomplete", 3: "stale", 4: "incomplete",
                          5: "invalid", 6: "invalid", 7: "invalid", 8: "insufficient", 9: "stale"},
                         {q["blood_bank_id"]: q["status"] for q in quality})
        self.assertEqual(1, next(q for q in quality if q["blood_bank_id"] == 2)["missing_days"])
        self.assertEqual(14, len(rows))
        self.assertEqual({2.14}, {row["predicted_demand"] for row in rows})
        self.assertIsNone(rows[0]["confidence_low"])
        self.assertIsNone(rows[0]["confidence_high"])

    def test_replay_excludes_late_training_data_and_incomplete_outcomes(self):
        for age in range(1, 30):
            for bank in (1, 2, 3):
                if bank == 3 and age == 7:
                    continue
                known = NOW - timedelta(days=age - 1)
                if bank == 2 and age == 18:
                    known = NOW
                self.log(age, 6 if age <= 14 else 2, source="partner", available_at=known,
                         blood_bank_id=bank)
        self.log(15, 200)
        report = fc.forecast_monitoring(self.db, now=NOW, component=PRODUCT)
        self.assertEqual(TODAY - timedelta(days=14), report["start"])
        self.assertEqual(TODAY - timedelta(days=1), report["end"])
        self.assertEqual(14, report["observations"])
        self.assertEqual(1, report["series_scored"])
        self.assertEqual(3, report["series_seen"])
        self.assertEqual(4, report["mae"])
        self.assertEqual(4, report["baseline_mae"])
        self.assertEqual(-4, report["bias"])
        self.assertIsNone(report["coverage_pct"])
        empty = fc.forecast_monitoring(self.db, now=NOW, component=PRODUCT, group="O-")
        self.assertEqual(0, empty["observations"])
        self.assertIsNone(empty["mae"])

    def test_monitoring_scope_and_filters(self):
        self.db.add(BloodBank(id=1, name="East", city="City"))
        bank = User(role="bloodbank", blood_bank_id=1)
        with patch("bloodbank.routers.monitoring.forecast_monitoring") as replay:
            monitoring(PRODUCT, group="O+", current_user=bank, db=self.db)
            replay.assert_called_once_with(self.db, component=PRODUCT, blood_bank_id=1, group="O+")
        for user, filters, status in [
            (User(role="bloodbank"), {}, 403), (bank, {"bank_id": 2}, 403),
            (User(role="admin"), {"bank_id": 2}, 404), (bank, {"group": "unknown"}, 422),
        ]:
            with self.assertRaises(HTTPException) as caught:
                monitoring(PRODUCT, current_user=user, db=self.db, **filters)
            self.assertEqual(status, caught.exception.status_code)
