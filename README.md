# Gemini Service Desk Dashboard

One-page Apps Script web app to **register** tickets, **monitor** the queue, and view **KPI** charts — with deep links.

## Live links

- **Full dashboard:** https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec
- **Register ticket:** https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#register
- **Monitor tickets:** https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#monitor
- **KPI dashboard:** https://script.google.com/macros/s/AKfycbx6JQth5FhkDHbJE7t_QpoNJCq4okZNSRUt5Y_o22JuA2dcHHfkYcChyvCgQfEzk9KlZg/exec#dashboard

Requires a Google account. Execute as the project owner; access is “Anyone with a Google account.”

## Screenshot

![Dashboard — register ticket form](docs/dashboard-screenshot.png)

![Dashboard — monitor / KPI view](docs/dashboard-monitor.png)

## Features

- **Register** (`#register`) — form posts to `createTicketFromForm`; Gemini classifies priority/category and summarizes.
- **Monitor** (`#monitor`) — filterable ticket table with SLA overdue badges.
- **Dashboard** (`#dashboard`) — KPI strip + Chart.js (priority, status, category, trend) and Mermaid architecture diagram.

## Local push

```bash
cd gemini-servicedesk
npx clasp push --force
```

Then in the Apps Script editor: **Deploy → Manage deployments → Web app → New version**.
