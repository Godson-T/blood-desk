# DESIGN.md — BloodBank Pro Dashboard

Scene type: **Authenticated SaaS dashboard** (login screen + role-based app shell), not a marketing/landing page.
Interaction level: **L2 — Fluid**
Theme mode: **Light + Dark, user-toggleable**

---

## 1. Visual Theme & Atmosphere

**Design philosophy:** Clinical precision with warmth at the edges. This is decision-support software for people managing a perishable, life-critical resource — the UI has to read as calm, legible, and trustworthy at a glance (a nurse or admin should never have to squint to tell "critical" from "warning"), while the red accent inherited from the 🩸 branding is used sparingly, only where it means something (critical severity, not decoration).

**Atmosphere keywords:** clinical · calm · legible · precise · quietly alive (via the real-time alert layer) · low-noise

**One-line design direction:** A teal/blue clinical-SaaS shell (sidebar + content) with a restrained neutral surface, where color is reserved almost entirely for status meaning (info/warning/critical/success), and motion is used to make the live (SSE) nature of the data *felt*, not just stated.

---

## 2. Color Palette & Roles

All colors are CSS custom properties on `:root`, redefined under `[data-theme="dark"]`. Every token has an RGB triplet alongside the hex so it can be used in `rgba()`.

```css
:root {
  /* ---- Light theme (default) ---- */
  --color-bg:            #f6f9fb;   --color-bg-rgb:            246, 249, 251;
  --color-surface:       #ffffff;   --color-surface-rgb:       255, 255, 255;
  --color-surface-2:     #eef3f7;   --color-surface-2-rgb:     238, 243, 247;
  --color-border:        #dfe7ed;   --color-border-rgb:        223, 231, 237;

  --color-text:          #16232e;   --color-text-rgb:          22, 35, 46;
  --color-text-muted:    #5c7080;   --color-text-muted-rgb:    92, 112, 128;
  --color-text-faint:    #8fa2b0;   --color-text-faint-rgb:    143, 162, 176;

  --color-primary:       #0891b2;   --color-primary-rgb:       8, 145, 178;   /* teal-600, clinical accent */
  --color-primary-dark:  #0e7490;   --color-primary-dark-rgb:  14, 116, 144;
  --color-primary-soft:  #e0f4f8;   --color-primary-soft-rgb:  224, 244, 248;

  --color-accent:        #2563eb;   --color-accent-rgb:        37, 99, 235;   /* clinical blue, secondary */

  --color-success:       #16a34a;   --color-success-rgb:       22, 163, 74;
  --color-success-soft:  #e7f7ed;   --color-success-soft-rgb:  231, 247, 237;

  --color-warning:       #d97706;   --color-warning-rgb:       217, 119, 6;
  --color-warning-soft:  #fdf1e0;   --color-warning-soft-rgb:  253, 241, 224;

  --color-critical:      #dc2626;   --color-critical-rgb:      220, 38, 38;
  --color-critical-soft: #fdeaea;   --color-critical-soft-rgb: 253, 234, 234;

  --color-info:          #2563eb;   --color-info-rgb:          37, 99, 235;
  --color-info-soft:     #e8f0fe;   --color-info-soft-rgb:     232, 240, 254;

  --shadow-color: 220, 231, 240;
}

[data-theme="dark"] {
  --color-bg:            #0b1420;   --color-bg-rgb:            11, 20, 32;
  --color-surface:       #101b29;   --color-surface-rgb:       16, 27, 41;
  --color-surface-2:     #17263a;   --color-surface-2-rgb:     23, 38, 58;
  --color-border:        #253247;   --color-border-rgb:        37, 50, 71;

  --color-text:          #e8eef3;   --color-text-rgb:          232, 238, 243;
  --color-text-muted:    #96a9bb;   --color-text-muted-rgb:    150, 169, 187;
  --color-text-faint:    #647890;   --color-text-faint-rgb:    100, 120, 144;

  --color-primary:       #22d3ee;   --color-primary-rgb:       34, 211, 238;
  --color-primary-dark:  #06b6d4;   --color-primary-dark-rgb:  6, 182, 212;
  --color-primary-soft:  #113143;   --color-primary-soft-rgb:  17, 49, 67;

  --color-accent:        #60a5fa;   --color-accent-rgb:        96, 165, 250;

  --color-success:       #4ade80;   --color-success-rgb:       74, 222, 128;
  --color-success-soft:  #10291b;   --color-success-soft-rgb:  16, 41, 27;

  --color-warning:       #fbbf24;   --color-warning-rgb:       251, 191, 36;
  --color-warning-soft:  #2c2109;   --color-warning-soft-rgb:  44, 33, 9;

  --color-critical:      #f87171;   --color-critical-rgb:      248, 113, 113;
  --color-critical-soft: #2c1414;   --color-critical-soft-rgb: 44, 20, 20;

  --color-info:          #60a5fa;   --color-info-rgb:          96, 165, 250;
  --color-info-soft:     #101f33;   --color-info-soft-rgb:     16, 31, 51;

  --shadow-color: 0, 0, 0;
}
```

