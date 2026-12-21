from datetime import datetime, timedelta
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from bloodbank.database import AuditEntry, Base, BloodBank, InventoryUnit, User
from bloodbank.routers import operations, transfers
from bloodbank.schemas import RedistributionRecommendation


class TransfersTest(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.db = Session(engine, autoflush=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.now = datetime.now()
        self.today = self.now.date()
        self.departure = self.now + timedelta(hours=3)
        self.arrival = self.departure + timedelta(hours=4)
        self.run = ("R", 1, 2, self.departure, self.arrival, 8)
        self.source, self.destination, self.outsider = [
            User(id=i, username=str(i), hashed_password="", role="bloodbank", blood_bank_id=i)
            for i in range(1, 4)
        ]
        self.db.add_all([self.source, self.destination, self.outsider])
        self.db.add_all(BloodBank(id=i, name=str(i), city="Test") for i in range(1, 4))
        self.db.add_all(InventoryUnit(
            id=i, blood_bank_id=1, blood_group="A+", component="Whole Blood",
            acquired_date=self.today, expiry_date=self.today + timedelta(days=i + 4),
            quantity=3, reserved_quantity=1,
        ) for i in (1, 2))
        self.db.commit()
        forecasts = [dict(blood_bank_id=bank, forecast_date=self.today + timedelta(days=2),
                          component="Whole Blood", blood_group="A+", predicted_demand=amount)
                     for bank, amount in [(1, 0), (2, 4)]]
        self.enterContext(patch.object(operations, "forecast_all", return_value=forecasts))
        self.enterContext(patch.object(operations, "scheduled_runs", return_value=[self.run]))
        self.schedule = self.enterContext(patch.object(transfers, "scheduled_runs", return_value=[self.run]))
        self.proposal = RedistributionRecommendation.model_validate(operations.current_recommendations(self.db)[0])

    def reserve(self):
        return transfers.reserve(self.proposal, self.source, self.db)

    def change(self, user, action, version, **fields):
        return transfers.change(action, transfers.Update(version=version, **fields), 1, user, self.db)

    def dispatch(self):
        self.reserve()
        self.change(self.destination, "approve", 1)
        self.change(self.source, "dispatch", 2)

    def test_custody_movement_and_duplicate_protection(self):
        with self.assertRaises(HTTPException):
            transfers.reserve(self.proposal, self.destination, self.db)
        with self.assertRaises(HTTPException):
            transfers.reserve(self.proposal.model_copy(update={"recommended_quantity": 1}), self.source, self.db)
        self.reserve()
        self.assertEqual([], operations.current_recommendations(self.db))
        self.assertEqual([], transfers.list_transfers(self.outsider, self.db))
        self.assertEqual(4, transfers.available_runs(self.db, [self.run])[0][-1])
        self.assertEqual(3, self.db.get(InventoryUnit, 1).reserved_quantity)
        with self.assertRaises(HTTPException):
            self.reserve()
        with self.assertRaises(HTTPException):
            self.change(self.source, "approve", 1)
        with self.assertRaises(HTTPException):
            self.change(self.source, "dispatch", 1)
        self.change(self.destination, "approve", 1)
        self.change(self.source, "dispatch", 2)
        self.assertEqual(1, self.db.get(InventoryUnit, 1).quantity)
        self.assertEqual(1, self.db.get(InventoryUnit, 1).reserved_quantity)
        with self.assertRaises(HTTPException):
            self.change(self.source, "cancel", 3, reason="declined")
        with self.assertRaises(HTTPException):
            self.change(self.destination, "receive", 3, accepted={1: 2, 2: 3})
        self.assertEqual(0, self.db.query(InventoryUnit).filter_by(blood_bank_id=2).count())
        received = self.change(self.destination, "receive", 3, accepted={1: 2, 2: 2})
        self.assertEqual("received", received["status"])
        with self.assertRaises(HTTPException):
            self.change(self.destination, "receive", 3, accepted={1: 2, 2: 2})
        for item in received["batches"]:
            lot = self.db.get(InventoryUnit, item["destination_inventory_id"])
            self.assertEqual((2, 2, item["expiry_date"]), (lot.blood_bank_id, lot.quantity, lot.expiry_date))
        self.assertEqual({}, transfers.inbound_commitments(self.db))
        self.assertEqual(["transfer.reserve", "transfer.approve", "transfer.dispatch", "transfer.receive"],
                         [e.action for e in self.db.query(AuditEntry).order_by(AuditEntry.id)])

    def test_discrepancy_does_not_create_missing_units(self):
        self.dispatch()
        with self.assertRaises(HTTPException):
            self.change(self.destination, "receive", 3, accepted={1: 2, 2: 0})
        row = self.change(self.destination, "receive", 3, accepted={1: 2, 2: 0}, reason="damaged")
        self.assertEqual("discrepancy", row["status"])
        with self.assertRaises(HTTPException):
            self.change(self.destination, "reconcile", 4, reason="rejection_confirmed")
        row = self.change(self.source, "reconcile", 4, reason="rejection_confirmed")
        self.assertEqual("reconciled", row["status"])
        self.assertEqual(2, self.db.query(InventoryUnit).filter_by(blood_bank_id=2).one().quantity)

    def test_cancel_releases_only_own_hold_and_run_block_stops_rebooking(self):
        self.reserve()
        self.change(self.destination, "cancel", 1, reason="declined")
        self.assertEqual(1, self.db.get(InventoryUnit, 1).reserved_quantity)
        self.assertEqual([self.run], transfers.available_runs(self.db, [self.run]))
        row = self.reserve()
        transfers.change("block", transfers.Update(version=1), row["id"], self.source, self.db)
        self.assertEqual(1, self.db.get(InventoryUnit, 1).reserved_quantity)
        self.assertEqual([], transfers.available_runs(self.db, [self.run]))
        self.assertEqual([], operations.current_recommendations(self.db))

    def test_schedule_change_and_stale_versions_cannot_dispatch(self):
        self.reserve()
        self.change(self.destination, "approve", 1)
        with self.assertRaises(HTTPException):
            self.change(self.source, "dispatch", 1)
        self.schedule.return_value = []
        self.assertEqual({}, transfers.inbound_commitments(self.db))
        with self.assertRaises(HTTPException):
            self.change(self.source, "dispatch", 2)
        self.assertEqual(3, self.db.get(InventoryUnit, 1).quantity)
        self.change(self.source, "cancel", 2, reason="courier_unavailable")

    def test_expiry_day_receipt_requires_zero_acceptance_of_expired_lot(self):
        self.dispatch()
        with patch.object(transfers, "datetime") as clock:
            clock.now.return_value = self.now + timedelta(days=5)
            with self.assertRaises(HTTPException):
                self.change(self.destination, "receive", 3, accepted={1: 1, 2: 2}, reason="expired")
            row = self.change(self.destination, "receive", 3, accepted={1: 0, 2: 2}, reason="expired")
        self.assertEqual("discrepancy", row["status"])
        self.assertEqual(2, self.db.query(InventoryUnit).filter_by(blood_bank_id=2).one().quantity)

    def test_deadlines_and_in_transit_delay(self):
        self.dispatch()
        product = ("A+", "Whole Blood")
        early = self.arrival - timedelta(seconds=1)
        deficits = {product: [(2, self.arrival, 2), (2, early, 1), (2, self.today + timedelta(days=5), 4)]}
        self.assertEqual([(2, early, 1), (2, self.today + timedelta(days=5), 2)],
                         transfers.net_shortages(self.db, deficits)[product])
        late = self.proposal.latest_arrival_at + timedelta(minutes=1)
        self.change(self.source, "delay", 3, arrival_at=late)
        self.assertEqual({}, transfers.inbound_commitments(self.db))
        self.assertEqual(1, self.db.get(InventoryUnit, 1).quantity)
        self.assertEqual([], transfers.available_runs(self.db, [self.run]))
