'use strict';
/*
 * STARCHART — The Kestrel Survey of the Vesper Reach.
 * An original 3D space exploration game in one file:
 * fly the survey ship Kestrel around the star Aurelion, scan eight worlds,
 * manage fuel (skim the ringed giant Halo to refill), and chart the system.
 * Rendering: three.js (vendored). Sound: WebAudio synthesis only.
 */

// ---------------------------------------------------------------- utilities

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// ---------------------------------------------------------------- the chart

const STAR_NAME = 'Aurelion';

// One entry per world worth reaching. `find` is what the discovery log records.
const SITES = [
  { name: 'Cindervale', kind: 'Lava world', orbit: 36, size: 3.1, y: -2, angle: 0.6, speed: 0.020, spin: 0.30,
    color: 0xb33a1e, emissive: 0x571f08, data: 6, alloys: 24,
    find: 'Lava seas under a cracked basalt crust; bright metal veins cool in the open air.' },
  { name: 'Verdance', kind: 'Garden world', orbit: 54, size: 4.0, y: 2, angle: 2.4, speed: 0.015, spin: 0.22,
    color: 0x3f9e4d, emissive: 0x0a2e12, data: 22, alloys: 4,
    find: 'Breathable air, green continents, chlorophyll readings off the top of the chart.' },
  { name: 'Ochre Dunes', kind: 'Desert world', orbit: 72, size: 3.6, y: -3, angle: 4.4, speed: 0.012, spin: 0.18,
    color: 0xc98f3d, emissive: 0x2e1c05, data: 8, alloys: 16,
    find: 'Endless dunes over buried riverbeds, the sand salted red with iron oxide.' },
  { name: 'Pelagia', kind: 'Ocean world', orbit: 90, size: 4.4, y: 3, angle: 1.5, speed: 0.010, spin: 0.26,
    color: 0x2f6fd0, emissive: 0x081c3a, data: 20, alloys: 6,
    find: 'One endless ocean. On the second pass, something very large moved beneath us.' },
  { name: 'Halo', kind: 'Ringed gas giant', orbit: 124, size: 8.6, y: 0, angle: 5.5, speed: 0.007, spin: 0.10,
    color: 0xd9b36c, emissive: 0x2a1e06, data: 18, alloys: 0, gasGiant: true,
    find: 'A ringed giant of clean hydrogen cloud — the only fuel stop in the Reach.' },
  { name: 'Frostmere', kind: 'Ice world', orbit: 150, size: 3.8, y: -2, angle: 3.4, speed: 0.006, spin: 0.20,
    color: 0xbfe6ef, emissive: 0x11262c, data: 16, alloys: 8,
    find: 'A frozen sea over a warm black ocean; geysers write white script on the ice.' },
  { name: 'Ember Rift', kind: 'Volcanic world', orbit: 170, size: 3.4, y: 4, angle: 0.2, speed: 0.005, spin: 0.16,
    color: 0x5a2e22, emissive: 0x8a2408, data: 10, alloys: 22,
    find: 'Tectonic rifts glow for a thousand kilometres. Rich crust, angry planet.' },
  { name: 'The Pale Anomaly', kind: 'Anomaly', orbit: 198, size: 4.2, y: -4, angle: 2.9, speed: 0.004, spin: 0.06,
    color: 0x9a7bd8, emissive: 0x341a66, data: 40, alloys: 12,
    find: 'It reflects the scanner wrong on purpose. The readings resolve into a pattern.' },
];

const WORLD_EDGE = 262;      // soft wall of the surveyed volume
const SCAN_RANGE_PAD = 17;   // how far past a world's limb a scan still reaches
const FUEL_MAX = 100;

// ---------------------------------------------------------------- game state

const state = {
  data: 0, alloys: 0, fuel: FUEL_MAX,
  charted: new Set(), started: false, complete: false,
  time: 0, scoopCooldown: 0,
};

