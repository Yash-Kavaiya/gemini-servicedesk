# Gemini Service Desk

An AI-powered IT service-desk **SaaS app for Google Workspace**. Users file, triage,
and resolve tickets entirely inside **Google Chat**; **Google Apps Script** is the
serverless backend; **Google Sheets** is the database; **Gemini** classifies, summarizes,
and suggests fixes.

```
User (Google Chat)
  │  message / slash command / card click / dialog submit
  ▼
Apps Script  (Code.gs entry points)
  ├─ ChatHandlers.gs   routing + natural-language intent
  ├─ TicketService.gs  business logic
  ├─ Database.gs       Sheets CRUD (LockService-protected)
  ├─ GeminiService.gs  provider toggle: API key ⇄ Vertex AI
  ├─ Cards.gs          Cards v2 UI (cards, lists, dialogs)
  ├─ AuditLog.gs       append-only audit trail
  └─ DashboardApi.gs   web-app ops console (doGet + Dashboard.html)
  ▼
Google Sheets  (Tickets · AuditLog · Settings)   +   Gemini (gemini-2.5-flash)
```

## Features
- **Conversational ticketing** — `/ticket`, or just describe the problem in plain English.
- **Gemini triage** — auto priority (P1–P4), category, one-line summary via *controlled JSON generation* (schema-constrained, no brittle parsing).
- **Interactive cards** — Assign-to-me / Suggest-fix / Close buttons; in-place card updates.
- **Modal dialog** — `/ticket` with no args opens a form.
- **AI queue brief** — `/report` on demand, plus a **scheduled daily brief** posted to a subscribed space (time-driven trigger).
- **Dual Gemini provider** — flip `GEMINI_PROVIDER` between `apikey` (AI Studio free tier) and `vertex` (service account, enterprise) with **zero code changes**.
- **Enterprise hardening** — LockService concurrency, exponential backoff on 429/5xx, audit log, least-privilege OAuth scopes, graceful Gemini-outage fallback.
- **Ops console** — a Google-themed (Material Design 3) Apps Script web app with four pages: Home, Register, Queue, and Ticket detail. Chat cards stay in `Cards.gs`. The shell is `src/Dashboard.html`; the server file is `src/DashboardApi.gs` so clasp does not collide the two. Live URL: https://script.google.com/macros/s/AKfycbw5YTH44KpXnUQS0vVaJaecC0hhviUT2ZsPRQQ0TnEjF8bdvbn-Z-JT2D5zWubovvuAA/exec

## Slash commands
| Command | Action |
|---|---|
| `/ticket` | Open the new-ticket dialog |
| `/ticket <title> :: <description>` | Quick-create |
| `/mytickets` | List your open tickets (private reply) |
| `/assign INC-000123 me` | Assign + move to In Progress |
| `/close INC-000123` | Close a ticket |
| `/report` | Gemini summary of the open queue |
| `/subscribe` · `/unsubscribe` | Opt this space in/out of the daily AI brief |

## Repo layout
| File | Purpose |
|---|---|
| `appsscript.json` | Manifest: scopes + advanced Chat service |
| `src/Code.gs` | Chat entry points (`onMessage`, `onCardClick`, `onAddToSpace`, …) |
| `src/ChatHandlers.gs` | Slash/NL/card-click routing |
| `src/TicketService.gs` | Domain logic |
| `src/Database.gs` | Sheets-as-DB CRUD |
| `src/GeminiService.gs` | Gemini API-key + Vertex AI paths |
| `src/Cards.gs` | Cards v2 builders |
| `src/AuditLog.gs` | Audit trail |
| `src/Reports.gs` | Daily AI brief: time-driven trigger + proactive space post |
| `src/Config.gs` | Config + Script Properties |
| `src/Setup.gs` | One-time bootstrap + smoke test |
| `src/Tests.gs` | Unit + integration test suite (`runUnitTests` / `runAllTests`) |
| `src/DashboardApi.gs` | Web-app entry (`doGet` plus `getDashboardData`, `createTicketFromForm`, `getTicketDetail`, `updateTicketStatus`, `assignTicketFromForm`, `listAuditForTicket`). Not named `Dashboard.gs` — clasp would collide with the HTML file |
| `src/Dashboard.html` | Console shell (app bar, four views). Served as Apps Script file `src/Dashboard` |
| `src/ConsoleStyles.html` | Material / Google Cloud Console stylesheet included by the shell |
| `src/ConsoleClient.html` | Client router, charts, and `google.script.run` calls included by the shell |

## Quick start
1. `npm install` then `npm run login` (installs/authorizes [clasp](https://github.com/google/clasp)).
2. Create the Apps Script project and put its ID in `.clasp.json` → `npm run push`.
3. In the editor, run `Setup.setupDatabase`, then `Setup.initProperties`, then set your secret.
4. Configure the Chat app in the Google Chat API console and deploy.

Full steps: **[DEPLOYMENT.md](./DEPLOYMENT.md)** · Marketplace listing: **[PUBLISHING.md](./PUBLISHING.md)**

## Web console

The operations console is a light Google Workspace / Cloud Console UI (Roboto, `#1a73e8` primary, white surfaces). Replace `WEBAPP_EXEC_URL` with your web-app `/exec` URL. Hash routes work after the shell loads; `?page=` selects the first view even before client routing.

| Page | Query | Hash |
|---|---|---|
| Home / overview | `WEBAPP_EXEC_URL?page=home` | `#dashboard` or `#home` |
| Register a ticket | `WEBAPP_EXEC_URL?page=register` | `#register` |
| Monitor / queue | `WEBAPP_EXEC_URL?page=monitor` | `#monitor` |
| Ticket detail | `WEBAPP_EXEC_URL?page=detail&id=INC-000123` | `#ticket/INC-000123` or `#detail` |

Current deployment (same base as `WEBAPP_EXEC_URL`):

- Home: https://script.google.com/macros/s/AKfycbw5YTH44KpXnUQS0vVaJaecC0hhviUT2ZsPRQQ0TnEjF8bdvbn-Z-JT2D5zWubovvuAA/exec?page=home#dashboard
- Register: https://script.google.com/macros/s/AKfycbw5YTH44KpXnUQS0vVaJaecC0hhviUT2ZsPRQQ0TnEjF8bdvbn-Z-JT2D5zWubovvuAA/exec?page=register#register
- Queue: https://script.google.com/macros/s/AKfycbw5YTH44KpXnUQS0vVaJaecC0hhviUT2ZsPRQQ0TnEjF8bdvbn-Z-JT2D5zWubovvuAA/exec?page=monitor#monitor
- Detail: https://script.google.com/macros/s/AKfycbw5YTH44KpXnUQS0vVaJaecC0hhviUT2ZsPRQQ0TnEjF8bdvbn-Z-JT2D5zWubovvuAA/exec?page=detail&id=INC-000123#ticket/INC-000123

Screenshot notes for this console: **[docs/SCREENSHOTS.md](./docs/SCREENSHOTS.md)**. Marketplace images in `assets/` are separate.

## Notes for 2026
- Uses **`gemini-2.5-flash`** (change `CONFIG.GEMINI_MODEL` to a Gemini 3.x model if desired).
- Cards use **`cardsV2`** (Cards v1 was deprecated in 2022).
- Sheets per-spreadsheet cell limit is **20M** (2026); migrate analytics to BigQuery via Connected Sheets if you outgrow it.
- Apps Script execution cap is **6 minutes** per call — long jobs should use time-driven triggers/batching.
