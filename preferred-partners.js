/* ENESMA Broker Hub · Preferred Partners store and in-house matching.
 * Live Transaction Center actions are used when present. Until then, the four seeded partners stay in memory. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HubPartners = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  var DEFAULTS = [
    { id: 'escrow-safeguard', type: 'escrow', company: 'Safeguard Escrow', contact_name: '', phone: '(909) 966-4488', email: 'team@safeguardescrowinc.com', nmls: '', aliases: 'safeguard,safe guard,sage guard,safeguardescrow', active: true },
    { id: 'lender-eileen-mirabal', type: 'lender', company: 'Exclusive Mortgage Company', contact_name: 'Eileen Mirabal', phone: '714-362-6087', email: 'eileen@yourlendingteam.net', nmls: '1587467', aliases: 'eileen,mirabal,yourlendingteam', active: true },
    { id: 'lender-mike-berrios', type: 'lender', company: 'Integrity Home Finance', contact_name: 'Mike Berrios', phone: '909-841-3843', email: 'berriosteam@ihfloans.com', nmls: '155795', aliases: 'mike,berrios,integrity,ihfloans', active: true },
    { id: 'lender-enrique-esparza', type: 'lender', company: 'Exclusive Mortgage Company', contact_name: 'Enrique Esparza', phone: '', email: 'loansbyenrique@gmail.com', nmls: '', aliases: 'enrique,esparza,loansbyenrique', active: true }
  ];
  var STOP = { the: 1, and: 1, of: 1, inc: 1, llc: 1, co: 1, company: 1, corp: 1, escrow: 1, mortgage: 1, lending: 1, loans: 1, home: 1, finance: 1 };
  var cache = null;
  var live = false;

  function clone(list) {
    return (list || []).map(function (p) { return Object.assign({}, p); });
  }
  function defaults() { return clone(DEFAULTS); }
  function norm(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9@.\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function compact(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9@]/g, '');
  }
  function aliasList(v) {
    return String(v || '').split(/[,;]+/).map(function (x) { return norm(x); }).filter(Boolean);
  }
  function emailDomain(email) {
    var m = /@([^@\s]+)$/.exec(String(email || '').toLowerCase().trim());
    return m ? m[1] : '';
  }
  function tokensFrom(parts) {
    var out = [], seen = {};
    parts.forEach(function (part) {
      String(part || '').toLowerCase().split(/[^a-z0-9]+/).forEach(function (tok) {
        if (!tok || tok.length < 3 || STOP[tok] || seen[tok]) return;
        seen[tok] = 1;
        out.push(tok);
      });
    });
    return out.join(',');
  }
  function generateAliases(partner) {
    partner = partner || {};
    if (partner.type === 'lender') {
      return tokensFrom([partner.contact_name, partner.company, emailDomain(partner.email), String(partner.email || '').split('@')[0]]);
    }
    return tokensFrom([partner.company, emailDomain(partner.email)]);
  }
  function normalizePartner(partner) {
    var p = Object.assign({
      id: '', type: 'escrow', company: '', contact_name: '', phone: '', email: '', nmls: '', aliases: '', active: true
    }, partner || {});
    p.type = p.type === 'lender' ? 'lender' : 'escrow';
    p.company = String(p.company || '').trim();
    p.contact_name = String(p.contact_name || '').trim();
    p.phone = String(p.phone || '').trim();
    p.email = String(p.email || '').trim();
    p.nmls = String(p.nmls || '').trim();
    p.aliases = String(p.aliases || '').trim();
    p.active = p.active !== false && p.active !== 'false';
    if (!p.aliases) p.aliases = generateAliases(p);
    if (!p.id) p.id = (p.type === 'lender' ? 'lender-' : 'escrow-') + compact(p.contact_name || p.company || 'partner') + '-' + Date.now().toString(36);
    return p;
  }
  function parseIntake(txn) {
    var raw = txn && txn.intake;
    if (!raw) return {};
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch (e) { return {}; }
    }
    return raw && typeof raw === 'object' ? raw : {};
  }
  function field(txn, key) {
    var intake = parseIntake(txn);
    if (intake[key] != null && String(intake[key]).trim()) return intake[key];
    if (txn && txn[key] != null && String(txn[key]).trim()) return txn[key];
    return '';
  }
  function activeOf(partners, type) {
    return (partners || cache || DEFAULTS).filter(function (p) { return p && p.type === type && p.active !== false; });
  }
  function hayHas(hay, compactHay, needle) {
    var n = norm(needle), c = compact(needle);
    if (!n && !c) return false;
    if (n && hay.indexOf(n) >= 0) return true;
    return !!(c && c.length >= 3 && compactHay.indexOf(c) >= 0);
  }
  function matchEscrow(txn, partners) {
    if (!txn) return null;
    var company = String(field(txn, 'escrowCompany') || '');
    var email = String(field(txn, 'escrowEmail') || '');
    var hay = norm(company + ' ' + email);
    var compactHay = compact(company + ' ' + email);
    if (!hay) return null;
    var list = activeOf(partners, 'escrow');
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (p.company && hayHas(hay, compactHay, p.company)) return p;
      if (p.email && email && (norm(email) === norm(p.email) || (emailDomain(p.email) && compactHay.indexOf(compact(emailDomain(p.email))) >= 0))) return p;
      var aliases = aliasList(p.aliases);
      for (var a = 0; a < aliases.length; a++) if (hayHas(hay, compactHay, aliases[a])) return p;
    }
    return null;
  }
  function lenderScore(txn, partner) {
    var lender = String(field(txn, 'lender') || '');
    var officer = String(field(txn, 'loanOfficerName') || field(txn, 'loanOfficer') || '');
    var email = String(field(txn, 'lenderEmail') || '');
    var hay = norm([lender, officer, email].join(' '));
    var compactHay = compact([lender, officer, email].join(' '));
    if (!hay) return 0;
    var score = 0;
    if (partner.email && email && norm(email) === norm(partner.email)) score = Math.max(score, 100);
    if (partner.email && emailDomain(partner.email) && compactHay.indexOf(compact(emailDomain(partner.email))) >= 0) score = Math.max(score, 80);
    if (partner.contact_name && hayHas(hay, compactHay, partner.contact_name)) score = Math.max(score, 90);
    aliasList(partner.aliases).forEach(function (alias) {
      if (hayHas(hay, compactHay, alias)) score = Math.max(score, 60);
    });
    if (partner.company && hayHas(hay, compactHay, partner.company)) score = Math.max(score, 40);
    return score;
  }
  function matchLender(txn, partners) {
    if (!txn) return null;
    var best = null, bestScore = 0;
    activeOf(partners, 'lender').forEach(function (p) {
      var score = lenderScore(txn, p);
      if (score > bestScore) { best = p; bestScore = score; }
    });
    return bestScore > 0 ? best : null;
  }
  function partnersFrom(res) {
    if (!res) return null;
    if (Array.isArray(res.partners)) return res.partners;
    if (res.data && Array.isArray(res.data.partners)) return res.data.partners;
    if (Array.isArray(res.data)) return res.data;
    return null;
  }
  function request(action, params) {
    var CFG = (root && root.HUB) || {};
    var Auth = root && root.HubAuth;
    if (!CFG.API_URL || typeof fetch !== 'function') return Promise.reject(new Error('Partners Are Unavailable.'));
    var body = Object.assign({ action: action, token: Auth && Auth.S ? Auth.S.token : '' }, params || {});
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) return res;
        var e = new Error((res && res.error) || 'Something Went Wrong.');
        e.code = res && res.code;
        throw e;
      });
  }
  function load() {
    return request('getPreferredPartners').then(function (res) {
      var list = partnersFrom(res);
      if (!list) throw new Error('Unknown Action.');
      cache = list.map(normalizePartner);
      live = true;
      return clone(cache);
    }).catch(function () {
      live = false;
      if (!cache) cache = defaults();
      return clone(cache);
    });
  }
  function current() {
    return clone(cache || DEFAULTS);
  }
  function saveLocal(partner) {
    var next = normalizePartner(partner);
    cache = cache || defaults();
    var found = false;
    cache = cache.map(function (p) {
      if (p.id === next.id) { found = true; return next; }
      return p;
    });
    if (!found) cache.push(next);
    return { partner: next, partners: clone(cache) };
  }
  function save(partner) {
    var next = normalizePartner(partner);
    if (!live) return Promise.resolve(saveLocal(next));
    return request('savePreferredPartner', { partner: next }).then(function (res) {
      var list = partnersFrom(res);
      if (list) cache = list.map(normalizePartner);
      else saveLocal((res.data && res.data.partner) || res.partner || next);
      live = true;
      return { partner: normalizePartner((res.data && res.data.partner) || res.partner || next), partners: clone(cache) };
    }).catch(function () {
      live = false;
      return saveLocal(next);
    });
  }
  function removeLocal(id) {
    cache = (cache || defaults()).filter(function (p) { return p.id !== id; });
    return { partners: clone(cache) };
  }
  function remove(id) {
    if (!live) return Promise.resolve(removeLocal(id));
    return request('deletePreferredPartner', { id: id }).then(function (res) {
      var list = partnersFrom(res);
      cache = list ? list.map(normalizePartner) : (cache || []).filter(function (p) { return p.id !== id; });
      return { partners: clone(cache) };
    }).catch(function () {
      live = false;
      return removeLocal(id);
    });
  }
  function resetForTests(list) {
    cache = list ? list.map(normalizePartner) : null;
    live = false;
  }

  return {
    defaults: defaults,
    generateAliases: generateAliases,
    normalizePartner: normalizePartner,
    matchEscrow: matchEscrow,
    matchLender: matchLender,
    load: load,
    current: current,
    save: save,
    remove: remove,
    resetForTests: resetForTests
  };
});
