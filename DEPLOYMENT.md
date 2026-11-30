# Deployment Guide

Stand up Gemini Service Desk in your own Google Workspace + Google Cloud. Steps that
must happen in **your** consoles (clearly marked 🧑‍💻) are yours to run — the code is ready.

---

## 0. Prerequisites
- Google Workspace account with **Google Chat enabled**.
- A **Google Cloud project** (note its **Project number** and **Project ID**).
- Node.js 18+ locally.
- Decide your Gemini path: **`apikey`** (fastest) or **`vertex`** (enterprise). You can switch later.

---

## 1. Get the code into Apps Script (clasp)

```bash
cd gemini-servicedesk
npm install
npm run login                 # opens browser; authorize clasp

# Create a new standalone Apps Script project (one-time):
npx clasp create-script --title "Gemini Service Desk" --type standalone
#   -> copy the printed scriptId into .clasp.json (scriptId field)

npm run push                  # uploads src/*.gs, src/*.html, and appsscript.json
npm run open                  # opens the editor in your browser
```

🧑‍💻 In the editor: **Project Settings → Google Cloud Platform (GCP) Project → Change project**
and set it to your project number. (Required for Chat apps and for Vertex.)

---

## 2. Initialize the database + properties

In the Apps Script editor, run these functions once (Run ▶ menu):

1. `setupDatabase` — creates the spreadsheet (Tickets / AuditLog / Settings) and stores `DB_SPREADSHEET_ID`. Approve the OAuth consent prompt.
2. `initProperties` — seeds non-secret config (`GEMINI_PROVIDER=apikey`, `VERTEX_LOCATION=us-central1`).

---

## 3. Configure Gemini

### Option A — API key (provider = `apikey`)
🧑‍💻 Create a key in **Google AI Studio → Get API key**. Then in the editor run:

```js
setSecret('GEMINI_API_KEY', 'PASTE_KEY_HERE');   // run once, then delete the call
```

> Free tier covers Flash/Flash-Lite models. Limits are **per GCP project**, not per key.

### Option B — Vertex AI (provider = `vertex`)
🧑‍💻 In Cloud Console:
1. Enable the **Vertex AI API**.
2. Create a **service account**; grant it **Vertex AI User** (`roles/aiplatform.user`).
3. Create a **JSON key** for it and download.

Then in the editor:
```js
setSecret('GCP_PROJECT_ID', 'your-project-id');
setSecret('SA_KEY_JSON', '{ ...paste the entire service-account JSON... }');
useVertexProvider();            // sets GEMINI_PROVIDER=vertex
```

> The bundled `GeminiService.gs` mints its own OAuth token from the SA key (signed JWT →
> `oauth2.googleapis.com/token`), so you do **not** need the user-scoped `cloud-platform`
> scope. This is why the manifest stays least-privilege.

### Verify
Run `smokeTest` — it creates a sample ticket and prints a Gemini-generated queue summary
to the execution log. If that works, Gemini + Sheets are wired correctly.

---

## 4. Configure the Chat app

🧑‍💻 In Cloud Console → **APIs & Services → Enable APIs → Google Chat API → Manage → Configuration**:

- **App name / avatar / description**: your branding.
- **Functionality**: enable *Receive 1:1 messages* and *Join spaces and group conversations*.
- **Connection settings**: **Apps Script** → paste the **Deployment ID** (next step).
- **Slash commands** — add these IDs (must match `SLASH_COMMANDS` in `ChatHandlers.gs`):

  | Command | ID | Description |
  |---|---|---|
  | `/ticket` | 1 | Create a ticket |
  | `/mytickets` | 2 | List my tickets |
  | `/assign` | 3 | Assign a ticket |
  | `/close` | 4 | Close a ticket |
  | `/report` | 5 | Summarize open queue |
  | `/subscribe` | 6 | Send daily brief to this space |
  | `/unsubscribe` | 7 | Stop daily briefs |

- **Visibility**: during testing, restrict to yourself / your group.

---

## 5. Deploy from Apps Script

🧑‍💻 In the editor: **Deploy → New deployment → type: Add-on / API executable** (Chat app),
or use clasp:

```bash
npm run deploy --desc="v1 initial"
npm run deployments        # copy the Deployment ID into the Chat API config above
```

After the Deployment ID is in the Chat API config, message your app in Google Chat
(search its name → start a DM) and try `/ticket`.

The Chat deployment and the ops dashboard are separate. Adding the web app does not
change `onMessage` / `onCardClick`.

---

## 5b. Ops console (web app)

`doGet` in `src/DashboardApi.gs` evaluates `src/Dashboard.html` with
`HtmlService.createTemplateFromFile('src/Dashboard')`. The template includes
`src/ConsoleStyles.html` and `src/ConsoleClient.html`. The server file is not
named `Dashboard.gs`: clasp drops extensions, so that name and `Dashboard.html`
would both upload as the Apps Script file `src/Dashboard`.

The console is four pages built with Google Material Design 3 (Google Sans / Roboto, Material Symbols, light and dark themes):

| Page | Query | Hash |
|---|---|---|
| Home | `?page=home` | `#dashboard` or `#home` |
| Register | `?page=register` | `#register` |
| Queue | `?page=monitor` | `#monitor` |
| Ticket | `?page=detail&id=INC-000123` | `#ticket/INC-000123` |

Browser calls, all in `DashboardApi.gs` (they delegate to `TicketService.gs` / `AuditLog` rather than reimplementing them):