**Roles:**
- `--color-primary` (teal) — primary actions, active nav, focus rings, links, the live-connection pulse.
- `--color-accent` (blue) — secondary emphasis only (e.g. info badges); never competes with primary.
- Status colors (`success` / `warning` / `critical` / `info`) are **reserved exclusively** for severity — never used decoratively.
- `--color-critical` is the *only* place pure red-adjacent branding survives from the original 🩸 mark; it now means "act now," not "brand."

---

## 3. Typography Rules

**Font family:** Inter (UI + body), tabular numerals for all data (`font-variant-numeric: tabular-nums`) so KPI values and table columns align.

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
```

```css
--font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
```

**Fallback stack:** `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` — no serif fallback; this product never reads as editorial/literary.

**Hierarchy:**

| Token | Size / Line-height | Weight | Use |
|---|---|---|---|
| `--text-display` | 28px / 1.2 | 800 | Page title ("BloodBank Pro" header, login title) |
| `--text-h1` | 22px / 1.3 | 700 | Section headers ("Redistribution Recommendations") |
| `--text-h2` | 16px / 1.4 | 600 | Card/chart titles |
| `--text-kpi` | 32px / 1.1 | 700, tabular-nums | KPI card big numbers |
| `--text-body` | 14px / 1.55 | 400 | Table cells, paragraph text |
| `--text-label` | 12px / 1.4 | 600, uppercase, 0.04em tracking | Table headers, KPI labels, badges |
| `--text-caption` | 11px / 1.4 | 500 | Timestamps, footnotes |

**Prohibited fonts:** no decorative/script fonts, no serif headings — this would undercut the clinical trust the theme depends on.

---

## 4. Component Stylings

### Buttons
```css
.btn {
  font: 600 14px/1 var(--font-sans);
  padding: 10px 18px;
  border-radius: 8px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
  min-height: 40px;
}
.btn-primary {
  background: var(--color-primary);
  color: #ffffff;
}
.btn-primary:hover  { background: var(--color-primary-dark); transform: translateY(-1px); box-shadow: 0 4px 12px rgba(var(--color-primary-rgb), 0.28); }
.btn-primary:active { transform: translateY(0); box-shadow: none; }
.btn-primary:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.btn-primary:disabled { background: var(--color-text-faint); cursor: not-allowed; transform: none; box-shadow: none; }

.btn-outline {
  background: transparent;
  border-color: var(--color-border);
  color: var(--color-text);
}
.btn-outline:hover  { border-color: var(--color-primary); color: var(--color-primary); background: rgba(var(--color-primary-rgb), 0.06); }
.btn-outline:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

