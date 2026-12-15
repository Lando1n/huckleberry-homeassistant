# Huckleberry Feeding card

The feeding card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Feeding**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Feeding card](images/feeding-card.png)

![Huckleberry Feeding card with the bottle panel open](images/feeding-card-bottle.png)

The card takes a `show_title` option (default true) that hides the child name heading when set to false.

The feeding card shows one tile per breast side. Each tile shows the side, the elapsed nursing time while that side is active, and a round play/pause button. Play starts nursing on that side; if the other side is live, play switches sides directly, and if the session is paused in the app, play resumes it on that side. Pause completes the session and saves it. The **Log bottle feed** tile underneath opens a panel for logging a bottle feed. Amount adjusts with plus and minus buttons (1 oz or 10 ml per tap, depending on the card's `bottle_units` setting, oz by default), and the milk type is a Breast Milk or Formula radio. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required. The nursing switches and the nursing sensor (used for elapsed time) are found from the device automatically. Set them explicitly with `left_entity`, `right_entity`, and `nursing_entity` only if the automatic lookup picks the wrong entities.

```yaml
type: custom:huckleberry-feeding-card
device_id: "your_child_device_id"
```
