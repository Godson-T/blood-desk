"""Exercise two independent bank accounts against an isolated, persistent simulation."""
from collections import Counter
from datetime import timedelta
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

import httpx
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from bloodbank.api import create_app
from bloodbank.auth import create_access_token
from bloodbank.constants import COMPONENTS
from bloodbank.database import User, InventoryUnit
from bloodbank.simulation import CLOCK, generate_history, initialize, install
from bloodbank.routers.transfers import inbound_commitments, net_shortages


class SimulationTest(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.engine = create_engine(f"sqlite:///{folder.name}/scenario.db", connect_args={"check_same_thread": False})
        self.addCleanup(self.engine.dispose)
        self.sessions = sessionmaker(bind=self.engine, autoflush=False)
        with patch("bloodbank.simulation.get_password_hash", return_value="test"):
            initialize(self.engine, fresh=True)
        with self.sessions() as db:
            self.tokens = {u.username: "Bearer " + create_access_token({"sub": u.id}) for u in db.query(User)}
        self.open()
        self.key = (await self.client.get("/api/simulation")).json()["id"]

    def open(self):
        app = create_app("demo")
        install(app, self.sessions)
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)

    async def call(self, user, method, path, body=None, status=200):
        result = await self.client.request(method, "/api/" + path, json=body, headers={
            "Authorization": self.tokens[user], "X-Simulation-Run": self.key})
        self.assertEqual(result.status_code, status, result.text[:300])
        return result.json()

    async def plan(self):
        data = await self.call("bank1", "GET", "dashboard")
        return next(row for row in data["redistribution_recs"]
                    if row["courier_code"] == "R12" and row["blood_group"] == "O+"
                    and row["component"] == "Platelet Concentrates" and row["recommended_quantity"] == 10)

    def test_calibration(self):
        totals = Counter()
        for row in generate_history():
            self.assertLess(row["available_at"], CLOCK)
            totals[row["date"].month, row["component"]] += row["quantity_used"]
        self.assertEqual([[totals[m, product] for product in COMPONENTS[:5]] for m in (8, 9, 10)],
                         [[830, 415, 242, 18, 0], [982, 470, 299, 8, 0], [829, 385, 336, 18, 0]])

    async def test_failed_reset_preserves_reservation(self):
        await self.call("bank1", "POST", "transfers", await self.plan(), 201)
        with patch("bloodbank.simulation.populate", side_effect=HTTPException(409, "Seed failed")):
            await self.call("admin", "POST", "simulation/reset?confirmed=true", status=409)
        self.assertEqual((await self.call("bank2", "GET", "transfers"))[0]["status"], "reserved")

    async def test_restart_partial_receipt_and_reset(self):
        route = await self.plan()
        item = await self.call("bank1", "POST", "transfers", route, 201)
        await self.call("bank1", "POST", "transfers", route, 409)
        self.engine.dispose()
        initialize(self.engine, fresh=False)
        self.open()
        self.assertEqual((await self.call("bank2", "GET", "transfers"))[0]["status"], "reserved")
        for user, action in (("bank2", "approve"), ("bank1", "dispatch")):
            item = await self.call(user, "PUT", "transfers/1/" + action, {"version": item["version"]})
        receipt = {"version": item["version"], "accepted": {str(item["batches"][0]["inventory_id"]): 8},
                   "reason": "short_delivery"}
        await self.call("bank2", "PUT", "transfers/1/receive", receipt)
        await self.call("bank2", "PUT", "transfers/1/receive", receipt, 409)
        row = (await self.call("admin", "GET", "transfers"))[0]
        self.assertEqual(row["status"], "discrepancy")
        before, after = row["comparison"]["before"], row["comparison"]["after"]
        self.assertEqual((before["sender"], after["sender"]), (22, 12))
        self.assertEqual((before["receiver"], after["receiver"]), (0, 8))
        self.assertEqual((before["shortage"], after["shortage"]), (10, 2))
        self.assertEqual((after["booked"], after["capacity"]), (10, 10))
        with self.sessions() as db:
            db.info["run"] = True
            lot = db.get(InventoryUnit, row["batches"][0]["destination_inventory_id"])
            self.assertGreater(lot.acquired_date, CLOCK.date())
            key = ("O+", "Platelet Concentrates")
            early = CLOCK + timedelta(hours=2)
            self.assertEqual(net_shortages(db, {key: [(2, early, 5)]}, commitments=inbound_commitments(db, CLOCK))[key],
                             [(2, early, 5)])
        reset = "simulation/reset?confirmed=true"
        for role in ("bank1", "hospital1", "donor1"):
            await self.call(role, "POST", reset, status=403)
        await self.call("admin", "POST", "simulation/reset", status=422)
        fresh = await self.call("admin", "POST", reset)
        await self.call("admin", "POST", reset, status=409)
        await self.call("bank2", "PUT", "transfers/1/approve", {"version": 1}, 409)
        self.key = fresh["id"]
        self.assertEqual(await self.call("admin", "GET", "transfers"), [])
        self.assertEqual(await self.plan(), route)
