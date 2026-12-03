// Keep /map current: read the same numbers as /live every 15 seconds while the tab is visible.
(() => {
  const g = document.getElementById('town-dots');
  const count = document.getElementById('map-count');
  const updated = document.getElementById('map-updated');
  if (!g || !count) return;
  const NS = 'http://www.w3.org/2000/svg';
  let last = Date.now();
  const circle = (cls, x, y, r) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('class', cls); c.setAttribute('cx', (x * 100).toFixed(2)); c.setAttribute('cy', (y * 100).toFixed(2)); c.setAttribute('r', r);
    return c;
  };
  async function refresh() {
    if (document.hidden) return;
    try {
      const res = await fetch('/map/data', { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      const nodes = [];
      for (const p of d.dots.filter(p => !p.reach)) nodes.push(circle('m-dot', p.x, p.y, 0.42));
      for (const p of d.dots.filter(p => p.reach)) {
        const grp = document.createElementNS(NS, 'g'); grp.setAttribute('class', 'm-open m-' + p.reach);
        grp.append(circle('m-ring', p.x, p.y, 1.5), circle('m-on', p.x, p.y, 0.75));
        nodes.push(grp);
      }
      g.replaceChildren(...nodes);
      const c = d.counts, b = (v) => { const e = document.createElement('b'); e.textContent = v; return e; };
      count.replaceChildren(b(d.total), ' businesses in ' + d.town + ', each booked the way it already works: ', b(c.call), ' by phone call, ', b(c.form), ' by web form, ', b(c.email), ' by email, ', b(c.link), ' through their own booking link.');
      last = Date.now();
    } catch { /* keep the last picture */ }
  }
  setInterval(refresh, 15000);
  setInterval(() => {
    const s = Math.round((Date.now() - last) / 1000);
    updated.textContent = s < 5 ? 'Updated just now' : 'Updated ' + s + ' s ago';
  }, 5000);
  document.addEventListener('visibilitychange', refresh);
})();
