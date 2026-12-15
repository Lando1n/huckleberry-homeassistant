"""Test the Lovelace feeding card served by the integration."""

from unittest.mock import patch

from custom_components.huckleberry import FRONTEND_CARD_URL_PATH
from custom_components.huckleberry.const import DOMAIN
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
    assert "huckleberry-feeding-card" in content
    assert "huckleberry-diaper-card" in content
    assert "customElements.define" in content
