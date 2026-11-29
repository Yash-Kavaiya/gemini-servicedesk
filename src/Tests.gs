/**
 * Tests.gs
 * Zero-dependency test harness. Run from the Apps Script editor:
 *   - runUnitTests()  : pure logic, no I/O, no network. Always safe.
 *   - runAllTests()   : unit + integration (needs setupDatabase() done first).
 *
 * Results print to the execution log with a PASS/FAIL summary; runner throws if
 * anything fails so it's CI-friendly via `clasp run` too.
 */

// ---- tiny assertion lib ----
function assertEquals_(expected, actual, msg) {
  if (String(expected) !== String(actual)) {
    throw new Error((msg || 'assertEquals') + ' — expected <' + expected + '> got <' + actual + '>');
  }
}
function assertDeepEquals_(expected, actual, msg) {
  const a = JSON.stringify(expected), b = JSON.stringify(actual);
  if (a !== b) throw new Error((msg || 'assertDeepEquals') + ' — expected ' + a + ' got ' + b);
}
function assertTrue_(cond, msg) {
  if (!cond) throw new Error((msg || 'assertTrue') + ' — condition was falsy');
}
function assertThrows_(fn, msg) {
  let threw = false;
  try { fn(); } catch (e) { threw = true; }
  if (!threw) throw new Error((msg || 'assertThrows') + ' — expected an error but none thrown');
}

/** Run a named list of test functions, collecting pass/fail. */
function runSuite_(name, tests) {
  let pass = 0, fail = 0;
  const failures = [];
  tests.forEach(function (t) {
    try {
      t.fn();
      pass++;
      console.log('  ✓ ' + t.name);
    } catch (e) {
      fail++;
      failures.push(t.name + ': ' + e.message);
      console.error('  ✗ ' + t.name + ' — ' + e.message);
    }
  });
  console.log(name + ': ' + pass + ' passed, ' + fail + ' failed');
  return { pass: pass, fail: fail, failures: failures };
}

// ---------- UNIT TESTS (pure, no I/O) ----------

function test_truncate_() {
  assertEquals_('abc', truncate_('abc', 10), 'short string unchanged');
  assertEquals_('ab…', truncate_('abcdef', 3), 'long string ellipsized to length');
  assertEquals_('', truncate_(null, 5), 'null safe');
}

function test_escapeHtml_() {
  assertEquals_('a&lt;b&gt;&amp;c', escapeHtml_('a<b>&c'), 'escapes angle brackets and amp');
  assertEquals_('', escapeHtml_(null), 'null safe');
}

function test_base64url_() {
  // base64('foo') = 'Zm9v' (no padding, web-safe identical here)
  assertEquals_('Zm9v', base64url_('foo'), 'web-safe base64 of "foo"');
  assertTrue_(base64url_('any+/value').indexOf('=') === -1, 'no padding chars');
}

function test_paramsToObject_objectMap_() {
  const ev = { common: { parameters: { ticketId: 'INC-000001', x: '2' } } };
  assertDeepEquals_({ ticketId: 'INC-000001', x: '2' }, paramsToObject_(ev), 'object map passthrough');
}

function test_paramsToObject_array_() {
  const ev = { action: { parameters: [{ key: 'ticketId', value: 'INC-000009' }] } };
  assertDeepEquals_({ ticketId: 'INC-000009' }, paramsToObject_(ev), 'array form converted');
}

function test_formInputs_() {
  const ev = { common: { formInputs: {
    title: { stringInputs: { value: ['VPN down'] } },
    description: { stringInputs: { value: ['cannot connect'] } }
  } } };
  assertDeepEquals_({ title: 'VPN down', description: 'cannot connect' }, formInputs_(ev), 'reads string inputs');
  assertDeepEquals_({}, formInputs_({ common: {} }), 'missing inputs -> empty');
}

