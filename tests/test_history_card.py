"""Test the history websocket command backing the history card."""

from unittest.mock import patch

from custom_components.huckleberry.const import DOMAIN
from homeassistant.const import CONF_EMAIL, CONF_PASSWORD
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from pytest_homeassistant_custom_component.common import MockConfigEntry


async def _setup_entry(hass: HomeAssistant, mock_huckleberry_api) -> MockConfigEntry:
    """Set up the integration and return its config entry."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_EMAIL: "test@example.com", CONF_PASSWORD: "test_password"},
    )
    entry.add_to_hass(hass)
    with patch(
        "custom_components.huckleberry.HuckleberryAPI",
        return_value=mock_huckleberry_api,
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    assert entry.state.value == "loaded"
    return entry


def _device_id(hass: HomeAssistant, entry: MockConfigEntry) -> str:
    """Return the first Huckleberry device id for an entry."""
    device_reg = dr.async_get(hass)
    devices = dr.async_entries_for_config_entry(device_reg, entry.entry_id)
    assert devices
    return devices[0].id


async def _request_history(ws, device_id: str, history_type: str) -> dict:
    """Send a history command and return the success result payload."""
    await ws.send_json(
        {
            "id": 1,
            "type": "huckleberry/history",
            "device_id": device_id,
            "history_type": history_type,
        }
    )
    msg = await ws.receive_json()
    assert msg["success"] is True, msg
    return msg["result"]


async def test_history_feeding_rows(
    hass: HomeAssistant, hass_ws_client, mock_huckleberry_api
):
    """Feeding history returns newest-first formatted bottle and breast rows."""
    entry = await _setup_entry(hass, mock_huckleberry_api)
    device_id = _device_id(hass, entry)

    ws = await hass_ws_client()
    result = await _request_history(ws, device_id, "feeding")
    await ws.close()

    assert result["columns"] == ["Type", "Details"]
    rows = result["rows"]
    assert len(rows) == 2
    assert rows[0]["cells"] == ["Bottle", "120 ml · Formula"]
    assert rows[0]["start_ms"] == 1700000000000
    assert rows[1]["cells"] == ["Breast L+R", "15 min"]
    mock_huckleberry_api.list_feed_intervals.assert_awaited_once()


async def test_history_diaper_rows(
    hass: HomeAssistant, hass_ws_client, mock_huckleberry_api
):
    """Diaper history formats size labels and colour."""
    entry = await _setup_entry(hass, mock_huckleberry_api)
    device_id = _device_id(hass, entry)

    ws = await hass_ws_client()
    result = await _request_history(ws, device_id, "diaper")
    await ws.close()

    assert result["columns"] == ["Type", "Size · Colour"]
    rows = result["rows"]
    assert rows[0]["cells"] == ["Poo", "Medium · Yellow"]
    assert rows[1]["cells"] == ["Pee", "Little"]


async def test_history_growth_rows_filter_other_health_entries(
    hass: HomeAssistant, hass_ws_client, mock_huckleberry_api
):
    """Growth history includes only growth entries, with units attached."""
    entry = await _setup_entry(hass, mock_huckleberry_api)
    device_id = _device_id(hass, entry)

    ws = await hass_ws_client()
    result = await _request_history(ws, device_id, "growth")
    await ws.close()

    assert result["columns"] == ["Weight", "Height", "Head"]
    assert result["rows"] == [
        {"start_ms": 1700000000000, "cells": ["7.50 kg", "68.00 cm", "42.00 cm"]},
        {"start_ms": 1699990000000, "cells": ["12 lb 8 oz", "30.25 in", "18.50 in"]},
    ]


async def test_history_unknown_device_errors(
    hass: HomeAssistant, hass_ws_client, mock_huckleberry_api
):
    """An unknown device id returns a not_found error."""
    await _setup_entry(hass, mock_huckleberry_api)

    ws = await hass_ws_client()
    await ws.send_json(
        {
            "id": 1,
            "type": "huckleberry/history",
            "device_id": "no-such-device",
            "history_type": "feeding",
        }
    )
    msg = await ws.receive_json()
    await ws.close()

    assert msg["success"] is False
    assert msg["error"]["code"] == "not_found"
