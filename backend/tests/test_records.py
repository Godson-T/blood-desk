from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import httpx

from bloodbank.api import create_app
from bloodbank.constants import COMPONENTS
from bloodbank.planning.historical import replay
from bloodbank.records import Records
from bloodbank.published import DATA_DIR


class RecordChecks(IsolatedAsyncioTestCase):
    def test_holdout_never_used_as_input(self):
        a, b = [1] * 12 + [4] * 12, [0] * 12
        for actual in (b, [50] * 12):
            self.assertEqual([r["predicted"] for r in replay(a + actual)["months"]], [2.5] * 12)
        self.assertIsNone(replay(a + b)["wape_pct"])

    def test_bad_sources_fail_closed(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / "invalid.json"
            for key in ("issues", "inventory"):
                data = json.loads((DATA_DIR / "hospital-operations.json").read_text(encoding="utf-8"))
                data[key]["rows"][0] = data[key]["rows"][1]
                path.write_text(json.dumps(data), encoding="utf-8")
                with self.assertRaises(ValueError):
                    Records(path)

    def test_reported_values(self):
        r = Records()
        self.assertEqual(len(r.inventory), 32)
        self.assertEqual(len(r.forecasts()), 60)
        self.assertEqual(r.metrics[COMPONENTS[0]]["mae"], 100.375)
        self.assertEqual(r.metrics[COMPONENTS[0]]["baseline_mae"], 90.5)
        self.assertEqual(sum(m["observed"] for m in r.external["months"]), 1741)
        self.assertEqual(r.groups(2), [])
        self.assertEqual(r.forecasts(1), [])
        self.assertFalse(r.monitoring(None, COMPONENTS[0], "A+")["observations"])

    async def test_role_workflows(self):
        async def login(user, password):
            token = (await client.post("/api/auth/login", json=dict(username=user, password=password))).json()
            self.assertTrue(token["read_only"])
            client.headers["Authorization"] = "Bearer " + token["access_token"]
            self.assertTrue((await client.get("/api/auth/me")).json()["read_only"])

        self.enterContext(patch("bloodbank.seed.seed", side_effect=AssertionError))
        self.enterContext(patch("bloodbank.routers.operations.scheduled_runs", side_effect=AssertionError))
        app = create_app("records")
        async with app.router.lifespan_context(app), httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            self.assertEqual((await client.get("/api/dashboard")).status_code, 401)
            await login("admin", "admin123")
            data = (await client.get("/api/dashboard")).json()
            summary = data["summary"]
            self.assertEqual(summary["total_inventory_units"], 269)
            self.assertIsNone(summary["total_potential_shortages"])
            self.assertIsNone(summary["total_expiring_soon"])
            review = summary["redistribution_review"]
            self.assertEqual(review["status"], "blocked")
            self.assertEqual(review["units_without_expiry"], 269)
            self.assertEqual(review["delay_share_of_failures_pct"], 43.3)
            self.assertEqual((await client.get("/api/alerts/redistribution")).json(), [])
            self.assertEqual((await client.get("/api/usage-history")).json(), [])
            self.assertEqual((await client.post("/api/alerts/test")).status_code, 403)
            await login("bank1", "bank123")
            self.assertEqual((await client.get("/api/dashboard")).json()["forecasts"], [])
            self.assertEqual((await client.get("/api/forecasts?bank_id=2")).status_code, 403)
            await login("bank2", "bank123")
            self.assertEqual((await client.get("/api/dashboard")).json()["inventory_by_group"], [])
            self.assertEqual((await client.get("/api/forecasts?bank_id=2")).json()["forecasts"][0]["observed_units"], 744)
            await login("hospital1", "hospital123")
            inventory = (await client.get("/api/inventory/regional")).json()
            self.assertEqual(sum(row["total_quantity"] for row in inventory), 79)
            self.assertTrue(all(row["reserved_quantity"] is None for row in inventory))
            self.assertEqual((await client.get("/api/dashboard")).status_code, 403)
            await login("donor1", "donor123")
            self.assertEqual((await client.get("/api/inventory/regional")).status_code, 403)
