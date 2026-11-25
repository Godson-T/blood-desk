# BloodBank Pro — FastAPI + React + SQLite + JWT Auth + Real-Time SSE

A decision-support dashboard that predicts blood expiry & shortage risks using
ARIMA forecasting, recommends redistribution between blood banks, and now
includes role-based login and a live real-time alert feed.

See `DESIGN.md` for the full visual design specification (colors, type,
components, motion, responsive behavior) this build implements.

## Quick Start

### One command (macOS/Linux)
```bash
chmod +x run.sh
./run.sh
```
This creates the venv, installs backend deps, seeds the database (including
demo users), starts FastAPI on `:8000`, installs frontend deps, and starts
React on `:3000`.

### Manual — Backend
```bash
python -m venv venv
source venv/bin/activate        # macOS/Linux
# venv\Scripts\activate         # Windows

pip install -r backend/requirements.txt

cd backend
python seed_data.py             # one-time: seeds banks, inventory, users, donors, hospitals
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
Backend: `http://localhost:8000` — interactive docs at `http://localhost:8000/docs`

### Manual — Frontend (second terminal)
```bash
cd frontend
npm install
npm start
```
Dashboard: `http://localhost:3000`

## Demo Logins

| Role | Username | Password | What they see |
|------|----------|----------|----------------|
| Admin | `admin` | `admin123` | Full dashboard — all banks, forecasts, alerts, redistribution |
| Blood Bank | `bank1` | `bank123` | Inventory, alerts, redistribution, and pending hospital requests to fulfil |
| Hospital | `hospital1` | `hospital123` | Submit blood requests, track their status, view nearby stock |
| Donor | `donor1` | `donor123` | Register as a donor, browse donation centers, see registered donors |

Click any demo user on the login screen to auto-fill the credentials.

## What's New in This Version

| Feature | Details |
|---------|---------|
| **JWT Login** | bcrypt-hashed passwords, 8-hour tokens, role-based access |
| **4 Roles** | Admin / Blood Bank / Hospital / Donor, each with their own nav and pages |
| **Real-Time SSE** | `/api/events` streams alerts to every connected client instantly; `POST /api/alerts/test` triggers a demo event |
| **Live connection indicator** | pulsing dot on the alerts panel shows the SSE stream is actually open |
| **Auto logout** | expired tokens clear the session automatically |
| **Protected API** | every data endpoint requires `Authorization: Bearer <token>` |
| **Light/dark theme** | toggle in the header, persisted in `localStorage` |
| **Responsive nav** | sidebar -> icon rail (tablet) -> off-canvas slide-in drawer (mobile) |

## API Endpoints (interactive docs at `/docs`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/login` | - | Get a JWT |
| GET | `/api/auth/me` | required | Current user |
| GET | `/api/auth/users` | admin | List users |
| GET | `/api/events` | - | SSE stream of real-time alerts |
| POST | `/api/alerts/test` | - | Trigger a demo SSE alert |
| GET | `/api/health` | - | Health check |
| GET | `/api/blood-banks` | required | List blood banks |
| GET | `/api/inventory` | required | Inventory units |
| GET | `/api/inventory/by-group` | required | Inventory grouped by blood type |
| GET | `/api/usage-history` | required | Historical usage |
| GET | `/api/forecasts` | required | ARIMA forecast for one bank |
| GET | `/api/alerts/expiring` | required | Expiry alerts |
| GET | `/api/alerts/shortages` | required | Shortage alerts |
| GET | `/api/alerts/redistribution` | required | Redistribution recommendations |
| GET | `/api/dashboard` | required | Everything in one call |
| GET/POST | `/api/donors` | required | List / register donors |
| GET/POST | `/api/requests` | required | List / create hospital requests |
| PUT | `/api/requests/{id}/fulfill` | required | Mark a request fulfilled |

## Disclaimer

This system provides decision support only. All redistribution actions must
be authorised by a qualified blood-bank administrator. Forecasts are
probabilistic estimates and do not guarantee accuracy.
