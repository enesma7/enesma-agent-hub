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
  var esTok = '';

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
    check: 'M5 12l5 5 9-10'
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
  register({ id: 'google-email', icon: 'mail', name: 'Email (Google)', desc: 'Sends E-Sign invitations and reminders from your own Gmail. Send only; it can’t read your inbox.', usedBy: 'E-Sign',
    status: function () {
      if (S.gErr) return { connected: false, detail: 'Google sign-in unavailable', warn: true };
      if (g().connected) return { connected: true, detail: g().email || '' };
      return { connected: false, detail: g().error ? 'Needs reconnecting' : '', warn: !!g().error };
    },
    actions: function (s, ui) { return googleActions(ui, g().connected); } });
  register({ id: 'google-calendar', icon: 'cal', name: 'Calendar (Google)', desc: 'Lets ENESMA tools add your follow-ups and closing dates to your Google Calendar.', usedBy: 'CRM follow-ups',
    status: function () {
      if (S.gErr) return { connected: false, detail: 'Google sign-in unavailable', warn: true };
      if (g().calendar) return { connected: true, detail: g().email || '' };
      return { connected: false, detail: g().calendarNeedsReconnect ? 'Reconnect Google to add Calendar' : '', warn: !!g().calendarNeedsReconnect };
    },
    actions: function (s, ui) { return googleActions(ui, g().calendar); } });
  function googleActions(ui, on) {
    var out = [{ label: on ? 'Reconnect' : 'Connect Google', kind: on ? 'ghost' : 'red', run: function (b) { connectGoogle(b, ui); } }];
    if (g().connected) out.push({ label: 'Disconnect', kind: 'plain', confirm: 'Disconnect Google? E-Sign won’t be able to send email, and Calendar stops, until you connect again.', run: function (b) { busy(b, true); return esCall('gmailDisconnect').then(function (r) { S.g = r; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } });
    return out;
  }
  function connectGoogle(b, ui) {
    busy(b, true, 'Opening Google…');
    esCall('gmailStart', { via: 'hub' }).then(function (r) { try { sessionStorage.setItem('hub_gconn', '1'); } catch (e) { } location.href = r.url; }).catch(function (e) { busy(b, false); ui.err(e.message); });
  }

  register({ id: 'crm-mailbox', icon: 'inbox', name: 'CRM mailbox', desc: 'Business mailbox the CRM uses for bulk and campaign email (app password; sent through the ENESMA relay).', usedBy: 'Transaction Center CRM',
    status: function (s) { var m = s.cn.mailbox || {}; return m.available === false ? { connected: false, detail: 'Not installed yet' } : { connected: !!m.connected, detail: m.account || '' }; },
    actions: function (s, ui) {
      var m = s.cn.mailbox || {}; if (m.available === false) return [];
      var a = [{ label: m.connected ? 'Change mailbox' : 'Connect mailbox', kind: m.connected ? 'ghost' : 'red', toggle: 'mailbox' }];
      if (m.connected) a.push({ label: 'Send test', kind: 'ghost', run: function (b) { busy(b, true, 'Sending…'); return Auth.api('connMailboxTest', {}).then(function (r) { busy(b, false); ui.ok('Test email sent to ' + r.to + '.'); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } },
        { label: 'Disconnect', kind: 'plain', confirm: 'Disconnect the CRM mailbox? Email campaigns stop until you connect again.', run: function (b) { busy(b, true); return Auth.api('connMailboxDisconnect').then(function (r) { s.cn.mailbox = r.mailbox; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); } });
      return a;
    },
    panel: function (s, ui) {
      var m = s.cn.mailbox || {}, provs = m.providers || { gmail: { label: 'Gmail' } };
      var sender = el('input', { type: 'email', maxlength: 120, placeholder: 'you@yourbusiness.com', value: m.account || '', autocomplete: 'off' }), pw = el('input', { type: 'password', autocomplete: 'new-password', placeholder: 'App password' }),
        pr = el('select', null, Object.keys(provs).map(function (k) { return el('option', { value: k, text: provs[k].label || k }); })), nm = el('input', { type: 'text', maxlength: 80, placeholder: 'Name shown to clients' });
      pr.value = m.provider || 'gmail';
      var go = el('button', { class: 'btn', type: 'button', text: 'Save mailbox', onclick: function () {
        busy(go, true, 'Saving…');
        Auth.api('connMailboxSave', { sender: sender.value, secret: pw.value, provider: pr.value, fromName: nm.value }).then(function (r) { s.cn.mailbox = r.mailbox; pw.value = ''; ui.refresh(); ui.ok('Mailbox connected.'); }).catch(function (e) { busy(go, false); ui.err(e.message); });
      } });
      return el('div', { class: 'cn-form' }, [el('p', { class: 'pf-h', text: 'Use a business address with an app password (never your normal password). Personal addresses are not allowed.' }),
        el('div', { class: 'pf-row' }, [fld('Mailbox address', sender), fld('Provider', pr)]), el('div', { class: 'pf-row' }, [fld('App password', pw), fld('From name', nm)]), el('div', { class: 'pf-acts' }, [go])]);
    } });

  register({ id: 'calendar-feed', icon: 'feed', name: 'Calendar feed', desc: 'A private link that puts your CRM follow-ups in Apple, Google or Outlook calendar.', usedBy: 'Transaction Center CRM',
    status: function (s) { var f = s.cn.calendarFeed || {}; return { connected: !!f.connected, detail: f.since ? 'Since ' + new Date(f.since).toLocaleDateString() : '' }; },
    actions: function (s, ui) {
      var on = !!(s.cn.calendarFeed || {}).connected;
      function set(v, b) { busy(b, true); return Auth.api('connFeedSet', { on: v }).then(function (r) { s.cn.calendarFeed = r.calendarFeed; s.feedUrl = r.token ? (CFG.API_URL + '?feed=' + encodeURIComponent(r.token)) : ''; ui.refresh(); }).catch(function (e) { busy(b, false); ui.err(e.message); }); }
      var a = [{ label: on ? 'New link' : 'Turn on', kind: on ? 'ghost' : 'red', confirm: on ? 'Make a new link? The old one stops working.' : '', run: function (b) { return set(true, b); } }];
      if (on) a.push({ label: 'Turn off', kind: 'plain', confirm: 'Turn off the calendar feed? Calendars subscribed to it stop updating.', run: function (b) { return set(false, b); } });
      return a;
    },
    panel: function (s) {
      if (!s.feedUrl) return null;
      return el('div', { class: 'cn-form' }, [el('p', { class: 'pf-h', text: 'Your feed link (shown once; copy it into your calendar app’s “subscribe by URL”):' }), copyBox(s.feedUrl)]);
    } });

  register({ id: 'twilio', icon: 'chat', name: 'Texting number (Twilio)', desc: 'A texting number from ENESMA’s brokerage Twilio account. You don’t need your own Twilio account.', usedBy: 'Transaction Center CRM, phone apps',
    status: function (s) {
      var t = s.cn.twilio || {};
      if (t.connected) return { connected: true, detail: fmtPhone(t.number) + (t.applied ? '' : ' · finishing setup') };
      return { connected: false, detail: t.status === 'requested' ? 'Requested · waiting for the broker' : '' };
    },
    actions: function (s, ui) {
      var t = s.cn.twilio || {};
      if (t.connected || t.status === 'requested') return [];
      return [{ label: 'Request a number', kind: 'red', toggle: 'twilio' }];
    },
    panel: function (s, ui) {
      var t = s.cn.twilio || {}, box = el('div', { class: 'cn-form' });
      if (!t.connected && t.status !== 'requested') {
        var area = el('input', { type: 'text', inputmode: 'numeric', maxlength: 3, placeholder: '909', 'aria-label': 'Preferred area code' });
        var go = el('button', { class: 'btn', type: 'button', text: 'Send request', onclick: function () { busy(go, true, 'Sending…'); Auth.api('connTwilioRequest', { areaCode: area.value }).then(function (r) { s.cn.twilio = r.twilio; ui.refresh(); ui.ok('Request sent to the broker.'); }).catch(function (e) { busy(go, false); ui.err(e.message); }); } });
        box.appendChild(el('p', { class: 'pf-h', text: 'The broker assigns you a number. Optional: the area code you’d like.' })); box.appendChild(el('div', { class: 'pf-row' }, [fld('Area code', area), el('div', { class: 'pf-f cn-end' }, [go])]));
      }
      if (s.cn.isAdmin) { var adm = adminTwilio(s, ui); if (adm) { box.appendChild(adm); box.dataset.always = '1'; } }
      return box.childNodes.length ? box : null;
    } });
  function adminTwilio(s, ui) {
    var host = el('div', { class: 'cn-admin' }, [el('h4', { text: 'Broker: number requests' }), el('p', { class: 'pf-h', text: 'Loading…' })]);
    Auth.api('connAdminList').then(function (r) {
      host.innerHTML = ''; host.appendChild(el('h4', { text: 'Broker: number requests' }));
      if (!r.brokerageReady) host.appendChild(el('p', { class: 'pf-msg bad', text: 'Twilio account keys are not in Script Properties yet, so assigned numbers can’t send texts.' }));
      var rows = r.twilio || [];
      if (!rows.length) host.appendChild(el('p', { class: 'pf-h', text: 'No requests or assignments yet.' }));
      rows.forEach(function (x) {
        var num = el('input', { type: 'tel', placeholder: '+1 909 555 0100', value: x.number || '', 'aria-label': 'Number for ' + x.name });
        var go = el('button', { class: 'btn small', type: 'button', text: x.status === 'assigned' ? 'Update' : 'Assign', onclick: function () { busy(go, true); Auth.api('connTwilioAssign', { userId: x.userId, number: num.value }).then(function (r2) { ui.ok(r2.note || 'Number assigned.'); ui.reload(); }).catch(function (e) { busy(go, false); ui.err(e.message); }); } });
        host.appendChild(el('div', { class: 'cn-arow' }, [el('div', null, [el('b', { text: x.name }), el('span', { class: 'pf-h', text: ' ' + x.email + (x.areaCode ? ' · wants ' + x.areaCode : '') })]), num, go]));
      });
    }).catch(function (e) { host.innerHTML = ''; host.appendChild(el('p', { class: 'pf-msg bad', text: e.message })); });
    return host;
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
  function pane() {
    var root = el('div', { class: 'cn' }), msgBox = el('p', { class: 'pf-msg', role: 'status' }), list = el('div', { class: 'cn-list' }), open = {};
    var ui = {
      ok: function (t) { msgBox.textContent = t || ''; msgBox.className = 'pf-msg ok'; },
      err: function (t) { msgBox.textContent = t || ''; msgBox.className = 'pf-msg bad'; },
      refresh: function () { draw(); }, reload: function () { load(); }, el: el, busy: busy, fld: fld, copyBox: copyBox, icon: icon, S: S, esCall: esCall
    };
    root.appendChild(el('p', { class: 'pf-h cn-lead', text: 'Connect each account once, here. Every ENESMA tool then uses it. In the tools it shows as read-only with a lock.' }));
    root.appendChild(msgBox); root.appendChild(list);
    function draw() {
      list.innerHTML = '';
      if (!S.cn) { list.appendChild(el('p', { class: 'pf-loading', text: 'Loading your connections…' })); return; }
      REG.forEach(function (c) {
        var st = c.status(S), acts = (c.actions ? c.actions(S, ui) : []), pnl = c.panel ? c.panel(S, ui) : null, showPanel = open[c.id] || (pnl && pnl.dataset && pnl.dataset.always);
        var pill = el('span', { class: 'cn-pill ' + (st.connected ? 'on' : st.warn ? 'warn' : 'off'), text: st.connected ? 'Connected' : 'Not connected' });
        var btns = el('div', { class: 'cn-acts' }, acts.map(function (a) {
          return el('button', { type: 'button', class: 'btn' + (a.kind === 'red' ? '' : a.kind === 'ghost' ? ' ghost' : ' plain') + ' small', text: a.label, onclick: function (e) {
            if (a.toggle) { open[c.id] = !open[c.id]; draw(); return; }
            if (a.confirm && !w.confirm(a.confirm)) return; ui.ok(''); var r = a.run(e.currentTarget); if (r && r.then) r.catch(function () { });
          } });
        }));
        var row = el('div', { class: 'cn-row', 'data-id': c.id }, [
          el('div', { class: 'cn-ic' }, [icon(c.icon)]),
          el('div', { class: 'cn-main' }, [el('div', { class: 'cn-name' }, [el('b', { text: c.name }), pill]), el('p', { class: 'cn-desc', text: c.desc }),
            st.detail ? el('p', { class: 'cn-detail', text: st.detail }) : null, c.usedBy ? el('p', { class: 'cn-used' }, [icon('lock', 'sm'), 'Used by ' + c.usedBy + ' (read-only there)']) : null]),
          btns]);
        list.appendChild(row);
        if (pnl && (showPanel || acts.every(function (a) { return !a.toggle; }))) list.appendChild(el('div', { class: 'cn-panel' }, [pnl]));
      });
    }
    function load() {
      var p1 = Auth.api('connList').then(function (r) { S.cn = r; S.isAdmin = !!r.isAdmin; r.isAdmin = !!r.isAdmin; });
      var p2 = esCall('gmailStatus').then(function (r) { S.g = r; S.gErr = ''; }, function (e) { S.g = null; S.gErr = e.message; });
      Promise.all([p1, p2]).then(draw).catch(function (e) { list.innerHTML = ''; list.appendChild(el('p', { class: 'pf-msg bad', text: e.message })); });
    }
    draw(); load();
    root.__ui = ui;
    return root;
  }

  /* ------------------------------ Google return + deep link (works with profile.js) ------------------------------ */
  var params = new URLSearchParams(location.search), wantOpen = params.get('open') === 'connections', gret = params.get('code') && params.get('state') ? { code: params.get('code'), state: params.get('state') } : null, gdeny = params.get('error') && params.get('state');
  if (wantOpen || gret || gdeny) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { } }
  function whenReady() {
    if (!(wantOpen || gret || gdeny)) return;
    var tm = setInterval(function () {
      if (!(Auth.S && Auth.S.token && w.HubProfile && d.querySelector('.user-chip[data-pf]'))) return;
      clearInterval(tm);
      w.HubProfile.open('connections');
      if (gret || gdeny) setTimeout(function () {
        var root = d.querySelector('.cn'), ui = root && root.__ui; if (!ui) return;
        if (gdeny) return ui.err('Google sign-in was cancelled. Choose Connect Google to try again.');
        ui.ok('Finishing your Google connection…');
        esCall('gmailConnect', gret).then(function (r) { S.g = r; ui.ok(r.calendar ? 'Google connected: email and calendar.' : 'Google email connected. Calendar was not allowed; choose Reconnect and tick Calendar to add it.'); ui.refresh(); }).catch(function (e) { ui.err(e.message); });
      }, 400);
    }, 250);
    setTimeout(function () { clearInterval(tm); }, 120000);
  }
  whenReady();
  w.HubConnections = { pane: pane, register: register, registry: function () { return REG.slice(); }, state: S, hubLink: hubLink };
})(window, document);
