from datetime import date, datetime, time, timedelta
from unittest import TestCase

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from bloodbank.planning.redistribution import live_batches, project_inventory, redistribution_recs
from bloodbank.database import Base, InventoryUnit, UsageLog
from bloodbank.planning.forecasting import forecast_all


TODAY = date(2026, 11, 30)
NAMES = {1: "Source A", 2: "Destination A", 3: "Destination B", 4: "Source B"}
WHOLE_BLOOD = "Whole Blood"


def batch(batch_id, bank, expiry_days, quantity, component=WHOLE_BLOOD):
    return InventoryUnit(
        id=batch_id, blood_bank_id=bank, blood_group="O+", component=component,
        acquired_date=TODAY, expiry_date=TODAY + timedelta(days=expiry_days), quantity=quantity,
    )


def forecast(bank, day, units, component=WHOLE_BLOOD):
    return {
        "blood_bank_id": bank, "blood_group": "O+", "component": component,
        "forecast_date": TODAY + timedelta(days=day), "predicted_demand": units,
    }


class RedistributionTests(TestCase):
    def test_reserves_local_demand_and_never_allocates_stock_twice(self):
        stock = [batch(1, 1, 5, 6), batch(2, 1, 6, 3)]
        forecasts = [forecast(1, 1, 4), forecast(2, 2, 4), forecast(3, 2, 4)]
        alerts, supplies, shortages = project_inventory(stock, NAMES, forecasts)
        plan = redistribution_recs(NAMES, supplies, shortages, TODAY)
        self.assertEqual({2: 4, 3: 4}, {a["blood_bank_id"]: a["shortage_amount"] for a in alerts})
        self.assertEqual(5, sum(route["recommended_quantity"] for route in plan))
        for route in plan:
            self.assertLessEqual(route["recommended_quantity"], 4)
        self.assertEqual(2, sum(
            part["quantity"] for route in plan for part in route["quantity_by_expiry"]
            if part["expiry_date"] == stock[0].expiry_date
        ))

    def test_matches_multiple_sources_to_one_deficit_without_overfilling(self):
        stock = [batch(1, 1, 5, 3), batch(2, 4, 6, 3)]
        forecasts = [forecast(1, 1, 0), forecast(4, 1, 0), forecast(2, 3, 4)]
        _, supplies, shortages = project_inventory(stock, NAMES, forecasts)
        plan = redistribution_recs(NAMES, supplies, shortages, TODAY)
        self.assertEqual([(1, 3), (4, 1)], [
            (route["from_bank_id"], route["recommended_quantity"]) for route in plan
        ])

    def test_allocates_short_dated_stock_only_to_early_demand(self):
        stock = [batch(1, 1, 3, 2), batch(2, 1, 5, 2)]
        forecasts = [forecast(1, 1, 0), forecast(2, 4, 2), forecast(3, 2, 2)]
        _, supplies, shortages = project_inventory(stock, NAMES, forecasts)
        plan = redistribution_recs(NAMES, supplies, shortages, TODAY, lead_days=2)
        self.assertEqual([(3, 2), (2, 2)], [
            (route["to_bank_id"], route["recommended_quantity"]) for route in plan
        ])
        delayed = redistribution_recs(NAMES, supplies, shortages, TODAY, lead_days=3)
        self.assertEqual([2], [route["to_bank_id"] for route in delayed])

    def test_shared_courier_capacity_and_lane_closure(self):
        stock = [batch(1, 1, 5, 8), batch(2, 1, 5, 8, "Platelets")]
        forecasts = [forecast(bank, 2, units, product) for product in (WHOLE_BLOOD, "Platelets")
                     for bank, units in ((1, 0), (2, 8))]
        _, supplies, shortages = project_inventory(stock, NAMES, forecasts)
        departure = datetime.combine(TODAY, time(16))
        run = ("R12", 1, 2, departure, departure + timedelta(days=1), 10)
        plan = redistribution_recs(NAMES, supplies, shortages, TODAY, runs=[run])
        self.assertEqual(10, sum(row["recommended_quantity"] for row in plan))
        self.assertEqual({"R12"}, {row["courier_code"] for row in plan})
        self.assertEqual([], redistribution_recs(NAMES, supplies, shortages, TODAY, runs=[]))
        late = (*run[:4], departure + timedelta(days=3), 10)
        self.assertEqual([], redistribution_recs(NAMES, supplies, shortages, TODAY, runs=[late]))

    def test_requires_exact_component_and_source_history(self):
        stock = [batch(1, 1, 5, 4, "Platelets"), batch(2, 4, 8, 4)]
        forecasts = [forecast(1, 1, 0, "Platelets"), forecast(2, 2, 5)]
        _, supplies, shortages = project_inventory(stock, NAMES, forecasts)
        self.assertEqual([], redistribution_recs(NAMES, supplies, shortages, TODAY))

    def test_local_expiry_and_fractional_daily_demand(self):
        stock = [batch(1, 1, 2, 8)]
        forecasts = [forecast(1, day, 0.5) for day in range(1, 5)]
        alerts, _, _ = project_inventory(stock, NAMES, forecasts)
        self.assertEqual(2, alerts[0]["predicted_demand"])
        self.assertEqual(1, alerts[0]["available_stock"])
        self.assertEqual(1, alerts[0]["shortage_amount"])

    def test_live_inventory_excludes_expired_empty_and_future_batches(self):
        with Session(create_engine("sqlite://")) as db:
            Base.metadata.create_all(db.bind)
            future = batch(4, 1, 8, 5)
            future.acquired_date = TODAY + timedelta(days=1)
            db.add_all([batch(1, 1, 0, 5), batch(2, 1, 5, 0), batch(3, 1, 5, 5), future])
            db.commit()
            self.assertEqual([3], [unit.id for unit in live_batches(db, TODAY)])


class ForecastTests(TestCase):
    def test_aggregates_duplicate_days_and_excludes_gaps_without_mixing_components(self):
        with Session(create_engine("sqlite://")) as db:
            Base.metadata.create_all(db.bind)
            for offset in range(1, 15):
                for component, quantity in ((WHOLE_BLOOD, 1), (WHOLE_BLOOD, 2), ("Platelets", 10)):
                    if offset != 5 or component != WHOLE_BLOOD:
                        db.add(UsageLog(
                            blood_bank_id=1, blood_group="O+", component=component,
                            date=TODAY - timedelta(days=offset), quantity_used=quantity,
                        ))
            db.commit()
            results = forecast_all(db, 1, horizon=2, today=TODAY)
            self.assertEqual(
                {"Platelets": [10, 10], WHOLE_BLOOD: []},
                {product: [row["predicted_demand"] for row in results if row["component"] == product]
                 for product in ("Platelets", WHOLE_BLOOD)},
            )
            db.add(UsageLog(blood_bank_id=1, blood_group="O+", component=WHOLE_BLOOD,
                            date=TODAY - timedelta(days=5), quantity_used=0))
            db.commit()
            repaired = forecast_all(db, 1, horizon=2, today=TODAY, component=WHOLE_BLOOD)
            self.assertEqual([2.79, 2.79], [row["predicted_demand"] for row in repaired])
            self.assertEqual([], forecast_all(db, 1, today=TODAY + timedelta(days=15)))
