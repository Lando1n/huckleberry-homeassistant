---
name: huckleberry-cards
description: Building or changing the Lovelace cards in custom_components/huckleberry/frontend/huckleberry-cards.js (nursing, bottle, diaper, growth, history). Use for any card UI, config, registration, testing, screenshot, or docs work.
---

# Huckleberry Lovelace cards

## Bundle anatomy

One shipped file registers four custom elements. Keep it that way: one bundle, one static route, one frontend registration.

- `huckleberry-nursing-card` — orange summary tile sliding out to stat tiles per side with live elapsed times.
- `huckleberry-bottle-card` — orange summary tile sliding out to the bottle logging panel.
- `huckleberry-diaper-card` — yellow summary tile sliding out to icon mode buttons (droplet, traced poo silhouette, both) panel with When override, size circle icons, and colour swatches.
- `huckleberry-growth-card` — green summary tile sliding out to weight/height/head steppers.
- `huckleberry-history-card` — blue summary tile sliding out to silhouette icon tabs (bottle, poo, ruler) and static padded tables. `always_expanded: true` keeps it open. Read-only for now.

Registration lives in `custom_components/huckleberry/__init__.py`: `_async_register_frontend_card` serves the file at `/huckleberry-cards.js` and registers `?v=<manifest version>` with the frontend. The two halves retry independently on every entry setup until they succeed, because `hass.http` and the frontend registry are not guaranteed to exist on first run. The manifest declares `after_dependencies: ["http"]` (hassfest requires it). Never add a `frontend` dependency: the PHCC test environment has no `hass_frontend` package and every test then fails in setup.

## Card patterns to reuse

- Config: `device_id` required (device selector filtered to this integration), optional `name`. Cards render edge to edge with no child-name heading.
- Derive entities from the device registry when possible (`hass.entities` entries filtered by device, platform, unique-ID suffix) and offer explicit entity overrides. Feeding derives both nursing switches and the nursing sensor this way.
- Stepped numeric inputs: minus/input/plus rows. Step size comes from card config where units are configurable (bottle units ml 10 / oz 1; growth metric and imperial step tables in code).
- Units that vary per log session belong in card config, not per-submit radios (see `bottle_units` default oz, growth `units` default metric).
- Expanding panels: a mode/toggle button swaps content in place instead of always-visible forms. Success collapses the panel and shows a Home Assistant toast (`hass-notification` event); errors keep it open with an inline message.
- Static table height for history: render exactly the configured row count, padding with blank rows. Height must depend on entry count config, never pixels.
- Icons are inline stroke SVGs in `currentColor`: theme color normally, white when selected. The poo silhouette is traced from the Noto Color Emoji glyph (SIL OFL 1.1, credited in a source comment). Do not reintroduce color emoji glyphs.
- Growth values round to two decimals: history cells server-side, stepper display via `toFixed(2)`, submitted values rounded in `_submit`.
- Elapsed timers: prefer the nursing sensor `current_start`; keep a per-side local start as fallback, persisted in `localStorage` keyed by device and side so app reloads do not reset the clock. Tick via `setInterval` started from both `connectedCallback` and the `hass` setter; clear it in `disconnectedCallback`; update only the elapsed text nodes, never re-render inputs on tick.

## Testing

- Run `npm run test:cards` (installs via `npm ci` from the committed lockfile).
- The harness is `tests-js/cards.test.cjs`: jsdom + mock `hass` recording `callService`/`callWS`. Its `tick()` helper waits 10 ms regardless of arguments; use explicit `setTimeout` sleeps for timing checks.
- Every behavior change needs harness checks in the same style: payload assertions through the recording mock, not just render smoke tests.
- The Tests CI workflow runs Ruff, then card tests, then pytest. A card change that only passes locally is not done.

## Screenshots and docs

- Screenshots are rendered headlessly from the shipped bundle with a mock `hass` (Puppeteer + chrome-headless-shell; on this machine the browser needs extracted system libraries via `LD_LIBRARY_PATH`, see `AGENTS.md` development notes in git history of the scratch setup if it must be rebuilt).
- Regenerate `docs/images/*.png` whenever visuals change and view them before committing. Mock data should use a child name and a live-looking session (active side, elapsed, panel open states).
- Each card has its own doc page (`docs/nursing-card.md`, `docs/bottle-card.md`, `docs/diaper-card.md`, `docs/growth-card.md`, `docs/history-card.md`) embedding its screenshots. The main README Dashboard Cards table links to them. Keep both in sync with behavior changes.

## Pitfalls

- Submitting nursing on the other side via `switch.turn_on` is silently ignored while a session is active, and while paused. Use `huckleberry.switch_nursing_side` and `huckleberry.resume_nursing` services for those paths (card-side logic in `_toggleSide`).
- Stopping a side (switch off) completes and saves the session; it does not pause. The pause-icon affordance is a known open validation item: do not change semantics without user confirmation.
- Re-rendering on every `hass` update must preserve in-progress input values. Capture input values before replacing `innerHTML`, restore after, and guard the restore when the panel is collapsed.
- `window.customCards` entries need `preview: true` and a stub config or the card picker behaves badly.
