// Arc gallery: a looping WebGL strip of photographs that swells toward you while it moves and settles flat when it
// stops. Ported from the ArcGallery React component (reacthive.dev, shared on 21st.dev) to plain JavaScript for the
// static pages, in the site's own type. Changed for this site: the mouse wheel scrolls the page as usual; only a
// sideways scroll, a drag, the arrow buttons or the arrow keys move the strip. Nothing loads until the section is near.
(() => {
  const root = document.querySelector('[data-arc]');
  if (!root) return;
  let items;
  try { items = JSON.parse(root.querySelector('script[type="application/json"]').textContent); } catch { return; }
  const pane = root.querySelector('.arc-pane');
  const el = pane.querySelector('canvas');
  const dot = pane.querySelector('[data-cursor]');
  const gl = el.getContext('webgl2', { premultipliedAlpha: true, antialias: true });
  if (!gl || !items.length) { root.classList.add('arc-flat'); return; }

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const TITLE = 'Bricolage, Arial, sans-serif';
  const TEXT = 'Newsreader, Georgia, serif';
  const ACCENT = '#f3f4f1';
  const INK = 'rgba(205,211,205,0.84)';
  const RATIO = 1.48;

  const VERT = `#version 300 es
in vec2 aPos;
uniform vec2 uView;
uniform vec2 uCenter;
uniform vec2 uSize;
uniform float uBend;
uniform float uDist;
uniform float uReveal;
out vec2 vUv;
out float vBack;
void main() {
  vec2 p = uCenter + aPos * uSize + vec2(0.0, (1.0 - uReveal) * uSize.y * 0.22);
  float nx = p.x / (uView.x * 0.5);
  float g = exp(-pow(nx / 0.5, 2.0));
  float z = uBend * uDist * (0.2 * g - 0.1);
  float s = uDist / (uDist - z);
  gl_Position = vec4(p.x * s / (uView.x * 0.5), -p.y * s / (uView.y * 0.5), 0.0, 1.0);
  vUv = aPos + 0.5;
  vBack = clamp(-z / (uDist * 0.2), 0.0, 1.0);
}`;
  const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uText;
uniform sampler2D uPhoto;
uniform vec2 uSize;
uniform vec4 uImg;
uniform float uRadius;
uniform float uPhotoAspect;
uniform float uPar;
uniform float uSplit;
uniform float uReveal;
in vec2 vUv;
in float vBack;
out vec4 o;
vec2 photoUv(vec2 local) {
  float rect = uImg.z / uImg.w;
  vec2 fit = rect > uPhotoAspect ? vec2(1.0, uPhotoAspect / rect) : vec2(rect / uPhotoAspect, 1.0);
  fit /= 1.18;
  return (local - 0.5) * fit + 0.5 + vec2(uPar * (1.0 - fit.x) * 0.5, 0.0);
}
void main() {
  float edge = 1.0 - uReveal * 1.12;
  float shown = smoothstep(edge - 0.06, edge + 0.06, vUv.y);
  if (shown <= 0.0) discard;
  vec2 split = vec2(uSplit, 0.0);
  vec4 tc = texture(uText, vUv);
  vec4 text = vec4(texture(uText, vUv + split).r, tc.g, texture(uText, vUv - split).b, tc.a);
  text.a = max(text.a, max(text.r, text.b));
  vec2 px = vUv * uSize;
  vec2 hs = uImg.zw * 0.5;
  vec2 q = abs(px - (uImg.xy + hs)) - hs + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float inside = 1.0 - smoothstep(-0.75, 0.75, d);
  vec2 local = (px - uImg.xy) / uImg.zw;
  vec2 puv = photoUv(local);
  vec3 photo = vec3(texture(uPhoto, puv + split * 1.4).r, texture(uPhoto, puv).g, texture(uPhoto, puv - split * 1.4).b);
  vec4 col = vec4(photo, 1.0) * inside + text * (1.0 - inside);
  col.rgb *= 1.0 - vBack * 0.3;
  o = col * shown;
}`;

  function start() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const n = items.length;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.add('arc-flat'); return; }
    const SX = 48, SY = 6, verts = [], idx = [];
    for (let j = 0; j <= SY; j++) for (let i = 0; i <= SX; i++) verts.push(i / SX - 0.5, j / SY - 0.5);
    for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { const a = j * (SX + 1) + i; idx.push(a, a + 1, a + SX + 1, a + 1, a + SX + 2, a + SX + 1); }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const u = (name) => gl.getUniformLocation(prog, name);
    const U = { view: u('uView'), center: u('uCenter'), size: u('uSize'), bend: u('uBend'), dist: u('uDist'), split: u('uSplit'), reveal: u('uReveal'), text: u('uText'), photo: u('uPhoto'), img: u('uImg'), radius: u('uRadius'), aspect: u('uPhotoAspect'), par: u('uPar') };

    const pictures = items.map((it) => { const img = new Image(); img.decoding = 'async'; img.src = it.image; return img; });
    const textures = items.map(() => gl.createTexture());
    const photos = items.map(() => gl.createTexture());
    const upload = (i) => {
      const img = pictures[i];
      if (!img.complete || !img.naturalWidth) return;
      gl.bindTexture(gl.TEXTURE_2D, photos[i]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    let W = 0, H = 0, dpr = 1, gap = 0;
    let size = { w: 0, h: 0, img: 0, top: 0, name: 0, cap: 0, wrap: 0 };

    // The name over the picture and the question under it, drawn once per panel into a texture.
    const paint = (i) => {
      const it = items[i];
      const cw = Math.round(size.w * dpr), ch = Math.round(size.h * dpr);
      if (!cw || !ch) return;
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const g = c.getContext('2d');
      const name = size.name * dpr;
      g.font = `800 ${name}px ${TITLE}`;
      if ('letterSpacing' in g) g.letterSpacing = `${(-0.025 * name).toFixed(2)}px`;
      g.fillStyle = ACCENT;
      g.textBaseline = 'top';
      g.fillText(it.title, 0, 0);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const top = size.top * dpr, ih = size.img * dpr;
      if (it.caption) {
        const fsz = size.cap * dpr;
        g.font = `400 ${fsz}px ${TEXT}`;
        g.fillStyle = INK;
        let line = '', y = top + ih + fsz * 0.9;
        for (const word of it.caption.split(' ')) {
          const test = line ? `${line} ${word}` : word;
          if (g.measureText(test).width > size.wrap * dpr && line) { g.fillText(line, 0, y); line = word; y += fsz * 1.3; } else line = test;
        }
        if (line) g.fillText(line, 0, y);
      }
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    const paintAll = () => items.forEach((_, i) => paint(i));

    const layout = () => {
      W = pane.clientWidth; H = pane.clientHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(W * dpr); el.height = Math.round(H * dpr);
      const phone = W < 640;
      const upright = !phone && W < 1024 && H > W;
      const w = phone ? Math.min(W * 0.8, 380) : upright ? Math.min(W * 0.6, 520) : Math.min(W * 0.3, 520, (H * 0.6) / (0.05 * 1.5 + 1 / RATIO + 0.04 * 3.6));
      const name = Math.max(w * 0.05, 17);
      const cap = Math.max(w * 0.04, 15);
      const top = name * 1.5;
      const img = w / RATIO;
      size = { w, h: top + img + cap * (0.9 + 1.3 * 2) + 4, img, top, name, cap, wrap: w * 0.96 };
      gap = phone ? 14 : upright ? 18 : 26;
      paintAll();
    };

    let raf = 0, then = performance.now(), started = false, running = false, visible = true, born = Infinity, hovered = -1;
    const pos = { x: 0, v: 0 }, bend = { x: 0, v: 0 };
    const drag = { off: 0, vel: 0, down: false, x: 0, y: 0, t: 0, v: 0, moved: 0, id: -1, axis: '' };
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, inside: false };
    const hits = [];
    const centerY = () => H * 0.1;

    let wheelT = 0;
    const frame = (now) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const stepPx = size.w + gap;
      // Like a phone's own scroller: the finger or trackpad moves the strip one to one, a throw glides on and slows,
      // and once it is slow it settles on the nearest photograph.
      const held = drag.down || performance.now() - wheelT < 140;
      if (!drag.down) {
        drag.off += drag.vel * dt;
        drag.vel *= Math.exp(-dt * 2.6);
        if (!held && Math.abs(drag.vel) < 0.45) {
          drag.vel = 0;
          drag.off += (Math.round(drag.off) - drag.off) * (1 - Math.exp(-dt * 7));
        }
      }
      const goal = drag.off;
      const stiff = held ? 260 : 60;
      if (!started) { pos.x = goal; started = true; }
      const sub = Math.ceil(dt / 0.008);
      for (let q = 0; q < sub; q++) {
        const h = dt / sub;
        pos.v += (stiff * (goal - pos.x) - 2 * Math.sqrt(stiff) * pos.v) * h;
        pos.x += pos.v * h;
        const target = reduced ? 0 : Math.min(1.4, Math.abs(pos.v) * 0.55);
        bend.v += (28 * (target - bend.x) - 2 * Math.sqrt(28) * 0.8 * bend.v) * h;
        bend.x += bend.v * h;
      }
      const spl = reduced ? 0 : clamp(pos.v * 0.0022, -0.008, 0.008);
      gl.viewport(0, 0, el.width, el.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform2f(U.view, W, H);
      gl.uniform2f(U.size, size.w, size.h);
      gl.uniform1f(U.bend, bend.x);
      gl.uniform1f(U.dist, Math.max(900, W * 1.1));
      gl.uniform1f(U.split, spl);
      gl.uniform1i(U.text, 0);
      gl.uniform1i(U.photo, 1);
      gl.uniform4f(U.img, 0, size.top, size.w, size.img);
      gl.uniform1f(U.radius, 16);
      const cy = centerY();
      hovered = -1; hits.length = 0;
      let cursorMoving = false;
      const since = reduced ? 99 : (performance.now() - born) / 1000;
      const base = Math.floor(pos.x);
      const reach = Math.ceil((W / 2 + size.w) / stepPx) + 1;
      for (let k = base - reach; k <= base + reach; k++) {
        const i = ((k % n) + n) % n;
        const x = (k - pos.x) * stepPx;
        if (Math.abs(x) > W / 2 + size.w) continue;
        const t = clamp((since - 0.15 - ((x + W / 2) / W) * 0.45) / 1.1);
        const rv = 1 - (1 - t) ** 3;
        if (rv <= 0) continue;
        gl.uniform1f(U.reveal, rv);
        gl.uniform1f(U.par, reduced ? 0 : clamp(x / (W * 0.5), -1.4, 1.4));
        gl.uniform1f(U.aspect, pictures[i].naturalWidth ? pictures[i].naturalWidth / pictures[i].naturalHeight : RATIO);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, photos[i]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[i]);
        gl.uniform2f(U.center, x, cy);
        hits.push({ x, i });
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        const top = cy - size.h / 2 + size.top;
        if (ptr.inside && !drag.down && Math.abs(ptr.tx - x) < size.w / 2 && ptr.ty > top && ptr.ty < top + size.img) hovered = i;
      }
      if (dot) {
        const k = 1 - Math.exp(-dt * 10);
        ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k;
        const onGoal = hovered >= 0 && items[hovered].href && !reduced ? 1 : 0;
        if (Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > 0.3 || Math.abs(onGoal - ptr.on) > 1e-3) cursorMoving = true;
        ptr.on += (onGoal - ptr.on) * (1 - Math.exp(-dt * 9));
        dot.style.transform = `translate3d(${(W / 2 + ptr.x).toFixed(1)}px, ${(H / 2 + ptr.y).toFixed(1)}px, 0) translate(-50%, -50%) scale(${ptr.on.toFixed(3)})`;
      }
      el.style.cursor = hovered >= 0 && items[hovered].href ? 'pointer' : drag.down ? 'grabbing' : 'grab';
      const moving = (Number.isFinite(since) && since < 2) || Math.abs(drag.off - Math.round(drag.off)) > 1e-3 || Math.abs(goal - pos.x) > 1e-4 || Math.abs(pos.v) > 1e-3 || bend.x > 1e-3 || Math.abs(bend.v) > 1e-3 || drag.down || Math.abs(drag.vel) > 1e-3 || cursorMoving;
      if (visible && moving) raf = requestAnimationFrame(frame); else running = false;
    };
    const wake = () => { if (running || !visible) return; running = true; then = performance.now(); raf = requestAnimationFrame(frame); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: '100px' }).observe(pane);

    layout();
    pictures.forEach((img, i) => img.addEventListener('load', () => { upload(i); wake(); }));
    const fonts = document.fonts ? Promise.all([document.fonts.load(`800 24px ${TITLE}`), document.fonts.load(`400 18px ${TEXT}`)]).catch(() => {}) : Promise.resolve();
    Promise.all([fonts, ...pictures.map((img) => img.decode().catch(() => undefined))]).then(() => {
      paintAll(); items.forEach((_, i) => upload(i)); born = performance.now(); root.classList.add('arc-on'); wake();
    });
    let timer = 0;
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { layout(); wake(); }, 80); }).observe(pane);
    wake();

    const nudge = (d) => { drag.vel = 0; drag.off = Math.round(drag.off) + d; wake(); };
    root.querySelector('.arc-prev')?.addEventListener('click', () => nudge(-1));
    root.querySelector('.arc-next')?.addEventListener('click', () => nudge(1));
    root.addEventListener('keydown', (e) => {
      if (e.target.closest('a')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); nudge(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); }
    });
    pane.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const b = pane.getBoundingClientRect();
      ptr.tx = e.clientX - b.left - b.width / 2; ptr.ty = e.clientY - b.top - b.height / 2;
      if (!ptr.inside) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
      ptr.inside = true; wake();
    });
    pane.addEventListener('pointerleave', () => { ptr.inside = false; wake(); });
    el.addEventListener('pointerdown', (e) => {
      if (reduced || e.button !== 0) return;
      Object.assign(drag, { down: true, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), v: 0, vel: 0, moved: 0, axis: '' });
      wake();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag.down || e.pointerId !== drag.id) return;
      // A mostly vertical swipe on a phone is the page scrolling: let it go.
      if (!drag.axis && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 8) drag.axis = Math.abs(e.clientX - drag.x) >= Math.abs(e.clientY - drag.y) ? 'x' : 'y';
      if (drag.axis === 'y') { drag.down = false; return; }
      const now = performance.now(), dx = e.clientX - drag.x;
      drag.moved += Math.abs(dx);
      if (drag.moved > 6 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      const step = Math.max(1, size.w + gap);
      drag.off -= dx / step;
      drag.v += (-dx / step / Math.max(0.008, (now - drag.t) / 1000) - drag.v) * 0.35;
      drag.x = e.clientX; drag.t = now;
    });
    const up = (e) => { if (!drag.down || e.pointerId !== drag.id) return; drag.down = false; drag.vel = clamp(drag.v, -6, 6); wake(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('click', (e) => {
      if (drag.moved > 6) return;
      let at = hovered;
      if (at < 0) {
        const b = pane.getBoundingClientRect();
        const tx = e.clientX - b.left - b.width / 2, ty = e.clientY - b.top - b.height / 2;
        const top = centerY() - size.h / 2 + size.top;
        const hit = hits.find((h) => Math.abs(tx - h.x) < size.w / 2 && ty > top && ty < top + size.img);
        if (hit) at = hit.i;
      }
      const href = at >= 0 ? items[at].href : undefined;
      if (href) window.location.assign(href);
    });
    // The page always scrolls. Each wheel or trackpad gesture is read once at its start: only a clearly sideways
    // swipe moves the strip (and is kept from the page); anything else, even a straight-down scroll with a little
    // sideways wobble, scrolls the page as usual.
    let wheelAxis = '', wx = 0, wy = 0;
    pane.addEventListener('wheel', (e) => {
      const now = performance.now();
      if (now - wheelT > 180) { wheelAxis = ''; wx = 0; wy = 0; }
      wheelT = now;
      if (!wheelAxis) {
        wx += Math.abs(e.deltaX); wy += Math.abs(e.deltaY);
        if (wx + wy > 10) wheelAxis = wx > wy * 2 ? 'x' : 'y';
      }
      if (reduced || wheelAxis !== 'x') return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1;
      drag.vel = 0;
      drag.off += (e.deltaX * unit) / Math.max(1, size.w + gap);
      wake();
    }, { passive: false });
    // Scrolling the page past the section drifts the strip along with it, so it swells as you go by.
    let lastY = window.scrollY;
    addEventListener('scroll', () => {
      const y = window.scrollY, dy = y - lastY;
      lastY = y;
      if (reduced || !visible || drag.down) return;
      wheelT = performance.now();
      drag.off += (dy / Math.max(1, size.w + gap)) * 0.35;
      wake();
    }, { passive: true });
  }

  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); start(); } }, { rootMargin: '600px 0px' });
  near.observe(root);
})();
