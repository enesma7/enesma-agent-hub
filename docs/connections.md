# My Profile → Connections

One tab (between **Profile** and **Password**) for every account the ENESMA tools use: Email and Calendar (Google), CRM mailbox, Calendar feed, Twilio (the agent's own account), Grok Bot. Tools show these read-only with a lock and a link back (`https://agent.enesmarealty.com/?open=connections`).

* Files: `connections.js` (registry + rows), `connections-grokbot.js` (phase 2: Grok Bot key / connector / webhook), `connections.css`; `profile.js` adds the tab and `open(startTab)`; `config.js` has `ESIGN_API_URL`.
* **Data-driven**: `HubConnections.register({ id, icon, name, desc, usedBy, status(S), actions(S, ui), panel(S, ui) })` adds a row. Phase 2 replaces the `grokbot` row by registering the same id.
* The browser holds **status only**. Google tokens, the sealed Twilio Auth Token and key hashes live in the Apps Script backends; the Grok Bot key and webhook secret are shown once and kept in page memory.
* Backends, tests, screenshots and deploy steps: `enesma-app` → `transactions/connections-backend/` (README.md, DEPLOY.md).
* Test here: `node tests/connections.test.cjs` (static). Behaviour is tested in Chrome from `enesma-app` (`test/hub-e2e.js`, `HUB_DIR=<this checkout>`).

* No explanatory text on the tab: titles, labels, values and buttons only. Every connection is the agent's own; nothing falls back to a brokerage account.
