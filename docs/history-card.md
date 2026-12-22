# Huckleberry History card

The history card is registered automatically when the integration loads, so it appears in the card picker as **Huckleberry History**. If it does not appear, add `/huckleberry-cards.js` as a Lovelace resource of type JavaScript module.

![Huckleberry History card, feeding tab](images/history-card-feeding.png)

![Huckleberry History card, diaper tab](images/history-card-diaper.png)

Collapsed, the card is a blue summary tile showing the selected history type and range. Tap it and the panel slides out underneath with icon tabs for feeding history (last 7 days, bottle and breast entries with durations), diaper history (last 7 days, with size and colour), and growth history (last 30 days, with weight, height, and head circumference). The `rows` setting fixes how many entry rows the table shows (default 5). When fewer entries exist than the configured rows, blank rows keep the table the same height. Set `always_expanded: true` to keep the panel open with no collapse toggle. Point `device_id` at the child device, or pick it in the visual editor when you add the card. No YAML is required.

The card is read-only for now: entries cannot be deleted from it yet. Deletion needs delete operations in the `huckleberry-api` library first, tracked in issue #10.

```yaml
type: custom:huckleberry-history-card
device_id: "your_child_device_id"
rows: 5
always_expanded: false
```
