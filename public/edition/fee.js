// /pricing: the fee for a booking of a given value. €3, or 2% of bookings over €150, up to €8, in whole euros.
(() => {
  const input = document.getElementById('fee-price');
  if (!input) return;
  const out = document.getElementById('fee-price-out'), value = document.getElementById('fee-value'), why = document.getElementById('fee-why');
  const fee = (v) => (v <= 150 ? 3 : Math.max(3, Math.min(8, Math.round(v * 0.02))));
  function show() {
    const v = Number(input.value), f = fee(v);
    out.textContent = '€' + v;
    value.textContent = '€' + f;
    why.textContent = v <= 150 ? '€3 per confirmed booking' : f >= 8 ? '2% of the booking, capped at €8' : '2% of the booking';
    input.style.setProperty('--p', ((v - input.min) / (input.max - input.min) * 100).toFixed(1) + '%');
  }
  input.addEventListener('input', show);
  document.querySelectorAll('.fee-presets button').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.v; show(); }));
  show();
})();