function test_config_invariants_() {
  assertEquals_(12, CONFIG.TICKET_COLUMNS.length, 'ticket column count stable');
  assertTrue_(CONFIG.PRIORITIES.indexOf('P1') === 0, 'P1 is highest priority');
  assertTrue_(CONFIG.SLA_HOURS.P1 < CONFIG.SLA_HOURS.P4, 'P1 SLA tighter than P4');
}

function test_priority_icons_() {
  ['P1', 'P2', 'P3', 'P4'].forEach(function (p) {
    assertTrue_(!!PRIORITY_ICON[p], 'icon exists for ' + p);
  });
}

function test_dashboardFilterConfig_() {
  var c = dashboardFilterConfig_();
  assertDeepEquals_(CONFIG.STATUSES, c.statuses, 'statuses mirror CONFIG');
  assertDeepEquals_(CONFIG.PRIORITIES, c.priorities, 'priorities mirror CONFIG');
  assertDeepEquals_(CONFIG.CATEGORIES, c.categories, 'categories mirror CONFIG');
  assertEquals_(7, c.resolvedWindowDays, 'resolved window is 7 days');
  assertEquals_(4, c.slaHours.P1, 'P1 SLA hours published to the web app');
  assertTrue_(c.pages.indexOf('register') !== -1, 'register page is routable');
  assertTrue_(c.activeStatuses.indexOf('OPEN') !== -1, 'OPEN is active');
  assertTrue_(c.activeStatuses.indexOf('RESOLVED') === -1, 'RESOLVED is not active');
  var blob = JSON.stringify(c);
  assertTrue_(blob.indexOf('DB_SPREADSHEET') === -1, 'config does not name the spreadsheet property');
  assertTrue_(blob.indexOf('API_KEY') === -1, 'config does not name secret keys');
}

function test_dashboard_routes_() {
  assertEquals_('home', dashboardRouteFromRequest_(null).page, 'missing event is home');
  assertEquals_('home', dashboardRouteFromRequest_({ parameter: { page: 'nope' } }).page, 'unknown page');
  assertEquals_('register', dashboardRouteFromRequest_({ parameter: { page: 'Register' } }).page, 'register');
  assertEquals_('monitor', dashboardRouteFromRequest_({ parameter: { page: 'queue' } }).page, 'queue alias');
  var detail = dashboardRouteFromRequest_({ parameter: { page: 'ticket', id: 'inc-000007' } });
  assertEquals_('detail', detail.page, 'ticket alias');
  assertEquals_('INC-000007', detail.id, 'id normalized');
  assertEquals_('', dashboardRouteFromRequest_({ parameter: { page: 'detail', id: 'DROP TABLE' } }).id, 'bad id dropped');
  assertEquals_('', dashboardRouteFromRequest_({ parameter: { page: 'home', id: 'INC-000007' } }).id, 'id ignored off the detail page');
  assertTrue_(dashboardPageTitle_('register', '').indexOf('Register') === 0, 'register title');
}

