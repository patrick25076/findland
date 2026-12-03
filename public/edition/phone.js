// The home page phone: one booking played out in a chat, on a loop. Plays only while on screen and while motion
// is on; with reduced motion it shows the finished chat. Sample business, scripted owner reply.
(() => {
  const screen = document.getElementById('phone-chat');
  if (!screen) return;
  const body = screen.querySelector('.pc-body');
  const text = screen.querySelector('.pc-text');
  const hint = screen.querySelector('.pc-hint');
  const send = screen.querySelector('.pc-send');
  const steps = [...document.querySelectorAll('.chat-steps li')];
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false;

  const el = (tag, cls, content) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content != null) e.textContent = content;
    return e;
  };
  const running = () => visible && !document.hidden && root.dataset.motionPlaying !== 'false';
  // A wait that only counts time while the phone is playing, so a paused or hidden phone resumes mid-story.
  const wait = (ms) => new Promise((done) => {
    let left = ms, last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (running()) left -= now - last;
      last = now;
      if (left <= 0) done(); else setTimeout(tick, 60);
    };
    setTimeout(tick, 60);
  });
  const add = (node) => {
    body.append(node);
    if (!still) requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in')));
    else node.classList.add('in');
    return node;
  };
  const step = (i) => steps.forEach((s, n) => s.classList.toggle('on', n === i));

  const user = (words) => add(el('div', 'pc-msg pc-user', words));
  const say = (words) => add(el('div', 'pc-msg pc-say', words));
  function tool(words) {
    const t = el('div', 'pc-msg pc-tool');
    t.append(el('i', 'pc-dot'), el('span', 'pc-shimmer', words));
    return add(t);
  }
  function results() {
    const c = el('div', 'pc-msg pc-card');
    const head = el('div', 'pc-card-head');
    head.append(el('b', '', 'Husky safari in Rovaniemi'), el('span', '', 'Fri 9:00 · 2 people'));
    c.append(el('div', 'pc-strip'), head);
    const row = (n, name, line, ask) => {
      const r = el('div', 'pc-row');
      const who = el('div', 'pc-who');
      who.append(el('b', '', name), el('span', '', line));
      r.append(el('em', '', n), who, el('span', ask ? 'pc-ask' : 'pc-ask pc-ask-2', 'Ask the owner'));
      return r;
    };
    c.append(row('1', 'Northwind Husky Farm', 'Online booking · 2 hours · €150', true));
    c.append(row('2', 'Aurora Sleds', 'By phone call · 3 hours · €190', false));
    const foot = el('div', 'pc-card-foot');
    foot.append(el('b', '', 'FindLand'), el('span', '', 'In order of fit'));
    c.append(foot);
    return add(c);
  }
  function booking() {
    const c = el('div', 'pc-msg pc-card pc-booking');
    const head = el('div', 'pc-card-head');
    head.append(el('b', '', 'Northwind Husky Farm'), el('span', 'pc-state', 'Waiting for the owner'));
    const line = el('div', 'pc-book-line', 'Husky safari, 2 hours · Fri 4 Dec, 9:00 · 2 people · Anna');
    const dots = el('div', 'pc-waiting');
    dots.append(el('i'), el('i'), el('i'));
    c.append(el('div', 'pc-strip'), head, line, dots);
    return add(c);
  }
  function confirm(card) {
    card.classList.add('done');
    card.querySelector('.pc-state').textContent = 'Confirmed';
    card.querySelector('.pc-waiting').replaceWith(el('div', 'pc-receipt', 'The owner said yes by phone · signed receipt'));
  }
  async function type(words) {
    hint.hidden = true;
    text.textContent = '';
    for (const ch of words) {
      text.textContent += ch;
      await wait(still ? 0 : 34 + Math.random() * 40);
    }
    await wait(350);
    send.classList.add('ready');
    await wait(260);
    send.classList.remove('ready');
    text.textContent = '';
    hint.hidden = false;
    user(words);
  }
  async function tap(target) {
    if (!target) return;
    const a = target.getBoundingClientRect(), b = screen.getBoundingClientRect();
    const dot = el('i', 'pc-touch');
    dot.style.left = a.left - b.left + a.width / 2 + 'px';
    dot.style.top = a.top - b.top + a.height / 2 + 'px';
    screen.append(dot);
    await wait(250);
    target.classList.add('pressed');
    await wait(380);
    target.classList.remove('pressed');
    target.textContent = 'Asked';
    target.classList.add('asked');
    await wait(400);
    dot.remove();
  }

  async function story() {
    body.replaceChildren();
    step(0);
    await wait(700);
    await type('Find a husky safari for two in Rovaniemi on Friday morning');
    await wait(500);
    const t = tool('Searching FindLand');
    await wait(1700);
    t.remove();
    step(1);
    say('Two places fit. Northwind Husky Farm has Friday at 9:00. Aurora Sleds books by phone, so FindLand can call them for you.');
    await wait(500);
    const card = results();
    await wait(1900);
    await tap(card.querySelector('.pc-ask'));
    await wait(300);
    say('I can ask Northwind for Friday at 9:00, 2 people, under Anna. Send it to the owner?');
    await wait(1100);
    await type('Yes, send it');
    await wait(400);
    step(2);
    const b = booking();
    await wait(2600);
    confirm(b);
    await wait(500);
    say('Booked. The owner confirmed from their phone. See you Friday at 9:00.');
    await wait(5200);
    screen.classList.add('fade');
    await wait(600);
    screen.classList.remove('fade');
  }

  if (still) {
    // The finished chat, no motion.
    user('Find a husky safari for two in Rovaniemi on Friday morning');
    say('Two places fit. Northwind Husky Farm has Friday at 9:00. Aurora Sleds books by phone, so FindLand can call them for you.');
    results();
    user('Yes, send it');
    confirm(booking());
    say('Booked. The owner confirmed from their phone. See you Friday at 9:00.');
    step(2);
    return;
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.25 }).observe(screen);
  (async () => { for (;;) await story(); })();
})();
