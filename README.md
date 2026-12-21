# The Blood Desk

The local app opens with a sign-in screen for administrators, blood banks, hospitals and donors. Sign in with the [local accounts](#local-accounts) below. Administrators, blood banks and hospitals can open **Hospital data** for published figures. The default `records` workspace uses historical hospital publications in the existing forecast, inventory and redistribution workflows. It is read-only. No live hospital or courier service is connected. See [records and daily planning](docs/pilot/hospital-records.md).

[Project report (PDF)](docs/reports/The-Blood-Desk-Report.pdf) | [Local setup](#run-locally) | [Evaluation accounts](#local-accounts) | [Planning methods](docs/research/REDISTRIBUTION.md)

![Monthly issue forecast for SMIMER Hospital](docs/screenshots/forecasts.png)

[Sign in](docs/screenshots/login.png) | [Overview](docs/screenshots/dashboard.png) | [Inventory](docs/screenshots/inventory.png) | [Redistribution](docs/screenshots/redistribution.png)

## Data sources

| Institution | Reporting period | Published activity |
| --- | --- | --- |
| [SMIMER, Surat](https://www.suratmunicipal.gov.in/smimer/Hospital/SHMiscellaneousStatistics) | 2022–2024 | Monthly component issues and a separate outside-hospital series |
| [NMMC General Hospital, Vashi](https://uatapp.nmmconline.in/backend/common/api/file/preview?filePath=%2Fvar%2Fnmmc%2Fdocs%2FcontentManagement%2F_01-07-2025-13-14-14_Blood+Stock+30-06-2025.pdf) | 30 June 2025, noon IST | Available units by group and product |
| [Ontario redistribution study](https://pubmed.ncbi.nlm.nih.gov/38752381/) | 2012–2020 | Aggregate shipment outcomes used for context only |
| [Government Medical College, Surat](https://gmcsurat.in/doku.php?id=ihbt%3Astart) | Calendar years 2023–2025 | Six components and the annual units issued |
| [AIIMS Bhubaneswar 2023–24](https://aiimsbhubaneswar.nic.in/wp-content/uploads/2025/06/Annual-Report-23-24-1.pdf#page=256) and [2024–25](https://aiimsbhubaneswar.nic.in/wp-content/uploads/2026/01/Annual-Report-24-25-Englishnew-1.pdf#page=256) | April to March | Screening, collections, crossmatching, preparation, requisitions and units issued |

The [source files](backend/bloodbank/data/) contain aggregate counts transcribed from the linked reports. [Validation](backend/bloodbank/published.py) checks expected periods, attribution, nonnegative counts and the sum of Surat’s six components. The AIIMS reports repeat three figures. Both years remain visible as published. Requisitions count requests and may cover multiple units.

Annual totals cannot establish today's supply, shortages, wastage or possible transfers. The application never expands them into daily hospital records.

## Run locally

Use Python 3.11 or 3.12, Node.js and npm. On macOS or Linux, run `bash run.sh` from the repository root. For manual setup, including Windows, start the API in one terminal and React in another.

**API** (from the project root, with a Python virtual environment active)

```sh
python -m pip install -r backend/requirements.txt
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**Frontend** (from the project root)

```sh
cd frontend
npm ci
npm start
```

Open [the dashboard](http://127.0.0.1:3000/) or [API documentation](http://127.0.0.1:8000/docs). The default creates temporary role accounts and keeps the simulation database separate. To use the historical workspace, unset `BLOODBANK_MODE` or set it to `records` before restarting the API. For a different API address set `REACT_APP_API_URL` before starting or building React.

## Local accounts

Select a role on the local login screen to fill in its credentials, then select **Sign in**. Keep evaluation accounts on loopback. The default workspace uses historical records.

| Role | Demo username | Demo password |
| --- | --- | --- |
| Administrator | `admin` | `admin123` |
| Blood bank | `bank1` through `bank4` | `bank123` |
| Hospital | `hospital1` or `hospital2` | `hospital123` |
| Donor | `donor1` | `donor123` |

For the public records review, `bank1` covers NMMC inventory and `bank2` covers SMIMER forecasts. `bank3` and `bank4` correspond to the annual reports only. These are evaluation accounts. The admin sees all sources. No user is a real hospital representative.

## Optional simulation

Use `bash run.sh --demo` or set `BLOODBANK_MODE=demo` explicitly to use the writable synthetic sandbox. Its fictional facilities, generated time series and sample timetable are for testing. The pooled Surat mix only sets the relative frequency of simulated components. Use different bank accounts for sender and receiver approvals. Reservations hold stock and courier capacity inside the simulation. Dispatch, receipt and discrepancies require staff actions. No external bookings are made.

Seeding preserves a populated database by default. The generated history ends the day before seeding. If stale, create a fresh disposable database by setting `BLOODBANK_DB_PATH` to a new file and run `python seed_data.py` from `backend` before starting the API. Custom database paths are never automatically seeded. The default is `backend/demo.db`. To block workflow updates, set `BLOODBANK_READ_ONLY=1` after seeding. Login events are still recorded.

## Optional reports-only deployment

Use `bash run.sh --published` or set `BLOODBANK_MODE=published` on the API before starting it. This separate view needs only `backend/requirements-published.txt`. It exposes three read-only endpoints, skips database initialization and omits login. The supplied Procfile selects it to keep the local demo accounts off public deployments.

## Project map

| Path | Purpose |
| --- | --- |
| [Backend](backend/bloodbank/) | API configuration, public report validation, demo roles, planning and storage |
| [Frontend](frontend/src/) | Published dashboard, separate demo workspaces and shared interface |
| [Offline tools](backend/tools/) | Validate and replay local hospital data, reproduce simulation studies |
| [Tests](backend/tests/) | Public mode, API, reporting quality, inventory, transfers and pilot validation |
| [Pilot checker](backend/tools/pilot_check.py) and [templates](docs/templates/) | Offline validation of six coded hospital exports |
| [Hospital evaluation](docs/pilot/hospital-readiness.md) and [pilot data request](docs/pilot/hospital-pilot.md) | Evidence, limitations and evaluation scope |
| [Planning methods](docs/research/REDISTRIBUTION.md) and [research priorities](docs/research/PLANNING_RESEARCH.md) | Simulation assumptions, algorithms and reproducible experiments |
| [Product](docs/product/PRODUCT.md) and [design](docs/product/DESIGN.md) | Workspace responsibilities and interface conventions |

Keep hospital exports, databases, credentials and generated reports outside the repository. The [pilot checker](docs/pilot/pilot-check.md) is a separate local tool for authorized retrospective analysis. It never loads an extract into the web app.

## Verification

Install `backend/requirements-test.txt`, then run `python -m unittest discover -s tests -v` in `backend`. In `frontend`, run `npm test -- --watchAll=false --runInBand` and `npm run build`. The [recorded scenario](docs/research/desk-scenarios.json) and [date audit](docs/research/desk-date-check.json) measure synthetic workloads only.