function test_parseTicketForm_and_guards_() {
  var bad = parseTicketForm_({ title: 'Hi', description: 'short' });
  assertTrue_(bad.ok === false, 'too short');
  assertEquals_('title', bad.errors[0].field, 'title fails first');
  var good = parseTicketForm_({
    title: 'VPN outage',
    description: 'Cannot connect from home office.',
    requesterEmail: 'Ada@Example.com',
    category: 'Network',
    priority: 'P1'
  });
  assertTrue_(good.ok === true, 'valid form');
  assertEquals_('Ada@Example.com', good.requesterEmail, 'email preserved');
  assertEquals_('Network', good.category, 'category');
  assertEquals_('P1', good.priority, 'priority');
  var mail = parseTicketForm_({
    title: 'Badge printer',
    description: 'The lobby printer jams every morning.',
    requesterEmail: 'not-an-email'
  });
  assertTrue_(mail.ok === false, 'bad email');
  var rejected = createTicketFromForm({ title: '  ', description: '' });
  assertTrue_(rejected.ok === false, 'blank form does not write a ticket');
  assertTrue_(rejected.error.indexOf('Title') !== -1, 'blank form names the title');
  var formula = guardSheetText_('=HYPERLINK("http://evil")', 180);
  assertEquals_("'", formula.charAt(0), 'formula guarded');
  assertEquals_('=HYPERLINK("http://evil")', displayText_(formula), 'display strips guard');
  assertEquals_('INC-000015', sanitizeTicketId_('inc-000015'), 'ticket id normalized');
  assertEquals_('', sanitizeTicketId_('INC-12AB'), 'non numeric id rejected');
  var safe = publicErrorMessage_(new Error('bad AIzaSyAaaaaaaaaaaaaaaaaaaaa key'));
  assertTrue_(safe.indexOf('AIza') === -1, 'key redacted');
  assertTrue_(safe.indexOf('[redacted]') !== -1, 'placeholder');
}

function test_toIsoTimestamp_() {
  assertEquals_('', toIsoTimestamp_(null), 'null');
  assertEquals_('', toIsoTimestamp_(''), 'empty string');
  assertEquals_('2026-01-02T03:04:05.000Z',
    toIsoTimestamp_(new Date('2026-01-02T03:04:05.000Z')), 'Date');
  assertEquals_('2026-01-02T03:04:05.000Z',
    toIsoTimestamp_('2026-01-02T03:04:05.000Z'), 'ISO string');
  assertEquals_('2026-01-02T03:04:05.000Z',
    toIsoTimestamp_(Date.parse('2026-01-02T03:04:05.000Z')), 'unix ms');
  assertEquals_('2026-01-02T00:00:00.000Z', toIsoTimestamp_(46024), 'Sheets serial');
  assertEquals_('not-a-date', toIsoTimestamp_('not-a-date'), 'unparsed text kept');
}

function test_serializeTicket_flags_() {
  var now = Date.parse('2026-06-15T12:00:00.000Z');
  var overdue = serializeTicket_({
    ID: 'INC-000001', Status: 'OPEN', Priority: 'P1', Category: 'Network',
    Requester: 'a@example.com', Assignee: '  ', Title: ' VPN ', Description: 'down',
    GeminiSummary: 'VPN outage', Created: '2026-06-15T08:00:00.000Z',
    Updated: '2026-06-15T08:00:00.000Z', SLA_Due: '2026-06-15T10:00:00.000Z',
    _row: 2
  }, now);
  assertEquals_('INC-000001', overdue.ID, 'id');
  assertEquals_('VPN', overdue.Title, 'title trimmed');
  assertEquals_('', overdue.Assignee, 'blank assignee trimmed');
  assertTrue_(overdue.slaOverdue === true, 'open ticket past SLA is overdue');
  assertTrue_(overdue.resolvedRecent === false, 'open ticket is not resolved-recent');
  assertTrue_(overdue._row === undefined, 'sheet row is not sent to the client');

  var resolved = serializeTicket_({
    ID: 'INC-000002', Status: 'RESOLVED', Priority: 'P3', Category: 'Software',
    Requester: 'b@example.com', Assignee: 'c@example.com', Title: 'Install',
    Description: 'need license', GeminiSummary: '',
    Created: '2026-06-01T00:00:00.000Z', Updated: '2026-06-14T00:00:00.000Z',
    SLA_Due: '2026-06-02T00:00:00.000Z'
  }, now);
  assertTrue_(resolved.slaOverdue === false, 'resolved ticket is not SLA-overdue');
  assertTrue_(resolved.resolvedRecent === true, 'resolved inside 7 days');

  var closedOld = serializeTicket_({
    ID: 'INC-000003', Status: 'CLOSED', Priority: 'P4', Category: 'Other',
    Requester: 'd@example.com', Assignee: 'e@example.com', Title: 'Old',
    Description: '', GeminiSummary: '', Created: '2026-01-01T00:00:00.000Z',
    Updated: '2026-01-02T00:00:00.000Z', SLA_Due: '2026-01-01T00:00:00.000Z'
  }, now);
  assertTrue_(closedOld.resolvedRecent === false, 'closed outside the window');
  assertTrue_(serializeTicket_({ ID: '  ' }, now) === null, 'blank id row dropped');
  assertTrue_(serializeTicket_(null, now) === null, 'null row dropped');

  var guarded = serializeTicket_({
    ID: 'INC-000010', Status: 'OPEN', Priority: 'P3', Category: 'Other',
    Requester: 'a@example.com', Assignee: '', Title: "'=cmd", Description: 'normal text',
    GeminiSummary: '', Created: '2026-06-15T08:00:00.000Z',
    Updated: '2026-06-15T08:00:00.000Z', SLA_Due: '2026-06-16T08:00:00.000Z'
  }, now);
  assertEquals_('=cmd', guarded.Title, 'formula guard apostrophe hidden');
  assertEquals_('normal text', guarded.Description, 'plain description unchanged');
}

