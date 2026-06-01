/**
 * ChatHandlers.gs
 * Routing layer between Chat events and TicketService. Pure dispatch + response
 * building; no business rules live here.
 *
 * Slash command IDs are configured in the Google Chat API console and surfaced as
 * event.message.slashCommand.commandId. Keep these in sync with SLASH_COMMANDS.
 */

const SLASH_COMMANDS = {
  TICKET: 1,      // /ticket  — open dialog or quick-create from args
  MYTICKETS: 2,   // /mytickets — list caller's tickets
  ASSIGN: 3,      // /assign INC-000123 me|email
  CLOSE: 4,       // /close INC-000123
  REPORT: 5,      // /report — Gemini summary of the open queue
  SUBSCRIBE: 6,   // /subscribe — post the daily brief to this space
  UNSUBSCRIBE: 7  // /unsubscribe — stop daily briefs
};

/** Route a message event (slash command, mention, or DM). */
function routeMessage(event) {
  const userEmail = event.user && event.user.email;
  const text = ((event.message && event.message.argumentText) || '').trim();
  const slash = event.message && event.message.slashCommand;

  if (slash) {
    return routeSlashCommand_(Number(slash.commandId), text, userEmail, event);
  }
  // No slash command -> treat free text as a natural-language request via Gemini.
  return handleNaturalLanguage_(text, userEmail);
}

function routeSlashCommand_(commandId, args, userEmail, event) {
  switch (commandId) {
    case SLASH_COMMANDS.TICKET:
      if (!args) return newTicketDialog(); // open modal
      return quickCreate_(args, userEmail);

    case SLASH_COMMANDS.MYTICKETS:
      return cardMessage_([ticketListCard('Your tickets', listTicketsForUser(userEmail, false))],
        { privateToUser: userId_(event) });

    case SLASH_COMMANDS.ASSIGN: {
      const parts = args.split(/\s+/);
      const id = parts[0];
      let who = parts[1] || 'me';
      if (who === 'me') who = userEmail;
      const t = assignTicket(id, who, userEmail);
      return t
        ? cardMessage_([ticketCard(t)], { text: 'Assigned ' + id + ' to ' + who })
        : textMessage_('Ticket ' + id + ' not found.');
    }

    case SLASH_COMMANDS.CLOSE: {
      const id = args.split(/\s+/)[0];
      const t = setStatus(id, 'CLOSED', userEmail);
      return t ? textMessage_('✅ Closed ' + id + '.') : textMessage_('Ticket ' + id + ' not found.');
    }

    case SLASH_COMMANDS.REPORT:
      return textMessage_(summarizeOpenTickets());

    case SLASH_COMMANDS.SUBSCRIBE: {
      const space = event.space && event.space.name;
      subscribeSpaceForReports(space, userEmail);
      return textMessage_('📬 This space will receive the daily service-desk brief. ' +
        'An admin must also run `createDailyReportTrigger()` once to schedule it.');
    }

    case SLASH_COMMANDS.UNSUBSCRIBE:
      unsubscribeSpaceForReports(userEmail);
      return textMessage_('📭 Daily briefs disabled for this space.');

    default:
      return textMessage_('Unknown command. Try /ticket, /mytickets, /assign, /close, /report.');
  }
}

/** Quick-create: "<title> :: <description>" or just a title. */
function quickCreate_(args, userEmail) {
  let title = args, description = args;
  const sep = args.indexOf('::');
  if (sep > -1) {
    title = args.slice(0, sep).trim();
    description = args.slice(sep + 2).trim();
  }
  const t = createTicket(userEmail, title, description);
  return cardMessage_([ticketCard(t)], { text: 'Created ' + t.ID });
}

/**
 * Natural-language path: let Gemini decide intent (create / list / summarize) and,
 * for creation, extract a title+description, then call the matching service.
 * Keeps the bot useful when users just @mention it conversationally.
 */
