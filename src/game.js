/* Fruit King 3D - HTML prototype (Three.js r149)
 * Gameplay: knife-hit style. Economy: coins, energy, rewarded ads (mocked), prize wheel, daily reward, knife skins.
 */
(() => {
'use strict';
const TAU = Math.PI * 2;
const $ = s => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const angNorm = a => ((a % TAU) + TAU) % TAU;
const angDist = (a, b) => { const d = angNorm(a - b); return Math.min(d, TAU - d); };

/* ================= SAVE ================= */
const SAVE_KEY = 'fruitking3d_v1';
const MAX_ENERGY = 5, REGEN_MS = 20 * 60 * 1000;
const DEF = { coins: 50, energy: 5, lastEnergy: Date.now(), bestLevel: 0, bestScore: 0, totalEarn: 0, runs: 0,
  skin: 'classic', owned: ['classic'], daily: { last: '', streak: 0 }, sound: true, vib: true };
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { S = Object.assign({}, DEF); }
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} };
function regen() {
  if (S.energy >= MAX_ENERGY) { S.lastEnergy = Date.now(); return; }
  const n = Math.floor((Date.now() - S.lastEnergy) / REGEN_MS);
  if (n > 0) { S.energy = Math.min(MAX_ENERGY, S.energy + n); S.lastEnergy += n * REGEN_MS; save(); }
}

/* ================= AUDIO (synth, no files) ================= */
let AC = null;
const ac = () => { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; };
function tone({ f = 440, f2 = null, d = 0.1, type = 'sine', v = 0.2, noise = false, delay = 0 }) {
  if (!S.sound) return;
  try {
    const a = ac(), t = a.currentTime + delay, g = a.createGain();
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    let src;
    if (noise) {
      const b = a.createBuffer(1, Math.max(1, a.sampleRate * d | 0), a.sampleRate), dd = b.getChannelData(0);
      for (let i = 0; i < dd.length; i++) dd[i] = (Math.random() * 2 - 1) * (1 - i / dd.length);
      src = a.createBufferSource(); src.buffer = b;
      const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 0.8;
      src.connect(fl); fl.connect(g);
    } else {
      src = a.createOscillator(); src.type = type; src.frequency.setValueAtTime(f, t);
      if (f2) src.frequency.exponentialRampToValueAtTime(f2, t + d);
      src.connect(g);
    }
    g.connect(a.destination); src.start(t); src.stop(t + d + 0.05);
  } catch (e) {}
}
const SFX = {
  throw: () => tone({ f: 2200, d: 0.07, noise: true, v: 0.12 }),
  hit: () => { tone({ f: 700, d: 0.12, noise: true, v: 0.4 }); tone({ f: 200, f2: 70, d: 0.14, type: 'triangle', v: 0.35 }); },
  clank: () => { tone({ f: 2600, f2: 1900, d: 0.35, type: 'square', v: 0.07 }); tone({ f: 3400, f2: 3000, d: 0.3, type: 'triangle', v: 0.1 }); tone({ f: 4000, d: 0.1, noise: true, v: 0.2 }); },
  apple: () => { tone({ f: 900, f2: 1800, d: 0.15, v: 0.2 }); tone({ f: 1500, d: 0.08, noise: true, v: 0.2 }); },
  burst: () => { tone({ f: 400, d: 0.5, noise: true, v: 0.5 }); tone({ f: 120, f2: 40, d: 0.4, type: 'sine', v: 0.4 }); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone({ f, d: 0.2, type: 'triangle', v: 0.18, delay: i * 0.09 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone({ f, d: 0.25, type: 'sawtooth', v: 0.06, delay: i * 0.12 })),
  coin: () => { tone({ f: 1320, d: 0.06, type: 'square', v: 0.05 }); tone({ f: 1980, d: 0.12, type: 'square', v: 0.05, delay: 0.05 }); },
  tick: () => tone({ f: 1200, d: 0.03, type: 'square', v: 0.04 }),
  ui: () => tone({ f: 660, f2: 880, d: 0.06, type: 'triangle', v: 0.12 }),
};
const vib = p => { if (S.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

/* ================= THREE SETUP ================= */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const CAM_Y = -0.3;

function makeEnv() {
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16);
  const top = new THREE.Color('#b9c8ff'), bot = new THREE.Color('#1b2660'), cols = [];
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const c = bot.clone().lerp(top, (p.getY(i) / 10 + 1) / 2); cols.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  es.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  [[0, 7, 5, 8, 3, 5], [-7, 2, 3, 2, 6, 3], [7, -1, 2, 2, 5, 2.5], [0, -6, 6, 10, 1, 1.2]].forEach(([x, y, z, w, h, k]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.95), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
  });
  const t = pm.fromScene(es, 0.02).texture; pm.dispose();
  return t;
}
scene.environment = makeEnv();

scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x2a3a78, 0.4));
const key = new THREE.DirectionalLight(0xfff4e6, 1.15);
key.position.set(4, 7, 11); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 9, bottom: -9, near: 1, far: 30 });
key.shadow.bias = -0.0005; key.shadow.radius = 5;
scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc0ff, 1.1); rim.position.set(-6, 5, -4); scene.add(rim);
const fill = new THREE.PointLight(0xffb38a, 0.5, 30); fill.position.set(-5, -3, 6); scene.add(fill);

// soft shadow catcher behind fruit (gives depth over the CSS background)
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.22 }));
shadowPlane.position.z = -1.6; shadowPlane.receiveShadow = true; scene.add(shadowPlane);