const ship = {
  pos: new THREE.Vector3(20, 4, 118),
  vel: new THREE.Vector3(),
  heading: Math.PI,          // facing the star to begin with
  thrustLevel: 0,
};

const shotParam = new URLSearchParams(window.location.search).get('shot');
const SHOT_MODE = shotParam !== null && /^[1-4]$/.test(shotParam);

// ---------------------------------------------------------------- audio (synth)

let audioCtx = null, engineOsc = null, engineGain = null, engineFilter = null;

function ensureAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  engineOsc = audioCtx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 46;
  engineFilter = audioCtx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 210;
  engineGain = audioCtx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(audioCtx.destination);
  engineOsc.start();
}

function setEngineSound(level) {
  if (!audioCtx || !engineGain) return;
  const t = audioCtx.currentTime;
  engineGain.gain.setTargetAtTime(level * 0.045, t, 0.09);
  engineOsc.frequency.setTargetAtTime(46 + level * 34, t, 0.09);
}

function tone(freqFrom, freqTo, dur, type, vol, delay) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol || 0.1, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function playScanSound() { tone(280, 1450, 0.55, 'sine', 0.12, 0); tone(560, 2900, 0.4, 'triangle', 0.05, 0.08); }
function playDiscoveryChime() { tone(659, 659, 0.22, 'sine', 0.11, 0); tone(880, 880, 0.34, 'sine', 0.11, 0.13); }
function playScoopSound() { tone(180, 520, 0.7, 'triangle', 0.1, 0); }
function playCompleteFanfare() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.4, 'sine', 0.11, i * 0.14)); }

// ---------------------------------------------------------------- three setup

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
document.getElementById('scene').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04070f);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 2400);

scene.add(new THREE.AmbientLight(0x51606e, 0.85));
const sunLight = new THREE.PointLight(0xffe2b0, 1.9, 0, 0);
scene.add(sunLight);

// A soft headlight rides with the camera, so a world the Kestrel closes on
// keeps its shape instead of going flat black on the side away from Aurelion.
const fillLight = new THREE.PointLight(0xbfd9ff, 0.45, 0, 0);
camera.add(fillLight);
scene.add(camera);

// ---------------------------------------------------------------- textures

function glowTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner); grad.addColorStop(0.35, outer); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function nebulaTexture(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const rand = mulberry32(rgb.length * 977 + rgb.charCodeAt(0));
  for (let i = 0; i < 26; i++) {
    const x = 40 + rand() * 176, y = 40 + rand() * 176, r = 26 + rand() * 70;
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, 'rgba(' + rgb + ',0.10)');
    grad.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  g.font = '700 52px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(45,212,191,0.9)'; g.shadowBlur = 16;
  g.fillStyle = '#e6fffa';
  g.fillText(text.toUpperCase(), 256, 56);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(17, 3.7, 1);
  return spr;
}

// ---------------------------------------------------------------- the system

function buildStarfield() {
  const rand = mulberry32(20261204);
  const N = 2600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const palette = [[1, 1, 1], [0.62, 0.85, 1], [1, 0.85, 0.63], [0.72, 1, 0.95]];
  for (let i = 0; i < N; i++) {
    const v = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    if (v.lengthSq() < 0.01) v.set(1, 0, 0);
    v.normalize().multiplyScalar(760 + rand() * 260);
    pos.set([v.x, v.y, v.z], i * 3);
    const p = palette[Math.floor(rand() * palette.length)], b = 0.45 + rand() * 0.55;
    col.set([p[0] * b, p[1] * b, p[2] * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true }));
  scene.add(stars);
}

function buildNebulae() {
  const defs = [
    { rgb: '45,212,191', pos: [-620, 190, -560], scale: 760 },
    { rgb: '148,110,255', pos: [540, -160, -680], scale: 840 },
    { rgb: '251,146,60', pos: [120, 320, -760], scale: 620 },
    { rgb: '59,130,246', pos: [-380, -300, 640], scale: 700 },
  ];
  for (const d of defs) {
    const mat = new THREE.SpriteMaterial({ map: nebulaTexture(d.rgb), transparent: true, opacity: 0.85, depthWrite: false });
    const spr = new THREE.Sprite(mat);
    spr.position.set(d.pos[0], d.pos[1], d.pos[2]);
    spr.scale.set(d.scale, d.scale, 1);
    scene.add(spr);
  }
}

