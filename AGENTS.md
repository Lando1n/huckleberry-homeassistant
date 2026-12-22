# Agent guidelines

This repository is a Home Assistant custom integration over `huckleberry-api`. It is Lando1n's fork of `Woyken/huckleberry-homeassistant`, extended and maintained separately. Keep Firebase access and Huckleberry operations in that library; this repository should contain only Home Assistant adaptation.

## Hard rules

- Never guess values from the Huckleberry app or Firebase schema. Before adding or changing keys, enum or state values, modes, units, or options, verify them against `huckleberry-api` types or implementation.
- Keep the Home Assistant model minimal. Add only required entities, states, options, and attributes; do not expose convenience or speculative extras.
- Use precise types wherever possible. Prefer existing `huckleberry-api` and Home Assistant types over `Any`, untyped dictionaries, or duplicate local types.
- Keep platform entry points such as `sensor.py`, `switch.py`, and `calendar.py` limited to entity setup. Put entity behavior in `features/` or shared integration modules.
- Keep `custom_components/huckleberry/manifest.json` and `pyproject.toml` synchronized when changing dependencies.
- Run Python tools through `uv`, including tests, linting, and type checks.
- Follow `RELEASE.md` when preparing and publishing a release.
- Apply the `unslop` skill to PR titles and descriptions.
- Work in branches with one task per PR. The assisting agent merges after the required checks pass (see CI below), unless the user says otherwise for a specific change.
- Ask the user before making a decision that has real alternatives or trade-offs. Small implementation details inside an approved design do not need a consultation round.

## Repository map

| Path | What lives there |
| --- | --- |
| `custom_components/huckleberry/__init__.py` | Setup, services, coordinator, child loading, frontend card serving, legacy helpers. Large by history; new behavior belongs in `features/` unless it is setup wiring. |
| `custom_components/huckleberry/config_flow.py` | Email/password config flow. No reauth flow exists yet. |
| `custom_components/huckleberry/entity.py` | `HuckleberryBaseEntity`: device info per child, availability from coordinator data. |
| `custom_components/huckleberry/models.py` | Child profile and runtime state dataclasses. |
| `custom_components/huckleberry/features/` | One module per tracker (sleep, nursing, bottle, diaper, potty, growth, medication, temperature via health, pumping, solids, activity, sweetspot, child profiles, calendar events) plus `history.py` (websocket history rows). Entity behavior goes here. |
| `custom_components/huckleberry/calendar.py` | Calendar entity; event builders live in `features/calendar_events.py`. |
| `custom_components/huckleberry/frontend/huckleberry-cards.js` | All five Lovelace cards in one bundle: nursing, bottle, diaper, growth, history. |
| `tests/` | pytest suite on pytest-homeassistant-custom-component. `conftest.py` builds the mock API. |
| `tests-js/cards.test.cjs` | jsdom harness for the cards. Run with `npm run test:cards`. |
| `docs/` | Per-card pages and automation examples. Screenshots in `docs/images/`, generated from the shipped JavaScript. |
| `.github/workflows/` | CI and beta release. See the release-ci skill. |
| `.agents/skills/` | Skills for future agent sessions. Start from the index at the bottom of this file. |

## How the integration works

1. `async_setup` registers two things once per process: serving of the card bundle, and the `huckleberry/history` websocket command.
2. `async_setup_entry` authenticates with email/password through `huckleberry-api`, then loads children with `_async_load_children`: every `childList` reference on the user document plus every `hbChilds` key (children shared into the account), deduplicated by child ID. `lastChild` is not used.
3. Orphaned child devices/entities from previous setups are pruned against the loaded child list.
4. `HuckleberryDataUpdateCoordinator` holds a `HuckleberryChildState` per child and subscribes to realtime listeners for sleep, feed, health, diaper, pump, activity, and the child document itself. A 60-second refresh only keeps the auth session alive.
5. Switch, sensor, and calendar platforms are forwarded. Platform files only build entities from `features/` builders.
6. Every service takes a child `device_id`. Handlers resolve it to a child UID through the device registry identifiers under this domain. There is no target-by-child-ID service surface.
7. The history card does not call services. It calls the `huckleberry/history` websocket command, implemented in `features/history.py` on top of the library `list_*` methods, returning formatted columns and rows (newest first). The handler must carry `@websocket_api.async_response` or HA will call it without awaiting and the client hangs.