function test_createTicketFromForm_validation_() {
  assertThrows_(function () { createTicketFromForm('', 'VPN down', 'Cannot connect'); }, 'blank email');
  assertThrows_(function () { createTicketFromForm('not-an-email', 'VPN down', 'Cannot connect'); }, 'email shape');
  assertThrows_(function () { createTicketFromForm('ada@example.com', '  ', 'Cannot connect'); }, 'blank title');
  assertThrows_(function () { createTicketFromForm('ada@example.com', 'VPN down', '   '); }, 'blank description');
}

function test_sla_and_resolved_boundaries_() {
  var now = Date.parse('2026-06-15T12:00:00.000Z');
  var week = 7 * 24 * 60 * 60 * 1000;
  assertTrue_(isTicketSlaOverdue_('IN_PROGRESS', '2026-06-15T11:59:59.000Z', now), 'past due');
  assertTrue_(!isTicketSlaOverdue_('IN_PROGRESS', '2026-06-15T12:00:00.000Z', now), 'due now is not overdue');
  assertTrue_(!isTicketSlaOverdue_('CLOSED', '2026-06-01T00:00:00.000Z', now), 'closed ignores SLA');
  assertTrue_(!isTicketSlaOverdue_('OPEN', 'not-a-date', now), 'unparseable SLA is not overdue');
  var edge = new Date(now - week).toISOString();
  assertTrue_(isResolvedWithin_('CLOSED', edge, now, week), 'exactly 7 days counts');
  var outside = new Date(now - week - 1).toISOString();
  assertTrue_(!isResolvedWithin_('RESOLVED', outside, now, week), 'just outside 7 days');
  assertTrue_(!isResolvedWithin_('OPEN', edge, now, week), 'open is not a resolution');
  assertTrue_(!isResolvedWithin_('RESOLVED', '', now, week), 'missing Updated is not computable');
}

function runUnitTests() {
  console.log('=== Unit tests ===');
  const r = runSuite_('Unit', [
    { name: 'truncate_', fn: test_truncate_ },
    { name: 'escapeHtml_', fn: test_escapeHtml_ },
    { name: 'base64url_', fn: test_base64url_ },
    { name: 'paramsToObject_ (object)', fn: test_paramsToObject_objectMap_ },
    { name: 'paramsToObject_ (array)', fn: test_paramsToObject_array_ },
    { name: 'formInputs_', fn: test_formInputs_ },
    { name: 'config invariants', fn: test_config_invariants_ },
    { name: 'priority icons', fn: test_priority_icons_ },
    { name: 'dashboard filter config', fn: test_dashboardFilterConfig_ },
    { name: 'dashboard routes', fn: test_dashboard_routes_ },
    { name: 'ticket form guards', fn: test_parseTicketForm_and_guards_ },
    { name: 'toIsoTimestamp_', fn: test_toIsoTimestamp_ },
    { name: 'serializeTicket_ flags', fn: test_serializeTicket_flags_ },
    { name: 'SLA and resolved boundaries', fn: test_sla_and_resolved_boundaries_ },
    { name: 'createTicketFromForm validation', fn: test_createTicketFromForm_validation_ }
  ]);
  if (r.fail) throw new Error('Unit tests failed: ' + r.failures.join(' | '));
  return r;
}

