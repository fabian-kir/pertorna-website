// The pebble as a padlock. Under the headline of the limits there is a place for the pebble
// (`data-pebble-slot="lock"`); once it has landed there its outline turns into a lock, and it turns
// back into a pebble on the way out. One outline is morphed, not two pictures faded: both shapes are
// measured from the same middle, as a distance for every direction, and the lock in between is the
// mix of the two distances. The hole in the shackle opens later than the rest, and the keyhole last.
//
// The lock is drawn in a box of 100 by 124. The same numbers draw the still lock that
// `index.html` carries for a page without scripts, and that drawing also holds the paint (the
// glass, the shine, the depth) that this one refers to by id.
const NS = 'http://www.w3.org/2000/svg';
export const LOCK_WIDTH = 100, LOCK_HEIGHT = 124;
// How wide the pebble is when it lands, as a share of the lock it becomes.
export const PEBBLE_SHARE = .8;
const MIDDLE = [50, 62], HOLE_MIDDLE = [50, 41], RAYS = 360, HOLE_RAYS = 120;
const KEYHOLE = 'M50 71.5a7.5 7.5 0 0 1 4.3 13.65L55.6 97a2 2 0 0 1-2 2.2h-7.2a2 2 0 0 1-2-2.2l1.3-11.85A7.5 7.5 0 0 1 50 71.5Z';

const arc = (cx, cy, rx, ry, from, to, steps = 24) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = from + (to - from) * i / steps;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});
const PI = Math.PI;
// The lock's outside: the shackle's outer arch on a body with rounded corners.
const lockOutline = () => [
  [20, 50], ...arc(50, 36, 30, 30, PI, 2 * PI, 60), [80, 50],
  ...arc(80, 64, 14, 14, 1.5 * PI, 2 * PI), ...arc(80, 106, 14, 14, 0, .5 * PI),
  ...arc(20, 106, 14, 14, .5 * PI, PI), ...arc(20, 64, 14, 14, PI, 1.5 * PI),
];
// The opening of the shackle, closed along the top of the body.
const holeOutline = () => [[33, 50], ...arc(50, 36, 17, 17, PI, 2 * PI, 40), [67, 50]];
// The pebble as the stylesheet draws it: four quarter ellipses (its border radius) turned by -14 degrees.
function pebbleOutline() {
  const w = LOCK_WIDTH * PEBBLE_SHARE, h = w * 56 / 62, x0 = MIDDLE[0] - w / 2, y0 = MIDDLE[1] - h / 2, x1 = x0 + w, y1 = y0 + h;
  const points = [
    ...arc(x0 + .58 * w, y0 + .55 * h, .58 * w, .55 * h, PI, 1.5 * PI), ...arc(x1 - .42 * w, y0 + .48 * h, .42 * w, .48 * h, 1.5 * PI, 2 * PI),
    ...arc(x1 - .5 * w, y1 - .52 * h, .5 * w, .52 * h, 0, .5 * PI), ...arc(x0 + .5 * w, y1 - .45 * h, .5 * w, .45 * h, .5 * PI, PI),
  ];
  const turn = -14 * PI / 180, cos = Math.cos(turn), sin = Math.sin(turn);
  return points.map(([x, y]) => [MIDDLE[0] + (x - MIDDLE[0]) * cos - (y - MIDDLE[1]) * sin, MIDDLE[1] + (x - MIDDLE[0]) * sin + (y - MIDDLE[1]) * cos]);
}
// How far the outline is from the middle in each of `count` directions.
function reach(outline, [cx, cy], count) {
  return Float64Array.from({ length: count }, (_, i) => {
    const a = 2 * PI * i / count, dx = Math.cos(a), dy = Math.sin(a);
    let far = 0;
    for (let j = 0; j < outline.length; j++) {
      const [ax, ay] = outline[j], [bx, by] = outline[(j + 1) % outline.length], ex = bx - ax, ey = by - ay, cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const t = ((ax - cx) * ey - (ay - cy) * ex) / cross, u = ((ax - cx) * dy - (ay - cy) * dx) / cross;
      if (t > far && u >= -1e-6 && u <= 1 + 1e-6) far = t;
    }
    return far;
  });
}
const smooth = (from, to, v) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

export function createLock() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'pebble-lock');
  svg.setAttribute('viewBox', `0 0 ${LOCK_WIDTH} ${LOCK_HEIGHT}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const body = document.createElementNS(NS, 'g');
  body.setAttribute('filter', 'url(#lock-depth)');
  body.setAttribute('fill-rule', 'evenodd');
  const shapes = ['url(#lock-glass)', 'url(#lock-shine)'].map(fill => {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', fill);
    return path;
  });
  const keyhole = document.createElementNS(NS, 'path');
  keyhole.setAttribute('class', 'lock-key');
  keyhole.setAttribute('d', KEYHOLE);
  body.append(...shapes);
  svg.append(body, keyhole);

  const pebble = reach(pebbleOutline(), MIDDLE, RAYS), lock = reach(lockOutline(), MIDDLE, RAYS), hole = reach(holeOutline(), HOLE_MIDDLE, HOLE_RAYS);
  const ring = (cx, cy, count, radius) => {
    let d = '';
    for (let i = 0; i < count; i++) {
      const a = 2 * PI * i / count, r = radius(i);
      d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
    }
    return `${d}Z`;
  };
  let drawn = -1;
  // `amount` runs from 0, the pebble, to 1, the lock; a little past 1 is the spring at the end.
  function set(amount) {
    if (amount === drawn) return;
    drawn = amount;
    const opening = smooth(.28, 1, amount);
    let d = ring(MIDDLE[0], MIDDLE[1], RAYS, i => pebble[i] + (lock[i] - pebble[i]) * amount);
    // The opening starts lower, inside the pebble, and rises into the shackle as it widens.
    if (opening > .02) d += ring(HOLE_MIDDLE[0], HOLE_MIDDLE[1] + (1 - opening) * 9, HOLE_RAYS, i => hole[i] * opening);
    for (const shape of shapes) shape.setAttribute('d', d);
    keyhole.style.opacity = smooth(.6, 1, amount).toFixed(3);
  }
  set(0);
  return { el: svg, set };
}
