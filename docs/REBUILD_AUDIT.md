# BloodBank Pro — Frontend Rebuild Audit

**Date:** 2025-11-25  
**Branch:** `claude/preptracker-persistence-auth-8fc97a`  
**Prepared for:** Phase 0 Discovery (no edits yet)

---

## 1. Current Structure & Framework Versions

| Item | Value |
|------|-------|
| **Framework** | React 18.2.0 (Create React App / react-scripts 5.0.1) |
| **Language** | JavaScript (ES6+, JSX) — no TypeScript |
| **Bundler** | Webpack (via react-scripts / CRA) |
| **CSS** | Custom CSS with CSS custom properties (design tokens) — no Tailwind |
| **Charts** | Chart.js 4.4.1 + react-chartjs-2 5.2.0 |
| **Icons** | lucide-react 0.294.0 |
| **HTTP Client** | axios 1.6.2 |
| **Auth** | JWT in localStorage, role-based routing |
| **Real-time** | Server-Sent Events (SSE) via `EventSource` |
| **Package Manager** | npm (package-lock.json present) |
| **Backend** | FastAPI 0.109.0 (separate `backend/` folder) |

**Project Root:**
```
blood-bank-system-v2/
├── backend/           # FastAPI (not in scope for this rebuild)
├── frontend/          # React CRA app
│   ├── public/
│   ├── src/
│   │   ├── components/    # 13 components
│   │   ├── pages/         # 4 page components
│   │   ├── context/       # AuthContext
│   │   ├── services/      # api.js
│   │   ├── styles/        # App.css (1,642 lines)
│   │   ├── App.js
│   │   └── index.js
│   ├── package.json
│   ├── package-lock.json
│   └── .env
├── DESIGN.md          # Design spec (light + dark, clinical SaaS)
├── README.md
└── run.sh
```

---

## 2. File Inventory (frontend/src/)

### Referenced / Imported (Keep)

| File | Role | Imports |
|------|------|---------|
| `index.js` | Entry point | App |
| `App.js` | Root + Auth gate | AuthContext, LoginPage, AuthenticatedApp, App.css |
| `context/AuthContext.jsx` | Auth provider + hook | — |
| `AuthenticatedApp.jsx` | Shell + role routing | api, Sidebar, Header, RealtimeAlerts, 4 pages |
| `services/api.js` | Axios instance + all endpoints | — |
| `pages/LoginPage.jsx` | Login + demo creds | api, AuthContext |
| `pages/BloodBankPage.jsx` | Blood bank role dashboard | 9 components, api |
| `pages/HospitalPage.jsx` | Hospital role dashboard | api |
| `pages/AdminPage.jsx` | Admin role dashboard | 11 components |
| `pages/DonorPage.jsx` | Donor role dashboard | api, DonorRewards |
| `components/Sidebar.jsx` | Navigation (role-based) | lucide-react |
| `components/Header.jsx` | Top bar + theme toggle | lucide-react |
| `components/LiveOperationsConsole.jsx` | Hero metrics panel | — |
| `components/NeedsAttention.jsx` | Triage panel | lucide-react |
| `components/ExpiryMonitor.jsx` | Compact expiry widget | lucide-react |
| `components/Charts.jsx` | 6 chart components | Chart.js, react-chartjs-2 |
| `components/AlertsTable.jsx` | 2 paginated tables | lucide-react |
| `components/RedistributionPanel.jsx` | Transfer recs table | lucide-react |
| `components/DonorRewards.jsx` | 2 reward panels | api, lucide-react |
| `components/RealtimeAlerts.jsx` | SSE alert feed | api |
| `styles/App.css` | **All styling** (1,642 lines) | — |

### Unreferenced / Orphaned (Remove)

| File | Reason |
|------|--------|
| `frontend/node_modules/` | Entire folder — committed build artifact, not source |
| `venv/` | Python venv — backend artifact, not frontend source |
| `frontend/build/` (if exists) | CRA build output — not in git but should be ignored |
| `frontend/coverage/` (if exists) | Test coverage — not in git but should be ignored |

> No source files in `frontend/src/` are unreferenced. Every component/page is imported somewhere.

---

## 3. Hardcoded Demo Credentials & Mock Data

| Location | Issue |
|----------|-------|
| `LoginPage.jsx:6-11` | `DEMO_USERS` array with 4 username/password/role combinations exposed in client bundle |
| `LoginPage.jsx:79-95` | Quick-login buttons render credentials in UI; passwords printed in hint text |
| `README.md:43-52` | Documents demo creds for manual testing |

**No environment flag guards these.** They ship in production builds.

---

## 4. Data Contradictions / Inconsistencies (from DESIGN.md vs. Implementation)

| # | Contradiction | Location |
|---|---------------|----------|
| 1 | DESIGN.md specifies **teal primary** (`#0891b2` / `#22d3ee`) but `App.css` uses **blue** (`#388BFD`) as primary throughout | `App.css:35-37` vs DESIGN.md |
| 2 | DESIGN.md: `--color-critical` only for severity, never branding. `App.css` uses red for droplet logo + login mark (branding) | `App.css:552, 1501` |
| 3 | DESIGN.md: spacing scale `4·8·12·16·20·24·32·48·64`. `App.css` uses `--space-1..8` = `4·8·12·16·20·24·32·48` (missing 64) | `App.css:74-81` |
| 4 | DESIGN.md: card radius `14px`. `App.css` uses `--radius-md: 8px`, `--radius-lg: 10px` | `App.css:84-87` |
| 5 | DESIGN.md: KPI value `32px`. `App.css` uses `led-digital-number: 32px` only in LiveOps; elsewhere inconsistent | `App.css:719-726` |
| 6 | DESIGN.md: font `Inter` only. `App.css` adds `JetBrains Mono` — acceptable for data but not in spec | `App.css:90-91` |
| 7 | DESIGN.md: sidebar `240px` / `72px`. `App.css` uses `220px` fixed | `App.css:429` |
| 8 | DESIGN.md: elevation shadows 3 tiers. `App.css` defines 3 but values differ | `App.css:68-71` |
| 9 | DESIGN.md: `prefers-reduced-motion` media query specified. `App.css` **missing** this block | — |
| 10 | DESIGN.md: table card fallback on mobile (card-per-row). `App.css` only uses `overflow-x: auto` | `App.css:1041-1043` |

