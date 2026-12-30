# Recovered source archive

This folder contains historical files recovered from this repository's Git history. These are archival copies only; they are not referenced by the active extension manifest and do not replace active files.

## Recovered files

- `dateNowFix.js` — recovered experimental Date.now owner script.
- `dateNowSwipeState.js` — recovered swipe-state script.
- `dateNowDisabled-before-Dec20-delete.js` — version before the Dec 20, 2026 deletion.
- `chickenSwipeFreeze-before-Dec20-delete.js` — version before the Dec 20, 2026 deletion.
- `chickenFreezeTest-before-Dec20-delete.js` — version before the Dec 20, 2026 deletion.
- `background-install-handler.disabled.js` — historical install handler. Kept disabled because it opens an external payment URL on install/update; do not add it to the active manifest without reviewing it.

Some files also remain in the active repository root because they were later restored there. This archive preserves separate historical copies where recovered.

## Recovery limitation

The Git history contains a large 6.87 MB deleted `pageScript.js` in the separate `chicken` repository. It was retrieved, but GitHub's upload connection failed when attempting to copy it into the archive. The existing smaller recovered version is archived in that repository. No original active source files were overwritten.
