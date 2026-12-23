/* ENESMA Agent Hub · My Profile editor. Opens from the name chip at the top right.
 * Tabs: Profile, Connections (connections.js), Password, Login email. HubProfile.open('connections') opens straight to a tab.
 * Editable: bio, title, phone, languages, website, social links, MLS ID, password, login email (code sent to the new address).
 * Name and DRE# are read-only (only the broker changes them). Talks to the Transaction Center: profileGet / profileSave /
 * changePassword / emailChangeStart / emailChangeVerify. Public fields show on www.enesmarealty.com/agents and the Hub roster. */
(function (w, d) {
  'use strict';
  var Auth = w.HubAuth;
  if (!Auth) return;
  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v === null || v === undefined || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v; else if (k === 'disabled' || k === 'readOnly') e[k] = !!v; else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return e;
  }
  function field(label, input, hint) { return el('label', { class: 'pf-f' }, [el('span', { class: 'pf-l', text: label }), input, hint ? el('span', { class: 'pf-h', text: hint }) : null]); }
  function input(v, attrs) { return el('input', Object.assign({ type: 'text', value: v || '' }, attrs || {})); }
  /* English is the default language for every agent and cannot be removed (Enrique, Dec 22, 2026).
     Agents can only add or remove other languages. The saved value is always 'English' plus the other languages. */
  function splitLanguages(v) {
    var seen = { english: true }, out = [];
    String(v || '').split(/[,;/|]+/).forEach(function (part) {
      var t = part.replace(/\s+/g, ' ').trim(), k = t.toLowerCase();
      if (!t || seen[k]) return; seen[k] = true; out.push(t);
    });
    return out;
  }
  function languagesField(v) {
    var box = el('div', { class: 'pf-langs' });
    var locked = el('span', { class: 'pf-lang-locked', title: 'English is included by default and cannot be removed.', 'aria-label': 'English (included by default, cannot be removed)' }, [el('span', { text: 'English' }), el('span', { class: 'pf-lang-lock', 'aria-hidden': 'true', text: '\uD83D\uDD12' })]);
    var others = el('div', { class: 'pf-lang-others' });
    var add = el('input', { type: 'text', class: 'pf-lang-add', maxlength: 60, placeholder: 'Add another language', 'aria-label': 'Add another language' });
    var list = splitLanguages(v);
    function draw() {
      others.innerHTML = '';
      list.forEach(function (lang, i) {
        var rm = el('button', { type: 'button', class: 'pf-lang-x', 'aria-label': 'Remove ' + lang, title: 'Remove ' + lang, text: '\u00d7' });
        rm.addEventListener('click', function () { list.splice(i, 1); draw(); add.focus(); });
        others.appendChild(el('span', { class: 'pf-lang-pill' }, [el('span', { text: lang }), rm]));
      });
    }
    function commit() {
      // Do not redraw when nothing was typed, so a click on a remove button is not lost to a blur redraw.
      if (!add.value.trim()) return;
      splitLanguages(add.value).forEach(function (lang) { list.push(lang); });
      add.value = ''; draw();
    }
    add.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
      else if (e.key === 'Backspace' && !add.value && list.length) { list.pop(); draw(); }
    });
    add.addEventListener('blur', commit);
    box.appendChild(locked); box.appendChild(others); box.appendChild(add); draw();
    Object.defineProperty(box, 'value', { get: function () { commit(); return ['English'].concat(list).join(', '); } });
    return box;
  }
  function busy(b, on, label) { if (on) { b.dataset.l = b.textContent; b.textContent = label || 'Saving…'; b.disabled = true; } else { b.textContent = b.dataset.l || b.textContent; b.disabled = false; } }
  function msg(box, text, bad) { box.textContent = text || ''; box.className = 'pf-msg' + (bad ? ' bad' : text ? ' ok' : ''); }

  var root = null;
  function close() { if (root) { root.remove(); root = null; d.removeEventListener('keydown', esc); } }
  function esc(e) { if (e.key === 'Escape') close(); }
  function open(startTab) {
    close();
    var body = el('div', { class: 'pf-body' }, [el('p', { class: 'pf-loading', text: 'Loading your profile…' })]);
    var tabs = el('div', { class: 'pf-tabs', role: 'tablist' });
    root = el('div', { class: 'pf-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'My Profile', onclick: function (e) { if (e.target === root) close(); } }, [
      el('div', { class: 'pf-box' }, [el('button', { class: 'pf-x', type: 'button', 'aria-label': 'Close', text: '×', onclick: close }), el('h2', { text: 'My Profile' }), tabs, body])]);
    d.body.appendChild(root); d.addEventListener('keydown', esc);
    Auth.api('profileGet').then(function (r) { draw(r.profile); }).catch(function (e) { body.innerHTML = ''; body.appendChild(el('p', { class: 'pf-msg bad', text: e.message })); });

    function draw(p) {
      var panes = { profile: profilePane(p), password: passwordPane(), email: emailPane(p) }, cur = 'profile', tabList = [['profile', 'Profile'], ['password', 'Password'], ['email', 'Login email']];
      // Connections (connections.js) sits between Profile and Password.
      if (w.HubConnections) { panes.connections = w.HubConnections.pane(); tabList.splice(1, 0, ['connections', 'Connections']); }
      if (startTab && panes[startTab]) cur = startTab;
      function show(key) { cur = key; Array.prototype.forEach.call(tabs.children, function (b) { b.className = b.getAttribute('data-tab') === key ? 'on' : ''; }); root.firstChild.classList.toggle('pf-wide', key === 'connections'); body.innerHTML = ''; body.appendChild(panes[key]); }
      tabs.innerHTML = '';
      tabList.forEach(function (t) {
        tabs.appendChild(el('button', { type: 'button', role: 'tab', 'data-tab': t[0], class: t[0] === cur ? 'on' : '', text: t[1], onclick: function () { show(t[0]); } }));
      });
      show(cur);
    }
    function profilePane(p) {
      var I = {
        title: input(p.title, { maxlength: 120, placeholder: 'REALTOR®' }), phone: input(p.phone, { type: 'tel', maxlength: 40 }),
        languages: languagesField(p.languages), mlsId: input(p.mlsId, { maxlength: 60 }),
        website: input(p.website, { maxlength: 300, placeholder: 'https://' }), bio: el('textarea', { rows: 6, maxlength: 2500 })
      };
      I.bio.value = p.bio || '';
      var S = {}; ['instagram', 'facebook', 'tiktok', 'x', 'linkedin', 'youtube', 'zillow'].forEach(function (k) { S[k] = input(p[k], { maxlength: 300, placeholder: 'https://' }); });
      var out = el('div'), m = el('p', { class: 'pf-msg' }), save = el('button', { class: 'btn', type: 'button', text: 'Save profile' });
      save.onclick = function () {
        var v = {}; Object.keys(I).forEach(function (k) { v[k] = I[k].value; }); Object.keys(S).forEach(function (k) { v[k] = S[k].value; });
        busy(save, true); msg(m, '');
        Auth.api('profileSave', { values: v }).then(function () { busy(save, false); msg(m, 'Saved. Your public profile updates within a few minutes.'); }).catch(function (e) { busy(save, false); msg(m, e.message, true); });
      };
      [el('div', { class: 'pf-row' }, [field('Name', input(p.name, { readOnly: true, disabled: true }), 'Locked — ask the broker to change it.'), field('DRE #', input(p.dre, { readOnly: true, disabled: true }), 'Locked.')]),
        el('div', { class: 'pf-row' }, [field('Title', I.title), field('Phone', I.phone)]), el('div', { class: 'pf-row' }, [field('Languages', I.languages, 'English is included for every agent and cannot be removed. Add or remove other languages here.'), field('MLS ID', I.mlsId)]),
        field('Bio', I.bio, 'Shown on your public profile.'), field('Website', I.website), el('h3', { text: 'Social links' }),
        el('div', { class: 'pf-grid' }, Object.keys(S).map(function (k) { return field({ x: 'X', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn' }[k] || k[0].toUpperCase() + k.slice(1), S[k]); })),
        m, el('div', { class: 'pf-acts' }, [save])].forEach(function (x) { out.appendChild(x); });
      return out;
    }
    function passwordPane() {
      var cur = input('', { type: 'password', autocomplete: 'current-password' }), nw = input('', { type: 'password', autocomplete: 'new-password' }), nw2 = input('', { type: 'password', autocomplete: 'new-password' });
      var m = el('p', { class: 'pf-msg' }), b = el('button', { class: 'btn', type: 'button', text: 'Change password' });
      b.onclick = function () {
        if (nw.value !== nw2.value) return msg(m, 'The new passwords don’t match.', true);
        busy(b, true); msg(m, '');
        Auth.api('changePassword', { current: cur.value, newPassword: nw.value }).then(function (r) {
          if (r && r.token) Auth.storeToken(r.token); if (r && r.user) Auth.S.user = r.user;
          busy(b, false); cur.value = nw.value = nw2.value = ''; msg(m, 'Password changed. Other devices were signed out.');
        }).catch(function (e) { busy(b, false); msg(m, e.message, true); });
      };
      return el('div', null, [el('p', { class: 'pf-h', text: 'One password for Agent Hub, Transaction Center and E-Sign. At least 12 characters.' }), field('Current password', cur), field('New password', nw), field('Repeat new password', nw2), m, el('div', { class: 'pf-acts' }, [b])]);
    }
    function emailPane(p) {
      var em = input('', { type: 'email', maxlength: 120, placeholder: 'new@email.com' }), pw = input('', { type: 'password', autocomplete: 'current-password' }), code = input('', { inputmode: 'numeric', maxlength: 6, placeholder: '6-digit code' });
      var m = el('p', { class: 'pf-msg' }), step2 = el('div', { class: 'pf-step2 hidden' }), send = el('button', { class: 'btn', type: 'button', text: 'Send code' }), ok = el('button', { class: 'btn', type: 'button', text: 'Confirm new email' });
      send.onclick = function () {
        busy(send, true, 'Sending…'); msg(m, '');
        Auth.api('emailChangeStart', { newEmail: em.value, password: pw.value }).then(function (r) { busy(send, false); step2.classList.remove('hidden'); msg(m, 'We sent a code to ' + r.to + '. Enter it below.'); code.focus(); })
          .catch(function (e) { busy(send, false); msg(m, e.message, true); });
      };
      ok.onclick = function () {
        busy(ok, true, 'Confirming…');
        Auth.api('emailChangeVerify', { code: code.value }).then(function (r) {
          busy(ok, false); if (r && r.user) Auth.S.user = r.user; msg(m, 'Done. Your login email is now ' + (r.user && r.user.email) + '. Use it on every ENESMA platform. Other devices were signed out.');
          step2.classList.add('hidden'); pw.value = ''; code.value = '';
        }).catch(function (e) { busy(ok, false); msg(m, e.message, true); });
      };
      step2.appendChild(field('Code from the new email', code)); step2.appendChild(el('div', { class: 'pf-acts' }, [ok]));
      return el('div', null, [el('p', { class: 'pf-h', text: 'Current login: ' + (p.email || '') + '. Nothing changes until you enter the code we send to the new address.' }), field('New login email', em), field('Current password', pw), el('div', { class: 'pf-acts' }, [send]), step2, m]);
    }
  }
  d.addEventListener('click', function (e) {
    var chip = e.target && e.target.closest && e.target.closest('.user-chip');
    if (chip && Auth.S && Auth.S.token) { e.preventDefault(); open(); }
  });
  d.addEventListener('keydown', function (e) {
    var chip = e.target && e.target.closest && e.target.closest('.user-chip');
    if (chip && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); }
  });
  // Make the chip look and act like a button without touching app.js.
  function armChip() {
    var c = d.querySelector('.user-chip:not([data-pf])');
    if (c) { c.setAttribute('data-pf', '1'); c.setAttribute('role', 'button'); c.setAttribute('tabindex', '0'); c.setAttribute('title', 'My Profile'); }
  }
  new MutationObserver(armChip).observe(d.documentElement, { childList: true, subtree: true });
  armChip();
  w.HubProfile = { open: open };
})(window, document);