---

## 5. Files to Remove

| File | Reason |
|------|--------|
| `frontend/node_modules/` | Committed dependencies — should be in `.gitignore`, not repo |
| `venv/` | Backend virtual environment — not frontend source |
| `DEMO_USERS` in `LoginPage.jsx` | Hardcoded credentials — must be behind env flag |
| Quick-login buttons + password hint in `LoginPage.jsx` | Exposes credentials in production UI |

---

## 6. Files to Move / Rename (Target Structure)

Target: **Feature-based layout** (React + JS + Vite — but CRA stays for now; restructure only)

```
frontend/
├── public/
├── src/
│   ├── app/                    # App shell, providers, routing
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── providers/
│   │   │   └── AuthProvider.jsx
│   │   └── routes/
│   │       └── AppRoutes.jsx
│   ├── features/               # Feature-based modules
│   │   ├── auth/
│   │   │   ├── components/
│   │   │   │   └── LoginForm.jsx
│   │   │   ├── pages/
│   │   │   │   └── LoginPage.jsx
│   │   │   └── hooks/
│   │   │       └── useAuth.js
│   │   ├── dashboard/          # Shared dashboard components
│   │   │   ├── components/
│   │   │   │   ├── LiveOperationsConsole.jsx
│   │   │   │   ├── NeedsAttention.jsx
│   │   │   │   ├── ExpiryMonitor.jsx
│   │   │   │   ├── KpiCards.jsx        (NEW - extract from BloodBankPage)
│   │   │   │   └── Charts/
│   │   │   │       ├── InventoryBarChart.jsx
│   │   │   │       ├── BloodGroupStatusTable.jsx
│   │   │   │       ├── DemandForecastChart.jsx
│   │   │   │       └── ShortageChart.jsx
│   │   │   └── hooks/
│   │   │       └── useDashboard.js
│   │   ├── bloodbank/          # Blood bank role
│   │   │   ├── components/
│   │   │   │   ├── InventoryTable.jsx
│   │   │   │   ├── RequestsTable.jsx
│   │   │   │   └── RedistributionPanel.jsx
│   │   │   └── pages/
│   │   │       └── BloodBankDashboard.jsx
│   │   ├── hospital/           # Hospital role
│   │   │   ├── components/
│   │   │   │   ├── RequestForm.jsx
│   │   │   │   ├── RequestsHistory.jsx
│   │   │   │   └── StockView.jsx
│   │   │   └── pages/
│   │   │       └── HospitalDashboard.jsx
│   │   ├── admin/              # Admin role
│   │   │   ├── components/
│   │   │   │   ├── BloodBanksDirectory.jsx
│   │   │   │   └── AdminDonorRewards.jsx
│   │   │   └── pages/
│   │   │       └── AdminDashboard.jsx
│   │   ├── donor/              # Donor role
│   │   │   ├── components/
│   │   │   │   ├── DonorRegistration.jsx
│   │   │   │   ├── CentersList.jsx
│   │   │   │   ├── DonationHistory.jsx
│   │   │   │   └── DonorRewardsPanel.jsx
│   │   │   └── pages/
│   │   │       └── DonorDashboard.jsx
│   │   └── layout/             # Shared shell components
│   │       ├── components/
│   │       │   ├── Sidebar.jsx
│   │       │   ├── Header.jsx
│   │       │   └── RealtimeAlerts.jsx
│   │       └── hooks/
│   │           └── useTheme.js
│   ├── shared/                 # Cross-cutting
│   │   ├── ui/                 # Primitive components
│   │   │   ├── Button.jsx
│   │   │   ├── Card.jsx
│   │   │   ├── Badge.jsx
│   │   │   ├── StatusPill.jsx
│   │   │   ├── Table.jsx
│   │   │   ├── Input.jsx
│   │   │   ├── Select.jsx
│   │   │   └── Modal.jsx
│   │   ├── hooks/
│   │   │   ├── useDebounce.js
│   │   │   └── useLocalStorage.js
│   │   ├── utils/
│   │   │   ├── format.js
│   │   │   └── date.js
│   │   ├── constants/
│   │   │   ├── roles.js
│   │   │   ├── bloodGroups.js
│   │   │   └── apiEndpoints.js
│   │   └── styles/
│   │       ├── tokens.css          # Design tokens (from App.css :root)
│   │       ├── reset.css           # Reset & baseline
│   │       ├── typography.css      # Type scale
│   │       ├── components.css      # Component styles (btn, card, badge, etc.)
│   │       ├── layout.css          # App shell, sidebar, header
│   │       └── utilities.css       # Utility classes
│   └── services/
│       └── api.js                # Axios instance + endpoints
```

---

## 7. Phase 1 Safety Net — Required Actions

1. **Confirm git repo** — Already initialized (`.git` exists at root)
2. **Commit snapshot** — `git add -A && git commit -m "chore: snapshot before rebuild"`
3. **Create branch** — `git checkout -b feat/dark-tailwind-redesign`

---

## 8. Next Steps

**Stop here.** Present this audit. Await confirmation before Phase 2 (removal) and Phase 3 (restructure + Tailwind + dark theme + new typeface).