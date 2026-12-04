// /features: Rovaniemi right now from two of FindLand's own read tools (plain GET, open CORS), and the questions
// that switch between their cards. Without the network the town card picture stays in the frame.
(() => {
  const API = 'https://mcp.findland.app/v1/';
  const within = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
  const get = (tool) => fetch(API + tool, { credentials: 'omit', signal: within(9000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const set = (key, text) => document.querySelectorAll(`[data-live="${key}"]`).forEach((el) => { el.textContent = text; });
  const frame = document.querySelector('[data-live-frame]');

  if (frame) {
    get('town_now').then((env) => {
      const d = env && env.ok !== false && env.data;
      if (!d || !d.camera || !d.camera.image) { frame.classList.add('is-off'); return; }
      const cam = frame.querySelector('[data-live-cam]');
      cam.addEventListener('load', () => frame.classList.add('is-on'), { once: true });
      cam.addEventListener('error', () => frame.classList.add('is-off'), { once: true });
      cam.src = d.camera.image;
      if (d.camera.at) set('at', ' · ' + d.camera.at);
      const t = d.road && typeof d.road.air_c === 'number' ? d.road.air_c : null;
      set('temp', t == null ? 'No reading' : `${Math.round(t)} °C`);
      if (d.daylight && d.daylight.sunrise) set('daylight', `${d.daylight.sunrise}–${d.daylight.sunset}`);
      const tr = (d.trains || [])[0];
      if (tr) {
        set('train', tr.expected || tr.at);
        set('trainfrom', `${tr.train}${tr.late_minutes > 0 ? `, ${tr.late_minutes} min late` : ', on time'}`);
      } else set('train', 'None due');
    });
    get('aurora_outlook').then((env) => {
      const d = env && env.ok !== false && env.data;
      const night = d && d.nights && d.nights[0];
      if (night && night.chance) set('aurora', night.chance.charAt(0).toUpperCase() + night.chance.slice(1));
      else set('aurora', 'No outlook');
      if (env && env.say) {
        set('say', env.say);
        const at = d && d.asOf ? new Date(d.asOf).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' }) : '';
        set('saymeta', `200 · application/json${at ? ' · read ' + at + ' Finnish time' : ''}`);
      } else set('say', 'FindLand could not be reached just now. Try the address above in a minute.');
    });
  }

  // The questions: a tab bar with a sliding pill. Each tab opens its deep dive: the question, what comes back, the card.
  const bar = document.querySelector('.ft-dd-tabs');
  if (bar) {
    const tabs = [...bar.querySelectorAll('[role="tab"]')];
    const pill = bar.querySelector('.ft-dd-pill');
    const place = (tab) => {
      pill.style.width = tab.offsetWidth + 'px';
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    const show = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.toggleAttribute('data-off', !on);
      });
      place(tab);
      // Keep the chosen tab in view when the bar scrolls sideways on a phone.
      const left = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
      bar.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      if (focus) tab.focus({ preventScroll: true });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', (e) => {
        const k = e.key;
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(k)) return;
        e.preventDefault();
        const n = k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        show(tabs[n], true);
      });
    });
    const sel = () => tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];
    place(sel());
    bar.classList.add('is-ready');
    new ResizeObserver(() => place(sel())).observe(bar);
    if (document.fonts) document.fonts.ready.then(() => place(sel()));
  }
})();