.btn-sm { padding: 6px 12px; font-size: 12px; min-height: 32px; }
```

### Cards
```css
.card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  padding: 20px;
  box-shadow: 0 1px 2px rgba(var(--shadow-color), 0.06);
  transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease;
}
.card:hover {
  box-shadow: 0 8px 24px rgba(var(--shadow-color), 0.10);
  border-color: rgba(var(--color-primary-rgb), 0.35);
}
```

### KPI Card
```css
.kpi-card { display: flex; align-items: center; gap: 14px; }
.kpi-card .kpi-value { font: 700 var(--text-kpi)/1.1 var(--font-sans); font-variant-numeric: tabular-nums; color: var(--color-text); }
.kpi-card .kpi-label { font: var(--text-label); color: var(--color-text-muted); }
.kpi-card.warning  .kpi-value { color: var(--color-warning); }
.kpi-card.critical .kpi-value { color: var(--color-critical); }
.kpi-card.success  .kpi-value { color: var(--color-success); }
```

### Navigation (Sidebar)
```css
.sidebar { background: var(--color-surface); border-right: 1px solid var(--color-border); }
.nav-item {
  display: flex; align-items: center; gap: 12px;
  padding: 10px 14px; border-radius: 8px; color: var(--color-text-muted);
  font: 500 14px var(--font-sans);
  transition: background-color 0.18s ease, color 0.18s ease, transform 0.18s ease;
  position: relative;
}
.nav-item:hover { background: var(--color-surface-2); color: var(--color-text); transform: translateX(2px); }
.nav-item.active {
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-weight: 600;
}
.nav-item.active::before {
  content: ''; position: absolute; left: -14px; top: 8px; bottom: 8px; width: 3px;
  background: var(--color-primary); border-radius: 2px;
}
.nav-item:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
```

### Links
```css
a { color: var(--color-primary); text-decoration: none; }
a:hover { text-decoration: underline; text-underline-offset: 3px; }
a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 2px; }
```

### Badges / Tags (severity)
```css
.badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 3px 10px; border-radius: 20px;
  font: var(--text-label);
}
.badge-critical { background: var(--color-critical-soft); color: var(--color-critical); }
.badge-warning  { background: var(--color-warning-soft);  color: var(--color-warning); }
.badge-success  { background: var(--color-success-soft);  color: var(--color-success); }
.badge-info     { background: var(--color-info-soft);     color: var(--color-info); }
```

### Alert Banner (also used by RealtimeAlerts SSE feed)
```css
.alert-banner {
  display: flex; align-items: center; gap: 10px;
  padding: 12px 14px; border-radius: 10px; border-left: 3px solid;
  font-size: 13px; background: var(--color-surface-2);
  animation: alert-slide-in 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.alert-critical { border-color: var(--color-critical); background: var(--color-critical-soft); }
.alert-warning  { border-color: var(--color-warning);  background: var(--color-warning-soft); }
.alert-info     { border-color: var(--color-info);     background: var(--color-info-soft); }

@keyframes alert-slide-in {
  from { opacity: 0; transform: translateY(-8px) scale(0.98); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
```

### Inputs (login form)
```css
input {
  width: 100%; padding: 11px 14px; border-radius: 8px;
  border: 1px solid var(--color-border); background: var(--color-surface);
  color: var(--color-text); font: 14px var(--font-sans);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
input:hover   { border-color: var(--color-text-faint); }
input:focus   { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb), 0.15); }
input:disabled{ opacity: 0.6; cursor: not-allowed; }
```

### Theme toggle
```css
.theme-toggle {
  width: 40px; height: 40px; border-radius: 10px; border: 1px solid var(--color-border);
  background: var(--color-surface); display: grid; place-items: center;
  transition: background-color 0.15s ease, transform 0.3s ease;
}
.theme-toggle:hover { background: var(--color-surface-2); }
.theme-toggle:active { transform: rotate(20deg); }
```

---

## 5. Layout Principles

- **Grid:** 12-column content grid inside `.content`, `max-width: 1440px`, `margin: 0 auto`.
- **Spacing scale (4px base):** `4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 64px` — exposed as `--space-1` … `--space-8`.
- **App shell:** fixed-width sidebar (`240px` expanded / `72px` collapsed) + fluid main column. Sidebar is `position: sticky; top: 0; height: 100vh`.
- **Card grids:** KPI row `repeat(auto-fit, minmax(200px, 1fr))`; chart/table sections stack in a single column on the content, with side-by-side pairs only ≥900px (`.section-row { grid-template-columns: 1fr 1fr }`).
- **Container widths:** login card `max-width: 400px`, centered; dashboard content `max-width: 1440px`.
- **Vertical rhythm:** `24px` between major sections; `16px` inside a card between header and body.

---

## 6. Depth & Elevation

Three elevation tiers, all shadow-color driven by `--shadow-color` so they stay correct in dark mode (shadows go toward black-on-dark rather than gray-on-dark):

```css
--elevation-1: 0 1px 2px rgba(var(--shadow-color), 0.06);                          /* resting card */
--elevation-2: 0 8px 24px rgba(var(--shadow-color), 0.10);                          /* hovered card, dropdown */
--elevation-3: 0 16px 40px rgba(var(--shadow-color), 0.18), 0 2px 8px rgba(var(--shadow-color), 0.10); /* modal, login card */
```

Dark mode additionally gets a **1px inner border** (`border: 1px solid var(--color-border)`) on every elevated surface, since shadows alone read poorly on dark backgrounds — border does the separation work shadow would do in light mode.

---

## 7. Animation & Interaction

**Interaction level:** L2 — Fluid. Required dependency: none beyond CSS + vanilla JS/React state (no GSAP/Lenis needed at this level for a dashboard).

**The six signature categories, adapted to a dashboard context** (this is an app shell, not a landing page — "Hero H1" becomes the dashboard title, "scroll reveal" becomes real-time/data reveal, since a dashboard has near-zero scroll-triggered narrative):

| Category | Implementation |
|---|---|
| **Text — page title** | `.header h1` fades + rises 6px on route/page mount (`fadeInUp`, 400ms) |
| **Text — section headers** | Each `.card h2` / `.table-card h2` fades in on first paint, staggered 40ms per card in view (IntersectionObserver-driven, not scroll-linked since dashboard sections are mostly above the fold) |
| **Text — live values** | KPI numbers animate via count-up (200–500ms ease-out) whenever `getDashboard()` returns a changed value, so a shortage count ticking up is *felt* |
| **Element — nav/buttons** | `.nav-item` slides 2px right + background fade on hover; `.btn-primary` lifts 1px + shadow on hover; `ClickSpark`-style radial ripple on button press |
| **Interactive component** | `RealtimeAlerts` banners use `alert-slide-in` (translateY + scale, 350ms `cubic-bezier(0.16,1,0.3,1)`) on arrival, and a 2px pulsing dot next to "Real-Time Alerts" while the SSE connection is open |
| **Background atmosphere** | Login screen only: a slow (18s loop), very low-opacity (`0.06`) teal/blue radial gradient drift behind the login card — signals "live system," stays out of the way everywhere else |

**Chart entrance:** Chart.js `animation: { duration: 600, easing: 'easeOutQuart' }` on first render only (no re-animate on data refresh, to avoid distracting flicker every poll/SSE tick).

**Theme toggle transition:** `data-theme` swap animates via `transition: background-color 0.3s ease, color 0.3s ease` on `body` and `.card`/`.sidebar` — no flash.

**Performance requirements:** all animations use `transform`/`opacity` only (GPU-composited); no animating `width`/`height`/`box-shadow` directly (box-shadow transitions above are on hover states, not continuous). IntersectionObserver used instead of scroll listeners.

**`prefers-reduced-motion`:**
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}
```

---

## 8. Do's and Don'ts

**Do's**
1. Reserve `--color-critical` / `--color-warning` strictly for severity — never for branding or decoration.
2. Use `font-variant-numeric: tabular-nums` on every numeric column so figures align.
3. Keep the SSE connection status visible somewhere persistent (small pulsing dot), so "real-time" is trustworthy, not just claimed.
4. Animate KPI count-ups only when the value actually changes between polls, not on every re-render.
5. Give every interactive element (button, nav item, input, toggle) explicit hover **and** `:focus-visible` states.
6. Use the same 14px/24px spacing rhythm across every card and table so the dashboard feels like one system, not four bolted-together pages.

**Don'ts**
1. Don't use red for anything except `critical` severity — no red logo flourishes, no red CTAs.
2. Don't animate box-shadow or width/height directly; animate `transform`/`opacity` and let `translateY`/`scale` imply the rest.
3. Don't re-trigger chart entrance animations on every dashboard poll — only on first mount.
4. Don't let the login screen's background drift animation exceed 0.08 opacity — it must read as ambient, never as a distraction from the form.
5. Don't collapse severity color and role color into the same palette — role/nav uses teal/blue only, severity uses its own success/warning/critical/info set, so the two systems never get confused.
6. Don't ship a component (button, badge, nav item) without a disabled or empty state if the doc it came from implies one exists (e.g. "Sign In" while `loading`).

---

## 9. Responsive Behavior

**Breakpoints:** `≤600px` (mobile), `601–900px` (tablet), `≥901px` (desktop).

- **Sidebar:** desktop (≥901px) = persistent 240px column, always visible. Tablet (601–900px) = collapses to icon-only 72px rail (label shown in a tooltip on hover/focus). Mobile (≤600px) = sidebar is fully hidden by default and becomes an **off-canvas slide-in drawer**: a hamburger icon appears in the header; tapping it slides the full-width-label sidebar in from the left over a semi-transparent backdrop (`rgba(0,0,0,0.4)`, fades in with the drawer). The drawer closes on backdrop tap, on `Escape`, or automatically after a nav item is selected (so navigating never leaves a stale drawer open). This drawer carries the *same* full nav (all items, full labels) rather than a limited icon set, so mobile users never lose access to any section. Drawer transition: `transform: translateX(-100%) → translateX(0)`, 280ms `cubic-bezier(0.16,1,0.3,1)`, backdrop opacity 0 → 1 over 200ms. Respects `prefers-reduced-motion` (falls back to instant show/hide).
- **KPI grid:** `repeat(auto-fit, minmax(200px,1fr))` degrades naturally to 2-up at tablet, 1-up (stacked) at mobile.
- **`.section-row` (side-by-side charts):** stacks to single column below 900px.
- **Tables:** wrapped in `overflow-x: auto` containers at all sizes; below 600px, consider a card-per-row fallback for the two alert tables (label/value pairs) rather than a horizontally-scrolling table, since those tables carry the most safety-critical info.
- **Touch targets:** every button, nav item, and badge-with-action must be ≥44×44px on ≤600px, even if the visual is smaller (pad the hit area).
- **Login card:** stays centered and `max-width: 400px` down to 360px viewport; below that, goes full-width with 20px side padding.
- **No horizontal page overflow** at any width — verified against 320px minimum viewport.
