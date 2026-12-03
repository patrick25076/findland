// /map: filter by how a business is reached, name on hover, and fresh numbers every 15 seconds.
(() => {
  const fig = document.querySelector('.pixel-map');
  const g = document.getElementById('town-dots');
  const tip = document.getElementById('map-tip');
  const updated = document.getElementById('map-updated');
  if (!fig || !g) return;
  const NS = 'http://www.w3.org/2000/svg';
  const LABEL = { call: 'Booked by phone call', form: 'Booked by web form', email: 'Booked by email', link: 'Own online booking' };
  const GRID = 1.25;
  let dots = [], last = Date.now();

  document.querySelectorAll('.map-chips button').forEach((b) => b.addEventListener('click', () => {
    fig.dataset.k = b.dataset.k;
    document.querySelectorAll('.map-chips button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));

  const snap = (v) => Math.round((v * 100) / GRID) * GRID;
  function draw(list) {
    dots = list;
    const nodes = list.map((d, i) => {
      const lit = Boolean(d.reach), size = lit ? GRID : GRID * 0.55, off = (GRID - size) / 2 - GRID / 2;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('class', 'm-px ' + (lit ? 'm-' + d.reach : 'm-none'));
      r.setAttribute('data-i', i);
      r.setAttribute('x', (snap(d.x) + off).toFixed(2)); r.setAttribute('y', (snap(d.y) + off).toFixed(2));
      r.setAttribute('width', size.toFixed(2)); r.setAttribute('height', size.toFixed(2));
      return r;
    });
    g.replaceChildren(...nodes);
  }

  g.addEventListener('pointermove', (e) => {
    const r = e.target.closest?.('rect');
    if (!r || !tip) { if (tip) tip.hidden = true; return; }
    const d = dots[Number(r.dataset.i)];
    const name = d ? d.name : (r.querySelector('title')?.textContent || '');
    if (!name) { tip.hidden = true; return; }
    tip.textContent = '';
    const b = document.createElement('b'); b.textContent = name; tip.append(b);
    const how = d?.reach ? LABEL[d.reach] : (r.classList.contains('m-none') ? 'Contact details being added' : LABEL[[...r.classList].find((c) => c.startsWith('m-') && c !== 'm-px')?.slice(2)] || '');
    if (how) { const s = document.createElement('span'); s.textContent = how; tip.append(s); }
    const box = fig.getBoundingClientRect();
    tip.style.left = Math.min(box.width - 220, Math.max(8, e.clientX - box.left + 14)) + 'px';
    tip.style.top = Math.max(8, e.clientY - box.top - 12) + 'px';
    tip.hidden = false;
  });
  g.addEventListener('pointerleave', () => { if (tip) tip.hidden = true; });

  async function refresh() {
    if (document.hidden) return;
    try {
      const res = await fetch('/map/data', { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      draw(d.dots);
      const all = document.querySelector('.map-chips [data-k="all"] b');
      if (all) all.textContent = d.total;
      for (const k of Object.keys(d.counts)) { const b = document.querySelector(`.map-chips [data-k="${k}"] b`); if (b) b.textContent = d.counts[k]; }
      const lede = document.querySelector('#map-count b'); if (lede) lede.textContent = d.total;
      last = Date.now();
    } catch { /* keep the last picture */ }
  }
  refresh();
  setInterval(refresh, 15000);
  setInterval(() => {
    const s = Math.round((Date.now() - last) / 1000);
    if (updated) updated.textContent = s < 5 ? 'Updated just now' : 'Updated ' + s + ' s ago';
  }, 5000);
  document.addEventListener('visibilitychange', refresh);
})();
