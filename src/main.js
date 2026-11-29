import './style.css';
import { BEATS, DURATION, PEBBLE_DOCKS, WORKWEEK, isWide } from './film.js';
import { initPage } from './page.js';
import { createLock, PEBBLE_SHARE } from './lock.js';

const story = document.querySelector('#story');
const captions = [...document.querySelectorAll('.caption')];
const playButton = document.querySelector('#play-toggle');
const status = document.querySelector('.film-status');
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const lifetime = new AbortController();
const { signal } = lifetime;
// `?t=12.5` opens the film frozen at that second, for looking at one frame.
const frozenAt = new URLSearchParams(location.search).get('t');
let playing = !prefersReduced.matches && frozenAt === null;
let elapsed = frozenAt === null ? 0 : Math.min(DURATION, Math.max(0, Number(frozenAt) || 0));
let clock = elapsed;
let currentBeat = -1;
let lastFrame = null;
let scene = null;
let inView = true;
let raf = null;
let needsRender = true;
let failed = false;
const pointer = { x: 0, y: 0 };
let typing = null;

// Each caption line is typed out; the full text stays underneath for layout and screen readers.
// A phrase in <em class="mark"> stays on one line and lights up once it has been typed in full.
const typedLines = new Map();
for (const line of document.querySelectorAll('.caption .line')) {
  const ghost = Object.assign(document.createElement('span'), { className: 'ghost' });
  const typed = Object.assign(document.createElement('span'), { className: 'typed' });
  typed.setAttribute('aria-hidden', 'true');
  let length = 0;
  const pieces = [...line.childNodes].map(node => {
    const piece = { text: node.textContent, from: length, mark: node.nodeType === 1, el: document.createElement(node.nodeType === 1 ? 'em' : 'span') };
    if (piece.mark) piece.el.className = node.className;
    length += piece.text.length; typed.append(piece.el); return piece;
  });
  ghost.append(...line.childNodes);
  line.append(ghost, typed);
  typedLines.set(line, { pieces, length });
}
function showTyped(line, count) {
  for (const piece of typedLines.get(line).pieces) {
    piece.el.textContent = piece.text.slice(0, Math.max(0, count - piece.from));
    if (piece.mark) piece.el.classList.toggle('lit', count >= piece.from + piece.text.length);
  }
}
function typeCaption(caption) {
  clearTimeout(typing);
  const lines = [...caption.querySelectorAll('.line')];
  const instant = prefersReduced.matches || frozenAt !== null;
  lines.forEach((line, i) => {
    showTyped(line, instant ? typedLines.get(line).length : 0);
    line.classList.toggle('cursor', instant ? i === lines.length - 1 : i === 0);
  });
  if (instant) return;
  let row = 0, col = 0;
  const step = () => {
    const line = lines[row];
    showTyped(line, ++col);
    if (col < typedLines.get(line).length) { typing = setTimeout(step, 38); return; }
    if (++row === lines.length) return;
    line.classList.remove('cursor'); lines[row].classList.add('cursor'); col = 0;
    typing = setTimeout(step, 450);
  };
  typing = setTimeout(step, 300);
}

// One segment per caption, as long as its part of the film; a click jumps there.
const parts = captions.map((caption, i) => {
  const part = document.createElement('button');
  part.type = 'button';
  part.style.flexGrow = (BEATS[i + 1] ?? DURATION) - BEATS[i];
  part.title = [...caption.querySelectorAll('.ghost')].map(ghost => ghost.textContent).join(' ');
  part.setAttribute('aria-label', `Part ${i + 1} of ${captions.length}: ${part.title}`);
  part.append(document.createElement('span'));
  part.addEventListener('click', () => { if (!failed) seek(BEATS[i], !prefersReduced.matches); }, { signal });
  return part;
});
document.querySelector('.film-parts').append(...parts);

