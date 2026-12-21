# Huckleberry Diaper card

The diaper card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Diaper**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Diaper card](images/diaper-card.png)

![Huckleberry Diaper card with the poo panel open](images/diaper-card-poo.png)

Collapsed, the card is a yellow summary tile showing when the last diaper was and its type. Tap it and the panel slides out underneath: icon buttons for pee, poo, and both, a When field, size (small, medium, and large circle icons), and, for poo and both, colour swatches. Submit calls the matching `log_diaper_*` service for the configured child device. The When field defaults to the current time; override it to log a diaper from earlier. Future times are rejected by the integration. The diaper sensor is found from the device automatically; set `diaper_entity` only if the automatic lookup picks the wrong entity.

```yaml
type: custom:huckleberry-diaper-card
device_id: "your_child_device_id"
```
