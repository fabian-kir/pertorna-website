// The page below the film. The film answers the pointer by leaning its camera; the page answers in
// the same way. The stars drift slower than the text, the rim of the glass catches the pointer, the
// two figures and the panes turn towards it, and the four steps play one after the other. Nothing waits to be
// scrolled to before it shows. All of it is extra: with the script off, or with reduced motion
// asked for, the page is complete and stands still.
import { WORKWEEK } from './film.js';
import { initGlass } from './glass.js';

const make = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const clamp = v => Math.max(-1, Math.min(1, v));

// One tile of night sky, drawn once and repeated. The same seed gives the same sky on every visit.
function sky(size, count, seed, small, large) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const canvas = Object.assign(document.createElement('canvas'), { width: size * ratio, height: size * ratio });
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const x = random() * size, y = random() * size, radius = small + (large - small) * random() ** 3;
    ctx.fillStyle = `rgb(${random() > .78 ? '176 214 255' : '255 255 255'} / ${(.22 + .6 * random()).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.fill();
  }
  return `url(${canvas.toDataURL()})`;
}

// `still` is the reduced-motion query. `onShift` is called on every frame in which something the
// travelling pebble may be sitting on has moved without the page being scrolled.
export function initPage({ still, signal, onShift = () => {} }) {
  const root = document.documentElement;
  const observers = [];
  let frame = null, shiftUntil = 0, lightDue = false, last = 0;
  const wake = () => { if (frame === null) frame = requestAnimationFrame(tick); };
  const shiftFor = ms => { shiftUntil = Math.max(shiftUntil, performance.now() + ms); wake(); };

  // ---- the sky ----
  const far = document.querySelector('.stars-far'), near = document.querySelector('.stars-near');
  far.style.backgroundImage = sky(720, 30, 7, .35, 1.05);
  near.style.backgroundImage = sky(980, 12, 29, .6, 1.5);
  function drift() {
    far.style.setProperty('--drift', (scrollY * .1 % 720).toFixed(1));
    near.style.setProperty('--drift', (scrollY * .24 % 980).toFixed(1));
  }

  // ---- the pointer: the rim of the glass catches it, and the figures and the panes turn towards it ----
  let at = null;
  const panes = new Set();
  const inSight = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) panes.add(target); else { panes.delete(target); target.style.setProperty('--lit', 0); }
    }
    lightDue = true; wake();
  }, { rootMargin: '160px' });
  document.querySelectorAll('.pane').forEach(pane => inSight.observe(pane));
  observers.push(inSight);
  function light() {
    for (const pane of panes) {
      if (!at) { pane.style.setProperty('--lit', 0); continue; }
      const r = pane.getBoundingClientRect();
      // Fully lit with the pointer on the pane, fading out over the 240 px around it.
      const away = Math.hypot(Math.max(r.left - at.x, 0, at.x - r.right), Math.max(r.top - at.y, 0, at.y - r.bottom));
      const lit = Math.max(0, 1 - away / 240);
      pane.style.setProperty('--lit', lit.toFixed(3));
      if (lit) { pane.style.setProperty('--mx', `${(at.x - r.left).toFixed(0)}px`); pane.style.setProperty('--my', `${(at.y - r.top).toFixed(0)}px`); }
    }
  }
  const leans = [...document.querySelectorAll('[data-lean]')].map(el => ({ el, x: 0, y: 0, toX: 0, toY: 0 }));
  function aim() {
    for (const lean of leans) {
      const r = lean.el.getBoundingClientRect();
      const seen = at && !still.matches && r.bottom > 0 && r.top < innerHeight;
      lean.toY = seen ? clamp((at.x - (r.left + r.right) / 2) / (innerWidth * .5)) : 0;
      lean.toX = seen ? clamp((at.y - (r.top + r.bottom) / 2) / (innerHeight * .5)) : 0;
    }
  }
  function tick(now) {
    frame = null;
    const k = 1 - Math.exp(-Math.min(.1, (now - last) / 1000 || .016) * 7);
    last = now;
    if (lightDue) { lightDue = false; light(); aim(); }
    let moving = false;
    for (const lean of leans) {
      if (Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) < .002) continue;
      lean.x += (lean.toX - lean.x) * k; lean.y += (lean.toY - lean.y) * k;
      lean.el.style.setProperty('--rx', lean.x.toFixed(4)); lean.el.style.setProperty('--ry', lean.y.toFixed(4));
      moving = true;
    }
    if (moving || now < shiftUntil) { onShift(); wake(); }
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    at = { x: event.clientX, y: event.clientY }; lightDue = true; wake();
  }, { passive: true, signal });
  root.addEventListener('pointerleave', () => { at = null; lightDue = true; wake(); }, { signal });
  // The page moves under a resting pointer too.
  window.addEventListener('scroll', () => { if (!still.matches) drift(); if (at) { lightDue = true; wake(); } }, { passive: true, signal });

  // ---- the week, as one bar ----
  const week = document.querySelector('[data-workweek]');
  if (week) {
    const asides = WORKWEEK.slices.filter(slice => !slice.core), total = asides.reduce((sum, { share }) => sum + share, 0);
    const figure = week.querySelector('.week-figure'), bar = week.querySelector('.week-bar'), key = week.querySelector('.week-key');
    week.href = WORKWEEK.source;
    figure.textContent = `${total}%`;
    [...WORKWEEK.slices.filter(slice => slice.core), ...asides].forEach(({ label, short, share, core }, i) => {
      const part = make('span', `week-part ${core ? 'core' : 'aside'}`), entry = make('span', core ? 'core' : 'aside');
      part.style.setProperty('--share', share);
      for (const el of [part, entry]) el.style.setProperty('--i', i);
      part.append(make('span', '', short), make('b', '', `${share}%`), make('em', 'week-tip', `${label}: ${share}% of the week`));
      entry.append(make('i'), short);
      bar.append(part); key.append(entry);
    });
  }

  // ---- the three sheets ----
  const base = document.querySelector('.base');
  if (base) {
    // The sheets float for as long as any of them is on the screen, and rest otherwise (see `.resting`).
    const strata = base.querySelector('.strata');
    const resting = new IntersectionObserver(([entry]) => strata.classList.toggle('resting', !entry.isIntersecting));
    resting.observe(strata);
    observers.push(resting);
    for (const el of base.querySelectorAll('[data-tier]')) {
      el.addEventListener('pointerenter', () => { base.dataset.tier = el.dataset.tier; shiftFor(600); }, { signal });
      el.addEventListener('pointerleave', () => { delete base.dataset.tier; shiftFor(600); }, { signal });
    }
    // The routines Pertorna has taken on so far, as column and row of the base sheet's sixteen by
    // sixteen: from the corner the pebble sits on, outwards.
    const taken = [[1, 14], [2, 13], [1, 12], [3, 14], [4, 12], [2, 10], [6, 14], [5, 10], [3, 8], [8, 13], [7, 11], [10, 14], [5, 6], [9, 9]];
    base.querySelector('.plate-3').append(...taken.map(([column, row]) => {
      const tile = make('b');
      tile.style.setProperty('--c', column); tile.style.setProperty('--r', row);
      return tile;
    }));
  }

  // ---- the four steps ----
  const how = document.querySelector('.how');
  if (how) {
    const DWELL = 5200;
    const steps = [...how.querySelectorAll('.step')], frames = [...how.querySelectorAll('.stage-frame')];
    let current = frames.findIndex(el => el.classList.contains('on')), timer = null;
    // They play by themselves, slowly, until someone picks a step; they wait while pointed at.
    let auto = !still.matches, seen = false, held = false, started = false;
    function plan() {
      clearTimeout(timer);
      const running = auto && seen && !held;
      how.classList.toggle('auto', running);
      if (running) timer = setTimeout(() => show((current + 1) % steps.length), DWELL);
    }
    function show(index) {
      current = index;
      steps.forEach((step, i) => {
        step.classList.toggle('on', i === index);
        step.querySelector('.step-head').setAttribute('aria-expanded', String(i === index));
      });
      frames.forEach((el, i) => el.classList.toggle('on', i === index));
      // Restart the count on the step's line.
      how.classList.remove('auto'); void how.offsetWidth;
      plan();
    }
    how.classList.add('live');
    how.style.setProperty('--dwell', `${DWELL}ms`);
    steps.forEach((step, i) => step.querySelector('.step-head').addEventListener('click', () => { auto = false; show(i); }, { signal }));
    const board = how.querySelector('.grid');
    board.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { held = true; plan(); } }, { signal });
    board.addEventListener('pointerleave', () => { held = false; plan(); }, { signal });
    const onShow = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      // The first time it comes into view, it starts from the first step.
      if (seen && auto && !started) { started = true; show(0); } else plan();
    }, { threshold: .35 });
    onShow.observe(board);
    observers.push(onShow);
    show(current);
  }

  if (!still.matches) drift();
  // The panes and the bars of the week become real glass where the browser can do it.
  const plainGlass = initGlass('.pane, .week-part', signal);
  return () => {
    plainGlass();
    observers.forEach(observer => observer.disconnect());
    if (frame !== null) cancelAnimationFrame(frame);
  };
}