function resize() {
  const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max(15 / (2 * t), 7.4 / (2 * t * camera.aspect));
  camera.position.set(0, CAM_Y, d); camera.lookAt(0, CAM_Y, 0);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/* ================= PROCEDURAL FRUIT TEXTURES ================= */
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const ring = (g, s, rf, col) => { g.fillStyle = col; g.beginPath(); g.arc(s / 2, s / 2, s / 2 * rf, 0, TAU); g.fill(); };
function radial(g, s, rf, cols) {
  const r = s / 2 * rf, gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r);
  cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c));
  g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, r, 0, TAU); g.fill();
}
function seeds(g, s, rf, n, col, lw, sw, off = 0, jitter = 0) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + off + rand(-jitter, jitter), rr = s / 2 * rf * (1 + rand(-jitter, jitter));
    g.save(); g.translate(s / 2 + Math.cos(a) * rr, s / 2 + Math.sin(a) * rr); g.rotate(a);
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * lw / 2, s * sw / 2, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-s * lw * 0.1, -s * sw * 0.15, s * lw * 0.15, s * sw * 0.13, 0, 0, TAU); g.fill();
    g.restore();
  }
}
function speck(g, s, rf, n, col, sz = 0.004) {
  g.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * s / 2 * rf;
    g.beginPath(); g.arc(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * sz * rand(0.5, 1.4), 0, TAU); g.fill();
  }
}
function fibers(g, s, r0, r1, n, col, w) {
  g.strokeStyle = col; g.lineWidth = s * w;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s / 2 * r0, s / 2 + Math.sin(a) * s / 2 * r0);
    g.lineTo(s / 2 + Math.cos(a + rand(-.05, .05)) * s / 2 * r1, s / 2 + Math.sin(a + rand(-.05, .05)) * s / 2 * r1); g.stroke();
  }
}
function citrus(g, s, peel, pith, flesh, seg, n = 10) {
  ring(g, s, 1, peel); ring(g, s, 0.94, pith); radial(g, s, 0.885, flesh);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + 1) / n * TAU;
    g.save(); g.beginPath(); g.moveTo(s / 2, s / 2); g.arc(s / 2, s / 2, s / 2 * 0.87, a0 + 0.03, a1 - 0.03); g.closePath(); g.clip();
    for (let k = 0; k < 90; k++) {
      const a = a0 + Math.random() * (a1 - a0), r = rand(0.12, 0.86) * s / 2;
      g.fillStyle = `rgba(255,255,255,${rand(0.06, 0.22)})`;
      g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * 0.02, s * 0.006, a, 0, TAU); g.fill();
    }
    g.restore();
  }
  g.strokeStyle = seg; g.lineWidth = s * 0.012;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * s / 2 * 0.885, s / 2 + Math.sin(a) * s / 2 * 0.885); g.stroke(); }
  ring(g, s, 0.1, seg);
  seeds(g, s, 0.3, 3, '#f6edc4', 0.05, 0.025, 0.3, 0.3);
}
function gloss(g, s) { // subtle wet highlight baked into the face
  const gr = g.createRadialGradient(s * 0.35, s * 0.3, 0, s * 0.35, s * 0.3, s * 0.45);
  gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, s / 2 * 0.9, 0, TAU); g.fill();
}

