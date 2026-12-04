// /stats: read today's counts again every 15 seconds and show the time they were read, in the reader's own clock.
(() => {
  const lines = document.getElementById('stat-lines');
  const assistants = document.getElementById('stat-assistants');
  const read = document.getElementById('stat-read');
  const note = document.getElementById('stat-note');
  if (!lines || !assistants) return;
  const fill = (dl, rows) => {
    dl.replaceChildren(...rows.map((r) => {
      const div = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = r.label;
      if (r.small) { const s = document.createElement('small'); s.textContent = r.small; dt.append(s); }
      const dd = document.createElement('dd');
      dd.textContent = r.value;
      div.append(dt, dd);
      return div;
    }));
  };
  const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const load = async () => {
    try {
      const r = await fetch('/stats/data', { cache: 'no-store' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error);
      fill(lines, d.lines);
      fill(assistants, d.assistants);
      if (note) note.textContent = d.note;
      if (read) read.textContent = 'Read at ' + clock(d.readAt) + '. Source: findland.app/stats/data';
    } catch {
      if (read) read.textContent = 'The counters could not be read just now. Trying again in 15 seconds.';
    }
  };
  load();
  setInterval(load, 15000);
})();
