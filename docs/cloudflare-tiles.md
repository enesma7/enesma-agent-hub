# Tile data on a Cloudflare Worker

Not implemented. This is only whether it would help.

The slow part of a first visit is not the size of the tile JSON. `hubPrivate` is a small POST to Google Apps Script, and Apps Script often spends one to three seconds waking up. The pictures are already on GitHub Pages’ CDN. This change keeps the last tile list on the device and serves smaller image files, so a return visit does not wait on that wake-up.

A free Cloudflare Worker in front of the same API would help the empty-cache case:

- The Worker would accept the same session token the Hub already uses.
- It would read a per-agent tile snapshot from Workers KV. Apps Script would write that snapshot when an admin changes tiles, not on every page view.
- The browser would GET the snapshot from the edge instead of waiting for Apps Script. The token check can be cached in KV for a few minutes, keyed by a hash of the token, with a short TTL.
- KV would hold tile names and image paths only. It would not hold passwords, files, or the policies HTML.
- The free tier (100,000 requests a day) is enough for the brokerage. Images stay on `agent.enesmarealty.com`; the Worker is not an image CDN.
- DNS for the Hub would stay on GitHub Pages. Only a new hostname, such as `tiles.enesmarealty.com`, would point at the Worker.

Until that exists, the device copy is the instant path, and it is deleted on sign-out.
