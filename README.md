# The Blood Desk

A blood bank planning prototype for reviewing inventory, forecasting component demand and evaluating transfers between facilities. Built with [React](frontend/src/), [FastAPI](backend/bloodbank/) and SQLite.

[Quick start](#quick-start) · [Screenshots](docs/screenshots/) · [Project report (PDF)](docs/reports/The-Blood-Desk-Report.pdf) · [Planning methods](docs/research/REDISTRIBUTION.md)

> **For retrospective evaluation only.** The default workspace uses historical hospital records. It has no live stock feed, clinical ordering connection or courier booking service.

![SMIMER Hospital monthly red cell forecast in The Blood Desk](docs/screenshots/forecasts.png)

## Quick start

Install Python 3.11 or 3.12, Node.js and npm. Clone the repository, then run the setup for your platform.

```sh
git clone https://github.com/Godson-T/blood-desk.git
cd blood-desk
```

**macOS and Linux** — Run `bash run.sh` to install dependencies and start both services.

<details>
<summary><strong>Windows (PowerShell)</strong></summary>

Start the API from the repository root.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open a second terminal at the repository root for the frontend.

```powershell
cd frontend
npm ci
$env:HOST = "127.0.0.1"
npm start
```

</details>

Open the [app](http://127.0.0.1:3000/) or [API docs](http://127.0.0.1:8000/docs). Select **Administrator** on the sign-in screen to explore all facilities.

## Local accounts

| Role | Username | Password |
| --- | --- | --- |
| Administrator | `admin` | `admin123` |
| Blood bank | `bank1`–`bank4` | `bank123` |
| Hospital | `hospital1`, `hospital2` | `hospital123` |
| Donor | `donor1` | `donor123` |

Use these accounts only on localhost. Try `bank1` for NMMC’s inventory on 30 June 2025 or `bank2` for SMIMER’s 2024 forecast compared with reported issues. Select **All groups** for the monthly forecast.

## Workspaces

| API setting | Startup script | Purpose |
| --- | --- | --- |
| `BLOODBANK_MODE=records` | `bash run.sh` | Read-only hospital records and historical forecasts. Default. |
| `BLOODBANK_MODE=demo` | `bash run.sh --demo` | Synthetic data for testing requests, approvals, dispatch and receipt. |
| `BLOODBANK_MODE=published` | `bash run.sh --published` | Public annual reports without sign-in or an operational database. |

**Why are there no transfers in records mode?** The [public records](docs/pilot/hospital-records.md) cover different hospitals and dates. They lack matching daily demand, batch expiries and courier capacity. The planner needs all three to propose a route.

### Local transfer simulation

With the backend environment active and frontend dependencies installed, run `python -m tools.transfer_demo` from `backend/`. Open [Redistribution](http://127.0.0.1:8001/#redist). The simulation preserves [SMIMER's monthly component totals](https://www.suratmunicipal.gov.in/smimer/Hospital/SHMiscellaneousStatistics) for August–October 2024. Daily demand, blood groups, four fictional banks, stock, expiry dates and couriers are simulated. Planning time stays at 1 November 2024, 10 AM IST.

Use `bank123` for both banks. Sign out between accounts or use separate browser profiles.

1. As `bank1`, reserve the 10 O+ platelet units on R12.
2. As `bank2`, approve under **Active transfers**.
3. As `bank1`, dispatch the shipment.
4. As `bank2`, record receipt and open **History** to compare stock, shortfall, expiry exposure and courier usage.

Restarts resume the shared scenario in `~/.blood-desk/transfer-simulation/scenario.sqlite3`. Only `admin` can confirm **Reset Demo** to clear simulated activity and restore the starting stock and routes. The historical records stay unchanged.

### Offline evaluation

For an authorized offline evaluation, [validate the six coded exports](docs/pilot/pilot-check.md) and [replay the daily planner](docs/pilot/hospital-records.md#daily-planning-with-authorized-coded-exports). Keep private data outside the repository.

## Tests and build

Run each command in the indicated directory with the backend virtual environment active and frontend dependencies installed.

| Directory | Command |
| --- | --- |
| `backend/` | `python -m pip install -r requirements-test.txt` |
| `backend/` | `python -m unittest discover -s tests` |
| `frontend/` | `npm test -- --watchAll=false --runInBand` |
| `frontend/` | `npm run build` |