function buildSun() {
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(9.5, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0xffc46b })
  );
  sun.name = 'sun';
  scene.add(sun);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,236,190,1)', 'rgba(255,150,50,0.55)'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.scale.set(95, 95, 1);
  scene.add(glow);
  const label = labelSprite(STAR_NAME);
  label.position.set(0, 15.5, 0);
  scene.add(label);
  return sun;
}

const planetMeshes = [];   // { site, group, mesh }

function buildPlanets() {
  for (const site of SITES) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(site.size, 22, 16),
      new THREE.MeshLambertMaterial({ color: site.color, emissive: site.emissive, flatShading: true })
    );
    group.add(mesh);

    if (site.gasGiant) {
      const band = new THREE.Mesh(
        new THREE.SphereGeometry(site.size * 1.01, 22, 16),
        new THREE.MeshLambertMaterial({ color: 0xb98d4f, emissive: 0x1c1204, flatShading: true, transparent: true, opacity: 0.55 })
      );
      band.scale.set(1, 0.45, 1);
      group.add(band);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(site.size * 1.45, site.size * 2.25, 48),
        new THREE.MeshBasicMaterial({ color: 0xe8cf9e, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
      );
      ring.rotation.x = Math.PI / 2 - 0.32;
      ring.rotation.y = 0.2;
      group.add(ring);
    }

    const label = labelSprite(site.name);
    label.position.set(0, site.size + 3.4, 0);
    group.add(label);
    scene.add(group);

    // orbit path
    const pts = [];
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * site.orbit, site.y, Math.sin(a) * site.orbit));
    }
    const orbitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x2b6f78, transparent: true, opacity: 0.4 })
    );
    scene.add(orbitLine);

    planetMeshes.push({ site, group, mesh });
  }
}

function buildAsteroidBelt() {
  const rand = mulberry32(777);
  const COUNT = 360;
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x8a7f72, emissive: 0x0c0a08, flatShading: true });
  const belt = new THREE.InstancedMesh(geo, mat, COUNT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  for (let i = 0; i < COUNT; i++) {
    const a = rand() * Math.PI * 2, r = 102 + rand() * 12;
    const p = new THREE.Vector3(Math.cos(a) * r, (rand() - 0.5) * 7, Math.sin(a) * r);
    e.set(rand() * 3, rand() * 3, rand() * 3); q.setFromEuler(e);
    const sc = 0.35 + rand() * 1.15;
    s.set(sc, sc * (0.6 + rand() * 0.7), sc);
    m.compose(p, q, s);
    belt.setMatrixAt(i, m);
  }
  belt.instanceMatrix.needsUpdate = true;
  scene.add(belt);
}

// ---------------------------------------------------------------- the ship

let engineGlow = null;

function buildShip() {
  const g = new THREE.Group();
  const hull = new THREE.MeshLambertMaterial({ color: 0xb9c7d1, emissive: 0x11161a, flatShading: true });
  const accent = new THREE.MeshLambertMaterial({ color: 0xe2703a, emissive: 0x2a0f02, flatShading: true });
  const dark = new THREE.MeshLambertMaterial({ color: 0x3d4a55, emissive: 0x05080a, flatShading: true });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 2.3, 8), hull);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.15, 8), accent);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.72;
  g.add(nose);

  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0x67e8f9, emissive: 0x155e6b, flatShading: true })
  );
  cockpit.scale.set(1, 0.62, 1.5);
  cockpit.position.set(0, 0.3, 0.55);
  g.add(cockpit);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.09, 0.85), dark);
  wing.position.z = -0.55;
  g.add(wing);
  for (const sideSign of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.9), accent);
    tip.position.set(sideSign * 1.6, 0, -0.55);
    g.add(tip);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.62), accent);
  fin.position.set(0, 0.42, -0.95);
  g.add(fin);

  const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.36, 0.5, 8), dark);
  engine.rotation.x = Math.PI / 2;
  engine.position.z = -1.38;
  g.add(engine);

  engineGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,220,170,1)', 'rgba(255,120,30,0.6)'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  engineGlow.position.z = -1.95;
  engineGlow.scale.set(1.2, 1.2, 1);
  g.add(engineGlow);

  scene.add(g);
  return g;
}

