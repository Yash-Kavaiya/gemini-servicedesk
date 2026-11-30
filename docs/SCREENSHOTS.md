# Ops console screenshots

The web console follows Google Material Design 3: Google Sans / Roboto, Material Symbols icons, Google-blue (`#0B57D0`) tonal color roles, and light and dark themes.

## Current screenshots

| File | Page | Used in |
|---|---|---|
| `docs/dashboard-monitor.png` | Overview: KPI tiles, charts, workload, heatmap (full page, light theme) | README hero |
| `docs/dashboard-screenshot.png` | Register a ticket: form and side panels | README, Web console section |

Both are 1440 px wide captures made from demo data (`?sample=1`), so they show no real tickets or people.

## Recapturing

1. Build and serve the console locally with demo data (see "Previewing the console without Apps Script" in the [README](../README.md)).
2. Use a 1440 × 900 browser window in the light theme.
3. Capture these routes, each with `?sample=1`:

| Page | Hash |
|---|---|
| Overview | `#dashboard` |
| Register | `#register` |
| Queue | `#monitor` |
| Ticket | `#ticket/INC-000123`, or any ID shown in the demo queue |

If you capture from the live sheet instead, check that no real names, emails, or ticket details are visible before committing.

Marketplace images in `assets/` (`screenshot-hero.svg`, `screenshot-daily-brief.svg`, and their PNGs) are the Chat app listing artwork and are separate from these console captures. See **[STORE_LISTING.md](../STORE_LISTING.md)** for listing requirements.
