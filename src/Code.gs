/**
 * Code.gs
 * Apps Script Chat app entry points. These function names are the contract the
 * Google Chat platform invokes; keep them. Each wraps the router in a try/catch so
 * a thrown error becomes a friendly Chat message instead of a silent 500.
 */

/** Fired when a user messages the app (DM, @mention, or slash command). */
function onMessage(event) {
  return safely_(function () { return routeMessage(event); }, event);
}

/** Fired when a card button is clicked or a dialog is submitted. */
function onCardClick(event) {
  return safely_(function () { return routeCardClick(event); }, event);
}

/** Fired when the app is added to a space or DM. */
function onAddToSpace(event) {
  const name = (event.space && event.space.displayName) || 'this space';
  return textMessage_(
    '👋 *Gemini Service Desk* is here. I turn plain-English issues into tracked tickets.\n\n' +
    '• `/ticket` — open a form (or `/ticket VPN broken :: cannot connect from home`)\n' +
    '• `/mytickets` — your open tickets\n' +
    '• `/assign INC-000123 me` — take a ticket\n' +
    '• `/close INC-000123` — close it\n' +
    '• `/report` — AI summary of the open queue\n' +
    '• `/subscribe` — get a daily AI brief in this space\n\n' +
    'Or just describe your problem and I\'ll file it.'
  );
}

/** Fired when the app is removed — best-effort audit only. */
function onRemoveFromSpace(event) {
  try {
    audit((event.user && event.user.email) || 'unknown', 'REMOVE_FROM_SPACE',
      '', (event.space && event.space.name) || '');
  } catch (e) { /* space may be gone; ignore */ }
}

/**
 * Wrap a handler: log + return a user-safe error message on failure.
 * Never lets an exception bubble to the platform.
 */
function safely_(fn, event) {
  try {
    return fn();
  } catch (err) {
    console.error('Handler error: ' + (err && err.stack ? err.stack : err));
    try {
      audit((event && event.user && event.user.email) || 'unknown', 'ERROR', '',
        String(err && err.message ? err.message : err));
    } catch (e2) { /* don't mask original error */ }
    return textMessage_('⚠️ Something went wrong: ' + (err && err.message ? err.message : err) +
      '\nIf this persists, contact your admin.');
  }
}
