# Huckleberry Growth card

The growth card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Growth**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Growth card](images/growth-card.png)

![Huckleberry Growth card with the measurement panel open](images/growth-card-open.png)

![Huckleberry Growth card with imperial units](images/growth-card-imperial.png)

Collapsed, the card is a green summary tile showing when the last measurement was taken and the weight. Tap it and the measurement panel slides out underneath. Enter any combination of weight, height, and head circumference (at least one is required) using the plus and minus steppers or by typing, then submit. The growth sensor is found from the device automatically; set `growth_entity` only if the automatic lookup picks the wrong entity. Measurements are rounded to two decimal places. Amounts left empty are not logged. The `units` card setting chooses metric (kg, cm) or imperial (lb/in). Metric steps are 0.1 kg, 1 cm, and 0.5 cm. Imperial weight is entered as pounds and ounces (stepping ounces past 15 carries into pounds), and height and head step by 0.5 in. Imperial weights display as pounds and ounces in history. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required.

```yaml
type: custom:huckleberry-growth-card
device_id: "your_child_device_id"
units: metric
```
