/* Agent profile badges. The photo file is never modified.
   The Hub draws these as a separate overlay on the avatar.

   Badges come from the publicAgents feed (agent.badges, an array of slugs).
   A slug uses assets/badges/<slug>-badge-256.png and
   assets/badges/<slug>-badge-anim-256.webp. Adding a badge is those two files
   plus the slug on the feed. A broken image is hidden.

   ASSIGNMENTS is used only when the feed did not send badges[] (the request
   failed or an older payload). An empty badges array from the feed means
   that agent has no badges.
*/
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HubBadges = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var ASSET_V = '2';
  var LABELS = {
    'founder-realtor': 'Founder Realtor',
    'top-producer-2027': '2027 Top Producer'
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
  function slugOk(slug) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  }
  function labelFor(slug) {
    if (LABELS[slug]) return LABELS[slug];
    return slug.split('-').map(function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
  }
  function badgeBySlug(slug) {
    var id = key(slug);
    if (!slugOk(id)) return null;
    return {
      id: id,
      label: labelFor(id),
      png: 'assets/badges/' + id + '-badge-256.png?v=' + ASSET_V,
      webp: 'assets/badges/' + id + '-badge-anim-256.webp?v=' + ASSET_V
    };
  }
  function uniqueBadges(list) {
    var seen = {};
    var out = [];
    (list || []).forEach(function (slug) {
      var badge = badgeBySlug(slug);
      if (!badge || seen[badge.id]) return;
      seen[badge.id] = true;
      out.push(badge);
    });
    return out;
  }
  function fromAssignments(agent) {
    var keys = {};
    [agent.id, agent.email, agent.slug].forEach(function (value) {
      var k = key(value);
      if (k) keys[k] = true;
    });
    var slugs = [];
    ASSIGNMENTS.forEach(function (row) {
      if (!row) return;
      var hit = (row.match || []).some(function (value) { return keys[key(value)]; });
      if (!hit) return;
      (row.badges || []).forEach(function (slug) { slugs.push(slug); });
    });
    return uniqueBadges(slugs);
  }
  function forAgent(agent) {
    agent = agent || {};
    if (Array.isArray(agent.badges)) return uniqueBadges(agent.badges);
    return fromAssignments(agent);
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
  function watch(root) {
    var scope = root && root.querySelectorAll ? root : (typeof document !== 'undefined' ? document : null);
    if (!scope) return;
    Array.prototype.forEach.call(scope.querySelectorAll('.agent-badge img'), function (img) {
      function hide() {
        var badge = img.closest ? img.closest('.agent-badge') : null;
        if (!badge || !badge.parentNode) return;
        var row = badge.parentNode;
        row.removeChild(badge);
        if (row.classList && row.classList.contains('agent-badges') && !row.children.length && row.parentNode) {
          row.parentNode.removeChild(row);
        }
      }
      img.addEventListener('error', hide);
      if (img.complete && img.naturalWidth === 0) hide();
    });
  }

  return {
    labels: LABELS,
    assignments: ASSIGNMENTS,
    labelFor: labelFor,
    forAgent: forAgent,
    markup: markup,
    watch: watch
  };
});
