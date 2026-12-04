// /map: the real town map (OpenFreeMap dark, as on /live) with every business as a pixel square, coloured by how
// FindLand reaches the owner. Filter by kind, name on hover, fresh numbers every 15 seconds.
(() => {
  const fig = document.querySelector('.real-map');
  const box = document.getElementById('town-map');
  const tip = document.getElementById('map-tip');
  const updated = document.getElementById('map-updated');
  const seed = document.getElementById('map-data');
  if (!fig || !box) return;
  const CDN = 'https://cdn.jsdelivr.net/npm/maplibre-gl@6.20.0/dist/';
  const STYLE = 'https://tiles.openfreemap.org/styles/dark';
  const LABEL = { call: 'Booked by phone call', form: 'Booked by web form', email: 'Booked by email', link: 'Own online booking', none: 'Contact details being added' };
  const COLOUR = { call: '#7ff0c3', form: '#a9c1ff', email: '#f2c46b', link: '#eef2f6', none: '#5b6577' };
  let data = null, map = null, kind = 'all', last = Date.now();
  try { data = seed ? JSON.parse(seed.textContent) : null; } catch { data = null; }

  const geo = (d) => ({
    type: 'FeatureCollection',
    features: (d?.dots || []).filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number').map((x) => ({
      type: 'Feature',
      properties: { name: x.name, reach: x.reach || 'none' },
      geometry: { type: 'Point', coordinates: [x.lng, x.lat] },
    })),
  });

  // One crisp square per colour, drawn at twice the size for sharp edges on any screen.
  function square(fill) {
    const n = 20, px = new Uint8Array(n * n * 4);
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [r, g, b] = hex(fill);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, edge = x < 3 || y < 3 || x >= n - 3 || y >= n - 3;
      px[i] = edge ? 6 : r; px[i + 1] = edge ? 8 : g; px[i + 2] = edge ? 13 : b; px[i + 3] = edge ? 200 : 255;
    }
    return { width: n, height: n, data: px };
  }

  const opacity = () => kind === 'all'
    ? ['case', ['==', ['get', 'reach'], 'none'], 0.45, 1]
    : ['case', ['==', ['get', 'reach'], kind], 1, 0.07];

  document.querySelectorAll('.map-chips button').forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.k;
    fig.dataset.k = kind;
    document.querySelectorAll('.map-chips button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (map?.getLayer('dots')) map.setPaintProperty('dots', 'icon-opacity', opacity());
  }));

  function showTip(e) {
    const f = e.features?.[0];
    if (!f || !tip) return;
    tip.textContent = '';
    const b = document.createElement('b'); b.textContent = f.properties.name || 'A business'; tip.append(b);
    const s = document.createElement('span'); s.textContent = LABEL[f.properties.reach] || ''; tip.append(s);
    const w = box.clientWidth;
    tip.style.left = Math.min(w - 220, Math.max(8, e.point.x + 14)) + 'px';
    tip.style.top = Math.max(8, e.point.y - 12) + 'px';
    tip.hidden = false;
  }

  async function start() {
    const ml = await import(CDN + 'maplibre-gl.mjs');
    ml.setWorkerUrl(CDN + 'maplibre-gl-worker.mjs');
    const c = data?.centre;
    map = new ml.Map({
      container: box,
      style: STYLE,
      center: c ? [c[1], c[0]] : [25.7294, 66.5039],
      zoom: 12.2,
      attributionControl: { compact: true },
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      for (const k of Object.keys(COLOUR)) map.addImage('px-' + k, square(COLOUR[k]), { pixelRatio: 2 });
      map.addSource('dots', { type: 'geojson', data: geo(data) });
      map.addLayer({
        id: 'dots',
        type: 'symbol',
        source: 'dots',
        layout: {
          'icon-image': ['concat', 'px-', ['get', 'reach']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 13, 0.85, 16, 1.25],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'symbol-sort-key': ['case', ['==', ['get', 'reach'], 'none'], 0, 1],
        },
        paint: { 'icon-opacity': opacity() },
      });
      map.on('mousemove', 'dots', (e) => { map.getCanvas().style.cursor = 'pointer'; showTip(e); });
      map.on('mouseleave', 'dots', () => { map.getCanvas().style.cursor = ''; if (tip) tip.hidden = true; });
    });
  }

  async function refresh() {
    if (document.hidden) return;
    try {
      const res = await fetch('/map/data', { cache: 'no-store' });
      if (!res.ok) return;
      data = await res.json();
      map?.getSource('dots')?.setData(geo(data));
      const all = document.querySelector('.map-chips [data-k="all"] b');
      if (all) all.textContent = data.total;
      for (const k of Object.keys(data.counts)) { const b = document.querySelector(`.map-chips [data-k="${k}"] b`); if (b) b.textContent = data.counts[k]; }
      const lede = document.querySelector('#map-count b'); if (lede) lede.textContent = data.total;
      last = Date.now();
    } catch { /* keep the last picture */ }
  }

  // The towns: a tap flies the map there; All Lapland fits every business in view.
  const place = document.getElementById('map-place');
  document.querySelectorAll('.map-towns button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.map-towns button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (place) place.textContent = b.dataset.town === 'all' ? 'Lapland' : b.firstChild.textContent;
    if (!map) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (b.dataset.town === 'all') {
      const pts = (data?.dots || []).filter((x) => typeof x.lat === 'number');
      if (!pts.length) return;
      const lng = pts.map((x) => x.lng), lat = pts.map((x) => x.lat);
      map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 40, duration: still ? 0 : 1400 });
    } else {
      map.flyTo({ center: [Number(b.dataset.lng), Number(b.dataset.lat)], zoom: 12.2, duration: still ? 0 : 1800, essential: true });
    }
  }));

  start().catch(() => { box.classList.add('real-map-off'); box.textContent = 'The map could not load. Refresh the page.'; });
  setInterval(refresh, 15000);
  setInterval(() => {
    const s = Math.round((Date.now() - last) / 1000);
    if (updated) updated.textContent = s < 5 ? 'Updated just now' : 'Updated ' + s + ' s ago';
  }, 5000);
  document.addEventListener('visibilitychange', refresh);
})();
