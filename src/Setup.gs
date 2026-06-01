/**
 * Setup.gs
 * One-time bootstrap helpers. Run these manually from the Apps Script editor.
 *
 * SECURITY: Do NOT paste real secrets into source. Either (a) run initProperties()
 * once with placeholders then overwrite values in Project Settings > Script
 * Properties, or (b) call setSecret('KEY','value') from the editor and delete the
 * call afterwards. Never commit secrets to git.
 */

/**
 * Create the database spreadsheet (Tickets, AuditLog, Settings) and store its ID.
 * Run once. Idempotent: re-running reuses the stored spreadsheet if present.
 */
function setupDatabase() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('DB_SPREADSHEET_ID');
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('Gemini Service Desk — DB');
    id = ss.getId();
    props.setProperty('DB_SPREADSHEET_ID', id);
    // Remove the default empty sheet once our sheets exist.
  }
  getSheet_(CONFIG.SHEET_TICKETS, CONFIG.TICKET_COLUMNS);
  getSheet_(CONFIG.SHEET_AUDIT, CONFIG.AUDIT_COLUMNS);
  getSheet_(CONFIG.SHEET_SETTINGS, ['Key', 'Value']);
  const def = ss.getSheetByName('Sheet1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);

  console.log('Database ready: https://docs.google.com/spreadsheets/d/' + id);
  return id;
}

/**
 * Seed non-secret config Script Properties. Edit values to taste, then run once.
 * Secrets (GEMINI_API_KEY, SA_KEY_JSON) should be set via setSecret(), not here.
 */
function initProperties() {
  const props = PropertiesService.getScriptProperties();
  const defaults = {
    GEMINI_PROVIDER: 'apikey',     // 'apikey' | 'vertex'
    VERTEX_LOCATION: 'us-central1' // only used when provider = 'vertex'
    // GCP_PROJECT_ID: '<your-project>'  // required for vertex
  };
  Object.keys(defaults).forEach(function (k) {
    if (!props.getProperty(k)) props.setProperty(k, defaults[k]);
  });
  console.log('Non-secret properties initialized. Now set your secret(s):');
  console.log("  Provider=apikey -> setSecret('GEMINI_API_KEY','<key>')");
  console.log("  Provider=vertex -> setSecret('SA_KEY_JSON', <paste full JSON>) + GCP_PROJECT_ID");
}

/** Set a single Script Property (use for secrets, then delete the call). */
function setSecret(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, value);
  console.log('Set ' + key + ' (' + String(value).length + ' chars).');
}

/** Switch Gemini provider at runtime. */
function useApiKeyProvider() { setSecret('GEMINI_PROVIDER', 'apikey'); }
function useVertexProvider() { setSecret('GEMINI_PROVIDER', 'vertex'); }

/** Smoke test: create a sample ticket end-to-end (DB + Gemini). */
function smokeTest() {
  setupDatabase();
  const me = Session.getActiveUser().getEmail() || 'tester@example.com';
  const t = createTicket(me, 'VPN drops every 10 minutes',
    'Since this morning my VPN disconnects roughly every 10 minutes on the corporate laptop.');
  console.log('Created: ' + JSON.stringify(t, null, 2));
  console.log('Open-queue summary:\n' + summarizeOpenTickets());
}
