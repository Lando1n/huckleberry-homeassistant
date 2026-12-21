"""History rows for the Lovelace history card, served over websocket."""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta
from typing import Any, Final

import probatio as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from huckleberry_api import HuckleberryAPI
from huckleberry_api.firebase_types import (
    FirebaseBottleFeedIntervalData,
    FirebaseBreastFeedIntervalData,
    FirebaseDiaperData,
    FirebaseFeedIntervalData,
    FirebaseGrowthData,
)

from ..const import DOMAIN
from .calendar_events import _format_duration, _format_number

_LOGGER = logging.getLogger(__name__)

HISTORY_TYPES: Final = ("feeding", "diaper", "growth")
_HISTORY_RANGES: Final = {
    "feeding": timedelta(days=7),
    "diaper": timedelta(days=7),
    "growth": timedelta(days=30),
}
_HISTORY_COLUMNS: Final = {
    "feeding": ["Type", "Details"],
    "diaper": ["Type", "Size · Colour"],
    "growth": ["Weight", "Height", "Head"],
}
_DIAPER_SIZE_LABELS: Final = {0: "Little", 50: "Medium", 100: "Big"}
_WEIGHT_UNIT_LABELS: Final = {"kg": "kg", "lbs.oz": "lb"}
_HEIGHT_UNIT_LABELS: Final = {"cm": "cm", "ft.in": "in"}
_HEAD_UNIT_LABELS: Final = {"hcm": "cm", "hin": "in"}


def _diaper_size_label(quantity: float | None) -> str | None:
    """Return the app size label for a stored diaper quantity value."""
    if quantity is None:
        return None
    return _DIAPER_SIZE_LABELS.get(int(quantity), _format_number(float(quantity)))


def _feeding_row(interval: FirebaseFeedIntervalData) -> tuple[float, list[str]]:
    """Format one feed interval as type and detail cells."""
    if isinstance(interval, FirebaseBreastFeedIntervalData):
        left = float(interval.leftDuration or 0)
        right = float(interval.rightDuration or 0)
        if left > 0 and right > 0:
            type_label = "Breast L+R"
        elif left > 0:
            type_label = "Breast L"
        elif right > 0:
            type_label = "Breast R"
        elif interval.lastSide == "left":
            type_label = "Breast L"
        elif interval.lastSide == "right":
            type_label = "Breast R"
        else:
            type_label = "Breast"
        return float(interval.start), [type_label, _format_duration(left + right)]
    if isinstance(interval, FirebaseBottleFeedIntervalData):
        details = interval.bottleType
        if interval.amount is not None:
            details = f"{_format_number(float(interval.amount))} {interval.units} · {details}"
        return float(interval.start), ["Bottle", details]
    foods = getattr(interval, "foods", None) or {}
    names = [
        getattr(entry, "created_name", None) or getattr(entry, "name", "") or key
        for key, entry in foods.items()
    ]
    details = ", ".join(names[:3])
    if len(names) > 3:
        details += f" +{len(names) - 3} more"
    return float(interval.start), ["Solids", details or "—"]


def _diaper_row(interval: FirebaseDiaperData) -> tuple[float, list[str]]:
    """Format one diaper entry as type and detail cells."""
    type_label = interval.mode.title()
    if interval.isPotty:
        type_label = f"Potty {type_label}" if interval.mode != "dry" else "Potty"
    parts: list[str] = []
    quantity = interval.quantity
    if interval.mode in ("pee", "both") and quantity is not None:
        size = _diaper_size_label(quantity.pee)
        if size is not None:
            parts.append(size)
    if interval.mode in ("poo", "both") and quantity is not None:
        size = _diaper_size_label(quantity.poo)
        if size is not None and size not in parts:
            parts.append(size)
    if interval.color:
        parts.append(interval.color.title())
    return float(interval.start), [type_label, " · ".join(parts) or "—"]


def _measurement(value: float | None, unit: str | None, labels: dict[str, str]) -> str:
    """Format one growth measurement with its display unit, rounded to 2 decimals."""
    if value is None:
        return "—"
    label = labels.get(unit or "", unit or "")
    return f"{float(value):.2f} {label}".strip()


def _imperial_weight(value: float | None) -> str:
    """Format a decimal-pound weight as pounds and ounces."""
    if value is None:
        return "—"
    pounds, ounces = divmod(round(float(value) * 16), 16)
    return f"{pounds} lb {ounces} oz"


def _growth_row(entry: FirebaseGrowthData) -> tuple[float, list[str]]:
    """Format one growth entry as weight, height, and head cells."""
    weight = (
        _imperial_weight(entry.weight)
        if entry.weightUnits == "lbs.oz"
        else _measurement(entry.weight, entry.weightUnits, _WEIGHT_UNIT_LABELS)
    )
    return float(entry.start), [
        weight,
        _measurement(entry.height, entry.heightUnits, _HEIGHT_UNIT_LABELS),
        _measurement(entry.head, entry.headUnits, _HEAD_UNIT_LABELS),
    ]


async def async_get_history_rows(
    api: HuckleberryAPI,
    child_uid: str,
    history_type: str,
) -> dict[str, object]:
    """Fetch and format history rows for one card tab, newest first."""
    end_time = datetime.now(UTC)
    start_time = end_time - _HISTORY_RANGES[history_type]

    formatted: list[tuple[float, list[str]]]
    if history_type == "feeding":
        intervals = await api.list_feed_intervals(child_uid, start_time, end_time)
        formatted = [_feeding_row(interval) for interval in intervals]
    elif history_type == "diaper":
        intervals = await api.list_diaper_intervals(child_uid, start_time, end_time)
        formatted = [_diaper_row(interval) for interval in intervals]
    else:
        entries = await api.list_health_entries(child_uid, start_time, end_time)
        formatted = [
            _growth_row(entry)
            for entry in entries
            if isinstance(entry, FirebaseGrowthData)
        ]

    formatted.sort(key=lambda row: row[0], reverse=True)
    return {
        "columns": _HISTORY_COLUMNS[history_type],
        "rows": [
            {"start_ms": int(start * 1000), "cells": cells}
            for start, cells in formatted
        ],
    }


@websocket_api.websocket_command(
    {
        vol.Required("type"): "huckleberry/history",
        vol.Required("device_id"): str,
        vol.Required("history_type"): vol.In(HISTORY_TYPES),
    }
)
@websocket_api.async_response
async def _async_history_command(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return formatted history rows for a child device."""
    device_id = str(msg["device_id"])
    device = dr.async_get(hass).async_get(device_id)
    if device is None:
        connection.send_error(msg["id"], "not_found", "Device not found")
        return

    child_uid = next(
        (
            value
            for domain, value in device.identifiers
            if domain == DOMAIN
        ),
        None,
    )
    entry_data = hass.data.get(DOMAIN, {}).get(device.config_entry_id)
    if child_uid is None or entry_data is None:
        connection.send_error(msg["id"], "not_loaded", "Huckleberry device not loaded")
        return

    try:
        result = await async_get_history_rows(
            entry_data["api"], child_uid, str(msg["history_type"])
        )
    except Exception as err:
        _LOGGER.exception("Failed to load %s history", msg["history_type"])
        connection.send_error(msg["id"], "history_failed", str(err))
        return
    connection.send_result(msg["id"], result)


@callback
def async_register_history_api(hass: HomeAssistant) -> None:
    """Register the history websocket command once per process."""
    websocket_api.async_register_command(hass, _async_history_command)
