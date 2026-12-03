// Readability: past the hero, the sky behind the text calms down. Which way is chosen with ?bg= (mono, blur,
// fade, ink); on localhost or with ?bgdemo a small switcher shows all of them to compare.
(() => {
  const root = document.documentElement;
  const MODES = { off: 'Off', mono: 'Mono', blur: 'Frost blur', fade: 'Night fade', ink: 'Ink' };
  const read = () => { try { return sessionStorage.getItem('fl-bg'); } catch { return null; } };
  const save = (m) => { try { sessionStorage.setItem('fl-bg', m); } catch {} };
  const params = new URLSearchParams(location.search);
  let mode = params.get('bg') || read() || root.dataset.bgDefault || 'off';
  const set = (m) => {
    mode = MODES[m] ? m : 'off';
    if (mode === 'off') delete root.dataset.bg; else root.dataset.bg = mode;
    save(mode);
    document.querySelectorAll('.bg-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === mode)));
    update();
  };
  let raf = 0;
  function update() {
    raf = 0;
    const hero = document.querySelector('.hero');
    let calm;
    if (hero) {
      const h = hero.offsetHeight || innerHeight;
      calm = (scrollY - h * 0.3) / (h * 0.55);
    } else {
      calm = 0.55 + scrollY / 500;
    }
    root.style.setProperty('--calm', Math.max(0, Math.min(1, calm)).toFixed(3));
  }
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', update);
  if (location.hostname === 'localhost' || params.has('bgdemo')) {
    const bar = document.createElement('div');
    bar.className = 'bg-switch';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Background behind text');
    bar.append(Object.assign(document.createElement('b'), { textContent: 'Background' }));
    for (const [m, label] of Object.entries(MODES)) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.m = m; b.textContent = label;
      b.addEventListener('click', () => set(m));
      bar.append(b);
    }
    document.body.append(bar);
  }
  set(mode);
})();
