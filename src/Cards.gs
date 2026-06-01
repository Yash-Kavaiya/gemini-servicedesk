/**
 * Cards.gs
 * Cards v2 builders (the v1 card format was deprecated in 2022 — we use cardsV2).
 * These return plain JS objects matching the Chat REST card schema, returned
 * directly from the event handlers.
 */

/** Wrap one or more cards into a Chat message response. */
function cardMessage_(cards, opts) {
  opts = opts || {};
  const msg = { cardsV2: cards };
  if (opts.text) msg.text = opts.text;
  if (opts.privateToUser) {
    // Ephemeral reply visible only to the actor.
    msg.privateMessageViewer = { name: 'users/' + opts.privateToUser };
  }
  return msg;
}

/** Plain text Chat response. */
function textMessage_(text, privateToUser) {
  const msg = { text: text };
  if (privateToUser) msg.privateMessageViewer = { name: 'users/' + privateToUser };
  return msg;
}

const PRIORITY_ICON = { P1: '🔴', P2: '🟠', P3: '🟡', P4: '⚪' };

/** A detail card for a single ticket with action buttons. */
function ticketCard(t) {
  const widgets = [
    kv_('Status', t.Status),
    kv_('Priority', (PRIORITY_ICON[t.Priority] || '') + ' ' + t.Priority),
    kv_('Category', t.Category || 'Other'),
    kv_('Requester', t.Requester),
    kv_('Assignee', t.Assignee || '— unassigned'),
    kv_('SLA due', formatDate_(t.SLA_Due))
  ];
  if (t.GeminiSummary) {
    widgets.push({ textParagraph: { text: '<b>AI summary:</b> ' + escapeHtml_(t.GeminiSummary) } });
  }
  widgets.push({ divider: {} });
  widgets.push({
    buttonList: {
      buttons: [
        actionButton_('Assign to me', 'onAssignToMe', { ticketId: t.ID }),
        actionButton_('Suggest fix', 'onSuggestFix', { ticketId: t.ID }),
        actionButton_('Close', 'onCloseTicket', { ticketId: t.ID })
      ]
    }
  });

  return {
    cardId: 'ticket-' + t.ID,
    card: {
      header: {
        title: t.ID + ' · ' + truncate_(t.Title, 60),
        subtitle: t.Description ? truncate_(t.Description, 80) : '',
        imageType: 'CIRCLE'
      },
      sections: [{ widgets: widgets }]
    }
  };
}

/** A compact list card summarizing many tickets. */
function ticketListCard(title, tickets) {
  if (!tickets.length) {
    return {
      cardId: 'list-empty',
      card: { sections: [{ widgets: [{ textParagraph: { text: title + '<br>No tickets found.' } }] }] }
    };
  }
  const widgets = tickets.slice(0, 20).map(function (t) {
    return {
      decoratedText: {
        topLabel: t.ID + ' · ' + (PRIORITY_ICON[t.Priority] || '') + ' ' + t.Priority + ' · ' + t.Status,
        text: escapeHtml_(truncate_(t.Title, 70)),
        bottomLabel: 'Assignee: ' + (t.Assignee || 'unassigned'),
        button: actionButton_('Open', 'onOpenTicket', { ticketId: t.ID })
      }
    };
  });
  return {
    cardId: 'ticket-list',
    card: {
      header: { title: title, subtitle: tickets.length + ' ticket(s)' },
      sections: [{ widgets: widgets }]
    }
  };
}

/** A modal dialog for creating a ticket (opened by /ticket with no args). */
function newTicketDialog() {
  return {
    actionResponse: {
      type: 'DIALOG',
      dialogAction: {
        dialog: {
          body: {
            sections: [{
              header: 'New IT ticket',
              widgets: [
                { textInput: { label: 'Title', name: 'title', type: 'SINGLE_LINE' } },
                { textInput: { label: 'Describe the issue', name: 'description', type: 'MULTIPLE_LINE' } },
                {
                  buttonList: {
                    buttons: [{
                      text: 'Create ticket',
                      onClick: { action: { function: 'onSubmitNewTicket' } }
                    }]
                  }
                }
              ]
            }]
          }
        }
      }
    }
  };
}

/** Confirmation dialog response after a successful submit. */
function dialogOk_(message) {
  return {
    actionResponse: {
      type: 'DIALOG',
      dialogAction: { actionStatus: { statusCode: 'OK', userFacingMessage: message } }
    }
  };
}

// ---- widget helpers ----

function kv_(label, value) {
  return { decoratedText: { topLabel: label, text: escapeHtml_(String(value === '' || value == null ? '—' : value)) } };
}

function actionButton_(text, fn, params) {
  const parameters = Object.keys(params || {}).map(function (k) {
    return { key: k, value: String(params[k]) };
  });
  return { text: text, onClick: { action: { function: fn, parameters: parameters } } };
}

function truncate_(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function escapeHtml_(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatDate_(iso) {
  if (!iso) return '—';
  try {
    return Utilities.formatDate(new Date(iso), Session.getScriptTimeZone(), 'MMM d, h:mm a');
  } catch (e) {
    return String(iso);
  }
}
