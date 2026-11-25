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
    python seed.py

Safe to re-run:
    Existing generated data is cleared and recreated.
"""

import sys
import os
import random

sys.path.insert(0, os.path.dirname(__file__))

import numpy as np

from datetime import date, timedelta, datetime

from database import (
    engine,
    Base,
    SessionLocal,
    BloodBank,
    InventoryUnit,
    UsageLog,
    User,
    Donor,
    Hospital,
    BloodRequest,
)

from auth import get_password_hash


# ============================================================
# CONFIGURATION
# ============================================================

BLOOD_GROUPS = [
    "O+",
    "O-",
    "A+",
    "A-",
    "B+",
    "B-",
    "AB+",
    "AB-",
]


GROUP_WEIGHTS = {
    "O+": 1.30,
    "O-": 1.00,
    "A+": 1.15,
    "A-": 0.90,
    "B+": 1.05,
    "B-": 0.95,
    "AB+": 1.10,
    "AB-": 0.80,
}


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

def seed():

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

        print("Clearing old data...")

        db.query(UsageLog).delete()
        db.query(InventoryUnit).delete()
        db.query(BloodRequest).delete()
        db.query(Donor).delete()
        db.query(Hospital).delete()
        db.query(BloodBank).delete()

        db.commit()

        print("Old data cleared.\n")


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

        db.commit()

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

        db.commit()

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

        db.commit()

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

        for bank in banks:

            for group in BLOOD_GROUPS:

                weight = GROUP_WEIGHTS[group]

                for day_offset in range(
                    USAGE_HISTORY_DAYS
                ):

                    current_date = (
                        today
                        - timedelta(
                            days=(
                                USAGE_HISTORY_DAYS
                                - 1
                                - day_offset
                            )
                        )
                    )

                    # Base usage
                    base_usage = (
                        rng.uniform(3, 8)
                        * weight
                    )

                    # Lower weekend demand
                    if current_date.weekday() >= 5:
                        base_usage *= 0.80

                    # Occasional emergency spike
                    if rng.random() < 0.05:

                        base_usage *= rng.uniform(
                            1.5,
                            2.5
                        )

                    quantity = max(
                        1,
                        int(round(base_usage))
                    )

                    db.add(
                        UsageLog(
                            blood_bank_id=bank.id,
                            blood_group=group,
                            component="Whole Blood",
                            date=current_date,
                            quantity_used=quantity,
                        )
                    )

                    usage_records += 1

        db.commit()

        print(
            f"Created {usage_records:,} usage records."
        )


        # ====================================================
        # CURRENT INVENTORY
        # ====================================================

        print("Creating current inventory...")

        inventory_records = 0

        for bank in banks:

            for group in BLOOD_GROUPS:

                weight = GROUP_WEIGHTS[group]

                # --------------------------------------------
                # EXPIRING SOON
                # 2–6 days remaining
                # --------------------------------------------

                acquired_days_ago = random.randint(
                    29,
                    33
                )

                acquired_date = (
                    today
                    - timedelta(
                        days=acquired_days_ago
                    )
                )

                expiry_date = (
                    acquired_date
                    + timedelta(
                        days=SHELF_LIFE_DAYS
                    )
                )

                quantity = int(
                    random.uniform(5, 20)
                    * weight
                )

                db.add(
                    InventoryUnit(
                        blood_bank_id=bank.id,
                        blood_group=group,
                        component="Whole Blood",
                        quantity=quantity,
                        acquired_date=acquired_date,
                        expiry_date=expiry_date,
                    )
                )

                inventory_records += 1


                # --------------------------------------------
                # MEDIUM AGE
                # 10–18 days remaining
                # --------------------------------------------

                acquired_days_ago = random.randint(
                    17,
                    25
                )

                acquired_date = (
                    today
                    - timedelta(
                        days=acquired_days_ago
                    )
                )

                expiry_date = (
                    acquired_date
                    + timedelta(
                        days=SHELF_LIFE_DAYS
                    )
                )

                quantity = int(
                    random.uniform(10, 35)
                    * weight
                )

                db.add(
                    InventoryUnit(
                        blood_bank_id=bank.id,
                        blood_group=group,
                        component="Whole Blood",
                        quantity=quantity,
                        acquired_date=acquired_date,
                        expiry_date=expiry_date,
                    )
                )

                inventory_records += 1


                # --------------------------------------------
                # FRESH STOCK
                # 25–35 days remaining
                # --------------------------------------------

                acquired_days_ago = random.randint(
                    1,
                    10
                )

                acquired_date = (
                    today
                    - timedelta(
                        days=acquired_days_ago
                    )
                )

                expiry_date = (
                    acquired_date
                    + timedelta(
                        days=SHELF_LIFE_DAYS
                    )
                )

                quantity = int(
                    random.uniform(15, 60)
                    * weight
                )

                db.add(
                    InventoryUnit(
                        blood_bank_id=bank.id,
                        blood_group=group,
                        component="Whole Blood",
                        quantity=quantity,
                        acquired_date=acquired_date,
                        expiry_date=expiry_date,
                    )
                )

                inventory_records += 1

        db.commit()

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

        db.commit()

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


if __name__ == "__main__":
    seed()