# Release Notes

Agent Hub keeps every release in `releases.js`. Adding a release is one edit to that file.

## Add A Release

1. Copy the newest object in `window.HUB_RELEASES` and paste the copy at the top of the list.
2. Set the internal `version`, the visible `heading`, and the `date`.
3. Replace `features` and `minor` with the new items.
4. Leave `popup: true` when agents should see the notes the first time they open Home after the release.
5. Set `popup: false` when the release should appear in Release Notes and stay off Home.
6. Bump the cache versions for `releases.js`, `release-notes.js`, `release-notes.css`, and the service worker cache.

## Feature Format

The default item is a short title and one or two plain sentences. Say what the change does and where to find it.

Add `image` and `imageAlt` only for a new tool or a major improvement. Leave every other item as text. The panel shows one scrolling list, so a text-only release still reads as a complete set of notes.

Use only brand assets or screenshots with fictional sample data.

## What Agents See

The first time a signed-in agent opens Home after a release with `popup` left on, Agent Hub shows Release Notes once. Closing the panel keeps it closed until the next popup release. The choice is stored per agent on the device and stays after sign-out.

Release Notes in the profile menu opens the same scrolling list. Older releases continue below the newest one.

The panel stays closed on the sign-in screen, and it does not open over a deep link such as `?open=connections` or another Hub route. It opens on Home.
