// Real glass for the page's panes: they bend what is behind them instead of only blurring it.
// The method is the one described in "Liquid Glass in the Browser: Refraction with CSS and SVG"
// (kube.io, 2025). A pane is a flat sheet with a rounded rim, the bezel. A ray that enters through
// the rim is refracted once, by Snell's law, and lands on the background a little further in; how
// far depends only on how far from the edge it entered. That distance is worked out once per
// profile, written into an image as a vector per pixel (red is x, green is y, 128 is "not moved"),
// and handed to an SVG filter whose feDisplacementMap moves the backdrop by it. A second image, the
// light caught on the rim, is laid on top. The panes carry text, so the flat of a pane is frosted
// and dimmed; the rim is left clear, which is where the bending shows. The filter is applied as
// `backdrop-filter: url(#...)`, which only Chromium does; everywhere else the panes keep the blur
// the stylesheet gives them.
const INDEX = 1.5, SAMPLES = 127, SVG = 'http://www.w3.org/2000/svg';
// The rim's height over its width, from the edge (0) to the flat of the pane (1): a convex squircle.
const surface = x => (1 - (1 - x) ** 4) ** .25;

// How far, in pixels, a ray entering at each of SAMPLES distances across the rim lands from where
// it would have landed without the glass. `rise` is the height of the rim, `depth` the sheet under it.
function refraction(bezel, rise, depth) {
  const shifts = new Float32Array(SAMPLES);
  let most = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const x = (i + .5) / SAMPLES, d = .001;
    const slope = (surface(Math.min(1, x + d)) - surface(Math.max(0, x - d))) / (2 * d) * rise / bezel;
    const incident = Math.atan(slope), refracted = Math.asin(Math.sin(incident) / INDEX);
    shifts[i] = Math.tan(incident - refracted) * (surface(x) * rise + depth);
    most = Math.max(most, shifts[i]);
  }
  return { shifts, most };
}

// The two images for a rounded rectangle of this size: the displacement map and the rim light.
// The map's third channel, which the displacement does not read, says how clear the glass is at
// each pixel: clear on the rim, frosted on the flat. The light is grey on black rather than white
// that fades out: the screen blend that lays it on the glass, which is opaque, makes the same of
// both, and an image without holes can be cut into pieces that lie over each other (see `slices`).
function images(width, height, radius, { bezel, rise, depth, light, shine }) {
  const { shifts, most } = refraction(bezel, rise, depth);
  const map = new ImageData(width, height), rim = new ImageData(width, height);
  const lx = Math.cos(light), ly = Math.sin(light), halfW = width / 2, halfH = height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4, dx = x + .5 - halfW, dy = y + .5 - halfH;
      // Distance in from the nearest edge, and the outward direction at that edge.
      const px = Math.abs(dx) - (halfW - radius), py = Math.abs(dy) - (halfH - radius);
      let inside, nx, ny;
      if (px > 0 && py > 0) { const far = Math.hypot(px, py); inside = radius - far; nx = px / far * Math.sign(dx); ny = py / far * Math.sign(dy); }
      else if (px > py) { inside = radius - px; nx = Math.sign(dx); ny = 0; }
      else { inside = radius - py; nx = 0; ny = Math.sign(dy); }
      let vx = 0, vy = 0, clear = 0;
      if (inside >= 0 && inside < bezel) {
        const across = inside / bezel, shift = shifts[Math.min(SAMPLES - 1, Math.floor(across * SAMPLES))] / most;
        // A convex rim bends the ray inwards, so what shows at the rim comes from further in.
        vx = -nx * shift; vy = -ny * shift;
        const fade = Math.max(0, Math.min(1, (across - .4) / .6));
        clear = 1 - fade * fade * (3 - 2 * fade);
        // The light on the rim: strongest where the edge faces the light or faces away from it,
        // a hard line on the edge itself and a soft return across the rim.
        const facing = Math.abs(nx * lx + ny * ly) ** 1.6;
        const line = Math.max(0, 1 - inside / 1.6), soft = (1 - across) ** 3 * .22;
        rim.data[at] = rim.data[at + 1] = rim.data[at + 2] = Math.round(255 * shine * Math.min(1, facing * (line + soft) + line * .12));
      }
      rim.data[at + 3] = 255;
      map.data[at] = Math.round(128 + vx * 127); map.data[at + 1] = Math.round(128 + vy * 127); map.data[at + 2] = Math.round(255 * clear); map.data[at + 3] = 255;
    }
  }
  return { map, rim, most };
}
// The part of `pixels` at x, y of w by h, as an image.
function cut(pixels, x, y, w, h) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d').putImageData(pixels, -x, -y, x, y, w, h);
  return canvas.toDataURL();
}
// Chrome sends a filter's images along with every frame that draws the pane, and two images the
// size of the pane, for every pane on the screen, sixty times a second, cost more than the rest of
// the page together. So the images are cut as a nine-slice: along a straight side of the rim both
// are the same at every point, and inside the rim they are flat, so a pane's filter puts them
// together from four corners, a strip one pixel long for each side, stretched along it, and a flat
// colour in the middle, which gives the very same pixels. The pieces depend only on the rim, not on
// the size of the pane, so a pane that changes size only moves them. A pane too small to have a
// straight side keeps whole images. `size` is how far in from the edge a corner reaches; the last
// column of a corner is already on the straight side and the last row of a side is already flat,
// so the sides run the whole length under the corners, the flat runs under everything, and no seam
// can show where two pieces meet on a pane that is turned and drawn between pixels.
function slices(radius, options) {
  const size = Math.ceil(Math.max(radius, options.bezel)) + 1, n = 2 * size + 1, S = size;
  const { map, rim, most } = images(n, n, radius, options);
  const from = [[S, 0, 1, S], [S, S + 1, 1, S], [0, S, S, 1], [S + 1, S, S, 1], [0, 0, S, S], [S + 1, 0, S, S], [0, S + 1, S, S], [S + 1, S + 1, S, S]];
  return { size, most, map: from.map(r => cut(map, ...r)), rim: from.map(r => cut(rim, ...r)) };
}
function whole(width, height, radius, options) {
  const { map, rim, most } = images(width, height, radius, options);
  return { whole: true, most, map: [cut(map, 0, 0, width, height)], rim: [cut(rim, 0, 0, width, height)] };
}
// Where each piece goes on a pane of this size: the top, bottom, left and right sides, then the four corners.
const placed = (S, w, h) => [[0, 0, w, S], [0, h - S, w, S], [0, 0, S, h], [w - S, 0, S, h], [0, 0, S, S], [w - S, 0, S, S], [0, h - S, S, S], [w - S, h - S, S, S]];