function setBeat(index) {
  if (index === currentBeat) return;
  // Played straight through, the caption before stays as a grey line above the new one, like the
  // row a typewriter has just left. After a jump there is no row before.
  const before = index === currentBeat + 1 ? captions[currentBeat] : null;
  currentBeat = index;
  captions.forEach((el, i) => {
    el.classList.toggle('left', el.classList.contains('past') && el !== before);
    el.classList.toggle('past', el === before);
    el.classList.toggle('active', i === index);
    el.setAttribute('aria-hidden', String(i !== index));
    el.inert = i !== index;
  });
  parts.forEach((part, i) => part.setAttribute('aria-current', String(i === index)));
  for (const line of before?.querySelectorAll('.line') ?? []) { showTyped(line, typedLines.get(line).length); line.classList.remove('cursor'); }
  typeCaption(captions[index]);
  story.dataset.beat = index;
}
// The page's own pebble sits in the bottom right corner of the screen whenever the one in the film
// is not on show: once the film has sent it there, or once the film is scrolled away.
// There is one pebble. Its home is that corner; wherever the page has a place for it, it leaves the
// corner when the place scrolls into view and comes home when the place leaves. The places are
// empty slots that only hold the room for it. A "back" place is behind a group of glass: there the
// pebble grows into the body that floats behind the panes. The "pair" is the two founders: there
// it splits in two. The "lock" is under the headline of the limits: there it turns into a padlock.
const pebble = document.querySelector('.pebble-dock'), pebbleHome = document.querySelector('.pebble-home');
const pebblePair = [...document.querySelectorAll('[data-pebble-slot="pair"]')];
const pebbleSlots = [...document.querySelectorAll('[data-pebble-slot]')].filter(slot => !pebblePair.includes(slot) || slot === pebblePair[0]);
const isBack = place => place.dataset.pebbleSlot === 'back', isLock = place => place.dataset.pebbleSlot === 'lock';
// The pebble is drawn twice, small and large, and each is scaled from its own size, so it is sharp
// in the corner and sharp as a body the size of the screen.
const HOME_SIZE = 36, NEAR_SIZE = 62, FAR_SIZE = 640, JUMP_MS = 380, DIVE_MS = 820;
// The lock is the pebble's third drawing (lock.js), 200 px wide in the stylesheet. It forms once the
// pebble has landed and is undone in the time of the jump away.
const LOCK_SIZE = 200, LOCK_MS = 1050, UNLOCK_MS = 320;
const pebbleLock = createLock();
pebble.append(pebbleLock.el);
const pebbleTwin = pebble.parentNode.insertBefore(Object.assign(document.createElement('span'), { className: 'pebble-twin', ariaHidden: 'true' }), pebble);
pebbleTwin.append(Object.assign(document.createElement('span'), { className: 'pebble' }));
const bodiesOf = el => [el.querySelector('.pebble:not(.pebble-back)'), el.querySelector('.pebble-back')];
const pebbleBodies = bodiesOf(pebble), twinBodies = bodiesOf(pebbleTwin);
document.documentElement.classList.add('pebble-travels');
function spotOf(place) {
  const r = place.getBoundingClientRect(), spot = { x: r.left + r.width / 2, y: r.top + r.height / 2, size: place === pebbleHome ? HOME_SIZE : place.offsetWidth * (isLock(place) ? PEBBLE_SHARE : 1) };
  // A body in the background passes slower than the page in front of it.
  if (isBack(place) && !prefersReduced.matches) spot.y -= Math.max(-1, Math.min(1, (spot.y - innerHeight / 2) / innerHeight)) * Math.min(90, innerWidth * .07);
  return spot;
}
let pebblePlace = pebbleHome, pebbleNow = null, pebbleJump = null, pebbleFrame = null, twinNow = null, twinJump = null, lockAt = 0, lockSeen = null;
const pebbleShown = () => document.documentElement.classList.contains('pebble-docked');
// Where the pebble should be: the place nearest the middle of the screen, of those that are well
// onto it. A small place keeps the pebble for as long as it is whole on the screen; any place it is
// in counts as nearer than it is and holds it while any of it shows, which keeps the pebble from
// going back and forth at an edge. The two founders count as one place.
const roomOf = place => (place === pebblePair[0] ? pebblePair : [place]).map(el => el.getBoundingClientRect());
function pebbleBelongs() {
  if (!pebbleShown()) return pebbleHome;
  const within = (r, edge) => r.width > 0 && r.top > edge && r.bottom < innerHeight - edge;
  if (pebblePlace !== pebbleHome && !isBack(pebblePlace) && roomOf(pebblePlace).some(r => within(r, 12))) return pebblePlace;
  let best = pebbleHome, nearest = Infinity;
  for (const slot of pebbleSlots) {
    const room = roomOf(slot), middle = room.reduce((sum, r) => sum + (r.top + r.bottom) / 2, 0) / room.length;
    if (!room[0].width) continue;
    // The lock's place stays under its headline while the page scrolls, so it may sit nearer the edge of a low window.
    const fits = isBack(slot) ? middle > innerHeight * .16 && middle < innerHeight * .84 : room.some(r => within(r, isLock(slot) ? 20 : 90));
    const holds = slot === pebblePlace && room.some(r => r.bottom > 12 && r.top < innerHeight - 12);
    if (!fits && !holds) continue;
    const off = Math.abs(middle - innerHeight / 2) - (slot === pebblePlace ? innerHeight * .25 : 0);
    if (off < nearest) { best = slot; nearest = off; }
  }
  return best;
}
// Off at once and easing into the landing: quick, and it reads as a jump rather than a glide.
function leap(jump, to, now) {
  const k = prefersReduced.matches ? 1 : Math.min(1, (now - jump.at) / jump.ms), e = 1 - (1 - k) ** 3, { from } = jump;
  const hop = Math.sin(Math.PI * e) * Math.min(90, 30 + Math.hypot(to.x - from.x, to.y - from.y) * .1);
  // The size goes by ratio, so growing to a hundred times its width does not happen in the first instant.
  return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e - hop, size: from.size * (to.size / from.size) ** e, stretch: Math.sin(Math.PI * e), eased: e, done: k >= 1 };
}
// Only properties the compositor can move on its own: no layout and no repaint per frame, which
// matters behind the glass, which is costly to paint again.
function drawPebble(el, [near, far], spot, shown = 1) {
  const stretch = (spot.stretch ?? 0) * Math.min(1, NEAR_SIZE / spot.size), wide = 1 - .07 * stretch, tall = 1 + .12 * stretch;
  const large = far ? Math.max(0, Math.min(1, (spot.size - 90) / 130)) : 0;
  el.style.translate = `${spot.x.toFixed(1)}px ${spot.y.toFixed(1)}px`;
  near.style.scale = `${(spot.size / NEAR_SIZE * wide).toFixed(3)} ${(spot.size / NEAR_SIZE * tall).toFixed(3)}`;
  near.style.opacity = ((1 - large) * shown).toFixed(3);
  if (far) { far.style.scale = `${(spot.size / FAR_SIZE * wide).toFixed(4)} ${(spot.size / FAR_SIZE * tall).toFixed(4)}`; far.style.opacity = (large * shown).toFixed(3); }
}
// The pebble's drawings float on one beat (pebble-float in the stylesheet), counted from the start of
// the page. A drawing that cannot be seen is held still, because a running animation has the browser
// draw the whole page again sixty times a second, which behind the glass is costly; when it shows
// again it rejoins the beat. It is held only after a moment, so it still floats while it fades out.
const floatHolds = new Map();
function floatWhile(el, on) {
  const float = el.getAnimations().find(a => a.animationName === 'pebble-float');
  if (!float) return;
  if (on) {
    clearTimeout(floatHolds.get(el)); floatHolds.delete(el);
    if (float.playState === 'paused') float.play();
    if (float.startTime !== 0) float.startTime = 0;
  } else if (float.playState === 'running' && !floatHolds.has(el)) {
    floatHolds.set(el, setTimeout(() => { floatHolds.delete(el); float.pause(); }, 450));
  }
}
function movePebble(now = performance.now()) {
  pebbleFrame = null;
  const next = pebbleBelongs();
  // While it is hidden it is nowhere: when it comes back it appears where it belongs, without
  // popping into the corner and setting off on a jump in the same breath.
  if (!pebbleShown()) { pebbleNow = null; pebbleJump = null; twinNow = null; twinJump = null; lockAt = 0; }
  if (next !== pebblePlace) {
    const dive = isBack(next) || isBack(pebblePlace);
    if (pebbleNow) pebbleJump = { from: pebbleNow, at: now, ms: dive ? DIVE_MS : JUMP_MS, behind: isBack(pebblePlace) };
    // At the founders the second pebble comes out of the first; on the way out it goes back into it.
    if (next === pebblePair[0]) { twinNow = pebbleNow; twinJump = pebbleNow && { from: pebbleNow, at: now, ms: JUMP_MS + 120 }; }
    else if (pebblePlace === pebblePair[0]) twinJump = twinNow && { from: twinNow, at: now, ms: JUMP_MS };
    pebblePlace = next; pebble.classList.toggle('at-slot', next !== pebbleHome);
  }
  // A place that is on its way moves with the page, so the target is read again every frame.
  let spot = spotOf(pebblePlace), moving = false;
  if (pebbleJump) {
    spot = leap(pebbleJump, spot, now);
    if (spot.done) pebbleJump = null; else moving = true;
  }
  pebbleNow = spot;
  // Behind the page for as long as it is, or was until this jump lands, a body in the background.
  pebble.classList.toggle('back', isBack(pebblePlace) || Boolean(pebbleJump?.behind));
  // How far it is a lock: on the way to 1 once it has landed at the lock's place, back to 0 otherwise.
  const locked = isLock(pebblePlace) && !pebbleJump && pebbleShown() ? 1 : 0;
  if (lockAt !== locked) {
    const passed = lockSeen === null ? 0 : now - lockSeen;
    lockAt = prefersReduced.matches ? locked : locked ? Math.min(1, lockAt + passed / LOCK_MS) : Math.max(0, lockAt - passed / UNLOCK_MS);
    lockSeen = now;
    if (lockAt !== locked) moving = true;
  } else lockSeen = null;
  // Eased both ways, and on the way in it goes a little past the lock and settles, like a catch closing.
  const eased = lockAt < .5 ? 4 * lockAt ** 3 : 1 - (-2 * lockAt + 2) ** 3 / 2;
  const amount = eased + (locked ? .05 * Math.sin(Math.PI * Math.max(0, (lockAt - .7) / .3)) : 0);
  // The lock is laid over the pebble while the two still have the same outline, and the pebble goes once it is covered.
  const cover = Math.min(1, eased / .14), under = Math.max(0, Math.min(1, (cover - .6) / .4));
  drawPebble(pebble, pebbleBodies, spot, 1 - under);
  pebbleLock.set(amount);
  pebbleLock.el.style.opacity = cover.toFixed(3);
  pebbleLock.el.style.scale = (spot.size / (PEBBLE_SHARE * LOCK_SIZE)).toFixed(4);
  const paired = pebblePlace === pebblePair[0];
  if (paired || twinJump) {
    let twin = paired ? spotOf(pebblePair[1]) : { ...spot, size: Math.min(spot.size, NEAR_SIZE) }, shown = 1;
    if (twinJump) {
      twin = leap(twinJump, twin, now);
      if (!paired) shown = 1 - twin.eased ** 3;
      if (twin.done) twinJump = null; else moving = true;
    }
    twinNow = twin;
    drawPebble(pebbleTwin, twinBodies, twin, shown);
  } else twinNow = null;
  pebbleTwin.classList.toggle('on', Boolean(twinNow) && (paired || Boolean(twinJump)));
  const seen = pebbleShown();
  floatWhile(pebbleBodies[0], seen && Number(pebbleBodies[0].style.opacity) > 0);
  floatWhile(pebbleLock.el, seen && cover > 0);
  floatWhile(twinBodies[0], seen && pebbleTwin.classList.contains('on') && Number(twinBodies[0].style.opacity) > 0);
  if (moving) queuePebble();
}
function queuePebble() { if (pebbleFrame === null) pebbleFrame = requestAnimationFrame(movePebble); }
window.addEventListener('scroll', queuePebble, { passive: true, signal });
window.addEventListener('resize', queuePebble, { signal });
function syncDock() {
  const docked = failed || !inView || elapsed >= PEBBLE_DOCKS[1] - .1;
  if (docked !== document.documentElement.classList.contains('pebble-docked')) { document.documentElement.classList.toggle('pebble-docked', docked); queuePebble(); }
}
// Tell the scene where on the canvas the pebble's home is, so its own pebble can fly to exactly that spot.
function aimDock() {
  const at = spotOf(pebbleHome), frame = story.getBoundingClientRect();
  scene.setDock((at.x - frame.left) / frame.width * 2 - 1, 1 - (at.y - frame.top) / frame.height * 2, at.size);
}
function syncUI() {
  const ended = elapsed >= DURATION;
  const label = ended ? 'Replay' : playing ? 'Pause' : 'Play';
  playButton.dataset.state = label.toLowerCase();
  playButton.setAttribute('aria-label', `${label} the film`);
  playButton.title = label;
  story.dataset.playing = String(playing && !ended);
  story.dataset.time = elapsed.toFixed(2);
  const beat = Math.max(0, BEATS.findLastIndex(t => elapsed >= t));
  setBeat(beat);
  syncDock();
  parts.forEach((part, i) => {
    const from = BEATS[i], to = BEATS[i + 1] ?? DURATION;
    part.style.setProperty('--played', Math.min(1, Math.max(0, (elapsed - from) / (to - from))).toFixed(3));
  });
}
function requestFrame() {
  if (raf === null && !document.hidden && inView) raf = requestAnimationFrame(frame);
}
function frame(now) {
  raf = null;
  const ended = elapsed >= DURATION;
  // After the last frame the story stops but the set keeps breathing.
  const alive = scene && !failed && (playing || (ended && !prefersReduced.matches && frozenAt === null));
  if (lastFrame !== null && alive) {
    // The scene keeps the film in time by drawing it a little softer while frames are being dropped.
    scene.pace(now - lastFrame, now);
    const dt = Math.min(.1, (now - lastFrame) / 1000);
    clock += dt;
    if (playing) {
      elapsed = Math.min(DURATION, elapsed + dt);
      if (elapsed >= DURATION) playing = false;
    }
    needsRender = true;
  }
  lastFrame = now;
  syncUI();
  // While the camera is still easing towards the mouse there is another frame to draw, paused or not.
  if (scene && needsRender && !failed) aimDock();
  if (scene && needsRender && !failed) needsRender = scene.update(elapsed, clock, prefersReduced.matches, pointer);
  // The camera moves under a resting mouse, so what it points at is asked again each frame.
  if (alive) trackChart();
  if (alive || needsRender) requestFrame();
}
function seek(seconds, play = playing) {
  elapsed = Math.min(DURATION, Math.max(0, seconds)); clock = elapsed;
  playing = play; lastFrame = null; needsRender = true;
  syncUI(); requestFrame();
}
function togglePlayback() {
  if (failed) return;
  if (elapsed >= DURATION) return seek(0, true);
  playing = !playing; lastFrame = null; needsRender = true;
  syncUI(); requestFrame();
}
playButton.addEventListener('click', togglePlayback, { signal });
story.addEventListener('keydown', event => {
  if (event.target !== story || event.code !== 'Space') return;
  event.preventDefault(); togglePlayback();
}, { signal });
// The sign behind Luca shows one number. Pointing at it lists the slices behind the number, and a
// click opens the study. The note is a real link, so the keyboard reaches it too; a finger gets
// it with a first tap and follows it with a second.
const note = document.querySelector('.chart-note');
note.href = WORKWEEK.source;
note.querySelector('.chart-rows').append(...[...WORKWEEK.slices.filter(s => !s.core), ...WORKWEEK.slices.filter(s => s.core)].map(({ label, share, core }) => {
  const row = document.createElement('span');
  row.className = core ? 'core' : 'aside';
  row.append(document.createElement('i'), label, Object.assign(document.createElement('b'), { textContent: `${share}%` }));
  return row;
}));
const asideShare = WORKWEEK.slices.reduce((sum, { share, core }) => sum + (core ? 0 : share), 0);
note.querySelector('.chart-sum').textContent = `${asideShare}% of the week goes to work around the work, ${100 - asideShare}% to the job itself.`;
let mouseAt = null, noteHeld = false;
function onChart(x, y, target) {
  if (!scene || failed || target?.closest?.('a, button')) return false;
  const rect = story.getBoundingClientRect();
  return scene.overChart((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
}
// Beside the point given (in the film's own pixels), on whichever side has room.
function showNote(on, x = 0, y = 0) {
  note.classList.toggle('shown', on);
  story.classList.toggle('chart-hover', on && !noteHeld);
  scene?.setChartHover(on);
  if (on) {
    const left = x + 18 + note.offsetWidth > story.clientWidth - 12 ? x - 18 - note.offsetWidth : x + 18;
    const top = y + 18 + note.offsetHeight > story.clientHeight - 12 ? y - 18 - note.offsetHeight : y + 18;
    note.style.translate = `${Math.max(12, left)}px ${Math.max(12, top)}px`;
  }
  needsRender = true; requestFrame();
}
function trackChart() {
  if (!mouseAt || noteHeld || document.activeElement === note) return;
  const rect = story.getBoundingClientRect();
  showNote(onChart(mouseAt.x, mouseAt.y, mouseAt.target), mouseAt.x - rect.left, mouseAt.y - rect.top);
}
// The mouse also leans the camera a few degrees, so the film is a place to look into and not a video.
story.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  mouseAt = { x: event.clientX, y: event.clientY, target: event.target };
  trackChart();
  if (prefersReduced.matches) return;
  const rect = story.getBoundingClientRect();
  pointer.x = (event.clientX - rect.left) / rect.width - .5;
  pointer.y = (event.clientY - rect.top) / rect.height - .5;
  needsRender = true; requestFrame();
}, { signal });
story.addEventListener('pointerleave', () => {
  mouseAt = null; if (!noteHeld && document.activeElement !== note) showNote(false);
  pointer.x = 0; pointer.y = 0; needsRender = true; requestFrame();
}, { signal });
story.addEventListener('click', event => {
  if (note.contains(event.target)) return;
  const rect = story.getBoundingClientRect(), hit = onChart(event.clientX, event.clientY, event.target);
  if (hit && event.pointerType === 'mouse') { window.open(WORKWEEK.source, '_blank', 'noopener'); return; }
  noteHeld = hit; note.classList.toggle('held', hit);
  showNote(hit, event.clientX - rect.left, event.clientY - rect.top);
}, { signal });
note.addEventListener('focus', () => {
  if (!scene || noteHeld) return;
  const at = scene.chartAnchor();
  showNote(true, at.x * story.clientWidth, at.y * story.clientHeight);
}, { signal });
note.addEventListener('blur', () => { if (!noteHeld) showNote(false); }, { signal });
// The stylesheet places the captions by the same test the scene frames its shots by.
const framing = new ResizeObserver(() => {
  story.dataset.frame = isWide(story.clientWidth, story.clientHeight) ? 'wide' : 'tall';
  needsRender = true; requestFrame();
});
framing.observe(story);
document.addEventListener('visibilitychange', () => {
  lastFrame = null;
  if (document.hidden && raf !== null) { cancelAnimationFrame(raf); raf = null; }
  if (!document.hidden) { needsRender = true; requestFrame(); }
}, { signal });
prefersReduced.addEventListener('change', () => {
  playing = false; lastFrame = null; needsRender = true;
  syncUI(); requestFrame();
}, { signal });
const observer = new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting && entry.intersectionRatio > .2;
  // The caption's blinking cursor rests while none of the film is on the screen (see `.resting`).
  story.classList.toggle('resting', !entry.isIntersecting);
  lastFrame = null;
  if (!inView && raf !== null) { cancelAnimationFrame(raf); raf = null; }
  syncDock();
  if (inView) { needsRender = true; requestFrame(); }
}, { threshold: [0, .2, .5] });
observer.observe(story);

