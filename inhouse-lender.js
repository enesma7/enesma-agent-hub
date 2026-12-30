/* ENESMA Broker Hub · In-House Lender helpers.
 * Maps a transaction to Eileen Mirabal, Mike Berrios, or Enrique Esparza. Outside lenders return null. */
(function (root, factory) {
  var api = factory(root && root.HubInhouse);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.HubInhouseLender = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (IH) {
  if (!IH && typeof require === 'function') {
    try { IH = require('./inhouse-escrow.js'); } catch (e) { IH = null; }
  }
  var LENDERS = [
    { id: 'eileen-mirabal', name: 'Eileen Mirabal', company: 'Exclusive Mortgage Company' },
    { id: 'mike-berrios', name: 'Mike Berrios', company: 'Integrity Home Finance' },
    { id: 'enrique-esparza', name: 'Enrique Esparza', company: 'Exclusive Mortgage Company' }
  ];

  function parseIntake(txn) {
    if (IH && IH.parseIntake) return IH.parseIntake(txn);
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
  function norm(v) {
    return String(v || '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function haystack(txn) {
    var raw = [
      field(txn, 'lender'),
      field(txn, 'loanOfficerName'),
      field(txn, 'loanOfficer'),
      field(txn, 'lenderEmail')
    ].map(function (v) { return String(v || '').toLowerCase(); }).join(' ');
    return raw + ' ' + norm(raw);
  }
  function partnersApi() {
    if (typeof HubPartners !== 'undefined' && HubPartners) return HubPartners;
    if (typeof require === 'function') {
      try { return require('./preferred-partners.js'); } catch (e) { return null; }
    }
    return null;
  }
  function lenderCatalog(partners) {
    var P = partnersApi();
    var list = partners || (P && P.defaults && P.defaults()) || [];
    var fromPartners = list.filter(function (p) { return p && p.type === 'lender' && p.active !== false; }).map(function (p) {
      return { id: p.id, name: p.contact_name || p.company, company: p.company };
    });
    return fromPartners.length ? fromPartners : LENDERS;
  }
  function getInHouseLender(txn, partners) {
    var P = partnersApi();
    if (P && P.matchLender) {
      var hit = P.matchLender(txn, partners || (P.defaults && P.defaults()));
      return hit ? hit.id : null;
    }
    if (!txn) return null;
    var hay = haystack(txn);
    if (!hay) return null;
    if (hay.indexOf('enrique esparza') >= 0 || hay.indexOf('loansbyenrique@gmail.com') >= 0) return 'enrique-esparza';
    if (
      hay.indexOf('mike berrios') >= 0 ||
      hay.indexOf('berrios') >= 0 ||
      hay.indexOf('berriosteam@ihfloans.com') >= 0 ||
      hay.indexOf('ihfloans.com') >= 0 ||
      hay.indexOf('integrity home finance') >= 0
    ) return 'mike-berrios';
    if (
      hay.indexOf('eileen mirabal') >= 0 ||
      hay.indexOf('eileen@yourlendingteam.net') >= 0 ||
      hay.indexOf('yourlendingteam.net') >= 0 ||
      hay.indexOf('exclusive mortgage') >= 0
    ) return 'eileen-mirabal';
    return null;
  }
  function lenderById(id, partners) {
    var list = lenderCatalog(partners);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function saleAmount(txn) { return IH ? IH.saleAmount(txn) : 0; }
  function grossCommission(txn) { return IH ? IH.grossCommission(txn) : null; }
  function activityDate(txn) { return IH ? IH.activityDate(txn) : ''; }
  function monthKey(iso) { return IH ? IH.monthKey(iso) : ''; }
  function monthLabel(key) { return IH ? IH.monthLabel(key) : (key || '—'); }
  function propertyOf(txn) {
    var intake = parseIntake(txn);
    return (txn && (txn.title || txn.address)) || intake.address || '—';
  }
  function rowOf(txn, partners) {
    var id = getInHouseLender(txn, partners);
    var info = lenderById(id, partners) || {};
    var date = activityDate(txn);
    return {
      id: txn.id || '',
      property: propertyOf(txn),
      agent: (txn && txn.agentName) || '—',
      lenderId: id,
      lender: info.name || '—',
      status: (txn && txn.status) || '—',
      month: monthKey(date),
      monthLabel: monthLabel(monthKey(date)),
      saleAmount: saleAmount(txn),
      grossCommission: grossCommission(txn),
      date: date
    };
  }
  function emptyBucket(info) {
    return {
      id: info.id,
      name: info.name,
      company: info.company,
      rows: [],
      count: 0,
      volume: 0,
      commission: 0,
      inEscrow: 0,
      closed: 0,
      months: []
    };
  }
  function addRow(bucket, row) {
    bucket.rows.push(row);
    bucket.count += 1;
    bucket.volume += row.saleAmount || 0;
    if (row.grossCommission != null) bucket.commission += row.grossCommission;
    if (row.status === 'In Escrow') bucket.inEscrow += 1;
    if (row.status === 'Closed') bucket.closed += 1;
  }
  function monthsOf(rows) {
    var months = {};
    rows.forEach(function (r) {
      var key = r.month || 'unknown';
      if (!months[key]) months[key] = { key: key, label: monthLabel(key), count: 0, volume: 0, commission: 0 };
      months[key].count += 1;
      months[key].volume += r.saleAmount || 0;
      if (r.grossCommission != null) months[key].commission += r.grossCommission;
    });
    return Object.keys(months).sort().map(function (k) { return months[k]; });
  }
  function summarize(txns, lenderId, partners) {
    var catalog = lenderCatalog(partners);
    var all = (txns || []).filter(function (t) { return !!getInHouseLender(t, partners); }).map(function (t) { return rowOf(t, partners); });
    var per = {};
    catalog.forEach(function (info) { per[info.id] = emptyBucket(info); });
    all.forEach(function (row) { if (per[row.lenderId]) addRow(per[row.lenderId], row); });
    catalog.forEach(function (info) { per[info.id].months = monthsOf(per[info.id].rows); });
    var rows = lenderId ? all.filter(function (r) { return r.lenderId === lenderId; }) : all;
    var volume = 0, commission = 0, inEscrow = 0, closed = 0;
    rows.forEach(function (r) {
      volume += r.saleAmount || 0;
      if (r.grossCommission != null) commission += r.grossCommission;
      if (r.status === 'In Escrow') inEscrow += 1;
      if (r.status === 'Closed') closed += 1;
    });
    return {
      rows: rows,
      count: rows.length,
      volume: volume,
      commission: commission,
      inEscrow: inEscrow,
      closed: closed,
      months: monthsOf(rows),
      lenders: catalog.map(function (info) { return per[info.id]; })
    };
  }
  function previewTransactions() {
    return [
      { id: 'ln1', title: '1842 Palm Ave, Riverside', agentName: 'Maya Chen', status: 'Closed', closedAt: '2026-10-18', createdAt: '2026-09-02', intake: { escrowCompany: 'Safeguard Escrow', escrowEmail: 'team@safeguardescrowinc.com', escrowNumber: 'SG-1842', lender: 'Exclusive Mortgage Company', loanOfficerName: 'Eileen Mirabal', lenderEmail: 'eileen@yourlendingteam.net', purchasePrice: '725000', finalPrice: '730000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-10-20', contractDate: '2026-09-04' } },
      { id: 'ln2', title: '90 Mission Inn Ave, Riverside', agentName: 'Luis Ortega', status: 'Closed', closedAt: '2026-11-07', createdAt: '2026-10-01', intake: { escrowCompany: 'Safe Guard', escrowNumber: 'SG-2091', lender: 'Integrity Home Finance', loanOfficerName: 'Mike Berrios', lenderEmail: 'berriosteam@ihfloans.com', purchasePrice: '615000', finalPrice: '610000', commission: '15000', commissionType: 'amount', estCloseDate: '2026-11-10', contractDate: '2026-10-03' } },
      { id: 'ln3', title: '4410 Victoria Ave, Riverside', agentName: 'Priya Shah', status: 'In Escrow', createdAt: '2026-11-20', intake: { escrowCompany: 'Sage Guard', escrowEmail: 'team@safeguardescrowinc.com', escrowNumber: 'SG-4410', lender: 'Exclusive Mortgage Company', loanOfficerName: 'Enrique Esparza', lenderEmail: 'loansbyenrique@gmail.com', purchasePrice: '540000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-12-18', contractDate: '2026-11-22' } },
      { id: 'ln4', title: '12 Brockton Ave, Riverside', agentName: 'Noah Kim', status: 'Active', createdAt: '2026-12-04', intake: { escrowCompany: 'Safeguard Escrow Inc', escrowNumber: 'SG-1204', lender: 'Exclusive Mortgage', loanOfficerName: 'Eileen Mirabal', purchasePrice: '489000', commission: '2', commissionType: 'percent', estCloseDate: '2027-01-15', contractDate: '2026-12-06' } },
      { id: 'ln5', title: '3180 Central Ave, Riverside', agentName: 'Elena Ruiz', status: 'Closed', closedAt: '2026-12-09', createdAt: '2026-11-01', intake: { lender: 'Integrity Home Finance', lenderEmail: 'desk@ihfloans.com', purchasePrice: '675000', finalPrice: '670000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-12-12', contractDate: '2026-11-03' } },
      { id: 'ln6', title: '808 University Ave, Riverside', agentName: 'Chris Hale', status: 'In Escrow', createdAt: '2026-12-02', intake: { lenderEmail: 'loansbyenrique@gmail.com', purchasePrice: '525000', commission: '2', commissionType: 'percent', estCloseDate: '2027-01-20', contractDate: '2026-12-04' } },
      { id: 'ot3', title: '77 Lime St, Riverside', agentName: 'Ana Demo', status: 'Closed', closedAt: '2026-11-02', intake: { escrowCompany: 'Inland Empire Escrow', lender: 'City National Bank', loanOfficerName: 'Maria Looney', purchasePrice: '500000', finalPrice: '500000', commission: '2.5', commissionType: 'percent' } },
      { id: 'ot4', title: '5 Market St, Riverside', agentName: 'Ana Demo', status: 'In Escrow', intake: { lender: 'N/A', loanOfficerName: 'Cash', purchasePrice: '810000', commission: '2.5', commissionType: 'percent', estCloseDate: '2026-12-22' } }
    ];
  }

  return {
    lenders: LENDERS,
    getInHouseLender: getInHouseLender,
    lenderById: lenderById,
    summarize: summarize,
    previewTransactions: previewTransactions
  };
});
