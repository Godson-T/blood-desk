"""Hospital planning safeguards independent of the local demo database."""
from datetime import date, datetime, time, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from bloodbank.constants import COMPONENTS
from bloodbank.database import Base, BloodBank, BloodRequest, InventoryUnit, User
from bloodbank.planning.forecasting import _forecast_daily
from bloodbank.planning.redistribution import live_batches, project_inventory, redistribution_recs
from bloodbank.published import DATA_DIR, issues, reports
from bloodbank.routers.operations import dashboard, scope

TODAY = date(2026, 12, 1)
TOMORROW = TODAY + timedelta(days=1)
DUE = datetime.combine(TOMORROW, time(9))
NAMES = {1: "West", 2: "East"}
RCC = COMPONENTS[0]


def order(**changes):
    return BloodRequest(**dict(dict(destination_bank_id=2, blood_group="O+", component=RCC, status="pending",
                                    needed_by=DUE, quantity=6, fulfilled_quantity=0, reserved_quantity=0), **changes))


def prediction(bank, amount):
    return dict(blood_bank_id=bank, blood_group="O+", component=RCC, forecast_date=TOMORROW,
                predicted_demand=amount)


def stock(bank, amount, reserved=0):
    return InventoryUnit(blood_bank_id=bank, blood_group="O+", component=RCC,
                         acquired_date=TODAY, expiry_date=TODAY + timedelta(days=10),
                         quantity=amount, reserved_quantity=reserved)


class HospitalPlanningTests(TestCase):
    def test_exact_deadline_and_commitment_replacing_forecast(self):
        orders = [order(fulfilled_quantity=1, reserved_quantity=2)]
        alerts, supply, gaps = project_inventory([stock(1, 4)], NAMES,
            [prediction(1, 1), prediction(2, 4)], orders=orders, today=TODAY)
        self.assertEqual(3, alerts[0]["shortage_amount"])
        def plan(arrival):
            return redistribution_recs(NAMES, supply, gaps, TODAY,
                runs=[("TRIP", 1, 2, DUE - timedelta(hours=1), arrival, 8)])
        self.assertEqual([], plan(DUE + timedelta(seconds=1)))
        self.assertEqual(3, plan(DUE)[0]["recommended_quantity"])
        self.assertEqual(DUE, plan(DUE)[0]["latest_arrival_at"])

    def test_known_orders_do_not_authorize_surplus_without_history(self):
        _, supply, _ = project_inventory([stock(2, 8)], NAMES, [], orders=[order()], today=TODAY)
        self.assertFalse(supply)

    def test_fully_reserved_stock_cannot_cover_another_request(self):
        with Session(create_engine("sqlite://")) as db:
            Base.metadata.create_all(db.bind)
            row = stock(2, 6, 6)
            db.add(row)
            db.commit()
            batches = live_batches(db, TODAY)
            alerts, supplies, _ = project_inventory(batches, NAMES, [prediction(2, 4)],
                orders=[order(reserved_quantity=6), order(quantity=2)], today=TODAY)
            self.assertEqual(2, alerts[0]["shortage_amount"])
            self.assertFalse(supplies)
            self.assertEqual((6, 6), (row.quantity, row.reserved_quantity))

    def test_clinical_dashboard_scoped_by_id_even_for_identical_names(self):
        with Session(create_engine("sqlite://")) as db:
            Base.metadata.create_all(db.bind)
            for bank in NAMES:
                db.add(BloodBank(id=bank, name="Same", city="Same"))
            db.add_all([stock(1, 5), stock(2, 15)])
            db.commit()
            user = User(role="bloodbank", blood_bank_id=1, full_name="Same")
            with self.assertRaises(HTTPException):
                scope(user, 2)
            with patch("bloodbank.routers.operations.date") as clock:
                clock.today.return_value = TODAY
                with patch("bloodbank.routers.operations.planning_state",
                           return_value=(db.query(BloodBank).all(), live_batches(db, TODAY), [], [], [], [])):
                    response = dashboard(user, db)
            self.assertEqual(5, response.summary.total_inventory_units)
            self.assertEqual(48, len(response.inventory_by_group))
            self.assertNotIn("donors", response.model_dump())

    def test_one_issue_cannot_produce_a_unit_every_day(self):
        data = tuple((TODAY - timedelta(days=i), int(i == 1)) for i in range(90, 0, -1))
        rows = _forecast_daily(data, 14)
        self.assertLess(sum(r[0] for r in rows), 1)
        self.assertEqual("Historical daily rate", rows[0][3])

    def test_published_totals_and_independent_denominators(self):
        self.assertEqual([16327, 18013, 16536], [r["total"] for r in issues()])
        other = reports()["bhubaneswar"][1]
        self.assertEqual((31462, 30872), (other["requisitions_received"], other["component_units_issued"]))
        with TemporaryDirectory() as folder:
            damaged = Path(folder) / "invalid.csv"
            damaged.write_text((DATA_DIR / "gmc-surat-issues.csv").read_text().replace("10589", "10588"))
            with self.assertRaises(ValueError):
                issues(damaged)
