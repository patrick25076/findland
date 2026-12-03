// Landing motion: sections fade up as they scroll in, and the nav bar tightens once the page moves.
// Reduced motion or a paused page shows everything at once.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const shell = document.querySelector('.edition') || document.body;
  const nav = () => shell.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', nav, { passive: true });
  nav();

  const targets = document.querySelectorAll('[data-reveal]');
  const showAll = () => targets.forEach(el => el.classList.add('shown'));
  if (reduce.matches || root.dataset.motionPlaying === 'false' || !('IntersectionObserver' in window)) { showAll(); return; }
  root.classList.add('px-ready');
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.classList.add('shown');
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  targets.forEach(el => io.observe(el));
  // Keyboard users reach content before it scrolls in: show it the moment anything inside takes focus.
  addEventListener('focusin', e => {
    const el = e.target.closest?.('[data-reveal]:not(.shown)');
    if (el) { io.unobserve(el); el.classList.add('shown'); }
  });
  addEventListener('beforeprint', showAll);
})();
