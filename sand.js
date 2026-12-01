// Sand figures: RGB grains form a shape, hold, crumble (slowly, then fast) and rise into the next.
// Shapes are drawn in grey on a hidden canvas; brighter pixels get more grains, which gives shading.

// Tunable values. Open the page with ?dev to get sliders for them (dev.js).
// In dev mode, the slider values are kept in localStorage; the live page always uses these defaults.
const SAND = {
  defaults: {
    // look
    grains: 14000, // desktop; needs a reload
    grainsPhone: 6500, // screens narrower than 700px; needs a reload
    dprCap: 1.5, // canvas pixel density limit: 2 is sharper on Retina, but 1.8x more pixels to fill
    grainSize: 1, // scale of every grain
    dotAlpha: 0.9,
    streak: 0.35, // brightness of the streak behind a moving grain; 0 = off
    // timing (seconds)
    formSpread: 1.6, // how long the build-up wave takes
    formDur: 2.4, // travel time of one grain from the pile to its place
    hold: 3.4,
    crumble: 3.8, // window in which grains let go
    settle: 3.2, // time for the sand to slide and settle
    // build (grains rise from the pile to their place, bottom of the figure first)
    rise: 0.05, // how far a grain rises above its place before it drops in (share of the figure)
    sway: 0.03, // sideways wobble on the way up (share of the figure)
    // cursor: moving the pointer through the figure or the sand knocks grains loose
    cursorRadius: 0.06, // reach of the pointer (share of the figure)
    cursorForce: 0.6, // how much of the pointer's speed passes to the grains
    // crumble physics
    gravity: 2.4, // in figure heights per second squared
    wind: 0.5, // in figure widths per second (each crumble adds up to 90% on top)
    gust: 0.45, // how much the wind varies over time
    windGrip: 1.6, // how quickly a flying grain picks up the wind speed
    drag: 0.9, // air drag on the fall
    lift: 0.012, // chance that the wind lifts a light grain off the pile
    slide: 0.45, // chance a grain slides two cells (lower, rougher slopes)
    sag: 0.06, // chance per frame that an undermined grain lets go early
    tremble: 1, // shake before a grain lets go
    pieces: 1, // 1 = parts cut off from the base fall as one piece; 0 = off
    landCrumble: 0.6, // seconds a fallen piece takes to crumble after it lands
    webgl: 1, // 1 = draw with the GPU (fast), 0 = canvas 2D (slow, the fallback); needs a reload
  },
  // dev panel only on this machine (local preview), never on the live site
  dev: new URLSearchParams(location.search).has("dev") &&
    ["localhost", "127.0.0.1", "[::1]", ""].includes(location.hostname),
  hooks: {}, // dev.js calls these: resize, restart
};
SAND.P = Object.assign({}, SAND.defaults, SAND.dev ? JSON.parse(localStorage.getItem("sand-dev") || "{}") : {});

// ---------- WebGL renderer ----------
// Draws every grain as a GPU point, and every streak as a line, in two draw calls.
// Additive blending (ONE, ONE) adds the colours up like the 2D "lighter" mode.
// Returns null if WebGL is not available; the caller then uses canvas 2D.
function makeGL(canvas, COLORS_RGB) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const vs = `
    attribute vec2 pos; attribute float size; attribute float chan;
    uniform vec2 res; uniform float scale; uniform vec3 cols[3];
    varying vec3 col;
    void main() {
      vec2 p = pos / res * 2.0 - 1.0;
      gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
      gl_PointSize = max(1.0, size * scale);
      col = chan < 0.5 ? cols[0] : chan < 1.5 ? cols[1] : cols[2];
    }`;
  const fs = `
    precision mediump float;
    varying vec3 col; uniform float alpha;
    void main() { gl_FragColor = vec4(col * alpha, alpha); }`;
  const sh = (type, src) => {
    const o = gl.createShader(type);
    gl.shaderSource(o, src);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    return o;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const loc = {
    pos: gl.getAttribLocation(prog, "pos"), size: gl.getAttribLocation(prog, "size"), chan: gl.getAttribLocation(prog, "chan"),
    res: gl.getUniformLocation(prog, "res"), scale: gl.getUniformLocation(prog, "scale"),
    cols: gl.getUniformLocation(prog, "cols"), alpha: gl.getUniformLocation(prog, "alpha"),
  };
  gl.uniform3fv(loc.cols, COLORS_RGB.flat());
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  let N = 0, dpr = 1;
  const bufPos = gl.createBuffer(), bufSize = gl.createBuffer(), bufChan = gl.createBuffer();
  const bufLine = gl.createBuffer(), bufLineChan = gl.createBuffer();
  let pos, line, lineChan;

  return {
    init(size, chan) {
      N = size.length;
      pos = new Float32Array(N * 2);
      line = new Float32Array(N * 4);
      lineChan = new Float32Array(N * 2);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufSize);
      gl.bufferData(gl.ARRAY_BUFFER, size, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufChan);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(chan), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
      gl.bufferData(gl.ARRAY_BUFFER, pos.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufLine);
      gl.bufferData(gl.ARRAY_BUFFER, line.byteLength, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufLineChan);
      gl.bufferData(gl.ARRAY_BUFFER, lineChan.byteLength, gl.DYNAMIC_DRAW);
    },
    resize(W, H, d) {
      dpr = d;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.res, W, H);
    },
    draw(x, y, px, py, chan, gs, dotAlpha, streak) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      const bind = (buf, at, n) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, n, gl.FLOAT, false, 0, 0);
      };
      // streaks: from a little behind the last position to the current one
      if (streak > 0) {
        let m = 0;
        for (let i = 0; i < N; i++) {
          const ddx = x[i] - px[i], ddy = y[i] - py[i];
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 > 2.5 && d2 < 6400) {
            line[m * 4] = px[i] - ddx * 0.8; line[m * 4 + 1] = py[i] - ddy * 0.8;
            line[m * 4 + 2] = x[i]; line[m * 4 + 3] = y[i];
            lineChan[m * 2] = lineChan[m * 2 + 1] = chan[i];
            m++;
          }
        }
        if (m) {
          gl.bindBuffer(gl.ARRAY_BUFFER, bufLine);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, line.subarray(0, m * 4));
          gl.bindBuffer(gl.ARRAY_BUFFER, bufLineChan);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineChan.subarray(0, m * 2));
          bind(bufLine, loc.pos, 2);
          bind(bufLineChan, loc.chan, 1);
          gl.disableVertexAttribArray(loc.size);
          gl.vertexAttrib1f(loc.size, 1);
          gl.uniform1f(loc.alpha, streak);
          gl.drawArrays(gl.LINES, 0, m * 2);
        }
      }
      // grains: points centred on the grain
      for (let i = 0; i < N; i++) { pos[i * 2] = x[i]; pos[i * 2 + 1] = y[i]; }
      gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      bind(bufPos, loc.pos, 2);
      bind(bufSize, loc.size, 1);
      bind(bufChan, loc.chan, 1);
      gl.uniform1f(loc.scale, gs * dpr);
      gl.uniform1f(loc.alpha, dotAlpha);
      gl.drawArrays(gl.POINTS, 0, N);
    },
  };
}

