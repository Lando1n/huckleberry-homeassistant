# Huckleberry Diaper card

The diaper card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Diaper**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Diaper card](images/diaper-card.png)

![Huckleberry Diaper card with the poo panel open](images/diaper-card-poo.png)

The card takes a `show_title` option (default true) that hides the child name heading when set to false.

The diaper card starts with three icon buttons for pee, poo, and both. Tapping one opens a panel with size (small, medium, and large circle icons) and, for poo and both, colour swatches. Submit calls the matching `log_diaper_*` service for the configured child device. The When field defaults to the current time; override it to log a diaper from earlier. Future times are rejected by the integration.

```yaml
type: custom:huckleberry-diaper-card
device_id: "your_child_device_id"
```