function handleNaturalLanguage_(text, userEmail) {
  if (!text) {
    return textMessage_('Hi! I can help with IT tickets. Try /ticket, or just describe ' +
      'your issue (e.g. "my laptop won\'t connect to VPN").');
  }
  const schema = {
    type: 'object',
    properties: {
      intent: { type: 'string', enum: ['create', 'list_mine', 'summarize', 'other'] },
      title: { type: 'string' },
      description: { type: 'string' }
    },
    required: ['intent']
  };
  const sys = 'Classify the user message into an IT service-desk intent. ' +
    'If they describe a problem, intent=create and extract a short title plus a ' +
    'cleaned-up description. Respond with JSON only.';
  let parsed;
  try {
    parsed = geminiGenerateJson(sys, text, schema, { temperature: 0.1 });
  } catch (e) {
    parsed = { intent: 'create', title: text, description: text };
  }

  switch (parsed.intent) {
    case 'list_mine':
      return cardMessage_([ticketListCard('Your tickets', listTicketsForUser(userEmail, false))]);
    case 'summarize':
      return textMessage_(summarizeOpenTickets());
    case 'create': {
      const t = createTicket(userEmail, parsed.title || text, parsed.description || text);
      return cardMessage_([ticketCard(t)], { text: 'I created a ticket for you:' });
    }
    default:
      return textMessage_('I can create tickets, list yours, or summarize the queue. ' +
        'Try describing your issue or use /ticket.');
  }
}

/** Route a card button click (event.common.invokedFunction). */
function routeCardClick(event) {
  const fn = event.common && event.common.invokedFunction;
  const params = paramsToObject_(event);
  const userEmail = event.user && event.user.email;

  switch (fn) {
    case 'onAssignToMe': {
      const t = assignTicket(params.ticketId, userEmail, userEmail);
      return t ? updateCardResponse_(ticketCard(t)) : textMessage_('Not found.');
    }
    case 'onCloseTicket': {
      const t = setStatus(params.ticketId, 'CLOSED', userEmail);
      return t ? updateCardResponse_(ticketCard(t)) : textMessage_('Not found.');
    }
    case 'onOpenTicket': {
      const t = getTicket(params.ticketId);
      return t ? cardMessage_([ticketCard(t)]) : textMessage_('Not found.');
    }
    case 'onSuggestFix': {
      const suggestion = suggestResolution(params.ticketId);
      return textMessage_('💡 Suggested steps for ' + params.ticketId + ':\n' + suggestion);
    }
    case 'onSubmitNewTicket': {
      const inputs = formInputs_(event);
      const t = createTicket(userEmail, inputs.title || 'Untitled', inputs.description || '');
      return dialogOk_('Created ' + t.ID);
    }
    default:
      return textMessage_('Unhandled action: ' + fn);
  }
}

// ---- event shape helpers (tolerant of minor schema differences) ----

/** Convert button action parameters array into a plain object. */
function paramsToObject_(event) {
  const arr = (event.common && event.common.parameters) ||
    (event.action && event.action.parameters) || {};
  if (Array.isArray(arr)) {
    const o = {};
    arr.forEach(function (p) { o[p.key] = p.value; });
    return o;
  }
  return arr; // already an object map
}

/** Read dialog/card form inputs into {name: value}. */
function formInputs_(event) {
  const fi = event.common && event.common.formInputs;
  const out = {};
  if (!fi) return out;
  Object.keys(fi).forEach(function (name) {
    const item = fi[name];
    if (item && item.stringInputs && item.stringInputs.value && item.stringInputs.value.length) {
      out[name] = item.stringInputs.value[0];
    }
  });
  return out;
}

/** Build an "update this card in place" response for button clicks. */
function updateCardResponse_(card) {
  return {
    actionResponse: { type: 'UPDATE_MESSAGE' },
    cardsV2: [card]
  };
}

function userId_(event) {
  const name = event.user && event.user.name; // "users/12345"
  return name ? name.split('/')[1] : null;
}
