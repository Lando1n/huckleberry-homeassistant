# Huckleberry Nursing card

The nursing card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry Nursing**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry Nursing card, collapsed](images/nursing-card.png)

![Huckleberry Nursing card, expanded](images/nursing-card-open.png)

Collapsed, the card is an orange summary tile. It shows the live session while one is running (active side and elapsed time), a paused session, or the last completed feed with per-side durations and an asterisk on the side used last. Tap the tile and the per-side stat tiles slide out underneath: play starts nursing on that side, play on the other side switches sides directly, play while paused resumes, and the pause button completes and saves the session. Elapsed times come from the nursing sensor, with a persisted local start as fallback. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required. The nursing switches and sensor are found from the device automatically. Set them explicitly with `left_entity`, `right_entity`, and `nursing_entity` only if the automatic lookup picks the wrong entities.

This card replaces the breastfeeding half of the former combined feeding card. Dashboards using `custom:huckleberry-feeding-card` should switch to this card plus the bottle card.

```yaml
type: custom:huckleberry-nursing-card
device_id: "your_child_device_id"
```
