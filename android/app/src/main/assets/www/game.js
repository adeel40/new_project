/* Fruit King — Three.js r149 knife-hit game.
 * Runs in any browser and inside the Android WebView shell (window.AndroidBridge provides ads, billing, haptics).
 */
(() => {
'use strict';
const TAU = Math.PI * 2;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angNorm = a => ((a % TAU) + TAU) % TAU;
const angDist = (a, b) => { const d = angNorm(a - b); return Math.min(d, TAU - d); };
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayNum = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5);
const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const fmtN = n => n >= 10000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'K' : String(n);

/* ================= SAVE ================= */
const SAVE_KEY = 'fruitking_save_v2';
const MAX_HEARTS = 5, HEART_MS = 15 * 60 * 1000;
const DEF = () => ({ coins: 150, gems: 10, hearts: MAX_HEARTS, lastHeart: Date.now(), level: 0, stars: {}, keys: 0,
  power: { slow: 2, shield: 2, aim: 2 }, skin: 'classic', owned: ['classic'], noAds: false, vip: false, iap: {},
  daily: { last: '', streak: 0 }, spin: { day: '', free: 1, ads: 0 }, adFree: { day: '', coins: 0, gems: 0 },
  mis: { day: '', list: [], bonus: false }, chal: { day: '', done: false, best: 0 }, bestEndless: 0,
  stats: { hits: 0, apples: 0, levels: 0, bosses: 0, ads: 0, runs: 0, earned: 0 },
  sound: true, music: true, vib: true, gfx: 'high', tut: false, interCount: 0 });
let S;
try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); S = Object.assign(DEF(), raw || {}); } catch (e) { S = DEF(); }
['power', 'stats', 'spin', 'adFree', 'mis', 'chal', 'daily'].forEach(k => S[k] = Object.assign(DEF()[k], S[k] || {}));
const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} };
function regenHearts() {
  if (S.hearts >= MAX_HEARTS) { S.lastHeart = Date.now(); return; }
  const n = Math.floor((Date.now() - S.lastHeart) / HEART_MS);
  if (n > 0) { S.hearts = Math.min(MAX_HEARTS, S.hearts + n); S.lastHeart += n * HEART_MS; save(); }
}
const coinMult = () => S.vip ? 2 : 1;

/* ================= NATIVE BRIDGE ================= */
const NB = window.AndroidBridge || null;
const IS_NATIVE = !!(NB && NB.isNative && NB.isNative());
let adSeq = 0, lastInter = 0; const adCbs = {};
window.onNativeReward = (id, ok) => { const cb = adCbs[id]; delete adCbs[id]; Music.resume(); if (ok) { S.stats.ads++; track('ads'); save(); cb && cb(); } else toast('Video not ready yet. Try again in a moment.'); };
window.onNativeInterstitialClosed = () => Music.resume();
const PRICES = {};
window.onNativePrices = json => { try { Object.assign(PRICES, JSON.parse(json)); if ($('#mStore').classList.contains('on')) renderStore(); } catch (e) {} };
window.onNativePurchase = (sku, ok, reason) => {
  if (!ok) { if (reason === 'unavailable') toast('Store not available right now'); return; }
  grantIAP(sku, reason === 'restored');
};
window.fkInsets = (t, b) => { document.documentElement.style.setProperty('--sat', t + 'px'); document.documentElement.style.setProperty('--sab', b + 'px'); };
window.fkPause = () => { if (G.state === 'play') pauseGame(); Music.stop(); };
window.fkBack = () => {
  const open = $$('.modal.on');
  if ($('#ad').classList.contains('on')) return true;
  if (open.length) { const m = open[open.length - 1]; if (m.querySelector('[data-close]')) { closeModal(m.id); return true; } if (m.id === 'mPause') { resumeGame(); return true; } return true; }
  if (G.state === 'play') { pauseGame(); return true; }
  if ($('#map').classList.contains('on')) { showHome(); return true; }
  return false;
};

const Ads = {
  rewarded(cb) {
    if (IS_NATIVE) { const id = 'r' + (++adSeq); adCbs[id] = cb; Music.pause(); NB.showRewarded(id); }
    else mockAd('Rewarded Video', () => { S.stats.ads++; track('ads'); save(); cb(); });
  },
  maybeInterstitial() {
    if (S.noAds || S.vip || S.level < 5) return;
    S.interCount++; save();
    if (S.interCount % 3 !== 0 || Date.now() - lastInter < 90000) return;
    lastInter = Date.now();
    if (IS_NATIVE) { Music.pause(); NB.showInterstitial(); }
  },
  banner(v) {
    const show = v && !S.noAds && !S.vip && IS_NATIVE;
    document.documentElement.style.setProperty('--banner', show ? '60px' : '0px');
    if (IS_NATIVE) NB.setBanner(show);
  }
};
function mockAd(head, done) {
  const ad = $('#ad'), bar = $('#adBar'), tm = $('#adTime'), D = 4;
  $('#adHead').textContent = head; ad.classList.add('on'); bar.style.transition = 'none'; bar.style.width = '0';
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transition = `width ${D}s linear`; bar.style.width = '100%'; }));
  let left = D; tm.textContent = left + 's';
  const iv = setInterval(() => { left--; tm.textContent = left + 's'; if (left <= 0) { clearInterval(iv); ad.classList.remove('on'); done(); } }, 1000);
}
const vib = ms => { if (!S.vib) return; try { if (IS_NATIVE) NB.vibrate(Array.isArray(ms) ? ms[0] : ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

/* ================= AUDIO ================= */
let AC = null, master = null;
function ac() {
  if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function voice({ f = 440, f2 = null, d = 0.1, type = 'sine', v = 0.2, noise = false, at = 0, q = 0.8, dest = null }) {
  try {
    const a = ac(), t = Math.max(a.currentTime, at || a.currentTime), g = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let src;
    if (noise) {
      const b = a.createBuffer(1, Math.max(1, a.sampleRate * d | 0), a.sampleRate), dd = b.getChannelData(0);
      for (let i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
      src = a.createBufferSource(); src.buffer = b;
      const fl = a.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; src.connect(fl); fl.connect(g);
    } else {
      src = a.createOscillator(); src.type = type; src.frequency.setValueAtTime(f, t);
      if (f2) src.frequency.exponentialRampToValueAtTime(f2, t + d); src.connect(g);
    }
    g.connect(dest || master); src.start(t); src.stop(t + d + 0.05);
  } catch (e) {}
}
const sfx = o => { if (S.sound) voice(o); };
const SFX = {
  throw: () => sfx({ f: 2400, d: 0.08, noise: true, v: 0.13 }),
  hit: () => { sfx({ f: 800, d: 0.11, noise: true, v: 0.45, q: 1.2 }); sfx({ f: 220, f2: 70, d: 0.15, type: 'triangle', v: 0.4 }); },
  clank: () => { sfx({ f: 2600, f2: 1900, d: 0.4, type: 'square', v: 0.06 }); sfx({ f: 3400, f2: 3000, d: 0.35, type: 'triangle', v: 0.1 }); sfx({ f: 4500, d: 0.12, noise: true, v: 0.25 }); },
  apple: () => { sfx({ f: 900, f2: 1800, d: 0.15, v: 0.2 }); sfx({ f: 1600, d: 0.08, noise: true, v: 0.2 }); },
  key: () => [1046, 1318, 1568].forEach((f, i) => sfx({ f, d: 0.15, type: 'triangle', v: 0.15, at: AC ? AC.currentTime + i * 0.06 : 0 })),
  gem: () => [1568, 2093, 2637].forEach((f, i) => sfx({ f, d: 0.2, type: 'sine', v: 0.15, at: AC ? AC.currentTime + i * 0.05 : 0 })),
  burst: () => { sfx({ f: 500, d: 0.5, noise: true, v: 0.5, q: 0.5 }); sfx({ f: 140, f2: 40, d: 0.45, type: 'sine', v: 0.45 }); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => sfx({ f, d: 0.22, type: 'triangle', v: 0.18, at: AC ? AC.currentTime + i * 0.09 : 0 })),
  fanfare: () => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => sfx({ f, d: 0.25, type: 'square', v: 0.06, at: AC ? AC.currentTime + i * 0.11 : 0 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => sfx({ f, d: 0.25, type: 'sawtooth', v: 0.05, at: AC ? AC.currentTime + i * 0.12 : 0 })),
  coin: () => { sfx({ f: 1320, d: 0.06, type: 'square', v: 0.05 }); sfx({ f: 1980, d: 0.12, type: 'square', v: 0.05, at: AC ? AC.currentTime + 0.05 : 0 }); },
  tick: () => sfx({ f: 1200, d: 0.03, type: 'square', v: 0.04 }),
  ui: () => sfx({ f: 660, f2: 990, d: 0.07, type: 'triangle', v: 0.12 }),
  combo: n => sfx({ f: 600 + n * 90, d: 0.12, type: 'triangle', v: 0.14 }),
  power: () => sfx({ f: 300, f2: 1200, d: 0.3, type: 'sine', v: 0.2 }),
};
/* Procedural background music: I–V–vi–IV arpeggio + bass, scheduled ahead of time. */
const Music = {
  timer: null, step: 0, next: 0, gain: null, paused: false,
  start() {
    if (!S.music || this.timer || !AC) return;
    if (!this.gain) { this.gain = AC.createGain(); this.gain.connect(master); }
    this.gain.gain.value = 0.55; this.next = AC.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 50);
  },
  stop() { clearInterval(this.timer); this.timer = null; },
  pause() { this.paused = true; if (this.gain) this.gain.gain.value = 0; },
  resume() { this.paused = false; if (this.gain) this.gain.gain.value = 0.55; },
  tick() {
    const a = AC, sp = 0.19;
    while (this.next < a.currentTime + 0.3) { this.play(this.step, this.next); this.next += sp; this.step++; }
  },
  play(s, t) {
    if (this.paused) return;
    const prog = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], ch = prog[Math.floor(s / 16) % 4], base = 261.63;
    const hz = n => base * Math.pow(2, n / 12);
    const pat = [0, 1, 2, 1, 0, 2, 1, 2];
    voice({ f: hz(ch[pat[s % 8]] + (s % 16 >= 8 ? 12 : 0)), d: 0.22, type: 'triangle', v: 0.035, at: t, dest: this.gain });
    if (s % 4 === 0) voice({ f: hz(ch[0] - 24), d: 0.45, type: 'sine', v: 0.09, at: t, dest: this.gain });
    if (s % 2 === 1) voice({ f: 7000, d: 0.04, noise: true, v: 0.012, at: t, dest: this.gain });
    if (s % 8 === 4) voice({ f: 180, d: 0.08, noise: true, v: 0.03, at: t, dest: this.gain });
  }
};

/* ================= THREE SETUP ================= */
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
function applyGfx() {
  const hi = S.gfx !== 'low';
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : 1.25));
  renderer.shadowMap.enabled = hi; key.castShadow = hi; shadowPlane.visible = hi;
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); });
  resize();
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const CAM_Y = -0.3;

function makeEnv() {
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 32, 16), top = new THREE.Color('#c4d0ff'), bot = new THREE.Color('#1b2660'), cols = [], p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const c = bot.clone().lerp(top, (p.getY(i) / 10 + 1) / 2); cols.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  es.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  [[0, 7, 5, 8, 3, 5], [-7, 2, 3, 2, 6, 3], [7, -1, 2, 2, 5, 2.5], [0, -6, 6, 10, 1, 1.2]].forEach(([x, y, z, w, h, k]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.95), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
  });
  const t = pm.fromScene(es, 0.02).texture; pm.dispose(); return t;
}
scene.environment = makeEnv();
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x2a3a78, 0.4));
const key = new THREE.DirectionalLight(0xfff4e6, 1.15);
key.position.set(4, 7, 11); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 9, bottom: -9, near: 1, far: 30 });
key.shadow.bias = -0.0005; key.shadow.radius = 5; scene.add(key);
const rim = new THREE.DirectionalLight(0x9fc0ff, 1.1); rim.position.set(-6, 5, -4); scene.add(rim);
const fillL = new THREE.PointLight(0xffb38a, 0.5, 30); fillL.position.set(-5, -3, 6); scene.add(fillL);
const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.22 }));
shadowPlane.position.z = -1.6; shadowPlane.receiveShadow = true; scene.add(shadowPlane);

function resize() {
  const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max(15 / (2 * t), 7.4 / (2 * t * camera.aspect));
  camera.position.set(0, CAM_Y, d); camera.lookAt(0, CAM_Y, 0); camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

/* ================= PROCEDURAL FRUIT TEXTURES ================= */
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
const C = s => s / 2;
const ring = (g, s, rf, col) => { g.fillStyle = col; g.beginPath(); g.arc(C(s), C(s), C(s) * rf, 0, TAU); g.fill(); };
function radial(g, s, rf, cols) { const r = C(s) * rf, gr = g.createRadialGradient(C(s), C(s), 0, C(s), C(s), r); cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c)); g.fillStyle = gr; g.beginPath(); g.arc(C(s), C(s), r, 0, TAU); g.fill(); }
function seeds(g, s, rf, n, col, lw, sw, off = 0, jit = 0) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + off + rand(-jit, jit), rr = C(s) * rf * (1 + rand(-jit, jit));
    g.save(); g.translate(C(s) + Math.cos(a) * rr, C(s) + Math.sin(a) * rr); g.rotate(a);
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * lw / 2, s * sw / 2, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-s * lw * 0.1, -s * sw * 0.15, s * lw * 0.15, s * sw * 0.13, 0, 0, TAU); g.fill(); g.restore();
  }
}
function speck(g, s, rf, n, col, sz = 0.004, r0 = 0) {
  g.fillStyle = col;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = (r0 + Math.sqrt(Math.random()) * (1 - r0)) * C(s) * rf; g.beginPath(); g.arc(C(s) + Math.cos(a) * r, C(s) + Math.sin(a) * r, s * sz * rand(0.5, 1.4), 0, TAU); g.fill(); }
}
function fibers(g, s, r0, r1, n, col, w) {
  g.strokeStyle = col; g.lineWidth = s * w;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU; g.beginPath(); g.moveTo(C(s) + Math.cos(a) * C(s) * r0, C(s) + Math.sin(a) * C(s) * r0); g.lineTo(C(s) + Math.cos(a + rand(-.05, .05)) * C(s) * r1, C(s) + Math.sin(a + rand(-.05, .05)) * C(s) * r1); g.stroke(); }
}
function citrus(g, s, peel, pith, flesh, seg, n = 10) {
  ring(g, s, 1, peel); ring(g, s, 0.94, pith); radial(g, s, 0.885, flesh);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + 1) / n * TAU;
    g.save(); g.beginPath(); g.moveTo(C(s), C(s)); g.arc(C(s), C(s), C(s) * 0.87, a0 + 0.03, a1 - 0.03); g.closePath(); g.clip();
    for (let k = 0; k < 90; k++) { const a = a0 + Math.random() * (a1 - a0), r = rand(0.12, 0.86) * C(s); g.fillStyle = `rgba(255,255,255,${rand(0.06, 0.22)})`; g.beginPath(); g.ellipse(C(s) + Math.cos(a) * r, C(s) + Math.sin(a) * r, s * 0.02, s * 0.006, a, 0, TAU); g.fill(); }
    g.restore();
  }
  g.strokeStyle = seg; g.lineWidth = s * 0.012;
  for (let i = 0; i < n; i++) { const a = i / n * TAU; g.beginPath(); g.moveTo(C(s), C(s)); g.lineTo(C(s) + Math.cos(a) * C(s) * 0.885, C(s) + Math.sin(a) * C(s) * 0.885); g.stroke(); }
  ring(g, s, 0.1, seg); seeds(g, s, 0.3, 3, '#f6edc4', 0.05, 0.025, 0.3, 0.3);
}
function gloss(g, s) { const gr = g.createRadialGradient(s * 0.35, s * 0.3, 0, s * 0.35, s * 0.3, s * 0.45); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(C(s), C(s), C(s) * 0.9, 0, TAU); g.fill(); }
function melon(g, s, rind, white, flesh, seed, extra) { ring(g, s, 1, rind); ring(g, s, 0.955, white); radial(g, s, 0.915, flesh); speck(g, s, 0.88, 400, 'rgba(255,255,255,0.12)', 0.005); if (extra) extra(g, s); seeds(g, s, 0.58, 16, seed, 0.05, 0.024, 0, 0.04); seeds(g, s, 0.34, 9, seed, 0.045, 0.022, 0.3, 0.06); gloss(g, s); }
function blobs(g, s, n, rf, r, cols) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * C(s) * rf, x = C(s) + Math.cos(a) * d, y = C(s) + Math.sin(a) * d, rr = s * r * rand(0.8, 1.2); const gr = g.createRadialGradient(x - rr * .3, y - rr * .3, 0, x, y, rr); gr.addColorStop(0, cols[0]); gr.addColorStop(0.5, cols[1]); gr.addColorStop(1, cols[2]); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill(); } }