const shipMesh = buildShip();
buildStarfield();
buildNebulae();
const sunMesh = buildSun();
buildPlanets();
buildAsteroidBelt();

function sitePosition(site, t) {
  const a = site.angle + t * site.speed;
  return new THREE.Vector3(Math.cos(a) * site.orbit, site.y, Math.sin(a) * site.orbit);
}

function refreshPlanetPositions(t) {
  for (const p of planetMeshes) {
    p.group.position.copy(sitePosition(p.site, t));
    p.mesh.rotation.y = t * p.site.spin;
  }
  sunMesh.rotation.y = t * 0.01;
}

// ---------------------------------------------------------------- HUD & log

const el = (id) => document.getElementById(id);
const logList = el('log-list');

function gainText(site) {
  const parts = [];
  if (site.data) parts.push('+' + site.data + ' DATA');
  if (site.alloys) parts.push('+' + site.alloys + ' ALLOYS');
  if (site.gasGiant) parts.push('TANKS REFILLED');
  return parts.join(' · ');
}

function addLogEntry(html, fresh) {
  for (const old of logList.querySelectorAll('li.fresh')) old.classList.remove('fresh');
  const li = document.createElement('li');
  li.innerHTML = html;
  if (fresh) li.className = 'fresh';
  logList.prepend(li);
  while (logList.children.length > 6) logList.removeChild(logList.lastChild);
}

function logDiscovery(site) {
  addLogEntry('<b>' + site.name + '</b> — ' + site.find + ' <span class="gain">' + gainText(site) + '</span>', true);
}

function updateHUD() {
  el('res-data').textContent = String(state.data);
  el('res-alloys').textContent = String(state.alloys);
  el('res-fuel').textContent = String(Math.ceil(state.fuel));
  el('fuel-fill').style.width = clamp(state.fuel, 0, 100) + '%';
  el('sites-counter').textContent = 'SITES CHARTED ' + state.charted.size + ' / ' + SITES.length;
}

// ---------------------------------------------------------------- scanning

let scanRing = null, scanRingAge = 0;

function spawnScanRing(at) {
  if (scanRing) { scene.remove(scanRing); scanRing = null; }
  scanRing = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.05, 40),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  scanRing.position.copy(at);
  scanRingAge = 0;
  scene.add(scanRing);
}

function nearestSite(maxDist) {
  let best = null, bestD = Infinity;
  for (const p of planetMeshes) {
    const d = ship.pos.distanceTo(p.group.position);
    if (d < bestD) { bestD = d; best = p; }
  }
  return bestD <= maxDist ? { entry: best, dist: bestD } : null;
}

function chartSite(site, atPos) {
  state.charted.add(site.name);
  state.data += site.data;
  state.alloys += site.alloys;
  if (site.gasGiant) state.fuel = FUEL_MAX;
  logDiscovery(site);
  spawnScanRing(atPos);
  el('scan-flash').classList.add('on');
  setTimeout(() => el('scan-flash').classList.remove('on'), 90);
  playScanSound();
  setTimeout(playDiscoveryChime, 260);
  updateHUD();
  if (state.charted.size === SITES.length && !state.complete) {
    state.complete = true;
    el('banner').classList.remove('hidden');
    addLogEntry('<b>Vesper Reach fully charted.</b> Every world is on the map — the survey is complete. <span class="gain">SURVEY COMPLETE</span>', true);
    setTimeout(playCompleteFanfare, 350);
  }
}