// ---------- INTEGRATION TESTS (need a DB; run setupDatabase() first) ----------

/** Insert/find/update round-trip against a throwaway sheet. */
function test_db_roundtrip_() {
  const SHEET = 'TEST_TMP';
  const HEADERS = ['ID', 'Name', 'Status'];
  const ss = getDb();
  // clean slate
  const existing = ss.getSheetByName(SHEET);
  if (existing) ss.deleteSheet(existing);
  try {
    insert(SHEET, HEADERS, { ID: 't1', Name: 'Alice', Status: 'NEW' });
    const found = findOne(SHEET, HEADERS, function (r) { return r.ID === 't1'; });
    assertTrue_(!!found, 'row found after insert');
    assertEquals_('Alice', found.Name, 'name persisted');

    const updated = updateByKey(SHEET, HEADERS, 'ID', 't1', { Status: 'DONE' });
    assertEquals_('DONE', updated.Status, 'status updated in place');
    assertEquals_('Alice', updated.Name, 'untouched field preserved');

    const miss = updateByKey(SHEET, HEADERS, 'ID', 'nope', { Status: 'X' });
    assertTrue_(miss === null, 'update of missing key returns null');
  } finally {
    const s = ss.getSheetByName(SHEET);
    if (s) ss.deleteSheet(s); // cleanup
  }
}

/** createTicket works even with Gemini unconfigured (graceful fallback). */
function test_createTicket_offline_() {
  const me = 'tester@example.com';
  const t = createTicket(me, 'Printer offline', 'The 3rd-floor printer will not come online.');
  try {
    assertEquals_('OPEN', t.Status, 'new ticket is OPEN');
    assertTrue_(CONFIG.PRIORITIES.indexOf(t.Priority) > -1, 'priority is valid');
    assertTrue_(CONFIG.CATEGORIES.indexOf(t.Category) > -1, 'category is valid');
    assertEquals_(me, t.Requester, 'requester set');
    assertTrue_(/^INC-\d{6}$/.test(t.ID), 'id format INC-000000');
    assertTrue_(new Date(t.SLA_Due) > new Date(t.Created), 'SLA due after creation');

    const fetched = getTicket(t.ID);
    assertTrue_(!!fetched, 'ticket retrievable by id');

    const closed = setStatus(t.ID, 'CLOSED', me);
    assertEquals_('CLOSED', closed.Status, 'status transition persists');
  } finally {
    // leave the row; it doubles as demo data. Comment out to keep DB clean.
  }
}

function runIntegrationTests() {
  console.log('=== Integration tests (DB) ===');
  if (!getProp('DB_SPREADSHEET_ID', '')) {
    throw new Error('No DB_SPREADSHEET_ID — run setupDatabase() before integration tests.');
  }
  const r = runSuite_('Integration', [
    { name: 'db round-trip', fn: test_db_roundtrip_ },
    { name: 'createTicket offline fallback', fn: test_createTicket_offline_ }
  ]);
  if (r.fail) throw new Error('Integration tests failed: ' + r.failures.join(' | '));
  return r;
}

/** Run everything. */
function runAllTests() {
  const u = runUnitTests();
  const i = runIntegrationTests();
  console.log('=== TOTAL: ' + (u.pass + i.pass) + ' passed, ' + (u.fail + i.fail) + ' failed ===');
}
