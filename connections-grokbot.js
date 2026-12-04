/* ENESMA Agent Hub · Connections, PHASE 2: the Grok Bot connector row (key, connector URL, optional webhook).
 * Replaces the phase-1 "set up status" row with the same id. Needs connections.js. The key is shown ONCE (the server keeps only a hash);
 * nothing secret is stored in the browser. Setup steps below are written from xAI's public docs and are marked "unverified" where we have not confirmed the Grok Bot screen ourselves. */
(function (w, d) {
  'use strict';
  var C = w.HubConnections, Auth = w.HubAuth; if (!C || !Auth) return;
  var shown = { key: '', secret: '' };   // in memory only, cleared on tab close
  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v === null || v === undefined || v === false) return; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return e;
  }
  function GC(s) { return (s.cn && s.cn.grokConnector) || {}; }
  function ago(iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return ''; var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' hr ago'; return Math.round(s / 86400) + ' days ago';
  }
  function unverified() { return el('span', { class: 'cn-unv', text: 'unverified', title: 'Based on xAI’s public docs; not yet confirmed on screen by ENESMA.' }); }

  C.register({ id: 'grokbot', icon: 'bot', name: 'Grok Bot', desc: 'Let your own Grok Bot read your ENESMA leads, transactions, calendar and profile, and make safe updates. Nothing is deleted or sent.', usedBy: 'Your Grok Bot',
    status: function (s) {
      var k = GC(s).key || {};
      if (k.hasKey && k.used) return { connected: true, detail: 'Last used ' + ago(k.lastUsedAt) };
      if (k.hasKey) return { connected: false, detail: 'Key created. Waiting for your Grok Bot to use it.' };
      return { connected: false, detail: (s.cn.grok || {}).setUp ? 'Setup script done. Generate a key to connect.' : '' };
    },
    actions: function (s, ui) {
      var k = GC(s).key || {}, a = [{ label: k.hasKey ? 'Replace key' : 'Generate Grok Bot key', kind: 'red', confirm: k.hasKey ? 'Make a new key? The old key stops working immediately and your Grok Bot must be updated.' : '',
        run: function (b) { ui.busy(b, true, 'Creating…'); return Auth.api('connGrokKeyCreate').then(function (r) { shown.key = r.key; S2(s, r.grokConnector); ui.refresh(); ui.ok('Key created. Copy it now. It is shown only once.'); }).catch(function (e) { ui.busy(b, false); ui.err(e.message); }); } },
        { label: 'Open setup script', kind: 'ghost', run: function (b) { ui.busy(b, true, 'Opening…'); return Auth.api('connGrokSetupLink').then(function (r) { ui.busy(b, false); if (r.url) w.open(r.url, '_blank', 'noopener'); }).catch(function (e) { ui.busy(b, false); ui.err(e.message); }); } },
        { label: (s.cn.grok || {}).setUp ? 'Mark not set up' : 'Mark as set up', kind: 'ghost', run: function (b) { ui.busy(b, true); return Auth.api('connGrokSetUp', { setUp: !(s.cn.grok || {}).setUp }).then(function (r) { s.cn.grok = r.grok; ui.refresh(); }).catch(function (e) { ui.busy(b, false); ui.err(e.message); }); } }];
      if (k.hasKey || (GC(s).webhook || {}).configured) a.push({ label: 'Disconnect', kind: 'plain', confirm: 'Disconnect Grok Bot? The key and webhook are revoked now and your Grok Bot loses access.', run: function (b) { ui.busy(b, true); return Auth.api('connGrokDisconnect').then(function (r) { shown.key = ''; shown.secret = ''; s.cn.grok = r.grok; S2(s, r.grokConnector); ui.refresh(); ui.ok('Grok Bot disconnected.'); }).catch(function (e) { ui.busy(b, false); ui.err(e.message); }); } });
      return a;
    },
    panel: function (s, ui) {
      var g = GC(s), k = g.key || {}, wh = g.webhook || {}, box = el('div', { class: 'cn-form' });
      box.dataset.always = '1';
      if (shown.key) box.appendChild(el('div', { class: 'cn-key' }, [el('p', { text: 'Your Grok Bot key. Copy it now; we can’t show it again.' }), ui.copyBox(shown.key)]));
      else if (k.hasKey) box.appendChild(el('p', { class: 'pf-h', text: 'Key ' + (k.prefix || '') + ' · created ' + new Date(k.createdAt).toLocaleDateString() + (k.used ? ' · last used ' + ago(k.lastUsedAt) : ' · not used yet') }));
      box.appendChild(el('h4', { class: 'cn-sec', text: 'Add it to your Grok Bot' }));
      box.appendChild(el('ol', { class: 'cn-steps' }, [
        el('li', { text: 'Generate your key above and copy it.' }),
        el('li', {}, ['In Grok Bot, open Connect apps and choose Add a custom connector. ', unverified()]),
        el('li', {}, ['Type: Remote HTTPS. Name: ENESMA Hub. Server URL: the address below. ', unverified()]),
        el('li', {}, ['Add an HTTP header named Authorization with the value Bearer and your key (the word Bearer, a space, then the key). ', unverified()]),
        el('li', {}, ['Save it, then ask your Grok Bot: “List my newest ENESMA leads.” ', unverified()])]));
      if (g.mcpUrl) box.appendChild(ui.copyBox(g.mcpUrl));
      else box.appendChild(el('p', { class: 'pf-msg bad', text: 'The connector address is not switched on yet. The broker still needs to publish it (see the deploy steps).' }));
      box.appendChild(el('h4', { class: 'cn-sec', text: 'What your Grok Bot can do' }));
      box.appendChild(el('p', { class: 'pf-h', text: 'Your own data only. It reads, and makes safe updates. It cannot delete anything or send anything.' }));
      box.appendChild(el('div', { class: 'cn-tools' }, (g.tools || []).map(function (t) { return el('div', { title: t.description }, [el('code', { text: t.name }), el('span', { class: 'pf-h', text: t.write ? ' · update' : ' · read' })]); })));
      box.appendChild(webhookBox(s, ui, wh));
      return box;
    } });
  function S2(s, gc) { s.cn.grokConnector = gc; }
  function webhookBox(s, ui, wh) {
    var url = el('input', { type: 'url', maxlength: 500, placeholder: 'https://… (your Grok Bot routine webhook)', value: wh.url || '', autocomplete: 'off', 'aria-label': 'Webhook URL' });
    var evs = (s.cn.grokConnector.events || []), checks = el('div', { class: 'cn-checks' }, evs.map(function (e) {
      var cb = el('input', { type: 'checkbox', value: e }); cb.checked = !wh.configured || (wh.events || []).indexOf(e) >= 0;
      return el('label', null, [cb, ({ 'lead.created': 'New lead', 'document.signed': 'Document signed', 'transaction.status_changed': 'Transaction status change' })[e] || e]);
    }));
    function chosen() { return Array.prototype.map.call(checks.querySelectorAll('input:checked'), function (x) { return x.value; }); }
    var save = el('button', { class: 'btn small', type: 'button', text: wh.configured ? 'Update webhook' : 'Save webhook', onclick: function () { run(save, 'connWebhookSave', { url: url.value, events: chosen() }); } });
    var kids = [el('h4', { class: 'cn-sec', text: 'Optional: send events to your Grok Bot' }),
      el('p', { class: 'pf-h' }, ['Paste the webhook URL of a Grok Bot routine and the Hub will post new leads, signed documents and status changes to it. ', unverified(), ' (We haven’t confirmed how Grok Bot routines expose a webhook URL.)']),
      el('div', { class: 'pf-f' }, [url]), checks];
    var secretBox = shown.secret ? el('div', { class: 'cn-key' }, [el('p', { text: 'Webhook signing secret. Copy it now; it is shown once. Check each post’s X-ENESMA-Signature (sha256 HMAC of timestamp + "." + body).' }), ui.copyBox(shown.secret)]) : null;
    if (secretBox) kids.push(secretBox);
    var acts = [save];
    if (wh.configured) {
      acts.push(el('button', { class: 'btn ghost small', type: 'button', text: 'Send test event', onclick: function (e) { var b = e.currentTarget; ui.busy(b, true, 'Sending…'); Auth.api('connWebhookTest').then(function (r) { S2(s, r.grokConnector); ui.busy(b, false); r.delivered ? ui.ok('Test event delivered.') : ui.err('Test failed: ' + (r.error || 'no response')); ui.refresh(); }).catch(function (er) { ui.busy(b, false); ui.err(er.message); }); } }));
      acts.push(el('button', { class: 'btn ghost small', type: 'button', text: 'New secret', onclick: function () { if (w.confirm('Make a new signing secret? Update your routine with it right away.')) run(null, 'connWebhookSave', { url: url.value, events: chosen(), rotate: true }); } }));
      acts.push(el('button', { class: 'btn plain small', type: 'button', text: 'Remove', onclick: function () { if (w.confirm('Remove the webhook?')) Auth.api('connWebhookRemove').then(function (r) { shown.secret = ''; S2(s, r.grokConnector); ui.refresh(); }).catch(function (e) { ui.err(e.message); }); } }));
      kids.push(el('p', { class: 'pf-h', text: 'Secret …' + (wh.secretHint || '').replace('…', '') + (wh.lastAt ? ' · last delivery ' + (wh.lastStatus === 'ok' ? 'ok' : 'failed' + (wh.lastError ? ' (' + wh.lastError + ')' : '')) + ' ' + ago(wh.lastAt) : '') }));
    }
    kids.push(el('div', { class: 'pf-acts' }, acts));
    function run(b, action, body) {
      ui.busy(b, true, 'Saving…');
      Auth.api(action, body).then(function (r) { if (r.secret) shown.secret = r.secret; S2(s, r.grokConnector); ui.refresh(); ui.ok('Webhook saved.'); }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
    }
    return el('div', null, kids);
  }
})(window, document);
