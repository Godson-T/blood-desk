"""Read-only historical workspace. No access to the simulation database."""
import json
from contextlib import contextmanager
from datetime import datetime
from tempfile import TemporaryDirectory

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from .auth import get_password_hash
from .constants import BLOOD_GROUPS, COMPONENTS
from .database import Base, BloodBank, Hospital, User
from .planning.historical import redistribution_review, replay
from .published import DATA_DIR

VASHI, SURAT = 1, 2
SITES = {
    VASHI: ("NMMC General Hospital", "Vashi"),
    SURAT: ("SMIMER Hospital", "Surat"),
    3: ("Government Medical College", "Surat"),
    4: ("AIIMS Bhubaneswar", "Bhubaneswar"),
}
STOCK_PRODUCTS = [*COMPONENTS[:3], COMPONENTS[4]]
MONTHS = [f"{year}-{month:02}" for year in range(2022, 2025) for month in range(1, 13)]


def validate_table(table, columns, keys, totals):
    rows = table["rows"]
    if (table["columns"] != columns or [row[0] for row in rows] != keys or
            any(len(row) != len(columns) or any(type(n) is not int or n < 0 for n in row[1:])
                for row in rows) or [sum(c) for c in list(zip(*rows))[1:]] != totals):
        raise ValueError("Hospital record coverage, units or totals need review")


class Records:
    def __init__(self, path=DATA_DIR / "hospital-operations.json"):
        data = json.loads(path.read_text(encoding="utf-8"))
        stock, issues = data["inventory"], data["issues"]
        validate_table(stock, ["blood_group", *STOCK_PRODUCTS],
                       ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"], [79, 180, 0, 10])
        if stock["totals"] != [79, 180, 0, 10] or stock["snapshot_at"] != "2025-06-30T12:00:00+05:30":
            raise ValueError("Unexpected NMMC snapshot")
        validate_table(issues, ["month", *COMPONENTS[:5], "Other Hospital"], MONTHS,
                       [29114, 13466, 4818, 526, 0, 5086])
        self.study = data["redistribution"]
        if (any(not item["source"].startswith("https://") for item in data.values()) or
                [self.study[key] for key in ("services", "products_redistributed", "shipments",
                 "failed_shipments", "delay_failures", "products_discarded")] != [130, 15499, 3412, 97, 42, 816]):
            raise ValueError("Unexpected study figures or provenance")
        self.sources = {k: v["source"] for k, v in data.items()}
        self.snapshot_at = stock["snapshot_at"]
        quantities = {row[0]: row[1:] for row in stock["rows"]}
        self.inventory = [
            dict(blood_bank_id=VASHI, component=product, blood_group=group,
                 total_quantity=quantities[group][i], reserved_quantity=None,
                 units_expiring_soon=None, expiry_date_soonest=None, snapshot_at=self.snapshot_at)
            for i, product in enumerate(STOCK_PRODUCTS) for group in BLOOD_GROUPS
        ]
        self.metrics = {name: replay([row[i] for row in issues["rows"]])
                        for i, name in enumerate(issues["columns"][1:], 1)}
        self.external = self.metrics.pop("Other Hospital")
        self.predictions = [
            dict(blood_bank_id=SURAT, blood_group="All groups", component=product,
                 forecast_date=m["month"], predicted_demand=m["predicted"], observed_units=m["observed"],
                 confidence_low=None, confidence_high=None, frequency="month",
                 model_used="SMIMER · Same-month mean of 2022 and 2023")
            for product, result in self.metrics.items() for m in result["months"]
        ]

    def groups(self, site=None, component=None):
        return [r for r in self.inventory if site in (None, VASHI) and component in (None, r["component"])]

    def forecasts(self, site=None):
        return self.predictions if site in (None, SURAT) else []

    def monitoring(self, site, product, group):
        if not group and site in (None, SURAT) and product in self.metrics:
            return self.metrics[product]
        return dict(frequency="month", observations=0, origin=None, start=None, end=None)

    def dashboard(self, db, site):
        stock = self.groups(site)
        forecasts = self.forecasts(site)
        review = redistribution_review(stock, forecasts, self.external if site in (None, SURAT) else None, self.study)
        return dict(
            summary=dict(source="records", read_only=True, generated_at=datetime.now().astimezone(),
                         total_blood_banks=len(SITES) if site is None else 1, total_blood_groups=len(BLOOD_GROUPS),
                         total_inventory_units=sum(r["total_quantity"] for r in stock) if stock else None,
                         total_expiring_soon=None, total_potential_shortages=None, total_redistribution_recs=0,
                         forecast_horizon_days=None, snapshot_at=self.snapshot_at if stock else None,
                         sources=self.sources, redistribution_review=review),
            blood_banks=db.query(BloodBank).order_by(BloodBank.id).all(),
            forecasts=forecasts, inventory_by_group=stock,
            forecast_quality=[dict(blood_bank_id=SURAT, blood_group="All groups", component=p,
                                   last_report="2023-12-31", months_reported=24, status="ready")
                              for p in self.metrics] if forecasts else [],
            expiry_alerts=[], shortage_alerts=[], redistribution_recs=[], usage_history=[],
        )


@contextmanager
def workspace():
    """Keep only role accounts and session audit in a temporary, isolated database."""
    from .seed import DEFAULT_USERS
    records = Records()
    with TemporaryDirectory(prefix="blood-desk-") as folder:
        engine = create_engine(f"sqlite:///{folder}/roles.db", connect_args={"check_same_thread": False})
        try:
            Base.metadata.create_all(engine)
            sessions = sessionmaker(bind=engine, info={"records": records})
            with sessions.begin() as db:
                for key, (name, city) in SITES.items():
                    db.add(BloodBank(id=key, name=name, city=city))
                    if key in (VASHI, SURAT):
                        db.add(Hospital(id=key, name=name, city=city))
                db.flush()
                # No storage capacity was published for these facilities.
                db.query(BloodBank).update({BloodBank.capacity: None})
                passwords = {}
                for account in DEFAULT_USERS:
                    name, role, password = (account[k] for k in ("username", "role", "password"))
                    if password not in passwords:
                        passwords[password] = get_password_hash(password)
                    site = int(name[-1]) if role in ("hospital", "bloodbank") else None
                    db.add(User(username=name, role=role, hashed_password=passwords[password],
                                full_name=SITES[site][0] if site else role.title(),
                                blood_bank_id=site if role == "bloodbank" else None,
                                hospital_id=site if role == "hospital" else None))
            yield sessions
        finally:
            engine.dispose()
