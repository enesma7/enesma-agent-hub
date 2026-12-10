/* Agent profile badges. The photo file is never modified.
   The Hub draws these as a separate overlay on the avatar.

   Enrique assigns a badge by adding one entry to ASSIGNMENTS.
   match accepts the agent id, email, or slug (any one is enough).
   badges is a list of type ids from TYPES.

   Example — give someone the 2027 Top Producer badge:

     { match: ['agent-id-or-email-or-slug'], badges: ['top-producer-2027'] }

   That type is supported and is not assigned to anyone yet.
   Asset paths include ?v= so a replaced file is not stuck in cache.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HubBadges = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var ASSET_V = '2';
  function asset(path) { return path + '?v=' + ASSET_V; }
  var TYPES = {
    'founder-realtor': {
      label: 'Founder Realtor',
      png: asset('assets/badges/founder-realtor-badge-256.png'),
      webp: asset('assets/badges/founder-realtor-badge-anim-256.webp')
    },
    'top-producer-2027': {
      label: '2027 Top Producer',
      png: asset('assets/badges/top-producer-2027-badge-256.png'),
      webp: asset('assets/badges/top-producer-2027-badge-anim-256.webp')
    }
  };

  var ASSIGNMENTS = [
    {
      match: ['U6gIZHfhfvzyi5I', 'realtorlilia1@gmail.com', 'lilia-amador'],
      badges: ['founder-realtor']
    }
  ];

  function key(value) {
    return String(value == null ? '' : value).trim().toLowerCase();
  }

  function forAgent(agent) {
    agent = agent || {};
    var keys = {};
    [agent.id, agent.email, agent.slug].forEach(function (value) {
      var k = key(value);
      if (k) keys[k] = true;
    });
    var seen = {};
    var out = [];
    ASSIGNMENTS.forEach(function (row) {
      if (!row) return;
      var hit = (row.match || []).some(function (value) { return keys[key(value)]; });
      if (!hit) return;
      (row.badges || []).forEach(function (id) {
        if (seen[id] || !TYPES[id]) return;
        seen[id] = true;
        out.push({ id: id, label: TYPES[id].label, png: TYPES[id].png, webp: TYPES[id].webp });
      });
    });
    return out;
  }

  function markup(badges, escape) {
    var h = escape || function (s) { return String(s == null ? '' : s); };
    if (!badges || !badges.length) return '';
    var items = badges.map(function (b) {
      var img = '<img src="' + h(b.png) + '" alt="' + h(b.label) + '">';
      if (b.webp) img = '<picture><source srcset="' + h(b.webp) + '" type="image/webp">' + img + '</picture>';
      return '<span class="agent-badge" title="' + h(b.label) + '">' + img + '</span>';
    }).join('');
    return '<span class="agent-badges">' + items + '</span>';
  }

  return { types: TYPES, assignments: ASSIGNMENTS, forAgent: forAgent, markup: markup };
});