## Frontend cards

All four cards live in one bundle served at `/huckleberry-cards.js` and registered with the frontend under a versioned URL (`?v=<manifest version>`), so updates actually reach browsers and the companion app. Serving and module registration retry independently on every entry setup until each succeeds, because neither `hass.http` nor the frontend registry is guaranteed to exist on first run. `hassfest` requires the `http` after-dependency in the manifest for this; do not add a `frontend` *dependency*, the test environment has no `hass_frontend` package and that breaks every test.

Card patterns to reuse:

- Cards render edge to edge with no child-name heading. The former `show_title` option was removed; do not re-add a title heading without user confirmation.
- `device_id` is the primary config. Nursing additionally derives switch and nursing-sensor entities from the device registry by unique-ID suffix, with explicit entity overrides.
- Nursing: orange summary tile sliding out to stat tiles per side with live elapsed time. Elapsed prefers the nursing sensor `current_start`; a persisted per-side local start in `localStorage` is the fallback and survives app reloads. Play behavior is state-aware: start, switch side, or resume. Pause-looking button actually completes the session (open validation item, see below). Summary line reflects the live session when one is running, otherwise the last completed feed.
- Bottle: orange summary tile sliding out to the bottle panel. Card-level `bottle_units` config (default oz), stepper amounts (1 oz / 10 ml), Breast Milk default selected and listed first, Submit button.
- Diaper: yellow summary tile (last diaper from the diaper sensor) sliding out to icon mode buttons (droplet outline, traced poo silhouette, both), When override, size circle icons, and colour swatches. Submit button.
- Growth: green summary tile (last measurement from the growth sensor) sliding out to weight/height/head steppers. Units are card config (`units`, metric default). Values round to two decimals on submit. At least one measurement required; empty fields omitted.
- History: blue summary tile sliding out to silhouette icon tabs and tables with a configurable fixed row count (`rows`, default 5) padded with blank rows. `always_expanded: true` keeps the panel open. Ranges 7 days (feeding/diaper) and 30 days (growth) server-side. Read-only for now; see the library spike below.
- Growth measurements display at two decimal places everywhere on cards (history rows server-side, growth steppers and submitted values client-side).

## Library boundary and the delete spike

History deletion is intentionally not implemented here. `huckleberry-api` today can read histories but has no delete operation, and Firebase access belongs in the library. Issue #10 in this repo tracks the spike: how entries are stored (standalone documents versus batched multi-entry containers), surfacing entry identity from `list_*`, and updating prefs summaries after deletion. Distribution of library changes (fork as submodule bundled into the zip, pip requirement, or monorepo) is undecided there. Do not work around this with direct Firestore calls in this repo.

## Development workflow

Python (always through `uv`):

```sh
uv sync --locked --dev
uv run ruff check .
uv run ty check
uv run pytest -q
uv run towncrier check --compare-with origin/main
```

Cards (Node 22, jsdom):

```sh
npm ci
npm run test:cards
```

The harness in `tests-js/cards.test.cjs` drives the real bundle in jsdom with a mock `hass`. Its `tick()` helper waits 10 ms regardless of arguments; for timing checks use explicit `setTimeout` sleeps. New card behavior needs new harness checks in the same style.

Screenshots in `docs/images/` are generated by rendering the shipped bundle in headless Chrome with a mock `hass` (Puppeteer). The throwaway harness scripts live outside the repo; recreate the pattern from the `huckleberry-cards` skill if needed. Regenerate screenshots whenever card visuals change and embed them in the per-card docs.

## CI, releases, and merging

