/* ENESMA Agent Hub · Broker Hub (Admin / Broker only).
 * Onboarding, Offboarding, User Records, Brokerage E-Books, In-House Escrows, and In-House Lenders live here.
 * E-Sign action "ob" proxies Transaction Center onboarding. User Records use E-Sign "agentRecords".
 * Overview metrics use Transaction Center dashboard / listUsers / publicAgents and E-Books ebLoad. */
(function (w, d) {
  'use strict';
  var Auth = w.HubAuth, CFG = w.HUB || {}, IH = w.HubInhouse, IL = w.HubInhouseLender, HP = w.HubPartners;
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
  function money(n) {
    if (n == null || n === '') return '—';
    return '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
  }
  function partnerList() { return HP ? HP.current() : []; }
  function loadPartners() { return HP ? HP.load() : Promise.resolve([]); }
  function inhouseSummary(state) {
    var txns = (state && state.inhouse) || [];
    return IH ? IH.summarize(txns, (state && state.partners) || partnerList()) : { rows: [], count: 0, volume: 0, commission: 0, inEscrow: 0, closed: 0, months: [] };
  }
  function lenderSummary(txns, lenderId, partners) {
    return IL ? IL.summarize(txns || [], lenderId, partners || partnerList()) : { rows: [], count: 0, volume: 0, commission: 0, inEscrow: 0, closed: 0, months: [], lenders: [] };
  }
  function dualMonthChart(months) {
    if (!months.length) return emptyChart();
    var maxV = Math.max.apply(null, months.map(function (r) { return r.volume; }).concat([1]));
    var maxC = Math.max.apply(null, months.map(function (r) { return r.count; }).concat([1]));
    var svg = svgEl('svg', { viewBox: '0 0 960 248', class: 'admin-chart-svg admin-chart-wide', role: 'img' });
    var defs = svgEl('defs');
    var gold = svgEl('linearGradient', { id: 'inhouseGold', x1: '0', y1: '1', x2: '0', y2: '0' });
    gold.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#D5BE87' }));
    gold.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#EAD59E' }));
    var red = svgEl('linearGradient', { id: 'inhouseRed', x1: '0', y1: '1', x2: '0', y2: '0' });
    red.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#9A0007' }));
    red.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#EF0207' }));
    defs.appendChild(gold); defs.appendChild(red); svg.appendChild(defs);
    var slot = 960 / months.length;
    var base = 196;
    months.forEach(function (r, i) {
      var vh = Math.max(6, Math.round((r.volume / maxV) * 132));
      var ch = Math.max(6, Math.round((r.count / maxC) * 132));
      var gap = Math.max(14, Math.min(22, slot * 0.08));
      var w = Math.min(40, Math.max(18, slot * 0.15));
      var pair = w * 2 + gap;
      var x = i * slot + (slot - pair) / 2;
      var goldTop = base - vh;
      var redTop = base - ch;
      svg.appendChild(svgEl('rect', { x: String(x), y: String(goldTop), width: String(w), height: String(vh), rx: '8', fill: 'url(#inhouseGold)' }));
      svg.appendChild(svgEl('rect', { x: String(x + w + gap), y: String(redTop), width: String(w), height: String(ch), rx: '8', fill: 'url(#inhouseRed)' }));
      var vol = svgEl('text', { x: String(x + w / 2), y: String(goldTop - 8), 'text-anchor': 'middle', fill: '#000007', 'font-size': '11', 'font-weight': '700' });
      vol.textContent = IH && IH.compactMoney ? IH.compactMoney(r.volume) : String(r.volume);
      svg.appendChild(vol);
      var cnt = svgEl('text', { x: String(x + w + gap + w / 2), y: String(redTop - 8), 'text-anchor': 'middle', fill: '#000007', 'font-size': '11', 'font-weight': '700' });
      cnt.textContent = String(r.count);
      svg.appendChild(cnt);
      var lab = svgEl('text', { x: String(x + pair / 2), y: '224', 'text-anchor': 'middle', fill: '#000007', 'font-size': '14', 'font-weight': '650' });
      lab.textContent = r.label || '';
      svg.appendChild(lab);
    });
    return svg;
  }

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
    var suffix = el('select', null, ['', 'Jr', 'Sr', 'II', 'III', 'IV'].map(function (v) { return el('option', { value: v, text: v || 'None' }); }));
    var dre = el('input', { inputmode: 'numeric', maxlength: 10 }), split = el('input', { type: 'number', min: 1, max: 100, value: '80' });
    var cap = el('input', { type: 'number', min: 0, value: '10000' }), eff = el('input', { type: 'date', value: today() });
    var verified = el('input', { type: 'checkbox' });
    var prorate = el('input', { type: 'checkbox' });
    var prorateAmt = el('span', { class: 'admin-cap-amt' });
    var teams = (list && list.teams) || [], agents = (list && list.agents) || [];
    var team = el('select', null, [el('option', { value: '', text: 'None' })].concat(teams.map(function (t) { return el('option', { value: t.id, text: t.name || t.id }); })));
    var referred = el('select', null, [el('option', { value: '', text: 'None' })].concat(agents.map(function (a) { return el('option', { value: a.id, text: a.name || a.id }); })));
    var tier750 = el('input', { type: 'checkbox' }), tier1500 = el('input', { type: 'checkbox' });
    tier750.onchange = function () { if (tier750.checked) tier1500.checked = false; };
    tier1500.onchange = function () { if (tier1500.checked) tier750.checked = false; };
    var notes = el('textarea', { rows: 3, maxlength: 2000 });
    var testBox = el('input', { type: 'checkbox' });
    var roleBoxes = ROLES.map(function (r) { return { key: r[0], input: el('input', { type: 'checkbox', checked: r[0] === 'agent' }), label: r[1] }; });
    var err = el('p', { class: 'admin-msg' });
    var go = el('button', { class: 'btn', type: 'button', text: 'Start & Send Invite' });
    var lookup = el('a', { class: 'admin-dre-link', href: 'https://www2.dre.ca.gov/PublicASP/pplinfo.asp', target: '_blank', rel: 'noopener', text: 'DRE License Lookup' });
    function selected() { return roleBoxes.filter(function (b) { return b.input.checked; }).map(function (b) { return b.key; }); }
    function staff() { var s = selected(); return s.length > 0 && s.indexOf('agent') < 0 && s.indexOf('team_leader') < 0; }
    function prorateAmount(annual, join) {
      var month = Number(String(join || today()).slice(5, 7));
      if (!(month >= 1 && month <= 12)) month = new Date().getMonth() + 1;
      return Math.round((Number(annual) || 0) * (12 - month + 1) / 12);
    }
    function showCap() {
      var annual = Number(cap.value);
      var amt = prorate.checked ? prorateAmount(annual, eff.value) : annual;
      prorateAmt.textContent = cap.value !== '' && isFinite(amt) ? ('$' + amt.toLocaleString('en-US')) : '';
    }
    cap.addEventListener('input', showCap);
    prorate.addEventListener('change', showCap);
    eff.addEventListener('change', showCap);
    showCap();
    dre.addEventListener('input', function () {
      var id = String(dre.value || '').replace(/[\s-]/g, '');
      lookup.href = 'https://www2.dre.ca.gov/PublicASP/pplinfo.asp?License_id=' + encodeURIComponent(id);
    });
    go.onclick = function () {
      err.textContent = ''; err.className = 'admin-msg';
      var roles = selected();
      if (!roles.length) { err.textContent = 'Choose At Least One Role.'; err.className = 'admin-msg bad'; return; }
      if (!testBox.checked && !String(phone.value || '').trim()) { err.textContent = 'Enter The Mobile Phone.'; err.className = 'admin-msg bad'; return; }
      if (!staff() && !/^\d{8}$/.test(String(dre.value || '').replace(/[\s-]/g, ''))) { err.textContent = 'DRE License # Is 8 Digits.'; err.className = 'admin-msg bad'; return; }
      if (!staff() && !testBox.checked && !verified.checked) { err.textContent = 'Look Up The License And Check Verified.'; err.className = 'admin-msg bad'; return; }
      if (roles.indexOf('admin') >= 0 && !testBox.checked && !w.confirm('Give ' + (first.value || 'This Person') + ' Admin Access?')) return;
      busy(go, true, 'Starting…');
      var body = { role: roles.indexOf('team_leader') >= 0 ? 'team_leader' : roles.indexOf('agent') >= 0 ? 'agent' : roles[0], roles: roles, firstName: first.value, middleName: middle.value, lastName: last.value, suffix: suffix.value, email: email.value, phone: phone.value, isTest: !!testBox.checked };
      if (!staff()) {
        body.dre = String(dre.value || '').replace(/[\s-]/g, '');
        body.licenseVerified = !!verified.checked;
        body.splitPct = split.value;
        body.capBase = cap.value;
        body.capProrate = !!prorate.checked;
        body.effectiveDate = eff.value;
        body.teamId = team.value;
        body.referredById = referred.value;
        body.referralTier = referred.value ? (tier750.checked ? '750' : tier1500.checked ? '1500' : '') : '';
        body.brokerNotes = notes.value;
      }
      ob('obStart', body).then(function (r) {
        closeModal();
        if (staff() && r && r.file && r.file.id) { showSendPacket(r.file.id); return; }
        onDone();
      }).catch(function (e) { busy(go, false); err.textContent = e.message; err.className = 'admin-msg bad'; });
    };
    openModal('Start Onboarding', el('div', { class: 'admin-start' }, [
      el('div', { class: 'admin-roles' }, roleBoxes.map(function (b) { return el('label', null, [b.input, b.label]); })),
      el('div', { class: 'admin-form', style: 'margin-top:12px' }, [
        el('label', null, ['First Name', first]), el('label', null, ['Middle Name', middle]),
        el('label', null, ['Last Name', last]), el('label', null, ['Suffix', suffix]),
        el('label', null, ['Email', email]), el('label', null, ['Mobile Phone', phone]),
        el('label', null, ['DRE License #', dre]), el('label', { class: 'admin-check' }, [verified, 'Verified']),
        el('label', { class: 'admin-span' }, [lookup]),
        el('label', null, ['Agent Split %', split]), el('label', null, ['Annual Cap ($)', cap]),
        el('label', { class: 'admin-check admin-span' }, [prorate, 'Prorate Cap', prorateAmt]),
        el('label', null, ['Team', team]), el('label', null, ['Effective Date', eff]),
        el('label', { class: 'admin-span' }, ['Referred By', referred]),
        el('label', { class: 'admin-check' }, [tier750, '$750 Cap Reduction']),
        el('label', { class: 'admin-check' }, [tier1500, '$1,500 Cap Reduction']),
        el('label', { class: 'admin-span' }, ['Other Terms', notes]),
        el('label', { class: 'admin-check admin-span' }, [testBox, 'Test'])
      ]),
      err,
      el('div', { class: 'admin-acts' }, [go, el('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeModal })])
    ]));
  }

  function esignRecordHref(id) {
    return (CFG.ESIGN || 'https://app.enesmarealty.com/esign/') + '#/onboarding/' + encodeURIComponent(id);
  }
  function esignRecordLink(id, label) {
    return el('a', { class: 'btn', href: esignRecordHref(id), target: '_blank', rel: 'noopener', text: label });
  }
  function showSendPacket(id) {
    openModal('Send Packet', el('div', { class: 'admin-acts' }, [
      esignRecordLink(id, 'Send Packet'),
      el('button', { class: 'btn ghost', type: 'button', text: 'Close', onclick: closeModal })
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

  function svgEl(name, attrs) {
    var e = d.createElementNS('http://www.w3.org/2000/svg', name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function chartCard(title, svg) {
    return el('section', { class: 'admin-chart' }, [el('h2', { text: title }), svg]);
  }
  function emptyChart() {
    var svg = svgEl('svg', { viewBox: '0 0 320 160', class: 'admin-chart-svg', role: 'img' });
    var t = svgEl('text', { x: '160', y: '86', 'text-anchor': 'middle', fill: '#000007', 'font-size': '18', 'font-weight': '650' });
    t.textContent = '—';
    svg.appendChild(t);
    return svg;
  }
  function hBars(rows, uid) {
    if (!rows.length) return emptyChart();
    uid = uid || 'hub';
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    var h = 28 + rows.length * 28;
    var svg = svgEl('svg', { viewBox: '0 0 360 ' + h, class: 'admin-chart-svg', role: 'img' });
    var defs = svgEl('defs');
    var gold = svgEl('linearGradient', { id: uid + 'Gold', x1: '0', y1: '0', x2: '1', y2: '1' });
    gold.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#EAD59E' }));
    gold.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#D5BE87' }));
    var red = svgEl('linearGradient', { id: uid + 'Red', x1: '0', y1: '0', x2: '1', y2: '1' });
    red.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#EF0207' }));
    red.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#9A0007' }));
    defs.appendChild(gold); defs.appendChild(red); svg.appendChild(defs);
    rows.forEach(function (r, i) {
      var y = 16 + i * 28;
      var lab = svgEl('text', { x: '0', y: String(y + 12), fill: '#000007', 'font-size': '12', 'font-weight': '650' });
      lab.textContent = r.label;
      svg.appendChild(lab);
      var w = Math.max(4, Math.round((r.value / max) * 180));
      svg.appendChild(svgEl('rect', { x: '118', y: String(y), width: String(w), height: '16', rx: '8', fill: r.tone === 'red' ? 'url(#' + uid + 'Red)' : 'url(#' + uid + 'Gold)' }));
      var n = svgEl('text', { x: String(124 + w), y: String(y + 12), fill: '#000007', 'font-size': '12', 'font-weight': '700' });
      n.textContent = String(r.value);
      svg.appendChild(n);
    });
    return svg;
  }
  function monthBars(rows) {
    if (!rows.length) return emptyChart();
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    var svg = svgEl('svg', { viewBox: '0 0 360 180', class: 'admin-chart-svg', role: 'img' });
    var defs = svgEl('defs');
    var gold = svgEl('linearGradient', { id: 'hubGoldM', x1: '0', y1: '1', x2: '0', y2: '0' });
    gold.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#D5BE87' }));
    gold.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#EAD59E' }));
    defs.appendChild(gold); svg.appendChild(defs);
    var slot = 360 / rows.length;
    rows.forEach(function (r, i) {
      var bh = Math.max(4, Math.round((r.value / max) * 110));
      var x = i * slot + slot * 0.22;
      var w = slot * 0.56;
      svg.appendChild(svgEl('rect', { x: String(x), y: String(138 - bh), width: String(w), height: String(bh), rx: '6', fill: 'url(#hubGoldM)' }));
      var n = svgEl('text', { x: String(x + w / 2), y: String(132 - bh), 'text-anchor': 'middle', fill: '#000007', 'font-size': '11', 'font-weight': '700' });
      n.textContent = String(r.value);
      svg.appendChild(n);
      var lab = svgEl('text', { x: String(x + w / 2), y: '162', 'text-anchor': 'middle', fill: '#000007', 'font-size': '11', 'font-weight': '650' });
      lab.textContent = r.label;
      svg.appendChild(lab);
    });
    return svg;
  }
  function monthLabel(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(key);
    if (!m) return key;
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('en-US', { month: 'short' });
  }
  function monthKey(iso) {
    var t = Date.parse(iso); if (!isFinite(t)) return '';
    var dt = new Date(t);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0');
  }
  function lastMonths(n) {
    var out = [], now = new Date();
    for (var i = n - 1; i >= 0; i--) {
      var dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'));
    }
    return out;
  }
  function renderOverview(root, state) {
    var ih = inhouseSummary(state);
    var card = el('button', { type: 'button', class: 'admin-kpi admin-kpi-link', onclick: function () { location.hash = '#/broker-hub/inhouse'; } }, [
      el('b', { text: state.inhouse ? String(ih.count) : '—' }),
      el('span', { text: 'In-House Escrows' }),
      el('em', { text: state.inhouse ? money(ih.volume) : '—' })
    ]);
    var ln = lenderSummary(state.inhouse);
    var lenderCard = el('button', { type: 'button', class: 'admin-kpi admin-kpi-link', onclick: function () { location.hash = '#/broker-hub/lenders'; } }, [
      el('b', { text: state.inhouse ? String(ln.count) : '—' }),
      el('span', { text: 'In-House Lenders' }),
      el('em', { text: state.inhouse ? money(ln.volume) : '—' })
    ]);
    root.appendChild(el('div', { class: 'admin-kpis' }, [
      kpi('Active Agents', state.agents),
      kpi('Active Transactions', state.txns),
      kpi('Pending Reviews', state.reviews),
      kpi('Onboarding', state.onboarding),
      kpi('Offboarding', state.offboarding)
    ]));
    root.appendChild(el('div', { class: 'admin-kpis admin-kpis-two' }, [card, lenderCard]));
    var charts = el('div', { class: 'admin-charts' });
    var counts = (state.dash && state.dash.counts) || null;
    var statusRows = [];
    if (counts) {
      statusRows = [
        { label: 'Active', value: Number(counts.Active) || 0, tone: 'gold' },
        { label: 'In Escrow', value: Number(counts['In Escrow']) || 0, tone: 'gold' },
        { label: 'Closed', value: Number(counts.Closed) || 0, tone: 'gold' },
        { label: 'Pending Review', value: Number(state.reviews) || 0, tone: 'red' },
        { label: 'Expired', value: Number(counts['Expired Contract']) || 0, tone: 'gold' },
        { label: 'Cancelled', value: Number(counts.Cancelled) || 0, tone: 'red' }
      ];
    }
    charts.appendChild(chartCard('Transactions By Status', counts ? hBars(statusRows, 'status') : emptyChart()));
    var months = lastMonths(6), bag = {};
    months.forEach(function (k) { bag[k] = 0; });
    var txns = (state.dash && state.dash.transactions) || [];
    txns.forEach(function (t) {
      var key = monthKey(t.closedAt || t.updatedAt || t.createdAt || t.keyDate);
      if (bag[key] != null) bag[key] += 1;
    });
    var monthRows = months.map(function (k) { return { label: monthLabel(k), value: bag[k] }; });
    charts.appendChild(chartCard('Monthly Activity', state.dash ? monthBars(monthRows) : emptyChart()));
    var pipe = [];
    if (state.agents != null) pipe.push({ label: 'Active Agents', value: Number(state.agents) || 0, tone: 'gold' });
    if (state.onboarding != null) pipe.push({ label: 'Onboarding', value: Number(state.onboarding) || 0, tone: 'gold' });
    if (state.offboarding != null) pipe.push({ label: 'Offboarding', value: Number(state.offboarding) || 0, tone: 'red' });
    charts.appendChild(chartCard('Agent Pipeline', pipe.length ? hBars(pipe, 'pipe') : emptyChart()));
    root.appendChild(charts);
  }

  function renderOnboarding(root, files, list) {
    var rows = files.filter(function (f) { return ONBOARD[f.status]; }).map(function (f) { return fileRow(f, '#/broker-hub/onboarding/' + f.id); });
    root.appendChild(el('div', { class: 'admin-toolbar' }, [
      el('h2', { text: 'Onboarding' }),
      el('button', { class: 'btn', type: 'button', text: 'Start Onboarding', onclick: function () { startModal(list, function () { location.hash = '#/broker-hub/onboarding'; mount(d.getElementById('adminMount')); }); } })
    ]));
    root.appendChild(table(['Name', 'Role', 'Status', 'Started', 'Updated'], rows, 'None Yet'));
  }

  function renderOffboarding(root, files) {
    var rows = files.filter(function (f) { return OFFBOARD[f.status]; }).map(function (f) { return fileRow(f, '#/broker-hub/offboarding/' + f.id); });
    root.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: 'Offboarding' })]));
    root.appendChild(table(['Name', 'Role', 'Status', 'Started', 'Updated'], rows, 'None Yet'));
  }

  function renderRecords(root) {
    var q = '', role = 'agent', data = null;
    var listEl = el('div');
    var search = el('input', { class: 'admin-search', type: 'search', placeholder: 'Search', 'aria-label': 'Search' });
    function shown(g) { return g.name || 'Unknown Agent'; }
    function listedUnder(g, section) {
      var raw = [];
      function add(value) {
        String(value || '').toLowerCase().split(/[,|/·]+/).forEach(function (part) {
          var key = part.trim().replace(/\s+/g, '_');
          if (key === 'team' || key === 'team_leader') raw.push('team_leader');
          else if (key === 'agent' || key === 'tc' || key === 'admin') raw.push(key);
        });
      }
      if (Array.isArray(g.roles)) g.roles.forEach(add); else add(g.roles);
      add(g.role);
      add(g.roleLabel);
      if (raw.indexOf('team_leader') >= 0 && raw.indexOf('agent') < 0) raw.push('agent');
      var sections = [];
      raw.forEach(function (role) {
        var key = role === 'team_leader' ? 'team' : role;
        if (sections.indexOf(key) < 0) sections.push(key);
      });
      if (!sections.length) sections.push('agent');
      return sections.indexOf(section) >= 0;
    }
    function draw() {
      listEl.innerHTML = '';
      if (!data) return;
      var rows = (data.agents || []).filter(function (g) {
        if (!listedUnder(g, role)) return false;
        return !q || (shown(g) + ' ' + (g.email || '')).toLowerCase().indexOf(q) >= 0;
      }).sort(function (a, b) { return shown(a).localeCompare(shown(b), 'en', { sensitivity: 'base' }); });
      if (!rows.length) { listEl.appendChild(el('div', { class: 'admin-empty', text: 'None Yet' })); return; }
      rows.forEach(function (g) {
        var drop = el('div', { class: 'admin-rec-drop', hidden: true }, [
          el('p', { text: [g.roleLabel || 'Agent', g.email, g.dre ? 'DRE# ' + g.dre : ''].filter(Boolean).join(' · ') }),
          el('p', null, [el('span', { class: 'admin-pill', text: g.agentStatus || '' })]),
          el('dl', { class: 'admin-kv' }, [
            el('dt', { text: 'Date Left' }), el('dd', { text: g.leftAt ? fmt(g.leftAt) : '—' }),
            el('dt', { text: 'Keep Until' }), el('dd', { text: g.keepUntil ? fmt(g.keepUntil) : (g.agentStatus === 'Left' || g.agentStatus === 'Canceled' ? '—' : 'Active') }),
            g.fileId ? el('dt', { text: 'Onboarding File' }) : null,
            g.fileId ? el('dd', null, [el('a', { href: esignRecordHref(g.fileId), target: '_blank', rel: 'noopener', text: g.fileId })]) : null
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
    root.appendChild(el('a', { class: 'admin-back', href: kind === 'offboarding' ? '#/broker-hub/offboarding' : '#/broker-hub/onboarding', text: kind === 'offboarding' ? 'Offboarding' : 'Onboarding' }));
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
      host.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: nameOf(f) || 'Record' }), pill(f.status), f.id ? esignRecordLink(f.id, 'Open Full Record') : null]));
      host.appendChild(el('div', { class: 'admin-card' }, [
        el('h3', { text: 'Record' }),
        el('dl', { class: 'admin-kv' }, [
          el('dt', { text: 'Email' }), el('dd', { text: f.email || '—' }),
          el('dt', { text: 'Phone' }), el('dd', { text: f.phone || '—' }),
          el('dt', { text: 'DRE #' }), el('dd', { text: f.dre || '—' }),
          el('dt', { text: 'Role' }), el('dd', { text: f.roleLabel || 'Agent' }),
          el('dt', { text: 'Plan' }), el('dd', { text: f.staff ? '—' : ((f.splitPct || '—') + '/' + (f.splitPct != null ? (100 - Number(f.splitPct)) : '—') + ' · Cap ' + (f.capEffective || f.capBase || '—') + (f.capProrate ? ' · Prorate Cap' : '')) })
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
    p = String(p || '').replace(/^\/broker-hub/, '/admin');
    if (p.indexOf('/admin/onboarding/') === 0) return { tab: 'onboarding', id: p.slice('/admin/onboarding/'.length) };
    if (p.indexOf('/admin/offboarding/') === 0) return { tab: 'offboarding', id: p.slice('/admin/offboarding/'.length) };
    if (p === '/admin/onboarding') return { tab: 'onboarding' };
    if (p === '/admin/offboarding') return { tab: 'offboarding' };
    if (p === '/admin/records') return { tab: 'records' };
    if (p === '/admin/partners') return { tab: 'partners' };
    if (p === '/admin/ebooks') return { tab: 'ebooks' };
    if (p === '/admin/inhouse') return { tab: 'inhouse' };
    if (p === '/admin/lenders') return { tab: 'lenders' };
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
    root.appendChild(el('h1', { text: 'Broker Hub' }));
    var tabs = el('div', { class: 'admin-tabs', role: 'tablist' }, [
      ['overview', 'Overview', '#/broker-hub'],
      ['onboarding', 'Onboarding', '#/broker-hub/onboarding'],
      ['offboarding', 'Offboarding', '#/broker-hub/offboarding'],
      ['records', 'User Records', '#/broker-hub/records'],
      ['partners', 'Preferred Partners', '#/broker-hub/partners'],
      ['ebooks', 'Brokerage E-Books', '#/broker-hub/ebooks'],
      ['inhouse', 'In-House Escrows', '#/broker-hub/inhouse'],
      ['lenders', 'In-House Lenders', '#/broker-hub/lenders']
    ].map(function (t) {
      return el('button', { type: 'button', role: 'tab', class: view.tab === t[0] ? 'on' : '', text: t[1], onclick: function () { location.hash = t[2]; } });
    }));
    root.appendChild(tabs);
    var body = el('div');
    root.appendChild(body);
    if (view.id) { renderDetail(body, view.id, view.tab); return; }
    if (view.tab === 'records') { renderRecords(body); return; }
    if (view.tab === 'partners') { renderPartners(body); return; }
    if (view.tab === 'ebooks') { renderBooks(body); return; }
    if (view.tab === 'inhouse') { renderInhouse(body); return; }
    if (view.tab === 'lenders') { renderLenders(body); return; }

    var state = { agents: null, txns: null, reviews: null, onboarding: null, offboarding: null, dash: null, inhouse: null, partners: null };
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
      state.dash = d0 || null;
      state.txns = (Number(c.Active) || 0) + (Number(c['In Escrow']) || 0);
      state.reviews = (Number(d0.pendingReview) || 0) + (Number(d0.cancelRequests) || 0);
      return loadPartners().then(function (partners) {
        state.partners = partners;
        return loadInhouse(d0);
      }).then(function (rows) { state.inhouse = rows; paintKpis(); });
    }).catch(function () {
      return loadPartners().then(function (partners) {
        state.partners = partners;
        return loadInhouse(null);
      }).then(function (rows) { state.inhouse = rows; paintKpis(); });
    });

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

  function needsHydration(t) {
    if (!t) return false;
    var intake = IH ? IH.parseIntake(t) : (t.intake || {});
    var hasEscrow = !!(t.escrowCompany || t.escrowEmail || intake.escrowCompany || intake.escrowEmail);
    var hasLender = !!(t.lender || t.loanOfficerName || t.loanOfficer || t.lenderEmail || intake.lender || intake.loanOfficerName || intake.loanOfficer || intake.lenderEmail);
    return !hasEscrow || !hasLender;
  }
  function hydrateTxns(txns) {
    var list = txns || [];
    var need = list.filter(needsHydration);
    if (!need.length) return Promise.resolve(list);
    return Promise.all(need.map(function (t) {
      if (!t.id) return Promise.resolve(t);
      return Auth.api('getTransaction', { id: t.id }).then(function (pack) {
        var full = (pack && pack.txn) || pack || {};
        return Object.assign({}, t, full);
      }).catch(function () { return t; });
    })).then(function (filled) {
      var byId = {};
      filled.forEach(function (t) { if (t && t.id) byId[t.id] = t; });
      return list.map(function (t) { return (t && t.id && byId[t.id]) || t; });
    });
  }
  function loadInhouse(dash) {
    var txns = (dash && dash.transactions) || [];
    return hydrateTxns(txns).then(function (rows) {
      var sum = IH ? IH.summarize(rows) : { count: 0 };
      var lenders = IL ? IL.summarize(rows) : { count: 0 };
      if (IH && IH.previewMode(location) && (!sum.count || !lenders.count)) {
        var extra = [];
        if (!sum.count && IH.previewTransactions) extra = extra.concat(IH.previewTransactions());
        if (!lenders.count && IL && IL.previewTransactions) extra = extra.concat(IL.previewTransactions());
        return rows.concat(extra);
      }
      return rows;
    });
  }
  function renderInhouse(root) {
    var host = el('div');
    root.appendChild(host);
    host.appendChild(el('div', { class: 'admin-empty', text: 'Loading…' }));
    loadPartners().then(function (partners) {
      return Auth.api('dashboard', { scope: 'company' }).then(function (d0) {
        return loadInhouse(d0);
      }).catch(function () {
        return loadInhouse(null);
      }).then(function (txns) {
        return { txns: txns, partners: partners };
      });
    }).then(function (pack) {
      var txns = pack.txns;
      var sum = inhouseSummary({ inhouse: txns, partners: pack.partners });
      var month = '';
      function draw() {
        host.innerHTML = '';
        host.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: 'In-House Escrows' })]));
        host.appendChild(el('div', { class: 'admin-kpis admin-kpis-five' }, [
          kpi('In-House Escrows', sum.count),
          kpi('Total Volume', money(sum.volume)),
          kpi('In Escrow', sum.inEscrow),
          kpi('Closed', sum.closed),
          kpi('Gross Commission', money(sum.commission))
        ]));
        var chart = chartCard('Monthly Volume & Count', sum.months.length ? dualMonthChart(sum.months) : emptyChart());
        chart.insertBefore(el('div', { class: 'admin-legend' }, [
          el('span', { class: 'admin-legend-gold', text: 'Sale Volume' }),
          el('span', { class: 'admin-legend-red', text: 'Transaction Count' })
        ]), chart.querySelector('svg') || chart.firstChild.nextSibling);
        host.appendChild(el('div', { class: 'admin-charts admin-charts-one' }, [chart]));
        var months = [{ key: '', label: 'All' }].concat(sum.months.map(function (m) { return { key: m.key, label: m.label }; }));
        var seg = el('div', { class: 'admin-seg', role: 'group', 'aria-label': 'Month' }, months.map(function (m) {
          return el('button', { type: 'button', class: month === m.key ? 'on' : '', text: m.label, onclick: function () { month = m.key; draw(); } });
        }));
        host.appendChild(seg);
        var rows = sum.rows.filter(function (r) { return !month || r.month === month; }).map(function (r) {
          return el('tr', null, [
            el('td', { text: r.property }),
            el('td', { text: r.agent }),
            el('td', { text: r.status }),
            el('td', { text: r.escrowNumber }),
            el('td', { text: r.monthLabel }),
            el('td', { text: money(r.saleAmount) }),
            el('td', { text: r.grossCommission == null ? '—' : money(r.grossCommission) })
          ]);
        });
        host.appendChild(table(['Property', 'Agent', 'Status', 'Escrow #', 'Month', 'Sale Amount', 'Gross Commission'], rows, 'None Yet'));
      }
      draw();
    });
  }

  function renderLenders(root) {
    var host = el('div');
    root.appendChild(host);
    host.appendChild(el('div', { class: 'admin-empty', text: 'Loading…' }));
    loadPartners().then(function (partners) {
      return Auth.api('dashboard', { scope: 'company' }).then(function (d0) {
        return loadInhouse(d0);
      }).catch(function () {
        return loadInhouse(null);
      }).then(function (txns) {
        return { txns: txns, partners: partners };
      });
    }).then(function (pack) {
      var txns = pack.txns;
      var partners = pack.partners;
      var lenderId = '';
      var month = '';
      function draw() {
        var sum = lenderSummary(txns, lenderId || null, partners);
        var all = lenderSummary(txns, null, partners);
        host.innerHTML = '';
        host.appendChild(el('div', { class: 'admin-toolbar' }, [el('h2', { text: 'In-House Lenders' })]));
        host.appendChild(el('div', { class: 'admin-lenders' }, all.lenders.map(function (L) {
          return el('button', { type: 'button', class: 'admin-lender-card' + (lenderId === L.id ? ' on' : ''), onclick: function () { lenderId = lenderId === L.id ? '' : L.id; month = ''; draw(); } }, [
            el('h3', { text: L.name }),
            el('strong', { text: L.company }),
            el('div', { class: 'admin-lender-stats' }, [
              el('div', null, [el('b', { text: String(L.count) }), el('span', { text: 'Deal Count' })]),
              el('div', null, [el('b', { text: money(L.volume) }), el('span', { text: 'Total Volume' })]),
              el('div', null, [el('b', { text: String(L.inEscrow) }), el('span', { text: 'In Escrow' })]),
              el('div', null, [el('b', { text: String(L.closed) }), el('span', { text: 'Closed' })]),
              el('div', null, [el('b', { text: money(L.commission) }), el('span', { text: 'Gross Commission' })])
            ])
          ]);
        })));
        var pills = [{ id: '', name: 'All Lenders' }].concat(all.lenders.map(function (L) { return { id: L.id, name: L.name }; }));
        host.appendChild(el('div', { class: 'admin-seg', role: 'group', 'aria-label': 'Lender' }, pills.map(function (p) {
          return el('button', { type: 'button', class: lenderId === p.id ? 'on' : '', text: p.name, onclick: function () { lenderId = p.id; month = ''; draw(); } });
        })));
        host.appendChild(el('div', { class: 'admin-kpis admin-kpis-five' }, [
          kpi('In-House Lenders', sum.count),
          kpi('Total Volume', money(sum.volume)),
          kpi('In Escrow', sum.inEscrow),
          kpi('Closed', sum.closed),
          kpi('Gross Commission', money(sum.commission))
        ]));
        var chart = chartCard('Monthly Volume & Count', sum.months.length ? dualMonthChart(sum.months) : emptyChart());
        chart.insertBefore(el('div', { class: 'admin-legend' }, [
          el('span', { class: 'admin-legend-gold', text: 'Sale Volume' }),
          el('span', { class: 'admin-legend-red', text: 'Transaction Count' })
        ]), chart.querySelector('svg') || chart.firstChild.nextSibling);
        host.appendChild(el('div', { class: 'admin-charts admin-charts-one' }, [chart]));
        var months = [{ key: '', label: 'All' }].concat(sum.months.map(function (m) { return { key: m.key, label: m.label }; }));
        host.appendChild(el('div', { class: 'admin-seg', role: 'group', 'aria-label': 'Month' }, months.map(function (m) {
          return el('button', { type: 'button', class: month === m.key ? 'on' : '', text: m.label, onclick: function () { month = m.key; draw(); } });
        })));
        var rows = sum.rows.filter(function (r) { return !month || r.month === month; }).map(function (r) {
          return el('tr', null, [
            el('td', { text: r.property }),
            el('td', { text: r.agent }),
            el('td', { text: r.lender }),
            el('td', { text: r.status }),
            el('td', { text: r.monthLabel }),
            el('td', { text: money(r.saleAmount) }),
            el('td', { text: r.grossCommission == null ? '—' : money(r.grossCommission) })
          ]);
        });
        host.appendChild(table(['Property', 'Agent', 'Lender', 'Status', 'Month', 'Sale Amount', 'Gross Commission'], rows, 'None Yet'));
      }
      draw();
    });
  }

  function partnerCard(p, onEdit, onRemove) {
    var title = p.type === 'lender' ? (p.contact_name || p.company) : p.company;
    var kids = [
      el('h3', { text: title }),
      p.type === 'lender' ? el('strong', { text: p.company }) : null,
      el('div', { class: 'admin-partner-meta' }, [
        p.phone ? el('span', { text: p.phone }) : null,
        p.email ? el('span', { text: p.email }) : null,
        p.nmls ? el('span', { text: 'NMLS ' + p.nmls }) : null
      ]),
      el('div', { class: 'admin-acts' }, [
        el('button', { class: 'btn ghost', type: 'button', text: 'Edit', onclick: onEdit }),
        el('button', { class: 'btn', type: 'button', text: 'Remove', onclick: onRemove })
      ])
    ];
    return el('article', { class: 'admin-partner-card' }, kids);
  }
  function partnerForm(type, existing, onSaved) {
    var p = existing || { type: type };
    var company = el('input', { value: p.company || '', maxlength: 120 });
    var contact = el('input', { value: p.contact_name || '', maxlength: 80 });
    var phone = el('input', { type: 'tel', value: p.phone || '', maxlength: 40 });
    var email = el('input', { type: 'email', value: p.email || '', maxlength: 120 });
    var nmls = el('input', { value: p.nmls || '', maxlength: 20 });
    var aliases = el('input', { value: p.aliases || '', maxlength: 240 });
    var err = el('p', { class: 'admin-msg' });
    var fields = [];
    if (type === 'lender') {
      fields.push(el('label', null, ['Loan Officer Name', contact]));
      fields.push(el('label', null, ['Lender Company', company]));
    } else {
      fields.push(el('label', { class: 'admin-span' }, ['Company Name', company]));
    }
    fields.push(el('label', null, ['Phone', phone]));
    fields.push(el('label', null, ['Email', email]));
    if (type === 'lender') fields.push(el('label', null, ['NMLS Number', nmls]));
    fields.push(el('label', { class: 'admin-span' }, ['Match Aliases', aliases]));
    var save = el('button', { class: 'btn', type: 'button', text: 'Save' });
    save.onclick = function () {
      err.textContent = ''; err.className = 'admin-msg';
      if (type === 'escrow' && !company.value.trim()) { err.textContent = 'Enter A Company Name.'; err.className = 'admin-msg bad'; return; }
      if (type === 'lender' && !contact.value.trim()) { err.textContent = 'Enter A Loan Officer Name.'; err.className = 'admin-msg bad'; return; }
      if (type === 'lender' && !company.value.trim()) { err.textContent = 'Enter A Lender Company.'; err.className = 'admin-msg bad'; return; }
      busy(save, true, 'Saving…');
      HP.save({
        id: p.id || '',
        type: type,
        company: company.value.trim(),
        contact_name: type === 'lender' ? contact.value.trim() : '',
        phone: phone.value.trim(),
        email: email.value.trim(),
        nmls: type === 'lender' ? nmls.value.trim() : '',
        aliases: aliases.value.trim(),
        active: true
      }).then(function () {
        closeModal();
        onSaved();
      }).catch(function (e) {
        busy(save, false);
        err.textContent = e.message || 'Could Not Save.';
        err.className = 'admin-msg bad';
      });
    };
    openModal(existing ? (type === 'lender' ? 'Edit Lender' : 'Edit Escrow Company') : (type === 'lender' ? 'Add Lender' : 'Add Escrow Company'), el('div', null, [
      el('div', { class: 'admin-form' }, fields),
      err,
      el('div', { class: 'admin-acts' }, [
        save,
        el('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeModal })
      ])
    ]));
  }
  function confirmRemove(partner, onDone) {
    var go = el('button', { class: 'btn', type: 'button', text: 'Remove' });
    go.onclick = function () {
      busy(go, true, 'Removing…');
      HP.remove(partner.id).then(function () { closeModal(); onDone(); }).catch(function () { busy(go, false); });
    };
    openModal('Remove Partner', el('div', null, [
      el('p', { class: 'admin-partner-name', text: partner.type === 'lender' ? (partner.contact_name || partner.company) : partner.company }),
      el('div', { class: 'admin-acts' }, [
        go,
        el('button', { class: 'btn ghost', type: 'button', text: 'Cancel', onclick: closeModal })
      ])
    ]));
  }
  function renderPartners(root) {
    var host = el('div');
    root.appendChild(host);
    function draw(list) {
      host.innerHTML = '';
      var escrows = list.filter(function (p) { return p.type === 'escrow'; });
      var lenders = list.filter(function (p) { return p.type === 'lender'; });
      host.appendChild(el('div', { class: 'admin-toolbar' }, [
        el('h2', { text: 'Escrow Companies' }),
        el('button', { class: 'btn', type: 'button', text: 'Add Escrow Company', onclick: function () { partnerForm('escrow', null, function () { draw(HP.current()); }); } })
      ]));
      host.appendChild(el('div', { class: 'admin-partners' }, escrows.length ? escrows.map(function (p) {
        return partnerCard(p, function () { partnerForm('escrow', p, function () { draw(HP.current()); }); }, function () { confirmRemove(p, function () { draw(HP.current()); }); });
      }) : [el('div', { class: 'admin-empty', text: 'None Yet' })]));
      host.appendChild(el('div', { class: 'admin-toolbar' }, [
        el('h2', { text: 'Lenders' }),
        el('button', { class: 'btn', type: 'button', text: 'Add Lender', onclick: function () { partnerForm('lender', null, function () { draw(HP.current()); }); } })
      ]));
      host.appendChild(el('div', { class: 'admin-partners' }, lenders.length ? lenders.map(function (p) {
        return partnerCard(p, function () { partnerForm('lender', p, function () { draw(HP.current()); }); }, function () { confirmRemove(p, function () { draw(HP.current()); }); });
      }) : [el('div', { class: 'admin-empty', text: 'None Yet' })]));
    }
    host.appendChild(el('div', { class: 'admin-empty', text: 'Loading…' }));
    loadPartners().then(draw);
  }

  w.HubAdmin = { mount: mount, isAdmin: isAdminUser };
})(window, document);
