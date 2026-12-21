"""Test the Lovelace feeding card served by the integration."""

from unittest.mock import patch

from custom_components.huckleberry import (
    FRONTEND_CARD_URL,
    FRONTEND_CARD_URL_PATH,
    _async_register_frontend_card,
)
from custom_components.huckleberry.const import DOMAIN
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, UrlManager
from homeassistant.const import CONF_EMAIL, CONF_PASSWORD
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import MockConfigEntry


async def test_feeding_card_is_served(
    hass: HomeAssistant, hass_client, mock_huckleberry_api
):
    """The feeding card JavaScript is served after the entry loads."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_EMAIL: "test@example.com", CONF_PASSWORD: "test_password"},
    )
    entry.add_to_hass(hass)

    # Production bootstrap loads the HTTP component before config entries.
    await async_setup_component(hass, "http", {})

    with patch(
        "custom_components.huckleberry.HuckleberryAPI",
        return_value=mock_huckleberry_api,
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

    assert entry.state.value == "loaded"

    client = await hass_client()
    response = await client.get(FRONTEND_CARD_URL_PATH)
    assert response.status == 200
    content = await response.text()
    assert "huckleberry-nursing-card" in content
    assert "huckleberry-bottle-card" in content
    assert "huckleberry-diaper-card" in content
    assert "customElements.define" in content


async def test_card_registration_retries_when_registry_appears_later(
    hass: HomeAssistant, mock_huckleberry_api
):
    """A setup that runs before the frontend registry exists is retried."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_EMAIL: "test@example.com", CONF_PASSWORD: "test_password"},
    )
    entry.add_to_hass(hass)

    await async_setup_component(hass, "http", {})

    with patch(
        "custom_components.huckleberry.HuckleberryAPI",
        return_value=mock_huckleberry_api,
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

    assert entry.state.value == "loaded"
    # The test environment has no frontend component, so the first setup
    # could serve the file but could not register it for autoloading.
    assert DATA_EXTRA_MODULE_URL not in hass.data

    hass.data[DATA_EXTRA_MODULE_URL] = UrlManager(lambda *_args: None, [])
    await _async_register_frontend_card(hass)

    assert FRONTEND_CARD_URL in hass.data[DATA_EXTRA_MODULE_URL].urls
    assert FRONTEND_CARD_URL.startswith(f"{FRONTEND_CARD_URL_PATH}?v=")
