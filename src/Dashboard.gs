/**
 * Dashboard.gs
 * Web-app operations console. Separate from the Chat Cards v2 UI in Cards.gs.
 *
 * Deploy: Apps Script editor → Deploy → New deployment → Web app
 *   Execute as: Me (USER_DEPLOYING)
 *   Who has access: Anyone with a Google account, or the Workspace domain
 *
 * The live spreadsheet id lives in Script Property DB_SPREADSHEET_ID
 * (operator reference: 1XCAsx6U1eqqcPg7u_mggz5obZce6VbAP2qbpQTv2Um8).
 * Code must call getRequiredProp('DB_SPREADSHEET_ID') via getDb() / readAll —
 * never hardcode that id.
 *
 * clasp rootDir "." uploads src/Dashboard.html as the Apps Script file
 * "src/Dashboard". rootDir "src" uploads it as "Dashboard". doGet tries both.
 */

const DASHBOARD_RESOLVED_WINDOW_DAYS = 7;
const DASHBOARD_ACTIVE_STATUSES = ['OPEN', 'IN_PROGRESS'];
const DASHBOARD_RESOLVED_STATUSES = ['RESOLVED', 'CLOSED'];

/**
 * Web-app entry point. Renders Dashboard.html with an embedded bootstrap so
 * the first paint does not wait on a second round trip.
 * @param {Object} e Apps Script web-app event (unused; filters are client-side).
 * @return {GoogleAppsScript.HTML.HtmlOutput}
 */
function doGet(e) {
  const template = createDashboardTemplate_();
  template.bootstrapJson = dashboardJsonForHtml_(loadDashboardPayload_());
  return template.evaluate()
    .setTitle('Gemini Service Desk — Dashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Full ticket snapshot for the dashboard.
 * @return {{tickets: Object[], generatedAt: string, config: Object}}
 */
function getDashboardBootstrap() {
  const rows = readAll(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS);
  const nowMs = Date.now();
  const tickets = [];
  rows.forEach(function (row) {
    const ticket = serializeTicket_(row, nowMs);
    if (ticket) tickets.push(ticket);
  });
  return {
    tickets: tickets,
    generatedAt: new Date(nowMs).toISOString(),
    config: dashboardFilterConfig_()
  };
}

/** Filter lists and KPI windows the client must not invent on its own. */
function dashboardFilterConfig_() {
  return {
    statuses: CONFIG.STATUSES.slice(),
    priorities: CONFIG.PRIORITIES.slice(),
    categories: CONFIG.CATEGORIES.slice(),
    activeStatuses: DASHBOARD_ACTIVE_STATUSES.slice(),
    resolvedStatuses: DASHBOARD_RESOLVED_STATUSES.slice(),
    resolvedWindowDays: DASHBOARD_RESOLVED_WINDOW_DAYS
  };
}

/**
 * Normalize one Tickets row for the browser.
 * Returns null for blank padding rows (no ID).
 * slaOverdue: active ticket (OPEN / IN_PROGRESS) whose SLA_Due is before now.
 * resolvedRecent: RESOLVED or CLOSED whose Updated falls in the trailing window.
 * Both flags are snapshots at `nowMs` (refresh recomputes them).
 */
function serializeTicket_(row, nowMs) {
  if (!row) return null;
  const id = cellTrim_(row.ID);
  if (!id) return null;
  const status = cellTrim_(row.Status);
  const created = toIsoTimestamp_(row.Created);
  const updated = toIsoTimestamp_(row.Updated);
  const slaDue = toIsoTimestamp_(row.SLA_Due);
  const windowMs = DASHBOARD_RESOLVED_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  return {
    ID: id,
    Status: status,
    Priority: cellTrim_(row.Priority),
    Category: cellTrim_(row.Category),
    Requester: cellTrim_(row.Requester),
    Assignee: cellTrim_(row.Assignee),
    Title: cellStr_(row.Title).trim(),
    Description: cellStr_(row.Description).trim(),
    GeminiSummary: cellStr_(row.GeminiSummary).trim(),
    Created: created,
    Updated: updated,
    SLA_Due: slaDue,
    slaOverdue: isTicketSlaOverdue_(status, slaDue, nowMs),
    resolvedRecent: isResolvedWithin_(status, updated, nowMs, windowMs)
  };
}

/** True when an active ticket is past its SLA due instant. */
function isTicketSlaOverdue_(status, slaDueIso, nowMs) {
  if (DASHBOARD_ACTIVE_STATUSES.indexOf(status) === -1) return false;
  const due = Date.parse(slaDueIso);
  if (isNaN(due)) return false;
  return due < nowMs;
}

/**
 * True when status is RESOLVED or CLOSED and Updated is inside
 * [now - windowMs, now]. Unparseable timestamps are not "computable".
 */
function isResolvedWithin_(status, updatedIso, nowMs, windowMs) {
  if (DASHBOARD_RESOLVED_STATUSES.indexOf(status) === -1) return false;
  const t = Date.parse(updatedIso);
  if (isNaN(t)) return false;
  return t <= nowMs && (nowMs - t) <= windowMs;
}

/**
 * Coerce a sheet cell to an ISO-8601 UTC string.
 * Accepts Date, ISO text, Unix milliseconds, and Google Sheets serial days.
 * Unparseable text is returned unchanged so the UI can still show it.
 */
function toIsoTimestamp_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (Object.prototype.toString.call(value) === '[object Date]') {
    const dateMs = value.getTime();
    return isNaN(dateMs) ? '' : value.toISOString();
  }
  if (typeof value === 'number' && isFinite(value)) {
    if (value > 1e11) {
      const fromUnix = new Date(value);
      return isNaN(fromUnix.getTime()) ? '' : fromUnix.toISOString();
    }
    // Sheets / Excel serial day number (epoch 1899-12-30). 25569 = Unix epoch.
    if (value >= 20000 && value <= 120000) {
      const fromSerial = new Date(Math.round((value - 25569) * 86400 * 1000));
      return isNaN(fromSerial.getTime()) ? '' : fromSerial.toISOString();
    }
    return '';
  }
  const s = String(value).trim();
  if (!s) return '';
  const parsed = Date.parse(s);
  if (isNaN(parsed)) return s;
  return new Date(parsed).toISOString();
}

/** JSON safe to embed in a <script> tag (closes no tags, no raw < or &). */
function dashboardJsonForHtml_(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// ---- internals ----

function loadDashboardPayload_() {
  try {
    return getDashboardBootstrap();
  } catch (err) {
    const message = err && err.message ? String(err.message) : String(err);
    console.error('Dashboard bootstrap failed: ' + message);
    return {
      tickets: [],
      generatedAt: new Date().toISOString(),
      config: dashboardFilterConfig_(),
      error: message
    };
  }
}

/** Locate the HtmlService template under either clasp rootDir layout. */
function createDashboardTemplate_() {
  const names = ['src/Dashboard', 'Dashboard'];
  const errors = [];
  for (let i = 0; i < names.length; i++) {
    try {
      return HtmlService.createTemplateFromFile(names[i]);
    } catch (err) {
      errors.push(names[i] + ': ' + (err && err.message ? err.message : err));
    }
  }
  throw new Error('Dashboard HTML not found. ' + errors.join(' | '));
}

function cellStr_(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function cellTrim_(value) {
  return cellStr_(value).trim();
}