function scoopFuel(site, atPos) {
  state.fuel = FUEL_MAX;
  state.scoopCooldown = 6;
  spawnScanRing(atPos);
  addLogEntry('<b>' + site.name + '</b> — Skimmed the upper clouds and siphoned clean hydrogen. <span class="gain">FUEL 100</span>', true);
  playScoopSound();
  updateHUD();
}

function tryInteract() {
  const near = nearestSite(999);
  if (!near) return;
  const { site } = near.entry;
  const range = site.size + SCAN_RANGE_PAD;
  if (near.dist > range) return;
  if (!state.charted.has(site.name)) chartSite(site, near.entry.group.position);
  else if (site.gasGiant && state.fuel < FUEL_MAX - 3 && state.scoopCooldown <= 0) scoopFuel(site, near.entry.group.position);
}

const promptEl = el('prompt');

function refreshPrompt() {
  if (!state.started || state.complete) { promptEl.classList.add('hidden'); return; }
  const near = nearestSite(999);
  let html = '', warn = false;
  if (near) {
    const { site } = near.entry;
    const range = site.size + SCAN_RANGE_PAD;
    if (near.dist <= range && !state.charted.has(site.name)) {
      html = site.gasGiant
        ? '<span class="key">E</span>SCAN HALO — CHART THE GIANT &amp; REFILL FUEL'
        : '<span class="key">E</span>SCAN ' + site.name.toUpperCase() + ' — ' + site.kind.toUpperCase();
    } else if (near.dist <= range && site.gasGiant && state.fuel < FUEL_MAX - 3) {
      html = '<span class="key">E</span>SKIM HALO — REFILL FUEL';
    }
  }
  if (!html && state.fuel <= 0.5) {
    html = 'TANKS EMPTY — DRIFT TO THE RINGED GIANT HALO AND SKIM ITS CLOUDS';
    warn = true;
  } else if (!html && state.fuel < 18) {
    html = 'FUEL LOW — HALO, THE RINGED GIANT, CAN REFILL YOUR TANKS';
    warn = true;
  }
  if (html) {
    promptEl.innerHTML = html;
    promptEl.classList.toggle('warn', warn);
    promptEl.classList.remove('hidden');
  } else {
    promptEl.classList.add('hidden');
  }
}

// ---------------------------------------------------------------- minimap

const mapCtx = el('minimap').getContext('2d');

function drawMinimap() {
  const S = 168, C = S / 2, R = 80, world = 215;
  mapCtx.clearRect(0, 0, S, S);
  mapCtx.fillStyle = 'rgba(4,12,20,0.65)';
  mapCtx.beginPath(); mapCtx.arc(C, C, R + 4, 0, 7); mapCtx.fill();
  mapCtx.strokeStyle = 'rgba(94,234,212,0.5)';
  mapCtx.lineWidth = 1;
  mapCtx.beginPath(); mapCtx.arc(C, C, R + 4, 0, 7); mapCtx.stroke();
  for (const p of planetMeshes) {
    mapCtx.strokeStyle = 'rgba(90,140,150,0.30)';
    mapCtx.beginPath(); mapCtx.arc(C, C, (p.site.orbit / world) * R, 0, 7); mapCtx.stroke();
  }
  mapCtx.fillStyle = '#ffc46b';
  mapCtx.beginPath(); mapCtx.arc(C, C, 4, 0, 7); mapCtx.fill();
  for (const p of planetMeshes) {
    const x = C + (p.group.position.x / world) * R;
    const y = C + (p.group.position.z / world) * R;
    const charted = state.charted.has(p.site.name);
    mapCtx.fillStyle = '#' + p.mesh.material.color.getHexString();
    mapCtx.beginPath(); mapCtx.arc(x, y, charted ? 4 : 3, 0, 7); mapCtx.fill();
    if (charted) { mapCtx.strokeStyle = '#f0fdfa'; mapCtx.beginPath(); mapCtx.arc(x, y, 5.5, 0, 7); mapCtx.stroke(); }
  }
  // the Kestrel, as a small arrow on its heading
  const sx = C + (ship.pos.x / world) * R, sy = C + (ship.pos.z / world) * R;
  const dx = Math.sin(ship.heading), dy = Math.cos(ship.heading);
  const px = -dy, py = dx;
  mapCtx.fillStyle = '#ffffff';
  mapCtx.beginPath();
  mapCtx.moveTo(sx + dx * 6, sy + dy * 6);
  mapCtx.lineTo(sx - dx * 4 + px * 3.4, sy - dy * 4 + py * 3.4);
  mapCtx.lineTo(sx - dx * 4 - px * 3.4, sy - dy * 4 - py * 3.4);
  mapCtx.closePath(); mapCtx.fill();
}

