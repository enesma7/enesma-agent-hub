/* ENESMA Broker Hub · Safeguard Escrow (in-house) helpers.
 * Detection reads intake JSON or top-level escrow fields. No other escrow company matches. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HubInhouse = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  var COMPANY = {
    safeguard: 1,
    'safe guard': 1,
    'sage guard': 1,
    'safeguard escrow': 1,
    'safeguard escrow inc': 1,
    'safe guard escrow': 1,
    'safe guard escrow inc': 1,
    'sage guard escrow': 1,
    'sage guard escrow inc': 1
  };
  var COMPACT = {
    safeguard: 1,
    safeguardescrow: 1,
    safeguardescrowinc: 1,
    safegaard: 1,
    safegaardescrow: 1,
    safegaardescrowinc: 1,
    sageguard: 1,
    sageguardescrow: 1,
    sageguardescrowinc: 1
  };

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
  function normCompany(v) {
    return String(v || '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function compactCompany(v) {
    return normCompany(v).replace(/\s+/g, '');
  }
  function partnersApi() {
    if (typeof HubPartners !== 'undefined' && HubPartners) return HubPartners;
    if (typeof require === 'function') {
      try { return require('./preferred-partners.js'); } catch (e) { return null; }
    }
    return null;
  }
  function isSafeguardEscrow(txn, partners) {
    var P = partnersApi();
    if (P && P.matchEscrow) return !!P.matchEscrow(txn, partners || (P.defaults && P.defaults()));
    if (!txn) return false;
    var company = normCompany(field(txn, 'escrowCompany'));
    var compact = compactCompany(company);
    if (company && (COMPANY[company] || COMPACT[compact])) return true;
    var email = String(field(txn, 'escrowEmail') || '').toLowerCase();
    return email.indexOf('safeguardescrow') >= 0;
  }
  function moneyNum(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function saleAmount(txn) {
    var finalPrice = moneyNum(field(txn, 'finalPrice'));
    if (finalPrice > 0) return finalPrice;
    return moneyNum(field(txn, 'purchasePrice') || field(txn, 'listPrice'));
  }
  function commissionRaw(txn) {
    var v = field(txn, 'commission');
    if (v === '' || v == null) v = field(txn, 'listingCommission');
    return v;
  }
  function commissionType(txn) {
    var t = String(field(txn, 'commissionType') || field(txn, 'listingCommissionType') || '').toLowerCase().trim();
    return t === 'amount' ? 'amount' : (t === 'percent' || t === '%' ? 'percent' : t);
  }
  function grossCommission(txn) {
    var raw = commissionRaw(txn);
    if (raw === '' || raw == null) return null;
    var n = moneyNum(raw);
    var type = commissionType(txn);
    if (type === 'amount') return n;
    if (type === 'percent' || !type) return saleAmount(txn) * (n / 100);
    return n;
  }
  function activityDate(txn) {
    var status = String((txn && txn.status) || '');
    if (status === 'Closed' && (txn.closedAt || field(txn, 'closedAt'))) return txn.closedAt || field(txn, 'closedAt');
    return field(txn, 'estCloseDate') || field(txn, 'contractDate') || (txn && (txn.createdAt || txn.updatedAt)) || '';
  }
  function monthKey(iso) {
    var s = String(iso || '');
    var m = /^(\d{4})-(\d{2})/.exec(s);
    if (m) return m[1] + '-' + m[2];
    var t = Date.parse(s);
    if (!isFinite(t)) return '';
    var d = new Date(t);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  function compactMoney(n) {
    n = Number(n);
    if (!isFinite(n)) n = 0;
    var sign = n < 0 ? '-' : '';
    var abs = Math.abs(n);
    function trim(v) {
      return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
    }
    if (abs >= 1000000) return sign + '$' + trim(abs / 1000000) + 'M';
    if (abs >= 1000) return sign + '$' + trim(abs / 1000) + 'K';
    return sign + '$' + String(Math.round(abs));
  }
  function monthLabel(key) {
    var m = /^(\d{4})-(\d{2})$/.exec(key || '');
    if (!m) return key || '—';
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  }
  function propertyOf(txn) {
    var intake = parseIntake(txn);
    return txn.title || txn.address || intake.address || '—';
  }
  function rowOf(txn) {
    var date = activityDate(txn);
    var comm = grossCommission(txn);
    return {
      id: txn.id || '',
      property: propertyOf(txn),
      agent: txn.agentName || '—',
      status: txn.status || '—',
      escrowNumber: field(txn, 'escrowNumber') || '—',
      month: monthKey(date),
      monthLabel: monthLabel(monthKey(date)),
      saleAmount: saleAmount(txn),
      grossCommission: comm,
      date: date
    };
  }
  function summarize(txns, partners) {
    var rows = (txns || []).filter(function (t) { return isSafeguardEscrow(t, partners); }).map(rowOf);
    var volume = 0, commission = 0, inEscrow = 0, closed = 0;
    var months = {};
    rows.forEach(function (r) {
      volume += r.saleAmount || 0;
      if (r.grossCommission != null) commission += r.grossCommission;
      if (r.status === 'In Escrow') inEscrow += 1;
      if (r.status === 'Closed') closed += 1;
      var key = r.month || 'unknown';
      if (!months[key]) months[key] = { key: key, label: monthLabel(key), count: 0, volume: 0, commission: 0 };
      months[key].count += 1;
      months[key].volume += r.saleAmount || 0;
      if (r.grossCommission != null) months[key].commission += r.grossCommission;
    });
    var monthRows = Object.keys(months).sort().map(function (k) { return months[k]; });
    return {
      rows: rows,
      count: rows.length,
      volume: volume,
      commission: commission,
      inEscrow: inEscrow,
      closed: closed,
      months: monthRows
    };
  }
  function previewTransactions() {
    return [
      { id: 'sg1', title: '1842 Palm Ave, Riverside', agentName: 'Maya Chen', status: 'Closed', closedAt: '2026-10-18', createdAt: '2026-09-02', intake: { escrowCompany: 'Safeguard Escrow', escrowEmail: 'team@safeguardescrowinc.com', escrowNumber: 'SG-1842', purchasePrice: '725000', finalPrice: '730000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-10-20', contractDate: '2026-09-04' } },
      { id: 'sg2', title: '90 Mission Inn Ave, Riverside', agentName: 'Luis Ortega', status: 'Closed', closedAt: '2026-11-07', createdAt: '2026-10-01', intake: { escrowCompany: 'Safe Guard', escrowNumber: 'SG-2091', purchasePrice: '615000', finalPrice: '610000', commission: '15000', commissionType: 'amount', estCloseDate: '2026-11-10', contractDate: '2026-10-03' } },
      { id: 'sg3', title: '4410 Victoria Ave, Riverside', agentName: 'Priya Shah', status: 'In Escrow', createdAt: '2026-11-20', intake: { escrowCompany: 'Sage Guard', escrowEmail: 'team@safeguardescrowinc.com', escrowNumber: 'SG-4410', purchasePrice: '540000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-12-18', contractDate: '2026-11-22' } },
      { id: 'sg4', title: '12 Brockton Ave, Riverside', agentName: 'Noah Kim', status: 'Active', createdAt: '2026-12-04', intake: { escrowCompany: 'Safeguard Escrow Inc', escrowNumber: 'SG-1204', purchasePrice: '489000', commission: '2', commissionType: 'percent', estCloseDate: '2027-01-15', contractDate: '2026-12-06' } },
      { id: 'ot1', title: '77 Lime St, Riverside', agentName: 'Ana Demo', status: 'Closed', closedAt: '2026-11-02', intake: { escrowCompany: 'Inland Empire Escrow', escrowNumber: 'IE-77', purchasePrice: '500000', finalPrice: '500000', commission: '2.5', commissionType: 'percent' } },
      { id: 'ot2', title: '5 University Ave, Riverside', agentName: 'Ana Demo', status: 'In Escrow', intake: { escrowCompany: 'PARKFIELD ESCROW, INC.', escrowNumber: 'PF-5', purchasePrice: '810000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-12-22' } }
    ];
  }
  function previewMode(loc) {
    loc = loc || (typeof location !== 'undefined' ? location : { hostname: '', search: '' });
    var host = String(loc.hostname || '');
    var search = String(loc.search || '');
    return host === 'localhost' || host === '127.0.0.1' || /(?:^|[?&])preview=1(?:&|$)/.test(search);
  }

  return {
    parseIntake: parseIntake,
    isSafeguardEscrow: isSafeguardEscrow,
    saleAmount: saleAmount,
    grossCommission: grossCommission,
    activityDate: activityDate,
    monthKey: monthKey,
    monthLabel: monthLabel,
    compactMoney: compactMoney,
    summarize: summarize,
    previewTransactions: previewTransactions,
    previewMode: previewMode
  };
});
