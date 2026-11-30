"""
Generate realistic synthetic blood-bank data.

Creates:
  - 4 blood banks
  - 8 blood groups
  - 180 days of daily usage history
  - Current inventory with different expiry dates
  - Demo users
  - Donors
  - Hospitals
  - Blood requests

Run:
    python seed_data.py
    python seed_data.py --reset  (replace existing demo data)
"""

import argparse
import random

import numpy as np

from datetime import date, timedelta, datetime

from .database import (
    engine,
    Base,
    SessionLocal,
    BloodBank,
    InventoryUnit,
    UsageLog,
    User,
    Donor,
    Donation,
    Hospital,
    BloodRequest,
)

from .auth import get_password_hash
from .constants import BLOOD_GROUPS


# ============================================================
# CONFIGURATION
# ============================================================

# Agrawal et al., PMID 25161353: donor marginals, used as a demo proxy.
ABO_SHARE = {"O": .3712, "B": .3226, "A": .2288, "AB": .0774}
GROUP_SHARE = {group: ABO_SHARE[group[:-1]] * (.9461 if group.endswith("+") else .0539)
               for group in BLOOD_GROUPS}


BLOOD_BANKS = [
    {
        "name": "City Central Blood Bank",
        "city": "Mumbai",
        "contact": "022-4000-1111",
        "capacity": 800,
    },
    {
        "name": "Northside Regional Blood Bank",
        "city": "Delhi",
        "contact": "011-4000-2222",
        "capacity": 600,
    },
    {
        "name": "East District Blood Center",
        "city": "Kolkata",
        "contact": "033-4000-3333",
        "capacity": 500,
    },
    {
        "name": "West Regional Blood Bank",
        "city": "Pune",
        "contact": "020-4000-4444",
        "capacity": 550,
    },
]


HOSPITALS = [
    {
        "name": "Metro General Hospital",
        "city": "Mumbai",
        "contact": "022-5000-1111",
    },
    {
        "name": "Sunrise Multispecialty Hospital",
        "city": "Delhi",
        "contact": "011-5000-2222",
    },
]


DONOR_NAMES = [
    ("Arjun Mehta", "9820011111", "Mumbai"),
    ("Priya Nair", "9820022222", "Mumbai"),
    ("Rohan Kapoor", "9810033333", "Delhi"),
    ("Sana Iqbal", "9810044444", "Delhi"),
    ("Debjani Sen", "9830055555", "Kolkata"),
    ("Aman Verma", "9820066666", "Pune"),
]


DEFAULT_USERS = [
    {
        "username": "admin",
        "password": "admin123",
        "role": "admin",
        "full_name": "System Admin",
    },
    {
        "username": "hospital1",
        "password": "hospital123",
        "role": "hospital",
        "full_name": "Metro General Hospital",
    },
    {
        "username": "bank1",
        "password": "bank123",
        "role": "bloodbank",
        "full_name": "City Central Blood Bank",
    },
    {
        "username": "donor1",
        "password": "donor123",
        "role": "donor",
        "full_name": "Arjun Mehta",
    },
]


SHELF_LIFE_DAYS = 35
USAGE_HISTORY_DAYS = 180


# ============================================================
# SEED
# ============================================================

