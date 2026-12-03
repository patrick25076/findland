// Landing motion: pixel-art icons that light up in a diagonal sweep, and a pixel dissolve that reveals
// sections as they scroll in. Both follow the page's motion setting and skip work under reduced motion.
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduce.matches || root.dataset.motionPlaying === 'false';

  // The nav bar gains a little more glass once the page moves under it.
  const nav = () => document.body.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', nav, { passive: true }); nav();

  // 11 x 9 bitmaps. '#' is silver, 'g' is the aurora green, '.' is empty.
  const ICONS = {
    find: ['..####.....', '.#....#....', '#..g...#...', '#.......#..', '#.......#..', '.#....#....', '..####.#...', '.......##..', '........##.'],
    chat: ['...........', '.#########.', '#.........#', '#..g.g.g..#', '#.........#', '.#########.', '..##.......', '..#........', '...........'],
    answer: ['...........', '.#########.', '.#.......#.', '.#......g#.', '.#.....g.#.', '.#.g..g..#.', '.#..gg...#.', '.#########.', '...........'],
    paid: ['...#####...', '..#.....#..', '.#..ggg..#.', '.#.g.....#.', '.#.ggg...#.', '.#.g.....#.', '.#..ggg..#.', '..#.....#..', '...#####...'],
    phone: ['...#####...', '...#...#.g.', '...#...#..g', '...#...#.g.', '...#...#...', '...#...#...', '...#...#...', '...#.#.#...', '...#####...'],
    form: ['#########..', '#.......#..', '#.#####.#..', '#.......#..', '#.###...#..', '#####.g....', '.....ggg...', '.....gggg..', '.....g.g...'],
    link: ['....###....', '...#...#...', '...#...#...', '.#########.', '.#.......#.', '.#...g...#.', '.#...g...#.', '.#.......#.', '.#########.'],
    watch: ['...........', '...#####...', '.##.....##.', '#...ggg...#', '#..g###g..#', '#...ggg...#', '.##.....##.', '...#####...', '...........'],
  };
  const NS = 'http://www.w3.org/2000/svg';
  for (const el of document.querySelectorAll('[data-pixel]')) {
    const rows = ICONS[el.dataset.pixel];
    if (!rows) continue;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${rows[0].length} ${rows.length}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.classList.add('px-icon');
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1.02); r.setAttribute('height', 1.02);
      if (c === 'g') r.setAttribute('class', 'g');
      r.style.setProperty('--d', (x + y) * 26 + 'ms');
      svg.append(r);
    }));
    el.append(svg);
  }

  // Ordered-dither rank for a 4 x 4 block: cells leave the veil in this order, so the reveal reads as pixels.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const CELL = 12;
  function background(el) {
    for (let n = el; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return '#090b0a';
  }
  function dissolve(el) {
    el.classList.add('shown');
    if (still()) return;
    const box = el.getBoundingClientRect();
    const w = Math.ceil(box.width / CELL), h = Math.ceil(box.height / CELL);
    if (!w || !h) return;
    const veil = document.createElement('canvas');
    veil.className = 'px-veil';
    veil.width = w; veil.height = h;
    veil.setAttribute('aria-hidden', 'true');
    const ctx = veil.getContext('2d');
    ctx.fillStyle = background(el);
    ctx.fillRect(0, 0, w, h);
    el.append(veil);
    const cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push([x, y, BAYER[(y % 4) * 4 + (x % 4)] + Math.random() * 6 + (y / h) * 6]);
    cells.sort((a, b) => a[2] - b[2]);
    const start = performance.now(), length = 640;
    let done = 0;
    const frame = now => {
      const k = Math.min(1, (now - start) / length);
      const n = Math.floor(k * k * cells.length);
      for (; done < n; done++) ctx.clearRect(cells[done][0], cells[done][1], 1, 1);
      if (k < 1) requestAnimationFrame(frame); else veil.remove();
    };
    requestAnimationFrame(frame);
  }

  const targets = document.querySelectorAll('[data-reveal]');
  // Reduced motion, or no observer: everything is simply there.
  if (reduce.matches || !('IntersectionObserver' in window)) { targets.forEach(el => el.classList.add('shown')); return; }
  root.classList.add('px-ready');
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      dissolve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  targets.forEach(el => io.observe(el));
  // Keyboard users reach content before it scrolls in: show it the moment anything inside takes focus.
  addEventListener('focusin', e => { const el = e.target.closest?.('[data-reveal]:not(.shown)'); if (el) { io.unobserve(el); el.classList.add('shown'); } });
  // A visitor who jumps to an anchor or prints still sees everything.
  addEventListener('beforeprint', () => targets.forEach(el => el.classList.add('shown')));
})();
