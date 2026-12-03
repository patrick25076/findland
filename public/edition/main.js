const menuToggle = document.querySelector('.menu-button');
const menu = document.getElementById('mobile-menu');

function closeMenu(returnFocus = false) {
  menu.hidden = true;
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Open menu');
  if (returnFocus) menuToggle.focus();
}

menuToggle.addEventListener('click', () => {
  if (!menu.hidden) return closeMenu();
  menu.hidden = false;
  menuToggle.setAttribute('aria-expanded', 'true');
  menuToggle.setAttribute('aria-label', 'Close menu');
});
menu.addEventListener('click', () => closeMenu());
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !menu.hidden) closeMenu(true);
});
document.addEventListener('click', event => {
  if (!menu.hidden && !event.target.closest('.masthead')) closeMenu();
});
matchMedia('(min-width: 761px)').addEventListener('change', event => {
  if (event.matches) closeMenu();
});

const panel = document.getElementById('demo-panel');
if (panel) {
  const listingMarkup = panel.innerHTML;
  const progress = document.querySelectorAll('.steps li');
  const bookingTimes = ['Fri 09:00', 'Fri 11:00', 'Mon 08:00'];
  let slot = bookingTimes[0];
  let state = 'listing';

  const states = {
    waiting: {
      perspective: 'Customer view',
      title: 'Waiting for the owner',
      copy: 'The request is with Kaamos Putki. In this demo, you can open the owner’s side to answer it.',
      actions: [['owner', 'View the owner’s request']]
    },
    owner: {
      perspective: 'Owner view',
      title: 'Can you take this job?',
      copy: 'A customer in Kallio needs a leaking pipe repaired. Confirm this time or decline the request.',
      actions: [['confirm', 'Confirm this visit'], ['decline', 'Decline request']]
    },
    confirmed: {
      perspective: 'Customer view · Confirmed',
      title: 'The owner said yes.',
      copy: 'Your visit is booked. You can still cancel during the cancellation window. The business has paid 0 credits.',
      actions: [['close', 'End demo window'], ['cancel', 'Cancel booking']]
    },
    complete: {
      perspective: 'Booking receipt',
      title: '1 credit charged',
      copy: 'The cancellation window closed. One credit came from the business wallet for this confirmed booking.',
      actions: []
    },
    cancelled: {
      perspective: 'Customer view · Cancelled',
      title: 'Booking cancelled',
      copy: 'You cancelled within the window. The business paid 0 credits.',
      actions: []
    },
    declined: {
      perspective: 'Customer view · Declined',
      title: 'The owner declined.',
      copy: 'The visit was declined. The business paid 0 credits. Start again to try another time.',
      actions: []
    }
  };

  function updateProgress(index) {
    progress.forEach((item, position) => {
      if (position === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
  }

  function showState(nextState, focusHeading = true) {
    state = nextState;
    document.getElementById('demo-frame').dataset.state = state;
    const view = states[state];
    document.getElementById('toolbar-name').textContent = view.perspective;
    const actionButtons = view.actions.map(([action, label], index) =>
      '<button class="button ' + (index === 0 ? 'bright' : 'soft') + '" data-action="' + action + '">' + label + '</button>'
    ).join('');
    panel.innerHTML = '<p class="assistant-line">Leak repair requested at Kaamos Putki.</p>' +
      '<article class="listing is-' + state + '"><div class="status-slot"><b>Kaamos Putki</b><span>' + slot + ' · Kallio</span></div>' +
      '<h3 class="status-head" tabindex="-1">' + view.title + '</h3><p class="status-copy">' + view.copy + '</p>' +
      (actionButtons ? '<div class="reply-actions">' + actionButtons + '</div>' : '') + '</article>' +
      '<button class="reset" data-action="reset">Restart demo</button>';
    updateProgress(state === 'waiting' || state === 'owner' ? 1 : 2);
    if (focusHeading) panel.querySelector('h3').focus({ preventScroll: true });
  }

  function reset() {
    slot = bookingTimes[0];
    state = 'listing';
    document.getElementById('demo-frame').dataset.state = state;
    document.getElementById('toolbar-name').textContent = 'Booking preview';
    panel.innerHTML = listingMarkup;
    updateProgress(0);
    panel.querySelector('input:checked').focus({ preventScroll: true });
  }

  panel.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'request' && state === 'listing') {
      const chosen = panel.querySelector('input[name="slot"]:checked')?.value;
      if (!bookingTimes.includes(chosen)) return;
      slot = chosen;
      showState('waiting');
    } else if (action === 'owner' && state === 'waiting') showState('owner');
    else if (action === 'confirm' && state === 'owner') showState('confirmed');
    else if (action === 'decline' && state === 'owner') showState('declined');
    else if (action === 'cancel' && state === 'confirmed') showState('cancelled');
    else if (action === 'close' && state === 'confirmed') showState('complete');
    else if (action === 'reset') reset();
  });

  document.getElementById('owner-demo').addEventListener('click', () => {
    const chosen = panel.querySelector('input[name="slot"]:checked')?.value;
    if (bookingTimes.includes(chosen)) slot = chosen;
    showState('owner');
    document.getElementById('demo-frame').scrollIntoView({ block: 'center' });
  });

}

