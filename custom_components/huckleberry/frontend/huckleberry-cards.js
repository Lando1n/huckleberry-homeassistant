// Huckleberry dashboard cards.
// Feeding card: toggles nursing per side via the nursing switch entities
// and logs bottle feeds via huckleberry.log_bottle.
// Diaper card: logs pee, poo, or both diapers via the log_diaper_* services.
const BOTTLE_TYPES = [
  ["formula", "Formula"],
  ["breast_milk", "Breast Milk"],
  ["tube_feeding", "Tube Feeding"],
  ["cow_milk", "Cow Milk"],
  ["goat_milk", "Goat Milk"],
  ["soy_milk", "Soy Milk"],
  ["other", "Other"],
];

class HuckleberryFeedingCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "", left_entity: "", right_entity: "" };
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

  _deviceId() {
    if (this._config.device_id) {
      return this._config.device_id;
    }
    // Fall back to the device of an explicitly configured nursing switch,
    // so picking switches in the visual editor is enough to log bottles.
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

  async _toggleSide(entityId, turnOn) {
    this._error = "";
    try {
      await this._hass.callService("switch", turnOn ? "turn_on" : "turn_off", {
        entity_id: entityId,
      });
    } catch (err) {
      this._error = `Could not ${turnOn ? "start" : "stop"} nursing: ${err.message || err}`;
    }
    this._render();
  }

  async _logBottle() {
    this._error = "";
    const amount = Number(this.shadowRoot.querySelector(".amount").value);
    const bottleType = this.shadowRoot.querySelector(".bottle-type").value;
    const units = this.shadowRoot.querySelector(".units").value;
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
    }
    this._render();
  }

  _escape(text) {
    return String(text)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) {
      return;
    }
    // Preserve in-progress bottle form values across re-renders, which
    // happen on every Home Assistant state update.
    const amountInput = root.querySelector(".amount");
    const typeInput = root.querySelector(".bottle-type");
    const unitsInput = root.querySelector(".units");
    const savedAmount = amountInput ? amountInput.value : null;
    const savedType = typeInput ? typeInput.value : null;
    const savedUnits = unitsInput ? unitsInput.value : null;
    const entities = this._entities();
    const leftState = this._state(entities.left);
    const rightState = this._state(entities.right);
    const leftOn = leftState && leftState.state === "on";
    const rightOn = rightState && rightState.state === "on";
    const deviceId = this._deviceId();
    const title =
      this._config.name ||
      (deviceId &&
        this._hass &&
        this._hass.devices &&
        this._hass.devices[deviceId]
          ? this._hass.devices[deviceId].name
          : null) ||
      "Feeding";

    const sideButton = (label, entityId, isOn) => {
      if (!entityId) {
        return `<button class="side" disabled>${label}</button>`;
      }
      return `<button class="side ${isOn ? "on" : ""}" data-entity="${entityId}" data-on="${isOn ? "true" : "false"}">${label}</button>`;
    };

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
        .title { font-size: 1.1rem; font-weight: 500; }
        .row { display: flex; gap: 8px; }
        button.side {
          flex: 1; padding: 12px 8px; border-radius: 8px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        button.side.on {
          background: var(--primary-color, #03a9f4); color: #fff; border-color: transparent;
        }
        button.side:disabled { opacity: 0.5; cursor: default; }
        .bottle { display: flex; gap: 8px; flex-wrap: wrap; align-items: end; }
        .field { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 90px; }
        .field label { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        .field input, .field select {
          padding: 8px; border-radius: 6px; border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        button.log {
          padding: 10px 14px; border-radius: 8px; cursor: pointer;
          border: 1px solid transparent;
          background: var(--primary-color, #03a9f4); color: #fff; font-size: 1rem;
        }
        .error { color: var(--error-color, #db4437); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="title">${this._escape(title)}</div>
          <div class="row">
            ${sideButton("Left breast", entities.left, leftOn)}
            ${sideButton("Right breast", entities.right, rightOn)}
          </div>
          <div class="bottle">
            <div class="field">
              <label>Amount</label>
              <input class="amount" type="number" min="0" step="0.5" value="120" />
            </div>
            <div class="field">
              <label>Type</label>
              <select class="bottle-type">
                ${BOTTLE_TYPES.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Units</label>
              <select class="units">
                <option value="ml">ml</option>
                <option value="oz">oz</option>
              </select>
            </div>
            <button class="log">Log bottle</button>
          </div>
          ${this._error ? `<div class="error">${this._escape(this._error)}</div>` : ""}
        </div>
      </ha-card>
    `;

    if (savedAmount !== null) {
      root.querySelector(".amount").value = savedAmount;
    }
    if (savedType !== null) {
      root.querySelector(".bottle-type").value = savedType;
    }
    if (savedUnits !== null) {
      root.querySelector(".units").value = savedUnits;
    }

    root.querySelectorAll("button.side[data-entity]").forEach((button) => {
      button.addEventListener("click", () => {
        this._toggleSide(button.dataset.entity, button.dataset.on !== "true");
      });
    });
    const logButton = root.querySelector("button.log");
    if (logButton) {
      logButton.addEventListener("click", () => this._logBottle());
    }
  }
}

customElements.define("huckleberry-feeding-card", HuckleberryFeedingCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "huckleberry-feeding-card",
  name: "Huckleberry Feeding",
  description: "Toggle nursing by side and log bottle feeds.",
  preview: true,
});

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const DIAPER_MODES = [
  ["pee", "Pee"],
  ["poo", "Poo"],
  ["both", "Both"],
];
const DIAPER_SIZES = [
  ["little", "Little"],
  ["medium", "Medium"],
  ["big", "Big"],
];
const POO_COLORS = ["yellow", "brown", "black", "green", "red", "gray"];

class HuckleberryDiaperCard extends HTMLElement {
  static getStubConfig() {
    return { device_id: "" };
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
      ],
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this._config = {};
    this._mode = "pee";
    this._error = "";
    this._notice = "";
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
    return 3;
  }

  async _submit() {
    this._error = "";
    this._notice = "";
    const deviceId = this._config.device_id || "";
    if (!deviceId) {
      this._error = "Set the child device in the card configuration.";
      this._render();
      return;
    }
    const size = this.shadowRoot.querySelector(".size").value;
    const color = this.shadowRoot.querySelector(".color").value;
    const labels = { pee: "pee", poo: "poo", both: "pee and poo" };
    try {
      if (this._mode === "pee") {
        await this._hass.callService("huckleberry", "log_diaper_pee", {
          device_id: deviceId,
          pee_amount: size,
        });
      } else if (this._mode === "poo") {
        await this._hass.callService("huckleberry", "log_diaper_poo", {
          device_id: deviceId,
          poo_amount: size,
          color,
        });
      } else {
        await this._hass.callService("huckleberry", "log_diaper_both", {
          device_id: deviceId,
          pee_amount: size,
          poo_amount: size,
          color,
        });
      }
      this._notice = `Logged ${labels[this._mode]} diaper`;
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
    const sizeInput = root.querySelector(".size");
    const colorInput = root.querySelector(".color");
    const savedSize = sizeInput ? sizeInput.value : null;
    const savedColor = colorInput ? colorInput.value : null;

    const deviceId = this._config.device_id || "";
    const title =
      this._config.name ||
      (deviceId &&
        this._hass &&
        this._hass.devices &&
        this._hass.devices[deviceId]
          ? this._hass.devices[deviceId].name
          : null) ||
      "Diaper";

    root.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { overflow: hidden; }
        .content { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
        .title { font-size: 1.1rem; font-weight: 500; }
        .row { display: flex; gap: 8px; }
        button.mode {
          flex: 1; padding: 10px 8px; border-radius: 8px; cursor: pointer;
          border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        button.mode.selected {
          background: var(--primary-color, #03a9f4); color: #fff; border-color: transparent;
        }
        .fields { display: flex; gap: 8px; flex-wrap: wrap; }
        .field { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 120px; }
        .field label { font-size: 0.85rem; color: var(--secondary-text-color, #727272); }
        .field select {
          padding: 8px; border-radius: 6px; border: 1px solid var(--divider-color, #e0e0e0);
          background: var(--card-background-color, #fff);
          color: var(--primary-text-color, #212121); font-size: 1rem;
        }
        .field select:disabled { opacity: 0.5; }
        button.submit {
          padding: 12px 14px; border-radius: 8px; cursor: pointer;
          border: 1px solid transparent;
          background: var(--primary-color, #03a9f4); color: #fff; font-size: 1rem;
        }
        .error { color: var(--error-color, #db4437); font-size: 0.9rem; }
        .notice { color: var(--primary-text-color, #212121); font-size: 0.9rem; }
      </style>
      <ha-card>
        <div class="content">
          <div class="title">${escapeHtml(title)}</div>
          <div class="row">
            ${DIAPER_MODES.map(
              ([value, label]) =>
                `<button class="mode ${this._mode === value ? "selected" : ""}" data-mode="${value}">${label}</button>`
            ).join("")}
          </div>
          <div class="fields">
            <div class="field">
              <label>Size</label>
              <select class="size">
                ${DIAPER_SIZES.map(([value, label]) => `<option value="${value}"${value === "medium" ? " selected" : ""}>${label}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Colour</label>
              <select class="color" ${this._mode === "pee" ? "disabled" : ""}>
                ${POO_COLORS.map(
                  (value) => `<option value="${value}">${value[0].toUpperCase()}${value.slice(1)}</option>`
                ).join("")}
              </select>
            </div>
          </div>
          <button class="submit">Log diaper</button>
          ${this._error ? `<div class="error">${escapeHtml(this._error)}</div>` : ""}
          ${this._notice ? `<div class="notice">${escapeHtml(this._notice)}</div>` : ""}
        </div>
      </ha-card>
    `;

    if (savedSize !== null) {
      root.querySelector(".size").value = savedSize;
    }
    if (savedColor !== null) {
      root.querySelector(".color").value = savedColor;
    }

    root.querySelectorAll("button.mode").forEach((button) => {
      button.addEventListener("click", () => {
        this._mode = button.dataset.mode;
        this._notice = "";
        this._error = "";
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
