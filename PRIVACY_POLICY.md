# Privacy Policy — Gemini Service Desk

_Last updated: {{DATE}} · Provided by {{COMPANY_NAME}} ({{SUPPORT_EMAIL}})_

> Template only. Replace the {{placeholders}}, host it at a stable HTTPS URL on a domain
> you control, and have it reviewed by counsel before public Marketplace submission.

## What the app does
Gemini Service Desk runs as a Google Chat app. It lets users create and manage IT support
tickets from within Google Chat. It runs on Google Apps Script and stores data in Google
Sheets within {{COMPANY_NAME}}'s Google Workspace environment.

## Data we access and why
| Data | Source | Purpose | OAuth scope |
|---|---|---|---|
| Your email address | Google identity | Attribute tickets to requester/assignee | `userinfo.email` |
| Message text you send the app | Google Chat | Create/triage tickets | `chat.bot` |
| Ticket records | Google Sheets (your domain) | Store and retrieve tickets | `spreadsheets` |
| Outbound AI requests | Gemini API / Vertex AI | Classify, summarize, suggest fixes | `script.external_request` |

## Where data is stored
Ticket and audit data is stored in a Google Sheet inside {{COMPANY_NAME}}'s Google Workspace
organization. The app does **not** export data to third-party servers other than Google's
Gemini/Vertex AI endpoints used to process the text you submit.

## AI processing
Ticket titles/descriptions you submit are sent to Google's Gemini model to generate a
priority, category, summary, or suggested resolution. Depending on configuration this is the
Gemini Developer API or Vertex AI. {{COMPANY_NAME}} configures data-region/residency controls
where its Workspace/Cloud tier supports them.

## Data sharing
We do not sell personal data. Data is processed by Google as a sub-processor for the AI and
storage functions described above.

## Retention
Tickets and audit logs are retained in the Sheets database until deleted by an administrator,
per {{COMPANY_NAME}}'s retention policy.

## Your choices
Contact {{SUPPORT_EMAIL}} to access, correct, or delete ticket data associated with you,
subject to your organization's policies.

## Security
Least-privilege OAuth scopes; secrets stored in Apps Script Script Properties; append-only
audit log of mutating actions.

## Contact
{{COMPANY_NAME}} — {{SUPPORT_EMAIL}} — {{SUPPORT_URL}}
