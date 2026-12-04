// /vision: the compass needle swings in once when the section comes into view and turns to the direction under the
// pointer; the tool count follows the connector's live list.
(() => {
  const box = document.querySelector('[data-compass]');
  if (box) {
    const needle = box.querySelector('.vz-needle');
    let rot = 0;
    const turn = (deg) => {
      let d = (((deg - rot) % 360) + 540) % 360 - 180;
      rot += d;
      needle.style.setProperty('--rot', `${rot}deg`);
    };
    const dirs = [...box.querySelectorAll('.vz-dir')];
    dirs.forEach((el) => {
      el.addEventListener('pointerenter', () => {
        dirs.forEach((x) => x.classList.toggle('is-on', x === el));
        turn(Number(el.dataset.deg));
      });
    });
    box.addEventListener('pointerleave', () => { dirs.forEach((x) => x.classList.remove('is-on')); turn(0); });
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { box.classList.add('is-on'); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(box);
  }

  fetch('/features/tools', { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.count) return;
      document.querySelectorAll('[data-tool-count]').forEach((el) => { el.textContent = String(d.count); });
    })
    .catch(() => {});
})();
