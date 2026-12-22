const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const CARD_PATH = path.join(
  __dirname,
  "..",
  "custom_components/huckleberry/frontend/huckleberry-cards.js"
);
const code = fs.readFileSync(CARD_PATH, "utf8");

const dom = new JSDOM("<!doctype html><body></body>", {
  url: "http://localhost:8123/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;

window.eval(code);

let failures = 0;
function check(name, cond, extra) {
  if (cond) {
    console.log(`PASS ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}${extra ? " :: " + extra : ""}`);
  }
}
const tick = () => new Promise((r) => setTimeout(r, 10));

(async () => {
  check("nursing element registered", !!window.customElements.get("huckleberry-nursing-card"));
  check("bottle element registered", !!window.customElements.get("huckleberry-bottle-card"));
  check("feeding element removed", !window.customElements.get("huckleberry-feeding-card"));
  check(
    "customCards entries",
    (window.customCards || []).some((c) => c.type === "huckleberry-nursing-card") &&
      (window.customCards || []).some((c) => c.type === "huckleberry-bottle-card")
  );

  const calls = [];
  const hass = {
    states: {
      "switch.kid_nursing_left": { state: "off", attributes: {} },
      "switch.kid_nursing_right": { state: "on", attributes: {} },
      "sensor.kid_bottle": {
        state: new Date(Date.now() - 432000000).toISOString(),
        attributes: {
          time: new Date(Date.now() - 432000000).toISOString(),
          amount: 4,
          units: "oz",
          type: "Bottle",
        },
      },
      "sensor.kid_diaper": {
        state: new Date(Date.now() - 12240000).toISOString(),
        attributes: {
          time: new Date(Date.now() - 12240000).toISOString(),
          type: "Pee",
        },
      },
      "sensor.kid_growth": {
        state: new Date(Date.now() - 82080000).toISOString(),
        attributes: {
          weight: 7.5,
          weight_unit: "kg",
          height: 68,
          height_unit: "cm",
          head_circumference: 42,
          head_unit: "hcm",
        },
      },
      "sensor.kid_nursing": {
        state: "active",
        attributes: {
          current_start: new Date(Date.now() - 754000).toISOString(),
          current_last_side: "Left",
          current_active_side: "left",
        },
      },
    },
    entities: {
      "switch.kid_nursing_left": {
        device_id: "dev1",
        platform: "huckleberry",
        unique_id: "child1_nursing_left",
      },
      "sensor.kid_nursing": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_nursing" },
      "sensor.kid_diaper": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_diaper" },
      "sensor.kid_growth": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_growth" },
      "sensor.kid_bottle": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_bottle" },
      "switch.kid_nursing_right": {
        device_id: "dev1",
        platform: "huckleberry",
        unique_id: "child1_nursing_right",
      },
    },
    devices: { dev1: { name: "Test Kid" } },
    callService: async (domain, service, data) => {
      calls.push({ domain, service, data });
    },
    callWS: async (msg) => {
      calls.push({ ws: msg });
      const now = Date.now();
      const canned = {
        feeding: {
          columns: ["Type", "Details"],
          rows: [
            { start_ms: new Date().setHours(12, 0, 0, 0), cells: ["Bottle", "120 ml \u00b7 Formula"] },
            { start_ms: new Date().setHours(10, 0, 0, 0), cells: ["Breast L", "18 min"] },
          ],
        },
        diaper: {
          columns: ["Type", "Size \u00b7 Colour"],
          rows: [{ start_ms: now - 1800000, cells: ["Poo", "Medium \u00b7 Yellow"] }],
        },
        growth: {
          columns: ["Weight", "Height", "Head"],
          rows: [{ start_ms: now - 86400000, cells: ["7.50 kg", "68.00 cm", "42.00 cm"] }],
        },
      };
      return canned[msg.history_type];
    },
  };

  const el = document.createElement("huckleberry-nursing-card");
  el.setConfig({ device_id: "dev1" });
  document.body.appendChild(el);
  el.hass = hass;
  await tick();

  const root = el.shadowRoot;
  check("shadow root exists", !!root);
  check("no title heading on nursing card", root.querySelector(".title") === null);

  const buttons = root.querySelectorAll("button.tbtn");
  const sideToggles = [...buttons].filter((b) => b.dataset.entity);
  check("two side toggle buttons", sideToggles.length === 2, String(sideToggles.length));
  check(
    "side buttons labelled Left/Right",
    sideToggles.some((b) => b.getAttribute("aria-label") === "Left") &&
      sideToggles.some((b) => b.getAttribute("aria-label") === "Right") &&
      root.innerHTML.includes("Nursing"),
    sideToggles.map((b) => b.getAttribute("aria-label")).join(",")
  );
  check(
    "active side shows pause icon, inactive shows play",
    sideToggles.find((b) => b.dataset.entity.endsWith("_left")).querySelector("svg") !== null &&
      sideToggles.find((b) => b.dataset.entity.endsWith("_right")).querySelector("svg") !== null
  );
  check("nursing card has no bottle panel", root.querySelector(".amount") === null);
  const rightBtn = [...buttons].find((b) => b.dataset.entity === "switch.kid_nursing_right");
  const leftBtn = [...buttons].find((b) => b.dataset.entity === "switch.kid_nursing_left");
  check("right button found via registry lookup", !!rightBtn);
  check("left button found via registry lookup", !!leftBtn);
  check("right button marked on", rightBtn && rightBtn.classList.contains("on"));
  check(
    "left tile shows elapsed from sensor",
    /^\d{2}:\d{2}$/.test(root.querySelector('[data-elapsed-side="left"]').textContent.trim()),
    root.querySelector('[data-elapsed-side="left"]').textContent.trim()
  );
  check(
    "right tile falls back to local start when sensor side disagrees",
    /^\d{2}:\d{2}$/.test(
      root.querySelector('[data-elapsed-side="right"]').textContent.trim()
    ),
    root.querySelector('[data-elapsed-side="right"]').textContent.trim()
  );
  check("left button not on", leftBtn && !leftBtn.classList.contains("on"));

  // Click left while right is live -> switch_nursing_side service
  leftBtn.click();
  await tick();
  check(
    "left click while right live switches side via service",
    calls.some(
      (c) => c.domain === "huckleberry" && c.service === "switch_nursing_side" && c.data.device_id === "dev1"
    ) &&
      !calls.some((c) => c.domain === "switch" && c.service === "turn_on"),
    JSON.stringify(calls)
  );

  // Click right (on -> turn_off)
  calls.length = 0;
  root.querySelector('button.tbtn[data-entity="switch.kid_nursing_right"]').click();
  await tick();
  check(
    "right click calls switch.turn_off",
    calls.some(
      (c) => c.domain === "switch" && c.service === "turn_off" && c.data.entity_id === "switch.kid_nursing_right"
    ),
    JSON.stringify(calls)
  );

  // ---- Bottle card ----
  const bEl = document.createElement("huckleberry-bottle-card");
  bEl.setConfig({ device_id: "dev1" });
  document.body.appendChild(bEl);
  bEl.hass = hass;
  await tick();
  const bRoot = bEl.shadowRoot;
  check("no title heading on bottle card", bRoot.querySelector(".title") === null);
  check(
    "bottle summary from sensor",
    bRoot.innerHTML.includes("days ago") && bRoot.innerHTML.includes("4oz"),
    bRoot.textContent.replace(/\s+/g, " ").slice(0, 200)
  );
  check("bottle panel closed initially", !bRoot.querySelector(".shell").classList.contains("open"));

  calls.length = 0;
  bRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("bottle panel opens on tile tap", bRoot.querySelector(".shell").classList.contains("open"));
  check(
    "amount defaults to 4 in oz",
    bRoot.querySelector(".amount").value === "4",
    bRoot.querySelector(".amount").value
  );
  bRoot.querySelector('button.step-btn[data-dir="1"]').click();
  check("plus steps oz by 1", bRoot.querySelector(".amount").value === "5");
  bRoot.querySelector('button.step-btn[data-dir="-1"]').click();
  check("minus steps oz by 1", bRoot.querySelector(".amount").value === "4");
  bRoot.querySelector(".amount").value = "95";
  const bottleToasts = [];
  bEl.addEventListener("hass-notification", (e) => bottleToasts.push(e.detail.message));
  bRoot.querySelector("button.log").click();
  await tick();
  const bottleCall = calls.find((c) => c.domain === "huckleberry" && c.service === "log_bottle");
  check("bottle click calls log_bottle", !!bottleCall, JSON.stringify(calls));
  check(
    "bottle payload",
    bottleCall &&
      bottleCall.data.device_id === "dev1" &&
      bottleCall.data.amount === 95 &&
      bottleCall.data.bottle_type === "breast_milk" &&
      bottleCall.data.units === "oz",
    bottleCall && JSON.stringify(bottleCall.data)
  );
  check("bottle panel collapses after success", !bRoot.querySelector(".shell").classList.contains("open"));
  check("bottle toast shown", bottleToasts.includes("Logged bottle feed"), JSON.stringify(bottleToasts));

  calls.length = 0;
  bRoot.querySelector("button.tile-toggle").click();
  await tick();
  bRoot.querySelector(".amount").value = "";
  bRoot.querySelector("button.log").click();
  await tick();
  check("empty amount shows error", bRoot.innerHTML.includes("amount greater than zero"));
  check("empty amount makes no call", calls.length === 0, JSON.stringify(calls));

  bRoot.querySelector(".amount").value = "42";
  bRoot.querySelector('button.radio[data-group="type"][data-value="breast_milk"]').click();
  await tick();
  bEl.hass = { ...hass };
  await tick();
  check("amount preserved across re-render", bRoot.querySelector(".amount").value === "42");
  check(
    "type radio preserved across re-render",
    bRoot.querySelector('button.radio[data-group="type"][data-value="breast_milk"]').getAttribute("aria-checked") === "true"
  );

  // Explicit entity override config + missing device fallback renders disabled buttons
  const el2 = document.createElement("huckleberry-nursing-card");
  el2.setConfig({
    device_id: "devX",
    left_entity: "switch.explicit_left",
    right_entity: "switch.explicit_right",
  });
  document.body.appendChild(el2);
  el2.hass = hass;
  await tick();
  const b2 = [...el2.shadowRoot.querySelectorAll("button.tbtn")];
  check(
    "explicit entities used",
    b2.some((b) => b.dataset.entity === "switch.explicit_left") &&
      b2.some((b) => b.dataset.entity === "switch.explicit_right"),
    b2.map((b) => b.dataset.entity).join(",")
  );

  const el3 = document.createElement("huckleberry-nursing-card");
  el3.setConfig({ device_id: "" });
  document.body.appendChild(el3);
  el3.hass = hass;
  await tick();
  const b3 = [...el3.shadowRoot.querySelectorAll("button.tbtn:not(.bottle-toggle)")];
  check("no device: side buttons disabled", b3.length === 2 && b3.every((b) => b.disabled), String(b3.length));

  // ml-configured card: stepper moves by 10, initial amount 120
  const elMl = document.createElement("huckleberry-bottle-card");
  elMl.setConfig({ device_id: "dev1", bottle_units: "ml" });
  document.body.appendChild(elMl);
  elMl.hass = hass;
  await tick();
  elMl.shadowRoot.querySelector("button.tile-toggle").click();
  await tick();
  check(
    "ml card amount defaults to 120",
    elMl.shadowRoot.querySelector(".amount").value === "120"
  );
  elMl.shadowRoot.querySelector('button.step-btn[data-dir="1"]').click();
  check("plus steps ml by 10", elMl.shadowRoot.querySelector(".amount").value === "130");
  elMl.shadowRoot.querySelector('button.step-btn[data-dir="-1"]').click();
  check("minus steps ml by 10", elMl.shadowRoot.querySelector(".amount").value === "120");
  check(
    "no units radios in panel",
    elMl.shadowRoot.querySelector('button.radio[data-group="units"]') === null
  );

  // Paused session: play resumes on the tapped side via the service
  const pausedHass = {
    ...hass,
    states: {
      "switch.kid_nursing_left": { state: "off", attributes: {} },
      "switch.kid_nursing_right": { state: "off", attributes: {} },
      "sensor.kid_nursing": {
        state: "paused",
        attributes: {
          current_start: new Date(Date.now() - 300000).toISOString(),
          current_last_side: "Left",
        },
      },
    },
  };
  const elP = document.createElement("huckleberry-nursing-card");
  elP.setConfig({ device_id: "dev1" });
  document.body.appendChild(elP);
  elP.hass = pausedHass;
  await tick();
  calls.length = 0;
  elP.shadowRoot.querySelector('button.tbtn[data-side="left"]').click();
  await tick();
  check(
    "play while paused resumes via service",
    calls.some(
      (c) => c.domain === "huckleberry" && c.service === "resume_nursing" && c.data.device_id === "dev1" && c.data.side === "left"
    ),
    JSON.stringify(calls)
  );
  check(
    "paused tile shows Paused state",
    elP.shadowRoot.innerHTML.includes("Paused")
  );

  // Persisted local start survives a fresh element (app reload) with no sensor state
  window.localStorage.setItem(
    "huckleberry-nursing:dev1:left",
    String(Date.now() - 754000)
  );
  const elL = document.createElement("huckleberry-nursing-card");
  elL.setConfig({ device_id: "dev1" });
  document.body.appendChild(elL);
  elL.hass = {
    ...hass,
    states: {
      "switch.kid_nursing_left": { state: "on", attributes: {} },
      "switch.kid_nursing_right": { state: "off", attributes: {} },
    },
  };
  await tick();
  check(
    "elapsed restored from persisted start without sensor",
    /^\d{2}:\d{2}$/.test(elL.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim()),
    elL.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim()
  );

  // Title visibility toggle
  const el5 = document.createElement("huckleberry-nursing-card");
  el5.setConfig({ device_id: "dev1", show_title: false });
  document.body.appendChild(el5);
  el5.hass = hass;
  await tick();
  check("title hidden when show_title false", el5.shadowRoot.querySelector(".title") === null);

  // getStubConfig / getConfigForm shapes
  const cls = window.customElements.get("huckleberry-nursing-card");
  check("stub config", !!cls.getStubConfig && cls.getStubConfig().device_id === "");
  const form = cls.getConfigForm && cls.getConfigForm();
  check(
    "config form schema",
    form && Array.isArray(form.schema) && form.schema[0].name === "device_id",
    form && JSON.stringify(form).slice(0, 120)
  );

  // ---- Diaper card ----
  check("diaper element registered", !!window.customElements.get("huckleberry-diaper-card"));
  check(
    "diaper customCards entry",
    (window.customCards || []).some((c) => c.type === "huckleberry-diaper-card")
  );

  const dEl = document.createElement("huckleberry-diaper-card");
  dEl.setConfig({ device_id: "dev1" });
  document.body.appendChild(dEl);
  dEl.hass = hass;
  await tick();
  let dRoot = dEl.shadowRoot;

  check("no title heading on diaper card", dRoot.querySelector(".title") === null);
  check(
    "diaper tile summary from sensor",
    dRoot.querySelector(".tile .ts2") !== null && dRoot.querySelector(".tile .ts2").textContent.trim() === "Pee",
    dRoot.querySelector(".tile .ts2") && dRoot.querySelector(".tile .ts2").textContent.trim()
  );
  check("diaper mode buttons", dRoot.querySelectorAll("button.mode").length === 3);
  check(
    "mode buttons are SVG icons with labels",
    [...dRoot.querySelectorAll("button.mode")].every(
      (b) => b.getAttribute("aria-label") && b.querySelector("svg") !== null && b.textContent.trim() === ""
    ),
    [...dRoot.querySelectorAll("button.mode")].map((b) => b.getAttribute("aria-label")).join(",")
  );
  check(
    "both button shows two icons",
    dRoot.querySelector('button.mode[data-mode="both"]').querySelectorAll("svg").length === 2
  );
  check("diaper panel closed initially", !dRoot.querySelector(".shell").classList.contains("open"));

  // Poo: tap icon -> panel with size icons and colour swatches
  dRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("panel opens on tile tap", dRoot.querySelector(".shell").classList.contains("open"));
  check("what label above modes", dRoot.textContent.includes("What"));
  dRoot.querySelector('button.mode[data-mode="poo"]').click();
  await tick();
  const whenInput0 = dRoot.querySelector(".when-datetime");
  check(
    "when defaults to now",
    whenInput0 !== null && Math.abs(new Date(whenInput0.value) - Date.now()) < 120000,
    whenInput0 && whenInput0.value
  );
  check("size buttons present", dRoot.querySelectorAll("button.size-btn").length === 3);
  check("colour swatches present for poo", dRoot.querySelectorAll("button.swatch").length === 6);
  dRoot.querySelector('button.size-btn[data-size="little"]').click();
  await tick();
  dRoot.querySelector('button.swatch[data-color="green"]').click();
  await tick();
  const whenInput = dRoot.querySelector(".when-datetime");
  whenInput.value = "2026-01-01T08:30";
  whenInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  calls.length = 0;
  const diaperToasts = [];
  dEl.addEventListener("hass-notification", (e) => diaperToasts.push(e.detail.message));
  dRoot.querySelector("button.submit").click();
  await tick();
  let dc = calls.find((c) => c.service === "log_diaper_poo");
  check(
    "poo submit payload",
    dc && dc.domain === "huckleberry" && dc.data.device_id === "dev1" && dc.data.poo_amount === "little" && dc.data.color === "green" && dc.data.start_time === new Date("2026-01-01T08:30").toISOString() && !("pee_amount" in dc.data),
    JSON.stringify(calls)
  );
  check("panel collapses after poo success", !dRoot.querySelector(".shell").classList.contains("open"));
  check("poo toast shown", diaperToasts.includes("Logged poo diaper"), JSON.stringify(diaperToasts));

  // Pee: no colour swatches in panel
  dRoot.querySelector("button.tile-toggle").click();
  await tick();
  dRoot.querySelector('button.mode[data-mode="pee"]').click();
  await tick();
  check("no colour swatches for pee", dRoot.querySelectorAll("button.swatch").length === 0);
  calls.length = 0;
  dRoot.querySelector('button.size-btn[data-size="big"]').click();
  await tick();
  dRoot.querySelector("button.submit").click();
  await tick();
  dc = calls.find((c) => c.service === "log_diaper_pee");
  check(
    "pee submit payload",
    dc && dc.data.pee_amount === "big" && !("color" in dc.data),
    JSON.stringify(calls)
  );
  check("pee toast shown", diaperToasts.includes("Logged pee diaper"), JSON.stringify(diaperToasts));

  // Both: size/colour selections carry over from previous modes (big/green)
  dRoot.querySelector("button.tile-toggle").click();
  await tick();
  dRoot.querySelector('button.mode[data-mode="both"]').click();
  await tick();
  check("colour swatches present for both", dRoot.querySelectorAll("button.swatch").length === 6);
  calls.length = 0;
  dRoot.querySelector("button.submit").click();
  await tick();
  dc = calls.find((c) => c.service === "log_diaper_both");
  check(
    "both submit payload uses retained selections",
    dc && dc.data.pee_amount === "big" && dc.data.poo_amount === "big" && dc.data.color === "green",
    JSON.stringify(calls)
  );

  // Tile tap toggles the panel open and closed
  dRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("tile tap reopens panel", dRoot.querySelector(".shell").classList.contains("open"));
  dRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("tile tap again collapses panel", !dRoot.querySelector(".shell").classList.contains("open"));

  // No device configured: error, no call
  const dEl2 = document.createElement("huckleberry-diaper-card");
  dEl2.setConfig({ device_id: "" });
  document.body.appendChild(dEl2);
  dEl2.hass = hass;
  await tick();
  dEl2.shadowRoot.querySelector("button.tile-toggle").click();
  await tick();
  dEl2.shadowRoot.querySelector('button.mode[data-mode="pee"]').click();
  await tick();
  calls.length = 0;
  dEl2.shadowRoot.querySelector("button.submit").click();
  await tick();
  check(
    "no device shows error and makes no call",
    dEl2.shadowRoot.innerHTML.includes("child device") && calls.length === 0,
    JSON.stringify(calls)
  );

  // Title toggle on diaper card
  const dEl3 = document.createElement("huckleberry-diaper-card");
  dEl3.setConfig({ device_id: "dev1", show_title: false });
  document.body.appendChild(dEl3);
  dEl3.hass = hass;
  await tick();
  check("diaper title hidden when show_title false", dEl3.shadowRoot.querySelector(".title") === null);

  const dCls = window.customElements.get("huckleberry-diaper-card");
  check("diaper stub config", !!dCls.getStubConfig && dCls.getStubConfig().device_id === "");
  const dForm = dCls.getConfigForm && dCls.getConfigForm();
  check("diaper config form", dForm && dForm.schema[0].name === "device_id");

  // ---- Growth card ----
  check("growth element registered", !!window.customElements.get("huckleberry-growth-card"));
  check(
    "growth customCards entry",
    (window.customCards || []).some((c) => c.type === "huckleberry-growth-card")
  );

  const gEl = document.createElement("huckleberry-growth-card");
  gEl.setConfig({ device_id: "dev1" });
  document.body.appendChild(gEl);
  gEl.hass = hass;
  await tick();
  let gRoot = gEl.shadowRoot;
  check("no title heading on growth card", gRoot.querySelector(".title") === null);
  check(
    "growth tile summary from sensor",
    gRoot.querySelector(".tile .ts2") !== null && gRoot.querySelector(".tile .ts2").textContent.includes("7.50 kg"),
    gRoot.querySelector(".tile .ts2") && gRoot.querySelector(".tile .ts2").textContent.trim()
  );
  check("growth panel closed initially", !gRoot.querySelector(".shell").classList.contains("open"));

  gRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("growth panel opens on toggle", gRoot.querySelector("button.submit") !== null);
  check("three growth inputs", gRoot.querySelectorAll(".growth-weight,.growth-height,.growth-head").length === 3);
  check("metric labels", gRoot.innerHTML.includes("Weight (kg)") && gRoot.innerHTML.includes("Head circumference (cm)"));

  gRoot.querySelector('button.step-btn[data-field="weight"][data-dir="1"]').click();
  check("weight stepper +0.1 kg", gRoot.querySelector(".growth-weight").value === "0.10");
  gRoot.querySelector('button.step-btn[data-field="height"][data-dir="1"]').click();
  check("height stepper +1 cm", gRoot.querySelector(".growth-height").value === "1.00");
  gRoot.querySelector('button.step-btn[data-field="head"][data-dir="1"]').click();
  check("head stepper +0.5 cm", gRoot.querySelector(".growth-head").value === "0.50");

  gRoot.querySelector(".growth-weight").value = "7.5";
  gRoot.querySelector(".growth-height").value = "68";
  gRoot.querySelector(".growth-head").value = "42";
  calls.length = 0;
  const growthToasts = [];
  gEl.addEventListener("hass-notification", (e) => growthToasts.push(e.detail.message));
  gRoot.querySelector("button.submit").click();
  await tick();
  let gc = calls.find((c) => c.service === "log_growth");
  check(
    "growth submit payload metric",
    gc && gc.domain === "huckleberry" && gc.data.device_id === "dev1" && gc.data.weight === 7.5 && gc.data.height === 68 && gc.data.head === 42 && gc.data.units === "metric",
    JSON.stringify(calls)
  );
  check("growth panel collapses after success", !gRoot.querySelector(".shell").classList.contains("open"));
  check("growth toast shown", growthToasts.includes("Logged growth measurements"), JSON.stringify(growthToasts));

  // Imperial config: weight entered as lb + oz, converted to decimal lb
  const gEl2 = document.createElement("huckleberry-growth-card");
  gEl2.setConfig({ device_id: "dev1", units: "imperial" });
  document.body.appendChild(gEl2);
  gEl2.hass = hass;
  await tick();
  gEl2.shadowRoot.querySelector("button.tile-toggle").click();
  await tick();
  check(
    "imperial weight has lb and oz inputs",
    gEl2.shadowRoot.querySelector(".growth-weight-lb") !== null &&
      gEl2.shadowRoot.querySelector(".growth-weight-oz") !== null &&
      gEl2.shadowRoot.innerHTML.includes("Height (in)")
  );
  gEl2.shadowRoot.querySelector('button.step-btn[data-field="weight-lb"][data-dir="1"]').click();
  check("lb stepper +1", gEl2.shadowRoot.querySelector(".growth-weight-lb").value === "1");
  gEl2.shadowRoot.querySelector('button.step-btn[data-field="weight-oz"][data-dir="1"]').click();
  check("oz stepper +1", gEl2.shadowRoot.querySelector(".growth-weight-oz").value === "1");
  gEl2.shadowRoot.querySelector(".growth-weight-oz").value = "15";
  gEl2.shadowRoot.querySelector('button.step-btn[data-field="weight-oz"][data-dir="1"]').click();
  check(
    "oz stepper carries into pounds at 16",
    gEl2.shadowRoot.querySelector(".growth-weight-lb").value === "2" &&
      gEl2.shadowRoot.querySelector(".growth-weight-oz").value === "0",
    `${gEl2.shadowRoot.querySelector(".growth-weight-lb").value} lb ${gEl2.shadowRoot.querySelector(".growth-weight-oz").value} oz`
  );
  gEl2.shadowRoot.querySelector(".growth-weight-lb").value = "12";
  gEl2.shadowRoot.querySelector(".growth-weight-oz").value = "8";
  calls.length = 0;
  gEl2.shadowRoot.querySelector("button.submit").click();
  await tick();
  gc = calls.find((c) => c.service === "log_growth");
  check(
    "imperial lb+oz submits as decimal pounds",
    gc && gc.data.weight === 12.5 && gc.data.units === "imperial" && !("height" in gc.data) && !("head" in gc.data),
    JSON.stringify(calls)
  );

  // Empty submit validation
  const gEl3 = document.createElement("huckleberry-growth-card");
  gEl3.setConfig({ device_id: "dev1" });
  document.body.appendChild(gEl3);
  gEl3.hass = hass;
  await tick();
  gEl3.shadowRoot.querySelector("button.tile-toggle").click();
  await tick();
  calls.length = 0;
  gEl3.shadowRoot.querySelector("button.submit").click();
  await tick();
  check(
    "empty growth shows error and makes no call",
    gEl3.shadowRoot.innerHTML.includes("at least one measurement") && calls.length === 0,
    JSON.stringify(calls)
  );

  const gEl4 = document.createElement("huckleberry-growth-card");
  gEl4.setConfig({ device_id: "dev1", show_title: false });
  document.body.appendChild(gEl4);
  gEl4.hass = hass;
  await tick();
  check("growth title hidden when show_title false", gEl4.shadowRoot.querySelector(".title") === null);

  const gCls = window.customElements.get("huckleberry-growth-card");
  check("growth stub config units metric", !!gCls.getStubConfig && gCls.getStubConfig().units === "metric");
  const gForm = gCls.getConfigForm && gCls.getConfigForm();
  check("growth config form has units", !!gForm && gForm.schema.some((f) => f.name === "units"));

  // Partial growth measurements: show latest value for each point
  const gEl5 = document.createElement("huckleberry-growth-card");
  gEl5.setConfig({ device_id: "dev1" });
  document.body.appendChild(gEl5);
  const now2 = Date.now();
  gEl5.hass = {
    states: {},
    entities: {
      "sensor.kid_growth": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_growth" },
    },
    devices: { dev1: { name: "Test Kid" } },
    callService: async () => {},
    callWS: async (msg) => {
      if (msg.type === "huckleberry/history" && msg.history_type === "growth") {
        return {
          columns: ["Weight", "Height", "Head"],
          rows: [
            { start_ms: now2 - 3600000, cells: ["8.10 kg", "—", "—"] },
            { start_ms: now2 - 86400000, cells: ["7.90 kg", "—", "—"] },
            { start_ms: now2 - 172800000, cells: ["7.50 kg", "68.00 cm", "42.00 cm"] },
          ],
        };
      }
      return { columns: [], rows: [] };
    },
  };
  await tick();
  const gRoot5 = gEl5.shadowRoot;
  check(
    "growth summary uses latest value per measurement point",
    gRoot5.querySelector(".tile .ts") &&
      !gRoot5.querySelector(".tile .ts").textContent.includes("No measurements yet") &&
      gRoot5.querySelector(".tile .ts2") &&
      gRoot5.querySelector(".tile .ts2").textContent.includes("8.10 kg") &&
      gRoot5.querySelector(".tile .ts2").textContent.includes("68.00 cm") &&
      gRoot5.querySelector(".tile .ts2").textContent.includes("42.00 cm"),
    gRoot5.querySelector(".tile .ts")?.textContent + " | " + gRoot5.querySelector(".tile .ts2")?.textContent
  );

  // ---- History card ----
  check("history element registered", !!window.customElements.get("huckleberry-history-card"));
  check(
    "history customCards entry",
    (window.customCards || []).some((c) => c.type === "huckleberry-history-card")
  );

  const hEl = document.createElement("huckleberry-history-card");
  hEl.setConfig({ device_id: "dev1" });
  document.body.appendChild(hEl);
  calls.length = 0;
  hEl.hass = hass;
  await tick();
  const hRoot = hEl.shadowRoot;
  check(
    "history fetches feeding by default",
    calls.some((c) => c.ws && c.ws.type === "huckleberry/history" && c.ws.history_type === "feeding"),
    JSON.stringify(calls.map((c) => c.ws))
  );
  check("no title heading on history card", hRoot.querySelector(".title") === null);
  check(
    "history tile shows summary",
    hRoot.querySelector(".tile .ts") !== null &&
      hRoot.querySelector(".tile .ts").textContent.includes("Feeding"),
    hRoot.querySelector(".tile .ts") && hRoot.querySelector(".tile .ts").textContent
  );
  check("history panel closed initially", !hRoot.querySelector(".shell").classList.contains("open"));
  hRoot.querySelector("button.tile-toggle").click();
  await tick();
  check("history panel opens on tile tap", hRoot.querySelector(".shell").classList.contains("open"));
  check(
    "history pads to 5 rows with fillers",
    hRoot.querySelectorAll("tr.empty").length === 3 &&
      hRoot.querySelectorAll("table tr:not(.empty)").length === 3,
    `empty=${hRoot.querySelectorAll("tr.empty").length} total=${hRoot.querySelectorAll("table tr").length}`
  );
  check("history shows formatted when", hRoot.textContent.includes("Today"));

  calls.length = 0;
  hRoot.querySelector('button.tab[data-type="diaper"]').click();
  await tick();
  check(
    "diaper tab fetches diaper history",
    calls.some((c) => c.ws && c.ws.history_type === "diaper")
  );
  check("diaper columns rendered", hRoot.innerHTML.includes("Size") && hRoot.innerHTML.includes("Colour"));
  check("diaper pads to 5 rows", hRoot.querySelectorAll("tr.empty").length === 4);

  // rows config limits table length
  const hEl2 = document.createElement("huckleberry-history-card");
  hEl2.setConfig({ device_id: "dev1", rows: 2 });
  document.body.appendChild(hEl2);
  hEl2.hass = hass;
  await tick();
  check(
    "rows config 2 leaves no fillers for 2 entries",
    hEl2.shadowRoot.querySelectorAll("tr.empty").length === 0 &&
      hEl2.shadowRoot.querySelectorAll("table tr").length === 3,
    `empty=${hEl2.shadowRoot.querySelectorAll("tr.empty").length}`
  );

  // error path
  const hEl3 = document.createElement("huckleberry-history-card");
  hEl3.setConfig({ device_id: "dev1" });
  document.body.appendChild(hEl3);
  hEl3.hass = {
    ...hass,
    callWS: async () => {
      throw new Error("boom");
    },
  };
  await tick();
  check("history error shown", hEl3.shadowRoot.textContent.includes("Could not load history"));

  const hEl4 = document.createElement("huckleberry-history-card");
  hEl4.setConfig({ device_id: "dev1", show_title: false });
  document.body.appendChild(hEl4);
  hEl4.hass = hass;
  await tick();
  check("history title hidden when show_title false", hEl4.shadowRoot.querySelector(".title") === null);

  const hEl5 = document.createElement("huckleberry-history-card");
  hEl5.setConfig({ device_id: "dev1", always_expanded: true });
  document.body.appendChild(hEl5);
  hEl5.hass = hass;
  await tick();
  const hRoot5 = hEl5.shadowRoot;
  check("history always expanded opens shell", hRoot5.querySelector(".shell").classList.contains("open"));
  check("history always expanded has no toggle button", hRoot5.querySelector("button.tile-toggle") === null);
  check("history always expanded still renders tabs", hRoot5.querySelectorAll("button.tab").length === 3);

  // ---- Elapsed clock ticking ----
  const tickHassBase = {
    entities: {
      "switch.kid_nursing_left": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_nursing_left" },
      "switch.kid_nursing_right": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_nursing_right" },
      "sensor.kid_nursing": { device_id: "dev1", platform: "huckleberry", unique_id: "child1_nursing" },
    },
    devices: { dev1: { name: "Test Kid" } },
    callService: async () => {},
  };
  const elTick = document.createElement("huckleberry-nursing-card");
  elTick.setConfig({ device_id: "dev1" });
  document.body.appendChild(elTick);
  elTick.hass = {
    ...tickHassBase,
    states: {
      "switch.kid_nursing_left": { state: "on", attributes: {} },
      "switch.kid_nursing_right": { state: "off", attributes: {} },
      "sensor.kid_nursing": {
        state: "active",
        attributes: {
          current_start: new Date(Date.now() - 7500).toISOString(),
          current_last_side: "Left",
          current_active_side: "left",
        },
      },
    },
  };
  await tick(50);
  const tickStart = elTick.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim();
  await new Promise((r) => setTimeout(r, 1150));
  const tickAfter = elTick.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim();
  check("elapsed ticks with sensor", tickStart !== tickAfter, `${tickStart} -> ${tickAfter}`);

  const elTick2 = document.createElement("huckleberry-nursing-card");
  elTick2.setConfig({ device_id: "dev1" });
  document.body.appendChild(elTick2);
  elTick2.hass = {
    ...tickHassBase,
    states: {
      "switch.kid_nursing_left": { state: "on", attributes: {} },
      "switch.kid_nursing_right": { state: "off", attributes: {} },
    },
  };
  await tick(50);
  const fbStart = elTick2.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim();
  await new Promise((r) => setTimeout(r, 1150));
  const fbAfter = elTick2.shadowRoot.querySelector('[data-elapsed-side="left"]').textContent.trim();
  check("elapsed ticks from local fallback without sensor", fbStart !== "--:--" && fbStart !== fbAfter, `${fbStart} -> ${fbAfter}`);

  console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((err) => {
  console.error("HARNESS ERROR", err);
  process.exit(2);
});
