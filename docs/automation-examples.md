# Automation examples

See `automation_examples.yaml` for complete examples.

### Bedtime Notification
```yaml
automation:
  - alias: "Baby Sleep Started"
    trigger:
      - platform: state
        entity_id: sensor.baby_name_sleep
        to: "sleeping"
    action:
      - service: notify.mobile_app
        data:
          message: "Baby started sleeping"
```

### Feeding Timer Alert
```yaml
automation:
  - alias: "Nursing Duration Alert"
    trigger:
      - platform: state
        entity_id: sensor.baby_name_nursing
        to: "nursing"
        for:
          minutes: 20
    action:
      - service: notify.mobile_app
        data:
          message: "Baby has been nursing for 20 minutes"
```

### Log Bottle Feeding
```yaml
automation:
  - alias: "Log Bottle at Scheduled Time"
    trigger:
      - platform: time
        at: "09:00:00"
    action:
      - service: huckleberry.log_bottle
        target:
          device_id: YOUR_DEVICE_ID  # Select your child's device
        data:
          amount: 120.0
          bottle_type: Formula
          units: ml
```

Set `start_time` to log a feeding that happened earlier instead of now.

### Log Solid Food Meal
```yaml
automation:
  - alias: "Log Lunch Solids"
    trigger:
      - platform: time
        at: "12:30:00"
    action:
      - service: huckleberry.log_solids
        target:
          device_id: YOUR_DEVICE_ID
        data:
          foods:
            - Banana
            - Yogurt
          notes: Lunch
          reaction: LOVED
```

### Log Pumping Session
```yaml
automation:
  - alias: "Log Morning Pump"
    trigger:
      - platform: time
        at: "08:00:00"
    action:
      - service: huckleberry.log_pump
        target:
          device_id: YOUR_DEVICE_ID
        data:
          total_amount: 150.0
          duration: 15
          duration_unit: minutes
          units: ml
```

### Log Activity Session
```yaml
automation:
  - alias: "Log Tummy Time"
    trigger:
      - platform: time
        at: "10:30:00"
    action:
      - service: huckleberry.log_activity
        target:
          device_id: YOUR_DEVICE_ID
        data:
          mode: tummyTime
          duration: 300
          notes: Morning play mat session
```

### Log a Nap After the Fact
```yaml
automation:
  - alias: "Log Nap From Helpers"
    trigger:
      - platform: state
        entity_id: input_button.log_nap
    action:
      - service: huckleberry.log_sleep
        target:
          device_id: YOUR_DEVICE_ID
        data:
          start_time: "{{ states('input_datetime.nap_start') }}"
          end_time: "{{ states('input_datetime.nap_end') }}"
          notes: Daycare
```
