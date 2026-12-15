# Dashboard cards

The integration ships two Lovelace cards. They are registered automatically when the integration loads, so they appear in the card picker as **Huckleberry Feeding** and **Huckleberry Diaper**. If they do not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

Both cards take a `show_title` option (default true) that hides the child name heading when set to false.

The feeding card has three round buttons: **Left** and **Right** toggle nursing on that side using the child's nursing switches, lit while that side is active. **Bottle** opens a panel for logging a bottle feed with amount, a Breast Milk or Formula radio, and ml or oz units. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required. The nursing switches are found from the device automatically. Set them explicitly with `left_entity` and `right_entity` only if the automatic lookup picks the wrong entities.

The diaper card starts with three icon buttons for pee, poo, and both. Tapping one opens a panel with size (small, medium, and large circle icons) and, for poo and both, colour swatches. Submit calls the matching `log_diaper_*` service for the configured child device.

```yaml
type: custom:huckleberry-feeding-card
device_id: "your_child_device_id"
```

```yaml
type: custom:huckleberry-diaper-card
device_id: "your_child_device_id"
```