def seed(*, reset=False):

    print("\n========================================")
    print("      BLOODBANK PRO DATA SEED")
    print("========================================\n")

    # Create tables
    Base.metadata.create_all(engine)

    db = SessionLocal()

    # Deterministic randomness
    random.seed(42)
    rng = np.random.default_rng(42)

    try:

        # ====================================================
        # CLEAR OLD GENERATED DATA
        # ====================================================

        if not reset and any(db.query(model.id).first() for model in (
            UsageLog, InventoryUnit, BloodRequest, Donation, Donor, Hospital, BloodBank, User
        )):
            print("Database already contains data. Skipping demo setup.")
            return
        if reset:
            for model in (Donation, UsageLog, InventoryUnit, BloodRequest, Donor, Hospital, BloodBank):
                db.query(model).delete()
            db.flush()

        # ====================================================
        # BLOOD BANKS
        # ====================================================

        print("Creating blood banks...")

        banks = []

        for i, bank_data in enumerate(BLOOD_BANKS, start=1):

            bank = BloodBank(
                id=i,
                **bank_data
            )

            db.add(bank)
            banks.append(bank)

        db.flush()

        print(f"Created {len(banks)} blood banks.")


        # ====================================================
        # HOSPITALS
        # ====================================================

        print("Creating hospitals...")

        hospitals = []

        for i, hospital_data in enumerate(HOSPITALS, start=1):

            hospital = Hospital(
                id=i,
                **hospital_data
            )

            db.add(hospital)
            hospitals.append(hospital)

        db.flush()

        print(f"Created {len(hospitals)} hospitals.")


        # ====================================================
        # DONORS
        # ====================================================

        print("Creating donors...")

        for i, (name, phone, city) in enumerate(
            DONOR_NAMES,
            start=1
        ):

            blood_group = BLOOD_GROUPS[
                i % len(BLOOD_GROUPS)
            ]

            donation_days_ago = random.randint(
                10,
                200
            )

            donor = Donor(
                id=i,
                name=name,
                phone=phone,
                blood_group=blood_group,
                city=city,
                last_donation=(
                    date.today()
                    - timedelta(days=donation_days_ago)
                ),
                eligible=1,
            )

            db.add(donor)

        db.flush()

        print(f"Created {len(DONOR_NAMES)} donors.")


        # ====================================================
        # USAGE HISTORY
        # ====================================================

        print(
            f"Creating {USAGE_HISTORY_DAYS} days "
            "of usage history..."
        )

        today = date.today()

        usage_records = 0

        shares = [GROUP_SHARE[group] for group in BLOOD_GROUPS]
        for bank in banks:
            for offset in range(USAGE_HISTORY_DAYS):
                day = today - timedelta(days=USAGE_HISTORY_DAYS - 1 - offset)
                expected = bank.capacity * .065 * (.8 if day.weekday() >= 5 else 1)
                if rng.random() < .05:
                    expected *= 1.6
                quantities = rng.multinomial(rng.poisson(expected), shares)
                for group, quantity in zip(BLOOD_GROUPS, quantities):
                    db.add(UsageLog(blood_bank_id=bank.id, blood_group=group,
                                    component="Whole Blood", date=day, quantity_used=int(quantity)))
                    usage_records += 1

        db.flush()

        print(
            f"Created {usage_records:,} usage records."
        )


        # ====================================================
        # CURRENT INVENTORY
        # ====================================================

        print("Creating current inventory...")

        inventory_records = 0

        # Deliberately vary stock cover so that routes have donors and recipients.
        occupancy = (.95, .52, .85, .40)
        for bank, fraction in zip(banks, occupancy):
            stock = rng.multinomial(round(bank.capacity * fraction), shares)
            for group, units in zip(BLOOD_GROUPS, stock):
                for amount, age in zip(rng.multinomial(units, [.12, .28, .60]),
                                       [rng.integers(29, 34), rng.integers(17, 26), rng.integers(1, 11)]):
                    if amount:
                        acquired = today - timedelta(days=int(age))
                        db.add(InventoryUnit(blood_bank_id=bank.id, blood_group=group,
                                             component="Whole Blood", quantity=int(amount),
                                             acquired_date=acquired,
                                             expiry_date=acquired + timedelta(days=SHELF_LIFE_DAYS)))
                        inventory_records += 1

        db.flush()

        print(
            f"Created {inventory_records} inventory records."
        )


        # ====================================================
        # BLOOD REQUESTS
        # ====================================================

        print("Creating blood requests...")

        priorities = [
            "normal",
            "normal",
            "normal",
            "urgent",
        ]

        statuses = [
            "pending",
            "pending",
            "pending",
            "fulfilled",
        ]

        request_count = 12

        for i in range(request_count):

            hospital_id = random.choice(
                [1, 2]
            )

            blood_group = random.choice(
                BLOOD_GROUPS
            )

            quantity = random.randint(
                2,
                10
            )

            priority = random.choice(
                priorities
            )

            status = random.choice(
                statuses
            )

            blood_bank_id = None

            if status == "fulfilled":
                blood_bank_id = random.randint(
                    1,
                    len(BLOOD_BANKS)
                )

            request = BloodRequest(
                hospital_id=hospital_id,
                blood_group=blood_group,
                quantity=quantity,
                priority=priority,
                status=status,
                blood_bank_id=blood_bank_id,
            )

            db.add(request)

        db.flush()

        print(
            f"Created {request_count} blood requests."
        )


        # ====================================================
        # USERS
        # ====================================================

        print("Creating demo users...")

        users_created = 0

        for user_data in DEFAULT_USERS:

            exists = (
                db.query(User)
                .filter(
                    User.username
                    == user_data["username"]
                )
                .first()
            )

            if not exists:

                db.add(
                    User(
                        username=user_data["username"],
                        hashed_password=get_password_hash(
                            user_data["password"]
                        ),
                        role=user_data["role"],
                        full_name=user_data["full_name"],
                    )
                )

                users_created += 1

        db.flush()
        for entry in DEFAULT_USERS:
            if entry["role"] == "donor":
                user = db.query(User).filter_by(username=entry["username"], role="donor").first()
                donor = db.query(Donor).filter_by(name=entry["full_name"]).one_or_none()
                if user and donor:
                    donor.user_id = user.id
        db.commit()

        print(
            f"Created {users_created} new users."
        )


        # ====================================================
        # SUMMARY
        # ====================================================

        total_inventory = sum(
            unit.quantity
            for unit in db.query(
                InventoryUnit
            ).all()
        )

        pending_requests = (
            db.query(BloodRequest)
            .filter(
                BloodRequest.status
                == "pending"
            )
            .count()
        )

        urgent_requests = (
            db.query(BloodRequest)
            .filter(
                BloodRequest.priority
                == "urgent",
                BloodRequest.status
                == "pending"
            )
            .count()
        )

        print("\n========================================")
        print("          SEED COMPLETE")
        print("========================================")

        print(
            f"Banks:             {len(BLOOD_BANKS)}"
        )

        print(
            f"Blood groups:      {len(BLOOD_GROUPS)}"
        )

        print(
            f"Usage history:     {USAGE_HISTORY_DAYS} days"
        )

        print(
            f"Inventory records: {inventory_records}"
        )

        print(
            f"Total units:       {total_inventory}"
        )

        print(
            f"Blood requests:    {request_count}"
        )

        print(
            f"Pending requests:  {pending_requests}"
        )

        print(
            f"Urgent requests:   {urgent_requests}"
        )

        print(
            f"Database:          {engine.url}"
        )

        print("\nDemo logins:")

        for user in DEFAULT_USERS:

            print(
                f"  {user['role']:10s}"
                f" -> "
                f"username={user['username']:10s}"
                f" password={user['password']}"
            )

        print("\n========================================\n")


    except Exception as e:

        db.rollback()

        print(
            f"\nERROR while seeding database: {e}"
        )

        raise

    finally:

        db.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="Replace existing demo data")
    seed(reset=parser.parse_args().reset)
