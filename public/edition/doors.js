// For owners: every business as a row of cards you flip through. The search slides to the first match.
// Data comes from the page (#doors-data); without JavaScript the plain list below stays.
// The owners page streams its list in after this script may have run, so start when the data is there.
(() => {
  let started = false;
  const ready = () => document.getElementById('doors-data') && document.getElementById('doors');
  if (ready()) start();
  else {
    const watch = new MutationObserver(() => { if (ready()) { watch.disconnect(); start(); } });
    watch.observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('load', () => {
      watch.disconnect();
      if (ready()) return start();
      // The list can still be streaming in after load: look again for a few seconds.
      let tries = 0;
      const again = setInterval(() => { if (ready() || ++tries > 40) { clearInterval(again); if (ready()) start(); } }, 250);
    });
  }

function start() {
  if (started) return;
  started = true;
  const node = document.getElementById('doors-data');
  const root = document.getElementById('doors');
  let data;
  try { data = JSON.parse(node.textContent); } catch { return; }
  const all = data.doors || [];
  if (!all.length) return;
  const removing = Boolean(data.removing);
  const stage = root.querySelector('.door-stage');
  const count = root.querySelector('.door-count');
  const status = root.querySelector('.door-status');
  const input = document.getElementById('owner-q');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const live = new Map();
  let view = all, at = 0, filter = 'all';

  const initials = (n) => n.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const link = (href, cls, text) => { const a = el('a', cls, text); a.href = href; return a; };

  // Each card reads like FindLand's in-chat card: pixel sky on top (CSS), initials tile and name, one line of
  // kind and website, the offer with its price, how the business is booked, and pill buttons.
  const HOW = { call: 'Booked by phone call', form: 'Booked by web form', email: 'Booked by email', link: 'Online booking' };
  // The pixel night behind each card, drawn once in 6px cells like the chat card: an aurora band with stars,
  // each card at its own moment of the night so neighbours differ.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const seed = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967295; };
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function sky(id, deep, k) {
    const cv = el('canvas', deep ? 'dc-sky deep' : 'dc-sky');
    cv.setAttribute('aria-hidden', 'true');
    const w = 52, h = deep ? 58 : 16;
    cv.width = w; cv.height = h;
    const g = cv.getContext && cv.getContext('2d');
    if (!g) return cv;
    const img = g.createImageData(w, h), px = img.data, t = seed(id) * 60;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, i = (y * w + x) * 4, th = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      const mid = 0.42 + 0.2 * Math.sin(u * 5.3 + t * 0.22) + 0.1 * Math.sin(u * 12.7 - t * 0.37);
      let a = Math.exp(-Math.abs(v - mid) * 6) * (0.5 + 0.5 * Math.sin(u * 29 + t * 0.6 + Math.sin(u * 6.1 + t * 0.1) * 2.4)) * k;
      a = Math.floor(Math.min(1, a) * 4 + th) / 4;
      const star = hash(x + t, y) > 0.988 && v < 0.6;
      if (star) a = Math.max(a, 0.45 + 0.4 * Math.sin(t * 1.6 + x));
      px[i] = star ? 230 : 70 + 120 * v; px[i + 1] = star ? 240 : 230; px[i + 2] = star ? 255 : 170 + 60 * v; px[i + 3] = 255 * a;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }
  function card(d) {
    const c = el('article', 'door-card');
    c.dataset.id = d.id;
    c.dataset.status = d.status;
    const k = d.status === 'claimed' ? 1.4 : d.status === 'off' ? 0.4 : 1.05;
    c.append(sky(d.id, true, k), sky(d.id, false, k));
    const top = el('div', 'dc-top');
    const mono = el('span', 'dc-mono', initials(d.name));
    mono.setAttribute('aria-hidden', 'true');
    const who = el('div', 'dc-who');
    who.append(el('h3', 'dc-name', d.name));
    const meta = [d.kind, d.host].filter(Boolean).join(' · ');
    if (meta) who.append(el('p', 'dc-meta', meta));
    top.append(mono, who);
    c.append(top);
    if (d.offer) {
      const o = el('p', 'dc-offer');
      o.append(el('span', '', d.offer));
      if (d.price) o.append(el('b', '', d.price));
      c.append(o);
    }
    const how = el('p', 'dc-how');
    how.append(el('span', 'dc-chip ' + d.status + (HOW[d.reach] ? ' reach' : ''), d.status === 'claimed' ? 'Claimed' : d.status === 'off' ? 'Listing removed' : HOW[d.reach] || 'Not claimed yet'));
    c.append(how);
    const acts = el('div', 'dc-acts');
    // Claim and Remove open only for FindLand's own demo businesses until claiming a real one works end to end.
    if (d.status !== 'off' && d.id.startsWith('door-demo')) {
      const claim = link('/claim/' + encodeURIComponent(d.id), removing ? 'dc-btn dc-go' : 'dc-btn dc-pill', d.status === 'claimed' ? 'Owner page' : 'Claim');
      const remove = link('/owners/remove/' + encodeURIComponent(d.id), removing ? 'dc-btn dc-pill' : 'dc-btn dc-go', 'Remove');
      acts.append(...(removing ? [remove, claim] : [claim, remove]));
    }
    c.append(acts);
    const wm = el('img', 'dc-wm');
    wm.src = '/edition/assets/findland.svg'; wm.alt = ''; wm.width = 58; wm.height = 13;
    c.append(wm);
    c.addEventListener('click', (e) => {
      const i = view.findIndex((x) => x.id === d.id);
      if (i !== at && i >= 0) { e.preventDefault(); go(i); }
    });
    return c;
  }

  function place() {
    const narrow = stage.clientWidth < 700;
    const step = narrow ? 150 : 250, first = narrow ? 210 : 320, span = narrow ? 3 : 5;
    const keep = new Set();
    for (let o = -span - 1; o <= span + 1; o++) {
      const d = view[at + o];
      if (!d) continue;
      keep.add(d.id);
      let c = live.get(d.id);
      const fresh = !c;
      if (fresh) { c = card(d); live.set(d.id, c); stage.append(c); }
      const a = Math.abs(o), s = Math.sign(o);
      const x = a === 0 ? 0 : s * (first + (a - 1) * step);
      const t = `translate(-50%,-50%) translateX(${x}px) translateZ(${-a * 110}px) rotateY(${-s * Math.min(a, 1) * 24}deg) scale(${Math.pow(0.9, a)})`;
      if (fresh && !reduce) { c.style.transition = 'none'; c.style.transform = t + ' translateY(24px)'; c.style.opacity = '0'; c.getBoundingClientRect(); c.style.transition = ''; }
      c.style.transform = t;
      c.style.opacity = a > span ? '0' : String(1 - Math.max(0, a - 2) * 0.22);
      c.style.zIndex = String(100 - a);
      c.classList.toggle('center', o === 0);
      c.inert = o !== 0;
      c.setAttribute('aria-hidden', o === 0 ? 'false' : 'true');
    }
    for (const [id, c] of live) if (!keep.has(id)) { live.delete(id); c.style.opacity = '0'; setTimeout(() => c.remove(), reduce ? 0 : 450); }
    count.textContent = view.length ? `${at + 1} of ${view.length}` : '0 of 0';
    root.querySelector('.door-prev').disabled = at <= 0;
    root.querySelector('.door-next').disabled = at >= view.length - 1;
  }

  function go(i, say) {
    at = Math.max(0, Math.min(view.length - 1, i));
    place();
    if (say !== false && view[at]) status.textContent = view[at].name;
  }

  function setFilter(f) {
    filter = f;
    root.querySelectorAll('.door-filters button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
    view = f === 'all' ? all : all.filter((d) => (f === 'claimed' ? d.status === 'claimed' : d.status !== 'claimed'));
    for (const c of live.values()) c.remove();
    live.clear();
    go(0, false);
  }

  function find(q) {
    const n = q.trim().toLowerCase();
    if (!n) { status.textContent = ''; return; }
    let i = view.findIndex((d) => `${d.name} ${d.kind} ${d.host}`.toLowerCase().includes(n));
    if (i < 0 && filter !== 'all') { setFilter('all'); i = view.findIndex((d) => `${d.name} ${d.kind} ${d.host}`.toLowerCase().includes(n)); }
    if (i < 0) { status.textContent = `No business matches “${q.trim()}”. Try part of the name or the website.`; return; }
    go(i);
  }

  root.querySelector('.door-prev').addEventListener('click', () => go(at - 1));
  root.querySelector('.door-next').addEventListener('click', () => go(at + 1));
  root.querySelectorAll('.door-filters button').forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.f)));
  stage.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
  });
  let wheel = 0;
  stage.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); wheel += e.deltaX;
    if (Math.abs(wheel) > 60) { go(at + Math.sign(wheel)); wheel = 0; }
  }, { passive: false });
  let down = null;
  stage.addEventListener('pointerdown', (e) => { down = { x: e.clientX, at }; });
  addEventListener('pointerup', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x; down = null;
    if (Math.abs(dx) > 40) go(at - Math.round(dx / 120) || at - Math.sign(dx));
  });
  if (input) {
    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => find(input.value), 140); });
    input.form?.addEventListener('submit', (e) => {
      e.preventDefault(); find(input.value);
      try { const u = new URL(location.href); input.value ? u.searchParams.set('q', input.value) : u.searchParams.delete('q'); history.replaceState(null, '', u); } catch {}
    });
  }
  new ResizeObserver(() => place()).observe(stage);
  root.hidden = false;
  document.documentElement.classList.add('doors-on');
  if (input?.value) find(input.value); else go(0, false);
}
})();
