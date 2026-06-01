/**
 * Reports.gs
 * Scheduled daily queue summary, posted proactively into a subscribed Chat space.
 *
 * Flow:
 *   1. A user runs /subscribe in a space  -> we store that space as REPORT_SPACE_NAME.
 *   2. createDailyReportTrigger() installs a time-driven trigger (default 08:00).
 *   3. postDailyReport() runs on schedule: Gemini summarizes open tickets, and we
 *      post the brief to the subscribed space as the app (chat.bot via Advanced
 *      Chat service).
 *
 * Proactive posting requires the app to be a MEMBER of the target space and the
 * Advanced Chat service enabled (it is, in appsscript.json). The app posts under
 * its own identity using the chat.bot scope.
 */

const REPORT_TRIGGER_FN = 'postDailyReport';

/** Store the current space as the report destination (called by /subscribe). */
function subscribeSpaceForReports(spaceName, actorEmail) {
  if (!spaceName) throw new Error('No space in event.');
  PropertiesService.getScriptProperties().setProperty('REPORT_SPACE_NAME', spaceName);
  audit(actorEmail || 'unknown', 'SUBSCRIBE_REPORTS', '', spaceName);
  return spaceName;
}

/** Forget the report destination (called by /unsubscribe). */
function unsubscribeSpaceForReports(actorEmail) {
  const prev = getProp('REPORT_SPACE_NAME', '');
  PropertiesService.getScriptProperties().deleteProperty('REPORT_SPACE_NAME');
  audit(actorEmail || 'unknown', 'UNSUBSCRIBE_REPORTS', '', prev);
  return prev;
}

/**
 * Install a daily time-driven trigger. Idempotent: clears any existing
 * postDailyReport trigger first so you never stack duplicates.
 * @param {number} hour 0-23 local time (default 8).
 */
function createDailyReportTrigger(hour) {
  deleteDailyReportTrigger();
  ScriptApp.newTrigger(REPORT_TRIGGER_FN)
    .timeBased()
    .atHour(hour === undefined ? 8 : hour)
    .everyDays(1)
    .create();
  console.log('Daily report trigger installed for ~' + (hour === undefined ? 8 : hour) + ':00.');
}

/** Remove the daily report trigger(s). */
function deleteDailyReportTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === REPORT_TRIGGER_FN) ScriptApp.deleteTrigger(t);
  });
}

/**
 * Trigger target: build the Gemini brief and post it to the subscribed space.
 * Safe to run manually for testing. No-ops (with a log) if nothing is subscribed.
 */
function postDailyReport() {
  const space = getProp('REPORT_SPACE_NAME', '');
  if (!space) {
    console.log('No subscribed space (REPORT_SPACE_NAME unset); skipping daily report.');
    return;
  }
  const open = listOpenTickets();
  const summary = summarizeOpenTickets();
  const card = reportCard_(summary, open);
  postToSpace_(space, { text: '🗓️ *Daily service-desk brief*', cardsV2: [card] });
  audit('system', 'DAILY_REPORT', '', space + ' (' + open.length + ' open)');
}

/** Post a message to a space as the app via the Advanced Chat service. */
function postToSpace_(spaceName, message) {
  // Chat.Spaces.Messages.create(resource, parent). Authenticates as the app (chat.bot).
  return Chat.Spaces.Messages.create(message, spaceName);
}

/** A small dashboard card summarizing counts by priority + the Gemini brief. */
function reportCard_(summary, openTickets) {
  const counts = { P1: 0, P2: 0, P3: 0, P4: 0 };
  let overdue = 0;
  const now = Date.now();
  openTickets.forEach(function (t) {
    if (counts[t.Priority] !== undefined) counts[t.Priority]++;
    if (t.SLA_Due && new Date(t.SLA_Due).getTime() < now && t.Status !== 'CLOSED') overdue++;
  });
  return {
    cardId: 'daily-report',
    card: {
      header: { title: 'Open queue', subtitle: openTickets.length + ' open · ' + overdue + ' overdue' },
      sections: [
        {
          widgets: [{
            columns: {
              columnItems: [
                { widgets: [{ decoratedText: { topLabel: '🔴 P1', text: String(counts.P1) } }] },
                { widgets: [{ decoratedText: { topLabel: '🟠 P2', text: String(counts.P2) } }] },
                { widgets: [{ decoratedText: { topLabel: '🟡 P3', text: String(counts.P3) } }] },
                { widgets: [{ decoratedText: { topLabel: '⚪ P4', text: String(counts.P4) } }] }
              ]
            }
          }]
        },
        { widgets: [{ textParagraph: { text: escapeHtml_(summary).replace(/\n/g, '<br>') } }] }
      ]
    }
  };
}
