/**
 * Database.gs
 * Thin CRUD layer over Google Sheets, treating one sheet as a table.
 *
 * Concurrency: every mutating op takes a script lock (LockService) so concurrent
 * Chat events don't corrupt rows. Reads are lock-free.
 *
 * Rows <-> objects are mapped by the header row, so column reordering in the sheet
 * won't silently break code as long as headers match CONFIG.*_COLUMNS.
 */

/** Return the Sheet object, creating it with headers if missing. */
function getSheet_(name, headers) {
  const ss = getDb();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Map a sheet's header row to a {name: colIndex0Based} lookup. */
function headerIndex_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const idx = {};
  headers.forEach(function (h, i) { idx[String(h)] = i; });
  return idx;
}

/** Read all data rows from a table as an array of objects. */
function readAll(sheetName, headers) {
  const sheet = getSheet_(sheetName, headers);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const width = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, width).getValues();
  const idx = headerIndex_(sheet);
  return values.map(function (row, i) {
    const obj = { _row: i + 2 }; // 1-based sheet row for in-place updates
    Object.keys(idx).forEach(function (key) { obj[key] = row[idx[key]]; });
    return obj;
  });
}

/** Find the first object matching predicate, or null. */
function findOne(sheetName, headers, predicate) {
  const all = readAll(sheetName, headers);
  for (let i = 0; i < all.length; i++) {
    if (predicate(all[i])) return all[i];
  }
  return null;
}

/** Append a record (object keyed by header names). Lock-protected. */
function insert(sheetName, headers, record) {
  return withScriptLock_(function () {
    const sheet = getSheet_(sheetName, headers);
    const row = headers.map(function (h) {
      return record[h] === undefined || record[h] === null ? '' : record[h];
    });
    sheet.appendRow(row);
    return record;
  });
}

/**
 * Update a single record in place by primary key.
 * keyColumn/keyValue identify the row; patch is a partial object of changed fields.
 * Returns the merged object, or null if not found. Lock-protected.
 */
function updateByKey(sheetName, headers, keyColumn, keyValue, patch) {
  return withScriptLock_(function () {
    const sheet = getSheet_(sheetName, headers);
    const idx = headerIndex_(sheet);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return null;
    const keyCol0 = idx[keyColumn];
    const colVals = sheet.getRange(2, keyCol0 + 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < colVals.length; i++) {
      if (String(colVals[i][0]) === String(keyValue)) {
        const sheetRow = i + 2;
        const existing = sheet.getRange(sheetRow, 1, 1, headers.length).getValues()[0];
        const merged = {};
        headers.forEach(function (h, c) {
          merged[h] = patch[h] !== undefined ? patch[h] : existing[c];
        });
        sheet.getRange(sheetRow, 1, 1, headers.length)
          .setValues([headers.map(function (h) { return merged[h]; })]);
        return merged;
      }
    }
    return null;
  });
}

/**
 * Run fn while holding the script lock. Prevents two Chat events from racing
 * on the same spreadsheet. Throws if the lock can't be acquired in time.
 */
function withScriptLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.LOCK_TIMEOUT_MS)) {
    throw new Error('Could not acquire script lock — system busy, please retry.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
