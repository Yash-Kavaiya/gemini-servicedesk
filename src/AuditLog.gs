/**
 * AuditLog.gs
 * Append-only audit trail in the AuditLog sheet. Every mutating action is recorded
 * for compliance. Failures here must never break the user-facing flow.
 */

/** Record an audit row: who did what to which ticket, with details. */
function audit(actor, action, ticketId, details) {
  try {
    insert(CONFIG.SHEET_AUDIT, CONFIG.AUDIT_COLUMNS, {
      Timestamp: new Date().toISOString(),
      Actor: actor || 'unknown',
      Action: action,
      TicketID: ticketId || '',
      Details: details || ''
    });
  } catch (e) {
    // Last-resort: write to Cloud Logging so we don't lose the event entirely.
    console.warn('Audit write failed (' + action + '/' + ticketId + '): ' + e.message);
  }
}
