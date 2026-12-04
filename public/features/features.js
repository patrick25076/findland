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

  // The questions: a vertical tab list. Arrow keys move between them; the card beside them changes.
  const tabs = [...document.querySelectorAll('.ft-asks [role="tab"]')];
  const show = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.toggleAttribute('data-off', !on);
    });
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t));
    t.addEventListener('keydown', (e) => {
      const k = e.key;
      if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(k)) return;
      e.preventDefault();
      const n = k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : (i + (k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      show(tabs[n], true);
    });
  });
})();

// The tool explorer: pick a tool, see what it does and its inputs, and run the read tools live through plain GET.
// The list on the page is refreshed from /features/tools, so a tool added to the connector shows up by itself.
(() => {
  const root = document.querySelector('.ft-x');
  if (!root) return;
  const API = 'https://mcp.findland.app/v1/';
  const list = root.querySelector('.ft-x-list');
  const $ = (k) => root.querySelector(`[data-x="${k}"]`);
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
  let live = {};
  let current = null;
  const tabs = () => [...list.querySelectorAll('[role="tab"]')];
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
    for (const k of t.optional.filter((k) => k !== 'traveller').slice(0, 6)) { const c = document.createElement('span'); c.className = 'chip'; c.textContent = k; box.append(c); }
  }

  function select(tab, focus) {
    current = tab;
    tabs().forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    if (focus) tab.focus();
    const name = tab.dataset.tool;
    $('group').textContent = GROUP[tab.dataset.group] || '';
    $('label').textContent = tab.dataset.label;
    $('name').textContent = name;
    $('line').textContent = tab.dataset.line;
    inputs(name);
    const ex = EX[name];
    const runnable = ex && (!live[name] || live[name].get);
    $('run').hidden = !runnable;
    $('req').innerHTML = '';
    if (runnable) {
      const pill = document.createElement('span'); pill.textContent = 'GET';
      $('req').append(pill, document.createTextNode(`/v1/${name}?${query(ex.args(ex.first ? '{id}' : undefined))}`));
    } else {
      $('req').textContent = CHAT[name] || 'Runs in your chat through MCP.';
    }
    $('out').hidden = true;
    const panel = root.querySelector('.ft-x-panel');
    panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap');
  }

  async function run() {
    const tab = current; const name = tab.dataset.tool; const ex = EX[name];
    if (!ex) return;
    const btn = $('run');
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Running…';
    const t0 = performance.now();
    let args = ex.args();
    if (ex.first === 'business') {
      const f = await call('find_businesses', HUSKY);
      const id = f.env && f.env.data && f.env.data.results && f.env.data.results[0] && f.env.data.results[0].id;
      args = ex.args(id || '');
    }
    const r = await call(name, args);
    if (tab !== current) return;
    btn.textContent = 'Run it again';
    // A short pause between runs, so nobody can hammer the real sources from this page.
    setTimeout(() => { if (tab === current) btn.disabled = false; }, 4000);
    const pill = document.createElement('span'); pill.textContent = 'GET';
    $('req').replaceChildren(pill, document.createTextNode(`/v1/${name}?${query(args)}`));
    const env = r.env;
    $('say').textContent = env ? (env.say || (env.refusal && (env.refusal.reason || env.refusal.message)) || 'No answer.') : 'FindLand could not be reached just now. Try again in a minute.';
    $('meta').textContent = `${r.status || 'no answer'} · ${((performance.now() - t0) / 1000).toFixed(1)} s · read ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' })} Finnish time`;
    $('out').hidden = false;
  }

  list.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) select(t); });
  list.addEventListener('keydown', (e) => {
    const all = tabs(); const i = all.indexOf(document.activeElement);
    if (i < 0 || !['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    select(all[n], true);
  });
  $('run').addEventListener('click', run);
  select(tabs()[0]);

  fetch('/features/tools', { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.tools || !d.tools.length) return;
      live = Object.fromEntries(d.tools.map((t) => [t.name, t]));
      const known = new Set(tabs().map((t) => t.dataset.tool));
      const fresh = d.tools.filter((t) => !known.has(t.name));
      if (fresh.length) {
        const g = document.createElement('p'); g.className = 'ft-x-group'; g.setAttribute('role', 'presentation'); g.textContent = 'New';
        list.append(g);
        for (const t of fresh) {
          const b = document.createElement('button');
          b.type = 'button'; b.setAttribute('role', 'tab'); b.className = 'new'; b.tabIndex = -1;
          b.setAttribute('aria-selected', 'false'); b.setAttribute('aria-controls', 'ft-x-panel');
          const label = t.name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
          Object.assign(b.dataset, { tool: t.name, label, line: t.line, group: 'new' });
          const s = document.createElement('span'); s.textContent = label; const c = document.createElement('code'); c.textContent = t.name;
          b.append(s, c); list.append(b);
        }
      }
      // Tools the live list no longer offers (or keeps private) leave the page; the count is what is left.
      for (const t of tabs()) if (!live[t.dataset.tool]) { if (t === current) current = null; t.remove(); }
      list.querySelectorAll('.ft-x-group').forEach((g) => { const nx = g.nextElementSibling; if (!nx || nx.classList.contains('ft-x-group')) g.remove(); });
      if (!current && tabs()[0]) select(tabs()[0]);
      document.querySelectorAll('[data-tool-count]').forEach((el) => { el.textContent = String(tabs().length); });
      if (current) inputs(current.dataset.tool);
    })
    .catch(() => {});
})();
