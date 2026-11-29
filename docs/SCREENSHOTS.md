# Ops console screenshots

The web console uses a light Google Workspace / Cloud Console theme (Material Design 3): white surfaces, `#1a73e8` primary, Roboto, and the four routes below. Capture these after a web-app deploy and replace `WEBAPP_EXEC_URL` with your `/exec` URL.

Save PNGs in this folder:

| File | Page | URL |
|---|---|---|
| `docs/screenshots/01-home.png` | Home — KPI cards, charts, recent activity | `WEBAPP_EXEC_URL?page=home#dashboard` |
| `docs/screenshots/02-register.png` | Register — form, or the success state with a ticket ID and Gemini summary | `WEBAPP_EXEC_URL?page=register#register` |
| `docs/screenshots/03-monitor.png` | Queue — filters, overdue badge, dense table | `WEBAPP_EXEC_URL?page=monitor#monitor` |
| `docs/screenshots/04-detail.png` | Ticket — fields, activity, assign / status actions | `WEBAPP_EXEC_URL?page=detail&id=INC-000123#ticket/INC-000123` |

Use a real ticket id from the sheet for the detail shot. Prefer a 1440×900 desktop capture with the top app bar and the active nav tab visible.

Marketplace images in `assets/` (`screenshot-hero.svg`, `screenshot-daily-brief.svg`, and their PNGs) are the Chat / listing artwork. They are separate from these ops-console captures. See **[STORE_LISTING.md](../STORE_LISTING.md)** for listing requirements.