const FRUITS = {
  watermelon: { name: 'Watermelon', em: '🍉', rind: '#1f8a3a', rind2: '#0d4f1e', stripes: 22, juice: 0xff2d4a, face: (g, s) => melon(g, s, '#2b9a44', '#e9f7c9', ['#e3001f', '#ff2b45', '#ff5a62', '#ff8f82'], '#2a120c') },
  orange: { name: 'Orange', em: '🍊', rind: '#ff8a00', juice: 0xff9a1a, dimple: true, face: (g, s) => { citrus(g, s, '#ff8400', '#fff1d6', ['#ffd08a', '#ffa22e', '#ff8a00'], 'rgba(255,248,230,.9)'); gloss(g, s); } },
  lemon: { name: 'Lemon', em: '🍋', rind: '#ffd51a', juice: 0xfff04a, dimple: true, face: (g, s) => { citrus(g, s, '#ffd000', '#fffbe0', ['#fff7a8', '#ffe94a', '#ffd51a'], 'rgba(255,255,235,.95)'); gloss(g, s); } },
  lime: { name: 'Lime', em: '🍈', rind: '#3aa52a', juice: 0xb6f05a, dimple: true, face: (g, s) => { citrus(g, s, '#2e9a22', '#eefad0', ['#d8f59a', '#a9e04a', '#7cc72a'], 'rgba(245,255,225,.95)'); gloss(g, s); } },
  grapefruit: { name: 'Grapefruit', em: '🍑', rind: '#ff7a45', juice: 0xff5a5a, dimple: true, face: (g, s) => { citrus(g, s, '#ff7a3d', '#ffe6d6', ['#ff9e9e', '#ff6b6b', '#f2474f'], 'rgba(255,235,225,.95)', 12); gloss(g, s); } },
  bloodorange: { name: 'Blood Orange', em: '🩸', rind: '#e2561c', juice: 0xb3001b, dimple: true, face: (g, s) => { citrus(g, s, '#d9481a', '#ffe0cc', ['#ff4d4d', '#c4122f', '#7a0018'], 'rgba(255,220,210,.85)'); gloss(g, s); } },
  kiwi: { name: 'Kiwi', em: '🥝', rind: '#7a5a2c', juice: 0x9bd13a, fuzz: true, face(g, s) {
    ring(g, s, 1, '#6e4f25'); radial(g, s, 0.95, ['#fbfde0', '#cdeb6a', '#8ccb2c', '#5f9e1c']); fibers(g, s, 0.2, 0.92, 220, 'rgba(255,255,230,0.22)', 0.003);
    g.fillStyle = '#f7f8d8'; g.beginPath(); g.ellipse(C(s), C(s), s * 0.1, s * 0.075, 0, 0, TAU); g.fill();
    for (let i = 0; i < 80; i++) { const a = i / 80 * TAU + rand(-.03, .03), r = rand(0.22, 0.36) * C(s); g.save(); g.translate(C(s) + Math.cos(a) * r, C(s) + Math.sin(a) * r); g.rotate(a); g.fillStyle = '#111'; g.beginPath(); g.ellipse(0, 0, s * 0.012, s * 0.0055, 0, 0, TAU); g.fill(); g.restore(); }
    gloss(g, s); } },
  dragon: { name: 'Dragon Fruit', em: '🐉', rind: '#e2186a', rind2: '#7ac143', stripes: 10, juice: 0xff4f9a, face(g, s) { ring(g, s, 1, '#d81b60'); ring(g, s, 0.955, '#ff6fa3'); radial(g, s, 0.925, ['#ffffff', '#fbf5f3', '#f3e4e6']); speck(g, s, 0.9, 900, '#141414', 0.0045); gloss(g, s); } },
  coconut: { name: 'Coconut', em: '🥥', rind: '#5a3a1e', juice: 0xfffaf0, fuzz: true, face(g, s) {
    ring(g, s, 1, '#4a2c14'); fibers(g, s, 0.88, 1, 900, 'rgba(140,95,50,0.6)', 0.002); ring(g, s, 0.885, '#fffdf6'); radial(g, s, 0.85, ['#ebe4d4', '#f7f2e8', '#fffdf8']);
    g.strokeStyle = 'rgba(200,190,170,0.4)'; g.lineWidth = s * 0.006; g.beginPath(); g.arc(C(s), C(s), s * 0.22, 0, TAU); g.stroke(); gloss(g, s); } },
  pomegranate: { name: 'Pomegranate', em: '❤️', rind: '#a3122a', juice: 0xd6002a, face(g, s) {
    ring(g, s, 1, '#9e1b2e'); ring(g, s, 0.93, '#f5d6b8'); radial(g, s, 0.9, ['#f7dcc4', '#f2cfae']); blobs(g, s, 260, 0.82, 0.023, ['#ff8aa0', '#e0102f', '#7a0016']);
    g.strokeStyle = 'rgba(250,225,200,.9)'; g.lineWidth = s * 0.01;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; g.beginPath(); g.moveTo(C(s), C(s)); g.quadraticCurveTo(C(s) + Math.cos(a + .3) * s * .2, C(s) + Math.sin(a + .3) * s * .2, C(s) + Math.cos(a) * s * .44, C(s) + Math.sin(a) * s * .44); g.stroke(); }
    gloss(g, s); } },
  banana: { name: 'Banana', em: '🍌', rind: '#f5d33a', juice: 0xfff3b0, face(g, s) {
    ring(g, s, 1, '#f2cf3a'); ring(g, s, 0.93, '#fff5d2'); radial(g, s, 0.9, ['#f4e3a0', '#fff1c0', '#fff6d8']); fibers(g, s, 0.1, 0.85, 120, 'rgba(220,190,110,0.25)', 0.003);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU - Math.PI / 2; g.fillStyle = '#7a5a2c'; g.beginPath(); g.arc(C(s) + Math.cos(a) * s * .05, C(s) + Math.sin(a) * s * .05, s * .014, 0, TAU); g.fill(); }
    gloss(g, s); } },
  apple: { name: 'Apple', em: '🍏', rind: '#c8102e', juice: 0xfff1c8, face(g, s) {
    ring(g, s, 1, '#c8102e'); ring(g, s, 0.965, '#fff7dc'); radial(g, s, 0.95, ['#fff1c4', '#fff8df', '#fffbe9']);
    g.strokeStyle = 'rgba(210,180,110,.55)'; g.lineWidth = s * 0.006; g.beginPath();
    for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = (i % 2 ? 0.08 : 0.22) * s; g.lineTo(C(s) + Math.cos(a) * r, C(s) + Math.sin(a) * r); } g.stroke();
    seeds(g, s, 0.22, 5, '#5a2e10', 0.045, 0.025, -Math.PI / 2); gloss(g, s); } },
  strawberry: { name: 'Strawberry', em: '🍓', rind: '#d6002a', juice: 0xff2d55, face(g, s) {
    radial(g, s, 1, ['#ffffff', '#ffd6de', '#ff5c7a', '#e0002a', '#c4001f']); fibers(g, s, 0.15, 0.85, 90, 'rgba(255,255,255,0.35)', 0.004);
    speck(g, s, 0.95, 80, '#ffe680', 0.006, 0.85); gloss(g, s); } },
  mango: { name: 'Mango', em: '🥭', rind: '#6aa82c', juice: 0xffb300, face(g, s) {
    ring(g, s, 1, '#e0562a'); ring(g, s, 0.96, '#ffcf3a'); radial(g, s, 0.93, ['#ff9d00', '#ffb627', '#ffd25e']); fibers(g, s, 0.3, 0.9, 160, 'rgba(255,240,180,0.25)', 0.003);
    g.fillStyle = '#f2e0a6'; g.beginPath(); g.ellipse(C(s), C(s), s * .16, s * .26, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,150,80,.5)'; g.lineWidth = s * .006; g.stroke(); gloss(g, s); } },
  papaya: { name: 'Papaya', em: '🧡', rind: '#7bb23a', juice: 0xff8a3d, face(g, s) {
    ring(g, s, 1, '#79a83a'); ring(g, s, 0.955, '#ffb347'); radial(g, s, 0.93, ['#ff6a2a', '#ff8442', '#ffa055']);
    radial(g, s, 0.36, ['#5a1e0a', '#a8461e', '#ff7b3a']); blobs(g, s, 70, 0.32, 0.022, ['#777', '#222', '#000']); gloss(g, s); } },
  passion: { name: 'Passion Fruit', em: '💜', rind: '#4b1e4f', juice: 0xffb81c, face(g, s) {
    ring(g, s, 1, '#4b1e4f'); ring(g, s, 0.9, '#f6f0d8'); radial(g, s, 0.8, ['#ff9a00', '#ffb81c', '#ffcf4a']);
    blobs(g, s, 120, 0.74, 0.03, ['#ffe680', '#ffb81c', '#d97a00']); speck(g, s, 0.72, 120, '#1a0a00', 0.011); gloss(g, s); } },
  fig: { name: 'Fig', em: '🟣', rind: '#4a2353', juice: 0xe0457b, face(g, s) {
    ring(g, s, 1, '#4a2353'); ring(g, s, 0.94, '#e9e0c0'); radial(g, s, 0.84, ['#a8104a', '#d63a72', '#f39ab4']); fibers(g, s, 0.05, 0.82, 260, 'rgba(255,200,220,0.35)', 0.003);
    speck(g, s, 0.78, 260, '#f7e6a8', 0.005); gloss(g, s); } },
  cucumber: { name: 'Cucumber', em: '🥒', rind: '#1e5a1e', juice: 0xd4efb4, face(g, s) {
    ring(g, s, 1, '#1e5a1e'); ring(g, s, 0.955, '#8fcf6a'); radial(g, s, 0.93, ['#d8f0b8', '#e9f7d2', '#cdeba8']);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU - Math.PI / 2; g.save(); g.translate(C(s) + Math.cos(a) * s * .12, C(s) + Math.sin(a) * s * .12); g.rotate(a); g.fillStyle = 'rgba(190,225,150,.8)'; g.beginPath(); g.ellipse(0, 0, s * .1, s * .065, 0, 0, TAU); g.fill(); g.restore(); }
    seeds(g, s, 0.22, 12, '#f7fbe8', 0.035, 0.018, 0, 0.1); gloss(g, s); } },
  guava: { name: 'Guava', em: '🩷', rind: '#a5d24a', juice: 0xff6f8f, face(g, s) {
    ring(g, s, 1, '#a5d24a'); ring(g, s, 0.95, '#fff4ef'); radial(g, s, 0.9, ['#ff5c80', '#ff8fa6', '#ffb3c1']); speck(g, s, 0.45, 200, '#fff0d8', 0.008); gloss(g, s); } },
  pineapple: { name: 'Pineapple', em: '🍍', rind: '#c58b1b', juice: 0xffe066, fuzz: true, face(g, s) {
    ring(g, s, 1, '#b5781a'); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; g.fillStyle = '#7a4e10'; g.beginPath(); g.arc(C(s) + Math.cos(a) * C(s) * .97, C(s) + Math.sin(a) * C(s) * .97, s * .012, 0, TAU); g.fill(); }
    ring(g, s, 0.94, '#ffe066'); radial(g, s, 0.9, ['#fff7c9', '#ffe066', '#ffd23a']); fibers(g, s, 0.22, 0.88, 200, 'rgba(255,250,210,0.35)', 0.004);
    ring(g, s, 0.22, '#fff3b0'); speck(g, s, 0.88, 60, 'rgba(170,110,20,.55)', 0.008, 0.85); gloss(g, s); } },
  avocado: { name: 'Avocado', em: '🥑', rind: '#2e3d14', juice: 0xc5e86a, face(g, s) {
    ring(g, s, 1, '#2e3d14'); ring(g, s, 0.955, '#7fb534'); radial(g, s, 0.93, ['#f4f7a8', '#e2f08a', '#a8d44a']);
    radial(g, s, 0.42, ['#c48a55', '#9a5f2c', '#6e3e18']); const gr = g.createRadialGradient(s * .44, s * .42, 0, s * .44, s * .42, s * .1); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); gloss(g, s); } },
  tomato: { name: 'Tomato', em: '🍅', rind: '#d81e1e', juice: 0xff3b2f, face(g, s) {
    ring(g, s, 1, '#d81e1e'); radial(g, s, 0.95, ['#ff9a85', '#ff5a4a', '#e8352c']);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; g.save(); g.translate(C(s) + Math.cos(a) * s * .2, C(s) + Math.sin(a) * s * .2); g.rotate(a); g.fillStyle = '#f9b36e'; g.beginPath(); g.ellipse(0, 0, s * .12, s * .09, 0, 0, TAU); g.fill(); g.restore(); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4; seeds(g, s, 0.4, 1, '#fff2b0', 0.03, 0.018, a); seeds(g, s, 0.48, 1, '#fff2b0', 0.03, 0.018, a + 0.2); seeds(g, s, 0.48, 1, '#fff2b0', 0.03, 0.018, a - 0.2); }
    ring(g, s, 0.12, '#ff8a75'); gloss(g, s); } },
  // boss variants
  golden: { name: 'Golden Melon', em: '👑', rind: '#c98a00', rind2: '#ffe27a', stripes: 22, juice: 0xffd23a, metal: 0.75, emissive: 0x1a1000, face: (g, s) => melon(g, s, '#ffcc33', '#fff6cf', ['#d97a00', '#f29a10', '#ffbb33', '#ffd466'], '#4a2000') },
  lava: { name: 'Lava Melon', em: '🌋', rind: '#2a0a06', rind2: '#ff4d00', stripes: 18, juice: 0xff5a00, emissive: 0x4a0f00, face: (g, s) => melon(g, s, '#3a0a06', '#ff9a3d', ['#ffe066', '#ff7a00', '#ff3d00', '#b31200'], '#1a0500') },
  candy: { name: 'Candy Melon', em: '🍬', rind: '#ff6fb5', rind2: '#ffffff', stripes: 26, juice: 0xff79b8, face: (g, s) => melon(g, s, '#ff6fb5', '#ffffff', ['#ff79b8', '#ffa6d1', '#ffd1e8', '#ffffff'], '#7a1f5a', (g2, s2) => { for (let i = 0; i < 120; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * C(s2) * 0.85; g2.save(); g2.translate(C(s2) + Math.cos(a) * r, C(s2) + Math.sin(a) * r); g2.rotate(Math.random() * 3); g2.fillStyle = ['#7cf3ff', '#ffe066', '#7dffb0', '#c79bff'][i % 4]; g2.fillRect(-s2 * .012, -s2 * .004, s2 * .024, s2 * .008); g2.restore(); } }) },
  cosmic: { name: 'Cosmic Melon', em: '🌌', rind: '#2a1a6a', rind2: '#7a3cff', stripes: 20, juice: 0xa66bff, emissive: 0x1a0a4a, face: (g, s) => melon(g, s, '#3b1f7a', '#c08cff', ['#14062e', '#3a1a8a', '#7a3cff', '#c08cff'], '#ffffff', (g2, s2) => speck(g2, s2, 0.88, 300, '#fff', 0.003)) },
  frozen: { name: 'Frozen Melon', em: '❄️', rind: '#6fc8ff', rind2: '#e8f8ff', stripes: 22, juice: 0x9fe6ff, metal: 0.3, face: (g, s) => melon(g, s, '#7fd9ff', '#ffffff', ['#e8f8ff', '#bfefff', '#7fd9ff', '#4fb7ff'], '#ffffff') },
};
function sideTex(g, s, f) {
  g.fillStyle = f.rind; g.fillRect(0, 0, s, s);
  if (f.stripes) { g.fillStyle = f.rind2; for (let i = 0; i < f.stripes; i++) { const x = i / f.stripes * s, w = s / f.stripes * 0.45; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= s; y += s / 24) g.lineTo(x + Math.sin(y * 0.04 + i) * w * 0.4 + rand(-1, 1) * w * 0.2, y); for (let y = s; y >= 0; y -= s / 24) g.lineTo(x + w + Math.sin(y * 0.04 + i) * w * 0.4 + rand(-1, 1) * w * 0.2, y); g.fill(); } }
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * (f.dimple ? 0.14 : 0.07)})`; const z = f.dimple ? 3 : 2; g.fillRect(Math.random() * s, Math.random() * s, z, z); }
  if (f.fuzz) { g.strokeStyle = 'rgba(40,25,10,0.35)'; g.lineWidth = 1; for (let i = 0; i < 3000; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-4, 4), y + rand(-4, 4)); g.stroke(); } }
}
const texCache = {};
function fruitTex(type) {
  if (!texCache[type]) { const f = FRUITS[type], sz = S.gfx === 'low' ? 512 : 1024; texCache[type] = { face: canvasTex(sz, (g, s) => f.face(g, s)), side: canvasTex(256, (g, s) => sideTex(g, s, f)) }; texCache[type].side.wrapS = THREE.RepeatWrapping; }
  return texCache[type];
}
function planarUV(geo, r) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * r) + 0.5, p.getY(i) / (2 * r) + 0.5); uv.needsUpdate = true; }
function buildFruit(type, R) {
  const f = FRUITS[type], tx = fruitTex(type), h = 0.72, t = h / 2, rf = R - t;
  const faceMat = new THREE.MeshPhysicalMaterial({ map: tx.face, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.35, emissive: 0xffffff, emissiveIntensity: 0 });
  const rindMat = new THREE.MeshPhysicalMaterial({ map: tx.side, roughness: 0.45, clearcoat: 0.7, clearcoatRoughness: 0.3, metalness: f.metal || 0, envMapIntensity: f.metal ? 1 : 0.5, emissive: f.emissive || 0x000000 });
  const grp = new THREE.Group();
  const front = new THREE.Mesh(new THREE.CircleGeometry(rf, 96), faceMat); front.position.z = t;
  const back = new THREE.Mesh(new THREE.CircleGeometry(rf, 48), faceMat); back.position.z = -t; back.rotation.y = Math.PI;
  const tor = new THREE.Mesh(new THREE.TorusGeometry(rf, t, 24, 120), rindMat);
  const uv = tor.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3);
  [front, back, tor].forEach(m => { m.castShadow = true; m.receiveShadow = true; grp.add(m); });
  return { grp, faceMat, rindMat, type, R, rf, h };
}

/* ================= KNIVES ================= */
const SKINS = [
  { id: 'classic', name: 'Classic', rar: 'common', cost: { t: 'free' }, shape: 'dagger', blade: '#e4ecf2', guard: '#f2b632', handle: '#c96b1e', grip: '#6e3510' },
  { id: 'ocean', name: 'Ocean', rar: 'rare', cost: { t: 'coins', v: 300 }, shape: 'dagger', blade: '#c6ecff', guard: '#1fb6ff', handle: '#0b3d91', grip: '#7fdcff' },
  { id: 'kunai', name: 'Ninja Kunai', rar: 'rare', cost: { t: 'coins', v: 600 }, shape: 'kunai', blade: '#a8b2be', guard: '#333', handle: '#1a1a1a', grip: '#d32f2f' },
  { id: 'ruby', name: 'Ruby', rar: 'rare', cost: { t: 'coins', v: 900 }, shape: 'dagger', blade: '#ffe0e5', guard: '#e0115f', handle: '#3a0a14', grip: '#ff4d88', emissive: '#40000c' },
  { id: 'candy', name: 'Candy Sword', rar: 'rare', cost: { t: 'gems', v: 30 }, shape: 'sword', blade: '#ffd1ec', guard: '#7cf3ff', handle: '#ff6fb5', grip: '#ffffff' },
  { id: 'cleaver', name: 'Butcher', rar: 'epic', cost: { t: 'coins', v: 1500 }, shape: 'cleaver', blade: '#cfd8dc', guard: '#5d4037', handle: '#3e2723', grip: '#a1887f' },
  { id: 'frost', name: 'Frost', rar: 'epic', cost: { t: 'coins', v: 2500 }, shape: 'sword', blade: '#bff4ff', guard: '#7fd9ff', handle: '#1e4b7a', grip: '#bff4ff', emissive: '#1a7dff' },
  { id: 'gold', name: 'Gold King', rar: 'epic', cost: { t: 'coins', v: 4000 }, shape: 'dagger', blade: '#ffd86b', guard: '#fff1b0', handle: '#7a4e00', grip: '#ffd24a' },
  { id: 'neon', name: 'Neon', rar: 'epic', cost: { t: 'gems', v: 60 }, shape: 'kunai', blade: '#8afffb', guard: '#ff3df0', handle: '#141428', grip: '#00e5ff', emissive: '#00a8c8' },
  { id: 'shadow', name: 'Shadow', rar: 'epic', cost: { t: 'level', v: 40 }, shape: 'sword', blade: '#4a4a5c', guard: '#7a3cff', handle: '#111111', grip: '#7a3cff', emissive: '#3a0a8a' },
  { id: 'dragon', name: 'Dragon', rar: 'legend', cost: { t: 'gems', v: 120 }, shape: 'cleaver', blade: '#ff9a4a', guard: '#2a2a2a', handle: '#5b0d0d', grip: '#ff4d00', emissive: '#b82a00' },
  { id: 'galaxy', name: 'Galaxy', rar: 'legend', cost: { t: 'gems', v: 200 }, shape: 'sword', blade: '#c08cff', guard: '#ffd84a', handle: '#1a0f4a', grip: '#7a3cff', emissive: '#5a1fd1' },
  { id: 'master', name: 'Fruit Master', rar: 'legend', cost: { t: 'level', v: 100 }, shape: 'dagger', blade: '#7dffb0', guard: '#ffd84a', handle: '#0b5a2a', grip: '#ffd84a', emissive: '#0a8a3a' },
  { id: 'crown', name: 'Royal Crown', rar: 'legend', cost: { t: 'vip' }, shape: 'sword', blade: '#fff4c2', guard: '#ffd23a', handle: '#7a0a2a', grip: '#ffd23a', emissive: '#8a5a00' },
];
const skinById = id => SKINS.find(s => s.id === id) || SKINS[0];
const ringGeo = new THREE.TorusGeometry(0.125, 0.032, 10, 28);
const tplCache = {};
function bladeShape(shape) {
  const sh = new THREE.Shape();
  if (shape === 'kunai') { sh.moveTo(0, 0); sh.lineTo(0.24, -0.62); sh.lineTo(0.07, -1.2); sh.lineTo(-0.07, -1.2); sh.lineTo(-0.24, -0.62); sh.lineTo(0, 0); }
  else if (shape === 'cleaver') { sh.moveTo(-0.3, 0); sh.lineTo(0.2, 0); sh.quadraticCurveTo(0.26, -0.02, 0.26, -0.1); sh.lineTo(0.22, -1.25); sh.lineTo(-0.1, -1.25); sh.lineTo(-0.3, -0.95); sh.lineTo(-0.3, 0); }
  else if (shape === 'sword') { sh.moveTo(0, 0); sh.lineTo(0.15, -0.32); sh.lineTo(0.15, -1.32); sh.lineTo(-0.15, -1.32); sh.lineTo(-0.15, -0.32); sh.lineTo(0, 0); }
  else { sh.moveTo(0, 0); sh.lineTo(0.2, -0.5); sh.lineTo(0.2, -1.32); sh.lineTo(-0.2, -1.32); sh.lineTo(-0.2, -0.42); sh.quadraticCurveTo(-0.14, -0.16, 0, 0); }
  return sh;
}
function buildKnife(sk) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); g.rotation.y = 0.5; root.userData.inner = g;
  const bgeo = new THREE.ExtrudeGeometry(bladeShape(sk.shape), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035, bevelSegments: 3, curveSegments: 12 }); bgeo.translate(0, 0, -0.015);
  const em = sk.emissive ? new THREE.Color(sk.emissive) : new THREE.Color(0);
  const bladeM = new THREE.MeshPhysicalMaterial({ color: sk.blade, metalness: 1, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, emissive: em, emissiveIntensity: sk.emissive ? 0.6 : 0 });
  g.add(new THREE.Mesh(bgeo, bladeM));
  if (sk.shape !== 'cleaver') { const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.05, sk.shape === 'kunai' ? 0.6 : 0.82, 0.1), new THREE.MeshStandardMaterial({ color: new THREE.Color(sk.blade).multiplyScalar(0.5), metalness: 1, roughness: 0.25 })); fuller.position.set(sk.shape === 'dagger' ? -0.05 : 0, sk.shape === 'kunai' ? -0.7 : -0.86, 0); g.add(fuller); }
  const guardM = new THREE.MeshPhysicalMaterial({ color: sk.guard, metalness: 0.9, roughness: 0.22, clearcoat: 1 });
  const handleM = new THREE.MeshPhysicalMaterial({ color: sk.handle, roughness: 0.5, clearcoat: 0.6 });
  const gripM = new THREE.MeshStandardMaterial({ color: sk.grip, roughness: 0.35, metalness: 0.4, emissive: sk.emissive ? new THREE.Color(sk.grip) : new THREE.Color(0), emissiveIntensity: sk.emissive ? 0.35 : 0 });
  const gw = sk.shape === 'sword' ? 0.62 : sk.shape === 'cleaver' ? 0.3 : sk.shape === 'kunai' ? 0.12 : 0.44;
  const guard = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, gw, 6, 16), guardM); guard.rotation.z = Math.PI / 2; guard.position.y = -1.42; g.add(guard);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(sk.shape === 'kunai' ? 0.08 : 0.115, sk.shape === 'kunai' ? 0.08 : 0.13, 0.82, 24), handleM); handle.position.y = -1.93; g.add(handle);
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(ringGeo, gripM); r.rotation.x = Math.PI / 2; r.position.y = -1.64 - i * 0.19; if (sk.shape === 'kunai') r.scale.set(0.75, 0.75, 1.2); g.add(r); }
  if (sk.shape === 'kunai') { const pr = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 12, 28), guardM); pr.position.y = -2.5; g.add(pr); }
  else { const pom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), guardM); pom.position.y = -2.4; g.add(pom); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return root;
}
const knifeTpl = (id = S.skin) => tplCache[id] || (tplCache[id] = buildKnife(skinById(id)));
const newKnife = () => { const k = knifeTpl().clone(); k.userData.inner = k.children[0]; return k; };
const trailTex = canvasTex(32, (g, s) => { const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const trail = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 3), new THREE.MeshBasicMaterial({ map: trailTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
trail.position.y = -3.9;

/* ================= PICKUPS ================= */
const appleMat = new THREE.MeshPhysicalMaterial({ color: 0xd0101f, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.4 });
const appleIn = new THREE.MeshStandardMaterial({ color: 0xfff3d1, roughness: 0.6 });
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5a3415, roughness: 0.8 });
const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x3fbf3a, roughness: 0.4, clearcoat: 0.5 });
const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xffc928, metalness: 1, roughness: 0.2, clearcoat: 1, emissive: 0x3a2600 });
const gemMat = new THREE.MeshPhysicalMaterial({ color: 0x45d6ff, metalness: 0.1, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.2, emissive: 0x0a4a8a, emissiveIntensity: 0.6, flatShading: true });
const appleGeo = new THREE.SphereGeometry(0.34, 28, 20);
function buildApple() {
  const g = new THREE.Group(), body = new THREE.Mesh(appleGeo, appleMat); body.scale.set(1, 0.92, 1);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.22, 6), stemMat); stem.position.y = 0.36; stem.rotation.z = 0.25;
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), leafMat); leaf.scale.set(1.5, 0.35, 0.7); leaf.position.set(0.13, 0.4, 0); leaf.rotation.z = -0.5;
  g.add(body, stem, leaf); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
function buildKey() {
  const g = new THREE.Group(), bow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 10, 24), goldMat); bow.position.y = 0.32;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.07), goldMat); shaft.position.y = 0.02;
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.07), goldMat); t1.position.set(0.07, -0.12, 0);
  const t2 = t1.clone(); t2.position.y = -0.02; t2.scale.x = 0.7;
  g.add(bow, shaft, t1, t2); g.rotation.z = Math.PI; g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const w = new THREE.Group(); w.add(g); return w;
}
function buildGem() { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), gemMat); m.scale.set(1, 1.35, 1); m.castShadow = true; const w = new THREE.Group(); w.add(m); w.userData.spin = m; return w; }
function appleHalf() { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14, 0, Math.PI), appleMat)); const cap = new THREE.Mesh(new THREE.CircleGeometry(0.34, 24), appleIn); cap.rotation.y = Math.PI; g.add(cap); return g; }

/* ================= FX ================= */
const parts = [], debris = [];
const dropGeo = new THREE.SphereGeometry(1, 10, 8), dropMats = {};
const dropMat = c => dropMats[c] || (dropMats[c] = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.08, clearcoat: 1, emissive: c, emissiveIntensity: 0.15 }));
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0 }), sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.3);
const confGeo = new THREE.PlaneGeometry(0.14, 0.24), confMats = ['#ff3d6a', '#ffd23a', '#2ee07a', '#3fc6ff', '#c79bff', '#ff8a1a'].map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
const MAX_PARTS = 260;
function spawnJuice(p, col, n, pow = 1, down = false) {
  n = Math.min(n, MAX_PARTS - parts.length); if (S.gfx === 'low') n = Math.ceil(n / 2);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(dropGeo, dropMat(col)); m.position.copy(p); const s = rand(0.04, 0.13) * (pow > 1.2 ? 1.4 : 1); m.scale.setScalar(s);
    const a = down ? rand(-Math.PI * 0.95, -Math.PI * 0.05) : Math.random() * TAU, sp = rand(2, 7) * pow;
    scene.add(m); const life = rand(0.5, 1.0); parts.push({ m, v: new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp + 2, rand(0.5, 4) * pow), life, max: life, s, g: 14 });
  }
}
function spawnSparks(p, n) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(sparkGeo, sparkMat); m.position.copy(p); const a = rand(-Math.PI, 0), sp = rand(4, 10), v = new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 4)); m.lookAt(p.clone().add(v)); scene.add(m); const life = rand(0.2, 0.45); parts.push({ m, v, life, max: life, s: 1, g: 6 }); } }
function spawnConfetti(n) {
  if (S.gfx === 'low') n = n / 2 | 0;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(confGeo, confMats[i % confMats.length]); m.position.set(rand(-4, 4), rand(7, 10), rand(0, 2)); scene.add(m); const life = rand(2.5, 3.5); parts.push({ m, v: new THREE.Vector3(rand(-1.5, 1.5), rand(-2, 0), 0), life, max: life, s: 1, g: 1.5, conf: true, w: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)) }); }
}
const addDebris = (m, v, w, g = 24, dispose = false) => debris.push({ m, v, w, g, dispose });
function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; p.v.y -= p.g * dt;
    if (p.conf) { p.v.y = Math.max(p.v.y, -3); p.v.x += Math.sin(p.life * 5) * dt * 3; p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt; }
    else p.m.scale.setScalar(p.s * Math.max(0.01, p.life / p.max));
    p.m.position.addScaledVector(p.v, dt);
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.v.y -= d.g * dt; d.m.position.addScaledVector(d.v, dt);
    d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
    if (d.m.position.y < -16) { scene.remove(d.m); if (d.dispose) d.m.geometry.dispose(); debris.splice(i, 1); }
  }
}
const glowTex = canvasTex(128, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
const bossGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3d6a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
const aimDot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2eff7a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); aimDot.scale.set(0.9, 0.9, 1); aimDot.visible = false; scene.add(aimDot);

/* ================= WORLDS & LEVELS ================= */
const WORLDS = [
  { name: 'Tropical Beach', sky: ['#8a9cf5', '#5265de', '#3346c4'], w: ['#4d8fc4', '#3b7fb5', '#2f70a6', '#28639a'], fruits: ['watermelon', 'orange', 'lemon', 'kiwi', 'banana'], bosses: ['pineapple', 'coconut', 'dragon'], king: 'golden' },
  { name: 'Sunset Grove', sky: ['#ffcf8a', '#ff8a65', '#c2477a'], w: ['#e0607e', '#c94f73', '#a83f66', '#8c335a'], fruits: ['grapefruit', 'mango', 'papaya', 'bloodorange', 'apple'], bosses: ['mango', 'papaya', 'bloodorange'], king: 'lava' },
  { name: 'Kiwi Jungle', sky: ['#c4f59a', '#4fbf6a', '#1f7a4a'], w: ['#2f9a5a', '#25864d', '#1c7342', '#166238'], fruits: ['kiwi', 'lime', 'avocado', 'banana', 'guava'], bosses: ['avocado', 'coconut', 'pineapple'], king: 'candy' },
  { name: 'Berry Night', sky: ['#b98cff', '#6a3fd1', '#2e1a6e'], w: ['#5b3cb5', '#4c2f9e', '#3f2689', '#331e73'], fruits: ['fig', 'passion', 'pomegranate', 'strawberry', 'dragon'], bosses: ['passion', 'fig', 'pomegranate'], king: 'cosmic' },
  { name: 'Candy Land', sky: ['#ffd9f0', '#ff8fc8', '#d55aa8'], w: ['#ff9ed2', '#f585c2', '#e06eb0', '#c95a9c'], fruits: ['strawberry', 'guava', 'watermelon', 'apple', 'dragon'], bosses: ['strawberry', 'guava', 'watermelon'], king: 'candy' },
  { name: 'Desert Oasis', sky: ['#ffe7a8', '#f6b85a', '#d9853b'], w: ['#e7a65a', '#d9934a', '#c6803d', '#ad6d33'], fruits: ['papaya', 'mango', 'banana', 'coconut', 'pineapple'], bosses: ['coconut', 'mango', 'pineapple'], king: 'golden' },
  { name: 'Ice Kingdom', sky: ['#e8faff', '#8fd9ff', '#3d8fd9'], w: ['#bfe9ff', '#9fdcff', '#7fc9f5', '#5fb3e6'], fruits: ['lime', 'kiwi', 'cucumber', 'apple', 'lemon'], bosses: ['cucumber', 'kiwi', 'lime'], king: 'frozen' },
  { name: 'Volcano', sky: ['#ff9a6a', '#c23a2a', '#4a1010'], w: ['#5a1a14', '#4a1410', '#3a0f0c', '#2a0a08'], fruits: ['bloodorange', 'tomato', 'dragon', 'pomegranate', 'grapefruit'], bosses: ['tomato', 'bloodorange', 'dragon'], king: 'lava' },
  { name: 'Galaxy', sky: ['#3a2a8a', '#1a1250', '#07051f'], w: ['#2a1f6a', '#22195a', '#1a134a', '#130e3a'], fruits: ['passion', 'fig', 'dragon', 'kiwi', 'guava'], bosses: ['dragon', 'passion', 'fig'], king: 'cosmic', stars: true },
  { name: 'Royal Palace', sky: ['#ffe9a0', '#d9a83a', '#7a4a12'], w: ['#a06a1e', '#8a5a18', '#744a12', '#5f3c0e'], fruits: ['orange', 'apple', 'strawberry', 'watermelon', 'pineapple'], bosses: ['pineapple', 'strawberry', 'watermelon'], king: 'golden' },
];
const LPW = 20; // levels per world; worlds repeat with rising difficulty, so the campaign never ends
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
const worldOf = L => Math.floor(L / LPW);
const worldDef = w => WORLDS[w % WORLDS.length];
const worldName = w => worldDef(w).name + (ROMAN[Math.floor(w / WORLDS.length)] ?? ' ' + (Math.floor(w / WORLDS.length) + 1));
function genLevel(L, d = L, seed = L) {
  const w = worldOf(L), i = L % LPW, W = worldDef(w), rng = mulberry(seed * 7919 + 13);
  const boss = (i + 1) % 5 === 0, king = i === LPW - 1;
  const fruit = king ? W.king : boss ? W.bosses[(i + 1) / 5 - 1] : W.fruits[Math.floor(rng() * W.fruits.length)];
  const knives = Math.min(13, 5 + Math.floor(d / 18) + Math.floor(rng() * 2)) + (boss ? 2 : 0) + (king ? 1 : 0);
  let pre = boss ? Math.min(3, Math.floor(d / 45)) : Math.min(7, Math.floor(d / 9 + rng() * 2)); if (d === 0) pre = 0;
  const apples = boss ? 1 : (d === 0 ? 1 : (rng() < 0.75 ? 1 : 0) + (d > 15 && rng() < 0.4 ? 1 : 0));
  const keys = !boss && d > 1 && rng() < 0.24 ? 1 : 0;
  const gems = !boss && d > 6 && rng() < 0.1 ? 1 : 0;
  const modes = ['const']; if (d >= 2) modes.push('sine'); if (d >= 5) modes.push('reverse'); if (d >= 12) modes.push('pendulum'); if (d >= 20) modes.push('erratic'); if (d >= 32) modes.push('stopgo'); if (d >= 45) modes.push('burst');
  let mode = modes[Math.floor(rng() * modes.length)];
  if (boss) mode = king ? 'chaos' : ['erratic', 'stopgo', 'burst', 'pendulum', 'reverse'][Math.floor(rng() * (d < 10 ? 2 : 5))];
  const speed = clamp(1.5 + d * 0.017, 1.5, 4.6) * (boss ? 1.1 : 1) * (rng() < 0.5 ? -1 : 1);
  const R = king ? 2.55 : boss ? 2.45 : 2.25 - Math.min(0.3, d * 0.0025) * rng();
  return { L, w, fruit, knives, pre, apples, keys, gems, mode, speed, R, boss, king };
}
function speedAt(c, t) {
  const s = c.speed;
  switch (c.mode) {
    case 'sine': return s * (0.3 + 0.95 * Math.sin(t * 1.25));
    case 'reverse': { const P = 2.3, ph = Math.floor(t / P) % 2, k = (t % P) / P; return s * (ph ? -1 : 1) * Math.min(1, k * 4) * (k > 0.85 ? (1 - k) / 0.15 : 1); }
    case 'pendulum': return s * 1.5 * Math.sin(t * 1.15);
    case 'erratic': return s * (Math.sin(t * 1.7) * 0.75 + Math.sin(t * 0.63 + 1) * 0.6 + Math.sin(t * 3.1) * 0.15);
    case 'stopgo': { const P = 1.9, k = (t % P) / P; return k < 0.65 ? s * 1.5 * Math.sin(k / 0.65 * Math.PI) : 0; }
    case 'burst': return s * (0.45 + 2.1 * Math.pow(Math.max(0, Math.sin(t * 1.8)), 6));
    case 'chaos': return s * (Math.sin(t * 1.7) * 0.8 + Math.sin(t * 0.63 + 1) * 0.7 + Math.sin(t * 3.3) * 0.3) * (Math.floor(t / 3) % 2 ? -1 : 1);
    default: return s;
  }
}
function setTheme(w) {
  const W = worldDef(w), r = document.documentElement.style;
  ['--sky1', '--sky2', '--sky3'].forEach((k, i) => r.setProperty(k, W.sky[i]));
  ['--w1', '--w2', '--w3', '--w4'].forEach((k, i) => r.setProperty(k, W.w[i]));
  $('#stars').classList.toggle('on', !!W.stars);
  document.querySelector('meta[name=theme-color]').content = W.sky[2];
}

/* ================= GAME STATE ================= */
const FRUIT_Y = 2.1, MENU_Y = 0.25;
const target = new THREE.Group(); scene.add(target);
const G = { state: 'menu', mode: 'campaign', L: 0, cfg: null, fruit: null, stuck: [], items: [], rot: 0, t: 0, pop: 1, bump: 0, flash: 0, shake: 0,
  waiting: null, flying: null, knivesLeft: 0, score: 0, runCoins: 0, revived: false, levelCoins: 0, levelGems: 0, applesHit: 0,
  combo: 0, lastHit: 0, maxCombo: 0, slowT: 0, shield: false, aim: false, stage: 0, baseY: MENU_Y, baseScale: 0.78, keysThisLevel: 0 };

function disposeFruit() { if (!G.fruit) return; G.fruit.grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); G.fruit.faceMat.dispose(); G.fruit.rindMat.dispose(); G.fruit = null; }
function clearTarget() {
  while (target.children.length) target.remove(target.children[0]);
  disposeFruit(); G.stuck = []; G.items = [];
  if (G.waiting) scene.remove(G.waiting); if (G.flying) scene.remove(G.flying); G.waiting = G.flying = null;
}
function placeFruit(type, R) { G.fruit = buildFruit(type, R); target.add(G.fruit.grp); }
function stickKnife(a, wob) {
  const k = newKnife(), r = G.fruit.R - 0.42;
  k.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); k.rotation.z = a + Math.PI / 2; k.userData.wob = wob ? 1 : 0;
  target.add(k); G.stuck.push({ a, m: k });
}
function addItem(a, type) {
  const m = type === 'key' ? buildKey() : type === 'gem' ? buildGem() : buildApple(), r = G.fruit.R + 0.3;
  m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); m.rotation.z = a - Math.PI / 2;
  target.add(m); G.items.push({ a, m, type, cut: false });
}
function freeAngles(n, minD = 0.55) {
  const out = [];
  for (let i = 0; i < n; i++) for (let k = 0; k < 200; k++) { const a = Math.random() * TAU; if (out.every(u => angDist(u, a) > minD)) { out.push(a); break; } }
  return out;
}
const knifeW = () => 0.2 * 2.25 / G.fruit.R;

function menuScene() {
  clearTarget(); G.state = 'menu'; G.cfg = null; aimDot.visible = false;
  const w = worldOf(S.level), W = worldDef(w); setTheme(w);
  placeFruit(W.fruits[0], 2.2); freeAngles(3, 1).forEach(a => stickKnife(a)); addItem(Math.PI * 0.75, 'apple');
  G.baseY = MENU_Y; G.baseScale = 0.78; G.pop = 0;
}
function startLevel(cfg) {
  clearTarget(); G.cfg = cfg; setTheme(cfg.w);
  placeFruit(cfg.fruit, cfg.R);
  const nItems = cfg.apples + cfg.keys + cfg.gems, angs = freeAngles(cfg.pre + nItems);
  angs.slice(0, cfg.pre).forEach(a => stickKnife(a));
  const types = [...Array(cfg.apples).fill('apple'), ...Array(cfg.keys).fill('key'), ...Array(cfg.gems).fill('gem')];
  angs.slice(cfg.pre).forEach((a, i) => addItem(a, types[i]));
  if (cfg.boss) { bossGlow.material.color.set(cfg.king ? 0xffd23a : 0xff3d6a); bossGlow.scale.setScalar(cfg.R * 3.4); bossGlow.position.set(0, 0, -0.8); target.add(bossGlow); }
  G.knivesLeft = cfg.knives; G.rot = Math.random() * TAU; G.t = 0; G.pop = 0; G.baseY = FRUIT_Y; G.baseScale = 1;
  G.levelCoins = 0; G.levelGems = 0; G.applesHit = 0; G.keysThisLevel = 0; G.combo = 0; G.slowT = 0; G.shield = false; G.aim = false; G.revivedThis = false;
  $('#slowfx').classList.remove('on'); updatePowers();
  buildKnifeStack(); updateHUD(); spawnWaiting();
  if (cfg.boss) banner(cfg.king ? 'KING BOSS' : 'BOSS FIGHT', FRUITS[cfg.fruit].name, true);
  else banner(G.mode === 'campaign' ? 'LEVEL ' + (cfg.L + 1) : G.mode === 'endless' ? 'STAGE ' + (G.stage + 1) : 'CHALLENGE ' + (G.stage + 1) + '/5', G.mode === 'campaign' ? worldName(cfg.w) : '');
  $('#hint').classList.toggle('on', !S.tut);
  G.state = 'play'; Ads.banner(false);
}
function spawnWaiting() { const k = newKnife(); k.position.set(0, -9, 0); k.userData.ty = -4.3; scene.add(k); G.waiting = k; }

/* ================= CORE ACTIONS ================= */
function throwKnife() {
  if (G.state !== 'play' || G.flying || !G.waiting) return;
  if (!S.tut) { S.tut = true; save(); $('#hint').classList.remove('on'); }
  G.flying = G.waiting; G.waiting = null; G.flying.position.y = Math.max(G.flying.position.y, -4.6); G.flying.add(trail);
  G.knivesLeft--; updateKnifeStack(); SFX.throw();
}
function resolveHit(k) {
  const a = angNorm(-Math.PI / 2 - target.rotation.z);
  const contact = new THREE.Vector3(0, target.position.y - G.fruit.R * target.scale.y, 0.4);
  k.remove(trail);
  if (G.stuck.some(s => angDist(s.a, a) < knifeW())) {
    if (G.shield) return shieldSave(k, contact);
    return failHit(k, contact);
  }
  scene.remove(k); G.flying = null; stickKnife(a, true);
  G.bump = 0.16; G.flash = 1; G.shake = Math.max(G.shake, 0.06);
  spawnJuice(contact, FRUITS[G.fruit.type].juice, 14, 1, true); SFX.hit(); vib(12);
  const now = performance.now(); G.combo = now - G.lastHit < 650 ? G.combo + 1 : 1; G.lastHit = now; G.maxCombo = Math.max(G.maxCombo, G.combo);
  G.score++; S.stats.hits++; track('hits'); track('combo', G.combo, true);
  let gain = 1;
  if (G.combo >= 3) { gain += G.combo - 2; showCombo(G.combo); SFX.combo(G.combo); }
  addCoins(gain); floatText('+' + gain * coinMult(), contact.clone().add(new THREE.Vector3(0.9, 0.2, 0)), '#ffe066');
  G.items.forEach(it => { if (!it.cut && angDist(it.a, a) < 0.32 * 2.25 / G.fruit.R) collectItem(it); });
  updateHUD();
  if (G.knivesLeft <= 0) levelClear(); else spawnWaiting();
}
function collectItem(it) {
  it.cut = true; const wp = new THREE.Vector3(); it.m.getWorldPosition(wp);
  if (it.type === 'apple') {
    target.remove(it.m);
    [-1, 1].forEach(sd => { const h = appleHalf(); h.position.copy(wp); h.rotation.y = sd > 0 ? 0 : Math.PI; scene.add(h); addDebris(h, new THREE.Vector3(sd * rand(2, 4), rand(3, 6), rand(1, 3)), new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6))); });
    spawnJuice(wp, 0xfff1c8, 12, 0.9); addCoins(5); floatText('+' + 5 * coinMult() + ' 🍎', wp, '#ff8aa0'); SFX.apple(); vib(20);
    G.applesHit++; S.stats.apples++; track('apples');
  } else {
    scene.attach(it.m); addDebris(it.m, new THREE.Vector3(rand(-1, 1), 9, 3), new THREE.Vector3(0, 8, 0), 6);
    spawnSparks(wp, 12); vib(25);
    if (it.type === 'key') { S.keys = Math.min(3, S.keys + 1); G.keysThisLevel++; SFX.key(); floatText('🔑 ' + S.keys + '/3', wp, '#ffe066'); track('keys'); }
    else { S.gems++; G.levelGems++; SFX.gem(); floatText('+1 💎', wp, '#7cf3ff'); }
    save();
  }
}
function shieldSave(k, contact) {
  G.flying = null; G.shield = false; updatePowers(); spawnSparks(contact, 14); SFX.clank(); vib(30); G.shake = 0.2;
  addDebris(k, new THREE.Vector3(rand(-1, 1) > 0 ? 3.5 : -3.5, -3, 3), new THREE.Vector3(0, 0, 14), 20);
  floatText('🛡️ SAVED!', contact.clone().add(new THREE.Vector3(0, -1, 0)), '#7dffb0', true);
  G.knivesLeft++; updateKnifeStack(); spawnWaiting();
}
function failHit(k, contact) {
  G.flying = null; G.state = 'fail'; G.combo = 0;
  spawnSparks(contact, 18); SFX.clank(); vib(60); G.shake = 0.4;
  addDebris(k, new THREE.Vector3(rand(-1, 1) > 0 ? 3.5 : -3.5, -3, 3), new THREE.Vector3(0, 0, rand(-1, 1) > 0 ? 14 : -14), 20);
  flashScreen(0.35, '#ff2244');
  setTimeout(() => { SFX.lose(); showFail(); }, 850);
}
function burstFruit() {
  const f = G.fruit, col = FRUITS[f.type].juice, n = G.cfg.boss ? 8 : 6;
  const center = target.position.clone(), rot = target.rotation.z, sc = target.scale.x;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU + rand(-.12, .12), a1 = (i + 1) / n * TAU, mid = (a0 + a1) / 2;
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.absarc(0, 0, f.rf, a0, a1, false); sh.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: f.h - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.12, bevelSegments: 3, curveSegments: 24 });
    geo.translate(0, 0, -(f.h - 0.2) / 2); planarUV(geo, f.rf);
    const c = new THREE.Vector3(Math.cos(mid) * f.rf * 0.55, Math.sin(mid) * f.rf * 0.55, 0); geo.translate(-c.x, -c.y, 0);
    const m = new THREE.Mesh(geo, f.faceMat); m.castShadow = true;
    const wc = c.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), rot).multiplyScalar(sc);
    m.position.copy(center).add(wc); m.rotation.z = rot; m.scale.setScalar(sc); scene.add(m);
    const dir = wc.clone().normalize();
    addDebris(m, new THREE.Vector3(dir.x * rand(5, 8), dir.y * rand(5, 8) + 5, rand(2, 6)), new THREE.Vector3(rand(-5, 5), rand(-5, 5), rand(-4, 4)), 22, true);
  }
  G.stuck.forEach(s => { scene.attach(s.m); const dir = s.m.position.clone().sub(center).normalize(); addDebris(s.m, new THREE.Vector3(dir.x * rand(4, 8), dir.y * rand(4, 8) + 6, rand(1, 5)), new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-10, 10))); });
  G.items.filter(a => !a.cut).forEach(a => { scene.attach(a.m); addDebris(a.m, new THREE.Vector3(rand(-5, 5), rand(4, 9), rand(1, 4)), new THREE.Vector3(rand(-6, 6), rand(-6, 6), 0)); });
  G.stuck = []; G.items = []; target.remove(bossGlow);
  const mats = [f.faceMat, f.rindMat]; f.grp.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); target.remove(f.grp); G.fruit = null;
  setTimeout(() => mats.forEach(m => m.dispose()), 2500);
  spawnJuice(center, col, 60, 1.6); G.shake = 0.3; flashScreen(0.45);
}
function starsFor() { const c = G.cfg; if (G.revivedThis) return 1; return (c.apples === 0 || G.applesHit >= c.apples) ? 3 : 2; }
function levelClear() {
  G.state = 'clear'; aimDot.visible = false;
  setTimeout(() => {
    const c = G.cfg;
    burstFruit(); SFX.burst(); vib(40);
    let coins = 4 + Math.floor(c.L / 8), gems = 0;
    if (c.boss) { coins += 25 + Math.floor(c.L / 3); gems = c.king ? 5 : 1; S.stats.bosses++; track('boss'); spawnConfetti(70); SFX.fanfare(); } else SFX.win();
    if (G.mode !== 'campaign') { coins = Math.ceil(coins / 2); gems = 0; }
    addCoins(coins); S.gems += gems; G.levelGems += gems; S.stats.levels++; track('levels');
    floatText((c.boss ? 'BOSS +' : '+') + coins * coinMult(), new THREE.Vector3(0, FRUIT_Y, 1), '#7dffb0', true);
    flyCoins(8);
    let st = 0;
    if (G.mode === 'campaign') { st = starsFor(); S.stars[c.L] = Math.max(S.stars[c.L] || 0, st); if (S.level === c.L) S.level = c.L + 1; }
    save();
    const afterClear = () => {
      if (G.mode === 'endless') { G.stage++; setTimeout(() => startLevel(endlessCfg(G.stage)), 900); return; }
      if (G.mode === 'challenge') { G.stage++; if (G.stage >= 5) setTimeout(challengeDone, 900); else setTimeout(() => startLevel(challengeCfg(G.stage)), 900); return; }
      if (c.boss) setTimeout(() => showWin(c, coins, gems, st), 1100);
      else setTimeout(() => { if (G.state === 'clear') startLevel(genLevel(c.L + 1)); }, 1200);
    };
    if (S.keys >= 3 && G.keysThisLevel > 0) setTimeout(() => openChests(afterClear), 1100); else afterClear();
  }, 220);
}

/* ================= MODES ================= */
function startCampaign(L = S.level) {
  regenHearts();
  if (!S.vip && S.hearts <= 0) { openHearts(); return; }
  G.mode = 'campaign'; G.score = 0; G.runCoins = 0; G.maxCombo = 0; S.stats.runs++; save();
  enterGame(); startLevel(genLevel(L));
}
const endlessCfg = st => { const c = genLevel((st % 10) * LPW + (st % 5 === 4 ? 4 : st % 4), 3 + st * 3, 50000 + Math.floor(Math.random() * 1e6)); c.L = st; return c; };
const challengeCfg = st => { const sd = dayNum(); const c = genLevel(((sd + st) % 10) * LPW + (st === 4 ? 14 : st), 28 + st * 9, sd * 31 + st); c.L = st; return c; };
function startEndless() { G.mode = 'endless'; G.stage = 0; G.score = 0; G.runCoins = 0; G.maxCombo = 0; G.revived = false; enterGame(); startLevel(endlessCfg(0)); }
function startChallenge() {
  if (S.chal.day === today() && S.chal.done) { info('📅', 'Come back tomorrow', 'You already beat today\'s Daily Challenge. A new one unlocks at midnight.'); return; }
  G.mode = 'challenge'; G.stage = 0; G.score = 0; G.runCoins = 0; G.maxCombo = 0; G.revived = false; enterGame(); startLevel(challengeCfg(0));
}
function challengeDone() {
  S.chal = { day: today(), done: true, best: 5 }; const r = { coins: 400, gems: 15 }; grant(r); save();
  G.state = 'over'; spawnConfetti(90); SFX.fanfare();
  info('🏆', 'Challenge Complete!', 'You beat all 5 stages of today\'s challenge.', r, () => showHome());
}
function enterGame() { closeAll(); $('#home').classList.remove('on'); $('#map').classList.remove('on'); $('#hud').classList.add('on'); Ads.banner(false); }
function showHome() { closeAll(); $('#hud').classList.remove('on'); $('#map').classList.remove('on'); $('#home').classList.add('on'); $('#hint').classList.remove('on'); $('#slowfx').classList.remove('on'); menuScene(); refreshHome(); Ads.banner(true); }

/* ================= FAIL / WIN FLOW ================= */
function showFail() {
  const c = G.cfg, camp = G.mode === 'campaign';
  $('#failTitle').textContent = c.boss ? 'The Boss won! 💥' : 'Ouch! 💥';
  $('#failProg').innerHTML = camp ? `Level <b>${c.L + 1}</b>` : `Score <b>${G.score}</b>`;
  const canRevive = camp || !G.revived;
  $('#reviveAd').style.display = canRevive ? '' : 'none'; $('#reviveGem').style.display = canRevive ? '' : 'none';
  $('#reviveGem').disabled = S.gems < 15;
  $('#failMsg').textContent = camp ? 'Revive to keep your knives and finish this fruit!' : (G.revived ? 'No more revives this run.' : 'Revive once to keep your streak going!');
  $('#retryBtn').style.display = camp ? '' : 'none'; $('#retryCost').textContent = S.vip ? '(VIP ∞)' : '(-1 ❤️)';
  $('#failHome').textContent = camp ? 'Home' : 'Finish run';
  openModal('mFail');
}
function revive() {
  closeAll(); G.revived = true; G.revivedThis = true;
  G.state = 'play'; G.knivesLeft++; updateKnifeStack(); spawnWaiting(); G.shield = true; updatePowers(); toast('🛡️ Revived with a free shield!');
}
function loseHeart() { if (S.vip) return; regenHearts(); if (S.hearts === MAX_HEARTS) S.lastHeart = Date.now(); S.hearts = Math.max(0, S.hearts - 1); save(); }
function failToHome() {
  if (G.mode === 'campaign') { loseHeart(); Ads.maybeInterstitial(); showHome(); }
  else endRunOver();
}
function endRunOver() {
  closeAll(); G.state = 'over';
  const best = G.mode === 'endless' ? (S.bestEndless = Math.max(S.bestEndless, G.score)) : G.score;
  if (G.mode === 'endless') track('endless', G.score, true);
  save();
  $('#overTitle').textContent = G.mode === 'endless' ? 'Endless Over' : 'Challenge Failed';
  $('#overEmoji').textContent = FRUITS[G.cfg.fruit].em; $('#oScore').textContent = G.score; $('#oBest').textContent = best; $('#oCoins').textContent = G.runCoins;
  $('#overX2').style.display = G.runCoins > 0 ? '' : 'none';
  openModal('mOver'); Ads.maybeInterstitial();
}
function showWin(c, coins, gems, st) {
  G.state = 'over';
  $('#winTitle').textContent = c.king ? 'King Boss Defeated! 👑' : 'Boss Defeated!';
  $$('#winStars i').forEach((el, i) => el.classList.toggle('on', i < st));
  $('#winRewards').innerHTML = rewardHTML({ coins: coins * coinMult(), gems });
  $('#winX2').style.display = ''; $('#winX2').onclick = () => { SFX.ui(); Ads.rewarded(() => { addCoins(coins); if (gems) S.gems += gems; save(); $('#winRewards').innerHTML = rewardHTML({ coins: coins * 2 * coinMult(), gems: gems * 2 }); $('#winX2').style.display = 'none'; SFX.coin(); }); };
  $('#winNext').textContent = c.king ? 'Next World ➜' : 'Next Level ➜';
  openModal('mWin');
  if (c.king) setTimeout(() => toast('🌍 New world unlocked: ' + worldName(c.w + 1)), 600);
}

/* ================= POWER-UPS ================= */
const POWERS = {
  slow: { em: '⏳', name: 'Slow Motion', desc: 'Slows the fruit down for 5 seconds.', price: 300 },
  shield: { em: '🛡️', name: 'Shield', desc: 'Forgives one bad throw in this level.', price: 450 },
  aim: { em: '🎯', name: 'Aim Guide', desc: 'Shows a green or red marker so you know when it\'s safe to throw.', price: 250 },
};
function usePower(id) {
  if (G.state !== 'play') return;
  if ((id === 'shield' && G.shield) || (id === 'aim' && G.aim) || (id === 'slow' && G.slowT > 0)) return;
  if ((S.power[id] || 0) <= 0) { openPower(id); return; }
  S.power[id]--; save(); SFX.power(); vib(20);
  if (id === 'slow') { G.slowT = 5; $('#slowfx').classList.add('on'); }
  if (id === 'shield') G.shield = true;
  if (id === 'aim') G.aim = true;
  updatePowers();
}
function updatePowers() {
  [['slow', '#pwSlow', G.slowT > 0], ['shield', '#pwShield', G.shield], ['aim', '#pwAim', G.aim]].forEach(([id, sel, act]) => {
    const b = $(sel), n = S.power[id] || 0, bd = b.querySelector('.badge');
    b.classList.toggle('active', !!act); bd.textContent = n > 0 ? n : '+'; bd.classList.toggle('ad', n <= 0);
  });
}
let powerOpen = null;
function openPower(id) {
  const p = POWERS[id]; powerOpen = id; if (G.state === 'play') G.state = 'pause';
  $('#powEm').textContent = p.em; $('#powTitle').textContent = p.name; $('#powDesc').textContent = p.desc;
  $('#powBuy').innerHTML = `Buy 3 for ${p.price} <i class="coin sm"></i>`; $('#powBuy').disabled = S.coins < p.price;
  openModal('mPower');
}

/* ================= ECONOMY ================= */
function addCoins(n) {
  const v = n * coinMult(); S.coins += v; S.stats.earned += v; G.runCoins += v; G.levelCoins += v; save();
  $('#hCoins').textContent = fmtN(S.coins); const pill = $('#hCoinPill'); pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
}
function grant(r) {
  if (r.coins) { S.coins += r.coins; S.stats.earned += r.coins; }
  if (r.gems) S.gems += r.gems;
  if (r.hearts) S.hearts = Math.min(MAX_HEARTS + 5, S.hearts + r.hearts);
  if (r.keys) S.keys = Math.min(3, S.keys + r.keys);
  if (r.power) Object.entries(r.power).forEach(([k, v]) => S.power[k] = (S.power[k] || 0) + v);
  if (r.skin && !S.owned.includes(r.skin)) S.owned.push(r.skin);
  save(); refreshHome(); SFX.coin();
}
function rewardHTML(r) {
  const out = [];
  if (r.coins) out.push(`<div class="rw"><i class="coin sm"></i>${fmtN(r.coins)}</div>`);
  if (r.gems) out.push(`<div class="rw"><i class="gem sm"></i>${r.gems}</div>`);
  if (r.hearts) out.push(`<div class="rw">❤️ ${r.hearts}</div>`);
  if (r.power) Object.entries(r.power).forEach(([k, v]) => out.push(`<div class="rw">${POWERS[k].em} ${v}</div>`));
  if (r.skin) out.push(`<div class="rw">🗡️ ${skinById(r.skin).name}</div>`);
  return out.join('');
}

/* ---------- Missions ---------- */
const MISSIONS = [
  { id: 'hits', t: 'Hit {n} knives', n: [40, 60, 90], r: { coins: 80 }, ic: '🔪' },
  { id: 'apples', t: 'Slice {n} apples', n: [6, 10, 14], r: { coins: 100 }, ic: '🍎' },
  { id: 'levels', t: 'Clear {n} levels', n: [5, 8, 12], r: { gems: 3 }, ic: '🏁' },
  { id: 'boss', t: 'Defeat {n} boss', n: [1, 2], r: { gems: 4 }, ic: '👹' },
  { id: 'combo', t: 'Reach a x{n} combo', n: [4, 5, 6], r: { coins: 120 }, ic: '⚡', max: true },
  { id: 'endless', t: 'Score {n} in Endless', n: [20, 30, 45], r: { coins: 150 }, ic: '♾️', max: true },
  { id: 'ads', t: 'Watch {n} videos', n: [2, 3], r: { gems: 3 }, ic: '📺' },
  { id: 'spin', t: 'Spin the Lucky Wheel {n}x', n: [1, 2], r: { coins: 60 }, ic: '🎡' },
  { id: 'keys', t: 'Collect {n} keys', n: [2, 3], r: { coins: 120, power: { slow: 1 } }, ic: '🔑' },
];
function ensureMissions() {
  if (S.mis.day === today() && S.mis.list.length) return;
  const rng = mulberry(dayNum() * 97), pool = MISSIONS.slice(), list = [];
  while (list.length < 3) { const m = pool.splice(Math.floor(rng() * pool.length), 1)[0]; list.push({ id: m.id, n: m.n[Math.floor(rng() * m.n.length)], p: 0, done: false, claimed: false }); }
  S.mis = { day: today(), list, bonus: false }; save();
}
function track(id, v = 1, isMax = false) {
  ensureMissions(); let changed = false;
  S.mis.list.forEach(m => { if (m.id !== id || m.done) return; m.p = isMax ? Math.max(m.p, v) : m.p + v; changed = true; if (m.p >= m.n) { m.p = m.n; m.done = true; toast('✅ Mission complete! Claim your reward.'); } });
  if (changed) save();
}
function renderMissions() {
  ensureMissions(); const box = $('#misList'); box.innerHTML = '';
  S.mis.list.forEach((m, i) => {
    const def = MISSIONS.find(x => x.id === m.id), d = document.createElement('div'); d.className = 'mission';
    d.innerHTML = `<div class="mi">${def.ic}</div><div class="mt">${def.t.replace('{n}', m.n)} <span style="opacity:.7">(${m.p}/${m.n})</span><div class="pb"><i style="width:${m.p / m.n * 100}%"></i></div></div>`;
    const b = document.createElement('button'); b.className = 'btn ' + (m.claimed ? 'gr' : 'g'); b.disabled = !m.done || m.claimed;
    b.innerHTML = m.claimed ? '✔' : (def.r.gems ? `+${def.r.gems} 💎` : `+${def.r.coins}`);
    b.onclick = () => { m.claimed = true; grant(def.r); renderMissions(); };
    d.appendChild(b); box.appendChild(d);
  });
  const done = S.mis.list.filter(m => m.claimed).length;
  $('#misBonusPb').style.width = done / 3 * 100 + '%';
  const bb = $('#misBonusBtn'); bb.disabled = done < 3 || S.mis.bonus; bb.textContent = S.mis.bonus ? '✔' : '+10 💎';
  bb.onclick = () => { S.mis.bonus = true; grant({ gems: 10 }); renderMissions(); };
  const tm = new Date(); tm.setHours(24, 0, 0, 0); $('#misTimer').textContent = 'New missions in ' + fmtT(tm - Date.now());
}
const missionsReady = () => { ensureMissions(); return S.mis.list.some(m => m.done && !m.claimed) || (S.mis.list.every(m => m.claimed) && !S.mis.bonus); };

/* ---------- Lucky spin ---------- */
const WHEEL = [
  { r: { coins: 50 }, l: '50', c: '#ff5a7a' }, { r: { gems: 2 }, l: '💎2', c: '#4fc3ff' }, { r: { coins: 100 }, l: '100', c: '#ffd23a' }, { r: { power: { slow: 1 } }, l: '⏳', c: '#7c5cff' },
  { r: { coins: 25 }, l: '25', c: '#2ee07a' }, { r: { gems: 5 }, l: '💎5', c: '#ff8a1a' }, { r: { power: { shield: 1 } }, l: '🛡️', c: '#00d1c1' }, { r: { coins: 300 }, l: '300', c: '#ff3df0' }];
const WHEEL_W = [20, 10, 15, 12, 22, 4, 12, 5];
let wheelRot = 0, spinning = false;
function ensureSpin() { if (S.spin.day !== today()) { S.spin = { day: today(), free: 1, ads: 0 }; save(); } }
function drawWheel() {
  const c = $('#wheel'), g = c.getContext('2d'), s = c.width, r = s / 2, seg = TAU / WHEEL.length; g.clearRect(0, 0, s, s);
  WHEEL.forEach((w, i) => {
    const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg, gr = g.createRadialGradient(r, r, 20, r, r, r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, w.c); gr.addColorStop(1, w.c);
    g.fillStyle = gr; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r - 4, a0, a1); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.stroke();
    g.save(); g.translate(r, r); g.rotate(a0 + seg / 2); g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = '50px "Lilita One", sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6;
    g.strokeText(w.l, r - 40, 0); g.fillText(w.l, r - 40, 0); g.restore();
  });
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; g.fillStyle = i % 2 ? '#fff' : '#ffe680'; g.beginPath(); g.arc(r + Math.cos(a) * (r - 14), r + Math.sin(a) * (r - 14), 6, 0, TAU); g.fill(); }
}
function openSpin() { ensureSpin(); drawWheel(); $('#wheel').style.transform = `rotate(${wheelRot}deg)`; renderSpinBtns(); $('#spinMsg').textContent = 'Spin to win coins, gems and power-ups!'; openModal('mSpin'); }
function renderSpinBtns() {
  $('#spinFree').style.display = S.spin.free > 0 ? '' : 'none'; $('#spinAd').style.display = S.spin.free > 0 ? 'none' : ''; $('#spinAd').disabled = S.spin.ads >= 4 || spinning; $('#spinFree').disabled = spinning;
  $('#spinInfo').textContent = S.spin.free > 0 ? '1 free spin every day' : `Video spins left today: ${4 - S.spin.ads}`;
}
function doSpin() {
  spinning = true; renderSpinBtns(); ac();
  let rr = Math.random() * WHEEL_W.reduce((a, b) => a + b), idx = 0; while (rr > WHEEL_W[idx]) { rr -= WHEEL_W[idx]; idx++; }
  const seg = 360 / WHEEL.length, start = wheelRot, end = start - (start % 360) + 360 * 6 + (360 - (idx + 0.5) * seg) + rand(-seg * 0.35, seg * 0.35);
  const T = 4200, t0 = performance.now(); let last = -1;
  (function step(now) {
    const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 4); wheelRot = start + (end - start) * e; $('#wheel').style.transform = `rotate(${wheelRot}deg)`;
    const sg = Math.floor(wheelRot / seg); if (sg !== last) { last = sg; SFX.tick(); }
    if (k < 1) requestAnimationFrame(step);
    else { spinning = false; const w = WHEEL[idx]; grant(w.r); track('spin'); SFX.win(); vib(30); $('#spinMsg').innerHTML = 'You won ' + rewardHTML(w.r).replace(/class="rw"/g, 'class="rw" style="display:inline-flex"'); renderSpinBtns(); refreshHome(); }
  })(t0);
}

/* ---------- Daily gift ---------- */
const GIFTS = [{ coins: 60 }, { coins: 100 }, { gems: 3 }, { coins: 150, power: { slow: 1 } }, { power: { shield: 2, aim: 2 } }, { gems: 6 }, { coins: 400, gems: 12 }];
function giftState() {
  if (S.daily.last === today()) return { ready: false, day: (S.daily.streak - 1) % 7 };
  const y = new Date(Date.now() - 864e5), ys = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
  return { ready: true, day: S.daily.last === ys ? S.daily.streak % 7 : 0 };
}
function openGift() {
  const st = giftState(), box = $('#days'); box.innerHTML = '';
  GIFTS.forEach((r, i) => { const d = document.createElement('div'); d.className = 'day' + (i === 6 ? ' big' : '') + (i < st.day || (!st.ready && i === st.day) ? ' got' : '') + (st.ready && i === st.day ? ' today' : '');
    d.innerHTML = `Day ${i + 1}<div class="am">${rewardHTML(r).replace(/<div class="rw">/g, '<span>').replace(/<\/div>/g, '</span> ')}</div>`; box.appendChild(d); });
  $('#giftClaim').disabled = $('#giftClaim2').disabled = !st.ready; $('#giftClaim').textContent = st.ready ? 'Claim' : 'Come back tomorrow';
  openModal('mGift');
}
function claimGift(mult) {
  const st = giftState(); if (!st.ready) return;
  const r = JSON.parse(JSON.stringify(GIFTS[st.day])); if (mult > 1) { if (r.coins) r.coins *= mult; if (r.gems) r.gems *= mult; if (r.power) Object.keys(r.power).forEach(k => r.power[k] *= mult); }
  S.daily = { last: today(), streak: st.day + 1 }; grant(r); closeAll(); info('🎁', 'Day ' + (st.day + 1) + ' reward!', 'See you tomorrow for an even bigger gift.', r);
}

/* ---------- Bonus chests (3 keys) ---------- */
function chestReward() {
  const r = Math.random();
  if (r < 0.06) { const opts = SKINS.filter(s => (s.cost.t === 'coins' || s.cost.t === 'gems') && !S.owned.includes(s.id)); if (opts.length) return { skin: opts[Math.floor(Math.random() * Math.min(4, opts.length))].id }; }
  if (r < 0.3) return { gems: [1, 2, 3, 5][Math.floor(Math.random() * 4)] };
  if (r < 0.45) return { power: { [['slow', 'shield', 'aim'][Math.floor(Math.random() * 3)]]: 1 } };
  return { coins: [20, 40, 60, 100, 150][Math.floor(Math.random() * 5)] };
}
function openChests(done) {
  S.keys = 0; save(); let opens = 3, extra = false;
  const box = $('#chests'); box.innerHTML = ''; $('#chestMore').style.display = 'none'; $('#chestDone').style.display = 'none'; $('#chestMsg').textContent = 'Pick 3 chests!';
  for (let i = 0; i < 9; i++) {
    const c = document.createElement('div'); c.className = 'chest'; c.textContent = '🧰';
    c.onclick = () => { if (opens <= 0 || c.classList.contains('open')) return; opens--; const r = chestReward(); grant(r); SFX.key(); c.classList.add('open'); c.innerHTML = rewardHTML(r).replace(/class="rw"/g, 'class="rw" style="padding:4px 6px;font-size:16px"');
      $('#chestMsg').textContent = opens > 0 ? `Pick ${opens} more!` : 'Nice haul!';
      if (opens <= 0) { $('#chestDone').style.display = ''; if (!extra && box.querySelectorAll('.chest:not(.open)').length) $('#chestMore').style.display = ''; } };
    box.appendChild(c);
  }
  $('#chestMore').onclick = () => { SFX.ui(); Ads.rewarded(() => { extra = true; opens = 3; $('#chestMore').style.display = 'none'; $('#chestMsg').textContent = 'Pick 3 more!'; }); };
  $('#chestDone').onclick = () => { SFX.ui(); closeModal('mChest'); done(); };
  openModal('mChest');
}

/* ---------- Hearts ---------- */
function openHearts() { regenHearts(); $('#hrtGem').disabled = S.gems < 20; openModal('mHearts'); }

/* ---------- Knife shop ---------- */
let thumbs = null;
function makeThumbs() {
  if (thumbs) return thumbs; thumbs = {};
  const sc = new THREE.Scene(); sc.environment = scene.environment; sc.add(new THREE.HemisphereLight(0xffffff, 0x334488, 0.8));
  const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(3, 4, 6); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 6.2); cam.lookAt(0, 0, 0);
  const pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(200, 200, false);
  SKINS.forEach(sk => { const wrap = new THREE.Group(), k = knifeTpl(sk.id).clone(); k.position.y = 1.2; wrap.add(k); wrap.rotation.z = -0.75; sc.add(wrap); renderer.render(sc, cam); thumbs[sk.id] = canvas.toDataURL('image/png'); sc.remove(wrap); });
  renderer.setPixelRatio(pr); resize(); renderer.render(scene, camera); return thumbs;
}
function skinUnlocked(sk) { return S.owned.includes(sk.id) || (sk.cost.t === 'level' && S.level >= sk.cost.v) || (sk.cost.t === 'vip' && S.vip); }
function openKnives() {
  const th = makeThumbs(), grid = $('#knifeGrid'); grid.innerHTML = ''; $('#kCoins').textContent = fmtN(S.coins); $('#kGems').textContent = S.gems;
  SKINS.forEach(sk => {
    const own = skinUnlocked(sk), eq = S.skin === sk.id, d = document.createElement('div');
    d.className = 'skin' + (eq ? ' eq' : '') + (own ? '' : ' locked');
    const price = sk.cost.t === 'coins' ? `<i class="coin sm"></i>${fmtN(sk.cost.v)}` : sk.cost.t === 'gems' ? `<i class="gem sm"></i>${sk.cost.v}` : sk.cost.t === 'level' ? `🔒 Reach level ${sk.cost.v}` : sk.cost.t === 'vip' ? '👑 VIP only' : '';
    d.innerHTML = `<span class="rar r-${sk.rar}">${sk.rar}</span><img src="${th[sk.id]}" alt=""><div class="nm">${sk.name}</div><div class="pr">${eq ? '✅ Equipped' : own ? 'Tap to equip' : price}</div>`;
    d.onclick = () => {
      if (own) { if (!S.owned.includes(sk.id)) S.owned.push(sk.id); S.skin = sk.id; save(); SFX.ui(); }
      else if (sk.cost.t === 'coins' && S.coins >= sk.cost.v) { S.coins -= sk.cost.v; S.owned.push(sk.id); S.skin = sk.id; save(); SFX.coin(); toast('Unlocked ' + sk.name + '!'); }
      else if (sk.cost.t === 'gems' && S.gems >= sk.cost.v) { S.gems -= sk.cost.v; S.owned.push(sk.id); S.skin = sk.id; save(); SFX.coin(); toast('Unlocked ' + sk.name + '!'); }
      else if (sk.cost.t === 'vip') { closeAll(); openStore('offers'); return; }
      else if (sk.cost.t === 'level') { toast('Reach level ' + sk.cost.v + ' to unlock'); return; }
      else { toast(sk.cost.t === 'coins' ? `Need ${sk.cost.v - S.coins} more coins` : `Need ${sk.cost.v - S.gems} more gems`); return; }
      menuScene(); openKnives(); refreshHome();
    };
    grid.appendChild(d);
  });
  openModal('mKnives');
}

/* ---------- Store (IAP + ad rewards) ---------- */
const IAP = {
  starter_pack: { em: '🎁', t: 'Starter Pack', d: '3000 coins + 60 gems + 5 of each power-up + Ocean & Ruby knives', price: '$1.99', big: true, once: true, r: { coins: 3000, gems: 60, power: { slow: 5, shield: 5, aim: 5 } }, skins: ['ocean', 'ruby'] },
  vip_king: { em: '👑', t: 'VIP King', d: 'No ads forever • x2 coins • Unlimited lives • Royal Crown knife', price: '$4.99', big: true, once: true, vip: true },
  remove_ads: { em: '🚫', t: 'No Ads', d: 'Remove banners & pop-up ads', price: '$2.99', once: true, noAds: true },
  coins_small: { em: '💰', t: '1,500 Coins', d: 'Handful of coins', price: '$0.99', r: { coins: 1500 } },
  coins_medium: { em: '💰💰', t: '8,000 Coins', d: '+60% bonus', price: '$4.99', r: { coins: 8000 } },
  coins_large: { em: '🏦', t: '20,000 Coins', d: 'Best value', price: '$9.99', r: { coins: 20000 } },
  gems_small: { em: '💎', t: '80 Gems', d: 'Revive & unlock skins', price: '$0.99', r: { gems: 80 } },
  gems_large: { em: '💎💎', t: '500 Gems', d: '+25% bonus', price: '$4.99', r: { gems: 500 } },
};
function grantIAP(sku, restored) {
  const it = IAP[sku]; if (!it) return;
  if (it.once && S.iap[sku]) { if (it.vip) S.vip = true; if (it.noAds) S.noAds = true; save(); return; }
  if (it.once) S.iap[sku] = true;
  if (it.vip) { S.vip = true; S.noAds = true; if (!S.owned.includes('crown')) S.owned.push('crown'); }
  if (it.noAds) S.noAds = true;
  if (it.skins) it.skins.forEach(s => { if (!S.owned.includes(s)) S.owned.push(s); });
  if (it.r) grant(it.r);
  save(); Ads.banner($('#home').classList.contains('on'));
  if (!restored) { info(it.em, 'Thank you!', it.t + ' added to your account.', it.r || {}); SFX.fanfare(); }
  if ($('#mStore').classList.contains('on')) renderStore(); refreshHome();
}
function ensureAdFree() { if (S.adFree.day !== today()) { S.adFree = { day: today(), coins: 0, gems: 0 }; save(); } }
let storeTab = 'offers';
function iapCard(sku) {
  const it = IAP[sku], owned = it.once && S.iap[sku];
  return `<div class="iap${it.big ? ' big' : ''}${owned ? ' owned' : ''}" data-sku="${sku}"><div class="em">${it.em}</div><div class="t">${it.t}</div><div class="d">${it.d}</div><div class="price">${owned ? 'Owned' : (PRICES[sku] || it.price)}</div></div>`;
}
function renderStore() {
  ensureAdFree(); const g = $('#storeGrid'); let h = '';
  $$('#mStore .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === storeTab));
  if (storeTab === 'offers') { h += iapCard('starter_pack') + iapCard('vip_king') + iapCard('remove_ads'); h += `<div class="iap" data-free="coins"><div class="em">📺</div><div class="t">+150 Coins</div><div class="d">Free (${5 - S.adFree.coins}/5 today)</div><div class="price ad">▶ Watch</div></div>`; }
  if (storeTab === 'coins') { h += iapCard('coins_small') + iapCard('coins_medium') + iapCard('coins_large'); h += `<div class="iap" data-ex="10"><div class="em">🔄</div><div class="t">500 Coins</div><div class="d">Exchange gems</div><div class="price">10 💎</div></div>`; h += `<div class="iap big" data-ex="50"><div class="em">🔄</div><div class="t">3,000 Coins</div><div class="d">Exchange gems</div><div class="price">50 💎</div></div>`; }
  if (storeTab === 'gems') { h += iapCard('gems_small') + iapCard('gems_large'); h += `<div class="iap big" data-free="gems"><div class="em">📺</div><div class="t">+3 Gems</div><div class="d">Free (${3 - S.adFree.gems}/3 today)</div><div class="price ad">▶ Watch</div></div>`; }
  if (storeTab === 'power') Object.entries(POWERS).forEach(([id, p]) => { h += `<div class="iap" data-pw="${id}"><div class="em">${p.em}</div><div class="t">${p.name} x3</div><div class="d">You have ${S.power[id] || 0}</div><div class="price">${p.price} 🪙</div></div>`; });
  if (storeTab === 'power') h += `<div class="iap" data-pwad="1"><div class="em">📺</div><div class="t">Random x1</div><div class="d">Free power-up</div><div class="price ad">▶ Watch</div></div>`;
  g.innerHTML = h;
  $('#storeNote').textContent = IS_NATIVE ? 'Purchases are processed securely by Google Play.' : 'Web preview: real purchases work in the Android app.';
  g.querySelectorAll('[data-sku]').forEach(el => el.onclick = () => { SFX.ui(); if (IS_NATIVE) NB.purchase(el.dataset.sku); else toast('Purchases work in the Android app'); });
  g.querySelectorAll('[data-free]').forEach(el => el.onclick = () => {
    const k = el.dataset.free, lim = k === 'coins' ? 5 : 3; if (S.adFree[k] >= lim) { toast('Come back tomorrow for more'); return; }
    Ads.rewarded(() => { S.adFree[k]++; grant(k === 'coins' ? { coins: 150 } : { gems: 3 }); toast(k === 'coins' ? '+150 coins!' : '+3 gems!'); renderStore(); });
  });
  g.querySelectorAll('[data-ex]').forEach(el => el.onclick = () => { const n = +el.dataset.ex; if (S.gems < n) { toast('Not enough gems'); return; } S.gems -= n; grant({ coins: n === 10 ? 500 : 3000 }); toast('Exchanged!'); renderStore(); });
  g.querySelectorAll('[data-pw]').forEach(el => el.onclick = () => { const p = POWERS[el.dataset.pw]; if (S.coins < p.price) { toast('Not enough coins'); return; } S.coins -= p.price; grant({ power: { [el.dataset.pw]: 3 } }); renderStore(); });
  g.querySelectorAll('[data-pwad]').forEach(el => el.onclick = () => Ads.rewarded(() => { const id = ['slow', 'shield', 'aim'][Math.floor(Math.random() * 3)]; grant({ power: { [id]: 1 } }); toast('+1 ' + POWERS[id].name); renderStore(); }));
}
function openStore(tab = 'offers') { storeTab = tab; renderStore(); openModal('mStore'); }

/* ---------- Level map ---------- */
let mapWorld = 0;
function openMap() {
  mapWorld = worldOf(S.level); renderMap();
  $('#home').classList.remove('on'); $('#map').classList.add('on');
}
function renderMap() {
  const maxW = Math.max(9, worldOf(S.level) + 1), tabs = $('#worldTabs'); tabs.innerHTML = '';
  for (let w = 0; w <= maxW; w++) { const t = document.createElement('div'); const lock = w * LPW > S.level; t.className = 'wtab' + (w === mapWorld ? ' on' : '') + (lock ? ' lock' : ''); t.textContent = (lock ? '🔒 ' : '') + (w + 1) + '. ' + worldName(w); t.onclick = () => { mapWorld = w; SFX.ui(); renderMap(); }; tabs.appendChild(t); }
  setTimeout(() => { const on = tabs.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 0);
  setTheme(mapWorld); $('#mapTitle').textContent = worldName(mapWorld);
  $('#mapStars').textContent = Object.values(S.stars).reduce((a, b) => a + b, 0);
  const grid = $('#levelGrid'); grid.innerHTML = '';
  for (let i = 0; i < LPW; i++) {
    const L = mapWorld * LPW + i, d = document.createElement('div'), boss = (i + 1) % 5 === 0, st = S.stars[L] || 0, lock = L > S.level;
    d.className = 'lv' + (boss ? ' boss' : '') + (L === S.level ? ' cur' : '') + (lock ? ' lock' : '');
    d.innerHTML = (boss ? `<span class="bi">${i === LPW - 1 ? '👑' : '💀'}</span>` : '') + (lock ? '🔒' : (L + 1)) + `<span class="st">${lock ? '' : '⭐'.repeat(st) + '<span style="opacity:.3">' + '⭐'.repeat(3 - st) + '</span>'}</span>`;
    d.onclick = () => { if (lock) { toast('Clear level ' + (S.level + 1) + ' first'); return; } SFX.ui(); startCampaign(L); };
    grid.appendChild(d);
  }
}

/* ================= UI HELPERS ================= */
function openModal(id) { $('#' + id).classList.add('on'); }
function closeModal(id) { $('#' + id).classList.remove('on'); if (id === 'mPower' || id === 'mSettings') { if (G.state === 'pause' && !$('#mPause').classList.contains('on')) G.state = 'play'; } refreshHome(); }
function closeAll() { $$('.modal.on').forEach(m => m.classList.remove('on')); }
let toastT; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2000); }
let infoCb = null;
function info(em, title, msg, r, cb) { $('#infoEm').textContent = em; $('#infoTitle').textContent = title; $('#infoMsg').textContent = msg; $('#infoRewards').innerHTML = r ? rewardHTML(r) : ''; infoCb = cb || null; openModal('mInfo'); }
function flashScreen(o, col = '#fff') { const f = $('#flash'); f.style.background = col; f.style.transition = 'none'; f.style.opacity = o; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity .4s'; f.style.opacity = 0; })); }
function banner(t, sub, boss) { const b = $('#banner'); b.innerHTML = t + (sub ? `<small>${sub}</small>` : ''); b.className = boss ? 'boss' : ''; void b.offsetWidth; b.classList.add('show'); }
function showCombo(n) { const c = $('#combo'); c.textContent = (n >= 6 ? '🔥 ' : '') + 'COMBO x' + n; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); }
function toScreen(wp) { const v = wp.clone().project(camera), r = canvas.getBoundingClientRect(), app = $('#app').getBoundingClientRect(); return { x: r.left - app.left + (v.x + 1) / 2 * r.width, y: r.top - app.top + (1 - v.y) / 2 * r.height }; }
function floatText(t, wp, col, big) {
  const p = toScreen(wp), el = document.createElement('div'); el.className = 'float'; el.textContent = t; el.style.color = col; if (big) el.style.fontSize = '32px';
  el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; $('#app').appendChild(el); setTimeout(() => el.remove(), 950);
}
function flyCoins(n) {
  const from = toScreen(new THREE.Vector3(0, FRUIT_Y, 0)), pill = $('#hCoinPill').getBoundingClientRect(), app = $('#app').getBoundingClientRect();
  const tx = pill.left - app.left + 18, ty = pill.top - app.top + 18;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'coin flycoin'; c.style.left = from.x + rand(-60, 60) + 'px'; c.style.top = from.y + rand(-60, 60) + 'px'; $('#app').appendChild(c);
    setTimeout(() => { c.style.left = tx + 'px'; c.style.top = ty + 'px'; c.style.transform = 'translate(-50%,-50%) scale(.6)'; }, 30 + i * 50);
    setTimeout(() => { c.remove(); if (i % 2 === 0) SFX.coin(); }, 780 + i * 50);
  }
}
function knifeSVG(sk) { return `<svg viewBox="0 0 16 34"><path d="M8 0 L12 9 L12 19 L4 19 L4 8 Q5 3 8 0Z" fill="${sk.blade}"/><path d="M8 2 L8 19 L4 19 L4 8 Q5 4 8 2Z" fill="rgba(0,0,0,.18)"/><rect x="2" y="19" width="12" height="3" rx="1.5" fill="${sk.guard}"/><rect x="5.5" y="22" width="5" height="10" rx="2" fill="${sk.handle}"/><circle cx="8" cy="32.5" r="1.6" fill="${sk.guard}"/></svg>`; }
function buildKnifeStack() { $('#knifeStack').innerHTML = knifeSVG(skinById(S.skin)).repeat(G.cfg.knives); updateKnifeStack(); }
function updateKnifeStack() { const used = G.cfg.knives - G.knivesLeft; [...$('#knifeStack').children].forEach((el, i) => el.classList.toggle('used', i < used)); if (G.cfg.boss) $('#bossFill').style.width = (G.knivesLeft / G.cfg.knives * 100) + '%'; }
function updateHUD() {
  const c = G.cfg; $('#hCoins').textContent = fmtN(S.coins);
  if (G.mode === 'campaign') {
    $('#hLevel').textContent = 'LEVEL ' + (c.L + 1); $('#hWorld').textContent = worldName(c.w);
    const i = c.L % LPW, g0 = Math.floor(i / 5) * 5;
    $('#dots').innerHTML = [0, 1, 2, 3, 4].map(k => `<i class="${k === 4 ? 'boss ' : ''}${g0 + k < i ? 'done' : g0 + k === i ? 'cur' : ''}"></i>`).join('');
    $('#hSub').textContent = '';
  } else {
    $('#hLevel').textContent = G.mode === 'endless' ? 'SCORE ' + G.score : 'CHALLENGE'; $('#hWorld').textContent = G.mode === 'endless' ? 'Endless • Stage ' + (G.stage + 1) : 'Stage ' + (G.stage + 1) + ' / 5';
    $('#dots').innerHTML = G.mode === 'challenge' ? [0, 1, 2, 3, 4].map(k => `<i class="${k === 4 ? 'boss ' : ''}${k < G.stage ? 'done' : k === G.stage ? 'cur' : ''}"></i>`).join('') : '';
    $('#hSub').textContent = G.mode === 'endless' ? 'Best ' + S.bestEndless : '';
  }
  $('#bossbar').classList.toggle('on', !!c.boss); if (c.boss) { $('#bossName').textContent = (c.king ? '👑 ' : '💀 ') + FRUITS[c.fruit].name; $('#hSub').textContent = ''; }
}
function refreshHome() {
  regenHearts(); ensureSpin(); ensureMissions();
  $('#hHearts').textContent = S.vip ? '∞' : S.hearts; $('#hmCoins').textContent = fmtN(S.coins); $('#hmGems').textContent = fmtN(S.gems);
  $('#hHeartT').textContent = !S.vip && S.hearts < MAX_HEARTS ? fmtT(HEART_MS - (Date.now() - S.lastHeart)) : '';
  $('#hrtTimer').textContent = S.hearts < MAX_HEARTS ? 'Next life in ' + fmtT(HEART_MS - (Date.now() - S.lastHeart)) : '';
  const c = genLevel(S.level);
  $('#playSub').textContent = 'LEVEL ' + (S.level + 1) + (c.boss ? (c.king ? ' 👑' : ' 💀') : '');
  $('#endBest').textContent = 'Best ' + S.bestEndless;
  $('#dGift').classList.toggle('on', giftState().ready); $('#dSpin').classList.toggle('on', S.spin.free > 0);
  $('#dMissions').classList.toggle('on', missionsReady()); $('#dChal').classList.toggle('on', !(S.chal.day === today() && S.chal.done));
  $('#dStore').classList.toggle('on', !S.iap.starter_pack);
}
function pauseGame() { if (G.state !== 'play') return; G.state = 'pause'; openModal('mPause'); }
function resumeGame() { closeAll(); G.state = 'play'; }
function syncSettings() {
  $('#swSound').classList.toggle('on', S.sound); $('#swMusic').classList.toggle('on', S.music); $('#swVib').classList.toggle('on', S.vib);
  $$('#segGfx span').forEach(s => s.classList.toggle('on', s.dataset.v === S.gfx));
}

/* ================= EVENTS ================= */
const on = (sel, fn) => $(sel).addEventListener('click', e => { e.stopPropagation(); ac(); SFX.ui(); fn(e); });
on('#playBtn', () => startCampaign());
on('#endlessBtn', startEndless);
on('#challengeBtn', startChallenge);
on('#sGift', openGift); on('#sSpin', openSpin); on('#sMissions', () => { renderMissions(); openModal('mMissions'); });
on('#sKnives', openKnives); on('#sStore', () => openStore('offers')); on('#sMap', openMap);
on('#tCoins', () => openStore('coins')); on('#tGems', () => openStore('gems')); on('#tHearts', () => { if (!S.vip && S.hearts < MAX_HEARTS) openHearts(); else toast(S.vip ? 'VIP: unlimited lives 👑' : 'Lives are full ❤️'); });
on('#setBtn', () => { syncSettings(); openModal('mSettings'); });
on('#mapBack', showHome);
on('#pauseBtn', pauseGame);
on('#resumeBtn', resumeGame);
on('#pauseSet', () => { syncSettings(); openModal('mSettings'); });
on('#quitBtn', () => { closeAll(); if (G.mode === 'campaign') showHome(); else endRunOver(); });
on('#reviveAd', () => Ads.rewarded(revive));
on('#reviveGem', () => { if (S.gems < 15) return; S.gems -= 15; save(); revive(); });
on('#retryBtn', () => { loseHeart(); closeAll(); Ads.maybeInterstitial(); if (!S.vip && S.hearts <= 0) { showHome(); openHearts(); return; } startLevel(genLevel(G.cfg.L)); });
on('#failHome', failToHome);
on('#winNext', () => { closeAll(); Ads.maybeInterstitial(); startCampaign(S.level); });
on('#winHome', () => { Ads.maybeInterstitial(); showHome(); });
on('#overX2', () => Ads.rewarded(() => { const v = G.runCoins; S.coins += v; S.stats.earned += v; save(); $('#oCoins').textContent = v * 2; $('#overX2').style.display = 'none'; SFX.coin(); }));
on('#overAgain', () => { closeAll(); G.mode === 'endless' ? startEndless() : startChallenge(); });
on('#overHome', showHome);
on('#spinFree', () => { if (spinning || S.spin.free <= 0) return; S.spin.free--; save(); doSpin(); });
on('#spinAd', () => { if (spinning || S.spin.ads >= 4) return; Ads.rewarded(() => { S.spin.ads++; save(); doSpin(); }); });
on('#giftClaim', () => claimGift(1)); on('#giftClaim2', () => Ads.rewarded(() => claimGift(2)));
on('#hrtAd', () => Ads.rewarded(() => { S.hearts = Math.min(MAX_HEARTS, S.hearts + 1); save(); closeModal('mHearts'); toast('+1 ❤️'); refreshHome(); }));
on('#hrtGem', () => { if (S.gems < 20) return; S.gems -= 20; S.hearts = MAX_HEARTS; save(); closeModal('mHearts'); toast('Lives refilled ❤️'); refreshHome(); });
on('#powAd', () => Ads.rewarded(() => { const id = powerOpen; S.power[id] = (S.power[id] || 0) + 1; save(); closeModal('mPower'); updatePowers(); toast('+1 ' + POWERS[id].name); }));
on('#powBuy', () => { const id = powerOpen, p = POWERS[id]; if (S.coins < p.price) return; S.coins -= p.price; S.power[id] = (S.power[id] || 0) + 3; save(); closeModal('mPower'); updatePowers(); $('#hCoins').textContent = fmtN(S.coins); });
on('#swSound', () => { S.sound = !S.sound; save(); syncSettings(); });
on('#swMusic', () => { S.music = !S.music; save(); syncSettings(); S.music ? Music.start() : Music.stop(); });
on('#swVib', () => { S.vib = !S.vib; save(); syncSettings(); vib(30); });
$$('#segGfx span').forEach(s => s.addEventListener('click', () => { S.gfx = s.dataset.v; save(); syncSettings(); applyGfx(); SFX.ui(); }));
on('#howBtn', () => openModal('mHow'));
on('#rateBtn', () => { if (IS_NATIVE) NB.rateApp(); else toast('Thanks! ⭐'); });
on('#shareBtn', () => { const t = `I'm on level ${S.level + 1} in Fruit King! 🍉🔪 Can you beat me?`; if (IS_NATIVE) NB.share(t); else if (navigator.share) navigator.share({ text: t }).catch(() => {}); else toast('Share available in the app'); });
on('#restoreBtn', () => { if (IS_NATIVE) { NB.restorePurchases(); toast('Restoring purchases…'); } else toast('Available in the Android app'); });
$$('#mStore .tab').forEach(t => t.addEventListener('click', () => { storeTab = t.dataset.tab; SFX.ui(); renderStore(); }));
$$('[data-close]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); SFX.ui(); const m = b.closest('.modal'); closeModal(m.id); if (m.id === 'mInfo' && infoCb) { const cb = infoCb; infoCb = null; cb(); } }));
const pwBtn = (sel, id) => $(sel).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); ac(); usePower(id); });
pwBtn('#pwSlow', 'slow'); pwBtn('#pwShield', 'shield'); pwBtn('#pwAim', 'aim');
canvas.addEventListener('pointerdown', e => { e.preventDefault(); ac(); Music.start(); throwKnife(); });
document.addEventListener('pointerdown', () => { ac(); Music.start(); }, { once: true });
window.addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); throwKnife(); } if (e.code === 'Escape') window.fkBack(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.state === 'play') pauseGame(); Music.stop(); } else if (AC) Music.start(); });