// ---------------------------------------------------------------- input

const keys = {};
let dragYaw = 0, dragPitch = 0, zoomDist = 14, dragging = false, lastX = 0, lastY = 0;

window.addEventListener('keydown', (ev) => {
  keys[ev.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  if (ev.code === 'KeyE' && state.started && !SHOT_MODE) { ensureAudio(); tryInteract(); }
  if (state.started) ensureAudio();
});
window.addEventListener('keyup', (ev) => { keys[ev.code] = false; });

renderer.domElement.addEventListener('pointerdown', (ev) => {
  dragging = true; lastX = ev.clientX; lastY = ev.clientY;
  if (state.started) ensureAudio();
});
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', (ev) => {
  if (!dragging) return;
  dragYaw -= (ev.clientX - lastX) * 0.005;
  dragPitch = clamp(dragPitch + (ev.clientY - lastY) * 0.004, -0.55, 0.85);
  lastX = ev.clientX; lastY = ev.clientY;
});
window.addEventListener('wheel', (ev) => { zoomDist = clamp(zoomDist + ev.deltaY * 0.02, 8, 30); }, { passive: true });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

el('launch-btn').addEventListener('click', () => {
  state.started = true;
  el('start-overlay').classList.add('gone');
  ensureAudio();
  addLogEntry('<b>Kestrel</b> — Survey begun. Eight worlds around ' + STAR_NAME + ' wait to be charted.', true);
});

// ---------------------------------------------------------------- flight

function updateFlight(dt) {
  const turning = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  ship.heading += turning * 1.55 * dt;

  const boost = keys.ShiftLeft || keys.ShiftRight;
  let thrust = 0;
  if ((keys.KeyW || keys.ArrowUp) && state.fuel > 0) thrust = boost ? 1.8 : 1;
  if ((keys.KeyS || keys.ArrowDown) && state.fuel > 0) thrust = -0.55;

  const fwd = new THREE.Vector3(Math.sin(ship.heading), 0, Math.cos(ship.heading));
  if (thrust !== 0) {
    ship.vel.addScaledVector(fwd, thrust * 30 * dt);
    state.fuel = Math.max(0, state.fuel - (boost && thrust > 0 ? 2.5 : 1.35) * dt);
  }
  ship.thrustLevel = lerp(ship.thrustLevel, Math.abs(thrust), 1 - Math.exp(-8 * dt));

  ship.vel.multiplyScalar(Math.exp(-0.5 * dt));
  if (ship.vel.length() > 62) ship.vel.setLength(62);
  ship.pos.addScaledVector(ship.vel, dt);

  // keep the ship out of the worlds themselves, and inside the surveyed volume
  for (const p of planetMeshes) {
    const d = ship.pos.distanceTo(p.group.position);
    const min = p.site.size + 2.2;
    if (d < min && d > 0.001) {
      const push = p.group.position.clone().sub(ship.pos).multiplyScalar(-1).normalize();
      ship.pos.copy(p.group.position).addScaledVector(push, min);
      ship.vel.multiplyScalar(0.6);
    }
  }
  const rr = Math.hypot(ship.pos.x, ship.pos.z);
  if (rr > WORLD_EDGE) {
    ship.pos.x *= WORLD_EDGE / rr; ship.pos.z *= WORLD_EDGE / rr;
    ship.vel.multiplyScalar(0.7);
  }
  ship.pos.y = clamp(ship.pos.y, -30, 40);

  shipMesh.position.copy(ship.pos);
  shipMesh.rotation.y = ship.heading;
  const glowScale = 0.7 + ship.thrustLevel * 1.6 + Math.sin(state.time * 31) * 0.08;
  engineGlow.scale.set(glowScale, glowScale, 1);
  setEngineSound(state.started && !SHOT_MODE ? ship.thrustLevel : 0);

  const speed = ship.vel.length();
  el('speed-readout').textContent =
    'VEL ' + speed.toFixed(1) + ' · ' + (ship.thrustLevel > 0.15 ? 'THRUSTING' : 'DRIFT CALM');
}

