# Dashboard cards

The integration ships two Lovelace cards. They are registered automatically when the integration loads, so they appear in the card picker as **Huckleberry Feeding** and **Huckleberry Diaper**. If they do not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

The feeding card toggles nursing on the left or right breast using that child's nursing switches, and logs a bottle feed with amount, type, and units. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required. The nursing switches are found from the device automatically. Set them explicitly with `left_entity` and `right_entity` only if the automatic lookup picks the wrong entities.

The diaper card logs a pee, poo, or both diaper. Choose the type, then the size (little, medium, or big). Colour applies to poo and both, and is disabled for pee. Submit calls the matching `log_diaper_*` service for the configured child device.

```yaml
type: custom:huckleberry-feeding-card
device_id: "your_child_device_id"
```

```yaml
type: custom:huckleberry-diaper-card
device_id: "your_child_device_id"
```
