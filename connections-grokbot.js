/* ENESMA Agent Hub · Connections, PHASE 2: the Grok Bot connector row (key, connector URL, optional webhook).
 * Replaces the phase-1 "set up status" row with the same id. Needs connections.js.
 * The server keeps only a hash of the key. Nothing secret is stored in the browser.
 * Every signed-in agent manages their own key. The connector is scoped to that agent's Hub data. */
(function (w, d) {
  'use strict';
  var C = w.HubConnections, Auth = w.HubAuth; if (!C || !Auth) return;
  var shown = { key: '', secret: '' };
  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v; else if (k === 'disabled') e.disabled = !!v; else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return e;
  }
  function GC(s) { return (s.cn && s.cn.grokConnector) || {}; }
  function ago(iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return ''; var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'Just Now'; if (s < 3600) return Math.round(s / 60) + ' Min Ago'; if (s < 86400) return Math.round(s / 3600) + ' Hr Ago'; return Math.round(s / 86400) + ' Days Ago';
  }
  function field(ui, label, value) {
    var kids = [el('span', { class: 'pf-l', text: label })];
    if (value) kids.push(ui.copyBox(value));
    else kids.push(el('span', { class: 'cn-empty', text: 'None yet' }));
    return el('div', { class: 'pf-f' }, kids);
  }
  function headerValue() { return shown.key ? ('Bearer ' + shown.key) : ''; }

  C.register({ id: 'grokbot', icon: 'bot', name: 'Grok Bot Connector', desc: '', usedBy: 'Your Grok Bot',
    status: function (s) {
      var k = GC(s).key || {};
      if (k.hasKey && k.used) return { connected: true, detail: 'Last Used ' + ago(k.lastUsedAt) };
      if (k.hasKey) return { connected: false, detail: k.prefix ? ('API Key ' + k.prefix) : 'API Key Created' };
      return { connected: false, detail: '' };
    },
    actions: function (s, ui) {
      var k = GC(s).key || {}, a = [];
      a.push({
        label: k.hasKey ? 'Regenerate Key' : 'Generate Grok Bot Key',
        kind: 'red',
        confirm: k.hasKey ? 'Make a new key? The old key stops working immediately and your Grok Bot must be updated.' : '',
        run: function (b) {
          ui.busy(b, true, 'Creating…');
          return Auth.api('connGrokKeyCreate').then(function (r) {
            shown.key = r.key || '';
            S2(s, r.grokConnector);
            ui.refresh();
            ui.ok('Key Created.');
          }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
        }
      });
      if (k.hasKey) a.push({
        label: 'Revoke Key',
        kind: 'plain',
        confirm: 'Revoke this Grok Bot Key? Your Grok Bot loses access until you generate a new key.',
        run: function (b) {
          ui.busy(b, true);
          return Auth.api('connGrokKeyRevoke').then(function (r) {
            shown.key = '';
            S2(s, r.grokConnector);
            ui.refresh();
            ui.ok('Key Revoked.');
          }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
        }
      });
      a.push({
        label: 'Open Setup Script',
        kind: 'ghost',
        run: function (b) {
          ui.busy(b, true, 'Opening…');
          return Auth.api('connGrokSetupLink').then(function (r) {
            ui.busy(b, false);
            if (r.url) w.open(r.url, '_blank', 'noopener');
          }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
        }
      });
      if (k.hasKey || (GC(s).webhook || {}).configured) a.push({
        label: 'Disconnect',
        kind: 'plain',
        confirm: 'Disconnect Grok Bot? The key and webhook are revoked now and your Grok Bot loses access.',
        run: function (b) {
          ui.busy(b, true);
          return Auth.api('connGrokDisconnect').then(function (r) {
            shown.key = ''; shown.secret = '';
            s.cn.grok = r.grok;
            S2(s, r.grokConnector);
            ui.refresh();
            ui.ok('Grok Bot Disconnected.');
          }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
        }
      });
      return a;
    },
    panel: function (s, ui) {
      var g = GC(s), k = g.key || {}, wh = g.webhook || {}, box = el('div', { class: 'cn-form' });
      box.dataset.always = '1';
      box.appendChild(el('h4', { class: 'cn-sec', text: 'Grok Bot Connector' }));
      if (shown.key) box.appendChild(el('div', { class: 'cn-key' }, [field(ui, 'API Key', shown.key)]));
      else box.appendChild(field(ui, 'API Key', k.hasKey ? (k.prefix || 'Created') : ''));
      box.appendChild(el('h4', { class: 'cn-sec', text: 'Connector Setup' }));
      box.appendChild(field(ui, 'Name', 'ENESMA Hub'));
      box.appendChild(field(ui, 'Type', 'Remote HTTPS'));
      box.appendChild(field(ui, 'Server URL', g.mcpUrl || ''));
      box.appendChild(field(ui, 'Header Name', 'Authorization'));
      box.appendChild(field(ui, 'Header Value', headerValue()));
      if ((g.tools || []).length) {
        box.appendChild(el('h4', { class: 'cn-sec', text: 'Connector Tools' }));
        box.appendChild(el('div', { class: 'cn-tools' }, g.tools.map(function (t) {
          return el('div', { title: t.description || t.name }, [el('code', { text: t.name }), el('span', { class: 'cn-tool-kind', text: ' · ' + (t.write ? 'Update' : 'Read') })]);
        })));
      } else {
        box.appendChild(el('h4', { class: 'cn-sec', text: 'Connector Tools' }));
        box.appendChild(el('span', { class: 'cn-empty', text: 'None yet' }));
      }
      box.appendChild(webhookBox(s, ui, wh, g));
      return box;
    } });
  function S2(s, gc) { if (gc) s.cn.grokConnector = gc; }
  function webhookBox(s, ui, wh, g) {
    var wrap = el('div', { class: 'cn-webhook' });
    wrap.appendChild(el('h4', { class: 'cn-sec', text: 'Webhook' }));
    if (!s.cn || !s.cn.grokConnector) {
      wrap.appendChild(el('span', { class: 'cn-empty', text: 'None yet' }));
      return wrap;
    }
    var url = el('input', { type: 'url', maxlength: 500, value: wh.url || '', autocomplete: 'off', 'aria-label': 'Webhook URL' });
    var evs = (g.events && g.events.length) ? g.events : ['lead.created', 'document.signed', 'transaction.status_changed'];
    var labels = { 'lead.created': 'New Lead', 'document.signed': 'Document Signed', 'transaction.status_changed': 'Transaction Status Change' };
    var checks = el('div', { class: 'cn-checks' }, evs.map(function (e) {
      var cb = el('input', { type: 'checkbox', value: e });
      cb.checked = !wh.configured || (wh.events || []).indexOf(e) >= 0;
      return el('label', null, [cb, labels[e] || e]);
    }));
    function chosen() { return Array.prototype.map.call(checks.querySelectorAll('input:checked'), function (x) { return x.value; }); }
    wrap.appendChild(el('div', { class: 'pf-f' }, [el('span', { class: 'pf-l', text: 'Webhook URL' }), url]));
    wrap.appendChild(el('div', { class: 'pf-f' }, [el('span', { class: 'pf-l', text: 'Events' }), checks]));
    if (shown.secret) wrap.appendChild(el('div', { class: 'cn-key' }, [field(ui, 'Signing Secret', shown.secret)]));
    else if (wh.configured) wrap.appendChild(field(ui, 'Signing Secret', wh.secretHint || 'Saved'));
    if (wh.configured && wh.lastAt) wrap.appendChild(field(ui, 'Last Delivery', (wh.lastStatus === 'ok' ? 'Ok' : 'Failed') + ' · ' + ago(wh.lastAt)));
    var save = el('button', { class: 'btn small', type: 'button', text: wh.configured ? 'Update Webhook' : 'Save Webhook', onclick: function () { run(save, 'connWebhookSave', { url: url.value, events: chosen() }); } });
    var acts = [save];
    if (wh.configured) {
      acts.push(el('button', { class: 'btn ghost small', type: 'button', text: 'Send Test Event', onclick: function (e) {
        var b = e.currentTarget; ui.busy(b, true, 'Sending…');
        Auth.api('connWebhookTest').then(function (r) {
          S2(s, r.grokConnector); ui.busy(b, false);
          r.delivered ? ui.ok('Test Event Delivered.') : ui.err('Test Failed: ' + (r.error || 'No Response'));
          ui.refresh();
        }).catch(function (er) { ui.busy(b, false); ui.err(er.message); });
      } }));
      acts.push(el('button', { class: 'btn ghost small', type: 'button', text: 'New Secret', onclick: function () {
        if (w.confirm('Make a new signing secret? Update your routine with it right away.')) run(null, 'connWebhookSave', { url: url.value, events: chosen(), rotate: true });
      } }));
      acts.push(el('button', { class: 'btn plain small', type: 'button', text: 'Remove Webhook', onclick: function () {
        if (!w.confirm('Remove the webhook?')) return;
        Auth.api('connWebhookRemove').then(function (r) { shown.secret = ''; S2(s, r.grokConnector); ui.refresh(); }).catch(function (e) { ui.err(e.message); });
      } }));
    }
    wrap.appendChild(el('div', { class: 'pf-acts' }, acts));
    function run(b, action, body) {
      ui.busy(b, true, 'Saving…');
      Auth.api(action, body).then(function (r) {
        if (r.secret) shown.secret = r.secret;
        S2(s, r.grokConnector);
        ui.refresh();
        ui.ok('Webhook Saved.');
      }).catch(function (e) { ui.busy(b, false); ui.err(e.message); });
    }
    return wrap;
  }
})(window, document);