// ---------------------------------------------------------------- camera

let shotCamera = null;   // { pos, look } while a screenshot scene is staged

function updateCamera(dt) {
  if (shotCamera) {
    camera.position.copy(shotCamera.pos);
    camera.lookAt(shotCamera.look);
    return;
  }
  const back = ship.heading + Math.PI + dragYaw;
  const pitch = 0.34 + dragPitch;
  const off = new THREE.Vector3(
    Math.sin(back) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(back) * Math.cos(pitch)
  ).multiplyScalar(zoomDist);
  const target = ship.pos.clone().add(off).add(new THREE.Vector3(0, 2.2, 0));
  camera.position.lerp(target, 1 - Math.exp(-6 * dt));
  const ahead = ship.pos.clone().add(new THREE.Vector3(Math.sin(ship.heading) * 7, 1.2, Math.cos(ship.heading) * 7));
  camera.lookAt(ahead);
}

// ---------------------------------------------------------------- main loop

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!SHOT_MODE) state.time += dt;
  state.scoopCooldown = Math.max(0, state.scoopCooldown - dt);

  refreshPlanetPositions(state.time);
  if (state.started && !SHOT_MODE) updateFlight(dt);
  else {
    shipMesh.position.copy(ship.pos);
    shipMesh.rotation.y = ship.heading;
    const s = 0.9 + Math.sin(state.time * 2.2) * 0.12;
    engineGlow.scale.set(s, s, 1);
  }

  if (scanRing) {
    scanRingAge += dt;
    const k = scanRingAge / 1.15;
    if (k >= 1) { scene.remove(scanRing); scanRing = null; }
    else {
      const sc = 1 + k * 26;
      scanRing.scale.set(sc, sc, sc);
      scanRing.material.opacity = 0.9 * (1 - k);
      scanRing.lookAt(camera.position);
    }
  }

  updateCamera(dt);
  refreshPrompt();
  drawMinimap();
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- screenshots
// ?shot=1..4 stages a fixed, believable mid-survey scene so the entry's
// screenshots are real renders of this exact code, identical on every load.

const SHOT_TIME = 46;

const SHOT_LOG_ORDER = ['Cindervale', 'Verdance', 'Ochre Dunes', 'Pelagia', 'Halo', 'Frostmere', 'Ember Rift', 'The Pale Anomaly'];

function stageLog(chartedNames) {
  logList.innerHTML = '';
  const inOrder = SHOT_LOG_ORDER.filter((n) => chartedNames.includes(n));
  for (const name of inOrder) {
    const site = SITES.find((s) => s.name === name);
    addLogEntry('<b>' + site.name + '</b> — ' + site.find + ' <span class="gain">' + gainText(site) + '</span>', false);
  }
}

