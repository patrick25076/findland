// A ring of cards that turns in 3D, with a wide-lens flare at the left and right edges and a soft glow above and below
// in the colour of the card in front. Ported from Warp Carousel by Louis Studios (studios.lou15.com, shared on
// 21st.dev) to plain JavaScript for the static pages. Changed for this site: the stage is see-through so the sky shows
// behind it, cards are painted in the site's own night, glacier and aurora tones and only when they come near the
// front (a few textures, not one per card), and autoplay stops for good once someone touches the ring.
window.WarpCarousel = (() => {
  const CW = 256;
  const CH = 320;
  const CR = 10;
  const FOCAL = 734.103;
  const SLOTS = 8;
  const G = { qA: 0.46401, XLA: 165.774, zA: 35.354, psiA: 1.44638, a1: 1.31454, a2: 1.10948, qB: 0.74999, XB: 204.525, ZB: 355.405, bB: 0.69311, bE: 0.04614, vC: 203.134, aC: 229.26, kB: 0.01087, bP: 0.99129, qPR: 1.01828, bPL: 1.0092, qPL: 1.07139 };

  // Pose of a card at ring offset q (0 front, +1 right, -1 left): centre x, depth behind the front plane, yaw.
  function poseAt(q0) {
    let q = q0;
    if (Math.abs(q) < 1) q -= G.kB * Math.sin(Math.PI * q) ** 2;
    const s = q < 0 ? -1 : 1;
    const a = Math.abs(q);
    const half = CW / 2;
    if (a <= G.qA) {
      const t = a / G.qA;
      const xl = -half + (G.XLA + half) * Math.pow(t, G.a1);
      const zl = G.zA * t ** 4;
      const psi = G.psiA * Math.pow(t, G.a2);
      return [s * (xl + half * Math.cos(psi)), zl + half * Math.sin(psi), s * psi];
    }
    const dXL = ((G.XLA + half) * G.a1) / G.qA;
    const dZL = (G.zA * 4) / G.qA;
    const dps = (G.psiA * G.a2) / G.qA;
    let Hx;
    let Hz;
    if (a <= G.qB) {
      const L = G.qB - G.qA;
      const t = (a - G.qA) / L;
      const hx = G.XLA + CW * Math.cos(G.psiA);
      const hz = G.zA + CW * Math.sin(G.psiA);
      const dhx = dXL - CW * Math.sin(G.psiA) * dps;
      const dhz = dZL + CW * Math.cos(G.psiA) * dps;
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
      const h10 = t ** 3 - 2 * t ** 2 + t;
      const h01 = -2 * t ** 3 + 3 * t ** 2;
      const h11 = t ** 3 - t ** 2;
      Hx = h00 * hx + h10 * L * dhx * G.bB + h01 * G.XB + h11 * L * G.vC * G.bE;
      Hz = h00 * hz + h10 * L * dhz * G.bB + h01 * G.ZB;
    } else {
      const d = a - G.qB;
      Hx = G.XB + G.vC * d + G.aC * d * d;
      Hz = G.ZB;
    }
    const qP = s < 0 ? G.qPL : G.qPR;
    const bP = s < 0 ? G.bPL : G.bP;
    const LP = qP - G.qA;
    const tp = Math.min(1, (a - G.qA) / LP);
    const psi = (2 * tp ** 3 - 3 * tp ** 2 + 1) * G.psiA + (tp ** 3 - 2 * tp ** 2 + tp) * LP * dps * bP + (-2 * tp ** 3 + 3 * tp ** 2) * Math.PI;
    return [s * (Hx - half * Math.cos(psi)), Hz - half * Math.sin(psi), s * psi];
  }

  // Spin curve: ring progress over one step, in reference frames (30 fps).
  const TK = [0, 3, 6, 8, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 45, 55, 70, 88, 110];
  const TB = [0, 0.02175, 0.12069, 0.22549, 0.35493, 0.43254, 0.51436, 0.5952, 0.6751, 0.83199, 0.9709, 1.12669, 1.27958, 1.40975, 1.53561, 1.68385, 1.79183, 1.89191, 1.95233, 2];
  const DRIFT = 0.06511;
  const STEP_FRAMES = 110;
  const SLOPES = (() => {
    const n = TK.length;
    const h = TK.slice(1).map((x, i) => x - TK[i]);
    const dl = h.map((hi, i) => (TB[i + 1] - TB[i]) / hi);
    const d = new Array(n).fill(0);
    for (let k = 1; k < n - 1; k++) {
      if (dl[k - 1] * dl[k] <= 0) d[k] = 0;
      else {
        const w1 = 2 * h[k] + h[k - 1];
        const w2 = h[k] + 2 * h[k - 1];
        d[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k]);
      }
    }
    const v = (dl[0] + dl[n - 2]) / 2;
    d[0] = v;
    d[n - 1] = v;
    return d;
  })();
  function spin(frames) {
    if (frames <= 0) return 0;
    if (frames >= STEP_FRAMES) return 1;
    let i = 0;
    while (i < TK.length - 2 && frames > TK[i + 1]) i++;
    const h = TK[i + 1] - TK[i];
    const t = (frames - TK[i]) / h;
    const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
    const h10 = t ** 3 - 2 * t ** 2 + t;
    const h01 = -2 * t ** 3 + 3 * t ** 2;
    const h11 = t ** 3 - t ** 2;
    return (h00 * TB[i] + h10 * h * SLOPES[i] + h01 * TB[i + 1] + h11 * h * SLOPES[i + 1]) / 2;
  }
  function spinN(frames, n) {
    if (n <= STEP_FRAMES + 0.5) return spin((frames * STEP_FRAMES) / Math.max(1, n));
    const knee = 80;
    if (frames <= knee) return spin(frames);
    return spin(knee + ((frames - knee) * (STEP_FRAMES - knee)) / (n - knee));
  }

  function parseColor(c) {
    const m = /^#([0-9a-f]{3,8})$/i.exec((c || '').trim());
    if (!m) return [255, 255, 255];
    let h = m[1];
    if (h.length <= 4) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

  function bspline(t, out) {
    const it = 1 - t;
    out[0] = (it * it * it) / 6;
    out[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
    out[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
    out[3] = (t * t * t) / 6;
  }
  // Mesh gradient: 42 colours, a 6 by 7 grid read row by row, smoothed with a B-spline. Painted small and scaled up.
  function paintMesh(ctx, w, h, mesh) {
    const grid = mesh.map(parseColor);
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const wx = new Float32Array(w * 4);
    const ix = new Int32Array(w * 4);
    const tmp = [0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w) * 5;
      const i = Math.floor(u);
      bspline(u - i, tmp);
      for (let k = 0; k < 4; k++) {
        wx[x * 4 + k] = tmp[k];
        ix[x * 4 + k] = Math.min(5, Math.max(0, i - 1 + k));
      }
    }
    const row = new Float32Array(18);
    for (let y = 0; y < h; y++) {
      const v = ((y + 0.5) / h) * 6;
      const j = Math.floor(v);
      bspline(v - j, tmp);
      row.fill(0);
      for (let k = 0; k < 4; k++) {
        const jj = Math.min(6, Math.max(0, j - 1 + k));
        for (let i = 0; i < 6; i++) {
          const c = grid[jj * 6 + i];
          row[i * 3] += c[0] * tmp[k];
          row[i * 3 + 1] += c[1] * tmp[k];
          row[i * 3 + 2] += c[2] * tmp[k];
        }
      }
      for (let x = 0; x < w; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let k = 0; k < 4; k++) {
          const wgt = wx[x * 4 + k];
          const i3 = ix[x * 4 + k] * 3;
          r += row[i3] * wgt;
          g += row[i3 + 1] * wgt;
          b += row[i3 + 2] * wgt;
        }
        const o = (y * w + x) * 4;
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const fontStr = (weight, px, family) => `${weight} ${px}px ${family}`;
  function sizeForCap(ctx, weight, family, cap, sample = '0') {
    ctx.font = fontStr(weight, 100, family);
    const asc = ctx.measureText(sample).actualBoundingBoxAscent || 71;
    return (cap / asc) * 100;
  }

  const meshCanvas = document.createElement('canvas');
  function paintCard(cv, card, family) {
    const w = cv.width;
    const h = cv.height;
    const ctx = cv.getContext('2d');
    const k = w / CW;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    meshCanvas.width = Math.max(40, Math.round(w / 5));
    meshCanvas.height = Math.round((meshCanvas.width * h) / w);
    paintMesh(meshCanvas.getContext('2d'), meshCanvas.width, meshCanvas.height, card.mesh);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(meshCanvas, 0, 0, w, h);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.textBaseline = 'alphabetic';
    const white = [255, 255, 255];
    const accent = parseColor(card.accent);

    ctx.strokeStyle = rgba(white, 0.12);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, CW - 1, CH - 1, CR);
    ctx.stroke();

    const small = sizeForCap(ctx, 400, family, 8.6, 'H');
    ctx.font = fontStr(400, small, family);
    ctx.fillStyle = rgba(white, 0.92);
    card.title.split('\n').slice(0, 2).forEach((ln, i) => ctx.fillText(ln, 17, 37 + i * 15));
    if (card.footer) {
      const fpx = sizeForCap(ctx, 400, family, 6.6, 'H');
      ctx.font = fontStr(400, fpx, family);
      ctx.fillStyle = rgba(white, 0.72);
      ctx.fillText(card.footer, 17, 295);
    }

    const big = sizeForCap(ctx, 300, family, 50);
    ctx.font = fontStr(300, big, family);
    const value = card.value || '';
    const vw = ctx.measureText(value).width;
    const detail = card.detail || 'none';
    const centre = detail === 'wave' ? 112 : detail === 'cross' ? 106 : 127;
    const x0 = centre - vw / 2;
    const n0 = parseColor(card.numeral[0]);
    const n1 = parseColor(card.numeral[1]);
    const grad = ctx.createLinearGradient(x0, 0, x0 + vw, 0);
    grad.addColorStop(0, rgba(n0, 1));
    grad.addColorStop(1, rgba(n1, 1));
    const lab = card.labels || [];

    if (detail === 'ring') {
      for (let i = 0; i < 132; i++) {
        const a = (i / 132) * Math.PI * 2 - Math.PI / 2;
        const seedLen = 0.5 + 0.5 * Math.sin(i * 12.9898) * Math.sin(i * 4.1414 + 1.3);
        const top = 0.5 + 0.5 * Math.cos(a + Math.PI / 2);
        const len = 4 + 4.5 * Math.abs(seedLen) + 2 * top;
        ctx.strokeStyle = rgba(accent, 0.22 + 0.5 * top * top);
        ctx.lineWidth = 1.0 + 0.7 * top;
        ctx.beginPath();
        ctx.moveTo(126 + Math.cos(a) * 68, 156 + Math.sin(a) * 68);
        ctx.lineTo(126 + Math.cos(a) * (68 + len), 156 + Math.sin(a) * (68 + len));
        ctx.stroke();
      }
    } else if (detail === 'slider') {
      const pct = Math.max(0, Math.min(1, card.knob == null ? 0.5 : card.knob));
      const xa = 24;
      const xb = 232;
      const y = 197.5;
      const kx = xa + 4 + (xb - xa - 8) * pct;
      const lg = ctx.createLinearGradient(xa, 0, xb, 0);
      lg.addColorStop(0, rgba(accent, 0.15));
      lg.addColorStop(Math.max(0.01, Math.min(0.99, (kx - xa) / (xb - xa))), rgba(accent, 0.85));
      lg.addColorStop(1, rgba(accent, 0.35));
      ctx.fillStyle = lg;
      ctx.fillRect(xa, y - 0.6, xb - xa, 1.2);
      ctx.save();
      ctx.shadowColor = rgba(accent, 0.95);
      ctx.shadowBlur = 9 * k;
      ctx.fillStyle = rgba(white, 1);
      ctx.beginPath();
      ctx.arc(kx, y, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const lpx = sizeForCap(ctx, 400, family, 5.4, 'H');
      ctx.font = fontStr(400, lpx, family);
      ctx.fillStyle = rgba(white, 0.62);
      if (lab[0]) ctx.fillText(lab[0], 22, 212);
      if (lab[1]) {
        ctx.textAlign = 'right';
        ctx.fillText(lab[1], 234, 212);
        ctx.textAlign = 'left';
      }
    } else if (detail === 'wave') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.arc(27, 157, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(white, 0.75);
      ctx.lineWidth = 0.9;
      const plus = (px, py, r) => {
        ctx.beginPath();
        ctx.moveTo(px - r, py);
        ctx.lineTo(px + r, py);
        ctx.moveTo(px, py - r);
        ctx.lineTo(px, py + r);
        ctx.stroke();
      };
      plus(27, 157, 3);
      plus(199, 157, 3);
      for (let i = 0; i < 56; i++) {
        const x = 43 + i * 3;
        const r1 = Math.abs(Math.sin(i * 1.7 + 0.4) * Math.cos(i * 0.53));
        const hh = 1.5 + 6.5 * r1;
        const mark = i === 23;
        ctx.fillStyle = mark ? rgba(accent, 0.95) : rgba(white, 0.3);
        ctx.fillRect(x, 204 - (mark ? 8 : hh), mark ? 1.4 : 0.9, mark ? 16 : hh * 2);
      }
    } else if (detail === 'cross') {
      ctx.fillStyle = rgba(white, 0.26);
      ctx.fillRect(105.5, 66, 0.8, 182);
      ctx.fillRect(12, 156.5, 186, 0.8);
      const badge = (x, y, t) => {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(white, 0.75);
        ctx.font = fontStr(500, 4.6, family);
        ctx.textAlign = 'center';
        ctx.fillText(t, x, y + 1.6);
        ctx.textAlign = 'left';
      };
      if (lab[1]) badge(28, 137, lab[1]);
      if (lab[2]) badge(181, 170, lab[2]);
      if (lab[0]) {
        ctx.font = fontStr(400, 5.6, family);
        const tw = ctx.measureText(lab[0]).width;
        const px = 239 - tw - 10;
        ctx.fillStyle = rgba(white, 0.1);
        ctx.beginPath();
        ctx.roundRect(px, 25, tw + 10, 11.5, 3);
        ctx.fill();
        ctx.fillStyle = rgba(white, 0.6);
        ctx.fillText(lab[0], px + 5, 32.8);
      }
    }

    ctx.save();
    ctx.shadowColor = rgba(n1, 0.35);
    ctx.shadowBlur = 10 * k;
    ctx.font = fontStr(300, big, family);
    ctx.fillStyle = grad;
    ctx.fillText(value, x0, 186);
    ctx.restore();
  }

  // The glow a card casts above and below the ring, as one whole soft ellipse: [centre u, half width, strength].
  function glowShape(pose) {
    const [px, pz, ps] = pose;
    const c = Math.cos(ps);
    const sn = Math.sin(ps);
    if (c <= 0.02) return [0, 1, 0];
    const A = px;
    const B = FOCAL + pz;
    const tNear = B - 0.5 * CW * Math.abs(sn);
    let m = 0;
    let mx = 0;
    let mxx = 0;
    for (let u = -360; u <= 360; u += 3) {
      const h = Math.exp(-((Math.abs(u - 9) / 138) ** 4));
      if (h < 0.003) continue;
      const k = u / 1.8 / FOCAL;
      const den = sn * k - c;
      if (Math.abs(den) < 1e-4) continue;
      const s = (A - B * k) / den;
      const t = B + s * sn;
      if (t < 4) continue;
      if ((u / 1.8 / FOCAL) * t * sn - t * c >= 0) continue;
      const dsdk = (B * c - A * sn) / (den * den);
      const soft = Math.min(Math.abs(dsdk / FOCAL) * 2.2, 40) + 0.5;
      const cov = Math.max(0, Math.min(1, (CW * 0.5 - Math.abs(s)) / soft + 0.5));
      if (cov <= 0) continue;
      const near = Math.min(1, FOCAL / t);
      const rel = Math.exp(-((Math.max(t - tNear, 0) / 36) ** 1.5));
      const w = cov * near * near * rel * c * h;
      m += w;
      mx += w * u;
      mxx += w * u * u;
    }
    if (m < 0.5) return [0, 1, 0];
    const mu = mx / m;
    const sd = Math.sqrt(Math.max(1, mxx / m - mu * mu));
    const r = Math.max(6, sd / 0.581);
    return [mu, r, (m * 3) / (1.813 * r)];
  }

  const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

  // Premultiplied output over a see-through stage: the page's sky shows wherever no card or glow is.
  const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform vec2 uRes;
uniform float uUnit;
uniform vec4 uPose[8];
uniform vec3 uGlowCol[8];
uniform vec3 uGlowShape[8];
uniform float uWarp;
uniform float uMix;
out vec4 outColor;
const float F = ${FOCAL.toFixed(2)};
const float CW = ${CW.toFixed(1)};
const float CH = ${CH.toFixed(1)};
const float CR = ${CR.toFixed(1)};
float lensH(float a){
  if (a <= 232.0) return a;
  float k[9] = float[9](232.0, 238.0, 245.0, 253.0, 262.0, 275.0, 295.0, 325.0, 360.0);
  float d[9] = float[9](1.1759, 1.0671, 1.0156, 1.0965, 0.6487, 0.2700, -0.1991, -0.4782, -0.0318);
  float s = 232.0;
  for (int i = 0; i < 8; i++){
    if (a <= k[i]) break;
    float x = min(a, k[i+1]);
    float t = (x - k[i]) / (k[i+1] - k[i]);
    s += (x - k[i]) * mix(1.0, mix(d[i], d[i+1], t * 0.5), uWarp);
  }
  if (a > 360.0) s += (a - 360.0) * mix(1.0, d[8], uWarp);
  return s;
}
float lensS(float a){
  float t = clamp((a - 262.0) / 93.0, 0.0, 2.0);
  return 1.0 + uWarp * (0.42 * pow(t, 1.5) + 0.045 * smoothstep(320.0, 360.0, a));
}
float sdRound(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
vec4 shadeCard(vec4 pose, vec2 ps, float fx, float fy, out float depth){
  depth = 1e9;
  if (pose.w < 0.0) return vec4(0.0);
  float k = ps.x / F;
  float c = cos(pose.z), sn = sin(pose.z);
  float den = sn * k - c;
  if (abs(den) < 1e-5) return vec4(0.0);
  float A = pose.x, B = F + pose.y;
  float s = (A - B * k) / den;
  float t = B + s * sn;
  if (t < 4.0) return vec4(0.0);
  float y = t * ps.y / F;
  float dsdk = (B * c - A * sn) / (den * den);
  float fs = min(abs(dsdk / F) * fx, 48.0);
  float fyc = min(t / F * fy, 48.0);
  vec2 p = vec2(s, y);
  float d = sdRound(p, vec2(CW, CH) * 0.5, CR);
  vec2 q = abs(p) - vec2(CW, CH) * 0.5 + CR;
  vec2 n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  if (q.x > 0.0 && q.y > 0.0) n = normalize(q);
  float fp = length(vec2(fs * n.x, fyc * n.y)) + 1e-4;
  if (d > fp) return vec4(0.0);
  float cov = clamp(0.5 - d / fp, 0.0, 1.0);
  if (cov <= 0.0) return vec4(0.0);
  vec2 uv = vec2(s / CW + 0.5, 0.5 - y / CH);
  vec4 tex = textureGrad(uTex, vec3(uv, pose.w), vec2(fs / CW, 0.0), vec2(0.0, fyc / CH));
  depth = t;
  return vec4(tex.rgb, 1.0) * cov;
}
vec4 scene(vec2 ps, float fx, float fy, int base){
  vec4 col[4];
  float dep[4];
  for (int i = 0; i < 4; i++) col[i] = shadeCard(uPose[base + i], ps, fx, fy, dep[i]);
  for (int i = 0; i < 3; i++)
    for (int j = 0; j < 3; j++)
      if (j < 3 - i && dep[j] > dep[j+1]) {
        float td = dep[j]; dep[j] = dep[j+1]; dep[j+1] = td;
        vec4 tc = col[j]; col[j] = col[j+1]; col[j+1] = tc;
      }
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 4; i++) acc += (1.0 - acc.a) * col[i];
  return acc;
}
vec4 glowAt(vec2 pu, float halfH, int base){
  vec4 sum = vec4(0.0);
  float gH = min(halfH, 288.0);
  float dy = min(abs((gH - 11.0) - pu.y), abs(pu.y + (gH - 12.0)));
  if (dy > 40.0) return sum;
  for (int i = 0; i < 4; i++){
    vec3 sh = uGlowShape[base + i];
    if (sh.z <= 0.0) continue;
    float E = exp(-pow(abs(pu.x - sh.x) / sh.y, 4.0));
    if (E < 0.002) continue;
    float v = exp(-pow(dy / (18.5 * (0.45 + 0.55 * sqrt(E))), 3.0));
    float w = sh.z * E * v;
    sum += vec4(uGlowCol[base + i] * w, w);
  }
  return sum;
}
vec4 stage(vec2 pu, float halfH, int base){
  vec4 g = glowAt(pu, halfH, base);
  if (g.a <= 0.0) return vec4(0.0);
  float I = clamp(g.a, 0.0, 1.0) * 0.8;
  vec3 w = pow(vec3(I), vec3(0.8, 1.6, 1.0));
  return vec4(g.rgb / g.a * w, max(w.r, max(w.g, w.b)));
}
vec4 render(vec2 pu, float halfH, int base){
  float au = min(abs(pu.x), 360.0);
  float px = 1.0 / uUnit;
  vec4 bg = stage(pu, halfH, base);
  if (au < 236.0 || uWarp <= 0.0) {
    vec4 c = scene(pu, px, px, base);
    return c + (1.0 - c.a) * bg;
  }
  float e = 0.064 * uWarp * smoothstep(275.0, 360.0, au);
  float S0 = lensS(au);
  float sg = pu.x < 0.0 ? -1.0 : 1.0;
  float blur = 1.0 + 30.0 * pow(smoothstep(240.0, 340.0, au), 1.5) * uWarp;
  float fyb = 1.0 + 15.0 * smoothstep(280.0, 352.0, au) * uWarp;
  float gain = 1.0 + 0.17 * smoothstep(285.0, 350.0, au) * uWarp;
  vec3 acc;
  float aa = 0.0;
  for (int ch = 0; ch < 3; ch++){
    float off = uWarp * (ch == 0 ? -20.92 : (ch == 1 ? 0.0 : 11.91));
    float h = lensH(au) + off * smoothstep(289.8, 344.9, au);
    float h0 = lensH(au - 0.5) + off * smoothstep(289.8, 344.9, au - 0.5);
    float h1 = lensH(au + 0.5) + off * smoothstep(289.8, 344.9, au + 0.5);
    float fx = px * max(abs(h1 - h0), 0.02) * blur;
    float S = S0 * (ch == 0 ? 1.0 + e : (ch == 1 ? 1.0 : 1.0 - e));
    vec4 c = scene(vec2(sg * h, pu.y / S), fx, px / S * fyb, base);
    c.rgb = min(c.rgb * gain, vec3(c.a));
    vec4 o = c + (1.0 - c.a) * bg;
    acc[ch] = o[ch];
    aa = max(aa, o.a);
  }
  return vec4(min(acc, vec3(aa)), aa);
}
void main(){
  vec2 pu = (gl_FragCoord.xy - 0.5 * uRes) / uUnit;
  float halfH = 0.5 * uRes.y / uUnit;
  vec4 col = render(pu, halfH, 0);
  if (uMix > 0.0) col = mix(col, render(pu, halfH, 4), uMix);
  outColor = col;
}`;

  function createGL(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    for (const n of ['uTex', 'uRes', 'uUnit', 'uPose', 'uGlowCol', 'uGlowShape', 'uWarp', 'uMix']) loc[n] = gl.getUniformLocation(prog, n);
    return { gl, prog, tex: gl.createTexture(), loc, aniso: gl.getExtension('EXT_texture_filter_anisotropic') };
  }

  const mod = (a, n) => ((a % n) + n) % n;

  // wrap: the element that holds a <canvas>. o: { cards, index, autoplay, interval, step, warp, font, onIndexChange }.
  function mount(wrap, o) {
    const canvas = wrap.querySelector('canvas');
    const st = createGL(canvas);
    if (!st) return null;
    const { gl, prog, loc } = st;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const font = o.font || 'Geist, system-ui, sans-serif';
    const gap = Math.max(0.5, o.interval || 3.6667);
    const stepN = Math.max(1, Math.round(o.step || 1));
    const warp = o.warp == null ? 1 : o.warp;
    let autoplay = !!o.autoplay && !reduced;
    let list = [];
    let realCount = 0;
    let N = 0;
    let glowCols = [];
    let current = o.index || 0;
    const L = { P: current, from: current, to: current, t0: 0, n: STEP_FRAMES, v: 0, mode: 'rest', nextAuto: Infinity, fadeFrom: current, fadeT0: 0, dragX: 0, dragP: 0, downX: 0, moved: false, lastT: 0, visible: false, hiddenAt: 0 };

    const scratch = document.createElement('canvas');
    let texW = 0;
    let slotCard = new Array(SLOTS).fill(-1);
    let slotUsed = new Array(SLOTS).fill(0);
    let mipDirty = false;
    let tick = 0;
    const resetSlots = () => { slotCard = new Array(SLOTS).fill(-1); slotUsed = new Array(SLOTS).fill(0); };

    function setCards(cards) {
      list = [];
      while (list.length < 4) list.push(...cards);
      realCount = cards.length;
      N = list.length;
      glowCols = list.map((c) => parseColor(c.glow).map((x) => x / 255));
      resetSlots();
    }
    setCards(o.cards);

    function allocate(w) {
      texW = w;
      scratch.width = w;
      scratch.height = Math.round((w * CH) / CW);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, st.tex);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, scratch.width, scratch.height, SLOTS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (st.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, st.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      resetSlots();
    }

    // The texture slot holding card c, painting it into the least recently used slot when it is not there yet.
    function ensure(c) {
      let s = slotCard.indexOf(c);
      if (s < 0) {
        s = 0;
        for (let i = 1; i < SLOTS; i++) if (slotUsed[i] < slotUsed[s]) s = i;
        paintCard(scratch, list[c], font);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, st.tex);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, s, scratch.width, scratch.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, scratch);
        slotCard[s] = c;
        mipDirty = true;
      }
      slotUsed[s] = tick;
      return s;
    }

    let W = 0;
    let H = 0;
    let unit = 1;
    const span = () => (wrap.clientWidth < 700 ? 500 : 720);
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(2, Math.round(wrap.clientWidth * dpr));
      H = Math.max(2, Math.round(wrap.clientHeight * dpr));
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      unit = Math.min(W / span(), H / 440);
      const want = Math.min(512, Math.max(256, Math.round(CW * unit * 1.2)));
      if (want !== texW) allocate(want);
    }

    const poseSet = (P) =>
      Array.from({ length: N }, (_, c) => ({ c, q: mod(c - P + N / 2, N) - N / 2 }))
        .sort((a, b) => Math.abs(a.q) - Math.abs(b.q))
        .slice(0, 4)
        .map(({ c, q }) => (Math.abs(q) > 2.05 ? { pose: [0, 0, 0], card: -1 } : { pose: poseAt(q), card: c }));

    function progressAt(now) {
      if (L.mode === 'spin') {
        const f = (now - L.t0) * 30;
        L.P = L.from + (L.to - L.from) * spinN(f, L.n);
        if (f >= L.n) L.mode = 'rest';
      } else if (L.mode === 'spring') {
        const dt = Math.min(0.034, Math.max(0, now - L.lastT));
        L.lastT = now;
        for (let i = 0; i < 4; i++) {
          const acc = -60 * (L.P - L.to) - 13 * L.v;
          L.v += (acc * dt) / 4;
          L.P += (L.v * dt) / 4;
        }
        if (Math.abs(L.P - L.to) < 4e-4 && Math.abs(L.v) < 3e-3) {
          L.P = L.to;
          L.v = 0;
          L.mode = 'rest';
        }
      } else if (L.mode === 'fade') {
        const m = Math.min(1, (now - L.fadeT0) / 0.45);
        if (m >= 1) L.mode = 'rest';
        return { P: L.P, Pb: L.fadeFrom, mix: 1 - m * m * (3 - 2 * m) };
      }
      return { P: L.P, Pb: 0, mix: 0 };
    }

    const poseArr = new Float32Array(32);
    const glowArr = new Float32Array(24);
    const shapeArr = new Float32Array(24);
    function fill(set, off) {
      set.forEach((s, i) => {
        const j = off + i;
        poseArr[j * 4] = s.pose[0];
        poseArr[j * 4 + 1] = s.pose[1];
        poseArr[j * 4 + 2] = s.pose[2];
        poseArr[j * 4 + 3] = s.card >= 0 ? ensure(s.card) : -1;
        const gc = s.card >= 0 ? glowCols[s.card] : [1, 1, 1];
        glowArr.set(gc, j * 3);
        shapeArr.set(s.card >= 0 ? glowShape(s.pose) : [0, 1, 0], j * 3);
      });
    }

    let disposed = false;
    function draw(now) {
      if (disposed || !N) return;
      tick++;
      const { P, Pb, mix } = progressAt(now);
      fill(poseSet(P), 0);
      if (mix > 0) fill(poseSet(Pb), 4);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, st.tex);
      if (mipDirty) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); mipDirty = false; }
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.uniform1i(loc.uTex, 0);
      gl.uniform2f(loc.uRes, W, H);
      gl.uniform1f(loc.uUnit, unit);
      gl.uniform4fv(loc.uPose, poseArr);
      gl.uniform3fv(loc.uGlowCol, glowArr);
      gl.uniform3fv(loc.uGlowShape, shapeArr);
      gl.uniform1f(loc.uWarp, Math.max(0, Math.min(1, warp)));
      gl.uniform1f(loc.uMix, mix);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    let raf = 0;
    function loop() {
      raf = 0;
      if (disposed || !L.visible) return;
      const now = performance.now() / 1000;
      if (autoplay && L.mode !== 'drag' && L.mode !== 'spring' && now >= L.nextAuto) {
        L.nextAuto = Math.max(L.nextAuto + gap, now + gap * 0.5);
        go(current + stepN, true);
      }
      draw(now);
      if (L.mode !== 'rest' || autoplay) raf = requestAnimationFrame(loop);
    }
    const kick = () => { if (!raf && !disposed && L.visible) raf = requestAnimationFrame(loop); };

    function go(next, fromAuto) {
      if (next === current) return;
      const delta = next - current;
      current = next;
      const now = performance.now() / 1000;
      if (reduced) {
        L.fadeFrom = L.P;
        L.P = Math.round(L.P) + delta;
        L.mode = 'fade';
        L.fadeT0 = now;
      } else if (L.mode === 'spring') {
        L.to += delta;
      } else {
        L.from = L.P;
        L.to = Math.round(L.P - DRIFT) + delta + DRIFT;
        L.t0 = now;
        L.n = fromAuto ? gap * 30 : STEP_FRAMES;
        L.mode = 'spin';
      }
      if (!fromAuto) L.nextAuto = now + gap;
      if (o.onIndexChange) o.onIndexChange(mod(current, realCount));
      kick();
    }
    const stop = () => { autoplay = false; };

    // Pointer: drag turns the ring and throws it; a tap on a side card brings it to the front.
    const unitCss = () => Math.min(wrap.clientWidth / span(), wrap.clientHeight / 440);
    wrap.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      stop();
      wrap.setPointerCapture?.(e.pointerId);
      Object.assign(L, { mode: 'drag', dragX: e.clientX, downX: e.clientX, dragP: L.P, v: 0, moved: false, lastT: performance.now() / 1000 });
      kick();
    });
    wrap.addEventListener('pointermove', (e) => {
      if (L.mode !== 'drag') return;
      const now = performance.now() / 1000;
      const P = L.dragP - (e.clientX - L.dragX) / (unitCss() * 300);
      L.v = 0.6 * L.v + 0.4 * ((P - L.P) / Math.max(1 / 240, now - L.lastT));
      L.P = P;
      L.lastT = now;
      if (Math.abs(e.clientX - L.downX) > 5) L.moved = true;
      draw(now);
    });
    const up = (e) => {
      if (L.mode !== 'drag') return;
      const now = performance.now() / 1000;
      if (!L.moved) {
        L.to = Math.round(L.P - DRIFT) + DRIFT;
        L.mode = 'spring';
        L.lastT = now;
        const r = wrap.getBoundingClientRect();
        const u = (e.clientX - r.left - r.width / 2) / unitCss();
        if (e.type === 'pointerup' && u > 168) go(current + 1);
        else if (e.type === 'pointerup' && u < -168) go(current - 1);
        kick();
        return;
      }
      if (now - L.lastT > 0.08) L.v = 0;
      const target = Math.round(L.P + L.v * 0.16);
      L.to = target;
      L.mode = 'spring';
      L.lastT = now;
      if (target !== current) {
        current = target;
        if (o.onIndexChange) o.onIndexChange(mod(current, realCount));
      }
      kick();
    };
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      stop();
      go(current + (e.key === 'ArrowRight' ? 1 : -1));
    });

    let inView = false;
    const setVisible = (vis) => {
      if (vis === L.visible) return;
      const now = performance.now() / 1000;
      if (!vis) L.hiddenAt = now;
      else if (L.hiddenAt) {
        const dt = now - L.hiddenAt;
        L.t0 += dt;
        L.fadeT0 += dt;
        L.nextAuto += dt;
        L.lastT = now;
      }
      L.visible = vis;
      if (vis) { draw(now); kick(); }
    };
    const io = new IntersectionObserver((ents) => {
      inView = ents.some((e) => e.isIntersecting);
      setVisible(inView && document.visibilityState === 'visible');
    });
    io.observe(wrap);
    document.addEventListener('visibilitychange', () => setVisible(inView && document.visibilityState === 'visible'));
    new ResizeObserver(() => { resize(); draw(performance.now() / 1000); }).observe(wrap);
    const repaint = () => { resetSlots(); draw(performance.now() / 1000); };
    if (document.fonts) {
      document.fonts.load(`300 48px ${font}`).then(repaint, () => {});
      document.fonts.addEventListener?.('loadingdone', repaint);
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); disposed = true; wrap.classList.add('is-flat'); });

    L.nextAuto = performance.now() / 1000 + gap;
    resize();

    return {
      // Bring card i (0 to count - 1) to the front by the shortest way round.
      go(i, keepTurning) {
        if (!keepTurning) stop();
        let d = mod(i - mod(current, N), N);
        if (d > N / 2) d -= N;
        go(current + d);
      },
      next() { stop(); go(current + 1); },
      prev() { stop(); go(current - 1); },
      stop,
      set(cards) { setCards(cards); draw(performance.now() / 1000); kick(); },
      index: () => mod(current, realCount),
    };
  }

  return { mount };
})();
