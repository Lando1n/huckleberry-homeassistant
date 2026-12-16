---
name: ha-integration-dev
description: Developing the Home Assistant integration in this repo - setup, coordinator, entities, services, websocket commands, config flow, and pytest-homeassistant-custom-component testing. Use for backend integration changes.
---

# HA integration development here

## Shape of the integration

- `__init__.py`: component `async_setup` (frontend card serving, history websocket registration), `async_setup_entry` (auth, child loading, orphan pruning, coordinator, listener setup, platform forwarding, service registration), `async_unload_entry`, coordinator class.
- Child loading (`_async_load_children`): user document `childList` entries plus `hbChilds` keys (shared children), deduplicated by child ID, each resolved through `api.get_child`. A child whose document returns None is skipped with a warning.
- `features/` holds one module per tracker with entity classes and `build_*` functions. `sensor.py`, `switch.py`, `calendar.py` only collect and add entities. Behavior changes go in `features/`, not platform files.
- Entities derive from `HuckleberryBaseEntity` (device per child, availability = coordinator last success and child present in data).
- Services resolve the child from the target device identifiers under this domain. Keep that convention; do not invent child-ID service parameters.

## HA 2026.10 specifics (current floor)

- `hacs.json` requires Home Assistant 2026.10.0. It ships probatio 0.13.0; this codebase aliases `import probatio as vol` everywhere voluptuous used to be.
- Device registry has no `.devices` attribute. Use module helpers such as `dr.async_entries_for_config_entry`.
- `async_setup` present means hassfest requires a config schema: this repo uses `cv.config_entry_only_config_schema(DOMAIN)`.
- Any use of another component (for example `hass.http` for static paths) must be declared in the manifest `dependencies` or `after_dependencies`, or hassfest fails. Prefer `after_dependencies` when the component is normally present anyway.
- Websocket handlers that are `async def` must also carry `@websocket_api.async_response`, or dispatch calls them without awaiting and the client hangs forever. Registration is lazy-safe before the websocket component loads.

## Testing patterns

- Fixtures live in `tests/conftest.py` (`_build_mock_api`). Later mock attribute assignments in that function win; when adding mock methods, edit the existing assignment or place yours last.
- Existing fixtures: single child, multiple children, shared children via `hbChilds`. Mock `list_feed_intervals`, `list_diaper_intervals`, and `list_health_entries` return canned mixed data (growth fixture includes a medication entry to prove filtering).
- `hass_ws_client()` is awaitable in this PHCC version: `ws = await hass_ws_client()`, send/receive JSON, then `await ws.close()`. It is not an async context manager. Give websocket tests `--timeout` while developing; a hang usually means an unregistered command or a missing `@async_response`.
- `hass_client()` HTTP tests need the HTTP component set up before entry setup in tests. Production bootstrap does this first; mirror that order.
- Device lookups in tests: `dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)`, then filter identifiers by domain.
- Known gap: there is no reauth flow. Password changes fail setup until the entry is removed and re-added. Adding reauth is a scoped feature, not a drive-by fix.

## Conventions

- Minimal HA model: no convenience entities, attributes, or options without a user-visible need.
- Precise types from `huckleberry-api` and HA; avoid `Any` outside websocket message dicts (HA convention there).
- Broad `except Exception` at external boundaries keeps a `# noqa: BLE001` with a reason only where Ruff actually fires it; Ruff flagged one such comment as unused in the history websocket handler, so check before copying the pattern.
- Keep `manifest.json` requirements in sync with `pyproject.toml` when dependencies change.
- Several files are CRLF. Preserve per-file line endings with targeted edits.
