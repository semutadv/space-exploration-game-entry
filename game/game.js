// STARCHART — The Kestrel Survey of the Vesper Reach.
//
// A 3D space exploration game in one file: pilot the survey ship Kestrel
// around the star Aurelion, scan eight original worlds to fill the
// discovery log, earn DATA and ALLOYS, and mind the FUEL — the ringed
// giant Halo is the only gas station in the Reach.
//
// Everything is procedural: planet surfaces are painted onto canvases at
// load, the ship is built from primitives, and the sounds are synthesized
// with WebAudio. No network requests, no external assets beyond the
// vendored three.min.js that index.html loads before this file.

(function () {
  'use strict';

  // ---------------------------------------------------------------
  // Deterministic randomness: one seeded stream builds the whole
  // system, so every load — and every screenshot mode — is identical.
  // ---------------------------------------------------------------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rng = mulberry32(20261204);
  function rand(min, max) { return min + rng() * (max - min); }
  // A uniform random direction (three r128 has no randomDirection).
  function randomDir() {
    const u = rng() * 2 - 1, a = rng() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a));
  }

  // ---------------------------------------------------------------
  // The eight worlds of the Vesper Reach. Each entry is everything
  // the game needs to build, chart and write about one world.
  // ---------------------------------------------------------------
  const WORLDS = [
    { id: 'PYRRHOS',   name: 'Pyrrhos',       kind: 'lava',     orbit: 34,  radius: 3.4,  angle: 0.7,  color: 0xff5a2a, css: '#ff7a45', data: 22, alloys: 16,
      find: 'Rivers of basalt still run between black glass plains.' },
    { id: 'VERDANCE',  name: 'Verdance',      kind: 'garden',   orbit: 52,  radius: 4.6,  angle: 2.5,  color: 0x3fae5a, css: '#57c96e', data: 24, alloys: 6,
      find: 'Continent-spanning forests under a breathable sky.' },
    { id: 'OCHRE',     name: 'Ochre',         kind: 'desert',   orbit: 72,  radius: 3.8,  angle: 4.4,  color: 0xd9a04a, css: '#e0aa54', data: 18, alloys: 14,
      find: 'Dune seas and a canyon you could lose a fleet in.' },
    { id: 'PELAGIA',   name: 'Pelagia',       kind: 'ocean',    orbit: 92,  radius: 4.4,  angle: 1.2,  color: 0x2a7fd4, css: '#4d9de0', data: 20, alloys: 4,
      find: 'One endless ocean; something large moved under the swell.' },
    { id: 'HALO',      name: 'Halo',          kind: 'giant',    orbit: 122, radius: 10.5, angle: 5.5,  color: 0xd9b380, css: '#e3c491', data: 30, alloys: 12,
      find: 'A ringed giant. Scoop its upper clouds to refill the tanks.' },
    { id: 'FROSTMERE', name: 'Frostmere',     kind: 'ice',      orbit: 146, radius: 4.2,  angle: 3.3,  color: 0xbfe6f2, css: '#cdeefb', data: 26, alloys: 10,
      find: 'Fissured ice over a dark, warm, hidden sea.' },
    { id: 'CINDERVALE', name: 'Cindervale',   kind: 'volcanic', orbit: 164, radius: 3.6,  angle: 0.2,  color: 0x9a4a38, css: '#c96a4a', data: 24, alloys: 18,
      find: 'Ash fields, lava lakes and rich volcanic ore.' },
    { id: 'ANOMALY',   name: 'Pale Anomaly',  kind: 'anomaly',  orbit: 182, radius: 3.0,  angle: 5.9,  color: 0xc9a6ff, css: '#d3b3ff', data: 40, alloys: 5,
      find: 'It is not a planet. It was watching the scanner back.' },
  ];
  const SCAN_RANGE_PAD = 26;   // how far past a world's surface a scan reaches
  const SCAN_SECONDS = 2.2;    // holding a scan to completion
  const HALO_REFILL_PAD = 30;  // skimming this close to Halo tops up the tanks

  // ---------------------------------------------------------------
  // Canvas painting helpers: every texture in the game is drawn
  // here at load — surfaces, glows, labels, the ring, the comet.
  // ---------------------------------------------------------------
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  }
  function canvasTexture(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  // A soft radial glow, white at the heart and gone at the rim;
  // tinted per use by the sprite material's colour.
  function glowTexture() {
    const [c, g] = makeCanvas(128, 128);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return canvasTexture(c);
  }
  // A blotchy nebula puff: several overlapping soft blobs.
  function nebulaTexture() {
    const [c, g] = makeCanvas(256, 256);
    for (let i = 0; i < 26; i++) {
      const x = rand(40, 216), y = rand(40, 216), r = rand(24, 78);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    return canvasTexture(c);
  }
  // A name label that floats over a world.
  function labelSprite(text, cssColor) {
    const [c, g] = makeCanvas(320, 80);
    g.font = '700 40px "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.shadowColor = 'rgba(0,0,0,0.95)';
    g.shadowBlur = 10;
    g.fillStyle = cssColor;
    g.fillText(text.toUpperCase(), 160, 50);
    const tex = canvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(19, 4.75, 1);
    return sprite;
  }

  // ---------------------------------------------------------------
  // Per-kind surface painters. Each fills a 512x256 canvas that
  // wraps a sphere; trng is a private seeded stream per world so
  // surfaces are stable and different from each other.
  // ---------------------------------------------------------------
  function blotch(g, trng, n, colors, rMin, rMax, w, h) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[Math.floor(trng() * colors.length)];
      g.globalAlpha = 0.12 + trng() * 0.3;
      const x = trng() * w, y = trng() * h, r = rMin + trng() * (rMax - rMin);
      g.beginPath();
      g.ellipse(x, y, r, r * (0.45 + trng() * 0.5), trng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  function crackLines(g, trng, n, color, w, h, width) {
    g.strokeStyle = color;
    for (let i = 0; i < n; i++) {
      g.globalAlpha = 0.35 + trng() * 0.5;
      g.lineWidth = width * (0.5 + trng());
      let x = trng() * w, y = trng() * h;
      g.beginPath(); g.moveTo(x, y);
      const segs = 3 + Math.floor(trng() * 4);
      for (let s = 0; s < segs; s++) {
        x += (trng() - 0.5) * 90; y += (trng() - 0.5) * 44;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function paintSurface(kind, baseCss) {
    const W = 512, H = 256;
    const [c, g] = makeCanvas(W, H);
    const trng = mulberry32(baseCss.length * 7919 + kind.length * 131 + W);
    g.fillStyle = baseCss;
    g.fillRect(0, 0, W, H);
    if (kind === 'garden') {
      g.fillStyle = '#1d5f9e'; g.fillRect(0, 0, W, H); // deep ocean under it all
      blotch(g, trng, 40, ['#2c7a3e', '#3f9e52', '#57b96a', '#256b46'], 16, 58, W, H); // continents
      blotch(g, trng, 14, ['#c9bd8a'], 5, 14, W, H);   // dry coasts and deltas
      g.fillStyle = 'rgba(240,248,255,0.9)';           // polar caps
      g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12);
      for (let i = 0; i < 34; i++) {                   // a soft, broken cloud shell
        g.fillStyle = '#ffffff';
        g.globalAlpha = 0.08 + trng() * 0.13;
        const x = trng() * W, y = trng() * H, r = 10 + trng() * 30;
        g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
    } else if (kind === 'ocean') {
      blotch(g, trng, 40, ['#1d5fa8', '#3f96dd', '#2a7fd4'], 20, 70, W, H);
      blotch(g, trng, 16, ['#ffffff'], 10, 30, W, H); // cloud swirls
      blotch(g, trng, 6, ['#7a5a34'], 4, 10, W, H);   // rare islets
    } else if (kind === 'desert') {
      blotch(g, trng, 42, ['#bd8438', '#e8bc6a', '#a06a2c'], 16, 60, W, H);
      for (let i = 0; i < 26; i++) { // craters
        const x = trng() * W, y = trng() * H, r = 3 + trng() * 9;
        g.globalAlpha = 0.5; g.strokeStyle = '#7a5222'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    } else if (kind === 'lava') {
      g.fillStyle = '#1c0f0c'; g.fillRect(0, 0, W, H); // black glass plains
      crackLines(g, trng, 34, '#ff5a1e', W, H, 3.2);  // basalt rivers
      crackLines(g, trng, 20, '#ffb03a', W, H, 1.6);
      blotch(g, trng, 18, ['#3a1c12', '#57281a'], 14, 44, W, H);
    } else if (kind === 'volcanic') {
      blotch(g, trng, 36, ['#6e3a2c', '#7d4a34', '#59332a'], 16, 56, W, H); // ash fields
      blotch(g, trng, 12, ['#ff6a22', '#ffa53a'], 5, 15, W, H);             // lava lakes
      crackLines(g, trng, 14, '#ff8a3a', W, H, 1.8);
    } else if (kind === 'ice') {
      blotch(g, trng, 30, ['#a8d4e8', '#e8f8ff', '#8fc4de'], 18, 60, W, H);
      crackLines(g, trng, 26, '#5f96b8', W, H, 1.6); // fissures
      blotch(g, trng, 8, ['#2c5a78'], 8, 20, W, H);  // deep-sea windows
    } else if (kind === 'giant') {
      const bands = ['#c8a06a', '#e3c491', '#b28a54', '#ecd3a3', '#a87f4e', '#dec198', '#c39a5f'];
      let y = 0;
      while (y < H) {
        const bh = 10 + trng() * 22;
        g.fillStyle = bands[Math.floor(trng() * bands.length)];
        g.fillRect(0, y, W, bh + 1);
        y += bh;
      }
      blotch(g, trng, 22, ['#f4e3ba', '#b98d55'], 14, 44, W, H); // cloud churn
      g.globalAlpha = 0.85; g.fillStyle = '#e8e0cc';             // the storm spot
      g.beginPath(); g.ellipse(W * 0.66, H * 0.62, 30, 13, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.6; g.fillStyle = '#c9552e';
      g.beginPath(); g.ellipse(W * 0.66, H * 0.62, 19, 8, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    } else if (kind === 'anomaly') {
      const grad = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W / 2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, '#d9c2ff');
      grad.addColorStop(1, '#7a4fd0');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      crackLines(g, trng, 18, '#ffffff', W, H, 1.4); // veins of light
    }
    return canvasTexture(c);
  }
  // Halo's ring: icy bands with rocks embedded, alpha in the gaps.
  function ringTexture() {
    const [c, g] = makeCanvas(512, 32);
    const trng = mulberry32(4242);
    g.clearRect(0, 0, 512, 32);
    for (let x = 0; x < 512; x++) {
      const band = Math.sin(x * 0.11) * 0.5 + Math.sin(x * 0.031 + 2) * 0.5;
      const a = 0.25 + Math.max(0, band) * 0.6;
      g.fillStyle = `rgba(226,232,240,${a.toFixed(3)})`;
      g.fillRect(x, 3, 1, 26);
    }
    for (let i = 0; i < 240; i++) { // embedded icy rocks
      g.fillStyle = trng() > 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(160,175,195,0.9)';
      g.fillRect(trng() * 512, 4 + trng() * 24, 1 + trng() * 2.4, 1 + trng() * 2);
    }
    const tex = canvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  // ---------------------------------------------------------------
  // Scene, renderer, camera, lights.
  // ---------------------------------------------------------------
  const viewport = document.getElementById('viewport');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  viewport.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060f);
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 3000);

  scene.add(new THREE.AmbientLight(0x8899bb, 0.55));
  const sunLight = new THREE.PointLight(0xffe3b0, 1.9, 0, 0);
  scene.add(sunLight);
  const rimLight = new THREE.DirectionalLight(0x6fb7ff, 0.35);
  rimLight.position.set(-120, 80, -160);
  scene.add(rimLight);

  const GLOW_TEX = glowTexture();

  // ---------------------------------------------------------------
  // Aurelion, the star: a bright heart, layered corona sprites.
  // ---------------------------------------------------------------
  const starGroup = new THREE.Group();
  scene.add(starGroup);
  const starMesh = new THREE.Mesh(
    new THREE.SphereGeometry(9, 40, 28),
    new THREE.MeshBasicMaterial({ color: 0xfff3cf })
  );
  starGroup.add(starMesh);
  // Corona layers kept modest: a ship flying the inner orbits (Pyrrhos
  // at 34 units) passes close to the star, and oversized additive
  // sprites would wash the whole frame white.
  [[68, 0xffdf9e, 0.5], [106, 0xffb35c, 0.26], [152, 0xff8a3c, 0.14]].forEach(([scale, color, opacity]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.scale.set(scale, scale, 1);
    starGroup.add(s);
  });

  // Starfield, nebulae and drifting dust.
  function starPoints(count, spread, size, color, opacity) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const v = randomDir().multiplyScalar(spread * (0.55 + rng() * 0.45));
      pos.set([v.x, v.y * 0.6, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity, sizeAttenuation: true, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    return pts;
  }
  starPoints(1700, 1150, 2.6, 0xdceaff, 0.95);
  starPoints(300, 1000, 4.5, 0xfff2cf, 0.8);
  const dust = starPoints(260, 260, 1.5, 0x9fc4e8, 0.5);
  const NEBULA_TEX = nebulaTexture();
  [[0x35507a, -700, 130, -520, 620], [0x5a2a6e, 640, -90, -610, 540], [0x14424e, 120, 190, -760, 700],
   [0x6e3a2a, -560, -160, 480, 470], [0x2a3a6e, 500, 240, 420, 520]].forEach(([color, x, y, z, scale]) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: NEBULA_TEX, color, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.position.set(x, y, z);
    s.scale.set(scale, scale * 0.7, 1);
    scene.add(s);
  });

  // ---------------------------------------------------------------
  // The worlds: textured spheres, atmosphere halos, orbit rings,
  // name labels — and moons for three of them.
  // ---------------------------------------------------------------
  const worldObjects = [];
  WORLDS.forEach((def) => {
    const group = new THREE.Group();
    const tex = paintSurface(def.kind, def.css);
    const mat = def.kind === 'anomaly'
      ? new THREE.MeshBasicMaterial({ map: tex })
      : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.04 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius, 44, 30), mat);
    group.add(mesh);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: def.color, transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.scale.set(def.radius * 4.4, def.radius * 4.4, 1);
    group.add(halo);

    const label = labelSprite(def.name, def.css);
    label.position.y = def.radius + 3.4;
    group.add(label);

    // Orbit ring: a thin line circle the minimap mirrors.
    const ringPts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * def.orbit, 0, Math.sin(a) * def.orbit));
    }
    const orbitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineBasicMaterial({ color: 0x39557a, transparent: true, opacity: 0.55 })
    );
    scene.add(orbitLine);

    scene.add(group);
    const obj = { def, group, mesh, angle: def.angle, moons: [], charted: false };
    worldObjects.push(obj);

    if (def.id === 'HALO') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.radius * 1.35, def.radius * 2.3, 128, 1),
        new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.rotation.x = -Math.PI / 2 + 0.16;
      group.add(ring);
      obj.ring = ring;
    }
    if (def.id === 'ANOMALY') {
      const shell = new THREE.Mesh(
        new THREE.IcosahedronGeometry(def.radius * 1.45, 1),
        new THREE.MeshBasicMaterial({ color: 0xb892ff, wireframe: true, transparent: true, opacity: 0.5 })
      );
      group.add(shell);
      obj.shell = shell;
      const light = new THREE.PointLight(0xa678ff, 1.1, 90, 0);
      group.add(light);
    }
  });

  // Moons: small textured spheres riding with their worlds.
  function addMoon(worldId, radius, dist, speed, css, kind) {
    const parent = worldObjects.find((w) => w.def.id === worldId);
    const tex = paintSurface(kind, css);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 24, 18),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })
    );
    parent.group.add(moon);
    parent.moons.push({ mesh: moon, dist, speed, angle: rng() * Math.PI * 2 });
  }
  addMoon('VERDANCE', 1.05, 8.2, 0.55, '#b9c0c9', 'ice');
  addMoon('HALO', 1.6, 30, 0.16, '#c9a06a', 'desert');
  addMoon('FROSTMERE', 0.9, 7.6, 0.7, '#d8ecf5', 'ice');

  // The asteroid belt between Pelagia and Halo: instanced rocks.
  const belt = (() => {
    const geo = new THREE.DodecahedronGeometry(0.55, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x776e60, roughness: 1 });
    const inst = new THREE.InstancedMesh(geo, mat, 650);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    for (let i = 0; i < 650; i++) {
      const a = rng() * Math.PI * 2, r = rand(101, 112);
      e.set(rng() * 3, rng() * 3, rng() * 3);
      q.setFromEuler(e);
      const sc = rand(0.4, 1.7);
      s.set(sc, sc * rand(0.6, 1), sc);
      m.compose(new THREE.Vector3(Math.cos(a) * r, rand(-2.4, 2.4), Math.sin(a) * r), q, s);
      inst.setMatrixAt(i, m);
    }
    scene.add(inst);
    return inst;
  })();

  // A comet on a long crossing path, with a gradient tail.
  const comet = (() => {
    const group = new THREE.Group();
    const head = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xcfeeff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    head.scale.set(7, 7, 1);
    group.add(head);
    const [tc, tg] = makeCanvas(128, 16);
    const grad = tg.createLinearGradient(0, 0, 128, 0);
    grad.addColorStop(0, 'rgba(190,230,255,0.75)');
    grad.addColorStop(1, 'rgba(190,230,255,0)');
    tg.fillStyle = grad; tg.fillRect(0, 0, 128, 16);
    const tail = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 5),
      new THREE.MeshBasicMaterial({ map: canvasTexture(tc), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    tail.position.x = 25;
    group.add(tail);
    scene.add(group);
    return { group, t: 0.3 };
  })();

  // ---------------------------------------------------------------
  // The Kestrel: a low-poly survey ship built from primitives —
  // hull, cockpit glass, swept wings, twin engines that glow, and
  // a blinking nav light so she reads at any distance.
  // ---------------------------------------------------------------
  function buildShip() {
    const ship = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.38, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x1fb6c9, roughness: 0.4, metalness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3242, roughness: 0.6, metalness: 0.4 });

    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.6, 8), hullMat);
    hull.rotation.x = -Math.PI / 2; // cone tip (+Y) laid forward: the nose is local -Z
    ship.add(hull);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 2.6), darkMat);
    spine.position.set(0, -0.1, 0.7);
    ship.add(spine);

    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.12, metalness: 0.2, emissive: 0x1c4d66 })
    );
    cockpit.scale.set(0.9, 0.62, 1.5);
    cockpit.position.set(0, 0.32, -0.55);
    ship.add(cockpit);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 1.5), accentMat);
    stripe.position.set(0, 0.18, 0.35);
    ship.add(stripe);

    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.09, 1.05), hullMat);
      wing.position.set(side * 1.35, -0.12, 1.05);
      wing.rotation.z = side * -0.1;
      ship.add(wing);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.7), accentMat);
      tip.position.set(side * 2.45, 0.02, 1.05);
      ship.add(tip);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.27, 0.55, 12), darkMat);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(side * 0.62, -0.08, 1.95);
      ship.add(engine);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: GLOW_TEX, color: 0xff9a3c, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.scale.set(1.15, 1.15, 1);
      glow.position.set(side * 0.62, -0.08, 2.35);
      ship.add(glow);
      if (!ship.userData.engineGlows) ship.userData.engineGlows = [];
      ship.userData.engineGlows.push(glow);
    });

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.85, 0.8), accentMat);
    fin.position.set(0, 0.45, 1.15);
    ship.add(fin);

    const nav = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xff4444, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    nav.scale.set(0.55, 0.55, 1);
    nav.position.set(0, 0.95, 1.15);
    ship.add(nav);
    ship.userData.navLight = nav;
    return ship;
  }
  const ship = buildShip();
  scene.add(ship);

  // Engine trail: a pool of fading sprites dropped while thrusting.
  const trailPool = [];
  for (let i = 0; i < 90; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW_TEX, color: 0xff8a3c, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.visible = false;
    scene.add(s);
    trailPool.push({ sprite: s, life: 0 });
  }
  let trailIdx = 0;
  function dropTrailParticle(pos, strength) {
    const p = trailPool[trailIdx++ % trailPool.length];
    p.sprite.position.copy(pos);
    p.sprite.visible = true;
    p.life = 1;
    const sc = 1.1 + strength * 1.6;
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.opacity = 0.5;
  }

  // Scan visuals: an expanding teal ring around the target world and
  // a beam from the ship, both shown only while a scan runs.
  const scanRing = new THREE.Mesh(
    new THREE.RingGeometry(0.94, 1.0, 64),
    new THREE.MeshBasicMaterial({ color: 0x4de3ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  scanRing.visible = false;
  scene.add(scanRing);
  const scanBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.5, 1, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x4de3ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  scanBeam.visible = false;
  scene.add(scanBeam);

  // ---------------------------------------------------------------
  // Sound: tiny WebAudio syntheses — a scan sweep, a discovery
  // chime, a fuel glug. Created lazily on the first user gesture.
  // ---------------------------------------------------------------
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function tone(freqA, freqB, dur, type, gain) {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqB, 1), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  function soundScan() { tone(320, 1180, 0.5, 'sine', 0.06); }
  function soundDiscovery() { tone(660, 660, 0.12, 'triangle', 0.09); setTimeout(() => tone(990, 990, 0.2, 'triangle', 0.09), 110); }
  function soundFuel() { tone(180, 420, 0.35, 'sine', 0.07); }
  function soundDeny() { tone(160, 110, 0.18, 'square', 0.05); }

  // ---------------------------------------------------------------
  // Game state and the DOM instruments.
  // ---------------------------------------------------------------
  const state = {
    started: false,
    data: 0, alloys: 0, fuel: 100,
    chartedCount: 0,
    shipPos: new THREE.Vector3(-16, 3.5, 30),
    shipVel: new THREE.Vector3(),
    heading: 2.35,          // radians, 0 faces +X
    thrusting: false, boosting: false,
    scanTarget: null, scanProgress: 0,
    prevFuel: 100,
    nearest: null, nearestDist: Infinity,
    complete: false,
    time: 0,
  };
  const keys = {};
  const cam = { yaw: 0.7, pitch: 0.34, dist: 34, dragging: false, lastX: 0, lastY: 0 };

  const el = (id) => document.getElementById(id);
  const dataValue = el('data-value'), alloysValue = el('alloys-value'), fuelValue = el('fuel-value');
  const fuelFill = el('fuel-fill'), sitesValue = el('sites-value');
  const logList = el('discovery-log'), logEmpty = el('discovery-empty');
  const promptBox = el('prompt'), promptText = el('prompt-text');
  const scanTrack = el('scan-track'), scanFill = el('scan-fill');
  const nearestReadout = el('nearest-readout');
  const banner = el('banner');
  const toastBox = el('toast'), toastText = el('toast-text');
  let toastTimer = 0;

  // A transient message under the resource bar: fuel warnings and
  // confirmations the pilot should not miss.
  function showToast(text) {
    toastText.textContent = text;
    toastBox.classList.remove('hidden');
    toastTimer = 2.8;
  }
  const minimapCtx = el('minimap').getContext('2d');

  function refreshResources() {
    dataValue.textContent = String(state.data);
    alloysValue.textContent = String(state.alloys);
    fuelValue.textContent = String(Math.max(0, Math.round(state.fuel)));
    fuelFill.style.width = Math.max(0, Math.min(100, state.fuel)) + '%';
    fuelFill.className = state.fuel <= 25 ? 'low' : '';
    sitesValue.textContent = state.chartedCount + '/8';
  }

  // A discovery lands in the log: newest on top, a coloured diamond
  // for the world, its story, and what the scan paid out.
  function addLogEntry(world, rewardText, complete) {
    const li = document.createElement('li');
    if (complete) li.className = 'log-complete';
    const marker = document.createElement('span');
    marker.className = 'log-marker';
    marker.style.color = world ? world.css : '#ffd94d';
    marker.textContent = '◆';
    const name = document.createElement('span');
    name.className = 'log-world';
    name.textContent = world ? world.name.toUpperCase() : 'SURVEY COMPLETE';
    li.appendChild(marker);
    li.appendChild(name);
    li.appendChild(document.createElement('br'));
    li.appendChild(document.createTextNode(world ? world.find : 'Every world in the Vesper Reach is charted.'));
    if (rewardText) {
      li.appendChild(document.createElement('br'));
      const r = document.createElement('span');
      r.className = 'log-reward';
      r.textContent = rewardText;
      li.appendChild(r);
    }
    logList.insertBefore(li, logList.firstChild);
    logEmpty.style.display = 'none';
  }

  function chartWorld(obj) {
    obj.charted = true;
    state.chartedCount += 1;
    state.data += obj.def.data;
    state.alloys += obj.def.alloys;
    addLogEntry(obj.def, `+${obj.def.data} DATA · +${obj.def.alloys} ALLOYS`, false);
    soundDiscovery();
    refreshResources();
    if (state.chartedCount >= WORLDS.length && !state.complete) {
      state.complete = true;
      addLogEntry(null, '', true);
      banner.classList.remove('hidden');
    }
  }

  // The minimap: orbit rings, the star, every world as a dot —
  // gold-ringed once charted, the nearest uncharted ringed white —
  // and the Kestrel as a small white wedge.
  function drawMinimap() {
    const g = minimapCtx, S = 196, C = S / 2, SCALE = 0.5;
    g.clearRect(0, 0, S, S);
    g.strokeStyle = 'rgba(110,160,210,0.4)';
    g.lineWidth = 1;
    WORLDS.forEach((def) => {
      g.beginPath(); g.arc(C, C, def.orbit * SCALE, 0, Math.PI * 2); g.stroke();
    });
    g.fillStyle = '#ffdf9e';
    g.beginPath(); g.arc(C, C, 3.4, 0, Math.PI * 2); g.fill();
    worldObjects.forEach((obj) => {
      const p = obj.group.position;
      const x = C + p.x * SCALE, y = C + p.z * SCALE;
      g.fillStyle = obj.def.css;
      g.beginPath(); g.arc(x, y, Math.max(2.2, obj.def.radius * 0.42), 0, Math.PI * 2); g.fill();
      if (obj.charted) {
        g.strokeStyle = '#ffd94d'; g.lineWidth = 1.6;
        g.beginPath(); g.arc(x, y, Math.max(4, obj.def.radius * 0.42 + 2.2), 0, Math.PI * 2); g.stroke();
      } else if (state.nearest === obj) {
        g.strokeStyle = '#ffffff'; g.lineWidth = 1.4;
        g.beginPath(); g.arc(x, y, Math.max(4, obj.def.radius * 0.42 + 2.2), 0, Math.PI * 2); g.stroke();
      }
    });
    const sx = C + state.shipPos.x * SCALE, sy = C + state.shipPos.z * SCALE;
    g.save();
    g.translate(sx, sy);
    g.rotate(-state.heading + Math.PI / 2);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(0, -5); g.lineTo(3.4, 4); g.lineTo(-3.4, 4); g.closePath(); g.fill();
    g.restore();
  }

  // ---------------------------------------------------------------
  // Input: keyboard flight, mouse orbit, wheel zoom, and the
  // start overlay that also unlocks audio on the first click.
  // ---------------------------------------------------------------
  window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  renderer.domElement.addEventListener('mousedown', (e) => { cam.dragging = true; cam.lastX = e.clientX; cam.lastY = e.clientY; });
  window.addEventListener('mousemove', (e) => {
    if (!cam.dragging) return;
    cam.yaw -= (e.clientX - cam.lastX) * 0.005;
    cam.pitch = Math.max(-0.15, Math.min(1.25, cam.pitch + (e.clientY - cam.lastY) * 0.004));
    cam.lastX = e.clientX; cam.lastY = e.clientY;
  });
  window.addEventListener('mouseup', () => { cam.dragging = false; });
  renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.dist = Math.max(15, Math.min(95, cam.dist + e.deltaY * 0.05));
  }, { passive: false });

  const overlay = el('start-overlay');
  function beginSurvey() {
    if (state.started) return;
    state.started = true;
    overlay.style.display = 'none';
    ensureAudio();
  }
  overlay.addEventListener('click', beginSurvey);
  window.addEventListener('keydown', beginSurvey);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------------------------------------------------------------
  // The simulation step: worlds orbit, the ship flies, scans run,
  // fuel burns and refills, and the instruments follow.
  // ---------------------------------------------------------------
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

  function worldPosition(obj) { return obj.group.position; }

  function stepWorlds(dt) {
    state.time += dt;
    worldObjects.forEach((obj) => {
      obj.angle += dt * (2.4 / obj.def.orbit);
      obj.group.position.set(Math.cos(obj.angle) * obj.def.orbit, 0, Math.sin(obj.angle) * obj.def.orbit);
      obj.mesh.rotation.y += dt * 0.12;
      obj.moons.forEach((moon) => {
        moon.angle += dt * moon.speed;
        moon.mesh.position.set(Math.cos(moon.angle) * moon.dist, moon.dist * 0.18, Math.sin(moon.angle) * moon.dist);
        moon.mesh.rotation.y += dt * 0.3;
      });
      if (obj.shell) { obj.shell.rotation.y -= dt * 0.4; obj.shell.rotation.x += dt * 0.13; }
    });
    comet.t = (comet.t + dt * 0.008) % 1;
    const ct = comet.t;
    comet.group.position.set(-420 + ct * 840, 60 - ct * 55, -190 + ct * 130);
    comet.group.rotation.z = Math.atan2(-55, 840);
    belt.rotation.y += dt * 0.004;
    dust.rotation.y += dt * 0.0022;
    starMesh.rotation.y += dt * 0.01;
  }

  function stepShip(dt) {
    const turn = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    state.heading += turn * 1.9 * dt;
    const wantThrust = !!(keys.KeyW || keys.ArrowUp);
    const wantBrake = !!(keys.KeyS || keys.ArrowDown);
    state.boosting = wantThrust && !!(keys.ShiftLeft || keys.ShiftRight);
    state.thrusting = false;
    if (wantThrust && state.fuel > 0) {
      const power = state.boosting ? 55 : 26;
      _v1.set(Math.cos(state.heading), 0, -Math.sin(state.heading));
      state.shipVel.addScaledVector(_v1, power * dt);
      state.fuel = Math.max(0, state.fuel - (state.boosting ? 2.6 : 1.1) * dt);
      state.thrusting = true;
      if (Math.random() < 0.75) {
        _v2.copy(state.shipPos).addScaledVector(_v1, -2.3);
        _v2.y += rand(-0.2, 0.2);
        dropTrailParticle(_v2, state.boosting ? 1 : 0.45);
      }
    }
    if (wantBrake) state.shipVel.multiplyScalar(Math.max(0, 1 - 2.4 * dt));
    state.shipVel.multiplyScalar(Math.max(0, 1 - 0.32 * dt));
    const speed = state.shipVel.length();
    const cap = state.boosting ? 80 : 46;
    if (speed > cap) state.shipVel.multiplyScalar(cap / speed);
    state.shipPos.addScaledVector(state.shipVel, dt);
    // Keep the survey inside the Reach.
    const r = Math.hypot(state.shipPos.x, state.shipPos.z);
    if (r > 235) { state.shipPos.x *= 235 / r; state.shipPos.z *= 235 / r; }
    if (dt > 0) state.shipPos.y = 3.5 + Math.sin(state.time * 0.7) * 0.35; // gentle hover bob in live flight only

    ship.position.copy(state.shipPos);
    ship.rotation.set(0, 0, 0);
    // Local -Z is the nose; this yaw puts it exactly on the thrust vector
    // (cos heading, 0, -sin heading), with a bank into the turn.
    ship.rotateY(state.heading - Math.PI / 2);
    ship.rotateZ(turn * -0.35);
    const glowScale = state.thrusting ? (state.boosting ? 1.7 : 1.25) : 0.8;
    ship.userData.engineGlows.forEach((g) => g.scale.set(glowScale, glowScale, 1));
    ship.userData.navLight.material.opacity = (Math.sin(state.time * 4) > 0.2) ? 0.95 : 0.12;

    trailPool.forEach((p) => {
      if (!p.sprite.visible) return;
      p.life -= dt * 1.15;
      if (p.life <= 0) { p.sprite.visible = false; return; }
      p.sprite.material.opacity = 0.5 * p.life;
      const s = p.sprite.scale.x * (1 + dt * 0.7);
      p.sprite.scale.set(s, s, 1);
    });
  }

  // The nearest world to the ship, and its surface distance.
  function computeNearest() {
    state.nearest = null; state.nearestDist = Infinity;
    worldObjects.forEach((obj) => {
      const d = state.shipPos.distanceTo(worldPosition(obj)) - obj.def.radius;
      if (d < state.nearestDist) { state.nearestDist = d; state.nearest = obj; }
    });
    return state.nearest;
  }

  function stepScan(dt) {
    computeNearest();
    const near = state.nearest;
    const inRange = near && state.nearestDist <= SCAN_RANGE_PAD;

    if (state.scanTarget) {
      const target = state.scanTarget;
      const d = state.shipPos.distanceTo(worldPosition(target)) - target.def.radius;
      if (d > SCAN_RANGE_PAD + 8 || target.charted) {
        state.scanTarget = null; state.scanProgress = 0;
      } else {
        state.scanProgress += dt / SCAN_SECONDS;
        if (state.scanProgress >= 1) {
          chartWorld(target);
          state.scanTarget = null; state.scanProgress = 0;
        }
      }
    } else if ((keys.KeyE) && inRange && near && !near.charted && state.started) {
      state.scanTarget = near; state.scanProgress = 0;
      soundScan();
    }

    // Halo skim: close passes over the giant refill the tanks.
    const halo = worldObjects.find((w) => w.def.id === 'HALO');
    const haloDist = state.shipPos.distanceTo(worldPosition(halo)) - halo.def.radius;
    if (haloDist <= HALO_REFILL_PAD && state.fuel < 100) {
      const before = state.fuel;
      state.fuel = Math.min(100, state.fuel + 14 * dt);
      if (before < 99 && state.fuel >= 99.5) { soundFuel(); showToast('TANKS FULL — SCOOPED FROM HALO'); }
      refreshResources();
    }
    if (state.prevFuel > 25 && state.fuel <= 25 && state.fuel > 0) showToast('FUEL LOW — SKIM HALO TO REFILL');
    state.prevFuel = state.fuel;
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastBox.classList.add('hidden');
    }

    updatePrompt(near, inRange);
    updateScanVisuals();
  }

  function updatePrompt(near, inRange) {
    if (state.scanTarget) {
      promptBox.classList.remove('hidden');
      promptText.textContent = 'SCANNING ' + state.scanTarget.def.name.toUpperCase();
      scanTrack.classList.remove('hidden');
      scanFill.style.width = Math.round(state.scanProgress * 100) + '%';
      return;
    }
    scanTrack.classList.add('hidden');
    if (!state.started || !near) { promptBox.classList.add('hidden'); return; }
    if (near.charted) { promptBox.classList.add('hidden'); return; }
    if (inRange) {
      promptBox.classList.remove('hidden');
      promptText.textContent = near.def.id === 'HALO'
        ? 'E — SCAN HALO — CHART THE GIANT & REFILL FUEL'
        : 'E — SCAN ' + near.def.name.toUpperCase();
    } else {
      promptBox.classList.add('hidden');
    }
  }

  function updateScanVisuals() {
    const target = state.scanTarget;
    if (!target) { scanRing.visible = false; scanBeam.visible = false; return; }
    const tp = worldPosition(target);
    const reach = target.def.radius * (1.15 + state.scanProgress * 0.5);
    scanRing.visible = true;
    scanRing.position.copy(tp);
    scanRing.scale.set(reach, reach, 1);
    scanRing.lookAt(camera.position);
    scanRing.material.opacity = 0.55 + 0.4 * Math.sin(state.time * 9);
    // The beam: a cylinder stretched from the ship to the world.
    _v1.copy(tp).sub(state.shipPos);
    const len = _v1.length();
    scanBeam.visible = true;
    scanBeam.position.copy(state.shipPos).addScaledVector(_v1, 0.5);
    scanBeam.scale.set(1, len, 1);
    scanBeam.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), _v1.normalize());
  }

  function updateReadout() {
    const near = state.nearest;
    if (!near) { nearestReadout.textContent = 'NEAREST — · RANGE — · UNCHARTED'; return; }
    const status = near.charted ? 'CHARTED' : 'UNCHARTED';
    nearestReadout.innerHTML = 'NEAREST ' + near.def.name.toUpperCase() +
      ' · RANGE ' + Math.max(0, Math.round(state.nearestDist)) +
      ' · <span class="' + (near.charted ? 'readout-charted' : '') + '">' + status + '</span>';
  }

  function stepCamera(dt) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    _v1.set(
      state.shipPos.x + cy * Math.cos(cam.pitch) * cam.dist,
      state.shipPos.y + Math.sin(cam.pitch) * cam.dist,
      state.shipPos.z + sy * Math.cos(cam.pitch) * cam.dist
    );
    camera.position.lerp(_v1, Math.min(1, dt * 6));
    _v2.copy(state.shipPos);
    _v2.x += Math.cos(state.heading) * 5;
    _v2.z += -Math.sin(state.heading) * 5;
    camera.lookAt(_v2);
  }

  // ---------------------------------------------------------------
  // Screenshot modes: ?shot=1..4 freeze deterministic mid-survey
  // states so the maker's screenshots are real renders of play.
  // Each sets the log, the resources and the camera by hand.
  // ---------------------------------------------------------------
  const shotParam = new URLSearchParams(window.location.search).get('shot');
  const shotMode = shotParam ? parseInt(shotParam, 10) : 0;

  function byId(id) { return worldObjects.find((w) => w.def.id === id); }
  function placeShipNear(obj, gap, sideAngle, height) {
    const p = worldPosition(obj);
    const dir = _v1.set(Math.cos(sideAngle), 0, Math.sin(sideAngle));
    state.shipPos.copy(p).addScaledVector(dir, obj.def.radius + gap);
    state.shipPos.y = height;
    state.heading = Math.atan2(-(p.z - state.shipPos.z), p.x - state.shipPos.x);
    state.shipVel.set(0, 0, 0);
    ship.position.copy(state.shipPos);
  }
  function aimCamera(fromPos, lookPos) {
    camera.position.copy(fromPos);
    camera.lookAt(lookPos);
  }

  function setupShot(n) {
    state.started = true;
    overlay.style.display = 'none';
    const chartOrder = ['FROSTMERE', 'PELAGIA', 'OCHRE', 'VERDANCE'];
    const chartSome = (ids) => ids.forEach((id) => {
      const o = byId(id);
      o.charted = true;
      state.chartedCount += 1;
      state.data += o.def.data; state.alloys += o.def.alloys;
      addLogEntry(o.def, `+${o.def.data} DATA · +${o.def.alloys} ALLOYS`, false);
    });

    if (n === 1) {
      chartSome(chartOrder);
      state.fuel = 72;
      const halo = byId('HALO'), hp = worldPosition(halo);
      placeShipNear(halo, 18, 2.35, 7.5);
      // Slide the ship off the ship-to-Halo axis, so in frame she sits
      // at the giant's lower limb instead of vanishing into its glare,
      // with her engine trail streaming behind her.
      const px = Math.sin(state.heading), pz = Math.cos(state.heading);
      state.shipPos.x += px * 8.5;
      state.shipPos.z += pz * 8.5;
      state.shipPos.y = 6;
      ship.position.copy(state.shipPos);
      state.thrusting = true;
      for (let i = 0; i < 9; i++) {
        _v2.copy(state.shipPos);
        _v2.x -= Math.cos(state.heading) * (2.4 + i * 1.6);
        _v2.z += Math.sin(state.heading) * (2.4 + i * 1.6);
        _v2.y -= i * 0.12;
        dropTrailParticle(_v2, 1.15);
        trailPool[(trailIdx - 1 + trailPool.length) % trailPool.length].life = 1 - i * 0.09;
      }
      ship.userData.engineGlows.forEach((g) => g.scale.set(1.6, 1.6, 1));
      // Chase framing: just behind the ship, aimed at Halo's heart —
      // the giant fills the right of the frame, Aurelion's corona
      // spills around it, and the belt crosses the foreground.
      _v3.copy(hp); _v3.y += 1;
      aimCamera(_v1.set(
        state.shipPos.x - Math.cos(state.heading) * 13.5 + px * 2.5,
        11,
        state.shipPos.z + Math.sin(state.heading) * 13.5 + pz * 2.5
      ), _v3);
    } else if (n === 2) {
      chartSome(['FROSTMERE', 'PELAGIA', 'OCHRE']);
      state.fuel = 64;
      const verd = byId('VERDANCE');
      placeShipNear(verd, 12, 5.6, 5.5);
      state.scanTarget = verd;
      state.scanProgress = 0.55;
    } else if (n === 3) {
      chartSome(chartOrder);
      state.fuel = 38;
      const halo = byId('HALO'), hp = worldPosition(halo);
      placeShipNear(halo, 15, 4.15, 6.5);
      _v3.copy(hp); _v3.y += 1;
      aimCamera(_v1.set(state.shipPos.x - Math.cos(state.heading) * 13, 10.5, state.shipPos.z + Math.sin(state.heading) * 13), _v3);
    } else if (n === 4) {
      chartSome(['PYRRHOS', 'VERDANCE', 'OCHRE', 'PELAGIA', 'HALO', 'FROSTMERE', 'CINDERVALE']);
      const anom = byId('ANOMALY');
      anom.charted = true;
      state.chartedCount += 1;
      state.data += anom.def.data; state.alloys += anom.def.alloys;
      addLogEntry(anom.def, `+${anom.def.data} DATA · +${anom.def.alloys} ALLOYS`, false);
      state.complete = true;
      addLogEntry(null, '', true);
      banner.classList.remove('hidden');
      state.fuel = 57;
      placeShipNear(anom, 10.5, 1.15, 5);
      state.thrusting = true;
      ship.userData.engineGlows.forEach((g) => g.scale.set(1.5, 1.5, 1));
      const ap = worldPosition(anom);
      _v3.copy(ap); _v3.y += 0.5;
      aimCamera(_v1.set(state.shipPos.x - Math.cos(state.heading) * 12.5, 8.5, state.shipPos.z + Math.sin(state.heading) * 12.5), _v3);
    }
    refreshResources();
  }

  // ---------------------------------------------------------------
  // Main loop. In screenshot mode the world is stepped a fixed
  // number of fixed-length frames — no wall clock — so the render
  // is the same on every machine, then __shotReady is raised.
  // ---------------------------------------------------------------
  function renderFrame() {
    drawMinimap();
    updateReadout();
    renderer.render(scene, camera);
  }

  if (shotMode >= 1 && shotMode <= 4) {
    const FIXED = 1 / 30;
    for (let i = 0; i < 120; i++) stepWorlds(FIXED);
    setupShot(shotMode);
    if (shotMode === 2) {
      // Frame the scan: ship low in frame, Verdance filling the top.
      const verd = byId('VERDANCE'), vp = worldPosition(verd);
      _v3.copy(vp); _v3.y += 1;
      aimCamera(_v1.set(state.shipPos.x - Math.cos(state.heading) * 10.5, 9.5, state.shipPos.z + Math.sin(state.heading) * 10.5), _v3);
      updateScanVisuals();
      scanRing.material.opacity = 0.92; // a steady ring for the still, not the live pulse
    }
    if (shotMode === 1 || shotMode === 3 || shotMode === 4) updateScanVisuals();
    // The instruments that stepScan drives in play: set them by hand.
    computeNearest();
    updatePrompt(state.nearest, state.nearestDist <= SCAN_RANGE_PAD);
    stepShip(0); // settle the ship mesh, glow and trail sprites
    renderFrame();
    window.__shotReady = true;
  } else {
    let last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      stepWorlds(dt);
      if (state.started) { stepShip(dt); stepScan(dt); }
      else { ship.position.copy(state.shipPos); }
      stepCamera(dt);
      renderFrame();
    }
    requestAnimationFrame(loop);
  }

  refreshResources();
})();
