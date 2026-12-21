---
name: The Blood Desk
description: Interface for regional supply, transfers, hospital requests and donations.
colors:
  background: "#f5f8f9"
  surface: "#ffffff"
  surface-soft: "#eff4f5"
  rail: "#edf4f3"
  ink: "#203a49"
  muted: "#526972"
  border: "#d5e1e1"
  field-border: "#778b90"
  primary: "#10625f"
  brand-hover: "#094d4b"
  on-brand: "#ffffff"
  brand-soft: "#e0f2ed"
  danger: "#8e3d27"
  danger-soft: "#fdf0e9"
  warning: "#725514"
  warning-soft: "#fbf4dc"
  success: "#186248"
  success-soft: "#e4f4eb"
  coverage: "#10786e"
  chart: "#52768f"
  comparison: "#118376"
  track: "#e4ecef"
  focus: "#135784"
  background-dark: "#142328"
  surface-dark: "#1c2e34"
  surface-soft-dark: "#263b42"
  rail-dark: "#192b30"
  ink-dark: "#edf6f6"
  muted-dark: "#bbced0"
  border-dark: "#3a5055"
  field-border-dark: "#849c9f"
  primary-dark: "#8bdfcf"
  brand-hover-dark: "#aaede1"
  on-brand-dark: "#173337"
  brand-soft-dark: "#203f40"
  danger-dark: "#ffc2aa"
  danger-soft-dark: "#4d322a"
  warning-dark: "#f6d087"
  warning-soft-dark: "#48391f"
  success-dark: "#abe5c5"
  success-soft-dark: "#1c4337"
  coverage-dark: "#86d6c1"
  chart-dark: "#9abed9"
  comparison-dark: "#62cab5"
  track-dark: "#374e59"
  focus-dark: "#94cafa"
typography:
  display:
    fontFamily: "'Source Sans 3 Variable', 'Segoe UI', sans-serif"
    fontSize: "clamp(1.8rem, 2.45vw, 2.22rem)"
    fontWeight: 620
    lineHeight: 1.16
  body:
    fontFamily: "'Source Sans 3 Variable', 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  panel: "8px"
  control: "6px"
  tag: "4px"
spacing:
  page-gap: "20px"
  page-gap-compact: "14px"
  gutter-max: "44px"
  gutter-compact: "16px"
  panel-inset: "21px"
---

# The Blood Desk interface

## Identity

The mark combines a teal and slate droplet with a white courier route and
two stops. Use `frontend/public/bloodbank-mark.svg` throughout. The sign-in
schematic in `NetworkScene.jsx` echoes the same curve and stations.

Use bundled Source Sans 3. Reserve the pale mint panel for the primary
balance and apply deep teal to selected navigation and actions. Blue-grey
denotes uncovered units, teal denotes proposals. Represent status with text
and color. See `frontend/src/styles/tokens.css` for light and dark palettes.

## Published view

Show annual issues for Surat and April-to-March activity for Bhubaneswar with source links. Select a year to update Surat’s breakdown. Keep quantities and reporting periods visible in print. Login, role navigation and stock controls belong to the optional demo.

## Demo navigation

Keep the 232px sidebar available above 900px. Below that breakpoint, provide
a modal menu, Escape dismissal and focus return. Search lists only pages
available to the signed-in role. Ctrl+K or Command+K opens the search dialog.
Enter opens the first match. A keyboard user can also tab to any result.

## Reading the overview

- Show the total shortage before transfers and the proposed volume separately.
  Divide proposed units by projected missing units to calculate coverage.
- Plot current usable inventory and the sum of daily forecasts on a common
  zero-based scale. Neither bar accounts for the timing of expiry. The
  planner uses dated batches, so subtracting the bars cannot reproduce its
  projected shortage. Mark missing forecasts separately from zero demand.
- Lead with the remaining shortfall beside ranked bars. Expand a facility
  to inspect its gap and filter incoming proposals and urgent shortages.
  Preserve the network totals while filtering.
- Group product rows by courier and departure. Each run has one shared
  capacity. Display proposals as estimates until staff confirm fulfillment.

## Role priorities

Hospital staff filter their requests by urgency and fulfillment status.
Blood banks review pending requests and outgoing runs. Donors check their
profile, verified donation history and local contact details.

## Forecasts

Show the active date, daily mean and peak for the same selection. Where a single model supplies an 80% prediction interval, label it and show both bounds. The fill under a line without an interval is decorative.
Use arrow keys, Home and End to explore the series. Preserve the selection
in the calendar. Keep the daily table and model explanation available.

## Responsive behavior

At 740px and below, show each table record as a group of labeled fields.
Preserve visible keyboard focus, light and dark themes and reduced motion.
Test at 320, 375, 768, 1024 and 1440px, including the empty data states.
