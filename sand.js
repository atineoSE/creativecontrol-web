// Sand figures: RGB grains form a shape, hold, crumble (slowly, then fast) and rise into the next.
// Shapes are drawn in grey on a hidden canvas; brighter pixels get more grains, which gives shading.

function startSand(statueImg) {
  const canvas = document.querySelector("canvas.sand");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const S = 360; // size of the hidden drawing canvas
  const N = innerWidth < 700 ? 6500 : 14000;

  // ---------- Timing (seconds) ----------
  const FORM_SPREAD = 1.6; // how long the build-up wave takes
  const FORM_DUR = 3.0; // travel time of one grain, swirl included
  const HOLD = 3.4;
  const CRUMBLE = 4.2; // window in which grains let go
  const SETTLE = 1.1; // time for the last grains to land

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

  // The canvas covers the screen, so grains can swirl anywhere. The figure itself sits
  // over .figure-slot, which the CSS places. When the slot moves (scroll, resize), every
  // grain moves with it.
  const slot = document.querySelector(".figure-slot");
  let W = 0, H = 0, box = { x: 0, y: 0, s: 1 };

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  const r0 = new Float32Array(N), a0 = new Float32Array(N); // start, as distance and angle from the figure centre
  const turns = new Float32Array(N), reach = new Float32Array(N); // how far round and how far out each grain swirls
  const arm = new Float32Array(N); // which spiral arm the grain joins mid-flight, with a little spread
  const release = new Float32Array(N), floor = new Float32Array(N);
  const state = new Uint8Array(N); // 0 attached, 1 falling, 2 landed
  const chan = new Uint8Array(N);
  const size = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    chan[i] = i % 3;
    size[i] = (innerWidth < 700 ? 0.8 : 0.95) + Math.random() * (innerWidth < 700 ? 0.6 : 0.8);
    phase[i] = Math.random() * Math.PI * 2;
    // start as a loose pile at the floor
    x[i] = box.x + Math.random() * box.s;
    y[i] = box.y + box.s * (0.97 + Math.random() * 0.02);
  }

  // Tuning aids: ?shape=1 starts on the statue; ?at=2 stops the clock 2 s into the first build
  const params = new URLSearchParams(location.search);
  let shape = (parseInt(params.get("shape"), 10) || 0) % SHAPES.length;
  const AT = parseFloat(params.get("at"));
  let mode = "form";
  let t0 = performance.now() / 1000;

  function beginForm() {
    const T = targets[shape];
    for (let i = 0; i < N; i++) {
      const cx = box.x + box.s / 2, cy = box.y + box.s / 2;
      r0[i] = Math.hypot(x[i] - cx, y[i] - cy);
      a0[i] = Math.atan2(y[i] - cy, x[i] - cx);
      turns[i] = Math.random() < 0.65 ? 1 : 2; // whole turns, so each grain ends at its own place
      reach[i] = 0.15 + Math.random() * 0.85; // some grains stay close, some sweep the whole screen
      arm[i] = ((i % 3) * 2 * Math.PI) / 3 + (Math.random() + Math.random() - 1) * 0.35;
      // bottom of the figure first, so it builds upward
      delay[i] = (1 - T[i * 2 + 1]) * FORM_SPREAD * 0.75 + Math.random() * FORM_SPREAD * 0.25;
      state[i] = 0;
    }
  }

  function beginCrumble() {
    for (let i = 0; i < N; i++) {
      // Few grains let go at first, then more and more: P(released by t) = (t / CRUMBLE)^3
      release[i] = CRUMBLE * Math.cbrt(Math.random());
      vx[i] = (Math.random() - 0.3) * 50;
      vy[i] = -Math.random() * 20;
      floor[i] = 0.965 + Math.random() * 0.03;
      state[i] = 0;
    }
  }

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  beginForm();

  const COLORS = ["#ff2e48", "#2cff86", "#3a6bff"];

  function frame(now) {
    let t = now / 1000 - t0;
    if (AT >= 0) t = Math.min(t, AT);
    const T = targets[shape];
    const nb = measure();
    if (nb.x !== box.x || nb.y !== box.y || nb.s !== box.s) {
      // the slot moved or changed size: carry the loose grains along
      const k = nb.s / box.s;
      for (let i = 0; i < N; i++) {
        x[i] = nb.x + (x[i] - box.x) * k;
        y[i] = nb.y + (y[i] - box.y) * k;
      }
      box = nb;
    }
    const g = box.s * 2.6; // gravity scales with the figure

    if (mode === "form") {
      // Swirl: each grain travels round the figure centre in a spiral. It swings out
      // (up to the edges of the screen), then winds in to its place in the figure.
      const cx = box.x + box.s / 2, cy = box.y + box.s / 2;
      const R = Math.hypot(W, H) * 0.42;
      for (let i = 0; i < N; i++) {
        const k = Math.min(1, Math.max(0, (t - delay[i]) / FORM_DUR));
        const e = ease(k);
        const tx = box.x + T[i * 2] * box.s - cx, ty = box.y + T[i * 2 + 1] * box.s - cy;
        const r1 = Math.hypot(tx, ty), a1 = Math.atan2(ty, tx);
        let da = a1 - a0[i];
        da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; // shortest way round...
        da += turns[i] * 2 * Math.PI; // ...plus whole turns, all the same way
        let a = a0[i] + da * e;
        // Mid-flight, pull the grain onto a spiral arm that turns over time (a galaxy)
        const m = Math.pow(Math.sin(Math.PI * e), 1.5);
        if (m > 0.001) {
          const rr = r0[i] + (r1 - r0[i]) * e + Math.sin(Math.PI * e) * R * reach[i];
          let d = arm[i] + t * 1.1 + (rr / R) * 3.2 - a;
          d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
          a += d * m * 0.85;
        }
        const r = r0[i] + (r1 - r0[i]) * e + Math.sin(Math.PI * e) * R * reach[i];
        x[i] = cx + Math.cos(a) * r;
        y[i] = cy + Math.sin(a) * r * (1 - 0.2 * Math.sin(Math.PI * e)); // flatter mid-flight, reads as depth
      }
      if (t > FORM_SPREAD + FORM_DUR) { mode = "hold"; t0 += t; }
    } else if (mode === "hold") {
      for (let i = 0; i < N; i++) {
        x[i] = box.x + T[i * 2] * box.s + Math.sin(t * 2 + phase[i]) * 0.35;
        y[i] = box.y + T[i * 2 + 1] * box.s + Math.cos(t * 1.7 + phase[i]) * 0.35;
      }
      if (t > HOLD && !still) { mode = "crumble"; t0 += t; beginCrumble(); }
    } else if (mode === "crumble") {
      const dt = 1 / 60;
      for (let i = 0; i < N; i++) {
        if (state[i] === 0) {
          // tremble harder as the grain's moment comes
          const near = Math.max(0, 1 - (release[i] - t) / 1.2);
          x[i] = box.x + T[i * 2] * box.s + Math.sin(t * 9 + phase[i]) * (0.35 + near * 1.2);
          y[i] = box.y + T[i * 2 + 1] * box.s + Math.cos(t * 7 + phase[i]) * (0.35 + near * 0.8);
          if (t >= release[i]) state[i] = 1;
        } else if (state[i] === 1) {
          vy[i] += g * dt;
          x[i] += vx[i] * dt;
          y[i] += vy[i] * dt;
          const fy = box.y + floor[i] * box.s;
          if (y[i] >= fy) {
            // land and slide out a little, so the heap spreads
            y[i] = fy;
            state[i] = 2;
            vx[i] = (Math.random() - 0.5) * box.s * 0.5;
          }
        } else if (state[i] === 2) {
          x[i] += vx[i] * dt;
          vx[i] *= 0.9;
        }
      }
      if (t > CRUMBLE + SETTLE) {
        shape = (shape + 1) % SHAPES.length;
        mode = "form";
        t0 += t;
        beginForm();
      }
    }

    if (mode === "hold") {
      ctx.clearRect(0, 0, W, H);
    } else {
      // Fade the last frame instead of clearing it: moving grains leave short trails
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9;
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = COLORS[c];
      for (let i = c; i < N; i += 3) ctx.fillRect(x[i], y[i], size[i], size[i]);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    if (!still || mode !== "hold") requestAnimationFrame(frame);
  }

  if (still) {
    // No motion: draw the first figure once, in place.
    for (let i = 0; i < N; i++) { x[i] = box.x + targets[shape][i * 2] * box.s; y[i] = box.y + targets[shape][i * 2 + 1] * box.s; }
    mode = "hold";
  }
  // With motion, every frame redraws. Without it, redraw only when the layout changes.
  const redraw = () => { if (still) requestAnimationFrame(frame); };
  addEventListener("resize", () => { resize(); redraw(); });
  addEventListener("scroll", redraw, { passive: true });

  requestAnimationFrame((n) => { t0 = n / 1000; frame(n); });
}

// Load the statue photo first. If it fails, use the drawn profile.
{
  const img = new Image();
  img.src = "img/aphrodite.png";
  img.decode().then(() => startSand(img), () => startSand(null));
}
