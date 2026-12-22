// Huckleberry dashboard cards.
// Feeding card: toggles nursing per side via the nursing switch entities
// and logs bottle feeds via huckleberry.log_bottle.
// Diaper card: logs pee, poo, or both diapers via the log_diaper_* services.
const BOTTLE_TYPES = [
  ["breast_milk", "Breast Milk"],
  ["formula", "Formula"],
];

const playSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>`;
const pauseSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>`;
const bottleSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h6" /><path d="M10 2v3.5c0 .6-.2 1.1-.6 1.5C8.2 8.2 7.5 9.4 7.5 11v8c0 1.7 1.3 3 3 3h3c1.7 0 3-1.3 3-3v-8c0-1.6-.7-2.8-1.9-4-.4-.4-.6-.9-.6-1.5V2" /><path d="M7.5 15h9" /></svg>`;
const diaperSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 4.5h15l-1.2 5.2c1.9 1.1 3 3 3 5.1 0 3-2.4 5.2-5.4 5.2H8.1c-3 0-5.4-2.2-5.4-5.2 0-2.1 1.1-4 3-5.1L4.5 4.5Z" /><path d="M5.2 8h13.6" /><path d="m7.6 12.6c1.3 1.9 2.8 2.8 4.4 2.8s3.1-.9 4.4-2.8" /></svg>`;
const feetSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="8.2" cy="15.5" rx="3" ry="5" transform="rotate(12 8.2 15.5)" /><circle cx="5.6" cy="8.2" r="1.1" /><circle cx="8" cy="6.9" r="1.2" /><circle cx="10.6" cy="7.4" r="1" /><ellipse cx="16.4" cy="16.5" rx="3" ry="5" transform="rotate(12 16.4 16.5)" /><circle cx="13.8" cy="9.2" r="1.1" /><circle cx="16.2" cy="7.9" r="1.2" /><circle cx="18.8" cy="8.4" r="1" /></svg>`;
const alarmSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7" /><path d="M12 9.5v3.5l2.5 2" /><path d="M12 2.5 9.5 5M12 2.5 14.5 5" /></svg>`;

