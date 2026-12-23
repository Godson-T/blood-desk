"""Full-stack API checks using an isolated SQLite file and a local ASGI transport."""
import asyncio
import os
from datetime import datetime, timedelta
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase, skipUnless
from unittest.mock import patch

try:
    import httpx
except ImportError:
    httpx = None

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from bloodbank import database
from bloodbank.auth import create_access_token
from bloodbank.constants import COMPONENTS
from bloodbank.database import Base, BloodBank, Hospital, InventoryUnit, User, get_db


@skipUnless(httpx, "Install httpx for the ASGI integration checks")
class DeskApi(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        engine = create_engine(f"sqlite:///{folder.name}/integration.db", connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        # Avoid initializing the local application DB while importing the API.
        with patch.object(database, "engine", engine):
            from bloodbank.api import create_app
            app = create_app("demo")
        Base.metadata.create_all(engine)
        factory = sessionmaker(bind=engine, autoflush=False)
        def session():
            with factory() as db:
                yield db
        self.enterContext(patch.dict(app.dependency_overrides, {get_db: session}))
        self.enterContext(patch.dict(os.environ, BLOODBANK_READ_ONLY="0"))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)
        self.auth = {}
        with factory() as db:
            for i, role in enumerate(["admin", "bloodbank", "hospital", "bloodbank", "hospital", "donor"], 1):
                db.add(User(id=i, role=role, username=str(i), hashed_password="disabled",
                            blood_bank_id={2: 1, 4: 2}.get(i), hospital_id={3: 1, 5: 2}.get(i)))
                self.auth[i] = {"Authorization": "Bearer " + create_access_token({"sub": i})}
            for i in (1, 2):
                db.add(BloodBank(id=i, name="Bank", city="Surat"))
                db.add(Hospital(id=i, name="Hospital", city="Surat"))
            today = datetime.now().date()
            db.add(InventoryUnit(blood_bank_id=1, blood_group="A+", component=COMPONENTS[0],
                                 acquired_date=today, expiry_date=today + timedelta(days=10), quantity=4))
            db.commit()

    async def test_default_app_requires_login_and_custom_db_is_not_seeded(self):
        from bloodbank.api import create_app
        with patch.dict(os.environ, BLOODBANK_DB_PATH="configured.db"), patch.object(database, "init_db") as init:
            app = create_app()
            async with app.router.lifespan_context(app):
                init.assert_called_once()
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
                    self.assertEqual("demo", (await client.get("/api/workspace")).json()["mode"])
                    self.assertEqual(401, (await client.get("/api/dashboard")).status_code)

    async def test_site_scope_and_competing_writes(self):
        params = dict(blood_group="A+", component=COMPONENTS[0], destination_bank_id=1,
                      needed_by=(datetime.now() + timedelta(days=1)).isoformat(), quantity=4)
        for _ in range(2):
            response = await self.client.post("/api/requests", params=params, headers=self.auth[3])
            self.assertEqual(200, response.status_code, response.text)
        for other in (4, 5):
            self.assertEqual([], (await self.client.get("/api/requests", headers=self.auth[other])).json())
        for route in ("/api/inventory?bank_id=1", "/api/audit"):
            self.assertEqual(403, (await self.client.get(route, headers=self.auth[4])).status_code)
        async def reserve(number):
            return await self.client.put(f"/api/requests/{number}/reserve", headers=self.auth[2])
        first, second = await asyncio.gather(reserve(1), reserve(2))
        self.assertEqual([200, 409], sorted([first.status_code, second.status_code]))
        stock = (await self.client.get("/api/inventory", headers=self.auth[2])).json()
        self.assertEqual(4, stock[0]["reserved_quantity"])
        result = await self.client.get("/api/dashboard", headers=self.auth[2])
        self.assertEqual(0, result.json()["summary"]["total_inventory_units"])
        changes = (await self.client.get("/api/audit", headers=self.auth[1])).json()
        self.assertEqual(1, len([event for event in changes if event["action"] == "request.reserve"]))

    async def test_read_only_and_data_boundaries(self):
        for actor in (1, 2, 3):
            report = await self.client.get("/api/evidence", headers=self.auth[actor])
            self.assertEqual(16327, report.json()["surat"][0]["total"])
        for path in ("evidence", "dashboard", "inventory", "audit", "requests", "transfers"):
            self.assertEqual(403, (await self.client.get("/api/" + path, headers=self.auth[6])).status_code)
        with patch.dict(os.environ, BLOODBANK_READ_ONLY="1"):
            self.assertTrue((await self.client.get("/api/auth/me", headers=self.auth[2])).json()["read_only"])
            for path in ("requests", "transfers", "alerts/test", "donors"):
                self.assertEqual(403, (await self.client.post("/api/" + path, headers=self.auth[1])).status_code)
            self.assertEqual(403, (await self.client.put("/api/requests/1/fulfill", headers=self.auth[2])).status_code)
