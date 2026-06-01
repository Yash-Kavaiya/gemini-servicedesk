/**
 * Config.gs
 * Central configuration + typed accessors over Script Properties.
 *
 * Secrets (API keys, service-account JSON) live in Script Properties, NOT in code.
 * Set them once via Setup.gs -> initProperties(), or in the Apps Script editor under
 * Project Settings > Script Properties.
 */

const CONFIG = {
  // ---- Database ----
  // Spreadsheet ID that holds the Tickets / AuditLog / Config sheets.
  // Stored in Script Properties as DB_SPREADSHEET_ID (see Setup.gs).
  SHEET_TICKETS: 'Tickets',
  SHEET_AUDIT: 'AuditLog',
  SHEET_SETTINGS: 'Settings',

  // ---- Tickets schema (column order is authoritative) ----
  TICKET_COLUMNS: [
    'ID',
    'Status',        // OPEN | IN_PROGRESS | RESOLVED | CLOSED
    'Priority',      // P1 | P2 | P3 | P4
    'Category',      // Hardware | Software | Network | Access | Other
    'Requester',     // email
    'Assignee',      // email or ''
    'Title',
    'Description',
    'GeminiSummary',
    'Created',       // ISO timestamp
    'Updated',       // ISO timestamp
    'SLA_Due'        // ISO timestamp
  ],

  AUDIT_COLUMNS: ['Timestamp', 'Actor', 'Action', 'TicketID', 'Details'],

  // ---- SLA targets (hours to due) keyed by priority ----
  SLA_HOURS: { P1: 4, P2: 8, P3: 24, P4: 72 },

  STATUSES: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  PRIORITIES: ['P1', 'P2', 'P3', 'P4'],
  CATEGORIES: ['Hardware', 'Software', 'Network', 'Access', 'Other'],

  // ---- Gemini ----
  // Provider is chosen at runtime via Script Property GEMINI_PROVIDER ('apikey' | 'vertex').
  GEMINI_MODEL: 'gemini-2.5-flash',
  GEMINI_TIMEOUT_MS: 30000,
  GEMINI_MAX_OUTPUT_TOKENS: 1024,

  // ---- Locks / retries ----
  LOCK_TIMEOUT_MS: 20000,
  FETCH_MAX_RETRIES: 4
};

/** Read a required Script Property or throw a clear error. */
function getRequiredProp(key) {
  const v = PropertiesService.getScriptProperties().getProperty(key);
  if (!v) {
    throw new Error(
      'Missing Script Property "' + key + '". Run Setup.initProperties() or set it ' +
      'under Project Settings > Script Properties.'
    );
  }
  return v;
}

/** Read an optional Script Property with a default. */
function getProp(key, fallback) {
  const v = PropertiesService.getScriptProperties().getProperty(key);
  return v === null || v === undefined ? fallback : v;
}

/** The spreadsheet acting as our database. */
function getDb() {
  return SpreadsheetApp.openById(getRequiredProp('DB_SPREADSHEET_ID'));
}
