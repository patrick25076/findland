// The home page search: ask /find, then draw the businesses as plain text (their words are data, not markup).
(() => {
  const form = document.getElementById('find-form');
  const out = document.getElementById('find-results');
  const status = document.getElementById('find-status');
  if (!form || !out) return;
  const field = form.querySelector('textarea');
  const button = form.querySelector('button');
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  field.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const q = field.value.trim();
    if (q.length < 3) { field.focus(); return; }
    button.disabled = true; button.textContent = 'Finding…';
    out.hidden = false; out.setAttribute('aria-busy', 'true');
    status.textContent = 'Reading the businesses’ own websites…';
    out.querySelector('.find-list')?.remove();
    out.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    try {
      const res = await fetch('/find?q=' + encodeURIComponent(q), { cache: 'no-store' });
      const d = await res.json();
      const rows = d.results || [];
      status.textContent = rows.length ? (d.say || rows.length + ' businesses found.') : (d.say || 'Nothing found. Try other words.');
      if (rows.length) {
        const list = el('ol', 'find-list');
        for (const r of rows) {
          const li = el('li', 'find-card');
          const head = el('div', 'find-head');
          head.append(el('b', '', r.name));
          li.append(head);
          if (r.line) li.append(el('p', 'find-line', r.line));
          if (r.offers.length) { const ul = el('ul', 'find-offers'); r.offers.forEach(o => ul.append(el('li', '', o))); li.append(ul); }
          const acts = el('div', 'find-acts');
          { const a = el('a', 'button bright small', 'Book it in chat'); a.href = '/chat'; acts.append(a); }
          if (r.website) { const w = el('a', 'quiet-action', 'Their website'); w.href = r.website; w.target = '_blank'; w.rel = 'noopener nofollow'; acts.append(w); }
          li.append(acts);
          list.append(li);
        }
        out.append(list);
      }
    } catch {
      status.textContent = 'The search is busy. Try again in a moment.';
    } finally {
      button.disabled = false; button.textContent = 'Find';
      out.removeAttribute('aria-busy');
    }
  });
})();
// iOS Safari has no field-sizing: grow the search box with what is typed.
(() => {
  const ta = document.getElementById('find-q');
  if (!ta || CSS.supports('field-sizing', 'content')) return;
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; };
  ta.addEventListener('input', fit);
})();