function showFallback(error) {
  console.warn('The 3D film is unavailable; the page remains readable.', error);
  failed = true; playing = false;
  document.body.classList.add('no-webgl');
  playButton.disabled = true;
  status.textContent = 'The 3D film could not load. The rest of the page explains Pertorna.';
  syncUI();
}
document.querySelector('#scene').addEventListener('webglcontextlost', event => {
  event.preventDefault(); showFallback('WebGL context lost');
}, { signal });

// Everything below the film that moves; it tells the pebble when one of its places has moved.
const leavePage = initPage({ still: prefersReduced, signal, onShift: queuePebble });
movePebble();
syncUI();
try {
  // The windows inside the film are drawn with the page's typeface, so it has to be there first.
  await Promise.all(['400', '500', '600'].map(weight => document.fonts.load(`${weight} 24px Manrope`)));
  const { createScene } = await import('./scene.js');
  scene = createScene(document.querySelector('#scene'));
  aimDock();
  scene.update(elapsed, clock, prefersReduced.matches, pointer);
  // What the film shows later is made ready in the background, so it does not stall a frame when it comes.
  scene.warm().catch(() => {});
  document.querySelector('.scene-wrap').classList.add('loaded');
  if (frozenAt !== null) document.querySelector('.scene-wrap').style.transition = 'none';
  document.documentElement.dataset.sceneReady = 'true';
  lastFrame = null; needsRender = true; requestFrame();
} catch (error) { showFallback(error); }

if (import.meta.env.DEV) window.__film = { seek };
if (import.meta.hot) import.meta.hot.dispose(() => {
  lifetime.abort(); observer.disconnect(); framing.disconnect(); clearTimeout(typing); leavePage();
  if (pebbleFrame !== null) cancelAnimationFrame(pebbleFrame);
  pebbleTwin.remove();
  if (raf !== null) cancelAnimationFrame(raf);
  scene?.dispose();
});
