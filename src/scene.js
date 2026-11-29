import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DURATION, PEBBLE_DOCKS, WORKWEEK, isWide, sceneTime } from './film.js';

// Everything in this file runs on the scene's own clock; `update` converts from the film's.
const END = sceneTime(DURATION), DOCKS = PEBBLE_DOCKS.map(sceneTime);

// The whole set is authored here: an office with no walls, on a slab floating in space.
// Look: porcelain furniture, graphite hardware, and far too much glass. Units are metres.

const lerp = THREE.MathUtils.lerp;
const clamp01 = x => Math.min(1, Math.max(0, x));
const ramp = (t, a, b) => clamp01((t - a) / (b - a));
const ease = (t, a, b) => { const x = ramp(t, a, b); return x * x * (3 - 2 * x); };
// Rises with a small overshoot, for things that pop into being.
const pop = (t, a, b) => { const x = ramp(t, a, b) - 1, c = 1.70158; return x <= -1 ? 0 : 1 + (c + 1) * x * x * x + c * x * x; };
const between = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));
// A pose that is struck, not eased into: it arrives with a little too much and settles, is held,
// and is let go of gently. The person in the film moves from pose to pose this way.
const strike = (t, a, b, c, d) => pop(t, a, b) * (1 - ease(t, c, d));
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const FONT = 'Manrope, "Helvetica Neue", Arial, sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

// Where things stand. Luca faces -z; the camera lives in the +x +z quadrant.
const DESK_TOP = .78;
const LAPTOP = new THREE.Vector3(-.2, DESK_TOP, .12);
const SEAT = .47;
const LUCA = new THREE.Vector3(-.2, SEAT, .68);
const PEBBLE_HOVER = new THREE.Vector3(.86, 1.2, .02);
const CARD_POS = new THREE.Vector3(.1, 1.98, -.3);
const ENGINE_POS = new THREE.Vector3(.5, 1.16, -.16);

// The floating windows hang on one invisible wall behind the laptop, so their layout is a flat
// one in (u right, v up, d towards Luca) and nothing hides behind anything by accident.
const WALL = { o: new THREE.Vector3(-.2, 1.84, -.52), yaw: .32, scale: 1.22 };
const WALL_U = new THREE.Vector3(Math.cos(WALL.yaw), 0, -Math.sin(WALL.yaw));
const WALL_N = new THREE.Vector3(Math.sin(WALL.yaw), 0, Math.cos(WALL.yaw));
const onWall = (v, u, h, d) => v.copy(WALL.o).addScaledVector(WALL_U, u * WALL.scale).addScaledVector(WALL_N, d).setY(WALL.o.y + h * WALL.scale);

