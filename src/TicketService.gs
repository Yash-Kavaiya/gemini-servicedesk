/**
 * TicketService.gs
 * Business logic for tickets. Orchestrates Database + Gemini + AuditLog.
 * No Chat/UI concerns here — pure domain logic so it's unit-testable.
 */

/**
 * Create a ticket from a natural-language description.
 * Gemini classifies priority/category and writes a one-line summary; we ground
 * those into the structured row. Falls back to safe defaults if Gemini is down.
 */
function createTicket(requesterEmail, title, description) {
  const enrichment = classifyWithGemini_(title, description);

  const now = new Date();
  const priority = enrichment.priority || 'P3';
  const slaDue = new Date(now.getTime() + (CONFIG.SLA_HOURS[priority] || 24) * 3600 * 1000);

  const ticket = {
    ID: nextTicketId_(),
    Status: 'OPEN',
    Priority: priority,
    Category: enrichment.category || 'Other',
    Requester: requesterEmail,
    Assignee: '',
    Title: title,
    Description: description,
    GeminiSummary: enrichment.summary || '',
    Created: now.toISOString(),
    Updated: now.toISOString(),
    SLA_Due: slaDue.toISOString()
  };

  insert(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS, ticket);
  audit(requesterEmail, 'CREATE', ticket.ID, 'priority=' + priority + ' cat=' + ticket.Category);
  return ticket;
}

/** Look up a ticket by ID. */
function getTicket(id) {
  return findOne(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS, function (t) {
    return String(t.ID) === String(id);
  });
}

/** All tickets where the user is requester or assignee, newest first. */
function listTicketsForUser(email, includeClosed) {
  const all = readAll(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS);
  return all
    .filter(function (t) {
      const mine = t.Requester === email || t.Assignee === email;
      const open = includeClosed || (t.Status !== 'CLOSED');
      return mine && open;
    })
    .sort(function (a, b) { return String(b.Created).localeCompare(String(a.Created)); });
}

/** All open (non-closed) tickets, newest first. */
function listOpenTickets() {
  return readAll(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS)
    .filter(function (t) { return t.Status !== 'CLOSED'; })
    .sort(function (a, b) { return String(b.Created).localeCompare(String(a.Created)); });
}

/** Assign a ticket and move it to IN_PROGRESS. */
function assignTicket(id, assigneeEmail, actorEmail) {
  const updated = updateByKey(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS, 'ID', id, {
    Assignee: assigneeEmail,
    Status: 'IN_PROGRESS',
    Updated: new Date().toISOString()
  });
  if (updated) audit(actorEmail, 'ASSIGN', id, 'to=' + assigneeEmail);
  return updated;
}

/** Change status (OPEN/IN_PROGRESS/RESOLVED/CLOSED). */
function setStatus(id, status, actorEmail) {
  if (CONFIG.STATUSES.indexOf(status) === -1) {
    throw new Error('Invalid status: ' + status);
  }
  const updated = updateByKey(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS, 'ID', id, {
    Status: status,
    Updated: new Date().toISOString()
  });
  if (updated) audit(actorEmail, 'STATUS', id, status);
  return updated;
}

/**
 * Ask Gemini to draft a resolution suggestion for a ticket, grounded in its fields.
 * Returns plain text. Used by the "Suggest fix" button.
 */
function suggestResolution(id) {
  const t = getTicket(id);
  if (!t) throw new Error('Ticket not found: ' + id);
  const sys = 'You are a senior IT support engineer. Given a ticket, propose concise, ' +
    'actionable troubleshooting steps (max 5 bullets). Do not invent product details. ' +
    'If you lack information, say what to ask the user.';
  const prompt = 'Title: ' + t.Title + '\nCategory: ' + t.Category +
    '\nPriority: ' + t.Priority + '\nDescription: ' + t.Description;
  const out = geminiGenerate(sys, prompt, { temperature: 0.3, maxOutputTokens: 512 });
  return out.text;
}

/**
 * Summarize all open tickets into a short management brief (used by /report or
 * "Summarize open tickets"). Grounded strictly in the rows we pass in.
 */
function summarizeOpenTickets() {
  const open = listOpenTickets();
  if (!open.length) return 'No open tickets. 🎉';
  const rows = open.map(function (t) {
    return '- ' + t.ID + ' [' + t.Priority + '/' + t.Status + '] ' +
      t.Title + ' (assignee: ' + (t.Assignee || 'unassigned') + ')';
  }).join('\n');
  const sys = 'You are an IT operations analyst. Summarize the open ticket queue for a ' +
    'manager: total count, breakdown by priority, notable risks (P1/overdue), and the ' +
    'top 3 items needing attention. Be concise. Use ONLY the provided data.';
  const out = geminiGenerate(sys, 'Open tickets:\n' + rows, { temperature: 0.2 });
  return out.text;
}

// ---- internals ----

/**
 * Ask Gemini for structured classification using controlled JSON generation.
 * Returns {priority, category, summary}. Never throws — degrades gracefully so a
 * Gemini outage can't block ticket creation.
 */
function classifyWithGemini_(title, description) {
  const schema = {
    type: 'object',
    properties: {
      priority: { type: 'string', enum: CONFIG.PRIORITIES },
      category: { type: 'string', enum: CONFIG.CATEGORIES },
      summary: { type: 'string' }
    },
    required: ['priority', 'category', 'summary']
  };
  const sys = 'You triage IT service-desk tickets. Choose the correct priority ' +
    '(P1=critical/outage, P2=high, P3=normal, P4=low) and category, and write a ' +
    'one-sentence summary. Respond with JSON matching the schema only.';
  const prompt = 'Title: ' + title + '\nDescription: ' + description;
  try {
    return geminiGenerateJson(sys, prompt, schema, { temperature: 0.1 });
  } catch (e) {
    console.warn('Gemini classification failed, using defaults: ' + e.message);
    return { priority: 'P3', category: 'Other', summary: title };
  }
}

/** Monotonic ticket id like INC-000123, based on current row count. */
function nextTicketId_() {
  const sheet = getSheet_(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS);
  const n = Math.max(0, sheet.getLastRow() - 1) + 1; // +1 for the row we're about to add
  return 'INC-' + ('000000' + n).slice(-6);
}
