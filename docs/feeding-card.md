# Huckleberry Feeding card

The feeding card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Feeding**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Feeding card](images/feeding-card.png)

![Huckleberry Feeding card with the bottle panel open](images/feeding-card-bottle.png)

The card takes a `show_title` option (default true) that hides the child name heading when set to false.

The feeding card has three round buttons: **Left** and **Right** toggle nursing on that side using the child's nursing switches, lit while that side is active. **Bottle** opens a panel for logging a bottle feed with amount, a Breast Milk or Formula radio, and ml or oz units. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required. The nursing switches are found from the device automatically. Set them explicitly with `left_entity` and `right_entity` only if the automatic lookup picks the wrong entities.

```yaml
type: custom:huckleberry-feeding-card
device_id: "your_child_device_id"
```
