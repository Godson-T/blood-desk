"""Hospital and bank request transitions against isolated SQLite stock."""
from datetime import date, datetime, timedelta
from unittest import TestCase

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from bloodbank.constants import COMPONENTS
from bloodbank.database import (
    AuditEntry, Base, BloodBank, BloodRequest, Hospital, InventoryUnit,
    RequestAllocation, UsageLog, User,
)
from bloodbank.routers.requests import create_request, list_requests, update_request


class RequestTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.db = Session(engine, autoflush=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.hospital = User(id=1, role="hospital", hospital_id=1)
        self.bank = User(id=2, role="bloodbank", blood_bank_id=1)
        self.other_bank = User(id=3, role="bloodbank", blood_bank_id=2)
        self.other_hospital = User(id=4, role="hospital", hospital_id=2)
        self.admin = User(id=5, role="admin")
        self.today = date.today()
        self.deadline = datetime.now() + timedelta(days=1)
        for site in (Hospital, BloodBank):
            for i in (1, 2):
                self.db.add(site(id=i, name="Same name", city="Surat"))
        self.batch(1, 2, 3)
        self.batch(2, 3, 4)
        self.batch(3, 20, 1)  # Expires on the deadline.
        self.batch(4, 20, 4, bank=2)
        self.batch(5, 20, 4, component=COMPONENTS[0])
        self.batch(6, 20, 4, group="O-")
        self.batch(7, 20, 4, acquired=1)
        self.db.commit()

    def batch(self, key, quantity, expiry, bank=1, component="Whole Blood", group="A+", acquired=0):
        self.db.add(InventoryUnit(
            id=key, blood_bank_id=bank, blood_group=group, component=component,
            acquired_date=self.today + timedelta(days=acquired),
            expiry_date=self.today + timedelta(days=expiry), quantity=quantity,
        ))

    def create(self, user=None, **kwargs):
        data = dict(blood_group="A+", component="Whole Blood", quantity=5,
                    needed_by=self.deadline, destination_bank_id=1)
        return create_request(**{**data, **kwargs}, current_user=user or self.hospital, db=self.db).id

    def change(self, key, action, user=None, **kwargs):
        return update_request(key, action, current_user=user or self.bank, db=self.db, **kwargs)

    def stock(self):
        return [(item.quantity, item.reserved_quantity) for item in
                self.db.query(InventoryUnit).order_by(InventoryUnit.id).limit(2)]

    def denied(self, code, method, *args, **kwargs):
        with self.assertRaises(HTTPException) as error:
            method(*args, **kwargs)
        self.assertEqual(error.exception.status_code, code)

    def test_supported_products_and_validation(self):
        for component in COMPONENTS:
            key = self.create(component=component)
            self.assertEqual(component, self.db.get(BloodRequest, key).component)
        self.denied(422, self.create, component="Unknown")
        self.denied(422, self.create, blood_group="X")
        self.denied(422, self.create, needed_by=datetime.now() - timedelta(minutes=1))
        self.denied(404, self.create, destination_bank_id=10)
        self.assertEqual(len(COMPONENTS), self.db.query(AuditEntry).count())

    def test_visibility_and_authority_follow_ids_only(self):
        key = self.create()
        other = self.create(self.other_hospital, destination_bank_id=2)
        for user, expected in [(self.hospital, [key]), (self.bank, [key]),
                               (self.other_bank, [other]), (self.other_hospital, [other]),
                               (self.admin, [other, key])]:
            self.assertEqual(expected, [r.id for r in list_requests(current_user=user, db=self.db)])
        for user in (User(role="hospital"), User(role="bloodbank"), User(role="donor")):
            self.denied(403, list_requests, current_user=user, db=self.db)
        self.denied(403, self.create, hospital_id=2)
        self.denied(403, self.create, self.bank)
        self.denied(403, self.change, key, "cancel", self.other_hospital, reason="Duplicate request")
        self.denied(403, self.change, key, "cancel", self.bank, reason="Duplicate request")
        self.denied(403, self.change, key, "fulfill", self.hospital)
        self.denied(403, self.change, key, "reserve", self.other_bank)
        self.denied(403, self.change, key, "fulfill", bank_id=2)
        self.assertEqual([(2, 0), (3, 0)], self.stock())

    def test_earliest_expiry_reservation_release_partial_and_final_issue(self):
        key = self.create()
        self.change(key, "reserve", quantity=4)
        self.assertEqual([(2, 2), (3, 2)], self.stock())
        self.change(key, "release", quantity=1)
        self.assertEqual([(2, 1), (3, 2)], self.stock())
        partial = self.change(key, "fulfill", quantity=2)
        self.assertEqual(("pending", 2, 1), (partial.status, partial.fulfilled_quantity, partial.reserved_quantity))
        self.assertEqual([(1, 0), (2, 1)], self.stock())
        self.denied(409, self.change, key, "fulfill", quantity=1, expected_fulfilled=0)
        self.denied(409, self.change, key, "reject", reason="Duplicate request")
        self.assertEqual("fulfilled", self.change(key, "fulfill").status)
        self.change(key, "fulfill")  # Legacy full-issue retries have no effect.
        self.assertEqual([(0, 0), (0, 0)], self.stock())
        self.assertEqual([2, 3], [event.quantity_used for event in self.db.query(UsageLog).order_by(UsageLog.id)])
        self.assertEqual(5, sum(a.fulfilled_quantity for a in self.db.query(RequestAllocation)))
        self.assertEqual(5, self.db.query(AuditEntry).count())

    def test_other_reservations_and_invalid_batches_are_unavailable_and_failure_rolls_back(self):
        first = self.create()
        second = self.create()
        self.change(first, "reserve", quantity=3)
        self.change(second, "reserve", quantity=1)
        self.denied(409, self.change, second, "reserve", quantity=1, expected_reserved=0)
        self.denied(409, self.change, second, "fulfill", quantity=3)
        self.assertEqual([(2, 2), (3, 2)], self.stock())
        self.assertEqual(1, self.db.get(BloodRequest, second).reserved_quantity)
        self.assertEqual(0, self.db.query(UsageLog).count())
        self.assertEqual(4, self.db.query(AuditEntry).count())
        self.change(second, "fulfill", quantity=2)
        self.assertEqual([(2, 2), (1, 1)], self.stock())

    def test_closure_releases_only_own_holds_and_records_reason(self):
        self.change(self.create(), "reserve", quantity=1)
        for action, status in [("reject", "rejected"), ("unmet", "unmet"), ("cancel", "cancelled")]:
            user = self.hospital if action == "cancel" else self.bank
            key = self.create()
            self.change(key, "reserve", quantity=2)
            self.denied(422, self.change, key, action, user, reason="  ")
            reason = "Insufficient stock" if action == "unmet" else "Duplicate request"
            row = self.change(key, action, user, reason=reason)
            self.assertEqual((status, reason, 0), (row.status, row.closed_reason, row.reserved_quantity))
            self.assertEqual([(2, 1), (3, 0)], self.stock())
            self.denied(409, self.change, key, "reserve")

    def test_expired_hold_can_be_released_and_unmet_keeps_prior_issues(self):
        key = self.create()
        self.change(key, "reserve", quantity=3)
        self.change(key, "fulfill", quantity=1)
        self.db.get(InventoryUnit, 1).expiry_date = self.today
        self.db.commit()
        self.denied(409, self.change, key, "fulfill", quantity=2)
        self.change(key, "release")
        row = self.change(key, "unmet", reason="No stock valid through deadline")
        self.assertEqual((1, 0, "unmet"), (row.fulfilled_quantity, row.reserved_quantity, row.status))
        self.assertEqual([(1, 0), (3, 0)], self.stock())
