/**
 * DashboardApi.gs
 * Web-app operations console. Separate from the Chat Cards v2 UI in Cards.gs.
 *
 * This file is intentionally not named Dashboard.gs. clasp strips extensions, so
 * src/Dashboard.gs and src/Dashboard.html would both become the Apps Script file
 * "src/Dashboard" and one would overwrite the other. The HTML shell keeps that
 * name; doGet evaluates it with HtmlService.createTemplateFromFile('src/Dashboard').
 * Styles and client script live in src/ConsoleStyles.html and src/ConsoleClient.html
 * (included fragments — those basenames do not match a .gs file).
 *
 * Deploy: Apps Script editor → Deploy → New deployment → Web app
 *   Execute as: Me (USER_DEPLOYING)
 *   Who has access: Anyone with a Google account, or the Workspace domain
 *
 * Routes (query + hash):
 *   ?page=home|register|monitor|detail&id=INC-000123
 *   #dashboard | #home | #register | #monitor | #ticket/INC-000123 | #detail
 *
 * The live spreadsheet id lives in Script Property DB_SPREADSHEET_ID.
 * Code must call getRequiredProp('DB_SPREADSHEET_ID') via getDb() / readAll —
 * never hardcode that id, and never return Script Properties to the browser.
 */

const DASHBOARD_RESOLVED_WINDOW_DAYS = 7;
const DASHBOARD_ACTIVE_STATUSES = ['OPEN', 'IN_PROGRESS'];
const DASHBOARD_RESOLVED_STATUSES = ['RESOLVED', 'CLOSED'];
const DASHBOARD_PAGES = ['home', 'register', 'monitor', 'detail'];

/**
 * Web-app entry. Query param `page` selects the first view; the client also
 * honors the URL hash so deep links work after the shell loads.
 * @param {Object=} e Apps Script web-app event.
 * @return {GoogleAppsScript.HTML.HtmlOutput}
 */