// The tools on a turning ring (warp.js). The card in front is the tool shown in the panel under it, where the read
// tools run live through plain GET. The ring is filled from /features/tools, so a tool added to the connector shows up
// by itself, in its own colour, without a change to this page.
(() => {
  const section = document.querySelector('.ft-w-s');
  if (!section) return;
  const API = 'https://mcp.findland.app/v1/';
  const stage = section.querySelector('[data-warp]');
  const index = section.querySelector('.ft-w-index');
  const $ = (k) => section.querySelector(`[data-x="${k}"]`);
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const sat = () => { const d = new Date(); const add = ((6 - d.getDay() + 7) % 7) || 7; return day(add); };
  const sun = () => { const d = new Date(); const add = ((6 - d.getDay() + 7) % 7) || 7; return day(add + 1); };
  const HUSKY = { query: 'husky safari', town: 'Rovaniemi' };
  // Example inputs for each read tool. `first` runs another tool before it and passes on what it returns.
  const EX = {
    find_businesses: { args: () => HUSKY },
    get_business: { first: 'business', args: (id) => ({ id }) },
    ask_business: { first: 'business', args: (id) => ({ id, question: 'Is pickup from the hotel included?' }) },
    check_availability: { first: 'business', args: (id) => ({ business_id: id, date: day(1), people: 2 }) },
    compare_offers: { args: () => ({ kind: 'husky safari', town: 'Rovaniemi' }) },
    price_outlook: { args: () => ({ query: 'husky safari' }) },
    plan_weekend: { args: () => ({ arrival: sat(), departure: sun(), people: 2 }) },
    get_there: { args: () => ({ origin: 'London', people: 2 }) },
    aurora_outlook: { args: () => ({ place: 'Rovaniemi' }) },
    local_conditions: { args: () => ({ place: 'Rovaniemi', days: 3 }) },
    town_now: { args: () => ({ place: 'Rovaniemi' }) },
    find_outdoor_places: { args: () => ({ query: 'lean-to', town: 'Rovaniemi' }) },
    local_tips: { args: () => ({ question: 'Where can we see the aurora without a tour?' }) },
    whats_on: { args: () => ({ days: 7 }) },
    sights_near: { args: () => ({ near: 'Rovaniemi centre' }) },
    nature_near: { args: () => ({ km: 150 }) },
    bus_route: { args: () => ({ origin: 'Rovaniemi railway station', destination: 'Santa Claus Village' }) },
    coach_route: { args: () => ({ origin: 'Rovaniemi', destination: 'Levi' }) },
    ski_areas: { args: () => ({ near: 'Levi' }) },
    ice_near: { args: () => ({ near: 'Rovaniemi' }) },
    town_busy: { args: () => ({ town: 'Levi' }) },
  };
  const CHAT = {
    recommend: 'Runs in your chat, where it knows who is travelling.',
    request_booking: 'Acts for you, so it runs in your chat through MCP.',
    get_booking: 'Needs the booking id from request_booking, so it runs in your chat.',
    get_availability: 'Reads the check that check_availability started. Run that one first.',
    answer_offer: 'Acts for you, so it runs in your chat through MCP.',
    cancel_booking: 'Acts for you, so it runs in your chat through MCP.',
  };
  const GROUP = { book: 'Find and book', trip: 'Plan the trip', new: 'New' };

  // Card looks. The meshes are the component's own four, recoloured by brightness into the site's tones.
  const BASE = [
    ['#022852','#031e3f','#031934','#021831','#021b36','#022246','#022345','#020e1e','#01040f','#000416','#020b31','#021c57','#01172f','#01010c','#03001d','#0a0f4c','#112383','#0b36af','#021142','#050b47','#0c2e8f','#165bd4','#1675fd','#167bff','#03288e','#0438af','#0d66e7','#107eec','#30afff','#71dcff','#0356e8','#0259ec','#0945b0','#001a49','#3f7c9d','#d4ffff','#0365ff','#0256ea','#052a87','#00001f','#1f4c7b','#9ee7ff'],
    ['#4c2d5f','#3b2245','#3e285b','#33204f','#381844','#572571','#644096','#4f3688','#8358f6','#8d54f3','#5e20ac','#6e24b7','#482e6d','#261b48','#825bf6','#d48cff','#d07bff','#b359ff','#2d1837','#140a1b','#2c1d66','#3a2383','#693bca','#8b42ef','#411c5b','#300753','#3b006e','#500f79','#7e31c1','#9541f3','#44245a','#3f0c69','#6f15b9','#d17cff','#e2a3ff','#a668ff','#4b2f60','#4d2172','#6819aa','#9b48dc','#965dc9','#7745c4'],
    ['#ff623e','#f57337','#e49435','#fba03f','#ef6b36','#f14c36','#f29a3e','#a0a92e','#a2ba36','#fffe65','#ffd852','#f2863b','#a5b12e','#46821d','#6a6127','#b88b44','#b6bd41','#c4b838','#7e9f27','#3b5a19','#412c10','#0d1700','#255b0c','#98ad28','#a5b232','#3e7c1e','#002800','#00300f','#5b9745','#c1b833','#f3983b','#b3b431','#6fa31f','#9bc976','#edd896','#fd8c3d','#ff5f3b','#ff7d47','#ffa880','#ffc1d8','#ff8d99','#ff5438'],
    ['#48001c','#400119','#41011d','#4b021e','#47021a','#480019','#7e0036','#8c0033','#4b0120','#10000c','#1f010b','#390116','#e84396','#ff568c','#dc433c','#0e0705','#090004','#2f0213','#ff9fd9','#ff6f90','#a53625','#190d05','#050002','#2f0110','#ff67b5','#b11348','#000000','#11000c','#3e021b','#8a0c31','#e31771','#5d0027','#3a0021','#620030','#640627','#dc184a','#c10b5f','#920245','#ab054f','#910041','#650226','#c01240'],
  ];
  const RAMP = {
    book: ['#03050b', '#0b1733', '#173c86', '#4f86e8', '#dce9ff'],
    trip: ['#03060a', '#141238', '#0c5a48', '#33d996', '#e6fff4'],
    new: ['#060403', '#26110a', '#7d3c12', '#e8a24a', '#fff0d6'],
  };
  const LOOK = {
    book: { numeral: ['#a9c8ff', '#f3f7ff'], glow: '#4f86ff', accent: '#a9c8ff' },
    trip: { numeral: ['#86ffcb', '#f0fff8'], glow: '#38e39a', accent: '#bdefd9' },
    new: { numeral: ['#ffd38a', '#fff8ea'], glow: '#f2b45a', accent: '#ffd38a' },
  };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const [r, g, b] = hex(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ramp = (stops, t) => {
    const x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
    const i = Math.floor(x), f = x - i;
    const a = hex(stops[i]), b = hex(stops[i + 1]);
    return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, '0')).join('');
  };
  const meshes = {};
  const meshFor = (group, k) => {
    const key = group + k;
    if (!meshes[key]) {
      const src = BASE[k], ls = src.map(lum), lo = Math.min(...ls), hi = Math.max(...ls);
      meshes[key] = ls.map((l) => ramp(RAMP[group], Math.pow((l - lo) / (hi - lo || 1), 0.85)));
    }
    return meshes[key];
  };
  // The small graphic under the number, by what the tool does.
  const DETAIL = {
    find_businesses: ['cross', ['Rovaniemi', 'N', 'E']], recommend: ['cross', ['Best pick', '1', '2']], get_business: ['cross', ['Sourced', 'N', 'E']],
    find_outdoor_places: ['cross', ['Lipas', 'N', 'E']], sights_near: ['cross', ['Wikidata', 'N', 'E']], nature_near: ['cross', ['SYKE', 'N', 'E']],
    get_there: ['cross', ['RVN', 'N', 'E']], bus_route: ['cross', ['Digitransit', 'N', 'E']],
    coach_route: ['cross', ['Digitransit', 'N', 'E']], ski_areas: ['cross', ['OpenSkiMap', 'N', 'E']],
    ice_near: ['slider', ['Thin', 'Thick'], 0.62], town_busy: ['slider', ['Quiet', 'Full'], 0.66],
    ask_business: ['wave'], request_booking: ['wave'], get_booking: ['wave'], answer_offer: ['wave'], local_tips: ['wave'], whats_on: ['wave'],
    aurora_outlook: ['ring'], aurora_spot: ['ring'], town_now: ['ring'], town_signals: ['ring'], local_conditions: ['ring'],
    compare_offers: ['slider', ['Lowest', 'Highest'], 0.3], price_outlook: ['slider', ['Usual', 'High'], 0.42],
    check_availability: ['slider', ['Full', 'Free'], 0.72], get_availability: ['slider', ['Full', 'Free'], 0.72],
    plan_weekend: ['slider', ['Friday', 'Sunday'], 0.5], cancel_booking: ['slider', ['Booked', 'Window ends'], 0.25],
  };
  const twoLines = (label) => {
    const w = label.split(' ');
    if (w.length < 2) return label;
    let best = 1, diff = Infinity;
    for (let i = 1; i < w.length; i++) { const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length); if (d < diff) { diff = d; best = i; } }
    return w.slice(0, best).join(' ') + '\n' + w.slice(best).join(' ');
  };
  const card = (t, i) => {
    const look = LOOK[t.group] || LOOK.new;
    const d = DETAIL[t.name] || [t.group === 'book' ? 'cross' : t.group === 'trip' ? 'ring' : 'wave', ['FindLand', 'N', 'E']];
    return { title: twoLines(t.label), value: String(i + 1).padStart(2, '0'), footer: t.name, detail: d[0], labels: d[1], knob: d[2], mesh: meshFor(t.group in RAMP ? t.group : 'new', i % 4), ...look };
  };

  let tools = [];
  try { tools = JSON.parse(document.getElementById('ft-tools-data').textContent); } catch { return; }
  let live = {};
  let at = 0;
  const query = (args) => new URLSearchParams(Object.entries(args).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)])).toString().replace(/%2C/g, ',');
  const call = (tool, args) => fetch(API + tool + '?' + query(args), { credentials: 'omit', signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined })
    .then((r) => r.json().then((env) => ({ status: r.status, env })))
    .catch(() => ({ status: 0, env: null }));

  function inputs(name) {
    const box = $('inputs');
    box.textContent = '';
    const t = live[name];
    if (!t) return;
    for (const k of t.required) { const c = document.createElement('span'); c.className = 'chip req'; c.textContent = k; box.append(c); }
    for (const k of t.optional.filter((k) => k !== 'traveller' && k !== 'pass').slice(0, 6)) { const c = document.createElement('span'); c.className = 'chip'; c.textContent = k; box.append(c); }
  }

  function renderIndex() {
    index.textContent = '';
    tools.forEach((t, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.i = String(i); b.className = t.group;
      b.setAttribute('aria-label', t.label); b.textContent = String(i + 1).padStart(2, '0');
      li.append(b); index.append(li);
    });
    document.querySelectorAll('[data-tool-count]').forEach((el) => { el.textContent = String(tools.length); });
  }

  function select(i) {
    at = i;
    const t = tools[i];
    if (!t) return;
    index.querySelectorAll('button').forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    const cur = index.querySelector('[aria-current]');
    if (cur) index.scrollTo({ left: cur.offsetLeft - (index.clientWidth - cur.offsetWidth) / 2, behavior: 'smooth' });
    $('group').textContent = GROUP[t.group] || '';
    $('label').textContent = t.label;
    $('name').textContent = t.name;
    $('line').textContent = t.line;
    $('num').textContent = String(i + 1).padStart(2, '0');
    $('flatlabel').textContent = t.label;
    inputs(t.name);
    const ex = EX[t.name];
    const runnable = ex && (!live[t.name] || live[t.name].get);
    const btn = $('run');
    btn.hidden = !runnable;
    btn.textContent = 'Run it live';
    $('req').innerHTML = '';
    if (runnable) {
      const pill = document.createElement('span'); pill.textContent = 'GET';
      $('req').append(pill, document.createTextNode(`/v1/${t.name}?${query(ex.args(ex.first ? '{id}' : undefined))}`));
    } else {
      $('req').textContent = CHAT[t.name] || (live[t.name] && !live[t.name].get ? 'Runs in your chat through MCP.' : 'Runs in your chat through MCP.');
    }
    $('out').hidden = true;
    const panel = section.querySelector('.ft-x-panel');
    panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap');
  }

  async function run() {
    const i = at; const name = tools[i].name; const ex = EX[name];
    if (!ex) return;
    const btn = $('run');
    if (btn.disabled) return;
    if (ring) ring.stop();
    btn.disabled = true; btn.textContent = 'Running…';
    const t0 = performance.now();
    let args = ex.args();
    if (ex.first === 'business') {
      const f = await call('find_businesses', HUSKY);
      const id = f.env && f.env.data && f.env.data.results && f.env.data.results[0] && f.env.data.results[0].id;
      args = ex.args(id || '');
    }
    const r = await call(name, args);
    // A short pause between runs, so nobody can hammer the real sources from this page.
    setTimeout(() => { btn.disabled = false; }, 4000);
    if (i !== at) return;
    btn.textContent = 'Run it again';
    const pill = document.createElement('span'); pill.textContent = 'GET';
    $('req').replaceChildren(pill, document.createTextNode(`/v1/${name}?${query(args)}`));
    const env = r.env;
    $('say').textContent = env ? (env.say || (env.refusal && (env.refusal.reason || env.refusal.message)) || 'No answer.') : 'FindLand could not be reached just now. Try again in a minute.';
    $('meta').textContent = `${r.status || 'no answer'} · ${((performance.now() - t0) / 1000).toFixed(1)} s · read ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' })} Finnish time`;
    $('out').hidden = false;
  }

  let ring = null;
  const start = () => {
    if (ring || !window.WarpCarousel) return;
    ring = window.WarpCarousel.mount(stage, { cards: tools.map(card), index: 0, autoplay: true, interval: 4.2, step: 1, font: 'Geist, system-ui, sans-serif', onIndexChange: select });
    if (!ring) stage.classList.add('is-flat');
    else stage.classList.add('is-on');
  };
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); start(); } }, { rootMargin: '400px 0px' });
  near.observe(stage);

  const move = (i) => { if (ring) ring.go(i); else select(i); };
  index.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) move(Number(b.dataset.i)); });
  section.querySelector('.ft-w-prev').addEventListener('click', () => (ring ? ring.prev() : select((at - 1 + tools.length) % tools.length)));
  section.querySelector('.ft-w-next').addEventListener('click', () => (ring ? ring.next() : select((at + 1) % tools.length)));
  $('run').addEventListener('click', run);
  // Reading the panel holds the ring still.
  section.querySelector('.ft-x-panel').addEventListener('pointerenter', () => { if (ring) ring.stop(); });
  renderIndex();
  select(0);

  fetch('/features/tools', { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.tools || !d.tools.length) return;
      live = Object.fromEntries(d.tools.map((t) => [t.name, t]));
      const known = new Set(tools.map((t) => t.name));
      // Tools the live list no longer offers (or keeps private) leave; new ones join at the end, in amber.
      const next = tools.filter((t) => live[t.name]);
      for (const t of d.tools) {
        if (known.has(t.name)) continue;
        next.push({ name: t.name, label: t.name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), line: t.line, group: 'new' });
      }
      const changed = next.length !== tools.length || next.some((t, i) => t.name !== tools[i].name);
      const keep = tools[at] && tools[at].name;
      tools = next;
      if (changed) {
        renderIndex();
        if (ring) ring.set(tools.map(card));
        const k = Math.max(0, tools.findIndex((t) => t.name === keep));
        if (ring) ring.go(k, true);
        select(k);
      } else select(at);
    })
    .catch(() => {});
})();
