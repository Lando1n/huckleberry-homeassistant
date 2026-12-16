---
name: library-boundary
description: Working against huckleberry-api without guessing the Firebase schema - verifying types, the storage model (standalone vs multi-entry documents, prefs summaries), and the tracked delete spike issue #10. Use before any library-facing change.
---

# The huckleberry-api boundary

## Rule

Firebase access and Huckleberry operations live in `huckleberry-api`. This repo is only the Home Assistant adaptation. Never guess schema values: verify keys, enums, units, and modes against the installed library types (`uv run python` inspection is fine) or the upstream repo `Woyken/py-huckleberry-api`.

Useful local references:

- Installed package and types: `.venv/lib/python3.14/site-packages/huckleberry_api/` (`firebase_types.py` for payloads, `_history.py`, `_feeding.py`, `_diaper.py`, `_health.py`, `_account.py` for behavior).
- Upstream main (may be ahead of the pinned release): fetch via `gh api repos/Woyken/py-huckleberry-api/...` before assuming something does not exist yet.

## Storage model that matters

- Feeding, diaper, and health histories live under `feed/{child}/intervals`, `diaper/{child}/intervals`, and `health/{child}/data`.
- Entries are either standalone documents (document ID is the identity, timestamp-based) or rows inside batched multi-entry container documents (`multi: true`, up to ~256 entries in a `data` map keyed by entry ID). Health rows inside batches omit `_id`; the map key is the only identity.
- The pinned library's `list_*` methods return validated payloads with no document ID attached. Any delete feature must first surface identity (standalone doc ID, or container doc ID + entry key).
- Root documents carry prefs summaries of the latest entry (`lastBottle`, `lastNursing`, `lastDiaper`, `lastPotty`, `lastGrowthEntry`, and others). Feed/health summaries can carry a `multientry_key` pointing at the containing batch document. Deleting the latest entry without rebuilding the summary leaves a ghost in sensors and possibly the app.

## Spike status (issue #10 in this repo)

- Reading history is done: the history card is a read-only viewer over a websocket command using the existing `list_*` methods.
- Deleting is not implemented anywhere: no delete methods exist in the pinned library or upstream `main` as of the last check.
- Proposed library API from scoping: `delete_feed_interval`, `delete_diaper_interval`, `delete_growth_entry`, each locating the row (document or container key), removing it, deleting empty containers, and rebuilding the affected prefs summary when the deleted row was latest.
- Open questions needing app-behavior evidence: what the app does to prefs summaries on delete, and whether it updates batch containers in place. Do not guess these; observe on a test child or keep summaries recomputed-from-remaining-history as the documented behavior.
- Distribution of library changes is undecided (tracked in issue #10): separate fork with a pip requirement, separate fork as a submodule bundled into the release zip at build time, or monorepo. The current recommendation on record is submodule-bundled. Do not silently pick one in unrelated work.

## Working habits

- When a needed library operation is missing, stop at the boundary: surface the gap (issue, scoping note) instead of reaching into Firestore from this repo.
- When behavior must match the app (units, stored shapes, summary fields), cite the exact type or function you verified against in the commit/PR text.
- Pin consistency: `manifest.json` requirement and `pyproject.toml` dependency must match, and `uv.lock` must be regenerated with `uv` after any bump.
