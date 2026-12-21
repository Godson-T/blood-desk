# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Published reports

The local workspace starts with role-based login. Historical records are the default. Forecasts replay SMIMER monthly issues, inventory shows the dated NMMC bulletin, and redistribution checks which evidence is missing before proposing a route. The simulation must be selected explicitly. Administrators, blood banks and hospitals can compare published annual activity in Hospital data. The separate reports-only deployment omits the demo accounts and operational database.

## Optional simulation roles

Administrators monitor the regional network and record verified donations.
Blood bank staff review stock, assess proposed transfers, and fulfill hospital
requests. Hospitals submit requests and check regional availability. Donors
manage their registration and see their verified donations.

## Product Purpose

Help regional teams detect shortages and review where surplus can arrive
before expiry. The operations overview prioritizes shortages and transfers.

## Capabilities and Constraints

The current application has four role-based workspaces on React and FastAPI.
Transfer recommendations use dated forecasts, batch expiry, and matching
blood products. Facility staff review the recommendations. Hospital requests
and verified donations are separate workflows with server-side authorization.
The seed command provides synthetic demonstration data.

## Product Principles

- Put the decisions operators need to make ahead of aggregate telemetry.
- Show the provenance and timing of operational quantities.
- Give each role direct access to its own tasks.
- Use plain language for simulated, projected, and completed events.
