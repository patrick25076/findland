// A ring of real business cards in perspective that keeps turning. A card that passes behind the ring comes
// back as the next business, so the ring never repeats itself. Drag to turn it; it pauses under the pointer.
(() => {
  const stage = document.getElementById('ring-stage');
  const section = document.getElementById('businesses');
  if (!stage || !section) return;
  const ring = stage.querySelector('.ring');
  const count = document.getElementById('ring-count');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const SLOTS = 16, STEP = 360 / SLOTS;
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
  const initials = name => name.replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

  function fill(card, b) {
    card.replaceChildren();
    const top = el('div', 'bc-top');
    top.append(el('span', 'bc-mono', initials(b.name)), el('span', b.bookable ? 'chip on' : 'chip', b.bookable ? 'Takes bookings' : 'Found'));
    card.append(top, el('b', 'bc-name', b.name));
    const meta = [b.kind, b.host].filter(Boolean).join(' · ');
    if (meta) card.append(el('span', 'bc-meta', meta));
    if (b.offer) { const o = el('p', 'bc-offer', b.offer); if (b.price) o.append(el('span', 'bc-price', b.price)); card.append(o); }
  }

  fetch('/map/businesses').then(r => r.ok ? r.json() : null).then(d => {
    if (!d || d.list.length < 8) return;
    const pool = d.list;
    if (count) count.textContent = d.total + ' businesses in ' + d.town + ', each read from its own website.';
    section.hidden = false;
    let next = 0;
    const take = () => pool[next++ % pool.length];
    const cards = [];
    for (let i = 0; i < SLOTS; i++) {
      const c = el('article', 'bcard');
      fill(c, take());
      ring.append(c);
      cards.push({ el: c, back: false });
    }
    let rot = 0, last = 0, held = null, hover = false, raf = 0, radius = 700;
    const measure = () => {
      const w = cards[0].el.offsetWidth || 260;
      radius = (w + 26) / 2 / Math.tan(Math.PI / SLOTS);
      ring.style.transform = `translateZ(${-radius}px)`;
    };
    function paint() {
      for (let i = 0; i < SLOTS; i++) {
        const c = cards[i];
        let a = ((i * STEP + rot) % 360 + 360) % 360;
        if (a > 180) a -= 360;
        const abs = Math.abs(a);
        const behind = abs > 100;
        if (behind && !c.back) { c.back = true; if (a > 0) fill(c.el, take()); }
        if (!behind) c.back = false;
        c.el.style.transform = `rotateY(${a.toFixed(2)}deg) translateZ(${radius.toFixed(1)}px)`;
        c.el.style.opacity = behind ? '0' : Math.max(0, Math.cos(abs * Math.PI / 180) ** 1.4).toFixed(3);
        c.el.style.visibility = behind ? 'hidden' : '';
      }
    }
    function tick(t) {
      raf = 0;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
      last = t;
      const paused = hover || held || reduce.matches || document.documentElement.dataset.motionPlaying === 'false';
      if (!paused) rot -= dt * 7;
      paint();
      if (visible) raf = requestAnimationFrame(tick); else last = 0;
    }
    let visible = false;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(tick); }).observe(stage);
    stage.addEventListener('pointerenter', () => { hover = true; });
    stage.addEventListener('pointerleave', () => { hover = false; });
    stage.addEventListener('pointerdown', e => { held = { x: e.clientX, rot }; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', e => { if (held) rot = held.rot + (e.clientX - held.x) * 0.18; });
    const drop = () => { held = null; };
    stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
    addEventListener('resize', () => { measure(); paint(); });
    measure(); paint();
  }).catch(() => {});
})();
