# BloodBank Pro — FastAPI + React + SQLite + JWT Auth + Real-Time SSE

A decision-support dashboard that projects blood expiry and shortages and
recommends transfers between blood banks. It uses ARIMA or a moving average
for demand forecasts and accounts for batch expiry and transit time.

See [the redistribution implementation notes](docs/REDISTRIBUTION.md) for the
research paper, the assumption addressed in this build, and verification.

See [the product scope](PRODUCT.md) and [the design system](DESIGN.md).

## Quick Start

### One command (macOS/Linux)
```bash
chmod +x run.sh
./run.sh
```
This creates the venv, installs dependencies, seeds an empty database with
demo data, starts FastAPI on `:8000`, and starts React on `:3000`.

### Manual — Backend
```bash
python -m venv venv
source venv/bin/activate        # macOS/Linux
# venv\Scripts\activate         # Windows

pip install -r backend/requirements.txt

cd backend
python seed_data.py             # initializes an empty database with demo data
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
Backend: `http://localhost:8000` — interactive docs at `http://localhost:8000/docs`

Set `BLOODBANK_DB_PATH` to run a separate demo or test database. The seed
command preserves existing data by default. Use `--reset` only to replace
disposable demo data. Set `SECRET_KEY` to the same strong secret across backend
workers when sessions need to survive restarts.

### Manual — Frontend (second terminal)
```bash
cd frontend
npm ci
npm start
```
Dashboard: `http://localhost:3000`

## Repository layout

| Path | Responsibility |
| --- | --- |
| `frontend/src/app/` | Application shell, theme, and role navigation |
| `frontend/src/features/` | Authentication, operations, hospital requests, and donors |
| `frontend/src/shared/` | API client, reusable controls and tables, and formatting |
| `frontend/src/styles/` | Design tokens, layout, and styles |
| `backend/bloodbank/routers/` | FastAPI routes grouped by domain |
| `backend/bloodbank/planning/` | Forecasts and redistribution planning |
| `backend/tests/` | Backend regression tests |
| `docs/` | Research and implementation notes |

Run `npm run build` from `frontend` for the production bundle. It uses the
API at `http://localhost:8000` by default. Set `REACT_APP_API_URL` at build
time for a separate API host. From `backend`, run
`python -m unittest discover -s tests -v` for the regression suite.

## Demo Logins

| Role | Username | Password | What they see |
|------|----------|----------|----------------|
| Admin | `admin` | `admin123` | Full dashboard — all banks, forecasts, alerts, redistribution |
| Blood Bank | `bank1` | `bank123` | Inventory, alerts, redistribution, and pending hospital requests to fulfil |
| Hospital | `hospital1` | `hospital123` | Submit blood requests, track their status, view nearby stock |
| Donor | `donor1` | `donor123` | Register as a donor, browse donation centers, and view personal donation history |

Development builds show demo login shortcuts. Set `REACT_APP_ENABLE_DEMO_LOGIN=true`
at build time to enable them in a deployed demo.

## What's New in This Version

| Feature | Details |
|---------|---------|
| **JWT Login** | bcrypt-hashed passwords, 8-hour tokens, role-based access |
| **4 Roles** | Admin / Blood Bank / Hospital / Donor, each with their own nav and pages |
| **Real-Time SSE** | `/api/events` streams generic notifications, and admins can trigger a demo event |
| **Live connection indicator** | pulsing dot on the alerts panel shows the SSE stream is actually open |
| **Auto logout** | expired tokens clear the session automatically |
| **Protected API** | every data endpoint requires `Authorization: Bearer <token>` |
| **Light/dark theme** | toggle in the header, persisted in `localStorage` |
| **Responsive nav** | Persistent desktop navigation and a keyboard-accessible drawer on narrower screens |

## API Endpoints (interactive docs at `/docs`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | - | Get a JWT |
| GET | `/api/auth/me` | required | Current user |
| GET | `/api/auth/users` | admin | List users |
| GET | `/api/events` | - | SSE stream of real-time alerts |
| POST | `/api/alerts/test` | admin | Trigger a demo SSE alert |
| GET | `/api/health` | - | Health check |
| GET | `/api/blood-banks` | required | List blood banks |
| GET | `/api/inventory` | required | Inventory units |
| GET | `/api/inventory/by-group` | required | Inventory grouped by blood type |
| GET | `/api/inventory/regional` | required | Regional usable whole-blood stock totals by group |
| GET | `/api/usage-history` | required | Historical usage |
| GET | `/api/forecasts` | required | ARIMA forecast for one bank |
| GET | `/api/alerts/expiring` | admin or blood bank | Expiry alerts |
| GET | `/api/alerts/shortages` | admin or blood bank | Shortage alerts |
| GET | `/api/alerts/redistribution` | admin or blood bank | Redistribution recommendations |
| GET | `/api/dashboard` | admin or blood bank | Operations dashboard |
| GET/POST | `/api/donors` | GET admin, POST admin or donor | List / register donors |
| GET/POST | `/api/requests` | required | List / create hospital requests |
| PUT | `/api/requests/{id}/fulfill` | admin or blood bank | Fulfill a request from unexpired whole-blood stock |

## Disclaimer

This system provides decision support only. All redistribution actions must
be authorised by a qualified blood-bank administrator. Forecasts are
probabilistic estimates and do not guarantee accuracy.
