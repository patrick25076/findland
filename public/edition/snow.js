// Gentle snowfall behind the page: a fixed canvas, a few hundred flakes at most, drifting at three depths.
// It stops when the tab is hidden, when motion is paused, and never starts under reduced motion.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'snowfall';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const root = document.documentElement;
  let w = 0, h = 0, dpr = 1, flakes = [], last = 0, raf = 0;
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round(Math.min(220, (w * h) / 9000));
    while (flakes.length < want) flakes.push(flake(true));
    flakes.length = want;
  }
  function flake(anywhere) {
    const z = Math.random();                 // 0 far, 1 near
    return {
      x: Math.random() * w, y: anywhere ? Math.random() * h : -6,
      r: 0.5 + z * 1.7, v: 12 + z * 34, sway: 8 + z * 18, phase: Math.random() * 6.28,
      a: 0.18 + z * 0.55,
    };
  }
  function frame(t) {
    raf = 0;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.v * dt; f.phase += dt * 0.6;
      const x = f.x + Math.sin(f.phase) * f.sway;
      if (f.y > h + 6) Object.assign(f, flake(false), { x: Math.random() * w });
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#eef2f6';
      ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    if (running()) raf = requestAnimationFrame(frame); else last = 0;
  }
  const running = () => !document.hidden && root.dataset.motionPlaying !== 'false';
  const kick = () => { if (!raf && running()) raf = requestAnimationFrame(frame); };
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', kick);
  addEventListener('edition-motion', kick);
  new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ['data-motion-playing'] });
  size(); kick();
})();