- `getDashboardData`
- `createTicketFromForm`
- `getTicketDetail`
- `updateTicketStatus`
- `assignTicketFromForm`
- `listAuditForTicket`
- `suggestFixForTicket`

`getDashboardData()` reads the live **Tickets** sheet through Script Property
`DB_SPREADSHEET_ID` (`getRequiredProp` / `getDb()`). Do not paste the spreadsheet
id into code, and do not return Script Properties to the browser. The current
database id, for operators only, is `1XCAsx6U1eqqcPg7u_mggz5obZce6VbAP2qbpQTv2Um8`.

`.claspignore` already re-includes `src/**/*.html` (with the `.gs` and `.js` rules),
so `npm run push` uploads the shell, styles, and client.

🧑‍💻 In the Apps Script editor:

1. **Deploy → New deployment**.
2. Gear icon → type **Web app**.
3. **Execute as:** Me.
4. **Who has access:** Anyone with a Google account, or **Anyone in this domain** for an internal rollout. The manifest default is `ANYONE` / `USER_DEPLOYING`; the deploy dialog can override it.
5. **Deploy** and approve the spreadsheets consent if prompted. A new version is required after you push UI or server changes; an old deployment will not see new `google.script.run` functions.
6. Copy the web app URL (`https://script.google.com/macros/s/<DEPLOYMENT_ID>/exec`). Use that value as `WEBAPP_EXEC_URL` in the README links.

The current deployment is live:

https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec

Deep links: `#dashboard` (KPIs and charts), `#register` (new ticket), `#monitor` (queue), `#ticket/INC-000123` (one ticket).

Open Home, file a ticket on Register, filter the Queue, and open a row for Ticket detail. Use **Refresh** after new Chat tickets land. A new deployment gets a new `/exec` URL; update this section and the README links when you replace it. Chart.js loads from jsDelivr; if that CDN is blocked, the KPI tiles, register form, queue, and ticket pages still work and each chart shows a short fallback message.

To click through the four pages with demo data (78 sample tickets, every server call stubbed, nothing touches the sheet) without a deployment, assemble the template (inline the two `include()` calls and replace the boot JSON with `{"page":"home","ticketId":""}`) and open it on localhost; demo mode then turns on automatically because `google.script.run` is missing.

---

## 6. Internal rollout

🧑‍💻 To install for your domain/OU: **Admin console → Apps → Google Workspace Marketplace
apps → Add app → (your app)**, scope to an OU or group for a pilot.

For public distribution, continue to **[PUBLISHING.md](./PUBLISHING.md)**.

### Optional: daily AI brief
1. In a space, add the app and run `/subscribe` (stores that space as the report target).
2. 🧑‍💻 In the editor, run `createDailyReportTrigger()` once (defaults to ~08:00 local;
   pass an hour, e.g. `createDailyReportTrigger(9)`). This installs a time-driven trigger.
3. Test immediately by running `postDailyReport()` — it posts the queue brief to the space.
   Remove later with `deleteDailyReportTrigger()` / `/unsubscribe`.

> The app must be a **member** of the subscribed space to post into it.

### Optional: run the test suite
In the editor, run `runUnitTests()` (pure, always safe) or `runAllTests()` (also exercises
the Sheets DB; run `setupDatabase()` first). Results print to the execution log.

---

## CI (GitHub Actions)
`.github/workflows/ci.yml` runs on every push/PR:
- **`lint`** (no secrets) — syntax-checks every `.gs`, validates JSON, and asserts the
  slash-command/router parity. Always runs, including on forks.
- **`push-and-test`** (main only) — pushes to Apps Script and runs `runUnitTests` remotely.

🧑‍💻 To enable the deploy job, add two **repository secrets**:
| Secret | Value |
|---|---|
| `CLASPRC_JSON` | Contents of your local `~/.clasprc.json` after `clasp login` |
| `CLASP_JSON` | Contents of your `.clasp.json` (scriptId + projectId) |

`clasp run runUnitTests` additionally requires the **Apps Script API** enabled and an
**API-executable** deployment. If the secret is absent (e.g. on a fork), the job no-ops.

## Branding assets
Pre-rendered in `assets/` (SVG masters + PNGs): `icon-{32..512}.png`, `avatar-256.png`,
`banner.png` (220×140), and two 1280×800 screenshots. Edit the `.svg` masters and re-render
with `cairosvg` (or any browser/Inkscape/Figma). Upload per **[STORE_LISTING.md](./STORE_LISTING.md)**.

## Operations & limits
- **Logs**: `npm run logs` (clasp tail) or Apps Script **Executions** view; errors also land in the `AuditLog` sheet.
- **Execution cap**: 6 min/call — keep handlers fast; offload long jobs to time-driven triggers.
- **Sheets API quotas**: ~300 read + 300 write/min per project; back off on 429 (already handled).
- **Concurrency**: 30 simultaneous executions/user; LockService serializes writes.
- **Scale-out**: when the queue grows large, move analytics to BigQuery (Connected Sheets) and keep Sheets as the operational store.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `Missing Script Property "..."` | Run `initProperties` / `setSecret` for the named key. |
| Gemini 403 (vertex) | SA missing `roles/aiplatform.user`, or Vertex AI API not enabled. |
| Gemini 429 | Rate limited — backoff handles transient; lower volume or raise quota. |
| Slash command does nothing | Command ID in console ≠ `SLASH_COMMANDS` map. |
| Cards not updating | Ensure button actions return `UPDATE_MESSAGE` (handled in `updateCardResponse_`). |
