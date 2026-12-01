// Dev panel: sliders for the values in SAND.defaults (sand.js). Loaded only with ?dev.
// Changes apply at once and are kept in localStorage, so a reload keeps them.
// "Copy changes" puts the values that differ from the defaults on the clipboard.
(() => {
  const P = SAND.P, D = SAND.defaults;
  const KEY = "sand-dev";

  // [key, min, max, step, what happens on change]
  const groups = {
    Look: [
      ["grains", 2000, 30000, 500, "reload"],
      ["grainsPhone", 1000, 15000, 500, "reload"],
      ["dprCap", 1, 3, 0.25, "resize"],
      ["grainSize", 0.3, 3, 0.05],
      ["dotAlpha", 0.1, 1, 0.05],
      ["streak", 0, 1, 0.05],
      ["webgl", 0, 1, 1, "reload"],
    ],
    Timing: [
      ["formSpread", 0, 5, 0.1],
      ["formDur", 0.5, 8, 0.1],
      ["hold", 0, 10, 0.1],
      ["crumble", 0.5, 10, 0.1],
      ["settle", 0, 10, 0.1],
    ],
    Build: [
      ["rise", 0, 0.3, 0.01],
      ["sway", 0, 0.2, 0.005],
    ],
    Cursor: [
      ["cursorRadius", 0.01, 0.25, 0.005],
      ["cursorForce", 0, 2, 0.05],
    ],
    Crumble: [
      ["gravity", 0.2, 8, 0.1],
      ["wind", 0, 2, 0.05],
      ["gust", 0, 1, 0.05],
      ["windGrip", 0, 6, 0.1],
      ["drag", 0, 4, 0.1],
      ["lift", 0, 0.08, 0.002],
      ["slide", 0, 1, 0.05],
      ["sag", 0, 0.3, 0.01],
      ["tremble", 0, 4, 0.1],
      ["pieces", 0, 1, 1],
      ["landCrumble", 0, 3, 0.05],
    ],
  };

  const save = () => {
    const diff = {};
    for (const k in D) if (P[k] !== D[k]) diff[k] = P[k];
    localStorage.setItem(KEY, JSON.stringify(diff));
    return diff;
  };

  const css = document.createElement("style");
  css.textContent = `
    .devp { position: fixed; top: 8px; left: 8px; z-index: 10; width: 290px; max-height: calc(100vh - 16px);
      overflow: auto; background: rgba(10,10,14,.88); color: #ddd; font: 11px/1.3 ui-monospace, Menlo, monospace;
      border: 1px solid #333; border-radius: 8px; padding: 8px 10px; backdrop-filter: blur(4px); }
    .devp.min > :not(.devp-head) { display: none; }
    .devp-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .devp-fps { font-weight: bold; }
    .devp h4 { margin: 10px 0 4px; font-size: 11px; color: #8af; text-transform: uppercase; letter-spacing: .1em; }
    .devp label { display: grid; grid-template-columns: 92px 1fr 44px; align-items: center; gap: 6px; margin: 2px 0; }
    .devp label.changed span:first-child { color: #ffb347; }
    .devp input[type=range] { width: 100%; }
    .devp output { text-align: right; }
    .devp button, .devp select { font: inherit; background: #222; color: #ddd; border: 1px solid #444; border-radius: 4px; padding: 2px 6px; cursor: pointer; }
    .devp .row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
    .devp .checks label { grid-template-columns: auto 1fr; }`;
  document.head.append(css);

  const panel = document.createElement("div");
  panel.className = "devp";
  panel.innerHTML = `
    <div class="devp-head"><span class="devp-fps">– fps</span><span class="devp-js"></span>
      <button data-act="min" title="Fold the panel">–</button></div>
    <div class="row">
      <select data-act="shape"><option value="0">tower</option><option value="1">statue</option><option value="2">mountain</option><option value="3">planet</option></select>
      <button data-act="form">Build</button><button data-act="crumble">Crumble</button>
    </div>
    <div class="row">
      <button data-act="copy">Copy changes</button><button data-act="reset">Reset all</button>
    </div>
    <h4>Page layers (cost test)</h4>
    <div class="checks">
      <label><input type="checkbox" data-layer=".light" checked><span>lamps</span></label>
      <label><input type="checkbox" data-blur checked><span>lamps blur (old CSS filter: on = slow)</span></label>
      <label><input type="checkbox" data-layer=".grain" checked><span>noise overlay</span></label>
    </div>`;
  panel.querySelector("[data-blur]").checked = false;

  const rows = {};
  for (const [name, list] of Object.entries(groups)) {
    const h = document.createElement("h4");
    h.textContent = name;
    panel.append(h);
    for (const [k, min, max, step, on] of list) {
      const row = document.createElement("label");
      row.title = on === "reload" ? "Reloads the page" : "";
      row.innerHTML = `<span>${k}${on === "reload" ? " ↻" : ""}</span><input type="range" min="${min}" max="${max}" step="${step}"><output></output>`;
      const input = row.querySelector("input"), out = row.querySelector("output");
      const show = () => {
        input.value = P[k];
        out.textContent = +(+P[k]).toFixed(4);
        row.classList.toggle("changed", P[k] !== D[k]);
      };
      input.addEventListener("input", () => {
        P[k] = +input.value;
        show();
        save();
        if (on === "resize") SAND.hooks.resize();
      });
      input.addEventListener("change", () => { if (on === "reload") location.reload(); });
      row.addEventListener("dblclick", () => { P[k] = D[k]; show(); save(); if (on === "reload") location.reload(); });
      rows[k] = show;
      show();
      panel.append(row);
    }
  }
  const hint = document.createElement("p");
  hint.style.marginTop = "8px";
  hint.style.color = "#888";
  hint.textContent = "Orange = changed. Double-click a row to reset it. ↻ reloads the page.";
  panel.append(hint);
  document.body.append(panel);

  const shapeSel = panel.querySelector("[data-act=shape]");
  shapeSel.value = String((parseInt(new URLSearchParams(location.search).get("shape"), 10) || 0) % 4);
  panel.addEventListener("click", async (e) => {
    const act = e.target.dataset.act;
    if (act === "min") panel.classList.toggle("min");
    if (act === "form") SAND.hooks.restart(+shapeSel.value);
    if (act === "crumble") SAND.hooks.crumble();
    if (act === "reset") { localStorage.removeItem(KEY); location.reload(); }
    if (act === "copy") {
      const text = JSON.stringify(save(), null, 2);
      try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; }
      catch { prompt("Copy these values:", text); }
      setTimeout(() => (e.target.textContent = "Copy changes"), 1500);
    }
  });
  shapeSel.addEventListener("change", () => SAND.hooks.restart(+shapeSel.value));

  panel.addEventListener("change", (e) => {
    const el = e.target;
    if (el.dataset.layer) document.querySelector(el.dataset.layer).style.display = el.checked ? "" : "none";
    if ("blur" in el.dataset) document.querySelector(".light").style.filter = el.checked ? "blur(70px) saturate(1.2)" : "";
  });

  // Frame meter: frames per second, and script time per frame (the part the CPU spends in sand.js)
  const fpsEl = panel.querySelector(".devp-fps"), jsEl = panel.querySelector(".devp-js");
  let n = 0, sumDt = 0, sumJs = 0, worst = 0;
  SAND.hooks.frame = (dt, js, mode) => {
    n++; sumDt += dt; sumJs += js; worst = Math.max(worst, dt);
    if (sumDt < 0.5) return;
    const fps = n / sumDt;
    fpsEl.textContent = `${fps.toFixed(0)} fps · ${SAND.renderer}`;
    fpsEl.style.color = fps > 55 ? "#7f7" : fps > 40 ? "#fd5" : "#f66";
    jsEl.textContent = `js ${(sumJs / n).toFixed(1)} ms · worst ${(worst * 1000).toFixed(0)} ms · ${mode}`;
    n = sumDt = sumJs = worst = 0;
  };
})();
