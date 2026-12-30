# Release Notes

Agent Hub keeps every release in `releases.js`. Adding a release is one edit to that file.

## Add A Release

1. Copy the newest object in `window.HUB_RELEASES` and paste the copy at the top of the list.
2. Set `version`, `date`, and `title`.
3. Replace `features` and `minor` with the new items.
4. Leave `popup: true` when agents should see the notes the first time they open Home after the release.
5. Set `popup: false` when the release should appear under Release Notes and stay off Home.
6. Bump the cache versions for `releases.js`, `release-notes.js`, `release-notes.css`, `app.js`, and the service worker cache.

## Feature Format

The default item is a short title and one or two plain sentences. Say what the change does and where to find it.

Add `image` and `imageAlt` only for a new tool or a major improvement. Leave every other item as text. A text-only release uses the stacked layout and does not show an empty image area.

An optional `action` adds a button. Use the same address the matching tool tile uses. For Connections, set `open: 'connections'`.

Use only brand assets or screenshots with fictional sample data.

## What Agents See

The first time a signed-in agent opens Home after a release with `popup` left on, Agent Hub shows that release once. Closing the panel keeps it closed until the next popup release. The choice is stored per agent on the device and stays after sign-out.

Release Notes in the profile menu opens the notes and lists past releases.

The panel stays closed on the sign-in screen, and it does not open over a deep link such as `?open=connections` or another Hub route. It opens on Home.
