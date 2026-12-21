# Huckleberry Bottle card

The bottle card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Bottle**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Bottle card, collapsed](images/bottle-card.png)

![Huckleberry Bottle card, expanded](images/bottle-card-open.png)

Collapsed, the card is an orange summary tile showing when the last bottle was given and how much. Tap the tile and the logging panel slides out underneath: amount with plus and minus steppers (1 oz or 10 ml per tap, following the card's `bottle_units` setting, oz by default), a Breast Milk or Formula type radio, and a Submit button. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required.

This card replaces the bottle half of the former combined feeding card. Dashboards using `custom:huckleberry-feeding-card` should switch to this card plus the nursing card.

```yaml
type: custom:huckleberry-bottle-card
device_id: "your_child_device_id"
bottle_units: oz
```
