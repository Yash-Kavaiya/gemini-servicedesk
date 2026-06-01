# Reviewer Notes — Gemini Service Desk

For Google OAuth verification + Google Workspace Marketplace review. Paste the relevant
sections into the "Notes to reviewer" / "App testing instructions" fields, and keep a copy
for your own QA. Replace {{placeholders}}.

---

## 1. What the app does (1 paragraph)
Gemini Service Desk is a Google Chat app for internal IT support. Employees report issues in
plain language inside Google Chat; the app creates and tracks tickets in a Google Sheet within
the customer's own Workspace, and uses Gemini to assign a priority/category, summarize the
issue, and suggest fixes. There is no external server — the backend is Google Apps Script and
all ticket data stays in the customer's Google Sheets.

## 2. Scope justification (must match consent screen + appsscript.json)
| Scope | Why the app needs it |
|---|---|
| `…/auth/chat.bot` | Core function: receive Chat messages/commands and post ticket cards/replies. |
| `…/auth/spreadsheets` | Read/write the ticket + audit data store (a Google Sheet the app creates). |
| `…/auth/script.external_request` | Call the Gemini API / Vertex AI endpoint to classify and summarize tickets. |
| `…/auth/script.scriptapp` | Install the optional daily-summary time-driven trigger. |
| `…/auth/userinfo.email` | Attribute tickets to the requester/assignee by email. |

No restricted scopes (no Gmail/Drive content access). The app does not read user files or mail.

## 3. How to test (give reviewers a working path)
**Test account:** {{provide a test Workspace user + space, or "reviewer may use their own
Workspace"}}.

1. Install/add **Gemini Service Desk** to a Chat space or DM.
2. The app posts a welcome card listing its commands.
3. **Create a ticket two ways:**
   - Type `/ticket VPN won't connect :: cannot reach VPN from home` → expect a ticket card
     with an AI-assigned priority, category, and summary.
   - Or just type a sentence: `my laptop keeps blue-screening` → the app files a ticket.
4. **List:** `/mytickets` → a private card listing your tickets.
5. **Act on a ticket:** click **Assign to me**, then **Suggest fix** (Gemini returns
   troubleshooting steps), then **Close**.
6. **Queue summary:** `/report` → a Gemini-written summary of open tickets.
7. **(Optional) Daily brief:** `/subscribe` in a space, then the admin runs
   `createDailyReportTrigger()` once; `postDailyReport()` posts a summary card.

Expected: every action responds in-chat within a few seconds; no errors.

## 4. Data handling (privacy reviewers ask this)
- **What we collect:** requester/assignee email, the ticket text the user submits, and
  derived fields (priority/category/summary).
- **Where it's stored:** a Google Sheet inside the customer's Workspace org. No third-party
  database; nothing is sent to servers other than Google's Gemini/Vertex AI endpoints.
- **AI processing:** ticket title/description are sent to Gemini to generate triage fields.
  Customers on eligible tiers can pin data region/residency.
- **Retention/deletion:** data persists in the Sheet until an admin deletes it; admins have
  full control of the spreadsheet.
- **Audit:** every mutating action is appended to an AuditLog sheet.
- Privacy Policy: {{URL}} · Terms: {{URL}}.

## 5. Demo video (optional but speeds review)
A 30–60s screen recording walking through steps 3–6 above. Host unlisted and link it.

## 6. Known limitations (be upfront)
- Built on Apps Script: 6-minute execution cap per call; long operations are batched/triggered.
- Google Sheets is the operational store; high-volume analytics should move to BigQuery.
- The app posts proactively only to spaces it has been added to and that ran `/subscribe`.

## 7. Support
Support email: {{SUPPORT_EMAIL}} (monitored). Issues/contact: {{SUPPORT_URL}}.
