# Publishing to the Google Workspace Marketplace

Public distribution adds **OAuth verification**, **brand review**, and a **store listing**
on top of a working app. Budget real calendar time — OAuth/security review can take days
to weeks depending on the scopes you request. This checklist is ordered for least friction.

> 🧑‍💻 = action in your Google Cloud / Workspace consoles. The code is already
> Marketplace-friendly: least-privilege scopes, no `https://www.googleapis.com/auth/...`
> "restricted" scopes beyond what the app needs, audit logging, and a privacy policy template.

---

## Phase A — Pre-submission readiness
- [ ] App fully working as an internal deployment (see DEPLOYMENT.md) — Marketplace review installs and tries it.
- [ ] **Minimize scopes.** Current manifest requests only: `chat.bot`, `spreadsheets`, `script.external_request`, `script.scriptapp`, `userinfo.email`. Remove any you don't use — fewer/“non-sensitive” scopes = faster review. Document *why* each is needed.
- [ ] **Brand assets**: app icon (multiple sizes), a 220×140 and larger banner, 1–5 screenshots, short + long description.
- [ ] **Legal**: a hosted **Privacy Policy** URL (template in `PRIVACY_POLICY.md`) and **Terms of Service** URL on a domain you control.
- [ ] **Support**: support email + support/marketing site URL.

---

## Phase B — OAuth consent screen & verification 🧑‍💻
Cloud Console → **APIs & Services → OAuth consent screen**:
- [ ] User type: **External** (for public) — or **Internal** if you only ever ship in-domain.
- [ ] Fill app name, support email, **authorized domains**, logo, privacy/ToS links.
- [ ] Add the exact scopes from `appsscript.json`.
- [ ] If you use **sensitive/restricted** scopes, submit for **OAuth app verification** (Google reviews; restricted scopes may require a third-party **security assessment**). *This app aims to avoid restricted scopes to keep this light.*
- [ ] Publish the consent screen (move from "Testing" to "In production").

---

## Phase C — Marketplace SDK listing 🧑‍💻
Cloud Console → enable **Google Workspace Marketplace SDK** → **App Configuration**:
- [ ] **App visibility**: Public.
- [ ] **Installation settings**: Admin-only install and/or individual install.
- [ ] **OAuth scopes**: list the same scopes (must match consent screen + manifest).
- [ ] **App integration**: select **Google Chat app** and link the **Deployment ID**.
- [ ] **Developer links**: privacy policy, ToS, support.

Then **Store Listing** tab:
- [ ] Listing name, descriptions, category (e.g., *Productivity / IT*).
- [ ] Icons, screenshots, banner, optional promo video.
- [ ] Languages/regions.
- [ ] **Pricing**: free, or link your external billing (Marketplace doesn't process subscriptions for you — handle billing yourself if paid).

---

## Phase D — Submit for review 🧑‍💻
- [ ] Click **Publish / Submit for review** in the Marketplace SDK.
- [ ] Respond to reviewer feedback (common asks: scope justification, privacy-policy specifics, demo credentials/instructions, data-handling explanation).
- [ ] On approval, the listing goes live at `workspace.google.com/marketplace`.

---

## Phase E — Post-launch 🧑‍💻
- [ ] **Versioning**: ship updates via new Apps Script deployments (`npm run deploy`); keep the Deployment ID stable or update the SDK link.
- [ ] **Monitoring**: Cloud Logging + the `AuditLog` sheet; consider error→Chat alerts.
- [ ] **Quota/billing**: watch Gemini usage (Vertex billing or AI Studio limits) and Sheets API quotas; note Google's planned Sheets-API over-quota billing (2026).
- [ ] **Support SLA**: monitor your support inbox; reviewers and admins expect responsiveness.

---

## Scope strategy (why this matters most)
Review speed is dominated by **how sensitive your scopes are**:
- **Non-sensitive** (e.g., `userinfo.email`) → minimal review.
- **Sensitive** (e.g., broad `spreadsheets`) → OAuth verification.
- **Restricted** (Gmail/Drive read-all, etc.) → verification **+** possible security assessment.

This app deliberately stays in the non-sensitive/sensitive band. If you extend it (e.g., to
read Drive knowledge bases), expect a heavier review and budget for it.

## Internal-only alternative
If you don't need other organizations, set OAuth consent to **Internal** and Marketplace
visibility to your domain. You skip external verification entirely and install via Admin
console — the fastest route to "live for my company."