// A shot orbits a target: azimuth from +z towards +x, elevation, distance. Pairs of keys are holds
// with a slow drift; the gaps are moves. The page keeps its captions in the top left of the frame,
// so every shot looks down far enough to leave that corner to open space.
const orbit = (t, l, az, el, d, f = 34) => ({ t, l, f, p: [l[0] + d * Math.sin(az) * Math.cos(el), l[1] + d * Math.sin(el), l[2] + d * Math.cos(az) * Math.cos(el)] });
const WIDE = [.25, 1, -.15], WORK = [.5, 1.48, -.3], CHAT = [.38, 1.74, -.25], GRINDING = [.45, 1.5, -.3], OFFER = [.35, 1.35, -.15], CARD = [.2, 1.68, -.2];
const SHOTS = [
  orbit(0, WIDE, .57, .29, 9.9, 30), orbit(5, WIDE, .57, .29, 9.2, 30),
  orbit(7.6, WORK, .55, .18, 5), orbit(12.4, WORK, .55, .18, 4.9),
  orbit(14.6, CHAT, .5, .14, 3.85), orbit(19, CHAT, .5, .14, 3.75),
  orbit(21.4, GRINDING, .72, .15, 5.1), orbit(24.6, GRINDING, .76, .15, 5),
  orbit(26.6, OFFER, .6, .17, 4.9), orbit(31.2, OFFER, .6, .17, 4.8),
  // In close for the proposal, the film's highlight.
  orbit(32.4, CARD, .5, .12, 3.9), orbit(38.8, CARD, .5, .12, 3.8),
  orbit(43.4, WIDE, .57, .29, 9.3, 30), orbit(END, WIDE, .57, .29, 9.9, 30),
];
// Reduced motion: one fixed shot that holds everything the film ever shows.
const STILL_SHOT = orbit(0, [.3, 1.4, -.25], .58, .18, 6.6);

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07090c');
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 200);
  scene.add(camera);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envMap = pmrem.fromScene(roomEnv, .03);
  scene.environment = envMap.texture;
  scene.environmentIntensity = .5;
  roomEnv.dispose(); pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#cfd9e8', '#0a0c10', .45));
  const key = new THREE.DirectionalLight('#fff3e2', 2.7);
  key.position.set(-3.5, 6.5, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 20 });
  key.shadow.normalBias = .02; key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9cc3ff', 1.6);
  rim.position.set(4.5, 3, -5);
  scene.add(rim);

  // ---- materials -------------------------------------------------------------------------
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, ...o });
  const glassMat = o => new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, roughness: .06, thickness: .12, ior: 1.5, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.5, ...o });
  const M = {
    porcelain: std('#e9ebef', { roughness: .55 }),
    paper: std('#f6f6f3', { roughness: .8 }),
    graphite: std('#262a31', { roughness: .45, metalness: .35 }),
    alu: std('#535962', { roughness: .32, metalness: .75 }),
    slab: new THREE.MeshPhysicalMaterial({ color: '#12151b', roughness: .3, metalness: .15, clearcoat: 1, clearcoatRoughness: .18 }),
    // Luca wears a green close to the plants', not a colour of the interface: a sage hoodie, denim, white sneakers.
    // Cloth and hair are matt. A strong sheen rims every form with light and makes it look inflated.
    hoodie: new THREE.MeshPhysicalMaterial({ color: '#5c8370', roughness: .96, sheen: .28, sheenRoughness: .85, sheenColor: new THREE.Color('#a9c9b8') }),
    rib: new THREE.MeshPhysicalMaterial({ color: '#4a6c5b', roughness: .96, sheen: .22, sheenRoughness: .85, sheenColor: new THREE.Color('#93b3a2') }),
    denim: new THREE.MeshPhysicalMaterial({ color: '#2f3b53', roughness: .92, sheen: .25, sheenRoughness: .8, sheenColor: new THREE.Color('#7286ab') }),
    sneaker: std('#f1f0ec', { roughness: .6 }),
    sole: std('#c9ccd2', { roughness: .7 }),
    skin: new THREE.MeshPhysicalMaterial({ color: '#d9a181', roughness: .72, sheen: .18, sheenRoughness: .7, sheenColor: new THREE.Color('#f3c8ae') }),
    // The hands lie right under the laptop's light, which washes them out: the same skin, a tone deeper.
    hand: std('#b47c5c', { roughness: .78 }),
    hair: new THREE.MeshPhysicalMaterial({ color: '#2a201c', roughness: .88, sheen: .3, sheenRoughness: .8, sheenColor: new THREE.Color('#6b5246'), side: THREE.DoubleSide }),
    glass: glassMat({ thickness: .08, attenuationColor: new THREE.Color('#bfe0f5'), attenuationDistance: .9, dispersion: 3, envMapIntensity: .7 }),
    pane: glassMat({ roughness: .2, thickness: .1, color: '#eef4ff', dispersion: 2 }),
    shell: glassMat({ roughness: .03, thickness: .06, color: '#eaf2ff', attenuationColor: new THREE.Color('#a9cdf0'), attenuationDistance: .6, envMapIntensity: 1.1 }),
  };

  // ---- small builders --------------------------------------------------------------------
  const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  function add(geo, material, parent, x = 0, y = 0, z = 0, shadow = true) {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = shadow; parent.add(m); return m;
  }
  const box = (parent, w, h, d, material, x, y, z, r = .012, shadow = true) =>
    add(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, parent, x, y, z, shadow);
  const cyl = (parent, rTop, rBottom, h, material, x, y, z) => add(new THREE.CylinderGeometry(rTop, rBottom, h, 40), material, parent, x, y, z);
  const ball = (parent, r, material, x, y, z) => add(new THREE.SphereGeometry(r, 40, 28), material, parent, x, y, z);
  const UP = new THREE.Vector3(0, 1, 0), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  // A fixed-length capsule laid between two joints.
  function bone(parent, r, length, material) { return add(new THREE.CapsuleGeometry(r, length, 6, 20), material, parent); }
  function setBone(m, a, b) {
    m.position.copy(a).add(b).multiplyScalar(.5);
    m.quaternion.setFromUnitVectors(UP, tmpA.copy(b).sub(a).normalize());
  }
  function texture(w, h, draw) {
    const el = document.createElement('canvas'); el.width = w; el.height = h;
    const ctx = el.getContext('2d'); draw(ctx, w, h);
    const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    return t;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  const type = (ctx, weight, size) => { ctx.font = `${weight} ${size}px ${FONT}`; };

  // ---- space -----------------------------------------------------------------------------
  // Still grain, the same on every frame, and faint: it varies each pixel by about 4 % of its own
  // brightness (and by about one level where there is next to none), which is enough for the long
  // dark gradients of the sky and of the planet not to show as steps.
  const GRAIN = 'vec3 grained(vec3 c, vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); float g = fract((q.x + q.y) * q.z) - .5; return c * (1. + .08 * g) + g * 1.2 / 255.; }';
  // A soft band of light fixed to the lens, as on the Pertorna deck cover; the stars are in the world.
  // It is drawn straight onto the screen. `frame` says which part of the composed picture the
  // screen shows, so the band stays where it was composed however the frame is cut or shifted.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, toneMapped: false, fog: false, uniforms: { frame: { value: new THREE.Vector4(0, 0, 1, 1) } },
    vertexShader: 'uniform vec4 frame; varying vec2 vUv; void main() { vUv = frame.xy + uv * frame.zw; gl_Position = vec4(position.xy * 2., 0., 1.); }',
    fragmentShader: `
      varying vec2 vUv;
      ${GRAIN}
      void main() {
        vec3 col = mix(vec3(.020, .024, .031), vec3(.035, .043, .059), smoothstep(0., .5, vUv.y));
        col = mix(col, vec3(.051, .067, .090), smoothstep(.45, 1., vUv.y));
        float arch = sin(vUv.x * 3.14159);
        float d = vUv.y - (.5 + .2 * arch - .1 * vUv.x);
        col += vec3(.40, .48, .60) * exp(-d * d / .022) * (.3 + .7 * arch) * .34;
        col = grained(col, gl_FragCoord.xy);
        gl_FragColor = vec4(pow(max(col, 0.), vec3(2.2)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  backdrop.renderOrder = -10; backdrop.frustumCulled = false; scene.add(backdrop);
  const starGeo = new THREE.BufferGeometry();
  {
    const n = 1100, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = hash(i * 3.1) * 2 - 1, a = hash(i * 7.7 + 2) * Math.PI * 2, s = Math.sqrt(1 - u * u), R = 90;
      pos.set([Math.cos(a) * s * R, u * R, Math.sin(a) * s * R], i * 3);
      const b = .25 + Math.pow(hash(i * 1.3 + 9), 3) * .75, warm = hash(i * 5.9) > .8;
      col.set([b * (warm ? 1 : .86), b * .92, b * (warm ? .84 : 1)], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: .9, depthWrite: false, toneMapped: false }));
  scene.add(stars);

  // ---- the slab --------------------------------------------------------------------------
  const island = group(scene);
  // Things that float free of the slab and bob on the clock: { o, y, rate, turn }.
  const drifting = [];
  const rr2 = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  {
    const w = 4.6, d = 3.7, r = .62, s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); s.lineTo(-w / 2 + r, d / 2);
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); s.lineTo(-w / 2, -d / 2 + r); s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const geo = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 5, curveSegments: 28 });
    geo.rotateX(-Math.PI / 2);
    const slab = add(geo, M.slab, island, .05, -.105, -.2); slab.castShadow = false;
    // A second, glass slab underneath catches the rim light and makes the edge read as glass.
    const under = add(geo, glassMat({ roughness: .3, thickness: .5, color: '#cfe2ff', attenuationColor: new THREE.Color('#6fa8e8'), attenuationDistance: 1.5 }), island, .05, -.26, -.2, false);
    under.scale.set(.99, 1, .99);
    // A seam of light in the groove between the two layers, so the slab reads as a made thing.
    const seamGeo = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false, curveSegments: 28 }).rotateX(-Math.PI / 2);
    add(seamGeo, new THREE.MeshBasicMaterial({ color: '#5fb6e6', toneMapped: false }), island, .05, -.158, -.2, false).scale.set(1.001, 1, 1.001);
    // Two small slabs drift nearby, lower down: the office is one island of several.
    for (const [x, y, z, size, turn] of [[-3.5, -1.05, 2.3, .2, .5], [-4.6, -2.1, -.6, .13, -.4]]) {
      const small = group(scene, x, y, z); small.scale.setScalar(size); small.rotation.y = turn;
      add(geo, M.slab, small, 0, -.105, 0, false); add(seamGeo, new THREE.MeshBasicMaterial({ color: '#5fb6e6', toneMapped: false }), small, 0, -.158, 0, false);
      add(geo, under.material, small, 0, -.26, 0, false).scale.set(.99, 1, .99);
      drifting.push({ o: small, y, rate: .5 + size, turn: 0 });
    }
    // A rug under the desk, to give the floor a middle.
    const rw = 3.1, rd = 2.25, rr = .28, rug = new THREE.Shape();
    rug.moveTo(-rw / 2 + rr, -rd / 2); rug.lineTo(rw / 2 - rr, -rd / 2); rug.absarc(rw / 2 - rr, -rd / 2 + rr, rr, -Math.PI / 2, 0);
    rug.lineTo(rw / 2, rd / 2 - rr); rug.absarc(rw / 2 - rr, rd / 2 - rr, rr, 0, Math.PI / 2);
    rug.lineTo(-rw / 2 + rr, rd / 2); rug.absarc(-rw / 2 + rr, rd / 2 - rr, rr, Math.PI / 2, Math.PI);
    rug.lineTo(-rw / 2, -rd / 2 + rr); rug.absarc(-rw / 2 + rr, -rd / 2 + rr, rr, Math.PI, Math.PI * 1.5);
    const rugGeo = new THREE.ShapeGeometry(rug, 16), uv = rugGeo.attributes.uv, at = rugGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / rw + .5, at.getY(i) / rd + .5);
    rugGeo.rotateX(-Math.PI / 2);
    const rugTex = texture(1240, 900, (ctx, w, h) => {
      ctx.fillStyle = '#b9b2a6'; ctx.fillRect(0, 0, w, h);
      // Woven: short strokes a shade lighter or darker.
      for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(${hash(i) > .5 ? '255,255,255' : '40,36,30'},${.04 + hash(i * 3.3) * .06})`; ctx.fillRect(hash(i * 1.7) * w, hash(i * 2.9) * h, 14, 2); }
      ctx.strokeStyle = 'rgba(52,65,90,.55)'; ctx.lineWidth = 10; rr2(ctx, 56, 56, w - 112, h - 112, 70); ctx.stroke();
      ctx.strokeStyle = 'rgba(58,66,82,.6)'; ctx.lineWidth = 5; rr2(ctx, 82, 82, w - 164, h - 164, 52); ctx.stroke();
    });
    add(rugGeo, new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }), island, -.05, .006, .22).castShadow = false;
  }

  // ---- desk, chair and what lies on them -------------------------------------------------
  box(island, 2.1, .05, 1.0, M.glass, 0, DESK_TOP - .025, 0, .024, false).receiveShadow = true;
  for (const x of [-.94, .94]) for (const z of [-.39, .39]) cyl(island, .022, .016, DESK_TOP - .05, M.porcelain, x, (DESK_TOP - .05) / 2, z);
  // A leaf: a pointed paddle, creased along its midrib, that arches over towards +z along its length.
  function leafGeo(length, width, droop) {
    const g = new THREE.PlaneGeometry(1, 1, 8, 16), at = g.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) * 2, t = at.getY(i) + .5, half = width / 2 * Math.sin(Math.PI * t ** .7) ** .8, a = t * droop, r = length / droop;
      at.setXYZ(i, u * half, Math.sin(a) * r, (1 - Math.cos(a)) * r - Math.abs(u) * half * .45);
    }
    g.computeVertexNormals(); return g;
  }
  const LEAVES = ['#2f7d54', '#25664a', '#3a8b5c'].map(c => std(c, { roughness: .5, side: THREE.DoubleSide }));
  const stemMat = std('#3f7f55', { roughness: .6 }), soil = std('#2a2420', { roughness: 1 }), stone = std('#7d8491', { roughness: .85 });
  // A potted plant of long-stemmed paddle leaves. `size` is roughly its height in metres.
  function plant(parent, x, y, z, size, leaves, seed, potMat = M.porcelain) {
    const g = group(parent, x, y, z), pot = size * .24;
    cyl(g, pot * .62, pot * .48, pot, potMat, 0, pot / 2, 0);
    add(new THREE.TorusGeometry(pot * .62, pot * .05, 10, 40), potMat, g, 0, pot, 0).rotation.x = Math.PI / 2;
    cyl(g, pot * .58, pot * .58, .004, soil, 0, pot * .96, 0).castShadow = false;
    for (let i = 0; i < leaves; i++) {
      const h1 = hash(seed + i * 3.1), h2 = hash(seed + i * 5.7), h3 = hash(seed + i * 8.3);
      const stem = group(g, 0, pot * .9, 0); stem.rotation.y = i * 2.4 + h3 * .5;
      const rise = size * (.26 + .34 * h1), lean = size * (.04 + .2 * h2);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, rise * .55, lean * .22), new THREE.Vector3(0, rise, lean)]);
      add(new THREE.TubeGeometry(curve, 12, size * .008, 8), stemMat, stem);
      const leaf = add(leafGeo(size * (.3 + .14 * h3), size * (.15 + .06 * h1), .5 + .7 * h2), LEAVES[i % 3], stem, 0, rise, lean);
      leaf.rotation.x = .15 + (lean / rise) * 1.1; leaf.rotation.y = (h1 - .5) * .6;
      swaying.push({ o: stem, turn: stem.rotation.y, phase: seed + i });
    }
    return g;
  }
  const swaying = [];
  // The big one stands at the front left of the rug, where the floor was emptiest.
  plant(island, -1.97, 0, 1.16, 1.3, 9, 2);
  // A low walnut sideboard in the back right corner, clear of where the pebble will hover: books,
  // a small lamp, a second plant.
  const walnut = std('#5b4233', { roughness: .55 });
  const sideboard = group(island, 1.08, 0, -1.62);
  box(sideboard, 1.5, .4, .4, walnut, 0, .37, 0, .03);
  for (const x of [-.66, .66]) for (const z of [-.14, .14]) cyl(sideboard, .014, .01, .17, M.graphite, x, .085, z);
  for (const x of [-.25, .25]) box(sideboard, .005, .34, .004, std('#33251d'), x, .37, .2, .001, false);
  [['#34415a', .27, .2, .035, .06], ['#5f7d6c', .24, .18, .03, -.1], ['#e9ebef', .2, .16, .028, .12]].reduce((y, [color, w, d, h, turn]) => {
    box(sideboard, w, h, d, std(color, { roughness: .7 }), .5, y + h / 2, 0, .006).rotation.y = turn; return y + h;
  }, .57);
  ball(sideboard, .075, std('#fff3e0', { emissive: '#ffd09a', emissiveIntensity: .7, roughness: .4 }), -.52, .645, .02).castShadow = false;
  const shelfLight = new THREE.PointLight('#ffd6a8', .5, 2.2, 2); shelfLight.position.set(-.52, .7, .1); sideboard.add(shelfLight);
  plant(sideboard, .02, .57, 0, .62, 7, 11, stone);
  // On the desk: a succulent, and a notebook with its pen.
  const succulent = group(island, -.84, DESK_TOP, -.3);
  cyl(succulent, .046, .037, .06, stone, 0, .03, 0);
  for (let i = 0; i < 13; i++) {
    const inner = i >= 8, turn = group(succulent, 0, .058, 0); turn.rotation.y = i * 2.4;
    const petal = ball(turn, .03, LEAVES[i % 3], 0, inner ? .022 : .008, inner ? .014 : .03); petal.scale.set(.5, .24, 1); petal.rotation.x = inner ? -1.05 : -.45;
  }
  const notebook = box(island, .16, .014, .22, M.graphite, -.72, DESK_TOP + .007, .22, .005); notebook.rotation.y = .22;
  const pen = cyl(island, .0045, .0045, .14, stone, -.57, DESK_TOP + .005, .2); pen.rotation.set(Math.PI / 2, 0, .5);
  // Paper receipts, a mug, a model rocket.
  for (let i = 0; i < 4; i++) { const p = box(island, .15, .004, .21, M.paper, .47 + i * .006, DESK_TOP + .003 + i * .0045, .24, .001); p.rotation.y = (i - 1.5) * .09; }
  const mug = group(island, .68, DESK_TOP, -.24);
  // A real cup: a wall with a rim and a hollow, the coffee well below the rim. (A lid of coffee
  // lying on a solid cylinder's top face fought it for the same pixels and flickered.)
  const cupWall = [[0, 0], [.036, 0], [.0385, .004], [.043, .09], [.0405, .092], [.038, .09], [.034, .012], [0, .012]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(cupWall, 48), M.porcelain, mug);
  add(new THREE.CircleGeometry(.0368, 40), std('#3a2214', { roughness: .25 }), mug, 0, .074, 0, false).rotation.x = -Math.PI / 2;
  add(new THREE.TorusGeometry(.025, .0065, 10, 24, Math.PI), M.porcelain, mug, .0405, .047, 0).rotation.z = -Math.PI / 2;
  const rocket = group(island, .9, DESK_TOP, -.3);
  cyl(rocket, .032, .032, .17, M.porcelain, 0, .135, 0);
  add(new THREE.ConeGeometry(.032, .085, 32), M.glass, rocket, 0, .262, 0, false);
  cyl(rocket, .022, .034, .04, M.graphite, 0, .035, 0);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, fin = box(rocket, .006, .07, .05, M.graphite, Math.sin(a) * .05, .07, Math.cos(a) * .05, .002); fin.rotation.y = a; }

  const chair = group(island, LUCA.x, 0, LUCA.z - .02);
  // A moulded porcelain shell on a graphite foot: the seat, and a low back rising out of its rear
  // edge in one piece. The back stops under the shoulder blades, so the person sitting in it is seen
  // whole above it and not through a pane.
  box(chair, .48, .055, .46, M.porcelain, 0, SEAT - .0275, 0, .027);
  const chairBack = box(chair, .42, .4, .042, M.porcelain, 0, SEAT + .162, .236, .021); chairBack.rotation.x = .11;
  cyl(chair, .028, .028, .36, M.graphite, 0, .25, 0);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + .3, leg = bone(chair, .018, .3, M.graphite);
    setBone(leg, tmpA.set(0, .09, 0).clone(), tmpB.set(Math.sin(a) * .3, .05, Math.cos(a) * .3).clone());
    ball(chair, .028, M.graphite, Math.sin(a) * .3, .03, Math.cos(a) * .3);
  }

  // ---- the glass board and the lamp ------------------------------------------------------
  const board = group(island, -1.95, 0, -.25); board.rotation.y = 1.05;
  const boardGlass = box(board, 1.2, .8, .026, M.glass, 0, 1.2, 0, .012, false);
  for (const x of [-.48, .48]) cyl(board, .011, .011, .82, M.graphite, x, .41, 0);
  // The sign carries one number: how much of the working week is not the job itself. The slices
  // and their source are in film.js; the page shows them when the sign is pointed at.
  const chartTex = texture(1200, 800, (ctx, w, h) => {
    const cx = w / 2, cy = 350, r = 215, gap = .035;
    ctx.lineWidth = 62; ctx.lineCap = 'butt';
    let at = -Math.PI / 2;
    WORKWEEK.slices.forEach(({ share, core }, i) => {
      const sweep = share / 100 * Math.PI * 2;
      ctx.strokeStyle = core ? 'rgba(255,255,255,.18)' : `rgba(233,238,246,${1 - (i - 1) * .24})`;
      ctx.beginPath(); ctx.arc(cx, cy, r, at + gap / 2, at + sweep - gap / 2); ctx.stroke();
      at += sweep;
    });
    const aside = WORKWEEK.slices.reduce((sum, { share, core }) => sum + (core ? 0 : share), 0);
    ctx.textAlign = 'center';
    type(ctx, 600, 132); ctx.fillStyle = '#fff'; ctx.fillText(`${aside}%`, cx, cy + 46);
    type(ctx, 500, 40); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText('of the week is work around the work', cx, 700);
    // A small "i": there is more behind this.
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(w - 84, 84, 26, 0, 7); ctx.stroke();
    ctx.font = `600 34px ${MONO}`; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText('i', w - 84, 96);
    ctx.textAlign = 'left';
  });
  const chartPlane = add(new THREE.PlaneGeometry(1.14, .76), new THREE.MeshBasicMaterial({ map: chartTex, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }), board, 0, 1.2, .015, false);
  // Far enough into the back corner that only the wide shots see it.
  const lamp = group(island, 2.06, 0, -1.72);
  cyl(lamp, .16, .17, .025, M.graphite, 0, .012, 0);
  cyl(lamp, .011, .011, 1.6, M.graphite, 0, .82, 0);
  add(new THREE.SphereGeometry(.17, 40, 28), std('#fff7ea', { emissive: '#ffd9a2', emissiveIntensity: .85, roughness: .35 }), lamp, 0, 1.72, 0, false);
  const lampLight = new THREE.PointLight('#ffdcae', 2.2, 6, 2); lampLight.position.set(0, 1.72, 0); lamp.add(lampLight);

  // ---- the laptop ------------------------------------------------------------------------
  const SCREEN_BG = '#11141a';
  function screenBase(ctx, w, h, title) {
    ctx.fillStyle = SCREEN_BG; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1a1e26'; ctx.fillRect(0, 0, w, 58);
    for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.arc(30 + i * 26, 29, 7, 0, 7); ctx.fill(); }
    type(ctx, 500, 22); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.textAlign = 'center'; ctx.fillText(title, w / 2, 37); ctx.textAlign = 'left';
  }
  function drawFormRows(ctx, x, y, w, rows, filled) {
    rows.forEach(([label, value], i) => {
      const ry = y + i * 82;
      type(ctx, 500, 21); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillText(label, x, ry);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(ctx, x, ry + 12, w, 44, 10); ctx.fill();
      if (i < filled) { type(ctx, 500, 23); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillText(value, x + 16, ry + 42); }
    });
  }
  const FORM_ROWS = [['Date', '14 Nov 2026'], ['Category', 'Train'], ['Amount', '€ 86.40'], ['Receipt', 'ticket.pdf']];
  const screens = {
    engineering: texture(1000, 640, (ctx, w, h) => {
      screenBase(ctx, w, h, 'Engine assembly');
      ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 58; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(450, 110); ctx.lineTo(550, 110); ctx.lineTo(550, 210); ctx.bezierCurveTo(535, 250, 535, 265, 545, 290);
      ctx.bezierCurveTo(600, 400, 650, 480, 680, 560); ctx.lineTo(320, 560); ctx.bezierCurveTo(350, 480, 400, 400, 455, 290);
      ctx.bezierCurveTo(465, 265, 465, 250, 450, 210); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = '#6ebcec'; ctx.lineWidth = 2;
      for (const y of [340, 410, 480]) { ctx.beginPath(); ctx.ellipse(500, y, 30 + (y - 290) * .5, 11, 0, 0, 7); ctx.stroke(); }
      type(ctx, 500, 22); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText('Thrust 240 kN', 44, 120);
      type(ctx, 400, 19); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillText('Chamber pressure 9.7 MPa', 44, 152); ctx.fillText('rev. 08', 880, 600);
    }),
    expense: texture(1000, 640, (ctx, w, h) => {
      screenBase(ctx, w, h, 'Expenses');
      type(ctx, 500, 40); ctx.fillStyle = '#fff'; ctx.fillText('New expense report', 60, 140);
      drawFormRows(ctx, 60, 200, 620, FORM_ROWS, 2);
      ctx.fillStyle = '#2f7bf6'; rr(ctx, 740, 540, 200, 56, 28); ctx.fill();
      type(ctx, 600, 22); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('Add receipt', 840, 576); ctx.textAlign = 'left';
    }),
    chat: texture(1000, 640, (ctx, w, h) => {
      screenBase(ctx, w, h, 'Assistant');
      ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, 470, 110, 470, 64, 32); ctx.fill();
      type(ctx, 500, 24); ctx.fillStyle = '#fff'; ctx.fillText('Can you do my expense report?', 500, 151);
      ctx.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 7; i++) { rr(ctx, 60, 230 + i * 38, 640 - (i % 3) * 130, 12, 6); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, 60, 548, 880, 58, 29); ctx.fill();
    }),
  };
  const laptop = group(island, LAPTOP.x, LAPTOP.y, LAPTOP.z);
  box(laptop, .58, .022, .4, M.alu, 0, .011, 0, .01);
  const keyboardTex = texture(900, 420, (ctx, w, h) => {
    ctx.fillStyle = '#1c2026'; rr(ctx, 0, 0, w, h, 14); ctx.fill();
    for (let row = 0; row < 5; row++) for (let col = 0; col < 13; col++) {
      if (row === 4 && col > 2 && col < 9) continue;
      ctx.fillStyle = '#343a43'; rr(ctx, 12 + col * 67.5, 12 + row * 81, 58, 70, 9); ctx.fill();
    }
    ctx.fillStyle = '#343a43'; rr(ctx, 12 + 3 * 67.5, 12 + 4 * 81, 6 * 67.5 - 9.5, 70, 9); ctx.fill();
  });
  const flat = (parent, w, d, material, x, y, z) => { const m = add(new THREE.PlaneGeometry(w, d), material, parent, x, y, z, false); m.rotation.x = -Math.PI / 2; return m; };
  flat(laptop, .5, .19, new THREE.MeshStandardMaterial({ map: keyboardTex, roughness: .6 }), 0, .0226, -.075);
  flat(laptop, .19, .11, std('#5d636d', { roughness: .25, metalness: .7 }), 0, .0226, .115);
  const lid = group(laptop, 0, .022, -.2); lid.rotation.x = -.24;
  box(lid, .58, .38, .014, M.alu, 0, .19, 0, .007);
  const screen = add(new THREE.PlaneGeometry(.55, .352), new THREE.MeshBasicMaterial({ map: screens.engineering, toneMapped: false }), lid, 0, .19, .0075, false);
  const screenGlow = new THREE.PointLight('#bcd4ff', .5, 1.6, 2); screenGlow.position.set(0, .2, .25); lid.add(screenGlow);

  // ---- Luca ------------------------------------------------------------------------------
  // Origin at the hips on the seat, facing -z. Only the torso, head and arms move.
  // A limb is a tapered tube with a ball at each joint, laid from its thick end to its thin one.
  function taper(parent, ra, rb, length, material) {
    const g = group(parent);
    add(new THREE.CylinderGeometry(rb, ra, length, 28, 1, true), material, g);
    ball(g, ra, material, 0, -length / 2, 0); ball(g, rb, material, 0, length / 2, 0);
    return g;
  }
  const luca = group(scene, LUCA.x, LUCA.y, LUCA.z);
  for (const s of [-1, 1]) {
    const hip = new THREE.Vector3(s * .09, .07, -.02), knee = new THREE.Vector3(s * .105, .085, -.44), ankle = new THREE.Vector3(s * .105, -.37, -.45);
    setBone(taper(luca, .088, .066, hip.distanceTo(knee), M.denim), hip, knee);
    setBone(taper(luca, .064, .046, knee.distanceTo(ankle), M.denim), knee, ankle);
    cyl(luca, .05, .05, .03, M.denim, s * .105, -.365, -.45);
    // A sneaker: a rounded upper on a flat sole, toe towards the desk.
    const shoe = group(luca, s * .105, -.47, -.5);
    box(shoe, .098, .026, .25, M.sole, 0, .013, 0, .012);
    ball(shoe, .05, M.sneaker, 0, .058, .045).scale.set(.94, .9, 1.25);
    ball(shoe, .05, M.sneaker, 0, .045, -.05).scale.set(.92, .62, 1.5);
  }
  const torso = group(luca, 0, .05, 0);
  // The hoodie: hem, a waist that is hardly one, chest, a shoulder line that is nearly level, then
  // in to the neck. Wide and shallow, as a back is, so it does not read as a bottle.
  const hoodieShape = [[0, -.04], [.12, -.04], [.15, -.02], [.156, .04], [.15, .19], [.155, .32], [.164, .41], [.16, .468], [.134, .518], [.088, .553], [.05, .572], [0, .578]].map(([x, y]) => new THREE.Vector2(x, y));
  const chest = add(new THREE.LatheGeometry(hoodieShape, 56), M.hoodie, torso); chest.scale.set(1.27, 1, .8);
  add(new THREE.TorusGeometry(.15, .017, 12, 56), M.rib, torso, 0, -.012, 0).rotation.x = Math.PI / 2;
  torso.children.at(-1).scale.set(1.27, .8, 1);
  // The hood lies flat on the back, which is the side the camera sees most: a slim collar round the
  // neck and one shallow fold of cloth hanging from it, narrowing towards its tip.
  const collar = add(new THREE.TorusGeometry(.066, .021, 14, 44), M.hoodie, torso, 0, .56, .016); collar.rotation.x = Math.PI / 2 - .3; collar.scale.set(1.22, 1.05, 1);
  const hoodFold = ball(torso, .1, M.hoodie, 0, .452, .108); hoodFold.scale.set(1.12, .96, .36); hoodFold.rotation.x = .16;
  // The shoulders are one line from arm to arm. Without it each arm meets the chest in a crease
  // and its joint shows as a ball stuck to the side.
  const yoke = add(new THREE.CapsuleGeometry(.058, .37, 8, 28), M.hoodie, torso, 0, .442, .004); yoke.rotation.z = Math.PI / 2; yoke.scale.set(1, 1, 1.5);
  cyl(torso, .041, .046, .1, M.skin, 0, .6, -.004);
  const head = group(torso, 0, .752, -.012);
  ball(head, .125, M.skin, 0, 0, 0).scale.set(1, 1.1, 1.04);
  for (const s of [-1, 1]) ball(head, .028, M.skin, s * .122, -.012, .012).scale.set(.45, 1, .75);
  ball(head, .017, M.skin, 0, -.03, -.128);
  const eyes = [-1, 1].map(s => ball(head, .011, M.graphite, s * .046, .004, -.121));
  // Hair: a few large, plain forms and no small parts, because at the size the film shows it hair
  // is a silhouette. Short at the sides and the nape, where it is only the cap. Longer on top: one
  // mass over the crown, and three broad locks swept up and back from the forehead in front of it.
  const cap = add(new THREE.SphereGeometry(.131, 48, 28, 0, Math.PI * 2, 0, 1.85), M.hair, head, 0, .008, .008); cap.rotation.x = .52; cap.scale.set(1.01, 1.09, 1.04);
  const crown = ball(head, 1, M.hair, 0, .074, .006); crown.scale.set(.119, .08, .132); crown.rotation.x = -.05;
  for (const [x, y, z, wide, high, long, pitch, yaw, roll] of [
    [0, .136, -.05, .056, .034, .088, -.36, 0, 0],
    [-.056, .122, -.046, .05, .031, .082, -.3, .2, .34],
    [.056, .122, -.046, .05, .031, .082, -.3, -.2, -.34],
  ]) { const lock = ball(head, 1, M.hair, x, y, z); lock.scale.set(wide, high, long); lock.rotation.set(pitch, yaw, roll); }
  const SHOULDER = [new THREE.Vector3(-.195, .44, 0), new THREE.Vector3(.195, .44, 0)];
  const ARM = .3;
  const arms = [-1, 1].map((side, i) => {
    const upper = taper(luca, .054, .044, ARM, M.hoodie), fore = taper(luca, .043, .035, ARM - .05, M.hoodie);
    cyl(fore, .038, .038, .034, M.rib, 0, (ARM - .05) / 2 - .004, 0);
    const hand = group(luca);
    box(hand, .076, .03, .088, M.hand, 0, 0, -.035, .015);
    const fingers = [];
    for (let f = 0; f < 4; f++) {
      const knuckle = group(hand, (f - 1.5) * .0185, 0, -.078);
      const tip = add(new THREE.CapsuleGeometry(.0085, .04, 4, 12), M.hand, knuckle, 0, 0, -.026); tip.rotation.x = Math.PI / 2;
      fingers.push(knuckle);
    }
    const thumb = add(new THREE.CapsuleGeometry(.0095, .03, 4, 12), M.hand, hand, -side * .043, -.002, -.05); thumb.rotation.set(Math.PI / 2, 0, side * .6);
    return { side, i, upper, fore, hand, fingers, shoulder: new THREE.Vector3(), wrist: new THREE.Vector3(), elbow: new THREE.Vector3(), pole: new THREE.Vector3() };
  });
  const ikDir = new THREE.Vector3(), ikPerp = new THREE.Vector3(), ikEnd = new THREE.Vector3();
  function solveArm(arm) {
    ikDir.subVectors(arm.wrist, arm.shoulder);
    const d = Math.min(ikDir.length(), ARM * 2 - .002); ikDir.normalize();
    const along = d / 2, h = Math.sqrt(Math.max(0, ARM * ARM - along * along));
    ikPerp.copy(arm.pole).addScaledVector(ikDir, -arm.pole.dot(ikDir)).normalize();
    arm.elbow.copy(arm.shoulder).addScaledVector(ikDir, along).addScaledVector(ikPerp, h);
    ikEnd.copy(arm.shoulder).addScaledVector(ikDir, d);
    setBone(arm.upper, arm.shoulder, arm.elbow); arm.hand.position.copy(ikEnd);
    setBone(arm.fore, arm.elbow, ikPerp.copy(ikEnd).sub(arm.elbow).multiplyScalar((ARM - .05) / ARM).add(arm.elbow));
  }
  // Hands rest over the home row; everything is in Luca's own space.
  const KEYS = [-1, 1].map(s => new THREE.Vector3(LAPTOP.x - LUCA.x + s * .1, DESK_TOP + .058 - LUCA.y, LAPTOP.z - LUCA.z + .1));
  const TRACKPAD = new THREE.Vector3(LAPTOP.x - LUCA.x + .03, DESK_TOP + .056 - LUCA.y, LAPTOP.z - LUCA.z + .2);

  // ---- floating glass windows ------------------------------------------------------------
  const PX = 1000, PANE_SCALE = 1.6;
  function paneBase(ctx, w, h, title) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(ctx, 0, 0, w, h, 34); ctx.fill();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(34 + i * 24, 36, 7, 0, 7); ctx.fill(); }
    if (title) { type(ctx, 500, 21); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.textAlign = 'right'; ctx.fillText(title, w - 30, 43); ctx.textAlign = 'left'; }
  }
  // Each window hints at a real app: receipts are PDFs in a viewer, the report lives in a browser,
  // the travel log is a spreadsheet. Only a hint, so the glass look stays.
  function drawReceipt(name, amount, date, file) {
    return (ctx, w, h) => {
      paneBase(ctx, w, h, '');
      type(ctx, 500, 17); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.textAlign = 'right'; ctx.fillText(file, w - 26, 42); ctx.textAlign = 'left';
      const badge = w - 26 - ctx.measureText(file).width - 42;
      ctx.fillStyle = 'rgba(235,90,80,.85)'; rr(ctx, badge, 25, 34, 22, 5); ctx.fill();
      type(ctx, 700, 11); ctx.fillStyle = '#fff'; ctx.fillText('PDF', badge + 6, 40);
      type(ctx, 600, 30); ctx.fillStyle = '#fff'; ctx.fillText(name, 30, 112);
      type(ctx, 400, 20); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText(date, 30, 144);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < 4; i++) { rr(ctx, 30, 186 + i * 34, w - 60 - (i % 2) * 70, 9, 5); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(30, 338); ctx.lineTo(w - 30, 338); ctx.stroke(); ctx.setLineDash([]);
      type(ctx, 600, 36); ctx.fillStyle = '#fff'; ctx.fillText(amount, 30, 392);
    };
  }
  function browserBar(ctx, w, url) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (const [x, d] of [[108, 1], [130, -1]]) { ctx.beginPath(); ctx.moveTo(x + 4 * d, 29); ctx.lineTo(x - 3 * d, 36); ctx.lineTo(x + 4 * d, 43); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(ctx, 152, 20, w - 182, 32, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; rr(ctx, 168, 34, 10, 9, 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(173, 34, 4, Math.PI, 0); ctx.stroke();
    type(ctx, 500, 16); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(url, 188, 42);
  }
  function drawForm(url, heading, rows, filled) {
    return (ctx, w, h) => {
      paneBase(ctx, w, h, '');
      browserBar(ctx, w, url);
      type(ctx, 600, 30); ctx.fillStyle = '#fff'; ctx.fillText(heading, 34, 108);
      rows.forEach(([label, value], i) => {
        const y = 140 + i * 62;
        ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(ctx, 34, y, w - 68, 46, 12); ctx.fill();
        type(ctx, 500, 20); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillText(label, 52, y + 30);
        if (i < filled) { ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.textAlign = 'right'; ctx.fillText(value, w - 52, y + 30); ctx.textAlign = 'left'; }
      });
    };
  }
  // Column letters, row numbers, a formula bar, a sheet tab, and one selected cell waiting for a number.
  function drawSheet(file, rows, filled) {
    return (ctx, w, h) => {
      paneBase(ctx, w, h, '');
      type(ctx, 500, 17); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.textAlign = 'right'; ctx.fillText(file, w - 26, 42); ctx.textAlign = 'left';
      const GREEN = '#33b36b', top = 104, rh = 33, cols = [0, 40, 140, 470, w - 16];
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, 16, 60, w - 32, 32, 8); ctx.fill();
      type(ctx, 600, 15); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillText(`C${filled + 2}`, 28, 81);
      ctx.font = `italic 500 16px ${FONT}`; ctx.fillText('fx', 76, 81);
      type(ctx, 500, 16); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(`=SUM(C2:C${rows.length + 1})`, 104, 81);
      const x0 = 16, right = w - 16;
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x0, top, right - x0, rh); ctx.fillRect(x0, top, cols[1], h - top - 44);
      type(ctx, 600, 14); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'center';
      ['A', 'B', 'C'].forEach((c, i) => ctx.fillText(c, x0 + (cols[i + 1] + cols[i + 2]) / 2, top + 22));
      const nRows = Math.floor((h - top - 44) / rh) - 1;
      for (let r = 0; r < nRows; r++) ctx.fillText(String(r + 1), x0 + cols[1] / 2, top + rh * (r + 1) + 22);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 1;
      for (let r = 0; r <= nRows + 1; r++) { ctx.beginPath(); ctx.moveTo(x0, top + r * rh); ctx.lineTo(right, top + r * rh); ctx.stroke(); }
      for (const c of cols.slice(1, 4)) { ctx.beginPath(); ctx.moveTo(x0 + c, top); ctx.lineTo(x0 + c, top + (nRows + 1) * rh); ctx.stroke(); }
      [['Date', 'Trip', 'Amount'], ...rows].forEach((row, r) => {
        const y = top + rh * (r + 1) + 22;
        row.forEach((v, c) => {
          if (r > 0 && c === 2 && r - 1 >= filled) return;
          type(ctx, r === 0 ? 600 : 400, 15); ctx.fillStyle = r === 0 ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.75)';
          if (c === 2) { ctx.textAlign = 'right'; ctx.fillText(v, x0 + cols[4] - 12, y); ctx.textAlign = 'left'; }
          else ctx.fillText(v, x0 + cols[c + 1] + 10, y);
        });
      });
      ctx.strokeStyle = GREEN; ctx.lineWidth = 2.5; ctx.strokeRect(x0 + cols[3], top + rh * (filled + 2), cols[4] - cols[3], rh);
      ctx.fillStyle = GREEN; ctx.fillRect(x0 + cols[4] - 4, top + rh * (filled + 3) - 4, 7, 7);
      ctx.fillStyle = 'rgba(51,179,107,.25)'; rr(ctx, x0 + 50, h - 38, 88, 26, 6); ctx.fill();
      type(ctx, 600, 14); ctx.fillStyle = '#bfeed2'; ctx.fillText('Sheet1', x0 + 72, h - 20);
    };
  }
  // The assistant is willing and quick, but it is not in any of Luca's apps and knows nothing of
  // the trip. So Luca carries everything to it by hand, and carries what it writes back out by
  // hand again. The carrying is shown, not only said: each thing flies from its window into the
  // assistant's, or out of it to the form, and a counter in the window keeps the tally.
  // `me`: Luca's turn. `files`: receipts handed over. `again`: a correction.
  const CHAT_STEPS = [
    { me: true, text: 'Can you do my expense report?' },
    { text: 'Sure! Upload the receipts first.' },
    { me: true, files: ['ticket.pdf', 'hotel.pdf'] },
    { text: 'Thanks. Which fields does the form have?' },
    { me: true, text: 'Date, category, amount, receipt' },
    { text: 'I cannot open the form. Paste this into it:' },
    { me: true, text: 'No, one line per receipt.', again: true },
    { text: 'Sorry! Version 3 for you to paste:' },
  ];
  // The part plays at half speed, so it is written in seconds as the viewer sees them.
  const slow = seen => 13.6 + (seen - 13.6) / 2;
  // When each turn of the conversation appears.
  const CHAT_AT = [13.3, 14.6, 16.2, 17.9, 19.4, 20.2, 22.2, 22.9].map(slow);
  // What Luca carries: [from, to] are pane numbers or 'chat', `row` the line of the conversation it
  // joins or leaves. The third lands on the form and is sent back; the fifth is the retry.
  const CARRIES = [
    { seen: [15.4, 16.2], from: 0, to: 'chat', row: 2, text: 'ticket.pdf' },
    { seen: [16.4, 17.2], from: 2, to: 'chat', row: 2, text: 'hotel.pdf' },
    { seen: [18.6, 19.4], from: 1, to: 'chat', row: 4, text: 'the fields' },
    { seen: [20.8, 21.6], from: 'chat', to: 1, row: 5, text: 'text to paste' },
    { seen: [23.3, 24.1], from: 'chat', to: 1, row: 7, text: 'version 3' },
  ].map(carry => ({ ...carry, at: slow(carry.seen[0]), end: slow(carry.seen[1]) }));
  const WRONG = '#ff7a6b';
  // `revealed`: turns so far. `files`: receipts that have arrived.
  function drawChat(ctx, w, h, revealed, files = 0) {
    paneBase(ctx, w, h, 'Assistant');
    CHAT_STEPS.forEach(({ me, text, files: names, again }, i) => {
      if (i >= revealed) return;
      const y = 74 + i * 51, bh = 40;
      if (names) {
        // Receipts handed over one by one: the same PDFs that hang in the air beside the window.
        let x = w - 34;
        type(ctx, 500, 17);
        names.slice(0, files).reverse().forEach(name => {
          const cw = ctx.measureText(name).width + 62; x -= cw;
          ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(ctx, x, y, cw, bh, 12); ctx.fill();
          ctx.fillStyle = 'rgba(235,90,80,.9)'; rr(ctx, x + 10, y + 10, 30, 20, 5); ctx.fill();
          ctx.font = `700 10px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText('PDF', x + 15, y + 24);
          type(ctx, 500, 17); ctx.fillStyle = '#fff'; ctx.fillText(name, x + 48, y + 26);
          x -= 8;
        });
        return;
      }
      type(ctx, 500, 22);
      if (me) {
        const bw = ctx.measureText(text).width + 40;
        ctx.fillStyle = again ? 'rgba(255,122,107,.22)' : 'rgba(255,255,255,.16)'; rr(ctx, w - 34 - bw, y, bw, bh, 20); ctx.fill();
        if (again) { ctx.strokeStyle = WRONG; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.fillText(text, w - 34 - bw + 20, y + 27);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.arc(46, y + 20, 9, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.fillText(text, 68, y + 27);
      }
    });
  }
  // The proposal. Three wells hold the steps; the first two get filled with what the pebble swallowed.
  const CARD_W = 1000, CARD_H = 580;
  const SLOTS = [40, 360, 680].map(x => ({ x, y: 172, w: 280, h: 226 }));
  const STEPS = [['Read the receipts', true], ['Fill in the report', true], ['Check and submit', false]];
  // `state`: 0 asking, 1 approved, 2 reading the receipts, 3 filling in `line`, 4 done and waiting for Luca's check.
  function drawCard(state, line = 3) {
    const approved = state >= 1, ready = state >= 4;
    return (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(ctx, 0, 0, w, h, 44); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 2; rr(ctx, 1, 1, w - 2, h - 2, 44); ctx.stroke();
      ctx.font = `600 17px ${MONO}`; ctx.fillStyle = '#4da8dc'; ctx.fillText('▸ PERTORNA FOUND A ROUTINE', 48, 62);
      ctx.font = `400 15px ${MONO}`; ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = 'right'; ctx.fillText('LEARNED FROM 7 WINDOWS', w - 48, 62); ctx.textAlign = 'left';
      type(ctx, 600, 36); ctx.fillStyle = '#fff'; ctx.fillText('File the expense report', 48, 110);
      type(ctx, 400, 21); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText('Seen 3 times this month  ·  about 35 min each (estimate)', 48, 144);
      SLOTS.forEach((sl, i) => {
        const [label, pertorna] = STEPS[i], by = sl.y + sl.h + 36, done = pertorna && i < state - 2, yours = !pertorna && ready;
        ctx.fillStyle = 'rgba(0,0,0,.24)'; rr(ctx, sl.x, sl.y, sl.w, sl.h, 24); ctx.fill();
        ctx.strokeStyle = done ? 'rgba(77,168,220,.85)' : yours ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.12)'; ctx.lineWidth = done || yours ? 2.5 : 1.5; ctx.stroke();
        ctx.fillStyle = pertorna ? '#4da8dc' : '#fff'; ctx.beginPath(); ctx.arc(sl.x + 16, by - 7, 15, 0, 7); ctx.fill();
        type(ctx, 700, 18); ctx.fillStyle = '#0d1016'; ctx.textAlign = 'center'; ctx.fillText(done ? '✓' : String(i + 1), sl.x + 16, by - 1); ctx.textAlign = 'left';
        type(ctx, 600, 23); ctx.fillStyle = '#fff'; ctx.fillText(label, sl.x + 42, by);
        ctx.font = `600 13px ${MONO}`; const tag = done ? '✓ DONE' : yours ? 'READY FOR YOU' : pertorna ? 'PERTORNA DOES THIS' : 'STAYS WITH YOU', tw = ctx.measureText(tag).width + 26;
        if (yours) { ctx.fillStyle = '#fff'; rr(ctx, sl.x + 42, by + 16, tw, 28, 14); ctx.fill(); ctx.fillStyle = '#0d1016'; }
        else if (pertorna) { ctx.fillStyle = done ? 'rgba(77,168,220,.55)' : 'rgba(77,168,220,.24)'; rr(ctx, sl.x + 42, by + 16, tw, 28, 14); ctx.fill(); ctx.fillStyle = done ? '#fff' : '#8fd0f5'; }
        else { ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1.5; rr(ctx, sl.x + 42, by + 16, tw, 28, 14); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.85)'; }
        ctx.fillText(tag, sl.x + 55, by + 35);
      });
      // Arrows between the wells.
      ctx.strokeStyle = '#4da8dc'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const x of [328, 648]) { ctx.beginPath(); ctx.moveTo(x, 285); ctx.lineTo(x + 24, 285); ctx.moveTo(x + 16, 277); ctx.lineTo(x + 24, 285); ctx.lineTo(x + 16, 293); ctx.stroke(); }
      // The step that stays with Luca: a finished report waiting for a look, and the total is right.
      const sl = SLOTS[2], x = sl.x + 30, y = sl.y + 34;
      ctx.fillStyle = 'rgba(16,19,26,.92)'; rr(ctx, x, y, 220, 158, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5; ctx.stroke();
      type(ctx, 500, 16); ctx.fillStyle = 'rgba(255,255,255,.55)'; if (ready) ctx.fillStyle = '#8fd0f5'; ctx.fillText(ready ? 'Filled in by Pertorna' : 'Expense report · 9 lines', x + 18, y + 32);
      type(ctx, 500, 17); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText('Total', x + 18, y + 68);
      type(ctx, 600, 30); ctx.fillStyle = '#fff'; ctx.fillText('€ 380.50', x + 18, y + 102);
      ctx.fillStyle = '#2f7bf6'; rr(ctx, x + 112, y + 116, 92, 30, 15); ctx.fill();
      type(ctx, 600, 15); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText('Submit', x + 158, y + 136); ctx.textAlign = 'left';
      // Answer.
      // The divider carries the progress line, a mesh of its own so it can run smoothly.
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(48, 500, w - 96, 1.5);
      const answer = ['Is this useful?', 'Pertorna is on it.', 'Reading the receipts…', `Filling in line ${line} of 9…`, 'Done. Ready for your check.'][state];
      type(ctx, 500, 22); ctx.fillStyle = ready ? '#fff' : 'rgba(255,255,255,.75)'; ctx.fillText(answer, 48, 548);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; rr(ctx, w - 412, 516, 160, 48, 24); ctx.stroke();
      type(ctx, 500, 20); ctx.fillStyle = `rgba(255,255,255,${approved ? .35 : .85})`; ctx.textAlign = 'center'; ctx.fillText('not useful', w - 332, 547);
      ctx.fillStyle = approved ? '#5aa2ff' : '#2f7bf6'; rr(ctx, w - 236, 516, 188, 48, 24); ctx.fill();
      if (approved) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; rr(ctx, w - 236, 516, 188, 48, 24); ctx.stroke(); }
      type(ctx, 600, 20); ctx.fillStyle = '#fff'; ctx.fillText(approved ? '✓  useful' : 'useful', w - 142, 547); ctx.textAlign = 'left';
    };
  }
  const windows = group(scene);
  // A sheet of glass with round corners and a soft edge.
  function roundedPane(w, h, r, depth) {
    const shape = new THREE.Shape(), x = -w / 2, y = -h / 2, b = depth * .3;
    shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    shape.lineTo(x + w, y + h - r); shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    shape.lineTo(x + r, y + h); shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    shape.lineTo(x, y + r); shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 12 });
    geo.center(); return geo;
  }
  // `w` and `h` are the drawing's size in canvas units; the pane is that at PANE_SCALE, drawn at 2x.
  function makePane(w, h, draw) {
    const W = w * PANE_SCALE, H = h * PANE_SCALE, cw = Math.round(w * PX), ch = Math.round(h * PX);
    const g = group(windows);
    const body = add(roundedPane(W, H, .034 * PANE_SCALE, .024), M.pane, g, 0, 0, 0, false);
    const paint = (...args) => (ctx => { ctx.setTransform(2, 0, 0, 2, 0, 0); draw(ctx, cw, ch, ...args); });
    const tex = texture(cw * 2, ch * 2, paint());
    const redraw = (...args) => { paint(...args)(tex.image.getContext('2d')); tex.needsUpdate = true; };
    const ui = add(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }), g, 0, 0, .0135, false);
    g.visible = false;
    return { g, body, ui, tex, redraw, W, H };
  }
  // The grind: field by field, a value lifts off a receipt and lands in the report, then the next line.
  const GRIND_LINES = {
    2: [['Date', '15 Nov 2026'], ['Category', 'Hotel'], ['Amount', '€ 214.00'], ['Receipt', 'hotel.pdf']],
    3: [['Date', '15 Nov 2026'], ['Category', 'Taxi'], ['Amount', '€ 31.20'], ['Receipt', 'taxi.pdf']],
    4: [['Date', '14 Nov 2026'], ['Category', 'Dinner'], ['Amount', '€ 48.90'], ['Receipt', 'dinner.pdf']],
    5: [['Date', '16 Nov 2026'], ['Category', 'Parking'], ['Amount', '€ 18.00'], ['Receipt', 'parking.pdf']],
    6: [['Date', '16 Nov 2026'], ['Category', 'Lunch'], ['Amount', '€ 22.40'], ['Receipt', 'lunch.pdf']],
    7: [['Date', '17 Nov 2026'], ['Category', 'Train'], ['Amount', '€ 86.40'], ['Receipt', 'return.pdf']],
    8: [['Date', '17 Nov 2026'], ['Category', 'Taxi'], ['Amount', '€ 27.60'], ['Receipt', 'taxi-2.pdf']],
    9: [['Date', '17 Nov 2026'], ['Category', 'Coffee'], ['Amount', '€ 4.80'], ['Receipt', 'coffee.pdf']],
  };
  // Pertorna's run: after Luca's yes, one pill per line streams from the receipts into the report.
  const FILL_AT = 35.8, FILL_STEP = .36, FILL_LINES = 7, FILL_END = FILL_AT + FILL_LINES * FILL_STEP + .3;
  const GRIND_AT = 20.4, GRIND_STEP = .62;
  // [receipt pane, value]: four fields from the hotel receipt, then the taxi starts over.
  const GRIND = [...GRIND_LINES[2].map(([, v]) => [2, v]), ...GRIND_LINES[3].slice(0, 2).map(([, v]) => [4, v])];
  const TRAVEL_ROWS = [['14 Nov', 'Train · Berlin – Munich', '€ 86.40'], ['15 Nov', 'Hotel · 2 nights', '€ 214.00'], ['15 Nov', 'Taxi', '€ 31.20'], ['14 Nov', 'Dinner', '€ 48.90']];
  // `a`: its place on the wall when it appears; `c`: its place while the assistant has the floor
  // (in a tidy group beside the assistant's window, so what is carried from it can be seen leaving);
  // `b`: its place once everything piles in; `t`: when it pops in. `back` panes fall behind the
  // work in the pile; `sa`, `sc` and `sb` scale it in each state; a `hush` pane fades for the assistant.
  // The three receipts still to copy sit in a stack, front one first.
  const STACK = [[.62, -.03, .3], [.78, .05, .2], [.93, .13, .1]];
  const panes = [
    { ...makePane(.3, .42, drawReceipt('Train ticket', '€ 86.40', '14 Nov 2026', 'ticket.pdf')), a: [-.95, -.02, 0], c: [.87, -.15, .2], sc: .6, b: [-1.02, -.08, -.1], t: 6.5, tilt: .03, back: true },
    { ...makePane(.62, .42, drawForm('expenses.example.com/new', 'New expense report', FORM_ROWS, 2)), a: [-.25, .08, -.05], c: [1.0, .23, .2], sc: .62, b: [-.44, .37, -.16], t: 7.6, tilt: -.015, back: true },
    { ...makePane(.3, .42, drawReceipt('Hotel', '€ 214.00', '15 Nov 2026', 'hotel.pdf')), a: [.45, -.04, .04], c: [1.14, -.15, .2], sc: .6, b: STACK[0], t: 8.8, tilt: -.025 },
    { ...makePane(.62, .36, drawSheet('Travel log 2026.xlsx', TRAVEL_ROWS, 1)), a: [1.15, .1, -.06], c: [.2, .04, -.2], sc: .8, hush: true, b: [.72, .46, -.2], t: 10, tilt: .02, back: true },
    { ...makePane(.3, .42, drawReceipt('Taxi', '€ 31.20', '15 Nov 2026', 'taxi.pdf')), a: STACK[1], b: STACK[1], t: 19.9, tilt: .02 },
    { ...makePane(.62, .42, (ctx, w, h, line = 2, filled = 0) => drawForm('expenses.example.com/report/7', `Line ${line} of 9`, GRIND_LINES[line], filled)(ctx, w, h)), a: [-.2, 0, .3], b: [-.2, 0, .3], t: 19.7, tilt: -.01 },
    { ...makePane(.3, .42, drawReceipt('Dinner', '€ 48.90', '14 Nov 2026', 'dinner.pdf')), a: STACK[2], b: STACK[2], t: 20.1, tilt: -.03 },
  ];
  // Once the hotel is copied it goes to the back of the stack and the taxi comes forward.
  const SWAP_AT = GRIND_AT + 4 * GRIND_STEP - .16;
  [[2, 0, 2], [4, 1, 0], [6, 2, 1]].forEach(([pane, from, to]) => { panes[pane].stack = [from, to]; });
  const chat = { ...makePane(.72, .5, (ctx, w, h, revealed = 1, files = 0) => drawChat(ctx, w, h, revealed, files)), a: [.2, .04, .32], b: [.2, .04, .32], t: 13.3, tilt: 0, sa: 1.14, sb: 1.14 };
  const chip = makePane(.26, .08, (ctx, w, h, text = '') => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(77,168,220,.42)'; rr(ctx, 2, 2, w - 4, h - 4, h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3; ctx.stroke();
    type(ctx, 600, 30); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(text, w / 2, h / 2 + 10); ctx.textAlign = 'left';
  });
  // The tally of what Luca has carried by hand, pinned to the corner of the assistant's window
  // like a badge, large enough to read from the back of the room.
  const tally = makePane(.3, .09, (ctx, w, h, count = 0) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(214,72,56,.82)'; rr(ctx, 2, 2, w - 4, h - 4, h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = `700 33px ${MONO}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(`BY HAND ×${count}`, w / 2, h / 2 + 12); ctx.textAlign = 'left';
  });
  let chipShown = -1, formShown = '2:0', tallyShown = -1;
  // Luca's name tag: bare text over the head, no glass behind it, always facing the camera.
  const nameTag = add(new THREE.PlaneGeometry(.72, .2), new THREE.MeshBasicMaterial({
    map: texture(720, 200, ctx => {
      ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 14;
      ctx.font = `600 64px ${MONO}`; ctx.fillStyle = '#fff'; ctx.fillText('🚀 LUCA', 10, 88);
      ctx.font = `400 34px ${MONO}`; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText('ROCKET ENGINEER', 14, 156);
    }),
    transparent: true, depthWrite: false, toneMapped: false,
  }), windows, 0, 0, 0, false);
  nameTag.visible = false;
  const card = makePane(CARD_W / PX, CARD_H / PX, (ctx, w, h, state = 0, line = 3) => drawCard(state, line)(ctx, w, h));
  // What the pebble swallowed comes back out as the proposal's screenshots: the receipts fan into
  // step one, the forms stack into step two. Each one shows its window's live texture on a dark backing.
  const THUMBS = [
    ...[0, 2, 4, 6].map((p, k) => ({ pane: panes[p], slot: 0, dx: (k - 1.5) * 36, dy: Math.abs(k - 1.5) * 7, rot: (1.5 - k) * .12, s: .47, at: 32 + k * .14 })),
    ...[1, 3, 5].map((p, k) => ({ pane: panes[p], slot: 1, dx: (k - 1) * 20, dy: (k - 1) * -16, rot: 0, s: .4, at: 32.7 + k * .14 })),
  ];
  THUMBS.forEach((th, i) => {
    const { W, H } = th.pane, sl = SLOTS[th.slot];
    const backing = texture(Math.round(W * 500), Math.round(H * 500), (ctx, w, h) => {
      ctx.fillStyle = 'rgba(16,19,26,.94)'; rr(ctx, 3, 3, w - 6, h - 6, 22); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 3; ctx.stroke();
    });
    const flatMat = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    th.g = group(card.g); th.g.visible = false;
    const back = add(new THREE.PlaneGeometry(W, H), flatMat(backing), th.g, 0, 0, 0, false);
    const face = add(new THREE.PlaneGeometry(W, H), flatMat(th.pane.tex), th.g, 0, 0, .001, false);
    back.renderOrder = 2 + i * 2; face.renderOrder = 3 + i * 2;
    th.mats = [back.material, face.material];
    th.cx = sl.x + sl.w / 2; th.cy = sl.y + sl.h / 2; th.z = .03 + i * .004; th.home = new THREE.Vector3();
  });
  const progress = add(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#4da8dc', transparent: true, depthWrite: false, toneMapped: false }), card.g, 0, (.5 - 500 / CARD_H) * card.H, .02, false);
  progress.renderOrder = 40; progress.visible = false;
  const pillTex = texture(96, 40, (ctx, w, h) => {
    ctx.shadowColor = '#4da8dc'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#bfe6ff'; rr(ctx, 10, 10, w - 20, h - 20, (h - 20) / 2); ctx.fill();
  });
  const pills = [0, 1, 2].map(() => {
    const m = add(new THREE.PlaneGeometry(.1, .042), new THREE.MeshBasicMaterial({ map: pillTex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), card.g, 0, 0, 0, false);
    m.renderOrder = 41; m.visible = false; return m;
  });
  const slotPoint = (i, v) => v.set(((SLOTS[i].x + SLOTS[i].w / 2) / CARD_W - .5) * card.W, (.5 - (SLOTS[i].y + SLOTS[i].h / 2) / CARD_H) * card.H, .08);
  let chatShown = '', cardState = '0', screenState = 'engineering';

  // ---- the pebble ------------------------------------------------------------------------
  const pebble = group(scene);
  const gemGeo = new THREE.SphereGeometry(1, 72, 48);
  {
    const p = gemGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x);
      const outline = 1 + .075 * Math.cos(3 * a + .6) + .045 * Math.cos(2 * a - 1.1);
      p.setXYZ(i, x * outline, y * outline * .92, z * (z > 0 ? .62 : .44));
    }
    gemGeo.computeVertexNormals();
  }
  const WHITE = new THREE.Color(1, 1, 1), TINT = new THREE.Color(.30, .66, .86), TINT_BLUE = new THREE.Color(.20, .42, .90), TINT_GREEN = new THREE.Color(.22, .70, .45);
  // Dark space gives clear glass nothing to bend, so the gem carries its own colour and light.
  const gemMat = glassMat({ roughness: .03, thickness: .7, ior: 1.52, attenuationColor: TINT.clone(), attenuationDistance: 1.1, emissive: TINT.clone(), emissiveIntensity: .06, iridescence: .9, iridescenceIOR: 1.35, dispersion: 5, envMapIntensity: 2.4 });
  const heartMat = new THREE.MeshStandardMaterial({ color: '#0c2233', emissive: TINT.clone(), emissiveIntensity: 1, roughness: .4 });
  const gem = add(gemGeo, gemMat, pebble, 0, 0, 0, false); gem.scale.setScalar(.115);
  // The heart is opaque, so the glass around it bends it like a marble's core.
  const heart = add(gemGeo, heartMat, gem, 0, 0, .04, false); heart.scale.setScalar(.56);
  const glowTex = texture(256, 256, (ctx, w) => { const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.25, 'rgba(255,255,255,.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, w); });
  const sprite = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: TINT, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  // The halo sits just in front of the gem, towards the lens.
  const glow = sprite(); scene.add(glow);
  // The pebble's light hangs in the scene, not in the pebble, and is only dark while the pebble is
  // away: a light that comes and goes with the pebble changes the set's count of lights, and every
  // material is compiled again, which held the film still for a third of a second as the pebble arrived.
  const pebbleLight = new THREE.PointLight(TINT, 0, 3.2, 2); scene.add(pebbleLight);
  pebble.visible = false;

  // ---- the engine Luca would rather be working on ------------------------------------------
  const engine = group(scene, ENGINE_POS.x, ENGINE_POS.y, ENGINE_POS.z);
  const bellProfile = [[.07, .2], [.075, .1], [.05, .04], [.045, 0], [.06, -.05], [.12, -.15], [.19, -.27]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(bellProfile, 48), glassMat({ thickness: .04, side: THREE.DoubleSide, attenuationColor: new THREE.Color('#bfe0f5'), attenuationDistance: .5, iridescence: .4 }), engine, 0, 0, 0, false);
  engine.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.LatheGeometry(bellProfile, 10)), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .32, toneMapped: false })));
  cyl(engine, .04, .04, .1, M.alu, 0, .25, 0).castShadow = false;
  for (const s of [-1, 1]) cyl(engine, .012, .012, .22, M.alu, s * .1, .13, 0).castShadow = false;
  const ring = add(new THREE.TorusGeometry(.3, .0025, 6, 96), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .35, toneMapped: false }), engine, 0, -.02, 0, false); ring.rotation.x = Math.PI / 2;

  // ---- what the office floats over -------------------------------------------------------
  // A planet far below. Its horizon dips about 30 degrees under eye level, so the slab hides it in
  // the close shots and it curves under the island in the wide ones.
  const planet = new THREE.Mesh(new THREE.SphereGeometry(60, 128, 96), new THREE.ShaderMaterial({
    toneMapped: false, fog: false, uniforms: { sun: { value: key.position.clone().normalize() } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: `
      uniform vec3 sun; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float n2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      ${GRAIN}
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(n2(i), n2(i + vec2(1, 0)), f.x), mix(n2(i + vec2(0, 1)), n2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 n = normalize(vN);
        float facing = max(dot(n, normalize(vV)), 0.);
        float day = smoothstep(-.35, .9, dot(n, sun));
        // Slow weather: two octaves of soft noise over the ground.
        float cloud = soft(vP.xz * .09) * .6 + soft(vP.xz * .23 + 7.) * .4;
        vec3 col = mix(vec3(.010, .016, .030), vec3(.030, .060, .115), day) * (.75 + .5 * cloud);
        // The air, seen edge on at the horizon.
        col += vec3(.30, .62, .95) * pow(1. - facing, 5.) * .6 + vec3(.10, .22, .40) * pow(1. - facing, 1.6) * .18;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb = grained(gl_FragColor.rgb, gl_FragCoord.xy);
      }`,
  }));
  planet.position.set(0, -65.6, 0); scene.add(planet);
  // Rocks adrift around and below the slab, never above its floor, so they frame it and block nothing.
  const rockMat = std('#30343c', { roughness: .95, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const geo = new THREE.IcosahedronGeometry(1, 1), at = geo.attributes.position;
    for (let v = 0; v < at.count; v++) { const k = .72 + .5 * hash(i * 13 + Math.round(at.getX(v) * 7) + Math.round(at.getY(v) * 11) * 3 + Math.round(at.getZ(v) * 5) * 7); at.setXYZ(v, at.getX(v) * k, at.getY(v) * k * .8, at.getZ(v) * k); }
    geo.computeVertexNormals();
    // Spread over the three quarters of the circle that are not straight behind the set from the
    // camera's side, where a far rock would seem to sit on the furniture.
    const a = -1.2 + (i + hash(i) * .6) / 14 * 4.3, far = 3.4 + hash(i * 2.2) * 3.2, y = -.5 - hash(i * 4.4) * 2.4;
    const rock = add(geo, rockMat, scene, Math.sin(a) * far * 1.15, y, Math.cos(a) * far - .2, false); rock.scale.setScalar(.06 + hash(i * 6.1) ** 2 * .3);
    drifting.push({ o: rock, y, rate: .3 + hash(i * 7.7) * .5, turn: (hash(i * 9.9) - .5) * .5 });
  }
  // The light the slab throws down, so it hovers instead of hanging in black.
  const underGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#3f8fd0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .22, toneMapped: false }));
  underGlow.position.set(.05, -1.1, -.2); underGlow.scale.set(9, 3.2, 1); scene.add(underGlow);

  // ---- frame -----------------------------------------------------------------------------
  let lastW = 0, lastH = 0, fullH = 1;
  // Where the page keeps its own pebble: canvas coordinates from -1 to 1 (y up) and its width in pixels.
  const dock = { x: .9, y: -.85, size: 34 }, dockAt = new THREE.Vector3();
  function setDock(x, y, size) { dock.x = x; dock.y = y; dock.size = size; }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === lastW && h === lastH)) return;
    lastW = w; lastH = h;
    renderer.setSize(w, h, false);
    // The page's captions sit in the top left of a wide frame and across the top of any other, so
    // the subject sits right of centre, or below it. The shots aim a little right of the set for
    // the wide frame; the other one takes that back.
    // A wider screen adds its extra room on the left, so the right edge of every shot stays where
    // it was composed (at 16:10) and nothing parked just outside it drifts in.
    const wide = isWide(w, h), sx = wide ? Math.min(1.46, Math.max(1.24, 2 * (1 - .56 * h / w))) : 1, sy = wide ? 1 : lerp(1.22, 1.1, clamp01((w / h - .6) / .8));
    fullH = h * sy;
    camera.aspect = (w * sx) / (h * sy);
    const shift = wide ? 0 : -.1;
    camera.setViewOffset(w * sx, h * sy, shift * w, 0, w, h);
    backdrop.material.uniforms.frame.value.set(shift / sx, 1 - 1 / sy, 1 / sx, 1 / sy);
  }
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const pointerNow = new THREE.Vector2();
  let pointerAt = 0, leaning = false;
  function placeCamera(t, still, pointer) {
    let fov;
    if (still) { camPos.fromArray(STILL_SHOT.p); camLook.fromArray(STILL_SHOT.l); fov = STILL_SHOT.f; leaning = false; }
    else {
      let i = SHOTS.findLastIndex(s => t >= s.t); i = Math.max(0, Math.min(i, SHOTS.length - 2));
      const a = SHOTS[i], b = SHOTS[i + 1], k = ease(t, a.t, b.t);
      camPos.fromArray(a.p).lerp(vA.fromArray(b.p), k); camLook.fromArray(a.l).lerp(vA.fromArray(b.l), k); fov = lerp(a.f, b.f, k);
      // The mouse leans the camera around what it looks at: up to 4 degrees sideways and 2 up or
      // down, eased by the clock so it feels the same at any frame rate.
      const now = performance.now(), follow = 1 - Math.exp(-Math.min(.1, (now - pointerAt) / 1000) * 5); pointerAt = now;
      pointerNow.x += (pointer.x - pointerNow.x) * follow; pointerNow.y += (pointer.y - pointerNow.y) * follow;
      leaning = Math.abs(pointer.x - pointerNow.x) + Math.abs(pointer.y - pointerNow.y) > .002;
      vA.subVectors(camPos, camLook).applyAxisAngle(UP, pointerNow.x * .14);
      vA.applyAxisAngle(vB.crossVectors(UP, vA).normalize(), pointerNow.y * .07);
      camPos.addVectors(camLook, vA);
    }
    // The narrower the frame, the more room the same subject needs.
    if (!isWide(lastW, lastH)) fov *= lerp(2.1, 1.12, clamp01((lastW / Math.max(1, lastH) - .45) / .8));
    camera.position.copy(camPos); camera.lookAt(camLook); camera.updateMatrixWorld();
    if (camera.fov !== fov) { camera.fov = fov; }
    camera.updateProjectionMatrix();
  }

  // `t` is the film's time; `clock` keeps running after the film ends so the last frame stays alive.
  function update(t, clock, reducedMotion = false, pointer = { x: 0, y: 0 }) {
    resize();
    t = sceneTime(Math.min(Math.max(t, 0), DURATION));
    const live = reducedMotion ? 0 : 1, c = clock;
    placeCamera(t, reducedMotion, pointer);
    stars.rotation.y = c * .002 * live;
    for (const d of drifting) { d.o.position.y = d.y + Math.sin(c * d.rate + d.y * 9) * .05 * live; if (d.turn) d.o.rotation.set(c * d.turn * .4 * live, c * d.turn * live, 0); }
    for (const w of swaying) w.o.rotation.y = w.turn + Math.sin(c * .7 + w.phase) * .035 * live;

    // -- story curves
    const tired = between(t, 23.9, 24.6, 24.9, 25.9);
    const grind = between(t, 19.8, 20.3, 23.9, 24.5);
    const grindK = Math.floor((t - GRIND_AT) / GRIND_STEP), grindPhase = t < GRIND_AT ? 0 : (t - GRIND_AT) / GRIND_STEP - grindK;
    const grindStep = GRIND[Math.min(Math.max(grindK, 0), GRIND.length - 1)];
    // Copy: up at the receipt, ⌘C. Paste: back at the screen, a click into the field, ⌘V.
    const lookUp = grind * between(grindPhase, .02, .12, .4, .55);
    const cmdKey = grind * (between(grindPhase, .26, .3, .32, .38) + between(grindPhase, .74, .78, .8, .86));
    const click = grind * between(grindPhase, .58, .62, .63, .68);
    const back = ease(t, 40.4, 42);
    const crowd = ease(t, 19.5, 21.6);
    const chatting = between(t, 13, 13.7, 19.2, 19.8);
    // What the assistant wrote lands in the form and is wrong; a little later Luca has had enough.
    const rejected = between(t, slow(21.6), slow(21.7), slow(22.3), slow(22.7)), fedUp = between(t, slow(24.2), slow(24.4), slow(25), slow(25.2));

    // -- the laptop
    const want = t < 6.4 || t >= 35.9 ? 'engineering' : t >= 13.2 && t < 19.6 ? 'chat' : 'expense';
    if (want !== screenState) { screenState = want; screen.material.map = screens[want]; screen.material.needsUpdate = true; }

    // -- Luca
    // Acted pose to pose: each turn of the story is one clear pose, struck with a small overshoot and
    // then held still. Between the poses the only motion is work: the hands, and a nod in time with them.
    const sigh = between(t, 6.5, 6.95, 7.9, 8.5);                 // the expense report opens: head back, a breath out
    const eager = between(t, 13.1, 13.5, 17.5, 17.7);             // the assistant: leaning in
    const recoil = strike(t, 17.6, 17.8, 18.35, 18.75);           // its answer is wrong: back, hands off the keys and apart
    const turn = strike(t, 25.35, 25.75, 35.8, 36.6);             // the pebble: head and shoulders round to it
    const startle = strike(t, 25.3, 25.5, 25.9, 26.6);            // and sitting up as it does
    const interest = between(t, 28.5, 29.5, 33.6, 34.2);          // reading the card: towards it
    const cheer = strike(t, 35.3, 35.55, 36, 36.4);               // it is done: both arms up
    const lean = .07 + eager * .1 + grind * .16 + tired * .36 + interest * .05 - sigh * .13 - recoil * .24 - startle * .1 - turn * .04 - cheer * .16;
    torso.rotation.set(-lean, -turn * .16 + lookUp * .07, -tired * .14);
    const breath = 1 + Math.sin(c * 1.5) * .008 * live + sigh * .02; chest.scale.y = breath;
    // Glances: up at each new window, at the chat, at the pebble.
    let glanceUp = 0, glanceSide = 0;
    for (const p of panes.slice(0, 4)) { const gk = strike(t, p.t + .1, p.t + .34, p.t + .8, p.t + 1.3); glanceUp += gk * .25; glanceSide += gk * (onWall(vA, ...p.a).x - LUCA.x) * -.5; }
    glanceUp += grind * .06 + lookUp * .2; glanceSide += lookUp * (onWall(vA, ...STACK[0]).x - LUCA.x) * -.5;
    glanceUp += chatting * .14 + turn * .2 + sigh * .38 + recoil * .1 + startle * .1 + cheer * .22; glanceSide += turn * -.62;
    const nod = strike(t, 34.45, 34.7, 34.95, 35.3) * .3;
    // How busy the hands are: typing in bursts, quiet while reading, a single listless finger when tired.
    let typing = 1;
    if (t >= 6.2 && t < 13) typing = (t % 2.4) < 1.5 ? .9 : 0;
    // All through the assistant's turn Luca keeps typing: handing things over, then correcting.
    if (t >= 13) typing = 1;
    if (t >= 19.6) typing = 0;
    if (t >= 36.4) typing = ease(t, 36.4, 37);
    typing *= (1 - sigh) * (1 - Math.min(1, recoil));
    const burst = (c % 2.9) < 2.3 ? 1 : 0, busy = typing * burst * live;
    // The head keeps time with the hands, and shakes twice when Luca has had enough.
    const shake = Math.sin((t - 18.9) * Math.PI * 8) * .28 * fedUp;
    head.rotation.set(-.14 + glanceUp - tired * .16 - nod + Math.sin(c * 10) * .012 * busy, glanceSide + shake, -tired * .38 + recoil * .13);
    const blink = (c % 3.7) < .13 ? .12 : 1; eyes.forEach(e => { e.scale.y = blink; });

    const keyIndex = Math.floor(c * 9.5), keyPhase = c * 9.5 - keyIndex, finger = Math.floor(hash(keyIndex) * 8);
    const keyStrike = Math.sin(Math.PI * keyPhase) ** 2 * busy;
    const idleKey = Math.floor(c * 1.1), idleStrike = Math.sin(Math.PI * (c * 1.1 - idleKey)) ** 8 * tired * live;
    const tap = between(t, 34.75, 34.9, 34.95, 35.15);
    luca.updateMatrixWorld(true);
    for (const arm of arms) {
      const { side, i } = arm;
      arm.shoulder.copy(SHOULDER[i]); torso.localToWorld(arm.shoulder); luca.worldToLocal(arm.shoulder);
      const mine = Math.floor(finger / 4) === i;
      arm.wrist.copy(KEYS[i]);
      // Typing: the two hands take turns coming down, and each hops along the row now and then
      // and stays where it landed.
      const hop = c * 1.6 + i * .5, hopK = Math.floor(hop), hopAt = pop(hop - hopK, 0, .28);
      arm.wrist.x += ((hash(hopK * 3.1 + i * 17) - .5) * (1 - hopAt) + (hash((hopK + 1) * 3.1 + i * 17) - .5) * hopAt) * .05 * typing * live;
      arm.wrist.y += Math.max(0, Math.sin(c * 10 + i * Math.PI)) * .011 * busy - (mine ? keyStrike * .006 : 0);
      arm.pole.set(side * .7, -1, .25);
      let handPitch = 0, handRoll = 0;
      if (i === 1) {
        // The near hand props up the head; later it goes to the trackpad to answer the pebble.
        arm.wrist.lerp(TRACKPAD, grind);
        arm.wrist.x += Math.sin(grindPhase * Math.PI * 2) * .012 * grind; arm.wrist.y -= click * .008;
        vA.set(.125, -.07, -.03); head.localToWorld(vA); luca.worldToLocal(vA);
        arm.wrist.lerp(vA, tired); arm.pole.lerp(vB.set(.35, -1, -.55), tired);
        handPitch = tired * 1.25; handRoll = tired * .5;
        const reach = between(t, 34, 34.5, 35.2, 35.5);
        arm.wrist.lerp(TRACKPAD, reach); arm.wrist.y -= tap * .012;
      } else {
        arm.wrist.y -= idleStrike * .006 + cmdKey * .012;
      }
      // Off the keys and apart, palms turning up: what was that?
      arm.wrist.lerp(vB.set(KEYS[i].x + side * .15, KEYS[i].y + .17, KEYS[i].z + .15), Math.min(1, recoil));
      handPitch -= recoil * .35; handRoll += side * recoil * .7;
      // Both arms up and out.
      arm.wrist.lerp(vB.set(side * .31, 1.02, -.02), Math.min(1.03, cheer)); arm.pole.lerp(vB.set(side, .1, .4), Math.min(1, cheer));
      handPitch -= cheer * .9;
      solveArm(arm);
      arm.hand.rotation.set(handPitch - .06, 0, handRoll);
      const open = Math.min(1, recoil + cheer);
      arm.fingers.forEach((f, n) => {
        const hit = mine && finger % 4 === n ? keyStrike : 0;
        const lazy = i === 0 && n === 1 ? idleStrike : i === 0 && n === 0 ? cmdKey : 0;
        f.rotation.x = (-.3 - hit * .5 - lazy * .5 - (i === 1 ? tired * .5 : 0)) * (1 - open) - .06 * open;
      });
    }

    // -- the name tag
    // It introduces Luca and is gone before the work starts.
    const tagK = 1 - ease(t, 5.4, 6.1);
    nameTag.visible = tagK > .004;
    if (nameTag.visible) {
      head.getWorldPosition(nameTag.position);
      // Far away it grows, so the wide shot can still be read.
      const far = Math.min(2, Math.max(1, nameTag.position.distanceTo(camera.position) / 4.6));
      nameTag.scale.setScalar(far); nameTag.position.y += .22 + .14 * far + Math.sin(c * 1.1) * .008 * live;
      nameTag.quaternion.copy(camera.quaternion); nameTag.material.opacity = tagK;
      // The text starts over the head and runs to the right of it, clear of the board behind.
      nameTag.position.addScaledVector(vA.set(1, 0, 0).applyQuaternion(camera.quaternion), .3 * far);
    }

    // -- floating windows
    const swap = ease(t, SWAP_AT, SWAP_AT + .3);
    function placePane(p, index) {
      const shown = pop(t, p.t, p.t + .55);
      const absorbAt = 26.3 + index * .3, absorbed = ease(t, absorbAt, absorbAt + .75);
      // The assistant was no help, so Luca closes it before the copying starts.
      const k = shown * (1 - absorbed) * (p === chat ? 1 - ease(t, 19.4, 19.9) : 1);
      p.g.visible = k > .004;
      if (!p.g.visible) return;
      let [u, v, d] = p.a.map((x, i) => lerp(lerp(x, (p.c ?? p.a)[i], chatting), p.b[i], crowd));
      if (p.stack) {
        // Out to the side and back in, so the receipts pass each other instead of through each other.
        const [from, to] = p.stack.map(i => STACK[i]), out = Math.sin(Math.PI * swap) * (p.stack[0] === 0 ? .3 : 0);
        u = lerp(u, lerp(from[0], to[0], swap) + out, crowd); v = lerp(v, lerp(from[1], to[1], swap), crowd); d = lerp(d, lerp(from[2], to[2], swap), crowd);
      }
      // The form shudders when what the assistant wrote lands in it and is no good.
      if (index === 1) u += Math.sin(c * 46) * .012 * rejected * live;
      onWall(vA, u, v, d);
      vA.y += Math.sin(c * .8 + index * 1.7) * .01 * live + (1 - shown) * -.08;
      vA.lerp(PEBBLE_HOVER, absorbed * absorbed);
      p.g.position.copy(vA);
      // A shallow arc around Luca: the further out a window hangs, the more it turns in.
      p.g.rotation.set(0, WALL.yaw - u * .14 + absorbed * 1.2, p.tilt * (1 - absorbed) + Math.sin(c * .6 + index) * .006 * live);
      p.g.scale.setScalar(Math.max(.001, k * lerp(lerp(p.sa ?? 1, p.sc ?? p.sa ?? 1, chatting), p.sb ?? 1, crowd)));
      p.ui.material.opacity = (1 - (p.hush ? chatting * .9 : 0)) * (1 - (p.back ? crowd * .4 : 0)) * (1 - absorbed);
      if (index === 1) p.ui.material.color.setRGB(1, 1 - .55 * rejected, 1 - .6 * rejected);
    }
    panes.forEach(placePane); placePane(chat, 7);
    // One chip of glass is whatever Luca is carrying: to and from the assistant first, then, once
    // that is given up, straight from the receipts to the form. Same chip, same hop, on purpose.
    const carry = CARRIES.find(k => t >= k.at && t < k.end), step = !carry && t >= GRIND_AT ? GRIND[grindK] : null, carried = CARRIES.filter(k => t >= k.end).length;
    const paneOf = which => which === 'chat' ? chat : panes[which];
    // A line of the conversation, as a point in the room.
    const chatRow = (row, v) => v.copy(chat.g.position).setY(chat.g.position.y + (.5 - (94 + row * 51) / 500) * chat.H * chat.g.scale.y).addScaledVector(WALL_U, .2 * chat.W * chat.g.scale.x);
    let chipK = 0, fly = 0;
    if (carry) {
      const phase = (t - carry.at) / (carry.end - carry.at);
      chipK = ramp(phase, 0, .12) * (1 - ramp(phase, .88, 1)); fly = ease(phase, .12, .88);
      if (carry.from === 'chat') chatRow(carry.row, vB); else vB.copy(paneOf(carry.from).g.position);
      if (carry.to === 'chat') chatRow(carry.row, vA); else vA.copy(paneOf(carry.to).g.position);
      if (chipShown !== carry.text) { chipShown = carry.text; chip.redraw(carry.text); }
    } else if (step) {
      chipK = ramp(grindPhase, 0, .15) * (1 - ramp(grindPhase, .72, .85)); fly = ease(grindPhase, .18, .7);
      vB.copy(panes[step[0]].g.position);
      // It lands on the field it belongs to: the form's rows start 163 units down, 62 apart, of 420.
      vA.copy(panes[5].g.position); vA.y += (.5 - (163 + (grindK % 4) * 62) / 420) * panes[5].H;
      if (grindK !== chipShown) { chipShown = grindK; chip.redraw(step[1]); }
    }
    chip.g.visible = chipK > .004;
    if (chip.g.visible) {
      chip.g.position.lerpVectors(vB, vA, fly);
      chip.g.position.y += Math.sin(Math.PI * fly) * .12; chip.g.position.addScaledVector(WALL_N, carry ? .22 : .08);
      chip.g.rotation.set(0, WALL.yaw, 0); chip.g.scale.setScalar(Math.max(.001, chipK * (carry ? .75 : .9)));
    }
    // The tally sits on the top right corner of the assistant's window and jumps with each thing carried.
    const lastCarry = CARRIES.findLast(k => t >= k.end);
    tally.g.visible = carried > 0 && chat.g.visible;
    if (tally.g.visible) {
      if (carried !== tallyShown) { tallyShown = carried; tally.redraw(carried); }
      const size = chat.g.scale.x;
      tally.g.position.copy(chat.g.position).addScaledVector(WALL_U, .3 * chat.W * size).addScaledVector(WALL_N, .12); tally.g.position.y += .5 * chat.H * size;
      tally.g.rotation.set(0, WALL.yaw, .04); tally.g.scale.setScalar(size * (1 + .35 * (1 - ease(t, lastCarry.end, lastCarry.end + .16))));
    }
    const landed = Math.min(GRIND.length, Math.max(0, Math.floor((t - GRIND_AT) / GRIND_STEP - .72) + 1));
    const filledByPertorna = Math.min(FILL_LINES, Math.max(0, Math.floor((t - FILL_AT) / FILL_STEP - .7) + 1));
    const form = filledByPertorna ? `${2 + filledByPertorna}:4` : landed <= 4 ? `2:${landed}` : `3:${landed - 4}`;
    if (form !== formShown) { formShown = form; panes[5].redraw(...form.split(':').map(Number)); }
    const turns = CHAT_AT.filter(at => t >= at).length, said = `${turns}:${Math.min(2, carried)}`;
    if (said !== chatShown) { chatShown = said; chat.redraw(turns, Math.min(2, carried)); }

    // -- the pebble arrives, takes the windows in, offers, and leaves the film for the corner of the
    // screen, where the page's own pebble is waiting to take over
    const arrive = pop(t, 25.1, 25.9), settle = ease(t, ...DOCKS);
    pebble.visible = arrive > .003 && t < DOCKS[1] + .25;
    // The corner, 2.2 m out along the ray through that pixel, and the scale that makes the gem the page pebble's size there.
    dockAt.set(dock.x, dock.y, .5).unproject(camera).sub(camera.position).normalize();
    const depth = 2.2 * dockAt.dot(vB.set(0, 0, -1).applyQuaternion(camera.quaternion));
    const dockScale = dock.size * (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / fullH) / .25;
    dockAt.multiplyScalar(2.2).add(camera.position);
    vA.copy(PEBBLE_HOVER); vA.y += (1 - ease(t, 25.1, 25.8)) * .7 + Math.sin(c * 1.3) * .018 * (1 - settle) * live;
    pebble.position.copy(vA).lerp(dockAt, settle);
    let gulp = 0; for (let n = 0; n < 8; n++) { const at = 26.3 + n * .3 + .62; gulp += between(t, at, at + .12, at + .14, at + .45); }
    const announce = between(t, 25.5, 26.2, 39.8, 41) + (t >= 41 ? .25 + Math.sin(c * 1.2) * .08 * live : 0);
    // Between the last window going in and the proposal coming out, the pebble visibly works on it.
    const think = between(t, 29.1, 29.7, 31.1, 31.6);
    const pulse = think * (.5 + .5 * Math.sin(c * 7)) * (live || .5);
    pebble.scale.setScalar(Math.max(.001, arrive * (1 + gulp * .1 + pulse * .08) * lerp(1, dockScale, settle)));
    // It always faces the lens.
    camera.getWorldPosition(vB); vC.copy(vB).sub(pebble.position);
    const facing = Math.atan2(vC.x, vC.z);
    gem.rotation.set(Math.sin(c * .9) * .12 * live * (1 - settle), facing + (Math.sin(c * .6) * .35 * (1 - settle) + ease(t, 29.1, 31.6) * Math.PI * 4) * live, -.25);
    const drift = announce * .75 * (.5 + .5 * Math.sin(c * (2.1 + think * 4)));
    gemMat.attenuationColor.copy(TINT).lerp(Math.sin(c * (1.05 + think * 3)) > 0 ? TINT_BLUE : TINT_GREEN, drift * .8);
    gemMat.emissive.copy(gemMat.attenuationColor);
    heartMat.emissive.copy(gemMat.attenuationColor); heartMat.emissiveIntensity = .75 + announce * .55 + gulp * .9 + pulse * 1.2;
    const size = pebble.scale.x;
    vC.normalize(); glow.position.copy(pebble.position).addScaledVector(vC, .14 * size);
    glow.visible = pebble.visible;
    glow.material.color.copy(gemMat.attenuationColor);
    glow.material.opacity = arrive * (.16 + announce * .2 + gulp * .3 + pulse * .35);
    glow.scale.setScalar((.8 + announce * .4 + gulp * .3 + pulse * .5) * size);
    pebbleLight.position.copy(pebble.position);
    pebbleLight.color.copy(gemMat.attenuationColor); pebbleLight.intensity = pebble.visible ? arrive * (.4 + announce * 1.3 + gulp * 2 + pulse * 2.5) * lerp(1, .12, settle) : 0;

    // -- the proposal
    const cardIn = pop(t, 31.5, 32.1), cardOut = ease(t, 39.5, 40.2), cardK = cardIn * (1 - cardOut);
    card.g.visible = cardK > .004;
    if (card.g.visible) {
      card.g.position.copy(PEBBLE_HOVER).lerp(CARD_POS, ease(t, 31.5, 32.1) * (1 - cardOut));
      card.g.rotation.set(0, .34, 0); card.g.scale.setScalar(Math.max(.001, cardK));
      card.ui.material.opacity = 1 - cardOut;
      card.g.updateMatrixWorld();
      card.g.worldToLocal(vA.copy(pebble.position));
      for (const th of THUMBS) {
        // Once a step is done its screenshots tidy up: the fan closes, the stack squares.
        const tidy = th.slot === 0 ? ease(t, 35.25, 35.6) : ease(t, FILL_END - .1, FILL_END + .25);
        th.home.set(((th.cx + th.dx * (1 - .8 * tidy)) / CARD_W - .5) * card.W, (.5 - (th.cy + th.dy * (1 - .8 * tidy)) / CARD_H) * card.H, th.z);
        const fly = ease(t, th.at, th.at + .6), k = pop(t, th.at, th.at + .6);
        th.g.visible = k > .004;
        if (!th.g.visible) continue;
        th.g.position.lerpVectors(vA, th.home, fly); th.g.position.z += Math.sin(Math.PI * fly) * .14;
        th.g.rotation.set(0, (1 - fly) * 1.2, th.rot * fly * (1 - tidy));
        th.g.scale.setScalar(Math.max(.001, th.s * k));
        th.mats.forEach(m => { m.opacity = 1 - cardOut; });
      }
    }
    const state = t >= FILL_END ? 4 : t >= FILL_AT ? 3 : t >= 35.25 ? 2 : t >= 34.95 ? 1 : 0;
    const key = state === 3 ? `3:${Math.max(3, 2 + filledByPertorna)}` : String(state);
    if (key !== cardState) { cardState = key; card.redraw(...key.split(':').map(Number)); }
    // The progress line runs from Luca's yes to the last line landing.
    const done = .12 * ease(t, 34.95, 35.2) + .18 * ease(t, 35.25, 35.7) + .7 * ramp(t, FILL_AT, FILL_END);
    progress.visible = card.g.visible && done > .001;
    if (progress.visible) {
      const span = (CARD_W - 96) / CARD_W * card.W;
      progress.scale.set(span * done, 3.5 / CARD_H * card.H, 1);
      progress.position.x = -card.W / 2 + 48 / CARD_W * card.W + span * done / 2;
      progress.material.opacity = 1 - cardOut;
    }
    // Pills stream along the arrow from the receipts into the form, one per line.
    slotPoint(0, vB); slotPoint(1, vC);
    pills.forEach((pill, q) => {
      const n = Math.floor((t - FILL_AT) / FILL_STEP), j = n - ((n - q) % 3 + 3) % 3;
      const ph = (t - FILL_AT - j * FILL_STEP) / (FILL_STEP * 2.2);
      pill.visible = card.g.visible && j >= 0 && j < FILL_LINES && ph >= 0 && ph < 1;
      if (!pill.visible) return;
      const f = ease(ph, 0, 1);
      pill.position.lerpVectors(vB, vC, f); pill.position.y += Math.sin(Math.PI * f) * .06;
      pill.material.opacity = Math.sin(Math.PI * ph);
    });

    // -- the engine: there at the start, pushed aside by the paperwork, back at the end
    const engineK = Math.max(1 - ease(t, 6.2, 6.9), pop(t, 40.6, 41.5));
    engine.visible = engineK > .004;
    engine.scale.setScalar(Math.max(.001, engineK * .62));
    engine.rotation.set(.18, c * .35 * live + .6, .08);
    engine.position.y = ENGINE_POS.y + Math.sin(c * .9) * .012 * live;
    screenGlow.intensity = .5 + back * .2;

    renderer.render(scene, camera);
    // True while the camera is still easing towards the mouse, so the page draws another frame.
    return leaning;
  }

  // ---- before anything is needed ----------------------------------------------------------
  // A material is compiled the first time it is drawn, and a picture is sent to the graphics card
  // the first time it is used; either holds up the frame it happens in, which in the middle of the
  // film reads as a stutter. So once the first frame is up, every material is compiled in the
  // background (where the browser can compile in parallel), for the screen and for the buffer the
  // glass bends (glass seen from both sides is drawn into that buffer from behind as well), and
  // every picture is sent ahead, one at a time so that no single frame carries them all.
  function warm() {
    const buffer = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const done = [];
    renderer.setRenderTarget(buffer);
    done.push(renderer.compileAsync(scene, camera));
    scene.traverse(o => {
      if (!o.isMesh || !(o.material.transmission > 0) || o.material.side !== THREE.DoubleSide) return;
      o.material.side = THREE.BackSide;
      done.push(renderer.compileAsync(o, camera, scene));
      o.material.side = THREE.DoubleSide; o.material.needsUpdate = true;
    });
    renderer.setRenderTarget(null);
    done.push(renderer.compileAsync(scene, camera));
    const pictures = new Set(Object.values(screens));
    scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map) pictures.add(m.map); });
    const queue = [...pictures], send = () => { if (!queue.length) return; renderer.initTexture(queue.shift()); setTimeout(send, 30); };
    send();
    return Promise.all(done).finally(() => buffer.dispose());
  }

  // ---- how sharp -------------------------------------------------------------------------
  // The first step is the full picture: the screen's own pixel ratio (up to 2), and the buffer that
  // the glass bends at the same resolution. A machine that cannot draw the full picture sixty times
  // a second drops frames, and a film that stutters looks worse than one a little softer, so while
  // frames are being dropped the film steps down: first the buffer behind the glass (what is seen
  // through it softens), then the pixel ratio, keeping that buffer at the size it had reached. It
  // steps back up once frames have kept time for a while. Changing the pixel ratio costs a frame of
  // its own (the canvas is made anew), so a step up that has to be taken back within a few seconds
  // counts as failed, and the next try waits twice as long. `SHARPNESS` lists the steps as
  // [pixel ratio, scale of the buffer]; `COST` is roughly what each costs the graphics card, as a
  // share of the first.
  const RATIO = Math.min(window.devicePixelRatio, 2);
  const SHARPNESS = [[RATIO, 1], [RATIO, .75], [RATIO, .5], ...[1.5, 1.25, 1].filter(r => r < RATIO).map(r => [r, Math.min(1, RATIO * .5 / r)])];
  const COST = SHARPNESS.map(([r, s]) => r * r * (1 + 1.3 * s * s) / (RATIO * RATIO * 2.3));
  const FRAME = 1000 / 60, WINDOW = 40, SETTLE = 500, PATIENCE = 4000, TRIAL = 10000;
  const pacing = { step: 0, since: 0, calm: 0, raised: -Infinity, patience: PATIENCE, intervals: [] };
  function setStep(step, now) {
    const [ratio, scale] = SHARPNESS[step];
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    renderer.transmissionResolutionScale = scale;
    Object.assign(pacing, { step, since: now, calm: now, intervals: [] });
  }
  // Told the time between two frames of the film playing, for every frame in an unbroken run.
  function pace(interval, now) {
    // The frames right after a change are not yet the new step's, and the two longest of a run are
    // left out: a single stall (a garbage collection, a picture redrawn) says nothing about drawing.
    if (now - pacing.since < SETTLE) return;
    pacing.intervals.push(interval);
    if (pacing.intervals.length < WINDOW + 2) return;
    const mean = pacing.intervals.sort((a, b) => a - b).slice(0, WINDOW).reduce((a, b) => a + b) / WINDOW;
    pacing.intervals = [];
    if (mean > FRAME * 1.08 && pacing.step < SHARPNESS.length - 1) {
      if (now - pacing.raised < TRIAL) pacing.patience = Math.min(pacing.patience * 2, 64000);
      // Down as far as the time per frame says at once, so a slow machine does not stutter through every step.
      const room = COST[pacing.step] * FRAME / mean * .9;
      let step = pacing.step + 1;
      while (step < SHARPNESS.length - 1 && COST[step] > room) step++;
      setStep(step, now);
    } else if (mean < FRAME * 1.03) {
      if (pacing.step > 0 && now - pacing.calm > pacing.patience) { setStep(pacing.step - 1, now); pacing.raised = now; }
    } else pacing.calm = now;
  }

  // -- the sign answers the pointer. `x` and `y` run from -1 to 1 across the canvas, y up.
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // True when the sign is what the pointer is on: nothing nearer (a window, the card, Luca) in the way.
  function overChart(x, y) {
    raycaster.setFromCamera(ndc.set(x, y), camera);
    const inFront = [...panes, chat, card].filter(p => p.g.visible).map(p => p.body);
    return raycaster.intersectObjects([boardGlass, luca, ...inFront], true)[0]?.object === boardGlass;
  }
  function setChartHover(on) { chartPlane.material.opacity = on ? 1 : .85; chartPlane.scale.setScalar(on ? 1.03 : 1); }
  // Where the sign is on the canvas, as fractions from its top left corner.
  function chartAnchor() {
    boardGlass.getWorldPosition(vA).project(camera);
    return { x: vA.x / 2 + .5, y: .5 - vA.y / 2 };
  }

  function dispose() {
    const geos = new Set(), mats = new Set(), texs = new Set(Object.values(screens));
    scene.traverse(o => {
      if (o.geometry) geos.add(o.geometry);
      for (const m of [].concat(o.material || [])) { mats.add(m); if (m.map) texs.add(m.map); }
    });
    geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); texs.forEach(x => x.dispose());
    envMap.dispose(); renderer.dispose();
  }
  return { update, dispose, overChart, setChartHover, chartAnchor, setDock, warm, pace };
}