// A colour matrix that dims by `light` and saturates by `colour` in one step.
function tone(light, colour) {
  const grey = [.213, .715, .072];
  const rows = [0, 1, 2].map(i => [...grey.map((weight, j) => (light * (weight * (1 - colour) + (i === j ? colour : 0))).toFixed(4)), 0, 0]);
  return [...rows, [0, 0, 0, 1, 0]].flat().join(' ');
}
const node = (name, attributes) => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};

// Gives every element matching `selector` its own filter, sized to it, built when it comes near
// the screen and rebuilt when its size has settled after a change. Returns a function that undoes it.
export function initGlass(selector, signal) {
  const chromium = /Chrome\//.test(navigator.userAgent);
  const panes = [...document.querySelectorAll(selector)];
  if (!chromium || !panes.length) return () => {};
  const sheet = node('svg', { width: 0, height: 0, 'aria-hidden': 'true', 'color-interpolation-filters': 'sRGB' });
  sheet.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
  document.body.append(sheet);
  const made = new Map(), built = new Map(), cuts = new Map(), waiting = new Map();
  function build(el) {
    const width = Math.round(el.offsetWidth), height = Math.round(el.offsetHeight);
    if (!width || !height) return;
    const style = getComputedStyle(el), radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, width / 2, height / 2);
    const small = height < 120;
    // A thicker rim on the large panes; the slim bars of the week get one in proportion.
    const options = { bezel: small ? Math.min(22, height / 3) : 38, rise: small ? 18 : 30, depth: small ? 14 : 30, light: -60 * Math.PI / 180, shine: small ? .5 : .42 };
    const reach = Math.ceil(Math.max(radius, options.bezel)) + 1, entire = width < 2 * reach + 1 || height < 2 * reach + 1;
    const key = [entire ? `${width}x${height}` : 'cut', radius, options.bezel, small].join('x');
    if (!built.has(key)) built.set(key, entire ? whole(width, height, radius, options) : slices(radius, options));
    const pieces = built.get(key);
    let filter = made.get(el);
    const fresh = !filter;
    // Pieces that are still right only need moving: built again, their images would load again.
    if (!fresh && cuts.get(el) === pieces) return fit(el, width, height);
    if (fresh) {
      filter = node('filter', { id: `glass-${made.size + 1}`, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0 });
      sheet.append(filter); made.set(el, filter);
    }
    cuts.set(el, pieces);
    const images = (hrefs, name) => hrefs.map((href, i) => node('feImage', { href, result: `${name}${i}`, preserveAspectRatio: 'none' }));
    const merge = (result, inputs) => { const m = node('feMerge', { result }); m.append(...inputs.map(input => node('feMergeNode', { in: input }))); return m; };
    const map = images(pieces.map, 'map'), rim = images(pieces.rim, 'rim');
    const level = pieces.whole ? [] : [node('feFlood', { 'flood-color': 'rgb(128,128,0)', result: 'level' })], dark = pieces.whole ? [] : [node('feFlood', { 'flood-color': '#000', result: 'dark' })];
    // The map and the light are put together from their pieces. Then the backdrop twice, both bent by
    // the map: frosted and dimmed for the flat of the pane, nearly clear for its rim. The map's third
    // channel cuts the clear one down to the rim, and the light goes on top.
    filter.replaceChildren(
      ...level, ...map, merge('map', [...level, ...map].map(part => part.getAttribute('result'))),
      node('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: small ? 5 : 10, edgeMode: 'duplicate', result: 'soft' }),
      node('feDisplacementMap', { in: 'soft', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', result: 'frost' }),
      node('feColorMatrix', { in: 'frost', type: 'matrix', values: tone(small ? 1 : Number(el.dataset.glassDim ?? .56), 1.2), result: 'flat' }),
      node('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 1.1, edgeMode: 'duplicate', result: 'sharp' }),
      node('feDisplacementMap', { in: 'sharp', in2: 'map', xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' }),
      node('feColorMatrix', { in: 'map', type: 'matrix', values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0', result: 'where' }),
      node('feComposite', { in: 'bent', in2: 'where', operator: 'in', result: 'lip' }),
      node('feComposite', { in: 'lip', in2: 'flat', operator: 'over', result: 'glass' }),
      ...dark, ...rim, merge('rim', [...dark, ...rim].map(part => part.getAttribute('result'))),
      node('feBlend', { in: 'rim', in2: 'glass', mode: 'screen' }),
    );
    // A channel runs from -0.5 to 0.5 of `scale`, so twice the largest shift gives true pixels.
    for (const bend of filter.querySelectorAll('feDisplacementMap')) bend.setAttribute('scale', (pieces.most * 2).toFixed(2));
    fit(el, width, height);
    if (fresh) { show(el); el.classList.add('refracts'); }
  }
  // While a pane is changing size its pieces move with it (whole images are stretched to it); the
  // filter is built again once it rests, in case its corners have changed.
  function fit(el, width, height) {
    const filter = made.get(el), pieces = cuts.get(el);
    if (!filter) return;
    filter.setAttribute('width', width); filter.setAttribute('height', height);
    const places = pieces.whole ? [[0, 0, width, height]] : placed(pieces.size, width, height);
    for (const name of ['map', 'rim']) places.forEach(([x, y, w, h], i) => {
      const image = filter.querySelector(`[result="${name}${i}"]`);
      for (const [attribute, value] of Object.entries({ x, y, width: Math.max(0, w), height: Math.max(0, h) })) image.setAttribute(attribute, value);
    });
  }
  // A pane that cannot be seen, such as the frame of a step while another step is on, gives its
  // filter up: Chrome still draws a backdrop filter that is hidden, and sends its images along with
  // every frame of the page. The pane has it back before it shows again, since a frame turns visible
  // at once and only then fades in, and lets it go once it has faded out and turned hidden.
  function show(el) {
    el.style.backdropFilter = el.checkVisibility({ visibilityProperty: true }) ? `url(#${made.get(el).id})` : 'none';
  }
  const recheck = targets => { for (const el of made.keys()) if (targets.some(target => target.contains(el))) show(el); };
  const turns = new MutationObserver(records => recheck(records.map(record => record.target)));
  turns.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class'] });
  document.addEventListener('transitionend', event => { if (event.propertyName === 'visibility') recheck([event.target]); }, { signal });
  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (!made.has(target)) continue;
      fit(target, Math.round(target.offsetWidth), Math.round(target.offsetHeight));
      clearTimeout(waiting.get(target));
      waiting.set(target, setTimeout(() => build(target), 160));
    }
  });
  const near = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      near.unobserve(target); build(target); sizes.observe(target);
    }
  }, { rootMargin: '700px' });
  panes.forEach(pane => near.observe(pane));
  const undo = () => {
    near.disconnect(); sizes.disconnect(); turns.disconnect(); sheet.remove();
    for (const timer of waiting.values()) clearTimeout(timer);
    for (const el of made.keys()) { el.style.backdropFilter = ''; el.classList.remove('refracts'); }
  };
  signal?.addEventListener('abort', undo);
  return undo;
}