class HuckleberryNursingCard extends HTMLElement {
  static getStubConfig() {
    return {
      device_id: "",
      left_entity: "",
      right_entity: "",
      nursing_entity: "",
    };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_id",
          label: "Child device",
          required: true,
          selector: { device: { integration: "huckleberry" } },
        },
        {
          name: "left_entity",
          label: "Left nursing switch (optional)",
          selector: { entity: { domain: "switch" } },
        },
        {
          name: "right_entity",
          label: "Right nursing switch (optional)",
          selector: { entity: { domain: "switch" } },
        },
        {
          name: "nursing_entity",
          label: "Nursing sensor (optional)",
          selector: { entity: { domain: "sensor" } },
        },
        { name: "name", label: "Name (optional)" },
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._error = "";
    this._expanded = false;
    this._elapsedTimer = null;
    this._localStarts = { left: this._storedStart("left"), right: this._storedStart("right") };
    this._render();
  }

  connectedCallback() {
    this._ensureElapsedTimer();
  }

  disconnectedCallback() {
    if (this._elapsedTimer) {
      clearInterval(this._elapsedTimer);
      this._elapsedTimer = null;
    }
  }

  _ensureElapsedTimer() {
    if (!this._elapsedTimer) {
      this._elapsedTimer = setInterval(() => {
        this.shadowRoot.querySelectorAll("[data-elapsed-side]").forEach((node) => {
          node.textContent = this._elapsedText(node.dataset.elapsedSide);
        });
      }, 1000);
    }
  }

  _storageKey(side) {
    return `huckleberry-nursing:${this._deviceId() || "unknown"}:${side}`;
  }

  _storedStart(side) {
    try {
      const value = window.localStorage.getItem(this._storageKey(side));
      const parsed = value ? parseInt(value, 10) : null;
      return Number.isFinite(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  _storeStart(side, startedAt) {
    try {
      window.localStorage.setItem(this._storageKey(side), String(startedAt));
    } catch {
      // Storage can be unavailable in some webviews; the in-memory
      // start still drives the clock for this page load.
    }
  }

  _clearStoredStart(side) {
    try {
      window.localStorage.removeItem(this._storageKey(side));
    } catch {
      // See _storeStart.
    }
  }

  _loadStoredStarts() {
    for (const side of ["left", "right"]) {
      if (!this._localStarts[side]) {
        this._localStarts[side] = this._storedStart(side);
      }
    }
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
    this._loadStoredStarts();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._ensureElapsedTimer();
    // Remember when each side switched on, as a fallback start time if
    // the nursing sensor or its start attribute is unavailable. Persisted
    // per side so the clock survives the app webview reloading.
    const entities = this._entities();
    for (const side of ["left", "right"]) {
      const state = this._state(entities[side]);
      if (state && state.state === "on") {
        if (!this._localStarts[side]) {
          this._localStarts[side] = this._storedStart(side) ?? Date.now();
          this._storeStart(side, this._localStarts[side]);
        }
      } else {
        this._localStarts[side] = null;
        this._clearStoredStart(side);
      }
    }
    this._render();
  }

  getCardSize() {
    return 4;
  }

  _deviceId() {
    if (this._config.device_id) {
      return this._config.device_id;
    }
    // Fall back to the device of an explicitly configured nursing switch,
    // so picking switches in the visual editor is enough to drive timers.
    const explicit = this._config.left_entity || this._config.right_entity;
    const entry =
      explicit && this._hass && this._hass.entities
        ? this._hass.entities[explicit]
        : null;
    return (entry && entry.device_id) || "";
  }

  _findSwitchEntity(suffix) {
    const deviceId = this._deviceId();
    if (!deviceId || !this._hass || !this._hass.entities) {
      return "";
    }
    for (const [entityId, entry] of Object.entries(this._hass.entities)) {
      if (
        entry.device_id === deviceId &&
        entry.platform === "huckleberry" &&
        typeof entry.unique_id === "string" &&
        entry.unique_id.endsWith(suffix)
      ) {
        return entityId;
      }
    }
    return "";
  }

  _entities() {
    return {
      left:
        this._config.left_entity || this._findSwitchEntity("_nursing_left"),
      right:
        this._config.right_entity || this._findSwitchEntity("_nursing_right"),
    };
  }

  _state(entityId) {
    if (!entityId || !this._hass) {
      return null;
    }
    return this._hass.states[entityId] || null;
  }

  _sensorEntityId() {
    if (this._config.nursing_entity) {
      return this._config.nursing_entity;
    }
    const deviceId = this._deviceId();
    if (!deviceId || !this._hass || !this._hass.entities) {
      return "";
    }
    for (const [entityId, entry] of Object.entries(this._hass.entities)) {
      if (
        entry.device_id === deviceId &&
        entry.platform === "huckleberry" &&
        typeof entry.unique_id === "string" &&
        entry.unique_id.endsWith("_nursing")
      ) {
        return entityId;
      }
    }
    return "";
  }

  _elapsedText(side) {
    const sensor = this._state(this._sensorEntityId());
    const attrs = sensor ? sensor.attributes : null;
    const activeSide =
      (attrs && (attrs.current_active_side || attrs.current_last_side)) || "";
    let start = null;
    if (
      sensor &&
      attrs &&
      attrs.current_start &&
      String(activeSide).toLowerCase() === side
    ) {
      const parsed = new Date(attrs.current_start).getTime();
      if (Number.isFinite(parsed)) {
        start = parsed;
      }
    }
    if (start === null) {
      start = this._localStarts[side];
    }
    if (start === null) {
      return "--:--";
    }
    const totalSeconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");
    return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  _sideStateText(side, isOn) {
    if (isOn) {
      return "Active";
    }
    const sensor = this._state(this._sensorEntityId());
    const attrs = sensor ? sensor.attributes : null;
    const lastSide = attrs ? attrs.current_last_side || "" : "";
    if (
      sensor &&
      sensor.state === "paused" &&
      String(lastSide).toLowerCase() === side
    ) {
      return "Paused";
    }
    return "Off";
  }

  _relativeText(startMs) {
    const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    if (diffSec < 60) {
      return "just now";
    }
    const minutes = Math.floor(diffSec / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const mins = minutes % 60;
      return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }

  _durationMinutes(iso) {
    if (!iso) {
      return 0;
    }
    const match = String(iso).match(
      /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/
    );
    if (!match) {
      return 0;
    }
    const total =
      Number(match[1] || 0) * 86400 +
      Number(match[2] || 0) * 3600 +
      Number(match[3] || 0) * 60 +
      Number(match[4] || 0);
    return Math.round(total / 60);
  }

  _summary() {
    const entities = this._entities();
    const leftOn = this._state(entities.left)?.state === "on";
    const rightOn = this._state(entities.right)?.state === "on";
    if (leftOn || rightOn) {
      const side = leftOn ? "left" : "right";
      return {
        badge: "ACTIVE",
        line1: "Active now",
        line2: `${side === "left" ? "Left" : "Right"} · ${this._elapsedText(side)}`,
      };
    }
    const sensor = this._state(this._sensorEntityId());
    const attrs = sensor ? sensor.attributes : null;
    if (sensor && sensor.state === "paused") {
      const side = String(attrs?.current_last_side || "").toLowerCase();
      return {
        badge: "PAUSED",
        line1: "Paused",
        line2: side === "left" || side === "right" ? `${side === "left" ? "Left" : "Right"} · ${this._elapsedText(side)}` : "",
      };
    }
    if (attrs && attrs.previous_start) {
      const last = String(attrs.previous_last_side || "").toLowerCase();
      const startMs = new Date(attrs.previous_start).getTime();
      return {
        badge: "LAST",
        line1: Number.isFinite(startMs) ? this._relativeText(startMs) : "",
        line2: `L${last === "left" ? "*" : ""} ${this._durationMinutes(attrs.previous_left_duration)}m · R${last === "right" ? "*" : ""} ${this._durationMinutes(attrs.previous_right_duration)}m`,
      };
    }
    return { badge: "", line1: "No feeds yet", line2: "" };
  }

  async _toggleSide(side, entityId, isOn) {
    this._error = "";
    try {
      if (isOn) {
        await this._hass.callService("switch", "turn_off", {
          entity_id: entityId,
        });
        return;
      }
      // Starting the other side while a session is live switches sides
      // directly. The switch turn_on call alone is ignored by the API
      // in that state, as it is when the session is paused.
      const entities = this._entities();
      const otherSide = side === "left" ? "right" : "left";
      const otherState = this._state(entities[otherSide]);
      const deviceId = this._deviceId();
      const sensor = this._state(this._sensorEntityId());
      if (otherState && otherState.state === "on" && deviceId) {
        await this._hass.callService("huckleberry", "switch_nursing_side", {
          device_id: deviceId,
        });
      } else if (sensor && sensor.state === "paused" && deviceId) {
        await this._hass.callService("huckleberry", "resume_nursing", {
          device_id: deviceId,
          side,
        });
      } else {
        await this._hass.callService("switch", "turn_on", {
          entity_id: entityId,
        });
      }
    } catch (err) {
      this._error = `Could not ${isOn ? "stop" : "start"} nursing: ${err.message || err}`;
    }
    this._render();
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    const entities = this._entities();
    const leftState = this._state(entities.left);
    const rightState = this._state(entities.right);
    const leftOn = leftState && leftState.state === "on";
    const rightOn = rightState && rightState.state === "on";
    const deviceId = this._deviceId();

    const tile = (side, label, entityId, isOn) => {
      const icon = isOn ? pauseSvg(20) : playSvg(20);
      const button = entityId
        ? `<button class="tbtn ${isOn ? "on" : ""}" data-entity="${entityId}" data-on="${isOn ? "true" : "false"}" data-side="${side}" aria-label="${label}">${icon}</button>`
        : `<button class="tbtn" disabled aria-label="${label}">${icon}</button>`;
      return `
        <div class="stile ${isOn ? "on" : ""}">
          <div class="tlabel">${label} breast</div>
          <div class="elapsed" data-elapsed-side="${side}">${this._elapsedText(side)}</div>
          <div class="estate">${this._sideStateText(side, isOn)}</div>
          ${button}
        </div>`;
    };

    const summary = this._summary();

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 0; display: flex; flex-direction: column; gap: 12px; }
        .shell { border-radius: 20px; overflow: hidden; background: var(--card-background-color, #fff); }
        button.tile {
          position: relative; overflow: hidden; color: #fff; width: 100%;
          padding: 18px 20px 18px 84px; min-height: 112px; box-sizing: border-box;
          display: flex; flex-direction: column; justify-content: center; text-align: left;
          border: none; cursor: pointer; font-family: inherit; background: #ff7043;
        }
        .tile .wm { position: absolute; left: -14px; top: 50%; transform: translateY(-50%); opacity: 0.55; color: rgba(0,0,0,0.25); }
        .tile .tt { font-size: 1.45rem; font-weight: 700; line-height: 1.15; }
        .tile .ts { font-size: 1.05rem; margin-top: 4px; }
        .tile .ts2 { font-size: 1.05rem; margin-top: 2px; }
        .badge {
          position: absolute; left: 14px; bottom: 12px;
          background: rgba(0,0,0,0.28); color: #fff; font-size: 0.7rem; font-weight: 700;
          padding: 3px 9px; border-radius: 999px; letter-spacing: 0.04em;
        }
        .panel-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s ease; }
        .shell.open .panel-wrap { grid-template-rows: 1fr; }
        .panel-inner { overflow: hidden; }
        .panel { padding: 14px; }
        .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .stile {
          position: relative; border: 1px solid var(--divider-color, #e0e0e0);
          border-radius: 16px; padding: 14px; min-height: 104px;
          color: var(--primary-text-color, #212121);
          background: var(--card-background-color, #fff);
        }
        .stile.on {
          border-color: var(--primary-color, #03a9f4);
          background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, var(--card-background-color, #fff));
        }
        .tlabel { font-size: 0.9rem; color: var(--secondary-text-color, #727272); }
        .elapsed { font-size: 2rem; font-weight: 500; margin-top: 8px; font-variant-numeric: tabular-nums; }
        .estate { font-size: 0.85rem; color: var(--secondary-text-color, #727272); margin-top: 2px; }
        button.tbtn {
          position: absolute; right: 12px; bottom: 12px;
          width: 44px; height: 44px; border-radius: 50%; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121);
          display: flex; align-items: center; justify-content: center;
        }
        button.tbtn.on {
          background: var(--primary-color, #03a9f4); color: #fff; border-color: transparent;
        }
        button.tbtn:disabled { opacity: 0.5; cursor: default; }
        .error { padding: 0 16px 16px; color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="shell ${this._expanded ? "open" : ""}">
            <button class="tile tile-toggle" aria-label="Nursing">
              <span class="wm">${dropletSvg(110)}</span>
              <span class="tt">Nursing</span>
              <span class="ts">${escapeHtml(summary.line1)}</span>
              ${summary.line2 ? `<span class="ts2">${escapeHtml(summary.line2)}</span>` : ""}
              ${summary.badge ? `<span class="badge">${escapeHtml(summary.badge)}</span>` : ""}
            </button>
            <div class="panel-wrap"><div class="panel-inner"><div class="panel">
              <div class="tiles">
                ${tile("left", "Left", entities.left, leftOn)}
                ${tile("right", "Right", entities.right, rightOn)}
              </div>
            </div></div></div>
          </div>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    const tileToggle = root.querySelector("button.tile-toggle");
    if (tileToggle) {
      tileToggle.addEventListener("click", () => {
        this._expanded = !this._expanded;
        this._error = "";
        this._render();
      });
    }
    root.querySelectorAll("button.tbtn[data-entity]").forEach((button) => {
      button.addEventListener("click", () => {
        this._toggleSide(
          button.dataset.side,
          button.dataset.entity,
          button.dataset.on === "true"
        );
      });
    });
  }
}

customElements.define("huckleberry-nursing-card", HuckleberryNursingCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "huckleberry-nursing-card",
  name: "Huckleberry Nursing",
  description: "Toggle nursing by side with live elapsed times.",
  preview: true,
});

class HuckleberryBottleCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "", bottle_units: "oz" };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_id",
          label: "Child device",
          required: true,
          selector: { device: { integration: "huckleberry" } },
        },
        { name: "name", label: "Name (optional)" },
        {
          name: "bottle_units",
          label: "Bottle units",
          selector: {
            select: {
              options: [
                { value: "oz", label: "oz" },
                { value: "ml", label: "ml" },
              ],
              mode: "box",
            },
          },
        },
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._error = "";
    this._expanded = false;
    this._bottleType = "breast_milk";
    this._render();
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 4;
  }

  _bottleUnit() {
    return this._config.bottle_units === "ml" ? "ml" : "oz";
  }

  _deviceId() {
    return this._config.device_id || "";
  }

  _state(entityId) {
    if (!entityId || !this._hass) {
      return null;
    }
    return this._hass.states[entityId] || null;
  }

  _sensorEntityId() {
    const deviceId = this._deviceId();
    if (!deviceId || !this._hass || !this._hass.entities) {
      return "";
    }
    for (const [entityId, entry] of Object.entries(this._hass.entities)) {
      if (
        entry.device_id === deviceId &&
        entry.platform === "huckleberry" &&
        typeof entry.unique_id === "string" &&
        entry.unique_id.endsWith("_bottle")
      ) {
        return entityId;
      }
    }
    return "";
  }

  _relativeText(startMs) {
    const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    if (diffSec < 60) {
      return "just now";
    }
    const minutes = Math.floor(diffSec / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const mins = minutes % 60;
      return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }

  _summary() {
    const sensor = this._state(this._sensorEntityId());
    const attrs = sensor ? sensor.attributes : null;
    const startRaw = (attrs && attrs.time) || (sensor && sensor.state !== "unknown" ? sensor.state : null);
    if (!sensor || !attrs || !startRaw) {
      return { line1: "No bottles yet", line2: "" };
    }
    const startMs = new Date(startRaw).getTime();
    if (!Number.isFinite(startMs)) {
      return { line1: "No bottles yet", line2: "" };
    }
    let line2 = "";
    if (attrs.amount !== null && attrs.amount !== undefined) {
      const amount = parseFloat(String(attrs.amount));
      const amountText = Number.isFinite(amount)
        ? String(Math.round(amount * 100) / 100)
        : String(attrs.amount);
      line2 = `${amountText}${attrs.units || this._bottleUnit()}`;
    }
    return { line1: this._relativeText(startMs), line2 };
  }

  async _submit() {
    this._error = "";
    const amount = Number(this.shadowRoot.querySelector(".amount").value);
    const bottleType = this._bottleType;
    const units = this._bottleUnit();
    if (!this._deviceId()) {
      this._error = "Set the child device in the card configuration.";
      this._render();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this._error = "Enter an amount greater than zero.";
      this._render();
      return;
    }
    try {
      await this._hass.callService("huckleberry", "log_bottle", {
        device_id: this._deviceId(),
        amount,
        bottle_type: bottleType,
        units,
      });
    } catch (err) {
      this._error = `Could not log bottle feed: ${err.message || err}`;
      this._render();
      return;
    }
    showToast(this, "Logged bottle feed");
    this._expanded = false;
    this._render();
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    const wasOpen = root.querySelector(".shell.open") !== null;
    const amountInput = root.querySelector(".amount");
    const savedAmount = wasOpen && amountInput ? amountInput.value : null;

    const deviceId = this._deviceId();

    const radioGroup = (group, options, current) => `
      <div class="radios" role="radiogroup">
        ${options
          .map(
            ([value, label]) =>
              `<button class="radio ${current === value ? "selected" : ""}" role="radio" aria-checked="${current === value ? "true" : "false"}" data-group="${group}" data-value="${value}">${label}</button>`
          )
          .join("")}
      </div>`;

    const summary = this._summary();

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 0; display: flex; flex-direction: column; gap: 12px; }
        .shell { border-radius: 20px; overflow: hidden; background: var(--card-background-color, #fff); }
        button.tile {
          position: relative; overflow: hidden; color: #fff; width: 100%;
          padding: 18px 20px 18px 84px; min-height: 112px; box-sizing: border-box;
          display: flex; flex-direction: column; justify-content: center; text-align: left;
          border: none; cursor: pointer; font-family: inherit; background: #ff7043;
        }
        .tile .wm { position: absolute; left: -14px; top: 50%; transform: translateY(-50%) rotate(-32deg); opacity: 0.55; color: rgba(0,0,0,0.25); }
        .tile .tt { font-size: 1.45rem; font-weight: 700; line-height: 1.15; }
        .tile .ts { font-size: 1.05rem; margin-top: 4px; }
        .tile .ts2 { font-size: 1.05rem; margin-top: 2px; }
        .tile .alarm { position: absolute; top: 12px; right: 14px; color: #fff; }
        .panel-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s ease; }
        .shell.open .panel-wrap { grid-template-rows: 1fr; }
        .panel-inner { overflow: hidden; }
        .panel { padding: 14px; }
        .bottle { display: flex; flex-direction: column; gap: 12px; }
        .field { display: flex; flex-direction: column; gap: 4px; width: 100%; }
        .field label { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        .field input {
          padding: 8px; border-radius: 6px; border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        .stepper { display: flex; gap: 8px; }
        .stepper input { flex: 1; min-width: 0; }
        button.step-btn {
          width: 48px; border-radius: 10px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1.3rem;
        }
        .radios { display: flex; gap: 6px; }
        button.radio {
          flex: 1; padding: 8px 10px; border-radius: 999px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 0.95rem;
        }
        button.radio.selected {
          background: var(--primary-color, #03a9f4); color: #fff; border-color: transparent;
        }
        button.log {
          padding: 12px 14px; border-radius: 8px; cursor: pointer; width: 100%;
          border: 1px solid transparent;
          background: var(--primary-color, #03a9f4); color: #fff; font-size: 1rem;
        }
        .error { padding: 0 16px 16px; color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="shell ${this._expanded ? "open" : ""}">
            <button class="tile tile-toggle" aria-label="Bottle">
              <span class="wm">${bottleSvg(110)}</span>
              <span class="alarm" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="7" /><path d="M12 9.5v3.5l2.5 2" /><path d="M12 2.5 9.5 5M12 2.5 14.5 5" /></svg></span>
              <span class="tt">Bottle</span>
              <span class="ts">${escapeHtml(summary.line1)}</span>
              ${summary.line2 ? `<span class="ts2">${escapeHtml(summary.line2)}</span>` : ""}
            </button>
            <div class="panel-wrap"><div class="panel-inner"><div class="panel">
              <div class="bottle">
                <div class="field">
                  <label>Amount (${this._bottleUnit()})</label>
                  <div class="stepper">
                    <button class="step-btn" data-dir="-1" aria-label="Decrease amount">&#8722;</button>
                    <input class="amount" type="number" min="0" step="any" value="${this._bottleUnit() === "ml" ? "120" : "4"}" />
                    <button class="step-btn" data-dir="1" aria-label="Increase amount">+</button>
                  </div>
                </div>
                <div class="field">
                  <label>Type</label>
                  ${radioGroup("type", BOTTLE_TYPES, this._bottleType)}
                </div>
                <button class="log">Submit</button>
              </div>
            </div></div></div>
          </div>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    if (savedAmount !== null) {
      const amountNow = root.querySelector(".amount");
      if (amountNow) {
        amountNow.value = savedAmount;
      }
    }

    const tileToggle = root.querySelector("button.tile-toggle");
    if (tileToggle) {
      tileToggle.addEventListener("click", () => {
        this._expanded = !this._expanded;
            this._error = "";
        this._render();
      });
    }
    root.querySelectorAll("button.radio").forEach((button) => {
      button.addEventListener("click", () => {
        this._bottleType = button.dataset.value;
        this._render();
      });
    });
    root.querySelectorAll("button.step-btn").forEach((button) => {
      button.addEventListener("click", () => {
        const input = root.querySelector(".amount");
        const step = this._bottleUnit() === "ml" ? 10 : 1;
        const current = parseFloat(input.value);
        const base = Number.isFinite(current) ? current : 0;
        const next = Math.max(
          0,
          Math.round((base + step * Number(button.dataset.dir)) * 100) / 100
        );
        input.value = String(next);
      });
    });
    const logButton = root.querySelector("button.log");
    if (logButton) {
      logButton.addEventListener("click", () => this._submit());
    }
  }
}

customElements.define("huckleberry-bottle-card", HuckleberryBottleCard);

window.customCards.push({
  type: "huckleberry-bottle-card",
  name: "Huckleberry Bottle",
  description: "Log bottle feeds with amount and type.",
  preview: true,
});


function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(el, message) {
  el.dispatchEvent(
    new CustomEvent("hass-notification", {
      detail: { message },
      bubbles: true,
      composed: true,
    })
  );
}

// Mode icons are inline SVGs in currentColor, so they follow the
// button state (theme color normally, white when selected). The droplet
// path is from Tabler Icons (MIT). The poo icon is the filled silhouette
// of the Noto Color Emoji glyph traced to a path (SIL Open Font License 1.1).
const dropletSvg = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.502 19.423c2.602 2.105 6.395 2.105 8.996 0c2.602 -2.105 3.262 -5.708 1.566 -8.546l-4.89 -7.26c-.42 -.625 -1.287 -.803 -1.936 -.397a1.376 1.376 0 0 0 -.41 .397l-4.893 7.26c-1.695 2.838 -1.035 6.441 1.567 8.546" /></svg>`;
const pooSvg = (size) => `<svg width="${size}" height="${size}" viewBox="-18 -18 306 320" fill="currentColor" aria-hidden="true"><g transform="translate(18.000000,302.000000) scale(0.100000,-0.100000)"><path d="M1180 2820 c0 -5 -7 -10 -16 -10 -46 0 -186 -135 -277 -268 -43 -64 -56 -84 -63 -102 -3 -8 -10 -23 -15 -32 -5 -10 -9 -27 -9 -37 0 -11 -4 -22 -9 -25 -13 -9 -24 -93 -25 -194 l-1 -92 -32 0 c-17 0 -34 -4 -37 -9 -3 -5 -22 -12 -41 -15 -19 -4 -35 -11 -35 -16 0 -6 -6 -10 -14 -10 -19 0 -136 -108 -136 -125 0 -7 -3 -15 -7 -17 -15 -6 -63 -106 -63 -130 0 -13 -5 -29 -11 -35 -9 -9 -8 -124 3 -242 3 -33 1 -35 -42 -50 -126 -45 -244 -134 -281 -212 -62 -127 -71 -172 -66 -319 4 -120 21 -220 39 -220 4 0 8 -9 8 -19 0 -11 5 -23 10 -26 6 -3 10 -13 10 -22 0 -9 11 -31 25 -49 14 -18 25 -36 25 -39 0 -4 6 -12 13 -20 6 -7 21 -26 32 -41 29 -42 150 -158 182 -175 15 -8 30 -17 33 -20 3 -4 41 -23 85 -44 44 -20 92 -43 107 -51 14 -8 35 -14 46 -14 12 0 24 -4 27 -10 3 -5 19 -10 34 -10 15 0 31 -4 36 -9 15 -13 166 -47 255 -57 25 -3 54 -9 65 -14 33 -14 283 -40 380 -40 50 1 149 10 220 21 72 11 148 22 170 26 22 3 44 9 50 14 5 5 17 9 28 9 25 0 116 30 123 41 3 5 16 9 29 9 13 0 27 5 30 10 3 6 14 10 24 10 10 0 24 7 31 15 7 8 21 15 31 15 11 0 19 5 19 10 0 6 7 10 16 10 16 0 165 93 194 121 8 8 34 29 58 48 41 32 143 151 168 196 48 85 64 118 64 134 0 9 5 22 10 27 12 12 8 328 -4 379 -22 89 -105 202 -174 238 -15 8 -40 21 -57 30 -16 8 -42 21 -57 28 -27 12 -28 15 -28 85 0 40 -4 76 -10 79 -5 3 -10 17 -10 31 0 13 -4 24 -10 24 -5 0 -10 9 -10 20 0 32 -137 163 -202 193 -42 19 -58 32 -58 46 0 11 5 23 10 26 12 8 13 188 1 213 -35 72 -49 92 -92 134 -26 26 -65 54 -86 63 -21 9 -46 21 -55 26 -10 5 -28 9 -41 9 -13 0 -27 4 -32 9 -10 8 -103 29 -178 38 -20 3 -40 9 -43 14 -3 5 -15 9 -27 10 -12 0 -35 9 -52 20 -16 10 -37 22 -45 26 -35 16 -90 93 -90 126 0 15 -4 27 -10 27 -5 0 -10 19 -10 43 0 54 -24 142 -43 162 -17 17 -87 21 -87 5z"/></g></svg>`;
const DIAPER_MODES = [
  ["pee", "Pee", dropletSvg(28)],
  ["poo", "Poo", pooSvg(28)],
  ["both", "Both", dropletSvg(20) + pooSvg(20)],
];
const DIAPER_SIZES = [
  ["little", "Little", 4],
  ["medium", "Medium", 7],
  ["big", "Big", 11],
];
const POO_COLORS = [
  ["yellow", "#f5c518"],
  ["brown", "#8a5a2b"],
  ["black", "#222222"],
  ["green", "#43a047"],
  ["red", "#e53935"],
  ["gray", "#9e9e9e"],
];

class HuckleberryDiaperCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "", diaper_entity: "" };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_id",
          label: "Child device",
          required: true,
          selector: { device: { integration: "huckleberry" } },
        },
        {
          name: "diaper_entity",
          label: "Diaper sensor (optional)",
          selector: { entity: { domain: "sensor" } },
        },
        { name: "name", label: "Name (optional)" },
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._mode = null;
    this._expanded = false;
    this._size = "medium";
    this._color = "yellow";
    this._when = this._nowInputValue();
    this._error = "";
    this._render();
  }

  _nowInputValue() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 3;
  }

  _sensorEntityId() {
    if (this._config.diaper_entity) {
      return this._config.diaper_entity;
    }
    const deviceId = this._config.device_id || "";
    if (!deviceId || !this._hass || !this._hass.entities) {
      return "";
    }
    for (const [entityId, entry] of Object.entries(this._hass.entities)) {
      if (
        entry.device_id === deviceId &&
        entry.platform === "huckleberry" &&
        typeof entry.unique_id === "string" &&
        entry.unique_id.endsWith("_diaper")
      ) {
        return entityId;
      }
    }
    return "";
  }

  _relativeText(startMs) {
    const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    if (diffSec < 60) {
      return "just now";
    }
    const minutes = Math.floor(diffSec / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const mins = minutes % 60;
      return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }

  _summary() {
    const entityId = this._sensorEntityId();
    const sensor =
      entityId && this._hass ? this._hass.states[entityId] || null : null;
    const attrs = sensor ? sensor.attributes : null;
    const startRaw =
      (attrs && attrs.time) ||
      (sensor && sensor.state !== "unknown" ? sensor.state : null);
    if (!sensor || !startRaw) {
      return { line1: "No diapers yet", line2: "" };
    }
    const startMs = new Date(startRaw).getTime();
    if (!Number.isFinite(startMs)) {
      return { line1: "No diapers yet", line2: "" };
    }
    return {
      line1: this._relativeText(startMs),
      line2: attrs && attrs.type ? String(attrs.type) : "",
    };
  }

  async _submit() {
    this._error = "";
    const deviceId = this._config.device_id || "";
    if (!deviceId) {
      this._error = "Set the child device in the card configuration.";
      this._render();
      return;
    }
    const size = this._size;
    const color = this._color;
    let startTime;
    if (this._when) {
      const parsed = new Date(this._when);
      if (!Number.isFinite(parsed.getTime())) {
        this._error = "Enter a valid date and time.";
        this._render();
        return;
      }
      startTime = parsed.toISOString();
    }
    const timeData = startTime ? { start_time: startTime } : {};
    const labels = { pee: "pee", poo: "poo", both: "pee and poo" };
    try {
      if (this._mode === "pee") {
        await this._hass.callService("huckleberry", "log_diaper_pee", {
          device_id: deviceId,
          pee_amount: size,
          ...timeData,
        });
      } else if (this._mode === "poo") {
        await this._hass.callService("huckleberry", "log_diaper_poo", {
          device_id: deviceId,
          poo_amount: size,
          color,
          ...timeData,
        });
      } else {
        await this._hass.callService("huckleberry", "log_diaper_both", {
          device_id: deviceId,
          pee_amount: size,
          poo_amount: size,
          color,
          ...timeData,
        });
      }
      showToast(this, `Logged ${labels[this._mode]} diaper`);
      this._expanded = false;
      this._mode = null;
    } catch (err) {
      this._error = `Could not log diaper: ${err.message || err}`;
    }
    this._render();
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    const deviceId = this._config.device_id || "";

    const colorField =
      this._mode === "pee"
        ? ""
        : `
            <div class="field">
              <label>Colour</label>
              <div class="row-picker">
                ${POO_COLORS.map(
                  ([value, css]) =>
                    `<button class="swatch ${this._color === value ? "selected" : ""}" data-color="${value}" style="background: ${css}" aria-label="${value}" title="${value}"></button>`
                ).join("")}
              </div>
            </div>`;

    const summary = this._summary();
    const panel = `
          <div class="panel">
            <div class="field">
              <label>What</label>
              <div class="row">
                ${DIAPER_MODES.map(
                  ([value, label, icon]) =>
                    `<button class="mode ${this._mode === value ? "selected" : ""}" data-mode="${value}" aria-label="${label}" title="${label}">${icon}</button>`
                ).join("")}
              </div>
            </div>
            <div class="field">
              <label>When</label>
              <input class="when-datetime" type="datetime-local" step="60" value="${escapeHtml(this._when)}" />
            </div>
            <div class="field">
              <label>Size</label>
              <div class="row-picker">
                ${DIAPER_SIZES.map(
                  ([value, label, radius]) =>
                    `<button class="size-btn ${this._size === value ? "selected" : ""}" data-size="${value}" aria-label="${label}" title="${label}"><svg width="${radius * 2}" height="${radius * 2}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="${radius}" fill="currentColor"/></svg></button>`
                ).join("")}
              </div>
            </div>
            ${colorField}
            <button class="submit">Submit</button>
          </div>`;

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 0; display: flex; flex-direction: column; gap: 12px; }
        .row { display: flex; gap: 8px; }
        button.mode {
          flex: 1; padding: 14px 8px; border-radius: 12px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121);
          font-size: 1.6rem; line-height: 1;
          display: flex; align-items: center; justify-content: center; gap: 2px;
        }
        button.mode.selected {
          background: var(--primary-color, #03a9f4); border-color: transparent; color: #fff;
        }
        button.mode svg { display: block; }
        .panel { display: flex; flex-direction: column; gap: 12px; }
        .panel { padding: 14px 16px 16px; }
        .field { display: flex; flex-direction: column; gap: 6px; }
        .field label { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        .field input {
          padding: 8px; border-radius: 6px; border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem; width: 100%; box-sizing: border-box;
        }
        .row-picker { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
        button.size-btn {
          width: 48px; height: 48px; border-radius: 50%; cursor: pointer;
          display: inline-flex; align-items: center; justify-content: center;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121);
        }
        button.size-btn.selected {
          background: var(--primary-color, #03a9f4); color: #fff; border-color: transparent;
        }
        button.swatch {
          width: 38px; height: 38px; border-radius: 50%; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
        }
        button.swatch.selected {
          box-shadow: 0 0 0 2px var(--card-background-color, #fff), 0 0 0 4px var(--primary-color, #03a9f4);
        }
        button.submit {
          padding: 12px 14px; border-radius: 8px; cursor: pointer;
          border: 1px solid transparent;
          background: var(--primary-color, #03a9f4); color: #fff; font-size: 1rem;
        }
        .shell { border-radius: 20px; overflow: hidden; background: var(--card-background-color, #fff); }
        button.tile {
          position: relative; overflow: hidden; color: #fff; width: 100%;
          padding: 18px 20px 18px 104px; min-height: 112px; box-sizing: border-box;
          display: flex; flex-direction: column; justify-content: center; text-align: left;
          border: none; cursor: pointer; font-family: inherit; background: #f2c230;
        }
        .tile .wm { position: absolute; left: -8px; top: 50%; transform: translateY(-50%); }
        .tile .tt { font-size: 1.45rem; font-weight: 700; line-height: 1.15; }
        .tile .ts { font-size: 1.05rem; margin-top: 4px; }
        .tile .ts2 { font-size: 1.05rem; margin-top: 2px; }
        .tile .alarm { position: absolute; top: 12px; right: 14px; color: #fff; }
        .panel-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s ease; }
        .shell.open .panel-wrap { grid-template-rows: 1fr; }
        .panel-inner { overflow: hidden; }
        .error { padding: 0 16px 16px; color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="shell ${this._expanded ? "open" : ""}">
            <button class="tile tile-toggle" aria-label="Diaper">
              <span class="wm" style="color: rgba(0,0,0,0.22)">${diaperSvg(110)}</span>
              <span class="alarm" aria-hidden="true">${alarmSvg(22)}</span>
              <span class="tt">Diaper</span>
              <span class="ts">${escapeHtml(summary.line1)}</span>
              ${summary.line2 ? `<span class="ts2">${escapeHtml(summary.line2)}</span>` : ""}
            </button>
            <div class="panel-wrap"><div class="panel-inner">${panel}</div></div>
          </div>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    const tileToggle = root.querySelector("button.tile-toggle");
    if (tileToggle) {
      tileToggle.addEventListener("click", () => {
        const wasExpanded = this._expanded;
        this._expanded = !this._expanded;
        if (this._expanded && !wasExpanded) {
          this._when = this._nowInputValue();
          if (!this._mode) {
            this._mode = "pee";
          }
        }
            this._error = "";
        this._render();
      });
    }
    root.querySelectorAll("button.mode").forEach((button) => {
      button.addEventListener("click", () => {
        this._mode = button.dataset.mode;
            this._error = "";
        this._render();
      });
    });
    const whenInput = root.querySelector(".when-datetime");
    if (whenInput) {
      whenInput.addEventListener("input", (event) => {
        this._when = event.target.value;
      });
    }
    root.querySelectorAll("button.size-btn").forEach((button) => {
      button.addEventListener("click", () => {
        this._size = button.dataset.size;
        this._render();
      });
    });
    root.querySelectorAll("button.swatch").forEach((button) => {
      button.addEventListener("click", () => {
        this._color = button.dataset.color;
        this._render();
      });
    });
    const submitButton = root.querySelector("button.submit");
    if (submitButton) {
      submitButton.addEventListener("click", () => this._submit());
    }
  }
}

customElements.define("huckleberry-diaper-card", HuckleberryDiaperCard);

window.customCards.push({
  type: "huckleberry-diaper-card",
  name: "Huckleberry Diaper",
  description: "Log a pee, poo, or both diaper with size and colour.",
  preview: true,
});

const rulerSvg = (size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16.5 16.5 4l3.5 3.5L7.5 20 4 16.5Z" /><path d="m8 14 1.5 1.5" /><path d="m11 11 1.5 1.5" /><path d="m14 8 1.5 1.5" /></svg>`;

const GROWTH_FIELDS = [
  ["weight", "Weight"],
  ["height", "Height"],
  ["head", "Head circumference"],
];

class HuckleberryGrowthCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "", units: "metric", growth_entity: "" };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_id",
          label: "Child device",
          required: true,
          selector: { device: { integration: "huckleberry" } },
        },
        {
          name: "growth_entity",
          label: "Growth sensor (optional)",
          selector: { entity: { domain: "sensor" } },
        },
        { name: "name", label: "Name (optional)" },
        {
          name: "units",
          label: "Units",
          selector: {
            select: {
              options: [
                { value: "metric", label: "Metric (kg, cm)" },
                { value: "imperial", label: "Imperial (lb, in)" },
              ],
              mode: "box",
            },
          },
        },
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._expanded = false;
    this._error = "";
    this._historySummary = null;
    this._summaryRequestId = 0;
    this._summaryFetchedKey = "";
    this._render();
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
    this._render();
    this._fetchSummary();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
    this._fetchSummary();
  }

  getCardSize() {
    return 3;
  }

  _units() {
    return this._config.units === "imperial" ? "imperial" : "metric";
  }

  _step(field) {
    if (this._units() === "imperial") {
      return field === "weight-lb" || field === "weight-oz" ? 1 : 0.5;
    }
    return { weight: 0.1, height: 1, head: 0.5 }[field];
  }

  _fieldInputs() {
    if (this._units() === "imperial") {
      return [
        ["weight-lb", ".growth-weight-lb"],
        ["weight-oz", ".growth-weight-oz"],
        ["height", ".growth-height"],
        ["head", ".growth-head"],
      ];
    }
    return GROWTH_FIELDS.map(([field]) => [field, `.growth-${field}`]);
  }

  _unitLabel(field) {
    if (this._units() === "imperial") {
      return field === "weight" ? "lb" : "in";
    }
    return field === "weight" ? "kg" : "cm";
  }

  _sensorEntityId() {
    if (this._config.growth_entity) {
      return this._config.growth_entity;
    }
    const deviceId = this._config.device_id || "";
    if (!deviceId || !this._hass || !this._hass.entities) {
      return "";
    }
    for (const [entityId, entry] of Object.entries(this._hass.entities)) {
      if (
        entry.device_id === deviceId &&
        entry.platform === "huckleberry" &&
        typeof entry.unique_id === "string" &&
        entry.unique_id.endsWith("_growth")
      ) {
        return entityId;
      }
    }
    return "";
  }

  _relativeText(startMs) {
    const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    if (diffSec < 60) {
      return "just now";
    }
    const minutes = Math.floor(diffSec / 60);
    if (minutes < 60) {
      return `${minutes}m ago`;
    }
    const hours = Math.floor(minutes / 60);
    if (hours < 24) {
      const mins = minutes % 60;
      return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }

  _imperialWeightText(value) {
    const totalOz = Math.round(Number(value) * 16);
    const pounds = Math.floor(totalOz / 16);
    return `${pounds} lb ${totalOz % 16} oz`;
  }

  async _fetchSummary(force) {
    const deviceId = this._config.device_id || "";
    if (!this._hass || !deviceId) {
      return;
    }
    const key = deviceId;
    if (!force && this._summaryFetchedKey === key) {
      return;
    }
    const requestId = ++this._summaryRequestId;
    try {
      const result = await this._hass.callWS({
        type: "huckleberry/history",
        device_id: deviceId,
        history_type: "growth",
      });
      if (requestId !== this._summaryRequestId) {
        return;
      }
      this._summaryFetchedKey = key;
      const rows = (result && result.rows) || [];
      if (rows.length > 0) {
        const latest = (index) => {
          for (const row of rows) {
            const value = row.cells && row.cells[index];
            if (value && value !== "—") {
              return value;
            }
          }
          return "";
        };
        const weight = latest(0);
        const height = latest(1);
        const head = latest(2);
        const parts = [weight, height, head].filter(Boolean);
        this._historySummary = {
          startMs: rows[0].start_ms,
          line2: parts.join(" · "),
        };
      } else {
        this._historySummary = null;
      }
      this._render();
    } catch (_err) {
      // Keep sensor-based summary fallback; allow retry on next update.
    }
  }

  _summary() {
    if (this._historySummary && Number.isFinite(this._historySummary.startMs)) {
      return {
        line1: this._relativeText(this._historySummary.startMs),
        line2: this._historySummary.line2 || "",
      };
    }
    const entityId = this._sensorEntityId();
    const sensor =
      entityId && this._hass ? this._hass.states[entityId] || null : null;
    const attrs = sensor ? sensor.attributes : null;
    if (sensor && attrs && sensor.state !== "unknown" && sensor.state) {
      const startMs = new Date(sensor.state).getTime();
      if (Number.isFinite(startMs)) {
        let line2 = "";
        if (attrs.weight !== null && attrs.weight !== undefined) {
          line2 =
            attrs.weight_unit === "lbs.oz"
              ? this._imperialWeightText(attrs.weight)
              : `${Number(attrs.weight).toFixed(2)} ${attrs.weight_unit || ""}`.trim();
        } else if (attrs.height !== null && attrs.height !== undefined) {
          const unit = attrs.height_unit === "ft.in" ? "in" : attrs.height_unit || "";
          line2 = `${Number(attrs.height).toFixed(2)} ${unit}`.trim();
        } else if (attrs.head_circumference !== null && attrs.head_circumference !== undefined) {
          const unit = attrs.head_unit === "hcm" ? "cm" : attrs.head_unit === "hin" ? "in" : attrs.head_unit || "";
          line2 = `${Number(attrs.head_circumference).toFixed(2)} ${unit}`.trim();
        }
        return { line1: this._relativeText(startMs), line2 };
      }
    }
    return { line1: "No measurements yet", line2: "" };
  }

  async _submit() {
    this._error = "";
    const deviceId = this._config.device_id || "";
    if (!deviceId) {
      this._error = "Set the child device in the card configuration.";
      this._render();
      return;
    }
    const data = { device_id: deviceId, units: this._units() };
    for (const [field] of GROWTH_FIELDS) {
      if (field === "weight" && this._units() === "imperial") {
        const lbRaw = this.shadowRoot.querySelector(".growth-weight-lb").value.trim();
        const ozRaw = this.shadowRoot.querySelector(".growth-weight-oz").value.trim();
        if (lbRaw === "" && ozRaw === "") {
          continue;
        }
        const pounds = lbRaw === "" ? 0 : Number(lbRaw);
        const ounces = ozRaw === "" ? 0 : Number(ozRaw);
        if (
          !Number.isFinite(pounds) ||
          !Number.isFinite(ounces) ||
          pounds < 0 ||
          ounces < 0
        ) {
          this._error = "Measurements must be zero or more.";
          this._render();
          return;
        }
        const total = Math.round((pounds + ounces / 16) * 100) / 100;
        if (total > 0) {
          data.weight = total;
        }
        continue;
      }
      const raw = this.shadowRoot.querySelector(`.growth-${field}`).value.trim();
      if (raw === "") {
        continue;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        this._error = "Measurements must be zero or more.";
        this._render();
        return;
      }
      const value = Math.round(parsed * 100) / 100;
      if (value > 0) {
        data[field] = value;
      }
    }
    if (!("weight" in data) && !("height" in data) && !("head" in data)) {
      this._error = "Enter at least one measurement.";
      this._render();
      return;
    }
    try {
      await this._hass.callService("huckleberry", "log_growth", data);
      showToast(this, "Logged growth measurements");
      this._expanded = false;
      this._render();
      this._fetchSummary(true);
      return;
    } catch (err) {
      this._error = `Could not log growth: ${err.message || err}`;
    }
    this._render();
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    const saved = {};
    for (const [key, selector] of this._fieldInputs()) {
      const input = root.querySelector(selector);
      saved[key] = input ? input.value : null;
    }

    const deviceId = this._config.device_id || "";

    const summary = this._summary();
    const panel = `
          <div class="panel">
            ${GROWTH_FIELDS.map(([field, label]) => {
              if (field === "weight" && this._units() === "imperial") {
                return `
            <div class="field">
              <label>Weight</label>
              <div class="stepper">
                <button class="step-btn" data-field="weight-lb" data-dir="-1" aria-label="Decrease pounds">&#8722;</button>
                <input class="growth-weight-lb" type="number" min="0" step="any" inputmode="decimal" placeholder="lb" aria-label="Pounds" />
                <button class="step-btn" data-field="weight-lb" data-dir="1" aria-label="Increase pounds">+</button>
                <span class="unit-cap">lb</span>
                <button class="step-btn" data-field="weight-oz" data-dir="-1" aria-label="Decrease ounces">&#8722;</button>
                <input class="growth-weight-oz" type="number" min="0" step="any" inputmode="decimal" placeholder="oz" aria-label="Ounces" />
                <button class="step-btn" data-field="weight-oz" data-dir="1" aria-label="Increase ounces">+</button>
                <span class="unit-cap">oz</span>
              </div>
            </div>`;
              }
              return `
            <div class="field">
              <label>${label} (${this._unitLabel(field)})</label>
              <div class="stepper">
                <button class="step-btn" data-field="${field}" data-dir="-1" aria-label="Decrease ${label}">&#8722;</button>
                <input class="growth-${field}" type="number" min="0" step="any" inputmode="decimal" placeholder="—" />
                <button class="step-btn" data-field="${field}" data-dir="1" aria-label="Increase ${label}">+</button>
              </div>
            </div>`;
            }).join("")}
            <button class="submit">Submit</button>
          </div>`;

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 0; display: flex; flex-direction: column; gap: 12px; }
        .shell { border-radius: 20px; overflow: hidden; background: var(--card-background-color, #fff); }
        button.tile {
          position: relative; overflow: hidden; color: #fff; width: 100%;
          padding: 18px 20px 18px 104px; min-height: 112px; box-sizing: border-box;
          display: flex; flex-direction: column; justify-content: center; text-align: left;
          border: none; cursor: pointer; font-family: inherit; background: #2ecc71;
        }
        .tile .wm { position: absolute; left: -8px; top: 50%; transform: translateY(-50%); }
        .tile .tt { font-size: 1.45rem; font-weight: 700; line-height: 1.15; }
        .tile .ts { font-size: 1.05rem; margin-top: 4px; }
        .tile .ts2 { font-size: 1.05rem; margin-top: 2px; }
        .panel-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s ease; }
        .shell.open .panel-wrap { grid-template-rows: 1fr; }
        .panel-inner { overflow: hidden; }
        .panel { display: flex; flex-direction: column; gap: 12px; }
        .panel { padding: 14px 16px 16px; }
        .field { display: flex; flex-direction: column; gap: 4px; width: 100%; }
        .field label { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        .stepper { display: flex; gap: 8px; }
        .stepper input {
          flex: 1; min-width: 0; padding: 8px; border-radius: 6px;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        button.step-btn {
          width: 48px; border-radius: 10px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1.3rem;
        }
        button.submit {
          padding: 12px 14px; border-radius: 8px; cursor: pointer;
          border: 1px solid transparent; width: 100%;
          background: var(--primary-color, #03a9f4); color: #fff; font-size: 1rem;
        }
        .unit-cap { align-self: center; color: var(--secondary-text-color, #727272); font-size: 0.85rem; }
        .error { padding: 0 16px 16px; color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="shell ${this._expanded ? "open" : ""}">
            <button class="tile tile-toggle" aria-label="Log growth">
              <span class="wm" style="color: rgba(0,0,0,0.22)">${feetSvg(110)}</span>
              <span class="tt">Growth</span>
              <span class="ts">${escapeHtml(summary.line1)}</span>
              ${summary.line2 ? `<span class="ts2">${escapeHtml(summary.line2)}</span>` : ""}
            </button>
            <div class="panel-wrap"><div class="panel-inner">${panel}</div></div>
          </div>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    for (const [key, selector] of this._fieldInputs()) {
      const input = root.querySelector(selector);
      if (saved[key] !== null && input) {
        input.value = saved[key];
      }
    }

    const toggle = root.querySelector("button.tile-toggle");
    if (toggle) {
      toggle.addEventListener("click", () => {
        this._expanded = !this._expanded;
            this._error = "";
        this._render();
      });
    }
    root.querySelectorAll("button.step-btn").forEach((button) => {
      button.addEventListener("click", () => {
        const field = button.dataset.field;
        const input = root.querySelector(`.growth-${field}`);
        const current = parseFloat(input.value);
        const base = Number.isFinite(current) ? current : 0;
        const next = Math.max(
          0,
          Math.round((base + this._step(field) * Number(button.dataset.dir)) * 100) / 100
        );
        if (field === "weight-lb" || field === "weight-oz") {
          const lbInput = root.querySelector(".growth-weight-lb");
          const ozInput = root.querySelector(".growth-weight-oz");
          let pounds = Math.round(
            field === "weight-lb" ? next : parseFloat(lbInput.value) || 0
          );
          let ounces = Math.round(
            field === "weight-oz" ? next : parseFloat(ozInput.value) || 0
          );
          while (ounces >= 16) {
            ounces -= 16;
            pounds += 1;
          }
          root.querySelector(".growth-weight-lb").value = String(Math.max(0, pounds));
          root.querySelector(".growth-weight-oz").value = String(Math.max(0, ounces));
          return;
        }
        input.value = next.toFixed(2);
      });
    });
    const submitButton = root.querySelector("button.submit");
    if (submitButton) {
      submitButton.addEventListener("click", () => this._submit());
    }
  }
}

customElements.define("huckleberry-growth-card", HuckleberryGrowthCard);

window.customCards.push({
  type: "huckleberry-growth-card",
  name: "Huckleberry Growth",
  description: "Log weight, height, and head circumference.",
  preview: true,
});

const HISTORY_TABS = [
  ["feeding", "Feeding history", (size) => bottleSvg(size)],
  ["diaper", "Diaper history", (size) => pooSvg(size)],
  ["growth", "Growth history", (size) => rulerSvg(size)],
];
const HISTORY_RANGES = {
  feeding: "Last 7 days",
  diaper: "Last 7 days",
  growth: "Last 30 days",
};

class HuckleberryHistoryCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "", rows: 5 };
  }

  static getConfigForm() {
    return {
      schema: [
        {
          name: "device_id",
          label: "Child device",
          required: true,
          selector: { device: { integration: "huckleberry" } },
        },
        { name: "name", label: "Name (optional)" },
        {
          name: "rows",
          label: "Rows shown",
          selector: { number: { min: 1, max: 20, mode: "box" } },
        },
        {
          name: "always_expanded",
          label: "Always expanded",
          selector: { boolean: {} },
        },
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._type = "feeding";
    this._columns = [];
    this._rows = [];
    this._loading = false;
    this._error = "";
    this._requestId = 0;
    this._expanded = false;
    this._render();
  }

  _alwaysExpanded() {
    return this._config.always_expanded === true;
  }

  setConfig(config) {
    if (!config) {
      throw new Error("Invalid configuration");
    }
    this._config = config;
    if (this._alwaysExpanded()) {
      this._expanded = true;
    }
    this._render();
    this._fetch();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
    this._fetch();
  }

  getCardSize() {
    return 4;
  }

  _rowCount() {
    const parsed = parseInt(this._config.rows, 10);
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 20) : 5;
  }

  _formatWhen(startMs) {
    const date = new Date(startMs);
    const time = date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const now = new Date();
    const startOfDay = (d) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dayDiff = Math.round(
      (startOfDay(now) - startOfDay(date)) / 86400000
    );
    if (dayDiff === 0) {
      return `Today ${time}`;
    }
    if (dayDiff === 1) {
      return `Yesterday ${time}`;
    }
    const day = date.toLocaleDateString([], {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    return `${day} ${time}`;
  }

  async _fetch() {
    const deviceId = this._config.device_id || "";
    if (!this._hass || !deviceId) {
      return;
    }
    const requestId = ++this._requestId;
    const historyType = this._type;
    this._loading = true;
    this._error = "";
    this._render();
    try {
      const result = await this._hass.callWS({
        type: "huckleberry/history",
        device_id: deviceId,
        history_type: historyType,
      });
      if (requestId !== this._requestId) {
        return;
      }
      this._columns = result.columns || [];
      this._rows = result.rows || [];
    } catch (err) {
      if (requestId !== this._requestId) {
        return;
      }
      this._error = `Could not load history: ${err.message || err}`;
      this._columns = [];
      this._rows = [];
    }
    if (requestId === this._requestId) {
      this._loading = false;
      this._render();
    }
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    const alwaysExpanded = this._alwaysExpanded();
    const expanded = alwaysExpanded || this._expanded;

    const rowCount = this._rowCount();
    const visible = this._rows.slice(0, rowCount);
    const fillerCount = Math.max(0, rowCount - visible.length);
    const cellCount = 1 + this._columns.length;
    const fillerRows = Array.from({ length: fillerCount })
      .map(
        () =>
          `<tr class="empty">${"<td>&nbsp;</td>".repeat(cellCount)}</tr>`
      )
      .join("");

    const table =
      this._columns.length > 0
        ? `
    <table>
      <tr><th>When</th>${this._columns.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}</tr>
      ${visible
        .map(
          (r) =>
            `<tr><td>${escapeHtml(this._formatWhen(r.start_ms))}</td>${r.cells
              .map((c) => `<td>${escapeHtml(c)}</td>`)
              .join("")}</tr>`
        )
        .join("")}
      ${fillerRows}
    </table>`
        : "";

    const typeLabel = this._type.charAt(0).toUpperCase() + this._type.slice(1);
    const summaryLine = `${typeLabel} · ${HISTORY_RANGES[this._type]}`;
    const panel = `
          <div class="panel">
            <div class="tabs" role="radiogroup" aria-label="History type">
              ${HISTORY_TABS.map(
                ([value, label, icon]) =>
                  `<button class="tab ${this._type === value ? "selected" : ""}" role="radio" aria-checked="${this._type === value ? "true" : "false"}" data-type="${value}" aria-label="${label}">${icon(30)}</button>`
              ).join("")}
            </div>
            <div class="range">${HISTORY_RANGES[this._type]}</div>
            ${this._loading && this._columns.length === 0 ? `<div class="loading">Loading…</div>` : ""}
            ${table}
          </div>`;

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 0; display: flex; flex-direction: column; gap: 12px; }
        .shell { border-radius: 20px; overflow: hidden; background: var(--card-background-color, #fff); }
        button.tile, div.tile {
          position: relative; overflow: hidden; color: #fff; width: 100%;
          padding: 18px 20px 18px 104px; min-height: 112px; box-sizing: border-box;
          display: flex; flex-direction: column; justify-content: center; text-align: left;
          border: none; font-family: inherit; background: #3498db;
        }
        button.tile { cursor: pointer; }
        div.tile { cursor: default; }
        .tile .wm { position: absolute; left: -8px; top: 50%; transform: translateY(-50%); }
        .tile .tt { font-size: 1.45rem; font-weight: 700; line-height: 1.15; }
        .tile .ts { font-size: 1.05rem; margin-top: 4px; }
        .panel-wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.35s ease; }
        .shell.open .panel-wrap { grid-template-rows: 1fr; }
        .panel-inner { overflow: hidden; }
        .panel { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px 16px; }
        .tabs { display: flex; gap: 8px; }
        button.tab {
          flex: 1; padding: 12px 8px; border-radius: 12px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121);
          display: flex; align-items: center; justify-content: center;
        }
        button.tab.selected {
          background: var(--primary-color, #03a9f4); border-color: transparent; color: #fff;
        }
        .range, .loading { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        table { width: 100%; border-collapse: collapse; color: var(--primary-text-color, #212121); }
        th { font-size: 0.8rem; font-weight: 500; color: var(--secondary-text-color, #727272); text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--divider-color, #e0e0e0); }
        td { font-size: 0.95rem; padding: 10px 8px; border-bottom: 1px solid var(--divider-color, #e0e0e0); vertical-align: top; }
        .error { padding: 0 16px 16px; color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="shell ${expanded ? "open" : ""}">
            ${alwaysExpanded
              ? `<div class="tile" aria-label="History">
              <span class="wm" style="color: rgba(0,0,0,0.22)">${alarmSvg(110)}</span>
              <span class="tt">History</span>
              <span class="ts">${escapeHtml(summaryLine)}</span>
            </div>`
              : `<button class="tile tile-toggle" aria-label="History">
              <span class="wm" style="color: rgba(0,0,0,0.22)">${alarmSvg(110)}</span>
              <span class="tt">History</span>
              <span class="ts">${escapeHtml(summaryLine)}</span>
            </button>`}
            <div class="panel-wrap"><div class="panel-inner">${panel}</div></div>
          </div>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    if (!alwaysExpanded) {
      const toggle = root.querySelector("button.tile-toggle");
      if (toggle) {
        toggle.addEventListener("click", () => {
          this._expanded = !this._expanded;
          this._render();
        });
      }
    }

    root.querySelectorAll("button.tab").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.type === this._type) {
          return;
        }
        this._type = button.dataset.type;
        this._error = "";
        this._fetch();
      });
    });
  }
}

customElements.define("huckleberry-history-card", HuckleberryHistoryCard);

window.customCards.push({
  type: "huckleberry-history-card",
  name: "Huckleberry History",
  description: "Browse feeding, diaper, and growth history.",
  preview: true,
});
