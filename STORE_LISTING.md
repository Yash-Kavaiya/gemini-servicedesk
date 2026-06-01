# Marketplace Store Listing — copy & asset specs

Ready-to-paste text and exact asset requirements for the Google Workspace Marketplace
SDK **Store Listing** tab. Replace {{placeholders}} with your details.

---

## 1. Text copy

**App name** (≤ 50 chars)
```
Gemini Service Desk
```

**Short description / tagline** (≤ 80 chars — shown in cards & search)
```
AI IT ticketing inside Google Chat. File, triage, and resolve — powered by Gemini.
```

**Detailed description** (paste into the long-description field)
```
Turn Google Chat into your IT service desk. Employees report issues in plain English —
Gemini classifies priority and category, writes a summary, and suggests fixes, while every
ticket is tracked in Google Sheets inside your own Workspace.

WHAT YOU GET
• Conversational ticketing — type /ticket or just describe the problem; Gemini files it.
• Smart triage — automatic P1–P4 priority, category, and a one-line AI summary.
• Interactive cards — assign to yourself, get AI-suggested fixes, and close in one click.
• Daily AI brief — a scheduled summary of the open queue, posted to your team’s space.
• Full audit trail — every action logged for compliance.
• Your data, your domain — runs on Apps Script; data stored in your Google Sheets.

WHY TEAMS CHOOSE IT
• Zero extra infrastructure — no servers, no separate portal, no new logins.
• Fast to deploy — live for your domain in under an hour.
• Flexible AI — run on the Gemini API or Vertex AI with enterprise controls.
• Least-privilege security — minimal OAuth scopes, secrets isolated, no data exfiltration.

Perfect for IT/helpdesk teams, internal support, and ops groups that already live in
Google Chat. Install, invite the app to a space, and start resolving tickets.
```

**Category**: `Productivity` (secondary: `Workflow & Project Management`)

**Promotional summary** (one-liner for featured slots)
```
The AI service desk that lives where your team already works — Google Chat.
```

**Keywords / tags**: `IT service desk, helpdesk, tickets, support, ITSM, Gemini AI,
incident management, workflow, automation, Google Chat`

**Pricing label**: `Free` (or `Free trial` / `Paid` if you wire external billing — Marketplace
does not process subscriptions for you).

---

## 2. Required graphic assets

> Formats: PNG or JPG, RGB, < 1 MB each unless noted. Don’t add drop-shadows or rounded
> corners — the platform applies its own masking. Keep text out of icons.

| Asset | Dimensions | Notes |
|---|---|---|
| **Application icon** | **128 × 128** PNG | Primary store/app icon. Flat, centered, transparent or solid bg. |
| Chat app avatar | 256 × 256 PNG (or hosted URL) | Used as the bot’s avatar in Chat. Same artwork as the app icon. |
| **Card banner** | **220 × 140** | Shown on the listing card. Logo + short value prop, lots of padding. |
| **Screenshots** | **1280 × 800** (or 640 × 400), 1–5 images | Real product shots. First one is the hero — make it count. |
| Partner/brand logo (optional) | 96 × 96 | If different from the app icon. |

### Screenshot shot list (capture these from the running app)
1. **Hero** — a `/ticket` card with Gemini priority + AI summary visible.
2. **Natural language** — user types “my VPN keeps dropping” → bot files a ticket.
3. **List view** — `/mytickets` card showing several tickets with priority chips.
4. **Suggest fix** — the “Suggest fix” button output (Gemini troubleshooting steps).
5. **Daily brief** — the scheduled report card (P1–P4 counts + summary) in a space.

Add a one-line caption under each (Marketplace allows captions); lead with the benefit,
e.g. *“Gemini auto-triages every ticket — no manual tagging.”*

---

## 3. App icon design brief

Hand this to a designer or an image generator.

- **Concept**: a chat/ticket mark fused with an AI spark. E.g. a rounded speech bubble whose
  tail forms a small “ticket” notch, with a 4-point Gemini-style spark in the corner.
- **Palette**: Google-adjacent but distinct — deep indigo `#3B4CCA` to violet `#7B5BD6`
  gradient, white glyph, optional teal accent `#1FB6A6` for the spark.
- **Style**: flat, geometric, 2–3 colors max, high contrast, recognizable at 32 px.
- **Safe area**: keep the glyph within the central 80% — outer 10% may be cropped/masked.
- **Backgrounds**: deliver two versions — solid (gradient) and transparent.
- **Deliverables**: 512×512 master PNG (source of truth), exported to 256, 128, 96, 64, 32.
  Plus an SVG master if possible.

**Generator prompt (paste into an image model):**
```
A modern flat app icon for an IT service-desk chat assistant: a rounded speech bubble with a
small ticket-stub notch in its tail, and a four-point AI spark glinting in the top-right
corner. Indigo-to-violet gradient (#3B4CCA → #7B5BD6) background, clean white glyph, a single
teal accent on the spark. Minimal, geometric, high contrast, centered, generous padding, no
text, no drop shadow. Crisp at small sizes.
```

---

## 4. Listing QA checklist
- [ ] Short description ≤ 80 chars and reads as a benefit, not a feature dump.
- [ ] Detailed description leads with the outcome; scannable bullets; no competitor names.
- [ ] Icon legible at 32 px (zoom out to check); no text baked in.
- [ ] ≥ 2 screenshots, real UI, captioned, hero first.
- [ ] Privacy Policy + ToS URLs live on your domain and linked.
- [ ] Support email monitored; support URL resolves.
- [ ] Scopes in listing == consent screen == `appsscript.json` (no extras).
- [ ] Pricing accurate; if paid, billing path documented for reviewers.