function doGet(e) {
  const route = dashboardRouteFromRequest_(e || {});
  const template = HtmlService.createTemplateFromFile('src/Dashboard');
  template.initialPage = route.page;
  template.initialTicketId = route.id;
  return template.evaluate()
    .setTitle(route.title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * HtmlService include for the dashboard shell. Included files are not templates.
 * @param {string} filename Apps Script file name without relying on a .gs clash.
 * @return {string}
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Normalize ?page= and ?id= into a safe route. Unknown pages become home.
 * Hash routing is applied in the browser; this is the server-rendered start.
 * @param {Object=} e
 * @return {{page: string, id: string, title: string}}
 */
function dashboardRouteFromRequest_(e) {
  const params = (e && e.parameter) || {};
  const raw = String(params.page || 'home').trim().toLowerCase();
  let page = 'home';
  if (raw === 'register') page = 'register';
  else if (raw === 'monitor' || raw === 'queue') page = 'monitor';
  else if (raw === 'detail' || raw === 'ticket') page = 'detail';
  else if (raw === 'home' || raw === 'dashboard' || raw === '') page = 'home';
  const id = page === 'detail' ? sanitizeTicketId_(params.id || '') : '';
  return { page: page, id: id, title: dashboardPageTitle_(page, id) };
}

/** @param {string} page @param {string} id @return {string} */
function dashboardPageTitle_(page, id) {
  if (page === 'register') return 'Register a ticket — Gemini Service Desk';
  if (page === 'monitor') return 'Queue — Gemini Service Desk';
  if (page === 'detail') return (id ? id + ' — ' : 'Ticket — ') + 'Gemini Service Desk';
  return 'Home — Gemini Service Desk';
}

/**
 * Full ticket snapshot for the dashboard.
 * Sheet errors are returned on the payload so the page can show them; a thrown
 * error would otherwise be a generic Apps Script failure in the browser.
 * @return {{tickets: Object[], generatedAt: string, config: Object, error: (string|undefined)}}
 */
function getDashboardData() {
  try {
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
  } catch (err) {
    console.error('Dashboard data failed: ' + publicErrorMessage_(err));
    return {
      tickets: [],
      generatedAt: new Date().toISOString(),
      config: dashboardFilterConfig_(),
      error: publicErrorMessage_(err)
    };
  }
}

/** Alias kept so earlier client calls to getDashboardBootstrap still resolve. */
function getDashboardBootstrap() {
  return getDashboardData();
}

/**
 * Create a ticket from the dashboard register form.
 * Gemini classification happens inside createTicket. Returns the serialized row
 * so the page can show the new id, priority, category, and summary.
 * @param {string} email
 * @param {string} title
 * @param {string} description
 * @return {Object}
 */
function createTicketFromForm(email, title, description) {
  const requester = cellTrim_(email);
  const ticketTitle = cellTrim_(title);
  const ticketDescription = cellStr_(description).trim();
  if (!requester || requester.indexOf('@') < 1) {
    throw new Error('Enter a valid email address.');
  }
  if (!ticketTitle) throw new Error('Title is required.');
  if (!ticketDescription) throw new Error('Description is required.');
  const ticket = createTicket(requester, ticketTitle, ticketDescription);
  return serializeTicket_(ticket, Date.now());
 * Create a ticket from the Register page.
 * Gemini still classifies the ticket. An optional category or priority hint
 * overrides that classification and, for priority, recalculates SLA_Due.
 * @param {Object} form
 * @return {Object}
 */
function createTicketFromForm(form) {
  try {
    const parsed = parseTicketForm_(form);
    if (!parsed.ok) {
      return { ok: false, error: parsed.errors[0].message, errors: parsed.errors };
    }
    const actor = dashboardActorEmail_();
    const requester = parsed.requesterEmail || actor;
    const title = guardSheetText_(parsed.title, 180);
    const description = guardSheetText_(parsed.description, 8000);
    const created = createTicket(requester, title, description);
    if (actor && requester && actor.toLowerCase() !== String(requester).toLowerCase()) {
      audit(actor, 'CREATE', created.ID, 'on behalf of ' + requester);
    }
    const applied = applyClassificationOverrides_(created, parsed, actor);
    const ticket = serializeTicket_(applied.ticket, Date.now());
    return {
      ok: true,
      ticket: ticket,
      classification: {
        priority: ticket ? ticket.Priority : '',
        category: ticket ? ticket.Category : '',
        summary: ticket ? ticket.GeminiSummary : '',
        prioritySource: parsed.priority ? 'operator' : 'gemini',
        categorySource: parsed.category ? 'operator' : 'gemini'
      },
      warning: applied.warning || ''
    };
  } catch (err) {
    console.error('createTicketFromForm failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err) };
  }
}

/**
 * Ticket fields plus the audit timeline for the detail page.
 * @param {string} id
 * @return {Object}
 */
function getTicketDetail(id) {
  try {
    const idCheck = requireTicketId_(id);
    if (!idCheck.ok) return idCheck;
    const row = getTicket(idCheck.id);
    if (!row) return { ok: false, error: 'Ticket not found: ' + idCheck.id };
    return {
      ok: true,
      ticket: serializeTicket_(row, Date.now()),
      audit: listAuditRowsForTicket_(idCheck.id),
      config: dashboardFilterConfig_()
    };
  } catch (err) {
    console.error('getTicketDetail failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err) };
  }
}

/**
 * Change status from the detail page. Wraps TicketService.setStatus.
 * @param {string} id
 * @param {string} status
 * @return {Object}
 */
function updateTicketStatus(id, status) {
  try {
    const idCheck = requireTicketId_(id);
    if (!idCheck.ok) return idCheck;
    const cleanStatus = sanitizeEnum_(status, CONFIG.STATUSES);
    if (!cleanStatus) {
      return { ok: false, error: 'Status must be OPEN, IN_PROGRESS, RESOLVED, or CLOSED.' };
    }
    const updated = setStatus(idCheck.id, cleanStatus, dashboardActorEmail_());
    if (!updated) return { ok: false, error: 'Ticket not found: ' + idCheck.id };
    return { ok: true, ticket: serializeTicket_(updated, Date.now()) };
  } catch (err) {
    console.error('updateTicketStatus failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err) };
  }
}

/**
 * Assign a ticket from the detail page. TicketService.assignTicket also
 * moves the ticket to IN_PROGRESS.
 * @param {string} id
 * @param {string} assigneeEmail
 * @return {Object}
 */
function assignTicketFromForm(id, assigneeEmail) {
  try {
    const idCheck = requireTicketId_(id);
    if (!idCheck.ok) return idCheck;
    const email = sanitizeEmail_(assigneeEmail);
    if (!email) return { ok: false, error: 'Enter a valid assignee email.' };
    const updated = assignTicket(idCheck.id, email, dashboardActorEmail_());
    if (!updated) return { ok: false, error: 'Ticket not found: ' + idCheck.id };
    return { ok: true, ticket: serializeTicket_(updated, Date.now()) };
  } catch (err) {
    console.error('assignTicketFromForm failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err) };
  }
}

/**
 * Audit rows for one ticket, newest first. Safe to call on its own; the
 * detail payload also includes the same list.
 * @param {string} id
 * @return {Object}
 */
function listAuditForTicket(id) {
  try {
    const idCheck = requireTicketId_(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error, entries: [] };
    return { ok: true, entries: listAuditRowsForTicket_(idCheck.id) };
  } catch (err) {
    console.error('listAuditForTicket failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err), entries: [] };
  }
}

/**
 * "Suggest fix" on the detail page. Wraps TicketService.suggestResolution.
 * @param {string} id
 * @return {Object}
 */
function suggestFixForTicket(id) {
  try {
    const idCheck = requireTicketId_(id);
    if (!idCheck.ok) return idCheck;
    const text = suggestResolution(idCheck.id);
    audit(dashboardActorEmail_(), 'SUGGEST', idCheck.id, 'web console');
    return { ok: true, suggestion: sanitizeText_(text, 8000) };
  } catch (err) {
    console.error('suggestFixForTicket failed: ' + publicErrorMessage_(err));
    return { ok: false, error: publicErrorMessage_(err) };
  }
}

/** Filter lists and KPI windows the client must not invent on its own. */
function dashboardFilterConfig_() {
  return {
    statuses: CONFIG.STATUSES.slice(),
    priorities: CONFIG.PRIORITIES.slice(),
    categories: CONFIG.CATEGORIES.slice(),
    activeStatuses: DASHBOARD_ACTIVE_STATUSES.slice(),
    resolvedStatuses: DASHBOARD_RESOLVED_STATUSES.slice(),
    resolvedWindowDays: DASHBOARD_RESOLVED_WINDOW_DAYS,
    slaHours: {
      P1: CONFIG.SLA_HOURS.P1,
      P2: CONFIG.SLA_HOURS.P2,
      P3: CONFIG.SLA_HOURS.P3,
      P4: CONFIG.SLA_HOURS.P4
    },
    pages: DASHBOARD_PAGES.slice()
  };
}

/**
 * Normalize one Tickets row for the browser.
 * Returns null for blank padding rows (no ID).
 * slaOverdue: active ticket (OPEN / IN_PROGRESS) whose SLA_Due is before now.
 * resolvedRecent: RESOLVED or CLOSED whose Updated falls in the trailing window.
 * Both flags are snapshots at `nowMs` (refresh recomputes them).
 * Sheet row numbers and any extra columns are omitted.
 */
function serializeTicket_(row, nowMs) {
  if (!row) return null;
  const id = sanitizeTicketId_(row.ID) || cellTrim_(row.ID);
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
    Title: displayText_(row.Title),
    Description: displayText_(row.Description),
    GeminiSummary: displayText_(row.GeminiSummary),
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

/**
 * Validate the Register form without touching Sheets or Gemini.
 * @param {Object} form
 * @return {Object}
 */
function parseTicketForm_(form) {
  const src = form && typeof form === 'object' ? form : {};
  const title = sanitizeText_(src.title, 180);
  const description = sanitizeText_(src.description, 8000);
  const requesterRaw = cellTrim_(src.requesterEmail);
  const requesterEmail = sanitizeEmail_(src.requesterEmail);
  const categoryRaw = cellTrim_(src.category);
  const category = sanitizeEnum_(src.category, CONFIG.CATEGORIES);
  const priorityRaw = cellTrim_(src.priority);
  const priority = sanitizeEnum_(src.priority, CONFIG.PRIORITIES);
  const errors = [];
  function err(field, message) { errors.push({ field: field, message: message }); }
  if (!title) err('title', 'Title is required.');
  else if (title.length < 3) err('title', 'Title must be at least 3 characters.');
  if (!description) err('description', 'Description is required.');
  else if (description.length < 8) err('description', 'Description must be at least 8 characters.');
  if (requesterRaw && !requesterEmail) err('requesterEmail', 'Enter a valid requester email.');
  if (categoryRaw && !category) err('category', 'Choose a category from the list.');
  if (priorityRaw && !priority) err('priority', 'Choose a priority from the list.');
  return {
    ok: errors.length === 0,
    errors: errors,
    title: title,
    description: description,
    requesterEmail: requesterEmail,
    category: category,
    priority: priority
  };
}

// ---- internals ----

function cellStr_(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function cellTrim_(value) {
  return cellStr_(value).trim();
}

/**
 * Browser-facing text. Strips the leading apostrophe we add so a value that
 * starts with =, +, -, or @ is stored as text in Sheets rather than a formula.
 */
function displayText_(value) {
  const s = cellStr_(value).trim();
  if (/^'[=+\-@]/.test(s)) return s.slice(1);
  return s;
}

/** Drop control characters and cap length. Newlines in descriptions are kept. */
function sanitizeText_(value, maxLen) {
  let s = cellStr_(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

/**
 * Force text so a title or description cannot be interpreted as a Sheets formula.
 * The leading apostrophe is removed again by displayText_ for the UI.
 */
function guardSheetText_(value, maxLen) {
  const s = sanitizeText_(value, maxLen);
  if (/^[=+\-@]/.test(s)) return "'" + s;
  return s;
}

/** @return {string} Email, or '' when the value is blank or not an email. */
function sanitizeEmail_(value) {
  const s = cellTrim_(value);
  if (!s || s.length > 254) return '';
  if (!/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/.test(s)) return '';
  return s;
}

/** @return {string} The value when it is in `allowed`, otherwise ''. */
function sanitizeEnum_(value, allowed) {
  const s = cellTrim_(value);
  if (!s || !allowed) return '';
  for (let i = 0; i < allowed.length; i++) {
    if (allowed[i] === s) return s;
  }
  return '';
}

/**
 * Accept INC-000123 (any digit width up to 12). Blank and anything else
 * become ''. Comparison is case-insensitive; the result is uppercase.
 * @return {string}
 */
function sanitizeTicketId_(value) {
  const s = cellTrim_(value);
  if (!s) return '';
  if (!/^INC-[0-9]{1,12}$/i.test(s)) return '';
  return s.toUpperCase();
}

/** @return {{ok: boolean, id?: string, error?: string}} */
function requireTicketId_(id) {
  const raw = cellTrim_(id);
  if (!raw) return { ok: false, error: 'Ticket ID is required.' };
  const clean = sanitizeTicketId_(raw);
  if (!clean) return { ok: false, error: 'Ticket ID must look like INC-000123.' };
  return { ok: true, id: clean };
}

/**
 * Operator override after Gemini classification. Priority changes recalculate SLA
 * from the ticket's Created timestamp using CONFIG.SLA_HOURS.
 */
function applyClassificationOverrides_(ticket, parsed, actor) {
  const patch = {};
  if (parsed.category && parsed.category !== ticket.Category) patch.Category = parsed.category;
  if (parsed.priority && parsed.priority !== ticket.Priority) {
    patch.Priority = parsed.priority;
    let createdMs = Date.parse(ticket.Created);
    if (isNaN(createdMs)) createdMs = Date.now();
    const hours = CONFIG.SLA_HOURS[parsed.priority] || 24;
    patch.SLA_Due = new Date(createdMs + hours * 3600 * 1000).toISOString();
  }
  if (!Object.keys(patch).length) {
    return { ticket: ticket, warning: '' };
  }
  patch.Updated = new Date().toISOString();
  const updated = updateByKey(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS, 'ID', ticket.ID, patch);
  if (!updated) {
    return { ticket: ticket, warning: 'Ticket was filed, but the category or priority override could not be saved.' };
  }
  audit(actor, 'OVERRIDE', ticket.ID, 'priority=' + updated.Priority + ' category=' + updated.Category);
  return { ticket: updated, warning: '' };
}

/** Newest-first audit rows for one ticket. Caps the payload. */
function listAuditRowsForTicket_(id) {
  const rows = readAll(CONFIG.SHEET_AUDIT, CONFIG.AUDIT_COLUMNS);
  const out = [];
  rows.forEach(function (row) {
    if (cellTrim_(row.TicketID).toUpperCase() !== id) return;
    out.push({
      Timestamp: toIsoTimestamp_(row.Timestamp),
      Actor: cellTrim_(row.Actor),
      Action: cellTrim_(row.Action),
      TicketID: cellTrim_(row.TicketID).toUpperCase(),
      Details: sanitizeText_(row.Details, 2000)
    });
  });
  out.sort(function (a, b) {
    return String(b.Timestamp).localeCompare(String(a.Timestamp));
  });
  return out.slice(0, 100);
}

/** Email of the person running the web app, when Apps Script can see it. */
function dashboardActorEmail_() {
  try {
    const active = Session.getActiveUser().getEmail();
    if (active) return String(active);
  } catch (e) { /* editor or anonymous execution */ }
  try {
    const effective = Session.getEffectiveUser().getEmail();
    if (effective) return String(effective);
  } catch (e2) { /* ignore */ }
  return 'webapp';
}

/** Short, secret-free message safe to show in the browser. */
function publicErrorMessage_(err) {
  let message = err && err.message ? String(err.message) : String(err || 'Request failed');
  message = message.replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[redacted]');
  message = message.replace(/ya29\.[0-9A-Za-z\-_]+/g, '[redacted]');
  message = message.replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, '[redacted]');
  if (message.length > 300) message = message.slice(0, 300) + '…';
  return message;
}
