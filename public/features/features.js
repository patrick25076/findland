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
