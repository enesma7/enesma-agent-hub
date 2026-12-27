/* ENESMA Agent Hub · Brokerage Admin Dashboard (Admin / Broker only).
 * Onboarding, Offboarding, User Records, and Brokerage E-Books live here.
 * E-Sign action "ob" proxies Transaction Center onboarding. User Records use E-Sign "agentRecords".
 * Overview metrics use Transaction Center dashboard / listUsers / publicAgents and E-Books ebLoad. */
(function (w, d) {
  'use strict';
  var Auth = w.HubAuth, CFG = w.HUB || {};
  if (!Auth) return;
  var esTok = '';
  var STATUS = { invited: 'Invited', intake: 'Intake Submitted', packet_sent: 'Out For Signature', signed: 'Signed · DRE Pending', active: 'Active', offboarding: 'Offboarding', terminated: 'Offboarded', canceled: 'Canceled' };
  var ONBOARD = { invited: 1, intake: 1, packet_sent: 1, signed: 1, canceled: 1 };
  var OFFBOARD = { active: 1, signed: 1, offboarding: 1, terminated: 1 };
  var ROLES = [['agent', 'Agent'], ['team_leader', 'Team Leader'], ['tc', 'TC'], ['admin', 'Admin']];
  var REC_ROLES = [['agent', 'Agent'], ['team', 'Team'], ['tc', 'TC'], ['admin', 'Admin']];
  var MAN = [['dre', 'DRE Discontinuation'], ['mls', 'CRMLS / CVAR'], ['exit', 'Exit Interview'], ['brand', 'Branding Removed']];

  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v; else if (k === 'disabled' || k === 'checked') e[k] = !!v; else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return e;
  }
  function isAdminUser(u) {
    u = u || Auth.S.user || {};
    if (u.owner === true) return true;
    if (w.HubRoster && HubRoster.isAdmin && HubRoster.isAdmin(u)) return true;
    var role = String(u.role || '').toLowerCase();
    if (role === 'admin' || role === 'broker') return true;
    var roles = u.roles || [];
    if (roles.indexOf('admin') >= 0 || roles.indexOf('broker') >= 0) return true;
    return /broker/i.test(String(u.title || ''));
  }
  function esCall(action, params) {
    var url = CFG.ESIGN_API_URL; if (!url) return Promise.reject(new Error('E-Sign is not connected.'));
    function post(body) {
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', cache: 'no-store' })
        .then(function (r) { return r.json(); }, function () { throw new Error('Could not reach E-Sign.'); })
        .then(function (j) { if (j && j.ok) return j.data; var e = new Error((j && j.error) || 'Something went wrong.'); e.code = j && j.code; throw e; });
    }
    var login = esTok ? Promise.resolve(esTok) : post({ action: 'loginWithToken', tcToken: Auth.S.token }).then(function (r) { esTok = r.token; return esTok; });
    return login.then(function (t) { return post(Object.assign({ action: action, token: t }, params || {})); }).catch(function (e) { if (e && e.code === 'AUTH') esTok = ''; throw e; });
  }
  function ob(op, data) { return esCall('ob', { op: op, data: data || {} }); }
  function dash(n) { return n == null || n === '' ? '—' : String(n); }
  function fmt(iso) {
    if (!iso) return '—';
    var t = Date.parse(iso); if (!isFinite(t)) return String(iso).slice(0, 10);
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function nameOf(f) { return [f.firstName, f.lastName].map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(' ') || String(f.name || ''); }
  function pill(st) { return el('span', { class: 'admin-pill' + (st === 'active' ? ' on' : (st === 'offboarding' || st === 'terminated' || st === 'canceled' ? ' warn' : '')), text: STATUS[st] || st }); }
  function today() { var d0 = new Date(); return d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0'); }
  function busy(b, on, label) { if (!b) return; if (on) { b.dataset.l = b.textContent; b.textContent = label || 'Working…'; b.disabled = true; } else { b.textContent = b.dataset.l || b.textContent; b.disabled = false; } }

  function kpi(label, value) { return el('div', { class: 'admin-kpi' }, [el('b', { text: dash(value) }), el('span', { text: label })]); }

  function table(heads, rows, empty) {
    if (!rows.length) return el('div', { class: 'admin-table-wrap' }, [el('div', { class: 'admin-empty', text: empty || 'None Yet' })]);
    return el('div', { class: 'admin-table-wrap' }, [el('table', { class: 'admin-table' }, [
      el('thead', null, [el('tr', null, heads.map(function (h) { return el('th', { text: h }); }))]),
      el('tbody', null, rows)
    ])]);
  }

  function closeModal() { var m = d.querySelector('.admin-modal'); if (m) m.remove(); }
  function openModal(title, body) {
    closeModal();
    var box = el('div', { class: 'admin-modal-box' }, [
      el('button', { class: 'admin-modal-x', type: 'button', 'aria-label': 'Close', text: '×', onclick: closeModal }),
      el('h2', { text: title }),
      body
    ]);
    var overlay = el('div', { class: 'admin-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: function (e) { if (e.target === overlay) closeModal(); } }, [box]);
    d.body.appendChild(overlay);
  }

  function startModal(list, onDone) {
    var first = el('input', { maxlength: 50 }), middle = el('input', { maxlength: 50 }), last = el('input', { maxlength: 50 });
    var email = el('input', { type: 'email', maxlength: 120 }), phone = el('input', { type: 'tel', maxlength: 40 });
    var dre = el('input', { inputmode: 'numeric', maxlength: 10 }), split = el('input', { type: 'number', min: 1, max: 100, value: '80' });
    var cap = el('input', { type: 'number', min: 0, value: '10000' }), eff = el('input', { type: 'date', value: today() });
    var notes = el('textarea', { rows: 3, maxlength: 2000 });
    var roleBoxes = ROLES.map(function (r) { return { key: r[0], input: el('input', { type: 'checkbox', checked: r[0] === 'agent' }), label: r[1] }; });
    var err = el('p', { class: 'admin-msg' });
    var go = el('button', { class: 'btn', type: 'button', text: 'Start & Send Invite' });
    function selected() { return roleBoxes.filter(function (b) { return b.input.checked; }).map(function (b) { return b.key; }); }
    function staff() { var s = selected(); return s.length > 0 && s.indexOf('agent') < 0 && s.indexOf('team_leader') < 0; }
    go.onclick = function () {
      err.textContent = ''; err.className = 'admin-msg';
      var roles = selected();
      if (!roles.length) { err.textContent = 'Choose At Least One Role.'; err.className = 'admin-msg bad'; return; }
      if (!staff() && !/^\d{8}$/.test(String(dre.value || '').replace(/[\s-]/g, ''))) { err.textContent = 'DRE License # Is 8 Digits.'; err.className = 'admin-msg bad'; return; }
      busy(go, true, 'Starting…');
      var body = { role: roles.indexOf('team_leader') >= 0 ? 'team_leader' : roles.indexOf('agent') >= 0 ? 'agent' : roles[0], roles: roles, firstName: first.value, middleName: middle.value, lastName: last.value, email: email.value, phone: phone.value, isTest: false };
      if (!staff()) { body.dre = String(dre.value || '').replace(/[\s-]/g, ''); body.licenseVerified = true; body.splitPct = split.value; body.capBase = cap.value; body.effectiveDate = eff.value; body.brokerNotes = notes.value; }
      ob('obStart', body).then(function () { closeModal(); onDone(); }).catch(function (e) { busy(go, false); err.textContent = e.message; err.className = 'admin-msg bad'; });
    };
    openModal('Start Onboarding', el('div', { class: 'admin-start' }, [
      el('div', { class: 'admin-roles' }, roleBoxes.map(function (b) { return el('label', null, [b.input, b.label]); })),
      el('div', { class: 'admin-form', style: 'margin-top:12px' }, [
        el('label', null, ['First Name', first]), el('label', null, ['Middle Name', middle]),
        el('label', null, ['Last Name', last]), el('label', null, ['Email', email]),
        el('label', null, ['Mobile Phone', phone]), el('label', null, ['DRE License #', dre]),
        el('label', null, ['Agent Split %', split]), el('label', null, ['Annual Cap ($)', cap]),
        el('label', { class: 'admin-span' }, ['Effective Date', eff]),
        el('label', { class: 'admin-span' }, ['Other Terms', notes])
      ]),
      err,
      el('div', { class: 'admin-acts' }, [go, el('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeModal })])
    ]));
  }

  function fileRow(f, href) {
    return el('tr', { onclick: function () { location.hash = href; } }, [
      el('td', null, [el('b', { text: nameOf(f) }), el('div', { text: f.email || '' })]),
      el('td', { text: f.roleLabel || 'Agent' }),
      el('td', null, [pill(f.status)]),
      el('td', { text: fmt(f.createdAt) }),
      el('td', { text: fmt(f.updatedAt) })
    ]);
  }

  function renderOverview(root, state) {
    root.appendChild(el('div', { class: 'admin-kpis' }, [
      kpi('Active Agents', state.agents),
      kpi('Active Transactions', state.txns),
      kpi('Pending Reviews', state.reviews),
      kpi('Onboarding', state.onboarding),
      kpi('Offboarding', state.offboarding)
    ]));
  }

  function renderOnboarding(root, files, list) {
    var rows = files.filter(function (f) { return ONBOARD[f.status]; }).map(function (f) { return fileRow(f, '#/admin/onboarding/' + f.id); });
    root.appendChild(el('div', { class: 'admin-toolbar' }, [
      el('h2', { text: 'Onboarding' }),
      el('button', { class: 'btn', type: 'button', text: 'Start Onboarding', onclick: function () { startModal(list, function () { location.hash = '#/admin/onboarding'; mount(d.getElementById('adminMount')); }); } })
    ]));
    root.appendChild(table(['Name', 'Role', 'Status', 'Started', 'Updated'], rows, 'None Yet'));
  }

  function renderOffboarding(root, files) {
    var rows = files.filter(function (f) { return OFFBOARD[f.status]; }).map(function (f) { return fileRow(f, '#/admin/offboarding/' + f.id); });
    root.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: 'Offboarding' })]));
    root.appendChild(table(['Name', 'Role', 'Status', 'Started', 'Updated'], rows, 'None Yet'));
  }

  function renderRecords(root) {
    var q = '', role = 'agent', data = null;
    var listEl = el('div');
    var search = el('input', { class: 'admin-search', type: 'search', placeholder: 'Search', 'aria-label': 'Search' });
    function shown(g) { return g.name || 'Unknown Agent'; }
    function roleOf(g) {
      var label = String(g.roleLabel || '').trim().toLowerCase(), key = String(g.role || '').trim().toLowerCase();
      if (label === 'team' || label === 'team leader' || key === 'team_leader') return 'team';
      if (label === 'tc' || key === 'tc') return 'tc';
      if (label === 'admin' || key === 'admin') return 'admin';
      return 'agent';
    }
    function draw() {
      listEl.innerHTML = '';
      if (!data) return;
      var rows = (data.agents || []).filter(function (g) {
        if (roleOf(g) !== role) return false;
        return !q || (shown(g) + ' ' + (g.email || '')).toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return shown(a).localeCompare(shown(b), 'en', { sensitivity: 'base' }); });
      if (!rows.length) { listEl.appendChild(el('div', { class: 'admin-empty', text: 'None Yet' })); return; }
      rows.forEach(function (g) {
        var drop = el('div', { class: 'admin-rec-drop', hidden: true }, [
          el('p', { text: [g.roleLabel || 'Agent', g.email, g.dre ? 'DRE# ' + g.dre : ''].filter(Boolean).join(' · ') }),
          el('p', null, [el('span', { class: 'admin-pill', text: g.agentStatus || '' })]),
          el('dl', { class: 'admin-kv' }, [
            el('dt', { text: 'Date Left' }), el('dd', { text: g.leftAt ? fmt(g.leftAt) : '—' }),
            el('dt', { text: 'Keep Until' }), el('dd', { text: g.keepUntil ? fmt(g.keepUntil) : (g.agentStatus === 'Left' || g.agentStatus === 'Canceled' ? '—' : 'Active') })
          ]),
          el('div', null, (g.envelopes || []).length ? (g.envelopes || []).map(function (e) {
            return el('div', { class: 'admin-card', style: 'margin-top:8px' }, [
              el('b', { text: e.name || 'Envelope' }),
              el('div', { text: (e.kind || '') + ' · ' + (e.status || '') }),
              e.id ? el('a', { class: 'btn ghost', href: (CFG.ESIGN || 'https://app.enesmarealty.com/esign/') + '#/envelope/' + e.id, target: '_blank', rel: 'noopener', text: 'Open' }) : null
            ]);
          }) : [el('div', { class: 'admin-empty', text: 'None Yet' })])
        ]);
        var btn = el('button', { class: 'admin-rec-toggle', type: 'button', 'aria-expanded': 'false', onclick: function () {
          var open = btn.getAttribute('aria-expanded') !== 'true';
          btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          drop.hidden = !open;
        } }, [el('span', { text: shown(g) }), el('span', { text: g.agentStatus || '' })]);
        listEl.appendChild(el('div', { class: 'admin-rec' }, [btn, drop]));
      });
    }
    var seg = el('div', { class: 'admin-seg', role: 'group', 'aria-label': 'Role' }, REC_ROLES.map(function (s) {
      return el('button', { type: 'button', class: s[0] === role ? 'on' : '', text: s[1], onclick: function (e) {
        role = s[0];
        Array.prototype.forEach.call(seg.children, function (b) { b.className = ''; });
        e.currentTarget.className = 'on';
        draw();
      } });
    }));
    search.oninput = function () { q = search.value.toLowerCase(); draw(); };
    root.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: 'User Records' })]));
    root.appendChild(seg); root.appendChild(search); root.appendChild(listEl);
    listEl.appendChild(el('div', { class: 'admin-empty', text: 'Loading…' }));
    esCall('agentRecords').then(function (d0) { data = d0; draw(); }).catch(function (e) { listEl.innerHTML = ''; listEl.appendChild(el('p', { class: 'admin-msg bad', text: e.message })); });
  }

  function renderBooks(root) {
    var books = el('div', { class: 'admin-books' }, [kpi('Pending CDA', '—'), kpi('Deposits', '—'), kpi('Closed Files', '—')]);
    root.appendChild(el('div', { class: 'admin-toolbar' }, [
      el('h2', { text: 'Brokerage E-Books' }),
      el('a', { class: 'btn gold', href: CFG.EBOOKS || CFG.MYBOOKS || 'https://app.enesmarealty.com/transactions/#/ebooks', target: '_blank', rel: 'noopener', text: 'Open E-Books' })
    ]));
    root.appendChild(books);
    Promise.all([
      Auth.api('ebLoad').catch(function () { return null; }),
      Auth.api('ebCdaPending').catch(function () { return null; }),
      Auth.api('ebDeposits').catch(function () { return null; })
    ]).then(function (pack) {
      var load = pack[0], cda = pack[1], dep = pack[2];
      books.innerHTML = '';
      books.appendChild(kpi('Pending CDA', cda && cda.pending ? cda.pending.length : (load ? 0 : '—')));
      books.appendChild(kpi('Deposits', dep && dep.pending ? dep.pending.length : (dep ? 0 : '—')));
      books.appendChild(kpi('Closed Files', load && load.txns ? load.txns.length : '—'));
    });
  }

  function renderDetail(root, id, kind) {
    root.appendChild(el('a', { class: 'admin-back', href: kind === 'offboarding' ? '#/admin/offboarding' : '#/admin/onboarding', text: kind === 'offboarding' ? 'Offboarding' : 'Onboarding' }));
    var msg = el('p', { class: 'admin-msg' });
    root.appendChild(msg);
    var host = el('div', { class: 'admin-detail' });
    root.appendChild(host);
    function reload() {
      host.innerHTML = '';
      ob('obGet', { id: id }).then(draw).catch(function (e) { msg.textContent = e.message; msg.className = 'admin-msg bad'; });
    }
    function draw(d0) {
      var f = d0.file || {};
      host.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: nameOf(f) || 'Record' }), pill(f.status)]));
      host.appendChild(el('div', { class: 'admin-card' }, [
        el('h3', { text: 'Record' }),
        el('dl', { class: 'admin-kv' }, [
          el('dt', { text: 'Email' }), el('dd', { text: f.email || '—' }),
          el('dt', { text: 'Phone' }), el('dd', { text: f.phone || '—' }),
          el('dt', { text: 'DRE #' }), el('dd', { text: f.dre || '—' }),
          el('dt', { text: 'Role' }), el('dd', { text: f.roleLabel || 'Agent' }),
          el('dt', { text: 'Plan' }), el('dd', { text: f.staff ? '—' : ((f.splitPct || '—') + '/' + (f.splitPct != null ? (100 - Number(f.splitPct)) : '—') + ' · Cap ' + (f.capEffective || f.capBase || '—')) })
        ])
      ]));
      if (kind !== 'offboarding' && ['invited', 'intake', 'packet_sent'].indexOf(f.status) >= 0) {
        var resend = el('button', { class: 'btn ghost', type: 'button', text: 'Resend' });
        resend.onclick = function () { busy(resend, true); ob('obResend', { id: f.id }).then(function () { busy(resend, false); msg.textContent = 'Sent.'; msg.className = 'admin-msg ok'; }).catch(function (e) { busy(resend, false); msg.textContent = e.message; msg.className = 'admin-msg bad'; }); };
        var cancel = el('button', { class: 'btn ghost', type: 'button', text: 'Cancel Onboarding' });
        cancel.onclick = function () { if (!w.confirm('Cancel This Onboarding?')) return; busy(cancel, true); ob('obCancel', { id: f.id }).then(reload).catch(function (e) { busy(cancel, false); msg.textContent = e.message; msg.className = 'admin-msg bad'; }); };
        host.appendChild(el('div', { class: 'admin-acts' }, [resend, cancel]));
      }
      if (f.status === 'signed') {
        var date = el('input', { type: 'date', value: today() });
        var go = el('button', { class: 'btn', type: 'button', text: 'Confirm & Publish' });
        go.onclick = function () { busy(go, true, 'Confirming…'); ob('obConfirmDre', { id: f.id, date: date.value }).then(reload).catch(function (e) { busy(go, false); msg.textContent = e.message; msg.className = 'admin-msg bad'; }); };
        host.appendChild(el('div', { class: 'admin-card' }, [el('h3', { text: 'DRE Affiliation' }), el('div', { class: 'admin-form' }, [el('label', null, ['DRE Confirmed On', date])]), el('div', { class: 'admin-acts' }, [go])]));
      }
      if (['active', 'signed', 'offboarding', 'terminated'].indexOf(f.status) >= 0) {
        var card = el('div', { class: 'admin-card' }, [el('h3', { text: 'Offboarding' })]);
        if (f.status === 'active' || f.status === 'signed') {
          var reason = el('textarea', { rows: 2, maxlength: 500 });
          var off = el('button', { class: 'btn', type: 'button', text: 'Offboard Agent' });
          off.onclick = function () {
            if (!w.confirm('Offboard ' + nameOf(f) + '?')) return;
            busy(off, true, 'Offboarding…');
            ob('obOffboard', { id: f.id, reason: reason.value }).then(reload).catch(function (e) { busy(off, false); msg.textContent = e.message; msg.className = 'admin-msg bad'; });
          };
          card.appendChild(el('label', null, ['Reason', reason]));
          card.appendChild(el('div', { class: 'admin-acts' }, [off]));
        } else {
          var ck = f.checklist || {};
          card.appendChild(el('div', { class: 'admin-checks' }, MAN.map(function (m) {
            var cb = el('input', { type: 'checkbox', checked: !!ck[m[0]], disabled: f.status === 'terminated' });
            cb.onchange = function () { ob('obChecklist', { id: f.id, key: m[0], done: cb.checked }).then(reload).catch(function (e) { cb.checked = !cb.checked; msg.textContent = e.message; msg.className = 'admin-msg bad'; }); };
            return el('label', null, [cb, m[1]]);
          })));
        }
        host.appendChild(card);
      }
    }
    reload();
  }

  function tabFromPath(p) {
    if (p.indexOf('/admin/onboarding/') === 0) return { tab: 'onboarding', id: p.slice('/admin/onboarding/'.length) };
    if (p.indexOf('/admin/offboarding/') === 0) return { tab: 'offboarding', id: p.slice('/admin/offboarding/'.length) };
    if (p === '/admin/onboarding') return { tab: 'onboarding' };
    if (p === '/admin/offboarding') return { tab: 'offboarding' };
    if (p === '/admin/records') return { tab: 'records' };
    if (p === '/admin/ebooks') return { tab: 'ebooks' };
    return { tab: 'overview' };
  }

  function mount(root) {
    if (!root) return;
    if (!Auth.S.user) { root.innerHTML = ''; return; }
    if (!isAdminUser()) { location.hash = '#/'; return; }
    root.innerHTML = '';
    var path = (location.hash || '#/').replace(/^#/, '') || '/';
    if (path.charAt(0) !== '/') path = '/' + path;
    var view = tabFromPath(path.replace(/\/+$/, '') || '/');
    root.appendChild(el('h1', { text: 'Brokerage Admin' }));
    var tabs = el('div', { class: 'admin-tabs', role: 'tablist' }, [
      ['overview', 'Overview', '#/admin'],
      ['onboarding', 'Onboarding', '#/admin/onboarding'],
      ['offboarding', 'Offboarding', '#/admin/offboarding'],
      ['records', 'User Records', '#/admin/records'],
      ['ebooks', 'Brokerage E-Books', '#/admin/ebooks']
    ].map(function (t) {
      return el('button', { type: 'button', role: 'tab', class: view.tab === t[0] ? 'on' : '', text: t[1], onclick: function () { location.hash = t[2]; } });
    }));
    root.appendChild(tabs);
    var body = el('div');
    root.appendChild(body);
    if (view.id) { renderDetail(body, view.id, view.tab); return; }
    if (view.tab === 'records') { renderRecords(body); return; }
    if (view.tab === 'ebooks') { renderBooks(body); return; }

    var state = { agents: null, txns: null, reviews: null, onboarding: null, offboarding: null };
    var kpiHost = el('div');
    body.appendChild(kpiHost);
    renderOverview(kpiHost, state);

    function paintKpis() { kpiHost.innerHTML = ''; renderOverview(kpiHost, state); }

    Auth.api('listUsers').then(function (users) {
      var list = Array.isArray(users) ? users : (users && users.users) || [];
      state.agents = list.filter(function (u) { return u.active && ((u.roles || []).indexOf('agent') >= 0 || u.role === 'agent' || (u.roles || []).indexOf('team_leader') >= 0); }).length;
      paintKpis();
    }).catch(function () {
      Auth.api('publicAgents').then(function (r) {
        var agents = (r && r.agents) || r || [];
        state.agents = Array.isArray(agents) ? agents.length : null;
        paintKpis();
      }).catch(function () { paintKpis(); });
    });
    Auth.api('dashboard', { scope: 'company' }).then(function (d0) {
      var c = (d0 && d0.counts) || {};
      state.txns = (Number(c.Active) || 0) + (Number(c['In Escrow']) || 0);
      state.reviews = (Number(d0.pendingReview) || 0) + (Number(d0.cancelRequests) || 0);
      paintKpis();
    }).catch(function () { paintKpis(); });

    ob('obList').then(function (d0) {
      var files = (d0 && d0.files) || [];
      state.onboarding = files.filter(function (f) { return ONBOARD[f.status] && f.status !== 'canceled'; }).length;
      state.offboarding = files.filter(function (f) { return f.status === 'offboarding'; }).length;
      paintKpis();
      if (view.tab === 'onboarding') renderOnboarding(body, files, d0);
      if (view.tab === 'offboarding') renderOffboarding(body, files);
    }).catch(function (e) {
      paintKpis();
      if (view.tab === 'onboarding' || view.tab === 'offboarding') body.appendChild(el('p', { class: 'admin-msg bad', text: e.message }));
    });
  }

  w.HubAdmin = { mount: mount, isAdmin: isAdminUser };
})(window, document);
