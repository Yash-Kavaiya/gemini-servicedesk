# Gemini Service Desk

An AI-powered IT service desk for Google Workspace, built entirely on Google Apps Script.

- **Google Chat app** — people file and manage tickets with slash commands or plain English.
- **Gemini** — classifies every ticket (priority, category, one-line summary), suggests fixes, and writes a daily queue brief.
- **Google Sheets** — the system of record (Tickets, AuditLog, Settings).
- **Web console** — a Material Design 3 web app to register, monitor, and work tickets, with KPI charts and deep links.

![Ops console — Overview](docs/dashboard-monitor.png)

## Live web console

Base URL (`WEBAPP_EXEC_URL`): https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec

| Page | Link |
|---|---|
| Overview (KPIs and charts) | [`/exec#dashboard`](https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#dashboard) |
| Register a ticket | [`/exec#register`](https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#register) |
| Queue | [`/exec#monitor`](https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#monitor) |
| Ticket detail | [`/exec?page=detail&id=INC-000123#ticket/INC-000123`](https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec?page=detail&id=INC-000123#ticket/INC-000123) |

Sign-in with a Google account is required. The web app runs as the deploying user, and the manifest sets access to `ANYONE` (anyone signed in with a Google account). A new deployment gets a new `/exec` URL; update these links when you replace it.

## Features

### Google Chat app
- **Conversational ticketing** — `/ticket` with text creates a ticket; `/ticket` alone opens a form dialog; any other message is read by Gemini as a natural-language request.
- **Gemini triage** — priority (P1–P4), category, and a one-line summary via *controlled JSON generation* (schema-constrained output, no brittle parsing).
- **Interactive cards** — Assign to me / Suggest fix / Close buttons with in-place card updates (Cards v2).
- **AI queue brief** — `/report` on demand, plus a scheduled daily brief posted to a subscribed space.

| Command | ID | What it does |
|---|---|---|
| `/ticket [description]` | 1 | Create a ticket, or open the form dialog when no text is given |
| `/mytickets` | 2 | List your tickets (private reply) |
| `/assign INC-000123 [me\|email]` | 3 | Assign a ticket (defaults to you) |
| `/close INC-000123` | 4 | Close a ticket |
| `/report` | 5 | Gemini summary of the open queue |
| `/subscribe` | 6 | Post the daily brief to this space |
| `/unsubscribe` | 7 | Stop the daily brief |

The IDs must match `SLASH_COMMANDS` in `src/ChatHandlers.gs` and the Chat API configuration. CI checks the router stays in sync.

### Web console
A Google-styled console that follows Material Design 3: Google Sans / Roboto / Roboto Mono, Material Symbols icons, Google-blue tonal color roles, pill buttons with state layers, and a Gmail-style navigation drawer (it becomes a rail on medium screens and a modal drawer on phones). Light and dark themes follow the system setting, and a toggle in the app bar remembers your choice.

- **Overview** (`#dashboard`)
  - Eight KPI tiles with sparklines and change vs the previous period: active, opened, resolved, SLA breached, P1 active, unassigned, SLA compliance, and median time to resolve. Clicking a tile opens the matching queue view.
  - A 7 / 14 / 30-day range switch, and a banner when tickets are past their SLA.
  - Charts: opened vs resolved trend, active tickets by priority, SLA health per priority, status, and category.
  - A needs-attention list, team workload table, weekday × hour arrival heatmap, queue insights, and recent activity.
- **Register** (`#register`) — title, description, and requester fields with live validation, plus optional category / priority overrides. On submit, Gemini classifies and summarizes the ticket and a success view shows the new ID. Ctrl+Enter submits.
- **Queue** (`#monitor`)
  - Search, plus filter chips for status, priority, and overdue, and filters for category, assignee, and date range.
  - Sortable columns, paging, a compact density, and CSV export (cells are guarded against spreadsheet formula injection).
  - Saved views in the drawer: SLA breached, P1 active, unassigned, and recently resolved.
- **Ticket** (`#ticket/INC-000123`) — Gemini summary, "Suggest a fix", status and assignee changes, an SLA progress ring, people and details panels, and the audit-log timeline.
- **App bar** — global search (press `/`; an exact ticket ID opens that ticket), refresh, and the theme toggle. Data also refreshes automatically every 2 minutes.

![Ops console — Register a ticket](docs/dashboard-screenshot.png)

### Platform
- **Two Gemini providers** — set `GEMINI_PROVIDER` to `apikey` (Google AI Studio) or `vertex` (service account, enterprise) with no code changes.
- **Hardening** — LockService for concurrent writes, exponential backoff on 429/5xx, an audit log, least-privilege OAuth scopes, a fallback when Gemini is unavailable, and server-side validation of every console input.

## How it works

```
Google Chat ──► Code.gs ──► ChatHandlers.gs ──┐
                                              ├──► TicketService.gs ──► Database.gs ──► Google Sheets
Web console ──► DashboardApi.gs ──────────────┘          │                 AuditLog.gs
  (Dashboard.html + ConsoleClient/Styles)                └──► GeminiService.gs ──► Gemini (AI Studio or Vertex AI)
Time-driven trigger ──► Reports.gs ──► daily brief to a Chat space
```

The web console calls these server functions with `google.script.run`; they delegate to `TicketService.gs` and `AuditLog.gs`:

| Function | Purpose |
|---|---|
| `getDashboardData()` | All tickets plus SLA config for the console |
| `createTicketFromForm(form)` | Validate the register form and create a ticket (Gemini classification) |
| `getTicketDetail(id)` | One ticket |
| `updateTicketStatus(id, status)` | Change status |
| `assignTicketFromForm(id, email)` | Change assignee |
| `listAuditForTicket(id)` | Audit-log entries for the timeline |
| `suggestFixForTicket(id)` | Gemini fix suggestion |

### Data model
- **Tickets** — `ID`, `Status` (`OPEN` · `IN_PROGRESS` · `RESOLVED` · `CLOSED`), `Priority` (`P1`–`P4`), `Category` (Hardware · Software · Network · Access · Other), `Requester`, `Assignee`, `Title`, `Description`, `GeminiSummary`, `Created`, `Updated`, `SLA_Due`.
- **AuditLog** — `Timestamp`, `Actor`, `Action`, `TicketID`, `Details`.
- **SLA targets** — P1 4 h, P2 8 h, P3 24 h, P4 72 h (`CONFIG.SLA_HOURS` in `src/Config.gs`).

## Repo layout

| Path | Purpose |
|---|---|
| `appsscript.json` | Manifest: OAuth scopes, advanced Chat service, web-app settings |
| `src/Code.gs` | Chat entry points (`onMessage`, `onCardClick`, `onAddToSpace`, `onRemoveFromSpace`) |
| `src/ChatHandlers.gs` | Slash-command, natural-language, and card-click routing |
| `src/TicketService.gs` | Ticket domain logic |
| `src/Database.gs` | Sheets-as-database CRUD |
| `src/GeminiService.gs` | Gemini via API key or Vertex AI |
| `src/Cards.gs` | Cards v2 builders |
| `src/AuditLog.gs` | Audit trail |
| `src/Reports.gs` | Daily AI brief: time-driven trigger and space post |
| `src/Config.gs` | Configuration and Script Property accessors |
| `src/Setup.gs` | One-time bootstrap (`setupDatabase`, `initProperties`, `setSecret`) and `smokeTest` |
| `src/Tests.gs` | Test suite (`runUnitTests`, `runIntegrationTests`, `runAllTests`) |
| `src/DashboardApi.gs` | Web-app entry (`doGet`, `include`) and the console server functions above |
| `src/Dashboard.html` | Console shell: app bar, navigation drawer, four views |
| `src/ConsoleStyles.html` | Material Design 3 stylesheet (light and dark tokens) |
| `src/ConsoleClient.html` | Client router, rendering, Chart.js charts, `google.script.run` calls, demo data |
| `.github/workflows/ci.yml` | CI: syntax, JSON, command parity, clasp name-clash checks; optional push and remote tests |
| `assets/` | Chat app / Marketplace icons, banner, and listing screenshots |
| `docs/` | Console screenshots and capture notes |

The server file is `DashboardApi.gs`, not `Dashboard.gs`: clasp drops file extensions, so `Dashboard.gs` and `Dashboard.html` would both upload as `src/Dashboard`. CI fails if any `.gs` and `.html` file share a base name.

## Setup

Full walkthrough, including the Chat API configuration and Marketplace rollout: **[DEPLOYMENT.md](./DEPLOYMENT.md)**. In short:

1. **Install and push**
   ```bash
   npm install
   npm run login                     # authorize clasp
   npx clasp create-script --title "Gemini Service Desk" --type standalone   # first time only
   npm run push                      # uploads appsscript.json, src/*.gs, src/*.html
   ```
   Link the script to your Google Cloud project in **Project Settings**.
2. **Create the database** — in the Apps Script editor, run `setupDatabase` (creates the spreadsheet and stores `DB_SPREADSHEET_ID`), then `initProperties`.
3. **Configure Gemini** — run `setSecret('GEMINI_API_KEY', '…')` for the API-key path, or set `GCP_PROJECT_ID` and `SA_KEY_JSON` and run `useVertexProvider()` for Vertex AI. Run `smokeTest` to check Sheets and Gemini end to end.
4. **Deploy the Chat app** — configure the Google Chat API (slash commands above) and point it at an Apps Script deployment.
5. **Deploy the web console** — **Deploy → New deployment → Web app**, execute as *Me*, access *Anyone with a Google account* (or your domain).
6. **Optional daily brief** — `/subscribe` in a space, then run `createDailyReportTrigger()` once (`postDailyReport()` sends one now).

### Script Properties

| Property | Required | Notes |
|---|---|---|
| `DB_SPREADSHEET_ID` | Yes | Set by `setupDatabase` |
| `GEMINI_PROVIDER` | No | `apikey` (default) or `vertex` |
| `GEMINI_API_KEY` | With `apikey` | Google AI Studio key |
| `GCP_PROJECT_ID` | With `vertex` | Google Cloud project ID |
| `SA_KEY_JSON` | With `vertex` | Service-account key JSON (role `roles/aiplatform.user`) |
| `VERTEX_LOCATION` | No | Default `us-central1` |
| `REPORT_SPACE_NAME` | No | Set by `/subscribe` |

Secrets live only in Script Properties, never in code or git.

### Updating a deployment

```bash
npx clasp push --force
```

Then in the Apps Script editor: **Deploy → Manage deployments → edit the web app → Version: New version → Deploy**. An existing deployment keeps serving its old version until you do this.

## Previewing the console without Apps Script

The console has a demo mode with 78 generated tickets. It stubs every server call, so nothing is read from or written to a sheet. It turns on when the page is opened outside Apps Script (no `google.script.run`), or when the page's own URL has `?sample=1`.

To run it locally, inline the two `<?!= include(...) ?>` files into `src/Dashboard.html`, replace the boot JSON with `{"page":"home","ticketId":""}`, serve the folder (for example `npx serve`), and open the page with `?sample=1`.

## Deep links

Hash routes work once the shell loads. `?page=` (and `?id=` for a ticket) also picks the first view on the server, before any client code runs.

| Page | Query | Hash |
|---|---|---|
| Overview | `WEBAPP_EXEC_URL?page=home` | `#dashboard` (or `#home`) |
| Register | `WEBAPP_EXEC_URL?page=register` | `#register` |
| Queue | `WEBAPP_EXEC_URL?page=monitor` | `#monitor` (or `#queue`) |
| Ticket | `WEBAPP_EXEC_URL?page=detail&id=INC-000123` | `#ticket/INC-000123` (or `#detail` to open by ID) |

## Testing and CI

- In the Apps Script editor, run `runUnitTests()` (pure, always safe) or `runAllTests()` (also uses the Sheets database; run `setupDatabase()` first). Results go to the execution log.
- `.github/workflows/ci.yml` runs on every push and pull request to `main`:
  - **lint** (no secrets): `node --check` on every `.gs` file, JSON validation, slash-command / router parity, and the clasp base-name clash check.
  - **push-and-test** (pushes to `main` only): `clasp push` and `clasp run runUnitTests`. It is skipped unless the `CLASPRC_JSON` and `CLASP_JSON` repository secrets are set.

## More docs

- [DEPLOYMENT.md](./DEPLOYMENT.md) — step-by-step deployment and operations
- [PUBLISHING.md](./PUBLISHING.md) and [STORE_LISTING.md](./STORE_LISTING.md) — Google Workspace Marketplace publishing
- [REVIEWER_NOTES.md](./REVIEWER_NOTES.md) — notes for Marketplace reviewers
- [PRIVACY_POLICY.md](./PRIVACY_POLICY.md)
- [docs/SCREENSHOTS.md](./docs/SCREENSHOTS.md) — how the console screenshots are captured

## Notes and limits

- Model: **`gemini-2.5-flash`**. Change `CONFIG.GEMINI_MODEL` in `src/Config.gs` to use a newer Gemini model.
- Chat cards use **`cardsV2`** (Cards v1 was deprecated in 2022).
- Google Sheets has a per-spreadsheet cell limit. If you outgrow it, move analytics to BigQuery (for example with Connected Sheets).
- Apps Script stops each execution after **6 minutes**; long jobs should use time-driven triggers and batching.
- The console loads Chart.js from jsDelivr. If that CDN is blocked, KPI tiles, forms, the queue, and ticket pages still work and charts show a fallback.