const FRUITS = {
  watermelon: { name: 'Watermelon', emoji: '🍉', rind: '#1f8a3a', rind2: '#0d4f1e', stripes: 22, juice: 0xff2d4a,
    face(g, s) { ring(g, s, 1, '#2b9a44'); ring(g, s, 0.955, '#e9f7c9'); radial(g, s, 0.915, ['#e3001f', '#ff2b45', '#ff5a62', '#ff8f82']);
      speck(g, s, 0.88, 400, 'rgba(255,255,255,0.10)', 0.005); seeds(g, s, 0.58, 16, '#2a120c', 0.05, 0.024, 0, 0.04); seeds(g, s, 0.34, 9, '#2a120c', 0.045, 0.022, 0.3, 0.06); gloss(g, s); } },
  orange: { name: 'Orange', emoji: '🍊', rind: '#ff8a00', juice: 0xff9a1a, dimple: true,
    face(g, s) { citrus(g, s, '#ff8400', '#fff1d6', ['#ffd08a', '#ffa22e', '#ff8a00'], 'rgba(255,248,230,.9)'); gloss(g, s); } },
  kiwi: { name: 'Kiwi', emoji: '🥝', rind: '#7a5a2c', juice: 0x9bd13a, fuzz: true,
    face(g, s) { ring(g, s, 1, '#6e4f25'); radial(g, s, 0.95, ['#fbfde0', '#cdeb6a', '#8ccb2c', '#5f9e1c']);
      fibers(g, s, 0.2, 0.92, 220, 'rgba(255,255,230,0.22)', 0.003);
      g.fillStyle = '#f7f8d8'; g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.1, s * 0.075, 0, 0, TAU); g.fill();
      for (let i = 0; i < 80; i++) { const a = i / 80 * TAU + rand(-.03, .03), r = rand(0.22, 0.36) * s / 2;
        g.save(); g.translate(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); g.rotate(a); g.fillStyle = '#111';
        g.beginPath(); g.ellipse(0, 0, s * 0.012, s * 0.0055, 0, 0, TAU); g.fill(); g.restore(); }
      gloss(g, s); } },
  lemon: { name: 'Lemon', emoji: '🍋', rind: '#ffd51a', juice: 0xfff04a, dimple: true,
    face(g, s) { citrus(g, s, '#ffd000', '#fffbe0', ['#fff7a8', '#ffe94a', '#ffd51a'], 'rgba(255,255,235,.95)'); gloss(g, s); } },
  dragon: { name: 'Dragon Fruit', emoji: '🐉', rind: '#e2186a', rind2: '#7ac143', stripes: 10, juice: 0xff4f9a,
    face(g, s) { ring(g, s, 1, '#d81b60'); ring(g, s, 0.955, '#ff6fa3'); radial(g, s, 0.925, ['#ffffff', '#fbf5f3', '#f3e4e6']);
      speck(g, s, 0.9, 900, '#141414', 0.0045); gloss(g, s); } },
  coconut: { name: 'Coconut', emoji: '🥥', rind: '#5a3a1e', juice: 0xfffaf0, fuzz: true,
    face(g, s) { ring(g, s, 1, '#4a2c14'); fibers(g, s, 0.88, 1, 900, 'rgba(140,95,50,0.6)', 0.002);
      ring(g, s, 0.885, '#fffdf6'); radial(g, s, 0.85, ['#ebe4d4', '#f7f2e8', '#fffdf8']);
      g.strokeStyle = 'rgba(200,190,170,0.4)'; g.lineWidth = s * 0.006; g.beginPath(); g.arc(s / 2, s / 2, s * 0.22, 0, TAU); g.stroke(); gloss(g, s); } },
  pomegranate: { name: 'Pomegranate', emoji: '❤️', rind: '#a3122a', juice: 0xd6002a,
    face(g, s) { ring(g, s, 1, '#9e1b2e'); ring(g, s, 0.93, '#f5d6b8'); radial(g, s, 0.9, ['#f7dcc4', '#f2cfae']);
      for (let i = 0; i < 260; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * s / 2 * 0.82, x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r, rr = s * rand(0.018, 0.028);
        const gr = g.createRadialGradient(x - rr * .3, y - rr * .3, 0, x, y, rr); gr.addColorStop(0, '#ff8aa0'); gr.addColorStop(0.5, '#e0102f'); gr.addColorStop(1, '#7a0016');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(250,225,200,.9)'; g.lineWidth = s * 0.01;
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; g.beginPath(); g.moveTo(s / 2, s / 2); g.quadraticCurveTo(s / 2 + Math.cos(a + .3) * s * .2, s / 2 + Math.sin(a + .3) * s * .2, s / 2 + Math.cos(a) * s * .44, s / 2 + Math.sin(a) * s * .44); g.stroke(); }
      gloss(g, s); } },
  grapefruit: { name: 'Grapefruit', emoji: '🍑', rind: '#ff7a45', juice: 0xff5a5a, dimple: true,
    face(g, s) { citrus(g, s, '#ff7a3d', '#ffe6d6', ['#ff9e9e', '#ff6b6b', '#f2474f'], 'rgba(255,235,225,.95)', 12); gloss(g, s); } },
  lime: { name: 'Lime', emoji: '🟢', rind: '#3aa52a', juice: 0xb6f05a, dimple: true,
    face(g, s) { citrus(g, s, '#2e9a22', '#eefad0', ['#d8f59a', '#a9e04a', '#7cc72a'], 'rgba(245,255,225,.95)'); gloss(g, s); } },
  golden: { name: 'Golden Melon', emoji: '👑', rind: '#e6a800', rind2: '#fff0a0', stripes: 22, juice: 0xffd23a, metal: 0.75, emissive: 0x3a2600,
    face(g, s) { ring(g, s, 1, '#ffcc33'); ring(g, s, 0.955, '#fff6cf'); radial(g, s, 0.915, ['#ff9d00', '#ffb92e', '#ffd75e', '#ffe99a']);
      speck(g, s, 0.88, 500, 'rgba(255,255,255,0.18)', 0.005); seeds(g, s, 0.58, 16, '#5a2c00', 0.05, 0.024); seeds(g, s, 0.34, 9, '#5a2c00', 0.045, 0.022, 0.3); gloss(g, s); } },
};
function sideTex(g, s, f) {
  g.fillStyle = f.rind; g.fillRect(0, 0, s, s);
  if (f.stripes) {
    g.fillStyle = f.rind2;
    for (let i = 0; i < f.stripes; i++) {
      const x = i / f.stripes * s, w = s / f.stripes * 0.45;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= s; y += s / 24) g.lineTo(x + Math.sin(y * 0.04 + i) * w * 0.4 + rand(-1, 1) * w * 0.2, y);
      for (let y = s; y >= 0; y -= s / 24) g.lineTo(x + w + Math.sin(y * 0.04 + i) * w * 0.4 + rand(-1, 1) * w * 0.2, y);
      g.fill();
    }
  }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * (f.dimple ? 0.14 : 0.07)})`; const z = f.dimple ? 3 : 2; g.fillRect(Math.random() * s, Math.random() * s, z, z); }
  if (f.fuzz) { g.strokeStyle = 'rgba(40,25,10,0.35)'; g.lineWidth = 1; for (let i = 0; i < 3000; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-4, 4), y + rand(-4, 4)); g.stroke(); } }
}
const fruitTexCache = {};
function fruitTextures(type) {
  if (!fruitTexCache[type]) {
    const f = FRUITS[type];
    fruitTexCache[type] = { face: canvasTex(1024, (g, s) => f.face(g, s)), side: canvasTex(512, (g, s) => sideTex(g, s, f)) };
  }
  return fruitTexCache[type];
}

/* Fruit = front/back face discs + torus rim (rounded edge). All faces use the same planar UV so burst wedges match. */
function planarUV(geo, r) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * r) + 0.5, p.getY(i) / (2 * r) + 0.5);
  uv.needsUpdate = true;
}
function buildFruit(type, R) {
  const f = FRUITS[type], tx = fruitTextures(type), h = 0.72, t = h / 2, rf = R - t;
  const faceMat = new THREE.MeshPhysicalMaterial({ map: tx.face, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.35, emissive: 0xffffff, emissiveIntensity: 0 });
  const rindMat = new THREE.MeshPhysicalMaterial({ map: tx.side, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.3, metalness: f.metal || 0, envMapIntensity: f.metal ? 1 : 0.5, emissive: f.emissive || 0x000000 });
  const grp = new THREE.Group();
  const front = new THREE.Mesh(new THREE.CircleGeometry(rf, 96), faceMat); front.position.z = t;
  const back = new THREE.Mesh(new THREE.CircleGeometry(rf, 64), faceMat); back.position.z = -t; back.rotation.y = Math.PI;
  const tor = new THREE.Mesh(new THREE.TorusGeometry(rf, t, 28, 120), rindMat);
  tor.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = v * 3; }); // repeat side texture around rim
  tx.side.wrapS = THREE.RepeatWrapping;
  [front, back, tor].forEach(m => { m.castShadow = true; m.receiveShadow = true; grp.add(m); });
  return { grp, faceMat, rindMat, type, R, rf, h };
}

/* ================= KNIVES ================= */
const SKINS = [
  { id: 'classic', name: 'Classic', price: 0, blade: '#e4ecf2', guard: '#f2b632', handle: '#c96b1e', grip: '#6e3510' },
  { id: 'ocean', name: 'Ocean', price: 150, blade: '#c6ecff', guard: '#1fb6ff', handle: '#0b3d91', grip: '#7fdcff' },
  { id: 'ruby', name: 'Ruby', price: 300, blade: '#ffe0e5', guard: '#e0115f', handle: '#3a0a14', grip: '#ff4d88', emissive: '#40000c' },
  { id: 'gold', name: 'Gold King', price: 600, blade: '#ffd86b', guard: '#fff1b0', handle: '#7a4e00', grip: '#ffd24a' },
  { id: 'neon', name: 'Neon', price: 1000, blade: '#8afffb', guard: '#ff3df0', handle: '#141428', grip: '#00e5ff', emissive: '#00a8c8' },
  { id: 'dragon', name: 'Dragon', price: 2000, blade: '#ff9a4a', guard: '#2a2a2a', handle: '#5b0d0d', grip: '#ff4d00', emissive: '#b82a00' },
];
const ringGeo = new THREE.TorusGeometry(0.125, 0.032, 10, 28);
const tplCache = {};
function buildKnife(sk) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); g.rotation.y = 0.5;
  const sh = new THREE.Shape();
  sh.moveTo(0, 0); sh.lineTo(0.2, -0.5); sh.lineTo(0.2, -1.32); sh.lineTo(-0.2, -1.32); sh.lineTo(-0.2, -0.42); sh.quadraticCurveTo(-0.14, -0.16, 0, 0);
  const bgeo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 3, curveSegments: 12 });
  bgeo.translate(0, 0, -0.015);
  const em = sk.emissive ? new THREE.Color(sk.emissive) : new THREE.Color(0);
  const bladeM = new THREE.MeshPhysicalMaterial({ color: sk.blade, metalness: 1, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, emissive: em, emissiveIntensity: sk.emissive ? 0.6 : 0 });
  const blade = new THREE.Mesh(bgeo, bladeM);
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.82, 0.1), new THREE.MeshStandardMaterial({ color: new THREE.Color(sk.blade).multiplyScalar(0.5), metalness: 1, roughness: 0.25 }));
  fuller.position.set(-0.05, -0.86, 0);
  const guardM = new THREE.MeshPhysicalMaterial({ color: sk.guard, metalness: 0.9, roughness: 0.22, clearcoat: 1 });
  const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.44, 6, 16), guardM); guard.rotation.z = Math.PI / 2; guard.position.y = -1.42;
  const handleM = new THREE.MeshPhysicalMaterial({ color: sk.handle, roughness: 0.5, clearcoat: 0.6 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.82, 24), handleM); handle.position.y = -1.93;
  const gripM = new THREE.MeshStandardMaterial({ color: sk.grip, roughness: 0.35, metalness: 0.4, emissive: sk.emissive ? new THREE.Color(sk.grip) : new THREE.Color(0), emissiveIntensity: sk.emissive ? 0.35 : 0 });
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(ringGeo, gripM); r.rotation.x = Math.PI / 2; r.position.y = -1.64 - i * 0.19; g.add(r); }
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), guardM); pom.position.y = -2.4;
  g.add(blade, fuller, guard, handle, pom);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return root;
}
const skinById = id => SKINS.find(s => s.id === id) || SKINS[0];
function knifeTpl(id = S.skin) { if (!tplCache[id]) tplCache[id] = buildKnife(skinById(id)); return tplCache[id]; }
const newKnife = () => knifeTpl().clone();

/* ================= APPLES ================= */
const appleMat = new THREE.MeshPhysicalMaterial({ color: 0xd0101f, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.4 });
const appleIn = new THREE.MeshStandardMaterial({ color: 0xfff3d1, roughness: 0.6 });
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5a3415, roughness: 0.8 });
const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x3fbf3a, roughness: 0.4, clearcoat: 0.5 });
const appleGeo = new THREE.SphereGeometry(0.34, 28, 20);
function buildApple() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(appleGeo, appleMat); body.scale.set(1, 0.92, 1);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.22, 6), stemMat); stem.position.y = 0.36; stem.rotation.z = 0.25;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), leafMat); leaf.scale.set(1.5, 0.35, 0.7); leaf.position.set(0.13, 0.4, 0); leaf.rotation.z = -0.5;
  g.add(body, stem, leaf); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function appleHalf() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14, 0, Math.PI), appleMat));
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), appleIn); cap.rotation.y = Math.PI; g.add(cap);
  return g;
}

/* ================= PARTICLES & DEBRIS ================= */
const parts = [], debris = [];
const dropGeo = new THREE.SphereGeometry(1, 10, 8);
const dropMats = {};
const dropMat = c => dropMats[c] || (dropMats[c] = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.08, clearcoat: 1, emissive: c, emissiveIntensity: 0.15 }));
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0 });
const sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.3);
function spawnJuice(p, col, n, pow = 1, dirY = 0) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat(col)); m.position.copy(p);
    const s = rand(0.04, 0.13) * (pow > 1.2 ? 1.4 : 1); m.scale.setScalar(s);
    const a = dirY < 0 ? rand(-Math.PI * 0.95, -Math.PI * 0.05) : Math.random() * TAU, sp = rand(2, 7) * pow;
    const v = new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp + 2, rand(0.5, 4) * pow);
    scene.add(m); const life = rand(0.5, 1.0); parts.push({ m, v, life, max: life, s, g: 14 });
  }
}
function spawnSparks(p, n) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, sparkMat); m.position.copy(p);
    const a = rand(-Math.PI, 0), sp = rand(4, 10), v = new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 4));
    m.lookAt(p.clone().add(v)); scene.add(m); const life = rand(0.2, 0.45); parts.push({ m, v, life, max: life, s: 1, g: 6 });
  }
}
function addDebris(m, v, w, g = 24) { debris.push({ m, v, w, g }); }
function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt);
    p.m.scale.setScalar(p.s * Math.max(0.01, p.life / p.max));
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.v.y -= d.g * dt; d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    if (d.m.position.y < -16) { scene.remove(d.m); if (d.dispose) d.m.geometry.dispose(); debris.splice(i, 1); }
  }
}

/* ================= LEVELS ================= */
const FRUIT_Y = 2.4, MENU_Y = 0.9;
const LEVELS = [
  { fruit: 'watermelon', knives: 6, pre: 0, apples: 1, mode: 'const', speed: 1.7 },
  { fruit: 'orange', knives: 7, pre: 1, apples: 1, mode: 'const', speed: -2.3 },
  { fruit: 'kiwi', knives: 7, pre: 2, apples: 1, mode: 'sine', speed: 2.6 },
  { fruit: 'lemon', knives: 8, pre: 2, apples: 2, mode: 'reverse', speed: 2.7 },
  { fruit: 'dragon', knives: 9, pre: 1, apples: 1, mode: 'erratic', speed: 3.2, boss: true, R: 2.45 },
  { fruit: 'coconut', knives: 8, pre: 3, apples: 1, mode: 'sine', speed: -3.0 },
  { fruit: 'pomegranate', knives: 9, pre: 3, apples: 2, mode: 'reverse', speed: 3.2 },
  { fruit: 'grapefruit', knives: 9, pre: 4, apples: 1, mode: 'erratic', speed: 3.4 },
  { fruit: 'lime', knives: 10, pre: 3, apples: 2, mode: 'reverse', speed: 3.7 },
  { fruit: 'golden', knives: 11, pre: 2, apples: 2, mode: 'erratic', speed: 4.1, boss: true, R: 2.45 },
];
function speedAt(c, t) {
  const s = c.speed;
  switch (c.mode) {
    case 'sine': return s * (0.3 + 0.95 * Math.sin(t * 1.25));
    case 'reverse': { const P = 2.3, ph = Math.floor(t / P) % 2, k = (t % P) / P; return s * (ph ? -1 : 1) * Math.min(1, k * 4) * (k > 0.85 ? (1 - k) / 0.15 : 1); }
    case 'erratic': return s * (Math.sin(t * 1.7) * 0.75 + Math.sin(t * 0.63 + 1) * 0.6 + Math.sin(t * 3.1) * 0.15);
    default: return s;
  }
}

/* ================= GAME STATE ================= */
const target = new THREE.Group(); scene.add(target);
const G = { state: 'menu', level: 0, cfg: null, fruit: null, stuck: [], apples: [], rot: 0, t: 0, pop: 1, bump: 0, flash: 0, shake: 0,
  waiting: null, flying: null, knivesLeft: 0, score: 0, runCoins: 0, cleared: 0, continued: false, baseY: MENU_Y, baseScale: 0.8 };

function disposeFruit() {
  if (!G.fruit) return;
  G.fruit.grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  G.fruit.faceMat.dispose(); G.fruit.rindMat.dispose(); G.fruit = null;
}
function clearTarget() {
  while (target.children.length) target.remove(target.children[0]);
  disposeFruit(); G.stuck = []; G.apples = [];
  if (G.waiting) scene.remove(G.waiting); if (G.flying) scene.remove(G.flying);
  G.waiting = G.flying = null;
}
function placeFruit(type, R) { G.fruit = buildFruit(type, R); target.add(G.fruit.grp); }
function stickKnife(a) {
  const k = newKnife(), r = G.fruit.R - 0.42;
  k.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); k.rotation.z = a + Math.PI / 2;
  target.add(k); G.stuck.push({ a, m: k });
}
function addApple(a) {
  const m = buildApple(), r = G.fruit.R + 0.3;
  m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); m.rotation.z = a - Math.PI / 2;
  target.add(m); G.apples.push({ a, m, cut: false });
}
function freeAngles(n, minD = 0.55) {
  const out = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 200; k++) { const a = Math.random() * TAU; if (out.every(u => angDist(u, a) > minD)) { out.push(a); break; } }
  return out;
}

function menuScene() {
  clearTarget(); G.state = 'menu'; G.cfg = null;
  placeFruit('watermelon', 2.2); freeAngles(3, 1).forEach(stickKnife); addApple(Math.PI * 0.75);
  G.baseY = MENU_Y; G.baseScale = 0.82; G.pop = 0;
}
function startLevel(i) {
  clearTarget();
  G.level = i; const c = G.cfg = LEVELS[i];
  placeFruit(c.fruit, c.R || 2.2);
  const angs = freeAngles(c.pre + c.apples);
  angs.slice(0, c.pre).forEach(stickKnife); angs.slice(c.pre).forEach(addApple);
  G.knivesLeft = c.knives; G.rot = Math.random() * TAU; G.t = 0; G.pop = 0;
  G.baseY = FRUIT_Y; G.baseScale = 1;
  buildKnifeStack(); updateHUD(); spawnWaiting();
  banner(c.boss ? 'BOSS: ' + FRUITS[c.fruit].name.toUpperCase() : 'LEVEL ' + (i + 1), c.boss);
  G.state = 'play';
}
function spawnWaiting() {
  const k = newKnife(); k.position.set(0, -9, 0); k.userData.ty = -4.3; scene.add(k); G.waiting = k;
}

/* ================= CORE ACTIONS ================= */
function throwKnife() {
  if (G.state !== 'play' || G.flying || !G.waiting) return;
  G.flying = G.waiting; G.waiting = null; G.flying.position.y = Math.max(G.flying.position.y, -4.6);
  G.knivesLeft--; updateKnifeStack(); SFX.throw();
}
function resolveHit(k) {
  const a = angNorm(-Math.PI / 2 - target.rotation.z);
  const contact = new THREE.Vector3(0, target.position.y - G.fruit.R * target.scale.y, 0.4);
  if (G.stuck.some(s => angDist(s.a, a) < 0.2)) return failHit(k, contact);
  scene.remove(k); G.flying = null; stickKnife(a);
  G.bump = 0.16; G.flash = 1; G.shake = Math.max(G.shake, 0.06);
  spawnJuice(contact, FRUITS[G.fruit.type].juice, 14, 1, -1);
  SFX.hit(); vib(12);
  G.score++; addCoins(1); floatText('+1', contact.clone().add(new THREE.Vector3(0.9, 0.2, 0)), '#ffe066');
  G.apples.forEach(ap => { if (!ap.cut && angDist(ap.a, a) < 0.32) sliceApple(ap); });
  updateHUD();
  if (G.knivesLeft <= 0) levelClear(); else spawnWaiting();
}
function sliceApple(ap) {
  ap.cut = true; const wp = new THREE.Vector3(); ap.m.getWorldPosition(wp);
  target.remove(ap.m);
  [-1, 1].forEach(sd => { const h = appleHalf(); h.position.copy(wp); h.rotation.y = sd > 0 ? 0 : Math.PI; scene.add(h);
    addDebris(h, new THREE.Vector3(sd * rand(2, 4), rand(3, 6), rand(1, 3)), new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6))); });
  spawnJuice(wp, 0xfff1c8, 12, 0.9);
  addCoins(5); floatText('+5 🍎', wp, '#ff8aa0'); SFX.apple(); vib(20);
}
function failHit(k, contact) {
  G.flying = null; G.state = 'fail';
  spawnSparks(contact, 18); SFX.clank(); vib([40, 50, 40]);
  G.shake = 0.4; addDebris(k, new THREE.Vector3(rand(-1, 1) > 0 ? 3.5 : -3.5, -3, 3), new THREE.Vector3(0, 0, rand(-1, 1) > 0 ? 14 : -14), 20);
  $('#flash').style.background = '#ff2244'; flashScreen(0.35);
  setTimeout(() => { SFX.lose(); showFail(); }, 900);
}
function burstFruit() {
  const f = G.fruit, col = FRUITS[f.type].juice, n = G.cfg && G.cfg.boss ? 8 : 6;
  target.updateMatrixWorld(true);
  const center = target.position.clone(), rot = target.rotation.z, sc = target.scale.x;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + rand(-.12, .12), a1 = (i + 1) / n * TAU, mid = (a0 + a1) / 2;
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.absarc(0, 0, f.rf, a0, a1, false); sh.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: f.h - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.12, bevelSegments: 3, curveSegments: 24 });
    geo.translate(0, 0, -(f.h - 0.2) / 2); planarUV(geo, f.rf);
    const c = new THREE.Vector3(Math.cos(mid) * f.rf * 0.55, Math.sin(mid) * f.rf * 0.55, 0); geo.translate(-c.x, -c.y, 0);
    const m = new THREE.Mesh(geo, i % 2 ? f.faceMat : f.faceMat); m.castShadow = true;
    const wc = c.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), rot).multiplyScalar(sc);
    m.position.copy(center).add(wc); m.rotation.z = rot; m.scale.setScalar(sc); scene.add(m);
    const dir = wc.clone().normalize();
    const d = { m, v: new THREE.Vector3(dir.x * rand(5, 8), dir.y * rand(5, 8) + 5, rand(2, 6)), w: new THREE.Vector3(rand(-5, 5), rand(-5, 5), rand(-4, 4)), g: 22, dispose: true };
    debris.push(d);
  }
  const keepMats = { face: f.faceMat, rind: f.rindMat };
  G.stuck.forEach(s => { scene.attach(s.m); const dir = s.m.position.clone().sub(center).normalize();
    addDebris(s.m, new THREE.Vector3(dir.x * rand(4, 8), dir.y * rand(4, 8) + 6, rand(1, 5)), new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-10, 10))); });
  G.apples.filter(a => !a.cut).forEach(a => { scene.attach(a.m); addDebris(a.m, new THREE.Vector3(rand(-5, 5), rand(4, 9), rand(1, 4)), new THREE.Vector3(rand(-6, 6), rand(-6, 6), 0)); });
  G.stuck = []; G.apples = [];
  // remove fruit body but keep materials alive while wedges fly
  f.grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); target.remove(f.grp); G.fruit = null;
  setTimeout(() => { keepMats.face.dispose(); keepMats.rind.dispose(); }, 2500);
  spawnJuice(center, col, 60, 1.6);
  G.shake = 0.3; flashScreen(0.5);
}
function levelClear() {
  G.state = 'clear';
  setTimeout(() => {
    const c = G.cfg, bonus = (G.level + 1) * 2 + (c.boss ? 20 : 0);
    burstFruit(); SFX.burst(); SFX.win(); vib([30, 30, 60]);
    G.cleared = G.level + 1;
    addCoins(bonus); floatText((c.boss ? 'BOSS BONUS +' : 'CLEAR +') + bonus, new THREE.Vector3(0, FRUIT_Y, 1), '#7dffb0', true);
    S.bestLevel = Math.max(S.bestLevel, G.cleared); save();
    setTimeout(() => {
      if (G.state !== 'clear') return;
      if (G.level + 1 >= LEVELS.length) runComplete(); else startLevel(G.level + 1);
    }, 1400);
  }, 220);
}
function runComplete() {
  G.state = 'over'; addCoins(100); floatText('ALL CLEAR +100', new THREE.Vector3(0, FRUIT_Y, 1), '#ffe066', true);
  setTimeout(() => endRun(true), 900);
}

/* ================= ECONOMY ================= */
function addCoins(n) {
  S.coins += n; S.totalEarn += n; G.runCoins += n; save();
  const el = $('#hCoins'); el.textContent = S.coins;
  const pill = $('#hCoinPill'); pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
  if (n >= 5) SFX.coin();
}
function startRun() {
  ac(); regen();
  if (S.energy <= 0) { openModal('mNoEnergy'); return; }
  S.energy--; if (S.energy === MAX_ENERGY - 1) S.lastEnergy = Date.now(); S.runs++; save();
  G.score = 0; G.runCoins = 0; G.cleared = 0; G.continued = false;
  closeAll(); $('#menu').classList.remove('on'); $('#hud').classList.add('on');
  startLevel(0);
}
function showFail() {
  $('#fLevel').textContent = G.level + 1; $('#fCoins').textContent = G.runCoins;
  $('#continueBtn').style.display = G.continued ? 'none' : '';
  $('#failMsg').textContent = G.continued ? 'You already used your continue for this run.' : 'Watch a short ad to retry this level for free.';
  openModal('mFail');
}
function endRun(won) {
  closeAll(); G.state = 'over';
  S.bestScore = Math.max(S.bestScore, G.score); save();
  if (G.cleared >= 3) showWheel(() => showResult(won)); else showResult(won);
}
function showResult(won) {
  $('#rTitle').textContent = won ? 'Champion! 👑' : 'Run Over';
  $('#rEmoji').textContent = won ? '🏆' : FRUITS[LEVELS[G.level].fruit].emoji;
  $('#rLevel').textContent = (won ? 10 : G.level + 1) + ' / 10';
  $('#rScore').textContent = G.score; $('#rCoins').textContent = G.runCoins; $('#rBal').textContent = S.coins;
  openModal('mResult');
}
function goHome() { closeAll(); $('#hud').classList.remove('on'); $('#menu').classList.add('on'); menuScene(); refreshMenu(); }

/* Rewarded ad mock. In the Android build this is replaced by AdMob RewardedAd.show() and the reward is granted in onUserEarnedReward. */
function showAd(onReward) {
  const ad = $('#ad'), bar = $('#adBar'), tm = $('#adTime'); const D = 5;
  ad.classList.add('on'); bar.style.transition = 'none'; bar.style.width = '0';
  requestAnimationFrame(() => { bar.style.transition = `width ${D}s linear`; bar.style.width = '100%'; });
  let left = D; tm.textContent = left + 's';
  const iv = setInterval(() => { left--; tm.textContent = left + 's';
    if (left <= 0) { clearInterval(iv); ad.classList.remove('on'); toast('✅ Reward unlocked!'); onReward(); } }, 1000);
}

/* ---------- Prize wheel ---------- */
const WHEEL = [10, 50, 5, 100, 20, 200, 15, 500];
const WCOL = ['#ff5a7a', '#4fc3ff', '#ffd23a', '#7c5cff', '#2ee07a', '#ff8a1a', '#00d1c1', '#ff3df0'];
let wheelRot = 0, wheelPrize = 0, wheelDone = null;
function drawWheel() {
  const c = $('#wheel'), g = c.getContext('2d'), s = c.width, r = s / 2, seg = TAU / WHEEL.length;
  g.clearRect(0, 0, s, s);
  WHEEL.forEach((v, i) => {
    const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg;
    const gr = g.createRadialGradient(r, r, 20, r, r, r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, WCOL[i]); gr.addColorStop(1, WCOL[i]);
    g.fillStyle = gr; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r - 4, a0, a1); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.stroke();
    g.save(); g.translate(r, r); g.rotate(a0 + seg / 2); g.textAlign = 'right'; g.textBaseline = 'middle';
    g.font = `bold ${v >= 100 ? 50 : 56}px "Lilita One", sans-serif`; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6;
    g.strokeText(v, r - 40, 0); g.fillText(v, r - 40, 0); g.restore();
  });
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fillStyle = i % 2 ? '#fff' : '#ffe680'; g.beginPath(); g.arc(r + Math.cos(a) * (r - 14), r + Math.sin(a) * (r - 14), 6, 0, TAU); g.fill(); }
}
function showWheel(done) {
  wheelDone = done; drawWheel(); $('#wheel').style.transform = `rotate(${wheelRot}deg)`;
  $('#wheelMsg').textContent = `You cleared ${G.cleared} levels! Spin for a bonus. Higher levels give better odds.`;
  $('#spinBtn').style.display = ''; $('#spinBtn').disabled = false; $('#wheelX2').style.display = 'none'; $('#wheelClaim').style.display = 'none';
  openModal('mWheel');
}
function spinWheel() {
  $('#spinBtn').disabled = true; ac();
  const boost = 1 + (G.cleared - 3) * 0.35;
  const w = [22, 10 * boost, 25, 5 * boost, 18, 2.5 * boost, 16, 0.8 * boost];
  let r = Math.random() * w.reduce((a, b) => a + b), idx = 0; while (r > w[idx]) { r -= w[idx]; idx++; }
  const seg = 360 / WHEEL.length;
  const start = wheelRot, end = start - (start % 360) + 360 * 6 + (360 - (idx + 0.5) * seg) + rand(-seg * 0.35, seg * 0.35);
  const T = 4500, t0 = performance.now(); let lastSeg = -1;
  (function step(now) {
    const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 4);
    wheelRot = start + (end - start) * e; $('#wheel').style.transform = `rotate(${wheelRot}deg)`;
    const sg = Math.floor(wheelRot / seg); if (sg !== lastSeg) { lastSeg = sg; SFX.tick(); }
    if (k < 1) requestAnimationFrame(step);
    else {
      wheelPrize = WHEEL[idx]; addCoins(wheelPrize); SFX.win(); vib([30, 30, 30]);
      $('#wheelMsg').innerHTML = `You won <b style="color:#ffe066;font-size:22px">${wheelPrize}</b> coins!`;
      $('#spinBtn').style.display = 'none'; $('#wheelX2').style.display = ''; $('#wheelClaim').style.display = '';
    }
  })(t0);
}

/* ---------- Daily reward ---------- */
const DAILY = [20, 30, 40, 60, 80, 100, 250];
const today = () => new Date().toISOString().slice(0, 10);
function dailyState() {
  const t = today(); if (S.daily.last === t) return { ready: false, day: S.daily.streak - 1 };
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const streak = S.daily.last === y ? S.daily.streak % 7 : 0;
  return { ready: true, day: streak };
}
function openDaily() {
  const st = dailyState(), box = $('#days'); box.innerHTML = '';
  DAILY.forEach((v, i) => { const d = document.createElement('div');
    d.className = 'day' + (i === 6 ? ' big' : '') + (i < st.day || (!st.ready && i === st.day) ? ' got' : '') + (st.ready && i === st.day ? ' today' : '');
    d.innerHTML = `Day ${i + 1}<div class="am"><i class="coin sm"></i>${v}</div>`; box.appendChild(d); });
  $('#dailyClaim').disabled = $('#dailyClaim2').disabled = !st.ready;
  $('#dailyClaim').textContent = st.ready ? 'Claim' : 'Come back tomorrow';
  openModal('mDaily');
}
function claimDaily(mult) {
  const st = dailyState(); if (!st.ready) return;
  const v = DAILY[st.day] * mult; S.daily = { last: today(), streak: st.day + 1 };
  S.coins += v; S.totalEarn += v; save(); SFX.coin(); toast(`+${v} coins!`); closeAll(); refreshMenu();
}

/* ---------- Shop ---------- */
let thumbs = null;
function makeThumbs() {
  if (thumbs) return thumbs;
  thumbs = {};
  const sc = new THREE.Scene(); sc.environment = scene.environment;
  sc.add(new THREE.HemisphereLight(0xffffff, 0x334488, 0.8));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(3, 4, 6); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 6.2); cam.lookAt(0, 0, 0);
  renderer.setSize(220, 220, false);
  SKINS.forEach(sk => {
    const wrap = new THREE.Group(), k = knifeTpl(sk.id).clone(); k.position.y = 1.2; wrap.add(k); wrap.rotation.z = -0.75; sc.add(wrap);
    renderer.render(sc, cam); thumbs[sk.id] = canvas.toDataURL('image/png'); sc.remove(wrap);
  });
  resize(); renderer.render(scene, camera);
  return thumbs;
}
function openShop() {
  const th = makeThumbs(), grid = $('#shopGrid'); grid.innerHTML = ''; $('#shopCoins').textContent = S.coins;
  SKINS.forEach(sk => {
    const own = S.owned.includes(sk.id), eq = S.skin === sk.id, d = document.createElement('div');
    d.className = 'skin' + (eq ? ' eq' : '') + (own ? '' : ' locked');
    d.innerHTML = `<img src="${th[sk.id]}"><div class="nm">${sk.name}</div><div class="pr">${eq ? '✅ Equipped' : own ? 'Tap to equip' : `<i class="coin sm"></i>${sk.price}`}</div>`;
    d.onclick = () => {
      if (own) { S.skin = sk.id; save(); SFX.ui(); }
      else if (S.coins >= sk.price) { S.coins -= sk.price; S.owned.push(sk.id); S.skin = sk.id; save(); SFX.coin(); toast(`Unlocked ${sk.name}!`); }
      else { toast(`Need ${sk.price - S.coins} more coins`); return; }
      menuScene(); openShop(); refreshMenu();
    };
    grid.appendChild(d);
  });
  openModal('mShop');
}

/* ================= UI HELPERS ================= */
function openModal(id) { $('#' + id).classList.add('on'); }
function closeAll() { document.querySelectorAll('.modal.on').forEach(m => m.classList.remove('on')); }
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800); }
function flashScreen(o) { const f = $('#flash'); f.style.transition = 'none'; f.style.opacity = o; requestAnimationFrame(() => { f.style.transition = 'opacity .4s'; f.style.opacity = 0; setTimeout(() => f.style.background = '#fff', 400); }); }
function banner(t, boss) { const b = $('#banner'); b.textContent = t; b.className = boss ? 'boss' : ''; void b.offsetWidth; b.classList.add('show'); }
function floatText(t, wp, col, big) {
  const v = wp.clone().project(camera), r = canvas.getBoundingClientRect(), app = $('#app').getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'float'; el.textContent = t; el.style.color = col;
  if (big) el.style.fontSize = '34px';
  el.style.left = (r.left - app.left + (v.x + 1) / 2 * r.width) + 'px'; el.style.top = (r.top - app.top + (1 - v.y) / 2 * r.height) + 'px';
  $('#app').appendChild(el); setTimeout(() => el.remove(), 950);
}
const KSVG = `<svg viewBox="0 0 16 34"><path d="M8 0 L12 9 L12 19 L4 19 L4 8 Q5 3 8 0Z" fill="#e8f1f8"/><path d="M8 2 L8 19 L4 19 L4 8 Q5 4 8 2Z" fill="#b9cad8"/><rect x="2" y="19" width="12" height="3" rx="1.5" fill="#f2b632"/><rect x="5.5" y="22" width="5" height="10" rx="2" fill="#c96b1e"/><circle cx="8" cy="32.5" r="1.6" fill="#f2b632"/></svg>`;
function buildKnifeStack() { $('#knifeStack').innerHTML = KSVG.repeat(G.cfg.knives); updateKnifeStack(); }
function updateKnifeStack() { const used = G.cfg.knives - G.knivesLeft; [...$('#knifeStack').children].forEach((el, i) => el.classList.toggle('used', i < used)); }
function updateHUD() {
  $('#hCoins').textContent = S.coins; $('#hLevel').textContent = 'LEVEL ' + (G.level + 1); $('#hScore').textContent = 'Score ' + G.score;
  $('#dots').innerHTML = LEVELS.map((l, i) => `<i class="${l.boss ? 'boss ' : ''}${i < G.level ? 'done' : i === G.level ? 'cur' : ''}"></i>`).join('');
}
const fmt = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function refreshMenu() {
  regen();
  $('#mEnergy').textContent = S.energy + '/' + MAX_ENERGY; $('#mCoins').textContent = S.coins;
  const left = REGEN_MS - (Date.now() - S.lastEnergy), tt = S.energy < MAX_ENERGY ? '+1 in ' + fmt(left) : 'Full';
  $('#mTimer').textContent = tt; $('#neTimer').textContent = S.energy < MAX_ENERGY ? 'Next free ⚡ ' + tt.replace('+1 ', '') : '';
  $('#chest').classList.toggle('ready', dailyState().ready);
  $('#tgSound .sw').classList.toggle('on', S.sound); $('#tgVib .sw').classList.toggle('on', S.vib);
}
const NAMES = ['Al***', 'Sa***', 'Ha***', 'Ay***', 'Zai***', 'Bi***', 'Us***', 'Fa***', 'Ma***', 'Ra***'];
function tickerMsg() { const n = NAMES[Math.random() * NAMES.length | 0], v = [50, 100, 200, 500, 20][Math.random() * 5 | 0];
  const m = [`${n} won ${v} coins on the Prize Wheel!`, `${n} beat the Golden Melon boss 👑`, `${n} opened the daily chest and got ${v} coins`][Math.random() * 3 | 0];
  $('#tickerText').textContent = m; }

/* ================= EVENTS ================= */
const on = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); SFX.ui(); fn(e); });
on('#startBtn', startRun);
on('#shopBtn', openShop);
on('#adEnergyBtn', () => showAd(() => { S.energy += 3; save(); refreshMenu(); }));
on('#energyBox', () => showAd(() => { S.energy += 3; save(); refreshMenu(); }));
on('#chestBox', openDaily);
on('#rulesBtn', () => openModal('mRules'));
on('#statsBtn', () => { $('#stBest').textContent = S.bestLevel + ' / 10'; $('#stScore').textContent = S.bestScore; $('#stEarn').textContent = S.totalEarn; $('#stRuns').textContent = S.runs; openModal('mStats'); });
on('#tgSound', () => { S.sound = !S.sound; save(); refreshMenu(); });
on('#tgVib', () => { S.vib = !S.vib; save(); refreshMenu(); vib(30); });
on('#dailyClaim', () => claimDaily(1));
on('#dailyClaim2', () => showAd(() => claimDaily(2)));
on('#neAd', () => { closeAll(); showAd(() => { S.energy += 3; save(); refreshMenu(); }); });
on('#pauseBtn', () => { if (G.state === 'play') { G.state = 'pause'; openModal('mPause'); } });
on('#resumeBtn', () => { closeAll(); G.state = 'play'; });
on('#quitBtn', () => { closeAll(); G.state = 'over'; endRun(false); });
on('#continueBtn', () => { closeAll(); showAd(() => { G.continued = true; startLevel(G.level); }); });
on('#giveUpBtn', () => endRun(false));
on('#spinBtn', spinWheel);
on('#wheelX2', () => { closeAll(); showAd(() => { addCoins(wheelPrize); toast(`+${wheelPrize} bonus coins!`); wheelDone && wheelDone(); }); });
on('#wheelClaim', () => { closeAll(); wheelDone && wheelDone(); });
on('#againBtn', () => { closeAll(); startRun(); });
on('#homeBtn', goHome);
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { SFX.ui(); closeAll(); refreshMenu(); }));
canvas.addEventListener('pointerdown', e => { e.preventDefault(); ac(); throwKnife(); });
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); throwKnife(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') { G.state = 'pause'; openModal('mPause'); } });

/* ================= LOOP ================= */
const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
let last = performance.now(), menuTick = 0;
function update(dt) {
  if (G.state === 'pause') return;
  G.t += dt;
  // rotation
  if (G.state === 'menu') G.rot += 0.7 * dt;
  else if (G.cfg && (G.state === 'play' || G.state === 'fail')) G.rot += speedAt(G.cfg, G.t) * dt;
  target.rotation.z = G.rot;
  // pop-in, bump, flash
  G.pop = Math.min(1, G.pop + dt * 2.2);
  target.scale.setScalar(G.baseScale * Math.max(0.01, easeOutBack(G.pop)));
  G.bump *= Math.pow(0.0005, dt);
  target.position.y = G.baseY + G.bump + (G.state === 'menu' ? Math.sin(G.t * 1.6) * 0.12 : 0);
  target.rotation.x = G.state === 'menu' ? Math.sin(G.t * 0.8) * 0.12 : G.bump * 0.6;
  G.flash *= Math.pow(0.002, dt); if (G.fruit) G.fruit.faceMat.emissiveIntensity = G.flash * 0.35;
  // waiting knife slides in & idles
  if (G.waiting) { const k = G.waiting; k.position.y += (k.userData.ty - k.position.y) * Math.min(1, dt * 16); k.rotation.y = Math.sin(G.t * 2) * 0.15; }
  // flying knife
  if (G.flying && G.fruit) {
    const k = G.flying; k.position.y += 46 * dt; k.rotation.y *= 0.8;
    const hitY = target.position.y - G.fruit.R * target.scale.y + 0.42;
    if (k.position.y >= hitY) { k.position.y = hitY; resolveHit(k); }
  }
  updateFx(dt);
  // camera shake
  G.shake *= Math.pow(0.004, dt);
  camera.position.x = (Math.random() - 0.5) * G.shake; camera.position.y = CAM_Y + (Math.random() - 0.5) * G.shake;
  // menu timers
  if ((menuTick += dt) > 1) { menuTick = 0; if (G.state === 'menu' || $('#mNoEnergy').classList.contains('on')) refreshMenu(); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  update(dt); renderer.render(scene, camera);
}

/* ================= BOOT ================= */
resize(); menuScene(); refreshMenu(); tickerMsg(); setInterval(tickerMsg, 9000);
requestAnimationFrame(loop);
const ld = $('#loading'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 450);
// expose for debugging
window.__FK = { G, S, startLevel, throwKnife };
})();
