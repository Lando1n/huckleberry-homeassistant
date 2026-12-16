# Huckleberry Growth card

The growth card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Growth**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Growth card](images/growth-card.png)

![Huckleberry Growth card with the measurement panel open](images/growth-card-open.png)

The card takes a `show_title` option (default true) that hides the child name heading when set to false.

Tap the ruler button to open the measurement panel. Enter any combination of weight, height, and head circumference (at least one is required) using the plus and minus steppers or by typing, then submit. Measurements are rounded to two decimal places. Amounts left empty are not logged. The `units` card setting chooses metric (kg, cm) or imperial (lb, in) and steps the inputs accordingly: 0.1 kg, 1 cm, and 0.5 cm in metric; 0.5 lb and 0.5 in in imperial. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required.

```yaml
type: custom:huckleberry-growth-card
device_id: "your_child_device_id"
units: metric
```