/* ================= LOOP ================= */
const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
let last = performance.now(), uiTick = 0;
function update(dt) {
  if (G.state === 'pause') return;
  G.t += dt;
  if (G.slowT > 0) { G.slowT -= dt; if (G.slowT <= 0) { G.slowT = 0; $('#slowfx').classList.remove('on'); updatePowers(); } }
  const slow = G.slowT > 0 ? 0.4 : 1;
  if (G.state === 'menu') G.rot += 0.7 * dt;
  else if (G.cfg && (G.state === 'play' || G.state === 'fail')) G.rot += speedAt(G.cfg, G.t) * dt * slow;
  target.rotation.z = G.rot;
  G.pop = Math.min(1, G.pop + dt * 2.2);
  target.scale.setScalar(G.baseScale * Math.max(0.01, easeOutBack(G.pop)));
  G.bump *= Math.pow(0.0005, dt);
  target.position.y = G.baseY + G.bump + (G.state === 'menu' ? Math.sin(G.t * 1.6) * 0.12 : 0);
  target.rotation.x = G.state === 'menu' ? Math.sin(G.t * 0.8) * 0.12 : G.bump * 0.6;
  G.flash *= Math.pow(0.002, dt); if (G.fruit) G.fruit.faceMat.emissiveIntensity = G.flash * 0.18;
  if (G.cfg && G.cfg.boss && bossGlow.parent) bossGlow.material.opacity = 0.55 + Math.sin(G.t * 4) * 0.25;
  G.stuck.forEach(s => { const w = s.m.userData.wob; if (w > 0.01) { s.m.userData.wob = w * Math.pow(0.003, dt); s.m.userData.inner.rotation.x = Math.sin(G.t * 45) * w * 0.12; } });
  G.items.forEach(it => { if (it.type === 'gem' && it.m.userData.spin) it.m.userData.spin.rotation.y += dt * 3; });
  if (G.waiting) { const k = G.waiting; k.position.y += (k.userData.ty - k.position.y) * Math.min(1, dt * 16); k.rotation.y = Math.sin(G.t * 2) * 0.15; }
  if (G.flying && G.fruit) {
    const k = G.flying; k.position.y += 46 * dt; k.rotation.y *= 0.8;
    const hitY = target.position.y - G.fruit.R * target.scale.y + 0.42;
    if (k.position.y >= hitY) { k.position.y = hitY; resolveHit(k); }
  }
  if (G.aim && G.state === 'play' && G.fruit) {
    const a = angNorm(-Math.PI / 2 - target.rotation.z), bad = G.stuck.some(s => angDist(s.a, a) < knifeW() * 1.15);
    aimDot.visible = true; aimDot.position.set(0, target.position.y - G.fruit.R - 0.2, 0.9); aimDot.material.color.set(bad ? 0xff2a4a : 0x2eff7a);
  } else aimDot.visible = false;
  updateFx(dt);
  G.shake *= Math.pow(0.004, dt);
  camera.position.x = (Math.random() - 0.5) * G.shake; camera.position.y = CAM_Y + (Math.random() - 0.5) * G.shake;
  if ((uiTick += dt) > 1) { uiTick = 0; if ($('#home').classList.contains('on') || $('#mHearts').classList.contains('on')) refreshHome(); }
}
function loop(now) { requestAnimationFrame(loop); const dt = Math.min(0.033, (now - last) / 1000); last = now; update(dt); renderer.render(scene, camera); }

/* ================= BOOT ================= */
applyGfx(); ensureMissions(); ensureSpin(); menuScene(); refreshHome(); syncSettings();
requestAnimationFrame(loop);
const boot = () => { const ld = $('#loading'); if (!ld) return; ld.style.opacity = 0; setTimeout(() => { ld.remove(); Ads.banner(true); if (giftState().ready && S.stats.runs > 0) openGift(); }, 500); };
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(boot, 300));
window.__FK = { G, S, genLevel, startLevel, startCampaign, throwKnife, openChests, grantIAP };
})();