function stageShipNear(siteName, dist, lift, side, sunward) {
  const site = SITES.find((s) => s.name === siteName);
  const c = sitePosition(site, SHOT_TIME);
  // Approach from the sunward side and the camera sees the lit face of the
  // world; approach from outside and it is looking at the night side.
  const dir = new THREE.Vector3(c.x, 0, c.z).normalize();
  if (sunward) dir.multiplyScalar(-1);
  const tangent = new THREE.Vector3(-dir.z, 0, dir.x);
  ship.pos.copy(c).addScaledVector(dir, dist).addScaledVector(tangent, side || 0);
  ship.pos.y = c.y + lift;
  const toSite = c.clone().sub(ship.pos);
  ship.heading = Math.atan2(toSite.x, toSite.z);
  return { site, center: c };
}

function stageShot(n) {
  state.time = SHOT_TIME;
  state.started = true;
  el('start-overlay').classList.add('gone');
  refreshPlanetPositions(SHOT_TIME);

  if (n === 1) {
    // Cover: the wide system view — star, orbits, belt and worlds, Kestrel in frame.
    const charted = ['Cindervale', 'Verdance', 'Ochre Dunes', 'Pelagia'];
    state.charted = new Set(charted);
    state.data = 145; state.alloys = 62; state.fuel = 71;
    // Foreground, clear of the belt, so the Kestrel reads against the system.
    ship.pos.set(120, 46, 176);
    ship.heading = Math.atan2(-ship.pos.x, -ship.pos.z) + 0.3;
    shotCamera = { pos: new THREE.Vector3(150, 88, 218), look: new THREE.Vector3(-6, 0, 6) };
    stageLog(charted);
  } else if (n === 2) {
    // In scan range of Verdance, prompt showing.
    const charted = ['Cindervale', 'Ochre Dunes', 'Pelagia', 'Frostmere'];
    state.charted = new Set(charted);
    state.data = 118; state.alloys = 47; state.fuel = 64;
    const st = stageShipNear('Verdance', 16, 3.5, 4, true);
    shotCamera = {
      pos: ship.pos.clone().add(new THREE.Vector3(-Math.sin(ship.heading) * 21, 7, -Math.cos(ship.heading) * 21)),
      look: st.center.clone().add(new THREE.Vector3(0, 1, 0)),
    };
    stageLog(charted);
  } else if (n === 3) {
    // Halo, the ringed giant: the fuel stop, tanks low.
    const charted = ['Cindervale', 'Verdance', 'Ochre Dunes', 'Pelagia', 'Frostmere'];
    state.charted = new Set(charted);
    state.data = 167; state.alloys = 58; state.fuel = 38;
    const st = stageShipNear('Halo', 20, 7, 5, true);
    shotCamera = {
      pos: ship.pos.clone().add(new THREE.Vector3(-Math.sin(ship.heading) * 20, 8, -Math.cos(ship.heading) * 20)),
      look: st.center.clone(),
    };
    stageLog(charted);
  } else {
    // The last world found: survey complete, banner up.
    const charted = SHOT_LOG_ORDER.slice();
    state.charted = new Set(charted);
    state.data = 342; state.alloys = 121; state.fuel = 83;
    state.complete = true;
    const st = stageShipNear('The Pale Anomaly', 19, 5, 5, true);
    shotCamera = {
      pos: ship.pos.clone().add(new THREE.Vector3(-Math.sin(ship.heading) * 20, 7, -Math.cos(ship.heading) * 20)),
      // aim a touch high so the world sits low and the banner owns the sky
      look: st.center.clone().add(new THREE.Vector3(0, 3, 0)),
    };
    stageLog(charted);
    addLogEntry('<b>Vesper Reach fully charted.</b> Every world is on the map — the survey is complete. <span class="gain">SURVEY COMPLETE</span>', true);
    el('banner').classList.remove('hidden');
  }

  shipMesh.position.copy(ship.pos);
  shipMesh.rotation.y = ship.heading;
  updateHUD();
  refreshPrompt();
  drawMinimap();
}

if (SHOT_MODE) {
  stageShot(Number(shotParam));
  // a few frames for textures and sprites to settle, then signal readiness
  let frames = 0;
  const settle = setInterval(() => {
    frames++;
    if (frames >= 6) { clearInterval(settle); window.__shotReady = true; }
  }, 90);
}

updateHUD();
animate();
