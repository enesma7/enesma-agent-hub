/* ENESMA Agent Hub · My Profile → Connections tab (phase 1).
 * One place for every account the Hub tools use. The list is DATA: HubConnections.register({...}) adds a row.
 * A connector is { id, icon, name, desc, locked, status(S) -> {connected, detail, warn}, actions(S, ui) -> [{label, kind, run}], panel(S, ui) -> Element|null }.
 * S = { cn: connList from the Transaction Center, g: Google status from E-Sign (or null), isAdmin }.
 * No secrets live here: tokens and keys stay in the Apps Script backends; the browser only ever holds status. Tools show these accounts read-only and link back here. */
(function (w, d) {
  'use strict';
  var Auth = w.HubAuth; if (!Auth) return;
  var CFG = w.HUB || {};
  var REG = [], S = { cn: null, g: null, gErr: '', isAdmin: false };
  var esTok = '', gRead = 0;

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
  var ICONS = {
    mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
    cal: 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4',
    chat: 'M4 5h16v11H9l-5 4z',
    bot: 'M5 8h14v10H5z M12 4v4 M9 13h.01 M15 13h.01 M3 12v3 M21 12v3',
    inbox: 'M3 13l3-8h12l3 8v6H3z M3 13h5l1 3h6l1-3h5',
    feed: 'M5 5a14 14 0 0 1 14 14 M5 11a8 8 0 0 1 8 8 M6 19h.01',
    lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
    check: 'M5 12l5 5 9-10',
    chrome: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8.2A3.8 3.8 0 1 1 8.2 12 M12 8.2h8.2 M8.7 14.2L4.6 7.1 M15.3 14.2l-4.1 7.1'
  };
  function icon(name, cls) {
    var NS = 'http://www.w3.org/2000/svg', s = d.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'cn-ico ' + (cls || '')); s.setAttribute('aria-hidden', 'true');
    String(ICONS[name] || ICONS.bot).split(' M').forEach(function (seg, i) { var p = d.createElementNS(NS, 'path'); p.setAttribute('d', (i ? 'M' : '') + seg); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.7'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); s.appendChild(p); });
    return s;
  }
  function busy(b, on, label) { if (!b) return; if (on) { b.dataset.l = b.textContent; b.textContent = label || 'Working…'; b.disabled = true; } else { b.textContent = b.dataset.l || b.textContent; b.disabled = false; } }

  /* ------------------------------ E-Sign (Google OAuth lives there) ------------------------------ */
  function esCall(action, params) {
    var url = CFG.ESIGN_API_URL; if (!url) return Promise.reject(new Error('Google sign-in is not connected to the Hub yet.'));
    function post(body) {
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', cache: 'no-store' })
        .then(function (r) { return r.json(); }, function () { throw new Error('Could not reach E-Sign. Try again in a minute.'); })
        .then(function (j) { if (j && j.ok) return j.data; var e = new Error((j && j.error) || 'Something went wrong.'); e.code = j && j.code; throw e; });
    }
    var login = esTok ? Promise.resolve(esTok) : post({ action: 'loginWithToken', tcToken: Auth.S.token }).then(function (r) { esTok = r.token; return esTok; });
    return login.then(function (t) { return post(Object.assign({ action: action, token: t }, params || {})); }).catch(function (e) { if (e && e.code === 'AUTH') esTok = ''; throw e; });
  }

  /* ------------------------------ registry ------------------------------ */
  function register(c) {
    for (var i = 0; i < REG.length; i++) if (REG[i].id === c.id) { REG[i] = c; return; }
    REG.push(c);
  }
  function hubLink() { return (CFG.HUB_URL || 'https://agent.enesmarealty.com/') + '?open=connections'; }

  function g() { return S.g || {}; }
  var EMAIL_PROVIDERS = [
    { id: 'gmail', label: 'Google (Gmail)' },
    { id: 'yahoo', label: 'Yahoo' },
    { id: 'icloud', label: 'iCloud' },
    { id: 'outlook', label: 'Outlook / Hotmail / MSN' }
  ];
  var CAL_PLATFORMS = [
    { id: 'google', label: 'Google Calendar' },
    { id: 'apple', label: 'Apple Calendar (iCloud)' },
    { id: 'outlook', label: 'Outlook' }
  ];
  var emailProv = 'gmail', calPlat = 'google', emailProvTouched = false;
  register({ id: 'chrome-extension', icon: 'chrome', name: 'Chrome Extension', desc: '',
    status: function () { return { connected: false, label: 'Available' }; },
    actions: function () {
      return [{ label: 'Add To Chrome', kind: 'red', href: CFG.ADD_EXTENSION || 'https://chromewebstore.google.com/detail/pajlenkhhijdmglohdjpboeogddobmil' }];
    } });
  register({ id: 'email-connector', icon: 'mail', name: 'Email Connector', desc: '', usedBy: 'E-Sign · CRM',
    status: function (s) {
      var m = (s.cn && s.cn.mailbox) || {};
      if (g().connected) return { connected: true, detail: g().email || m.account || '' };
      if (m.connected) return { connected: true, detail: m.account || '' };
      if (S.gErr) return { connected: false, detail: 'Google Sign-In Unavailable', warn: true };
      if (g().calendarNeedsReconnect || g().error) return { connected: false, detail: 'Needs Reconnecting', warn: true };
      return { connected: false, detail: '' };
    },
    actions: function (s, ui) {
      var m = (s.cn && s.cn.mailbox) || {}, a = [];
      if (emailProv === 'gmail') a = a.concat(googleActions(ui, !!g().connected));
      if (m.connected) a.push({ label: 'Send Test', kind: 'ghost', run: function (b) { busy(b, true, 'Sending…'); return Auth.api('connMailboxTest', {}).then(function (r) { busy(b, false); ui.ok('Test Email Sent To ' + r.to + '.'); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } },
        { label: 'Disconnect Mailbox', kind: 'plain', confirm: 'Disconnect The Email Connector? Campaigns Stop Until You Connect Again.', run: function (b) { busy(b, true); return Auth.api('connMailboxDisconnect').then(function (r) { s.cn.mailbox = r.mailbox; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } });
      return a;
    },
    panel: function (s, ui) {
      var m = (s.cn && s.cn.mailbox) || {};
      if (!emailProvTouched && m.provider && EMAIL_PROVIDERS.some(function (p) { return p.id === m.provider; })) emailProv = m.provider;
      var box = el('div', { class: 'cn-form' });
      var picks = el('div', { class: 'cn-picks' }, EMAIL_PROVIDERS.map(function (p) {
        return el('button', { type: 'button', class: 'cn-pick' + (emailProv === p.id ? ' on' : ''), text: p.label, onclick: function () { emailProv = p.id; emailProvTouched = true; ui.refresh(); } });
      }));
      box.appendChild(picks);
      if (m.available === false) return box;
      var sender = el('input', { type: 'email', maxlength: 120, placeholder: 'you@yourbusiness.com', value: m.account || '', autocomplete: 'off' });
      var pw = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'App Password' });
      var nm = el('input', { type: 'text', maxlength: 80, placeholder: 'From Name', value: m.label || '' });
      var go = el('button', { class: 'btn', type: 'button', text: 'Save Mailbox', onclick: function () {
        busy(go, true, 'Saving…');
        Auth.api('connMailboxSave', { sender: sender.value, secret: pw.value, provider: emailProv, fromName: nm.value, label: nm.value }).then(function (r) { s.cn.mailbox = r.mailbox; pw.value = ''; ui.refresh(); ui.ok('Mailbox Connected.'); }).catch(function (e) { busy(go, false); ui.err(e.message); });
      } });
      box.appendChild(el('div', { class: 'pf-row' }, [fld('Mailbox Address', sender), fld('App Password', pw)]));
      box.appendChild(el('div', { class: 'pf-row' }, [fld('From Name', nm)]));
      box.appendChild(el('div', { class: 'pf-acts' }, [go]));
      return box;
    } });
  register({ id: 'calendar-connector', icon: 'cal', name: 'Calendar Connector', desc: '', usedBy: 'E-Sign · CRM',
    status: function (s) {
      var f = (s.cn && s.cn.calendarFeed) || {};
      if (g().connected && g().calendar) return { connected: true, detail: g().email || '' };
      if (f.connected) return { connected: true, detail: f.since ? 'Since ' + new Date(f.since).toLocaleDateString() : '' };
      if (g().calendarNeedsReconnect) return { connected: false, detail: 'Needs Reconnecting', warn: true };
      return { connected: false, detail: '' };
    },
    actions: function (s, ui) {
      var on = !!((s.cn && s.cn.calendarFeed) || {}).connected;
      function set(v, b) { busy(b, true); return Auth.api('connFeedSet', { on: v }).then(function (r) { s.cn.calendarFeed = r.calendarFeed; s.feedUrl = r.token ? (CFG.API_URL + '?feed=' + encodeURIComponent(r.token)) : ''; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); }
      var a = [];
      if (calPlat === 'google') a = a.concat(googleActions(ui, !!(g().connected && g().calendar)));
      a.push({ label: on ? 'New Link' : 'Turn On', kind: on ? 'ghost' : 'red', confirm: on ? 'Make A New Link? The Old One Stops Working.' : '', run: function (b) { return set(true, b); } });
      if (on && s.feedUrl) a.push({ label: 'Copy Link', kind: 'ghost', run: function () {
        var done = function () { ui.ok('Copied.'); };
        if (w.navigator.clipboard) w.navigator.clipboard.writeText(s.feedUrl).then(done, function () { d.execCommand('copy'); done(); });
        else done();
      } });
      if (on) a.push({ label: 'Turn Off', kind: 'plain', confirm: 'Turn Off The Calendar Feed? Calendars Subscribed To It Stop Updating.', run: function (b) { return set(false, b); } });
      return a;
    },
    panel: function (s, ui) {
      var box = el('div', { class: 'cn-form' });
      box.appendChild(el('div', { class: 'cn-picks' }, CAL_PLATFORMS.map(function (p) {
        return el('button', { type: 'button', class: 'cn-pick' + (calPlat === p.id ? ' on' : ''), text: p.label, onclick: function () { calPlat = p.id; ui.refresh(); } });
      })));
      if (s.feedUrl) box.appendChild(el('div', null, [el('span', { class: 'pf-l', text: 'Feed Link' }), copyBox(s.feedUrl)]));
      return box;
    } });
  function googleActions(ui, on) {
    var out = [{ label: on ? 'Reconnect' : 'Connect Google', kind: on ? 'ghost' : 'red', run: function (b) { connectGoogle(b, ui); } }];
    if (g().connected) out.push({ label: 'Disconnect Google', kind: 'plain', confirm: 'Disconnect Google? E-Sign won’t be able to send email, and Calendar stops, until you connect again.', run: function (b) { busy(b, true); return esCall('gmailDisconnect').then(function (r) { S.g = r; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } });
    return out;
  }
  function connectGoogle(b, ui) {
    busy(b, true, 'Opening Google…');
    esCall('gmailStart', { via: 'hub' }).then(function (r) { try { sessionStorage.setItem('hub_gconn', '1'); } catch (e) { } location.href = r.url; }).catch(function (e) { busy(b, false); ui.err(e.message); });
  }

  var twDraft = { sid: '', token: '', number: '', numbers: [], open: false };   // in memory only; cleared on success, disconnect or when the tab closes
  register({ id: 'twilio', icon: 'chat', name: 'Twilio', desc: 'Your own Twilio account and number.', usedBy: 'Transaction Center CRM',
    status: function (s) {
      var t = s.cn.twilio || {};
      return t.connected ? { connected: true, detail: fmtPhone(t.number) + (t.accountSid ? ' · ' + t.accountSid : '') } : { connected: false, detail: '' };
    },
    actions: function (s, ui) {
      var t = s.cn.twilio || {}, a = [{ label: t.connected ? 'Edit' : 'Connect', kind: 'red', toggle: 'twilio' }];
      if (t.connected) a.push({ label: 'Send Test Text', kind: 'ghost', run: function (b) { busy(b, true, 'Sending…'); return Auth.api('connTwilioTest').then(function (r) { busy(b, false); ui.ok('Test text sent to ' + r.to + '.'); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } },
        { label: 'Disconnect', kind: 'plain', confirm: 'Disconnect Twilio? Texting through ENESMA stops until you connect again.', run: function (b) { busy(b, true); return Auth.api('connTwilioDisconnect').then(function (r) { twDraft = { sid: '', token: '', number: '', numbers: [], open: false }; s.cn.twilio = r.twilio; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } });
      return a;
    },
    panel: function (s, ui) {
      var t = s.cn.twilio || {}, box = el('div', { class: 'cn-form' });
      var sid = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 40, placeholder: 'AC…', 'aria-label': 'Account SID', value: twDraft.sid }),
        tok = el('input', { type: 'password', autocomplete: 'new-password', maxlength: 80, placeholder: t.connected ? t.token : '', 'aria-label': 'Auth Token', value: twDraft.token }),
        num;
      if (twDraft.numbers.length) {
        num = el('select', { 'aria-label': 'Phone Number' }, twDraft.numbers.map(function (n) { return el('option', { value: n.number, text: fmtPhone(n.number) }); }));
        num.value = twDraft.number || twDraft.numbers[0].number;
      } else num = el('input', { type: 'tel', autocomplete: 'off', placeholder: '+1…', 'aria-label': 'Phone Number', value: twDraft.number || (t.connected ? t.number : '') });
      if (t.connected && !twDraft.sid) sid.placeholder = t.accountSid;
      [sid, tok, num].forEach(function (i) { i.addEventListener('input', function () { twDraft.sid = sid.value; twDraft.token = tok.value; twDraft.number = num.value; }); i.addEventListener('change', function () { twDraft.number = num.value; }); });
      box.appendChild(el('div', { class: 'pf-row' }, [fld('Account SID', sid), fld('Auth Token', tok)]));
      box.appendChild(el('div', { class: 'pf-row' }, [fld('Phone Number', num)]));
      var go = el('button', { class: 'btn', type: 'button', text: t.connected ? 'Update' : 'Connect', onclick: function () { twConnect(s, ui, go); } });
      box.appendChild(el('div', { class: 'pf-acts' }, [go]));
      return box;
    } });
  function twConnect(s, ui, b) {
    var p = d;
    var sidEl = p.querySelector('input[aria-label="Account SID"]'), tokEl = p.querySelector('input[aria-label="Auth Token"]'), numEl = p.querySelector('[aria-label="Phone Number"]');
    twDraft.sid = (sidEl && sidEl.value) || ''; twDraft.token = (tokEl && tokEl.value) || ''; twDraft.number = (numEl && numEl.value) || twDraft.number;
    var sid = twDraft.sid.trim();
    busy(b, true, 'Checking…');
    return Auth.api('connTwilioConnect', { accountSid: sid, authToken: twDraft.token, number: twDraft.number }).then(function (r) {
      s.cn.twilio = r.twilio;
      if (r.needNumber) { twDraft.numbers = r.numbers || []; twDraft.number = ''; twDraft.open = true; ui.refresh(); ui.ok('Choose a phone number.'); return; }
      twDraft = { sid: '', token: '', number: '', numbers: [], open: false }; ui.refresh(); ui.ok('Twilio Connected.');
    }).catch(function (e) { busy(b, false); ui.err(e.message); });
  }

  register({ id: 'grokbot', icon: 'bot', name: 'Grok Bot', desc: 'Your own Grok Bot, set up with the ENESMA setup script.', usedBy: 'Your Grok Bot',
    status: function (s) { var k = s.cn.grok || {}; return { connected: !!k.setUp, detail: k.setUp ? 'Set up' : '' }; },
    actions: function (s, ui) {
      var k = s.cn.grok || {};
      return [{ label: 'Open setup script', kind: k.setUp ? 'ghost' : 'red', run: function (b) { busy(b, true, 'Opening…'); return Auth.api('connGrokSetupLink').then(function (r) { busy(b, false); if (r.url) w.open(r.url, '_blank', 'noopener'); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } },
        { label: k.setUp ? 'Mark not set up' : 'Mark as set up', kind: 'ghost', run: function (b) { busy(b, true); return Auth.api('connGrokSetUp', { setUp: !k.setUp }).then(function (r) { s.cn.grok = r.grok; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } }];
    } });

  function fmtPhone(n) { var m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(n || ''); return m ? '(' + m[1] + ') ' + m[2] + '-' + m[3] : (n || ''); }
  function fld(label, input) { return el('label', { class: 'pf-f' }, [el('span', { class: 'pf-l', text: label }), input]); }
  function copyBox(text) {
    var inp = el('input', { type: 'text', readonly: true, value: text, 'aria-label': 'Copy this value' });
    var b = el('button', { class: 'btn small', type: 'button', text: 'Copy', onclick: function () { inp.select(); var done = function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }; if (w.navigator.clipboard) w.navigator.clipboard.writeText(text).then(done, function () { d.execCommand('copy'); done(); }); else { d.execCommand('copy'); done(); } } });
    return el('div', { class: 'cn-copy' }, [inp, b]);
  }

  /* ------------------------------ pane ------------------------------ */
  var modalId = '';
  function closeConnectorModal() {
    modalId = '';
    var old = d.querySelector('.cn-modal');
    if (old) old.remove();
  }
  function pane() {
    var root = el('div', { class: 'cn' }), msgBox = el('p', { class: 'pf-msg', role: 'status' }), list = el('div', { class: 'cn-list' });
    var ui = {
      ok: function (t) { msgBox.textContent = t || ''; msgBox.className = 'pf-msg ok'; },
      err: function (t) { msgBox.textContent = t || ''; msgBox.className = 'pf-msg bad'; },
      refresh: function () { draw(); }, reload: function () { load(); }, el: el, busy: busy, fld: fld, copyBox: copyBox, icon: icon, S: S, esCall: esCall
    };
    root.appendChild(msgBox); root.appendChild(list);
    function actionBtn(a, c) {
      if (a.href) return el('a', { class: 'btn' + (a.kind === 'red' ? '' : a.kind === 'ghost' ? ' ghost' : ' plain') + ' small', href: a.href, target: '_blank', rel: 'noopener', text: a.label });
      return el('button', { type: 'button', class: 'btn' + (a.kind === 'red' ? '' : a.kind === 'ghost' ? ' ghost' : ' plain') + ' small', text: a.label, onclick: function (e) {
        if (a.toggle) { modalId = c.id; draw(); return; }
        if (a.confirm && !w.confirm(a.confirm)) return; ui.ok(''); var r = a.run(e.currentTarget); if (r && r.then) r.catch(function () { });
      } });
    }
    function drawModal(c) {
      closeConnectorModal();
      modalId = c.id;
      var st = c.status(S), acts = (c.actions ? c.actions(S, ui) : []).filter(function (a) { return !a.toggle; }), pnl = c.panel ? c.panel(S, ui) : null;
      var pill = el('span', { class: 'cn-pill ' + (st.connected ? 'on' : st.warn ? 'warn' : 'off'), text: st.label || (st.connected ? 'Connected' : 'Not Connected') });
      var box = el('div', { class: 'cn-modal-box' }, [
        el('button', { class: 'cn-modal-x', type: 'button', 'aria-label': 'Close', text: '×', onclick: function () { closeConnectorModal(); } }),
        el('div', { class: 'cn-modal-head' }, [el('div', { class: 'cn-ic' }, [icon(c.icon)]), el('h3', { text: c.name }), pill]),
        st.detail ? el('p', { class: 'cn-detail', text: st.detail }) : null,
        acts.length ? el('div', { class: 'cn-modal-acts' }, acts.map(function (a) { return actionBtn(a, c); })) : null,
        pnl ? el('div', { class: 'cn-panel' }, [pnl]) : null
      ]);
      var overlay = el('div', { class: 'cn-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': c.name, onclick: function (e) { if (e.target === overlay) closeConnectorModal(); } }, [box]);
      d.body.appendChild(overlay);
    }
    function draw() {
      list.innerHTML = '';
      var keep = modalId;
      closeConnectorModal();
      modalId = keep;
      if (!S.cn) { list.appendChild(el('p', { class: 'pf-loading', text: 'Loading Your Connections…' })); return; }
      var order = ['grokbot', 'chrome-extension', 'email-connector', 'calendar-connector', 'twilio'];
      var sorted = REG.filter(function (c) { return order.indexOf(c.id) >= 0; }).sort(function (a, b) {
        var ia = order.indexOf(a.id), ib = order.indexOf(b.id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      sorted.forEach(function (c) {
        var st = c.status(S);
        var pill = el('span', { class: 'cn-pill ' + (st.connected ? 'on' : st.warn ? 'warn' : 'off'), text: st.label || (st.connected ? 'Connected' : 'Not Connected') });
        var row = el('button', { type: 'button', class: 'cn-row', 'data-id': c.id, onclick: function () { modalId = c.id; draw(); } }, [
          el('div', { class: 'cn-ic' }, [icon(c.icon)]),
          el('div', { class: 'cn-main' }, [el('div', { class: 'cn-name' }, [el('b', { text: c.name, title: c.desc || '' }), pill]),
            st.detail ? el('p', { class: 'cn-detail', text: st.detail }) : null])
        ]);
        list.appendChild(row);
      });
      if (modalId) {
        var openC = null;
        for (var i = 0; i < sorted.length; i++) if (sorted[i].id === modalId) openC = sorted[i];
        if (openC) drawModal(openC);
        else closeConnectorModal();
      }
    }
    function load() {
      var seen = gRead;
      var p1 = Auth.api('connList').then(function (r) { S.cn = r; S.isAdmin = !!r.isAdmin; r.isAdmin = !!r.isAdmin; });
      var p2 = esCall('gmailStatus').then(function (r) {
        if (seen !== gRead) return;
        S.g = r; S.gErr = '';
      }, function (e) {
        if (seen !== gRead) return;
        S.g = null; S.gErr = e.message;
      });
      Promise.all([p1, p2]).then(draw).catch(function (e) { list.innerHTML = ''; list.appendChild(el('p', { class: 'pf-msg bad', text: e.message })); });
    }
    modalId = '';
    draw(); load();
    root.__ui = ui;
    return root;
  }
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !d.querySelector('.cn-modal')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    closeConnectorModal();
  }, true);

  /* ------------------------------ Google return + deep link (works with profile.js) ------------------------------ */
  var params = new URLSearchParams(location.search), wantOpen = params.get('open') === 'connections', gret = params.get('code') && params.get('state') ? { code: params.get('code'), state: params.get('state') } : null, gdeny = params.get('error') && params.get('state');
  if (wantOpen || gret || gdeny) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { } }
  /* profile.js mounts .cn only after profileGet. That is often slower than a few hundred milliseconds, and a second open() replaces the pane. */
  var PANE_WAIT_MS = 120000;
  var NOT_OPEN = 'Google sign-in could not finish because Connections did not open. Choose Connect Google to try again.';
  function liveUi() {
    var root = d.querySelector('.cn');
    return root && root.__ui ? root.__ui : null;
  }
  function showLoose(text, bad) {
    var host = d.querySelector('.pf-body') || d.body;
    if (!host || !host.appendChild) return;
    host.appendChild(el('p', { class: 'pf-msg' + (bad ? ' bad' : ' ok'), role: 'status', text: text }));
  }
  function paint(kind, text, refresh) {
    var ui = liveUi();
    if (!ui) return false;
    ui[kind](text);
    if (refresh) ui.refresh();
    return true;
  }
  function paintWhenVisible(kind, text, refresh) {
    if (paint(kind, text, refresh)) return;
    var began = Date.now();
    var wait = setInterval(function () {
      if (paint(kind, text, refresh)) { clearInterval(wait); return; }
      if (Date.now() - began >= PANE_WAIT_MS) { clearInterval(wait); showLoose(text, kind === 'err'); }
    }, 250);
  }
  function googleDoneText(r) {
    return r.calendar ? 'Google connected: email and calendar.' : 'Google email connected. Calendar was not allowed; choose Reconnect and tick Calendar to add it.';
  }
  function whenReady() {
    if (w.__enesmaOAuthHandoff) return;
    if (!(wantOpen || gret || gdeny)) return;
    var opened = false, began = Date.now(), openedAt = 0;
    var tm = setInterval(function () {
      var now = Date.now();
      if (!opened) {
        if (!(Auth.S && Auth.S.token && w.HubProfile && d.querySelector('.user-chip[data-pf]'))) {
          if ((gret || gdeny) && now - began >= PANE_WAIT_MS) { clearInterval(tm); showLoose(NOT_OPEN, true); }
          return;
        }
        opened = true;
        openedAt = now;
        w.HubProfile.open('connections');
      }
      if (!(gret || gdeny)) { clearInterval(tm); return; }
      var ui = liveUi();
      if (!ui) {
        if (now - openedAt >= PANE_WAIT_MS) { clearInterval(tm); showLoose(NOT_OPEN, true); }
        return;
      }
      clearInterval(tm);
      if (gdeny) { ui.err('Google sign-in was cancelled. Choose Connect Google to try again.'); return; }
      /* Drop a gmailStatus that pane() already started; it describes the account from before this exchange. */
      gRead++;
      ui.ok('Finishing your Google connection…');
      esCall('gmailConnect', gret).then(function (r) {
        gRead++;
        S.g = r;
        paintWhenVisible('ok', googleDoneText(r), true);
      }).catch(function (e) { paintWhenVisible('err', e.message, false); });
    }, 250);
  }
  whenReady();
  w.HubConnections = { pane: pane, register: register, registry: function () { return REG.slice(); }, state: S, hubLink: hubLink };
})(window, document);
