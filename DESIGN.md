---
name: BloodBank Pro
description: A shared visual system for regional blood bank operations.
colors:
  background: "#f0f4f5"
  surface: "#ffffff"
  surface-soft: "#e9eff3"
  ink: "#212b32"
  muted: "#4c6272"
  border: "#d8dde0"
  field-border: "#758594"
  primary: "#005eb8"
  brand-hover: "#004789"
  on-brand: "#ffffff"
  brand-soft: "#e5f1fb"
  danger: "#a5241a"
  danger-soft: "#fae9e7"
  warning: "#694b0e"
  warning-soft: "#fff1d2"
  success: "#006637"
  success-soft: "#e3f2e8"
  rail: "#13283c"
  rail-ink: "#f2f8fd"
  rail-muted: "#b7cbdc"
  rail-hover: "#203c56"
  rail-active: "#254865"
  rail-border: "#517596"
  rail-accent: "#98d2ff"
  on-rail-accent: "#102b43"
  focus: "#005eb8"
  background-dark: "#111b26"
  surface-dark: "#182636"
  surface-soft-dark: "#213246"
  ink-dark: "#f0f6fc"
  muted-dark: "#bdccd9"
  border-dark: "#33495c"
  field-border-dark: "#8196a9"
  primary-dark: "#8bc6ff"
  brand-hover-dark: "#b4daff"
  on-brand-dark: "#102840"
  brand-soft-dark: "#233e58"
  danger-dark: "#ffb3ad"
  danger-soft-dark: "#482a30"
  warning-dark: "#f4d27d"
  warning-soft-dark: "#40351e"
  success-dark: "#a9dfba"
  success-soft-dark: "#233d33"
  rail-dark: "#0d1c2b"
  rail-hover-dark: "#1b344b"
  rail-active-dark: "#274762"
  rail-border-dark: "#537799"
  focus-dark: "#9cd2ff"
typography:
  display:
    fontFamily: "'Fraunces Variable', Georgia, serif"
    fontSize: "3.35rem"
    fontWeight: 530
    lineHeight: 1.18
    letterSpacing: "-0.035em"
  metric:
    fontFamily: "'Fraunces Variable', Georgia, serif"
    fontSize: "2.9rem"
    fontWeight: 560
    lineHeight: 1.1
    letterSpacing: "-0.035em"
    fontFeature: "'tnum'"
  headline:
    fontFamily: "'DM Sans Variable', 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 690
    lineHeight: 1.18
    letterSpacing: "-0.015em"
  body:
    fontFamily: "'DM Sans Variable', 'Segoe UI', sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'DM Sans Variable', 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
  control:
    fontFamily: "'DM Sans Variable', 'Segoe UI', sans-serif"
    fontSize: "0.87rem"
    fontWeight: 670
rounded:
  panel: "14px"
  control: "8px"
  tag: "5px"
spacing:
  page-gap: "22px"
  page-gap-compact: "16px"
  gutter-max: "48px"
  gutter-compact: "14px"
  panel-inset: "21px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-brand}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "8px 13px"
  button-primary-hover:
    backgroundColor: "{colors.brand-hover}"
    textColor: "{colors.on-brand}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "8px 13px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-soft}"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "8px 11px"
  navigation-current:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.rail-ink}"
    rounded: "{rounded.control}"
    padding: "8px 10px"
  status-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    rounded: "{rounded.tag}"
    padding: "3px 8px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
  transfer-preview:
    backgroundColor: "{colors.brand-soft}"
    rounded: "{rounded.panel}"
---

# BloodBank Pro design system

## Overview

A navy navigation rail frames cool neutral workspaces. Blue marks primary
actions, selection, and transfer routes. Light is the default. Dark mode
preserves the hierarchy and status meanings.

**Key Characteristics**

- Fraunces for page titles and major quantities, DM Sans for working text.
- Shared tables, fields, notices, and empty states across the workspaces.
- Status labels paired with semantic color and visible focus on controls.

## Colors

### Primary

- Blue marks interactive emphasis. Pale blue groups the transfer queue
  and highlights selection.

### Secondary

- Navy groups navigation. Light blue emphasizes the current navigation icon
  and the rail’s keyboard focus ring.

### Neutral

- Cool gray is the canvas. A lighter surface groups panels and controls,
  while a soft surface marks table headings. Fine borders separate rows.

### Status

- Critical red, warning amber, and success green each have matching soft
  backgrounds for labels. Include the status in text.

The palette draws on public healthcare guidance for blue on cool neutrals,
and on role-based color for errors, warnings, and success. [NHS digital
service manual](https://service-manual.nhs.uk/design-system/styles/colour),
[U.S. Web Design System state color tokens](https://designsystem.digital.gov/design-tokens/color/state-tokens/).

## Typography

Fraunces Variable sets page titles and major quantities. DM Sans Variable
sets panel headings, body text, controls, and tables. The app bundles both
fonts. Page titles scale from 2.25rem to 3.35rem, and major quantities scale
from 2rem to 2.9rem. Give page headings the task name and panel headings the name of the
data or form they contain. Use tabular numerals for measurements and
right-align numeric table columns.

## Layout

The layout has a 246px rail and a main area capped at 1520px. At 900px
and below, the rail becomes a keyboard-accessible modal drawer. At 590px
and below, reduce page gutters and stack the page heading and its actions.
Wide tables scroll inside the panel. The operations overview places
shortages beside proposed transfers when space allows and stacks the two
panels on narrower screens.

## Elevation & Depth

Panels sit flat with borders and tonal surfaces. A shadow and translucent
backdrop separate the open navigation drawer from the page.

## Shapes

Panels use 14px corners, controls use 8px corners, and compact status tags
use 5px corners. Circular markers identify endpoints in the transfer queue.

## Components

- Primary buttons use the brand fill. Secondary buttons use a neutral
  surface. Both share an outlined keyboard focus state.
- Fields use a neutral surface, a distinct border, and visible labels.
- Active navigation pairs a tinted row with a stronger label and icon
  emphasis. Closing the drawer restores focus to the menu button.
- The transfer queue pairs an outlined origin dot with a filled destination
  dot. The adjacent names identify both stops, with the destination in bold.
  Keep the blood group and quantity aligned at the trailing edge.

## Do's and Don'ts

### Do

- Do show source data and forecast timing.
- Do distinguish proposals, statuses, and completed actions in plain language.
- Do keep loading and interaction feedback compatible with reduced motion.

The implementation lives in `frontend/src/styles/`. Token definitions,
base rules, layout, shared components, and feature-specific styles are
kept in separate files.

## Workspace revision — regional demand atlas

Shared surfaces use blue actions, pale blue-gray backgrounds, navy navigation and a soft mint coverage panel. Existing typography and semantic alert colors carry through. Wide workspaces use grouped side navigation, intermediate screens use tabs, and small screens use the navigation drawer. Forecast tiles show a date and numeric demand at every intensity. The regional reference uses historical study counts and identifies its sample uncertainty separately from forecast values.
