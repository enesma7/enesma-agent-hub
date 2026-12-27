# My Profile → Connections

One tab (between **Profile** and **Password**) for every account the ENESMA tools use: Email and Calendar (Google), CRM Mailbox, Calendar Feed, Twilio (the agent's own account), Grok Bot Connector. Tools show these read-only with a lock and a link back (`https://agent.enesmarealty.com/?open=connections`).

* Files: `connections.js` (registry + rows), `connections-grokbot.js` (phase 2: Grok Bot key / connector / webhook), `connections.css`; `profile.js` adds the tab and `open(startTab)`; `config.js` has `ESIGN_API_URL`.
* **Data-driven**: `HubConnections.register({ id, icon, name, desc, usedBy, status(S), actions(S, ui), panel(S, ui) })` adds a row. Phase 2 replaces the `grokbot` row by registering the same id.
* The browser holds **status only**. Google tokens, the sealed Twilio Auth Token and key hashes live in the Apps Script backends; the Grok Bot key and webhook secret are shown once and kept in page memory.
* Every signed-in agent can open Connections and generate or revoke their own Grok Bot Key. The key is scoped to that agent's Hub data.
* Backends: Transaction Center `Connections.gs` + `GrokBotConnector.gs`, E-Sign `GoogleConnect.gs`, Cloudflare Worker `https://enesma-hub-connector.enesma.workers.dev/mcp`. Deploy notes live in `enesma-app` → `transactions/connections-backend/DEPLOY.md`.
* Test here: `node tests/connections.test.cjs`.

* No explanatory text on the tab: titles, labels, values and buttons only. Every connection is the agent's own; nothing falls back to a brokerage account.