function startSand(statueImg) {
  const P = SAND.P;
  const canvas = document.querySelector("canvas.sand");
  if (!canvas) return;
  const COLORS = ["#ff2e48", "#2cff86", "#3a6bff"];
  const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  let glr = null;
  if (P.webgl) {
    try { glr = makeGL(canvas, COLORS.map(rgb)); } catch (e) { console.warn("WebGL failed, using canvas 2D", e); }
  }
  const ctx = glr ? null : canvas.getContext("2d");
  SAND.renderer = glr ? "webgl" : "2d";
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const S = 360; // size of the hidden drawing canvas
  const N = Math.round(innerWidth < 700 ? P.grainsPhone : P.grains);

  // ---------- Shapes ----------

  function vGrad(c, y0, y1, a, b) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  function hGrad(c, x0, x1, a, b) {
    const g = c.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }

  function tower(c) {
    const cx = 180;
    c.fillStyle = hGrad(c, 110, 250, "#fff", "#555");
    // plinth
    c.fillRect(112, 322, 136, 20);
    c.fillRect(124, 308, 112, 16);
    // tapered body
    c.beginPath();
    c.moveTo(cx - 46, 308);
    c.lineTo(cx - 28, 112);
    c.lineTo(cx + 28, 112);
    c.lineTo(cx + 46, 308);
    c.closePath();
    c.fill();
    // gallery and battlements
    c.fillRect(cx - 40, 98, 80, 16);
    for (let i = 0; i < 5; i++) c.fillRect(cx - 40 + i * 17, 84, 10, 16);
    // lantern and spire
    c.fillRect(cx - 14, 60, 28, 26);
    c.beginPath();
    c.moveTo(cx - 18, 62);
    c.lineTo(cx, 12);
    c.lineTo(cx + 18, 62);
    c.closePath();
    c.fill();
    // stone courses, slits and door, cut out
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "rgba(0,0,0,.55)";
    for (let y = 130; y < 308; y += 14) c.fillRect(100, y, 160, 2);
    c.fillStyle = "#000";
    for (const y of [140, 190, 240]) c.fillRect(cx - 3, y, 6, 18);
    c.fillRect(cx - 7, 66, 14, 14);
    c.beginPath();
    c.arc(cx, 290, 11, Math.PI, 0);
    c.lineTo(cx + 11, 308);
    c.lineTo(cx - 11, 308);
    c.fill();
    c.globalCompositeOperation = "source-over";
  }

  function face(c) {
    // Classical profile looking left: straight brow-to-nose line, full lips, strong chin, curls.
    c.beginPath();
    c.moveTo(205, 42);
    c.bezierCurveTo(160, 42, 128, 70, 122, 112); // forehead
    c.quadraticCurveTo(120, 132, 114, 142); // brow
    c.lineTo(90, 198); // the straight Greek nose
    c.quadraticCurveTo(92, 206, 106, 206); // nose tip and nostril
    c.quadraticCurveTo(112, 208, 112, 212);
    c.quadraticCurveTo(104, 218, 108, 224); // upper lip
    c.quadraticCurveTo(114, 227, 112, 230);
    c.quadraticCurveTo(104, 236, 112, 242); // lower lip
    c.quadraticCurveTo(120, 248, 116, 254); // chin dip
    c.quadraticCurveTo(104, 274, 126, 284); // chin
    c.quadraticCurveTo(150, 292, 168, 290); // jaw
    c.lineTo(166, 346); // throat
    c.lineTo(268, 346);
    c.quadraticCurveTo(258, 300, 270, 270); // nape
    c.bezierCurveTo(305, 230, 306, 120, 270, 74); // back of the head
    c.bezierCurveTo(254, 52, 232, 42, 205, 42);
    c.closePath();
    c.fillStyle = hGrad(c, 90, 300, "#fff", "#4a4a4a");
    c.fill();

    // curls over the crown and the back
    const curls = [
      [140, 82, 15], [160, 64, 17], [186, 52, 18], [214, 52, 18], [240, 62, 18],
      [262, 82, 18], [278, 108, 17], [286, 136, 17], [288, 166, 16], [282, 196, 16],
      [272, 224, 15], [262, 250, 14], [160, 92, 13], [190, 80, 14], [220, 82, 15],
      [246, 96, 15], [262, 122, 15], [268, 152, 14], [262, 182, 13], [134, 106, 11],
    ];
    for (const [x, y, r] of curls) {
      const g = c.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "#3a3a3a");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }

    // cut-outs: eye, brow line, ear, lips, jaw shadow
    c.globalCompositeOperation = "destination-out";
    c.strokeStyle = "#000";
    c.lineCap = "round";
    c.lineWidth = 5;
    c.beginPath(); // eye
    c.moveTo(128, 160);
    c.quadraticCurveTo(138, 152, 148, 158);
    c.quadraticCurveTo(138, 166, 128, 160);
    c.stroke();
    c.lineWidth = 4;
    c.beginPath(); // brow
    c.moveTo(120, 146);
    c.quadraticCurveTo(138, 138, 156, 146);
    c.stroke();
    c.beginPath(); // ear
    c.arc(214, 188, 14, -1.9, 1.7);
    c.stroke();
    c.beginPath(); // mouth line
    c.moveTo(108, 229);
    c.lineTo(124, 230);
    c.stroke();
    c.lineWidth = 4;
    c.beginPath(); // headband
    c.moveTo(126, 104);
    c.quadraticCurveTo(200, 70, 280, 140);
    c.stroke();
    c.fillStyle = "rgba(0,0,0,.35)";
    c.beginPath(); // shadow under the jaw
    c.moveTo(130, 286);
    c.quadraticCurveTo(170, 296, 200, 270);
    c.lineTo(200, 346);
    c.lineTo(166, 346);
    c.fill();
    c.globalCompositeOperation = "source-over";
  }

  function mountain(c) {
    const ridge = [
      [6, 336], [70, 236], [96, 252], [150, 150], [186, 64], [214, 118],
      [236, 104], [276, 178], [300, 168], [354, 336],
    ];
    const outline = () => {
      c.beginPath();
      c.moveTo(...ridge[0]);
      for (const p of ridge.slice(1)) c.lineTo(...p);
      c.closePath();
    };
    outline();
    c.fillStyle = vGrad(c, 60, 336, "#ddd", "#333");
    c.fill();
    c.save();
    outline();
    c.clip();
    // snow cap with a ragged lower edge
    c.fillStyle = "#fff";
    c.beginPath();
    c.moveTo(130, 120);
    c.lineTo(150, 146);
    c.lineTo(164, 132);
    c.lineTo(176, 152);
    c.lineTo(192, 128);
    c.lineTo(206, 150);
    c.lineTo(222, 130);
    c.lineTo(240, 146);
    c.lineTo(252, 120);
    c.lineTo(240, 40);
    c.lineTo(140, 40);
    c.fill();
    // shadow faces, light comes from the left
    c.fillStyle = "rgba(0,0,0,.55)";
    for (const poly of [
      [[186, 64], [214, 118], [236, 104], [276, 178], [300, 168], [354, 336], [214, 336], [198, 180]],
      [[70, 236], [96, 252], [104, 336], [80, 336]],
    ]) {
      c.beginPath();
      c.moveTo(...poly[0]);
      for (const p of poly.slice(1)) c.lineTo(...p);
      c.fill();
    }
    c.restore();
  }

  function planet(c) {
    const cx = 180, cy = 184, r = 104, tilt = -0.32;
    const ring = (lw, rx, ry, a) => {
      c.strokeStyle = `rgba(255,255,255,${a})`;
      c.lineWidth = lw;
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      c.stroke();
    };
    const rings = () => {
      ring(12, 168, 40, 0.85);
      ring(5, 146, 34, 0.55);
      ring(3, 186, 45, 0.4);
    };
    // rings behind
    c.save();
    c.translate(cx, cy);
    c.rotate(tilt);
    rings();
    c.restore();
    // sphere with light from the upper left
    const g = c.createRadialGradient(cx - 44, cy - 44, 6, cx, cy, r);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.6, "#9a9a9a");
    g.addColorStop(1, "#2a2a2a");
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
    // cloud bands
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    c.translate(cx, cy);
    c.rotate(tilt);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "rgba(0,0,0,.3)";
    for (const [y, h] of [[-58, 8], [-30, 5], [6, 10], [40, 6], [66, 4]]) c.fillRect(-r, y, 2 * r, h);
    c.restore();
    // rings in front: lower half only
    c.save();
    c.translate(cx, cy);
    c.rotate(tilt);
    c.beginPath();
    c.rect(-200, 0, 400, 100);
    c.clip();
    c.globalCompositeOperation = "source-over";
    rings();
    c.restore();
    // a small moon
    c.fillStyle = "#ddd";
    c.beginPath();
    c.arc(62, 70, 10, 0, Math.PI * 2);
    c.fill();
  }

  // Head of Aphrodite, 325–100 BCE. Cleveland Museum of Art, 1925.736, CC0.
  // img/aphrodite.png is the museum photo cut out, in grey, with stronger local contrast.
  function statue(c) {
    c.drawImage(statueImg, 0, 0, S, S);
  }

  const SHAPES = [tower, statueImg ? statue : face, mountain, planet];

  // Turn a drawing into N grain positions in 0..1 coordinates.
  function sample(draw, curve = 1.7) {
    const off = document.createElement("canvas");
    off.width = off.height = S;
    const c = off.getContext("2d", { willReadFrequently: true });
    draw(c);
    const d = c.getImageData(0, 0, S, S).data;
    const idx = [];
    const w = [];
    for (let i = 0; i < S * S; i++) {
      const a = d[i * 4 + 3] / 255;
      if (a < 0.08) continue;
      idx.push(i);
      w.push(a * (d[i * 4] / 255));
    }
    const out = new Float32Array(N * 2);
    let n = 0;
    while (n < N) {
      const k = (Math.random() * idx.length) | 0;
      if (Math.random() > 0.03 + 0.97 * Math.pow(w[k], curve)) continue; // brighter = denser; a higher curve = more contrast
      out[n * 2] = ((idx[k] % S) + Math.random()) / S;
      out[n * 2 + 1] = (((idx[k] / S) | 0) + Math.random()) / S;
      n++;
    }
    return out;
  }

  // The photo needs a steeper curve than the drawn figures for its features to show.
  const targets = SHAPES.map((draw) => sample(draw, draw === statue && statueImg ? 3.2 : 1.7));

  // ---------- Layout ----------

  // The canvas covers the screen, so thrown grains can fly anywhere. The figure itself sits
  // over .figure-slot, which the CSS places. When the slot moves (scroll, resize), every
  // grain moves with it.
  const slot = document.querySelector(".figure-slot");
  let W = 0, H = 0, box = { x: 0, y: 0, s: 1 };

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, P.dprCap);
    W = innerWidth;
    H = innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    if (glr) glr.resize(W, H, dpr);
    else ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function measure() {
    const r = slot.getBoundingClientRect();
    const s = Math.min(r.width, r.height) || 1;
    return { x: r.left + (r.width - s) / 2, y: r.top + (r.height - s) / 2, s };
  }

  resize();
  box = measure();

  // ---------- Grains ----------

  const x = new Float32Array(N), y = new Float32Array(N);
  const vx = new Float32Array(N), vy = new Float32Array(N);
  const delay = new Float32Array(N), phase = new Float32Array(N);
  const sx = new Float32Array(N), sy = new Float32Array(N); // where the grain starts the build, in box units
  const cur = new Float32Array(N * 2); // the current figure: grain i's place, in box units (0..1)
  const release = new Float32Array(N);
  const state = new Uint8Array(N); // 0 attached, 1 flying, 2 resting on the sand, 3 in a falling piece
  const cell = new Int32Array(N); // grid cell a grain sits in (attached or resting), -1 if none
  const px = new Float32Array(N), py = new Float32Array(N); // last frame's position, for trails
  const chan = new Uint8Array(N);
  const size = new Float32Array(N);
  const weight = new Float32Array(N); // light grains drift with the wind, heavy ones drop
  const sub = new Float32Array(N * 2); // where in its cell a resting grain sits

  for (let i = 0; i < N; i++) {
    chan[i] = i % 3;
    weight[i] = 0.45 + Math.pow(Math.random(), 1.8) * 1.3;
    size[i] = (innerWidth < 700 ? 0.7 : 0.8) + Math.sqrt(weight[i]) * (innerWidth < 700 ? 0.55 : 0.7);
    phase[i] = Math.random() * Math.PI * 2;
    sub[i * 2] = Math.random() - 0.5;
    sub[i * 2 + 1] = Math.random() - 0.5;
    // start as a loose pile at the floor
    x[i] = box.x + Math.random() * box.s;
    y[i] = box.y + box.s * (0.97 - Math.pow(Math.random(), 3) * 0.05);
    px[i] = x[i];
    py[i] = y[i];
  }
  if (glr) glr.init(size, chan);

  // Tuning aids: ?shape=1 starts on the statue; ?at=2 stops the clock 2 s into the first phase;
  // ?crumble=1 skips the build and starts crumbling
  const params = new URLSearchParams(location.search);
  let shape = (parseInt(params.get("shape"), 10) || 0) % SHAPES.length;
  const AT = parseFloat(params.get("at"));
  let mode = "form";
  let t0 = performance.now() / 1000;

  // Give each grain a place in the next figure. Grains and places are both sorted left to
  // right and paired up, so sand rises from the part of the pile right under its place.
  const byGrain = new Uint32Array(N), byPlace = new Uint32Array(N);
  function beginForm() {
    const T = targets[shape];
    for (let i = 0; i < N; i++) {
      sx[i] = (x[i] - box.x) / box.s;
      sy[i] = (y[i] - box.y) / box.s;
      byGrain[i] = byPlace[i] = i;
    }
    byGrain.sort((a, b) => sx[a] - sx[b]);
    byPlace.sort((a, b) => T[a * 2] - T[b * 2]);
    for (let k = 0; k < N; k++) {
      const i = byGrain[k], j = byPlace[k];
      cur[i * 2] = T[j * 2];
      cur[i * 2 + 1] = T[j * 2 + 1];
    }
    for (let i = 0; i < N; i++) {
      // bottom of the figure first, so it builds upward
      delay[i] = (1 - cur[i * 2 + 1]) * P.formSpread * 0.85 + Math.random() * P.formSpread * 0.15;
      state[i] = 0;
    }
  }
  // Before the first build (and for ?crumble / still mode) the figure is the shape as sampled.
  cur.set(targets[shape]);

  // ---------- Sand physics (crumble) ----------
  // A hybrid in the style of falling-sand games: grains fly freely (gravity, wind, weight),
  // but collide against a coarse grid. Cells hold the grains still in the figure and the
  // grains at rest, so loose grains land on the figure and roll down its sides.
  // Grid units are fractions of the figure box, so the grid follows scroll and resize.

  const G = Math.round(Math.sqrt(N) * 1.3); // cells across the figure box
  const CAP = 2; // grains per cell
  const LEFT = 0.7, TOP = 0.3; // grid reaches this far left of and above the box
  const GW = Math.round(G * (1 + 2 * LEFT)), FLOOR_ROW = Math.round(G * (TOP + 0.97));
  const grid = new Uint16Array(GW * (FLOOR_ROW + 1));
  const occ = new Uint8Array(N); // how much of its cell a grain fills: CAP while in the figure (solid), 1 at rest
  let windDir = 1, windStrength = 0;

  const cellOf = (gx, gy) => (gx < 0 || gx >= GW || gy < 0 ? -1 : gy > FLOOR_ROW ? -2 : gy * GW + gx);
  // free: off the grid sideways or above counts as open air; below the floor is solid
  function free(gx, gy) {
    const c = cellOf(gx, gy);
    return c === -1 || (c >= 0 && grid[c] < CAP);
  }
  const gxOf = (px_) => Math.floor(((px_ - box.x) / box.s + LEFT) * G);
  const gyOf = (py_) => Math.floor(((py_ - box.y) / box.s + TOP) * G);
  const xOfCell = (gx, i) => box.x + ((gx + 0.5 + sub[i * 2] * 0.8) / G - LEFT) * box.s;
  const yOfCell = (gy, i) => box.y + ((gy + 0.5 + sub[i * 2 + 1] * 0.8) / G - TOP) * box.s;

  function occupy(i, gx, gy, amount) {
    const c = cellOf(gx, gy);
    cell[i] = c >= 0 ? c : -1;
    occ[i] = c >= 0 ? amount : 0;
    if (c >= 0) grid[c] += amount;
  }
  function vacate(i) {
    if (cell[i] >= 0) grid[cell[i]] -= occ[i];
    cell[i] = -1;
    occ[i] = 0;
  }

  function wind(t, yRel) {
    // gusts change over time and are stronger higher up
    const gust = 1 - P.gust + P.gust * Math.sin(t * 1.3 + yRel * 4) * Math.sin(t * 0.37 + 1);
    return windDir * windStrength * gust * (1.25 - 0.5 * Math.min(1, Math.max(0, yRel)));
  }

  // offset: seconds before the timed decay starts (when the cursor breaks the figure early,
  // the rest of the hold time still runs before the timed decay)
  let crumbleOffset = 0;
  function beginCrumble(offset = 0) {
    crumbleOffset = offset;
    grid.fill(0);
    windDir = Math.random() < 0.5 ? -1 : 1; // the wind picks a side each time
    windStrength = box.s * P.wind * (1 + Math.random() * 0.9);
    const T = cur;
    for (let i = 0; i < N; i++) {
      // Few grains let go at first, then more and more: P(released by t) = (t / P.crumble)^3
      release[i] = offset + P.crumble * Math.cbrt(Math.random());
      state[i] = 0;
      occupy(i, Math.floor((T[i * 2] + LEFT) * G), Math.floor((T[i * 2 + 1] + TOP) * G), CAP);
      ccell[i] = Math.min(CW - 1, Math.max(0, Math.floor((T[i * 2] + LEFT) * CR))) +
        Math.min(CH - 1, Math.max(0, Math.floor((T[i * 2 + 1] + TOP) * CR))) * CW;
    }
    // Parts that float from the start (the planet's moon) are not held up by anything; leave them be.
    chunkAlive.fill(0);
    floating.fill(0);
    support(true);
    for (let i = 0; i < N; i++) floating[i] = reached[ccell[i]] ? 0 : 1;
  }

  // ---------- Support: pieces that lose their base fall ----------
  // On a coarse grid, find the figure's cells that still connect (through other cells of the
  // figure) to its base. Grains in cells that don't connect fall together as one piece, and
  // break into loose sand when the piece hits something.
  const CR = 40; // coarse cells across the figure box
  const CW = Math.round(CR * (1 + 2 * LEFT)), CH = Math.round(CR * (TOP + 1.05));
  const ccount = new Uint16Array(CW * CH), reached = new Uint8Array(CW * CH), queue = new Int32Array(CW * CH);
  const ccell = new Int32Array(N), floating = new Uint8Array(N), chunkOf = new Uint8Array(N);
  const MAXC = 64;
  const chunkDy = new Float32Array(MAXC), chunkVy = new Float32Array(MAXC), chunkAlive = new Uint8Array(MAXC);
  const chunkNd = new Float32Array(MAXC), chunkHit = new Uint8Array(MAXC);
  let baseRow = 0, nextChunk = 0, supportTick = 0;

  function support(init) {
    ccount.fill(0);
    reached.fill(0);
    let low = 0;
    for (let i = 0; i < N; i++) {
      if (state[i] !== 0 || floating[i]) continue;
      ccount[ccell[i]]++;
      if (init) low = Math.max(low, (ccell[i] / CW) | 0);
    }
    if (init) baseRow = low;
    // seeds: the bottom rows of the figure as it was built
    let head = 0, tail = 0;
    for (let r = Math.max(0, baseRow - 1); r <= baseRow; r++)
      for (let c = 0; c < CW; c++) {
        const k = r * CW + c;
        if (ccount[k] && !reached[k]) { reached[k] = 1; queue[tail++] = k; }
      }
    while (head < tail) {
      const k = queue[head++], cx = k % CW, cy = (k / CW) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= CW || ny >= CH) continue;
          const n = ny * CW + nx;
          if (ccount[n] && !reached[n]) { reached[n] = 1; queue[tail++] = n; }
        }
    }
  }

  // Grains still attached but cut off from the base become one falling piece.
  function detach() {
    support(false);
    let k = -1;
    for (let i = 0; i < N; i++) {
      if (state[i] !== 0 || floating[i] || reached[ccell[i]]) continue;
      if (k < 0) {
        k = nextChunk;
        nextChunk = (nextChunk + 1) % MAXC;
        chunkAlive[k] = 1;
        chunkDy[k] = 0;
        chunkVy[k] = 0;
      }
      vacate(i);
      state[i] = 3;
      chunkOf[i] = k;
    }
  }

  // Move the falling pieces. A piece falls as a whole until any of its grains would enter sand,
  // the rest of the figure or the floor. There it stops and crumbles fast, bottom first.
  function stepChunks(t, dt) {
    let any = false;
    for (let k = 0; k < MAXC; k++) {
      if (!chunkAlive[k]) continue;
      any = true;
      chunkVy[k] += P.gravity * dt;
      chunkHit[k] = 0;
    }
    if (!any) return;
    const T = cur;
    // test in steps of at most one cell, so a fast piece doesn't pass through thin sand
    let steps = 1;
    for (let k = 0; k < MAXC; k++) if (chunkAlive[k]) steps = Math.max(steps, Math.ceil(chunkVy[k] * dt * G));
    steps = Math.min(steps, 8);
    for (let s = 1; s <= steps; s++) {
      for (let k = 0; k < MAXC; k++) chunkNd[k] = chunkDy[k] + (chunkVy[k] * dt * s) / steps;
      for (let i = 0; i < N; i++) {
        if (state[i] !== 3 || chunkHit[chunkOf[i]]) continue;
        const k = chunkOf[i];
        const gx = Math.floor((T[i * 2] + LEFT) * G), gy = Math.floor((T[i * 2 + 1] + chunkNd[k] + TOP) * G);
        const c = cellOf(gx, gy);
        if (c === -2 || (c >= 0 && grid[c] > 0)) chunkHit[k] = s; // first step that hits
      }
    }
    for (let k = 0; k < MAXC; k++) {
      if (!chunkAlive[k]) continue;
      if (chunkHit[k]) chunkDy[k] += (chunkVy[k] * dt * (chunkHit[k] - 1)) / steps;
      else chunkDy[k] += chunkVy[k] * dt;
    }
    for (let i = 0; i < N; i++) {
      if (state[i] !== 3) continue;
      const k = chunkOf[i];
      if (chunkHit[k]) {
        // landed: the grain becomes part of the figure again where the piece stopped, and
        // lets go soon (the lower, the sooner; grains with nothing below sag loose anyway)
        T[i * 2 + 1] += chunkDy[k];
        state[i] = 0;
        floating[i] = 1; // not part of the support check any more
        occupy(i, Math.floor((T[i * 2] + LEFT) * G), Math.floor((T[i * 2 + 1] + TOP) * G), CAP);
        release[i] = t + (1 - Math.min(1, T[i * 2 + 1])) * P.landCrumble + Math.random() * P.landCrumble * 0.5;
      }
      x[i] = box.x + T[i * 2] * box.s;
      y[i] = box.y + (T[i * 2 + 1] + (chunkHit[k] ? 0 : chunkDy[k])) * box.s;
    }
    for (let k = 0; k < MAXC; k++) if (chunkHit[k]) chunkAlive[k] = 0;
  }

  function letGo(i, t) {
    vacate(i);
    state[i] = 1;
    vx[i] = wind(t, 0.5) * 0.2 + (Math.random() - 0.5) * box.s * 0.08;
    vy[i] = -Math.random() * box.s * 0.05;
  }

  // Try to roll from (gx, gy) to a lower neighbour, wind side first. Returns the column step, or 0.
  // Sometimes a grain slides two cells, not one: that lowers the slope of the pile from a
  // perfect 45° to a rougher, more natural one.
  function rollDir(gx, gy, prefer) {
    const a = prefer, b = -prefer;
    if (free(gx + a, gy + 1)) return a;
    if (free(gx + b, gy + 1)) return b;
    if (Math.random() < P.slide) {
      if (free(gx + a, gy) && free(gx + 2 * a, gy + 1)) return 2 * a;
      if (free(gx + b, gy) && free(gx + 2 * b, gy + 1)) return 2 * b;
    }
    return 0;
  }

  function stepCrumble(t, dt) {
    const T = cur;
    const g = box.s * P.gravity; // gravity scales with the figure
    const cs = box.s / G; // cell size in pixels
    if (P.pieces && ++supportTick % 4 === 0) detach();
    stepChunks(t, dt);
    for (let i = 0; i < N; i++) {
      const st = state[i];
      if (st === 3) continue; // moved by stepChunks
      if (st === 0) {
        // still part of the figure: tremble harder as the grain's moment comes
        const near = Math.max(0, 1 - (release[i] - t) / 1.2);
        x[i] = box.x + T[i * 2] * box.s + Math.sin(t * 9 + phase[i]) * (0.3 + near) * P.tremble;
        y[i] = box.y + T[i * 2 + 1] * box.s + Math.cos(t * 7 + phase[i]) * (0.3 + near * 0.7) * P.tremble;
        if (t >= release[i]) { letGo(i, t); continue; }
        // undermined: nothing below and to either side, so the grain sags loose early
        const c = cell[i];
        if (c >= 0 && t > 0.4) {
          const gx = c % GW, gy = (c / GW) | 0;
          if (free(gx, gy + 1) && free(gx - 1, gy + 1) && free(gx + 1, gy + 1) && Math.random() < P.sag) letGo(i, t);
        }
      } else if (st === 1) {
        // flying: gravity, air drag, and wind that pushes light grains harder
        const yRel = (y[i] - box.y) / box.s;
        const w = weight[i];
        vx[i] += (wind(t, yRel) - vx[i]) * (P.windGrip / w) * dt;
        vy[i] += g * dt;
        vy[i] -= vy[i] * (P.drag / w) * dt;
        // move in steps of at most one cell, so fast grains don't pass through the sand
        const dx = vx[i] * dt, dy = vy[i] * dt;
        const n = Math.min(10, Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / cs)));
        for (let k = 0; k < n; k++) {
          const nx = x[i] + dx / n, ny = y[i] + dy / n;
          const gx = gxOf(nx), gy = gyOf(ny);
          if (free(gx, gy)) { x[i] = nx; y[i] = ny; continue; }
          // hit sand or the floor: roll off a slope if there is one, else come to rest
          const cgx = gxOf(x[i]), cgy = gyOf(y[i]);
          const prefer = Math.sign(vx[i] + (Math.random() - 0.5) * cs * 20) || 1;
          const r = rollDir(cgx, cgy, prefer);
          if (r !== 0) {
            x[i] += r * cs * 0.9;
            y[i] += cs * 0.6;
            vx[i] = r * Math.max(Math.abs(vx[i]) * 0.6, cs * 12);
            vy[i] *= 0.35;
          } else if (free(cgx, cgy)) {
            state[i] = 2;
            occupy(i, cgx, cgy, 1);
            vx[i] = vy[i] = 0;
          } else {
            // boxed in (inside the figure, or a full cell): wait until the sand around clears
            vx[i] = vy[i] = 0;
          }
          break;
        }
        if (y[i] > box.y + box.s * 2 || Math.abs(x[i] - (box.x + box.s / 2)) > W * 2) vx[i] = vy[i] = 0;
      } else {
        // resting: ease into the cell; start sliding again if the sand below gives way
        const c = cell[i];
        if (c < 0) { state[i] = 1; continue; }
        const gx = c % GW, gy = (c / GW) | 0;
        x[i] += (xOfCell(gx, i) - x[i]) * 0.35;
        y[i] += (yOfCell(gy, i) - y[i]) * 0.35;
        if (free(gx, gy + 1)) { vacate(i); state[i] = 1; vy[i] = 0; vx[i] = 0; }
        else if ((i + Math.floor(t * 60)) % 3 === 0) {
          const r = rollDir(gx, gy, windDir);
          if (r !== 0) { vacate(i); state[i] = 1; vx[i] = r * cs * 14; vy[i] = 0; }
          else if (free(gx, gy - 1)) {
            // on the surface: a gust can lift a light grain and carry it off
            const lift = (Math.abs(wind(t, (y[i] - box.y) / box.s)) / box.s) * P.lift / (weight[i] * weight[i]);
            if (Math.random() < lift) {
              vacate(i);
              state[i] = 1;
              vx[i] = wind(t, 0.5) * 0.6;
              vy[i] = -box.s * (0.15 + Math.random() * 0.25);
            }
          }
        }
      }
    }
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  beginForm();

  // ---------- Cursor ----------
  // Moving the pointer through the built figure breaks it: the figure starts to crumble at
  // once, and grains near the pointer are thrown along its path. The timed decay still runs.
  const ptr = { x: -1e9, y: -1e9, vx: 0, vy: 0, t: -1 };
  const onMove = (cx, cy) => {
    const now = performance.now() / 1000;
    const dt = Math.max(1 / 120, now - ptr.t);
    const fresh = now - ptr.t < 0.15;
    ptr.vx = fresh ? ptr.vx * 0.4 + ((cx - ptr.x) / dt) * 0.6 : 0;
    ptr.vy = fresh ? ptr.vy * 0.4 + ((cy - ptr.y) / dt) * 0.6 : 0;
    ptr.x = cx;
    ptr.y = cy;
    ptr.t = now;
  };
  addEventListener("pointermove", (e) => onMove(e.clientX, e.clientY), { passive: true });
  addEventListener("touchmove", (e) => onMove(e.touches[0].clientX, e.touches[0].clientY), { passive: true });

  function touchesFigure() {
    const r2 = (P.cursorRadius * box.s) ** 2;
    for (let i = 0; i < N; i++) {
      const dx = x[i] - ptr.x, dy = y[i] - ptr.y;
      if (dx * dx + dy * dy < r2) return true;
    }
    return false;
  }

  function pushGrains(t) {
    const rad = P.cursorRadius * box.s, r2 = rad * rad;
    const cap = box.s * 4; // limit the pointer speed passed on, in px/s
    const pvx = Math.max(-cap, Math.min(cap, ptr.vx)) * P.cursorForce;
    const pvy = Math.max(-cap, Math.min(cap, ptr.vy)) * P.cursorForce;
    for (let i = 0; i < N; i++) {
      const dx = x[i] - ptr.x, dy = y[i] - ptr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r2) continue;
      const d = Math.sqrt(d2) || 1, f = 1 - d / rad;
      if (state[i] === 0 || state[i] === 3) letGo(i, t);
      else if (state[i] === 2) { vacate(i); state[i] = 1; vx[i] = vy[i] = 0; }
      // follow the pointer's motion, plus a small push out from its centre; light grains fly further
      const w = weight[i];
      vx[i] += ((pvx - vx[i]) * f * 0.8 + (dx / d) * box.s * 0.25 * f) / w;
      vy[i] += ((pvy - vy[i]) * f * 0.8 + (dy / d) * box.s * 0.25 * f) / w;
    }
  }

  let lastNow = 0;
  function frame(now) {
    const dtFrame = lastNow ? (now - lastNow) / 1000 : 1 / 60;
    lastNow = now;
    const jsStart = SAND.dev ? performance.now() : 0;
    let t = now / 1000 - t0;
    if (AT >= 0) t = Math.min(t, AT);
    const T = cur;
    const nb = measure();
    if (nb.x !== box.x || nb.y !== box.y || nb.s !== box.s) {
      // the slot moved or changed size: carry the loose grains along
      const k = nb.s / box.s;
      for (let i = 0; i < N; i++) {
        x[i] = nb.x + (x[i] - box.x) * k;
        y[i] = nb.y + (y[i] - box.y) * k;
        px[i] = nb.x + (px[i] - box.x) * k;
        py[i] = nb.y + (py[i] - box.y) * k;
      }
      box = nb;
    }

    // The pointer breaks the figure once it is built, and stirs the sand while it crumbles.
    if (!still && mode !== "form" && now / 1000 - ptr.t < 0.12 && !(AT >= 0)) {
      if (mode === "hold" && touchesFigure()) {
        mode = "crumble";
        const left = Math.max(0, P.hold - t); // what is left of the hold still runs
        t0 += t;
        t = 0;
        beginCrumble(left);
      }
      if (mode === "crumble") pushGrains(t);
    }

    if (mode === "form") {
      // Build: each grain rises from the pile to its place, a little above it at first, and
      // drops in. The bottom of the figure fills first.
      for (let i = 0; i < N; i++) {
        const k = Math.min(1, Math.max(0, (t - delay[i]) / P.formDur));
        const e = ease(k), arc = Math.sin(Math.PI * e);
        const ux = sx[i] + (T[i * 2] - sx[i]) * e + arc * P.sway * Math.sin(t * 5 + phase[i]);
        const uy = sy[i] + (T[i * 2 + 1] - sy[i]) * e - arc * P.rise;
        x[i] = box.x + ux * box.s;
        y[i] = box.y + uy * box.s;
      }
      if (t > P.formSpread + P.formDur) { mode = "hold"; t0 += t; }
    } else if (mode === "hold") {
      for (let i = 0; i < N; i++) {
        x[i] = box.x + T[i * 2] * box.s + Math.sin(t * 2 + phase[i]) * 0.35;
        y[i] = box.y + T[i * 2 + 1] * box.s + Math.cos(t * 1.7 + phase[i]) * 0.35;
      }
      if (t > P.hold && !still) { mode = "crumble"; t0 += t; beginCrumble(); }
    } else if (mode === "crumble") {
      if (!(AT >= 0 && t >= AT)) stepCrumble(t, Math.min(1 / 30, Math.max(1 / 240, dtFrame)));
      if (t > crumbleOffset + P.crumble + P.settle) {
        shape = (shape + 1) % SHAPES.length;
        mode = "form";
        t0 += t;
        beginForm();
      }
    }

    // Clear every frame, so grains look the same moving or still. Moving grains get a
    // short faint streak back to where they were, which shows the direction of travel.
    if (glr) glr.draw(x, y, px, py, chan, P.grainSize, P.dotAlpha, P.streak);
    else draw2d();
    px.set(x);
    py.set(y);
    if (SAND.dev && SAND.hooks.frame) SAND.hooks.frame(dtFrame, performance.now() - jsStart, mode);

    if (!still || mode !== "hold") requestAnimationFrame(frame);
  }

  function draw2d() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (let c = 0; c < 3; c++) {
      ctx.strokeStyle = COLORS[c];
      ctx.globalAlpha = P.streak;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = c; i < N; i += 3) {
        const ddx = x[i] - px[i], ddy = y[i] - py[i];
        const d2 = ddx * ddx + ddy * ddy;
        if (d2 > 2.5 && d2 < 6400) {
          ctx.moveTo(px[i] - ddx * 0.8, py[i] - ddy * 0.8);
          ctx.lineTo(x[i], y[i]);
        }
      }
      if (P.streak > 0) ctx.stroke();
      ctx.globalAlpha = P.dotAlpha;
      ctx.fillStyle = COLORS[c];
      const gs = P.grainSize;
      for (let i = c; i < N; i += 3) ctx.fillRect(x[i], y[i], size[i] * gs, size[i] * gs);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  if (params.has("crumble") && !still) {
    // Tuning aid: start with the figure built and go straight to the crumble
    for (let i = 0; i < N; i++) { x[i] = px[i] = box.x + cur[i * 2] * box.s; y[i] = py[i] = box.y + cur[i * 2 + 1] * box.s; }
    mode = "crumble";
    beginCrumble();
  }
  if (still) {
    // No motion: draw the first figure once, in place.
    for (let i = 0; i < N; i++) { x[i] = box.x + cur[i * 2] * box.s; y[i] = box.y + cur[i * 2 + 1] * box.s; }
    mode = "hold";
  }
  // With motion, every frame redraws. Without it, redraw only when the layout changes.
  const redraw = () => { if (still) requestAnimationFrame(frame); };
  addEventListener("resize", () => { resize(); redraw(); });
  addEventListener("scroll", redraw, { passive: true });

  SAND.hooks.resize = resize;
  SAND.hooks.restart = (s) => { shape = s % SHAPES.length; mode = "form"; t0 = lastNow / 1000; beginForm(); };
  SAND.hooks.crumble = () => { mode = "crumble"; t0 = lastNow / 1000; beginCrumble(); };

  requestAnimationFrame((n) => { t0 = n / 1000; frame(n); });
}

// Load the statue photo first. If it fails, use the drawn profile.
{
  const img = new Image();
  img.src = "img/aphrodite.png";
  img.decode().then(() => startSand(img), () => startSand(null));
  if (SAND.dev) {
    const s = document.createElement("script");
    s.src = "dev.js";
    document.body.append(s);
  }
}