- One task per PR. The assisting agent opens the PR and merges it once the required checks pass, unless the user directs otherwise.
- Required checks: 🧹 Ruff, 🔎 Ty, 📝 Changelog fragment, 🧪 Tests (Ruff, card tests, pytest), 🔍 hassfest, 🏪 HACS.
- Every third-party action is pinned to a full commit SHA with the version as a trailing comment. Dependabot bumps SHA and comment together. `astral-sh/setup-uv` has no floating major tags beyond v7; pin release SHAs.
- Runners: `ubuntu-slim` for pure-Python jobs. Docker-based actions (HACS, hassfest) and the beta release (shells out to `gh`) stay on `ubuntu-latest`.
- Job display names carry an emoji prefix matching the job's purpose.
- The beta release publishes prereleases on pushes to `main` that touch shipped content (`custom_components/**`, `changelog.d/**`, `pyproject.toml`, `uv.lock`, the release workflow itself). There is no manual dispatch. Beta versions roll the patch of the latest stable tag; with no stable tag, the `pyproject.toml` version is the base. Never let it produce `v.1-beta` style tags again: `.9` sorted above `.11`.
- Full gate before merging anything: ruff, ty, pytest, card tests, towncrier check, hassfest and HACS in CI.
- Dependabot (github-actions and uv, weekly) opens update PRs; the maintainer merges them manually after required checks pass. There is no auto-merge workflow; do not add one back without confirming supply-chain risk appetite first.

## Line endings and editing hazards

Several long-lived files use CRLF (`README.md`, `hacs.json` history aside, `hacs.yml`, `hassfest.yml`, `tests.yaml`, parts of the integration and tests). Preserve each file's existing endings; prefer byte-aware targeted edits over whole-file rewrites. New files can be LF.

## Testing notes

- `tests/conftest.py` builds the mock API (`_build_mock_api`). Later assignments in that function WIN over earlier ones; put new mock methods after or edit the existing assignment, not before. Single, multiple, and shared `hbChilds` fixtures exist.
- `hass_ws_client()` returns a coroutine to await in this PHCC version; it is not an async context manager. Awaiting `receive_json()` on an unregistered command hangs forever, so register commands in `async_setup` and give websocket tests `--timeout`.
- `hass_client()` needs the HTTP component set up first in tests (production bootstrap does this before entries).
- Device registry in HA 2026.10: use `dr.async_entries_for_config_entry`, there is no `.devices` attribute anymore.
- HA 2026.10 replaced voluptuous with probatio. This codebase aliases `import probatio as vol` in integration and tests. `hacs.json` requires Home Assistant 2026.10.0, the first release with probatio 0.13.0.
- Follow `RELEASE.md` when preparing and publishing a stable release. Towncrier fragments live in `changelog.d/`; types are `breaking`, `feature`, `fix`, `misc` (misc with `# Skip changelog` for non-user-facing changes).

## Open validation items

Basic card validation found UX issues that are documented but not yet fixed. Do not fix them silently as part of unrelated work; confirm scope with the user first.

- TC-01: nursing tile pause icon completes and saves the session instead of pausing.
- TC-02: after switching sides, elapsed shows session total rather than time on the new side (sensor start is preferred over the per-side local start).
- TC-03: a paused session's elapsed clock keeps counting wall-clock time.
- TC-04: diaper card collapsed state has no visible prompt that the icons are tappable.
- TC-05: bottle amount is prefilled (4 oz / 120 ml), inviting accidental mislogs.

## Skills

Load these on demand; each file is self-contained.

- `.agents/skills/huckleberry-cards/SKILL.md` — building and changing the four Lovelace cards: bundle anatomy, registration, config patterns, harness checks, screenshots, per-card docs.
- `.agents/skills/ha-integration-dev/SKILL.md` — integration development in this repo: coordinator, entities, services, websocket commands, PHCC testing patterns, hassfest constraints.
- `.agents/skills/release-ci/SKILL.md` — workflows, SHA pinning, Dependabot, beta versioning, required checks before merge.
- `.agents/skills/library-boundary/SKILL.md` — working against `huckleberry-api` without guessing: verifying schema, storage models, the delete spike (#10), and distribution options.
- `.agents/skills/unslop/SKILL.md` — writing style for PR text and docs. Must always apply.