const optics = document.querySelector('.optics');
if (optics) {
  const finishes = ['ice', 'mist', 'amber'];
  const finishPicker = optics.querySelector('.finish-picker');
  const chooseRadio = value => {
    if (finishPicker) finishPicker.querySelector('input[value="' + value + '"]').checked = true;
  };
  const art = optics.querySelector('.optic-art');
  const lens = document.getElementById('lens-art');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let lastSelection = 0;
  let lightFinish;
  const reflection = new Image();
  reflection.className = 'surface-reflection';
  reflection.alt = '';

  function loadReflection() {
    const finish = optics.dataset.finish;
    if (lightFinish === finish || motion.matches) return;
    lightFinish = finish;
    reflection.src = '/edition/assets/' + finish + '-light.webp';
    art.append(reflection);
  }

  async function setFinish(finish, animate) {
    if (!finishes.includes(finish)) return;
    const selection = ++lastSelection;
    const next = new Image();
    next.src = '/edition/assets/' + finish + '-lens.webp';
    try {
      await next.decode();
    } catch {
      if (selection === lastSelection) chooseRadio(optics.dataset.finish);
      return;
    }
    if (selection !== lastSelection) return;
    art.querySelector('.previous')?.remove();
    if (animate && !motion.matches) {
      const previous = lens.cloneNode(false);
      previous.removeAttribute('id');
      previous.alt = '';
      previous.className = 'previous';
      art.append(previous);
      previous.addEventListener('animationend', () => previous.remove(), { once: true });
    }
    art.style.removeProperty('--light');
    reflection.remove();
    lightFinish = null;
    lens.src = next.src;
    optics.dataset.finish = finish;
    chooseRadio(finish);
  }

  finishPicker?.addEventListener('change', event => setFinish(event.target.value, true));
  const initial = new URLSearchParams(location.search).get('finish');
  if (finishPicker && finishes.includes(initial)) setFinish(initial, false);

  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  art.addEventListener('pointermove', event => {
    if (motion.matches || !pointer.matches || document.documentElement.dataset.motionPlaying === 'false') return;
    loadReflection();
    const box = art.getBoundingClientRect();
    const position = (event.clientX - box.left) / box.width;
    art.style.setProperty('--light', String(.1 + Math.max(0, Math.min(1, position)) * .82));
    art.style.setProperty('--ry', ((event.clientX - box.left) / box.width * 6 - 3) + 'deg');
    art.style.setProperty('--rx', (3 - (event.clientY - box.top) / box.height * 6) + 'deg');
  }, { passive: true });
  function rest() {
    art.style.removeProperty('--light');
    art.style.removeProperty('--rx');
    art.style.removeProperty('--ry');
  }
  art.addEventListener('pointerleave', rest);
  motion.addEventListener('change', rest);
  addEventListener('edition-motion', rest);
}
