// Home numbers: the live business count, counted up once when it scrolls into view.
(() => {
  const el = document.querySelector('[data-stat="total"]');
  if (!el) return;
  let target = Number(el.textContent) || 0;
  fetch('/map/data', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((d) => { if (d?.total) { target = d.total; if (done) el.textContent = target; } }).catch(() => {});
  let done = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    if (still) { el.textContent = target; done = true; return; }
    const t0 = performance.now(), dur = 1200;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick); else { el.textContent = target; done = true; }
    };
    requestAnimationFrame(tick);
  }, { threshold: 0.6 }).observe(el);
})();
