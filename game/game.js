/* STARCHART — The Kestrel Survey of the Vesper Reach.
   An original 3D space exploration game: fly the survey ship Kestrel around
   the star Aurelion, scan eight worlds to chart them, gather DATA and
   ALLOYS, scoop fuel from the ringed giant Halo, and finish the survey.
   Everything is generated in code — canvas textures, low-poly geometry,
   synthesized WebAudio sound. No network, no external assets beyond the
   vendored three.min.js. */
(function () {
  'use strict';

  /* ---------------------------------------------------------- utilities */

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function angleLerp(a, b, t) {
    let d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  const params = new URLSearchParams(location.search);
  const SHOT = parseInt(params.get('shot') || '0', 10) || 0;

  /* ---------------------------------------------------------- world data */

  const WORLDS = [
    { name: 'Cinder', type: 'lava', label: 'LAVA WORLD', orbit: 34, size: 2.6, angle: 0.7,
      css: '#ff7b4d', flavor: 'A furnace world of basalt plains and rivers of fire.', data: 14, alloys: 18 },
    { name: 'Verdance', type: 'garden', label: 'GARDEN WORLD', orbit: 52, size: 3.4, angle: 2.5,
      css: '#4ade80', flavor: 'Breathable air, green continents, chlorophyll readings off the top of the chart.', data: 22, alloys: 4 },
    { name: 'Pelagia', type: 'ocean', label: 'OCEAN WORLD', orbit: 68, size: 3.8, angle: 4.2,
      css: '#38bdf8', flavor: 'One endless ocean. On the second pass, something very large moved beneath us.', data: 20, alloys: 6 },
    { name: 'Ochre Dunes', type: 'desert', label: 'DESERT WORLD', orbit: 84, size: 3.0, angle: 5.5,
      css: '#e8a34d', flavor: 'Endless dunes over buried riverbeds, the sand salted red with iron oxide.', data: 8, alloys: 16 },
    { name: 'Halo', type: 'gas', label: 'RINGED GIANT', orbit: 118, size: 8.5, angle: 1.15,
      css: '#f5d67b', flavor: 'A banded giant wearing a ring of ancient ice. Skim the upper clouds to scoop fuel.', data: 18, alloys: 10 },
    { name: 'Frostmere', type: 'ice', label: 'ICE WORLD', orbit: 140, size: 3.2, angle: 3.4,
      css: '#bae6fd', flavor: 'A frozen sea over a warm black ocean; geysers write white script on the ice.', data: 16, alloys: 8 },
    { name: 'Ember Rift', type: 'volcanic', label: 'VOLCANIC WORLD', orbit: 158, size: 3.6, angle: 2.9,
      css: '#f87171', flavor: 'Tectonic rifts glow for a thousand kilometres. Rich crust, angry planet.', data: 10, alloys: 22 },
    { name: 'The Pale Anomaly', type: 'anomaly', label: 'ANOMALY', orbit: 178, size: 3.0, angle: 5.9,
      css: '#d8b4fe', flavor: 'It reflects the scanner wrong on purpose. The readings resolve into a pattern.', data: 40, alloys: 12 },
  ];

  /* ---------------------------------------------------------- renderer */

  const app = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010409);
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 3000);
  camera.position.set(0, 26, 70);

  scene.add(new THREE.AmbientLight(0x8899bb, 0.5));
  const sunLight = new THREE.PointLight(0xffe2b0, 1.75, 0, 0);
  scene.add(sunLight);

  /* ---------------------------------------------------------- canvas texture helpers */

  function makeTexture(w, h, painter, srgb) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    painter(c.getContext('2d'), w, h);
    const tex = new THREE.CanvasTexture(c);
    if (srgb !== false) tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  function blobs(ctx, rng, w, h, colors, count, rMin, rMax, alpha) {
    for (let i = 0; i < count; i++) {
      const r = rMin + rng() * (rMax - rMin);
      ctx.globalAlpha = alpha * (0.5 + rng() * 0.5);
      ctx.fillStyle = colors[(rng() * colors.length) | 0];
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, r, r * (0.45 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function speckle(ctx, rng, w, h, color, count, rMax, alpha) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = alpha * rng();
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 0.6 + rng() * rMax, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function crackLines(ctx, rng, w, h, color, count, glow) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = glow || color;
    for (let i = 0; i < count; i++) {
      let x = rng() * w, y = rng() * h;
      ctx.globalAlpha = 0.5 + rng() * 0.5;
      ctx.shadowBlur = glow ? 7 : 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = 4 + (rng() * 6) | 0;
      for (let s = 0; s < steps; s++) {
        x += (rng() - 0.5) * 46; y += (rng() - 0.5) * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  }

  function craters(ctx, rng, w, h, count, rim, fill) {
    for (let i = 0; i < count; i++) {
      const x = rng() * w, y = rng() * h, r = 3 + rng() * 11;
      ctx.globalAlpha = 0.35 + rng() * 0.3;
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = rim; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* Per-type surface painters: continents, cloud bands, craters, cracks. */
  const PAINTERS = {
    lava(ctx, w, h, rng) {
      ctx.fillStyle = '#180d09'; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#2b1710', '#3a2013', '#241209'], 60, 18, 62, 0.8);
      crackLines(ctx, rng, w, h, '#ff7b2f', 26, '#ff9a3c');
      crackLines(ctx, rng, w, h, '#ffb347', 10, '#ffcf7d');
      speckle(ctx, rng, w, h, '#ffd27d', 130, 1.6, 0.8);
    },
    garden(ctx, w, h, rng) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0d4a63'); g.addColorStop(0.5, '#126077'); g.addColorStop(1, '#0d4a63');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#2e8b57', '#3da35d', '#57a639', '#7fbf4d', '#256b46'], 46, 22, 74, 0.95);
      blobs(ctx, rng, w, h, ['#c9a86a'], 8, 6, 18, 0.5);
      ctx.fillStyle = '#eef7f2';
      ctx.globalAlpha = 0.9; ctx.fillRect(0, 0, w, 9); ctx.fillRect(0, h - 9, w, 9);
      ctx.globalAlpha = 1;
      blobs(ctx, rng, w, h, ['#ffffff'], 26, 12, 40, 0.20);
    },
    ocean(ctx, w, h, rng) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a3560'); g.addColorStop(0.5, '#0d4a80'); g.addColorStop(1, '#0a3560');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#1668b0', '#1f7fc4', '#0f5a9e'], 52, 20, 70, 0.55);
      blobs(ctx, rng, w, h, ['#7dd3fc'], 16, 8, 26, 0.25);
      speckle(ctx, rng, w, h, '#e0f2fe', 220, 1.5, 0.5);
      ctx.fillStyle = '#eef7fb'; ctx.globalAlpha = 0.85;
      ctx.fillRect(0, 0, w, 6); ctx.fillRect(0, h - 6, w, 6); ctx.globalAlpha = 1;
    },
    desert(ctx, w, h, rng) {
      ctx.fillStyle = '#c98d4b'; ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 14) {
        ctx.globalAlpha = 0.10 + rng() * 0.12;
        ctx.fillStyle = rng() > 0.5 ? '#a86f31' : '#e5b264';
        ctx.fillRect(0, y, w, 7 + rng() * 8);
      }
      ctx.globalAlpha = 1;
      blobs(ctx, rng, w, h, ['#b57736', '#a34d28', '#e0aa5e'], 40, 14, 52, 0.5);
      craters(ctx, rng, w, h, 22, 'rgba(240,200,140,0.8)', 'rgba(120,66,26,0.55)');
    },
    gas(ctx, w, h, rng) {
      const bands = ['#e8d8a8', '#d9bd7f', '#c9a45c', '#efe3bb', '#b98d4e', '#e2c98d', '#d4af37'];
      let y = 0;
      while (y < h) {
        const bh = 9 + rng() * 22;
        ctx.fillStyle = bands[(rng() * bands.length) | 0];
        ctx.fillRect(0, y, w, bh + 1);
        y += bh;
      }
      blobs(ctx, rng, w, h, ['#f7ecd0', '#cfa856'], 30, 16, 48, 0.25);
      ctx.globalAlpha = 0.75; ctx.fillStyle = '#d98a4a';
      ctx.beginPath(); ctx.ellipse(w * 0.63, h * 0.60, 34, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#f3c98a';
      ctx.beginPath(); ctx.ellipse(w * 0.63, h * 0.60, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    },
    ice(ctx, w, h, rng) {
      ctx.fillStyle = '#cfe8f2'; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#a8cfe0', '#e8f6fb', '#9fc6da'], 44, 16, 58, 0.6);
      crackLines(ctx, rng, w, h, 'rgba(70,120,150,0.6)', 20, null);
      blobs(ctx, rng, w, h, ['#1e3c5a'], 7, 8, 22, 0.20);
      speckle(ctx, rng, w, h, '#ffffff', 260, 1.4, 0.7);
    },
    volcanic(ctx, w, h, rng) {
      ctx.fillStyle = '#453b32'; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#5d5044', '#38302a', '#6b5a49'], 52, 16, 56, 0.8);
      craters(ctx, rng, w, h, 16, 'rgba(200,170,140,0.6)', 'rgba(20,14,10,0.6)');
      for (let i = 0; i < 15; i++) {
        const x = rng() * w, y = rng() * h, r = 2.5 + rng() * 6;
        ctx.globalAlpha = 0.85; ctx.fillStyle = '#ff8c3a';
        ctx.shadowColor = '#ff6a1f'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    },
    moon(ctx, w, h, rng) {
      ctx.fillStyle = '#8f979e'; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#767f87', '#a7b0b6', '#666e75'], 34, 12, 44, 0.6);
      craters(ctx, rng, w, h, 30, 'rgba(230,238,242,0.75)', 'rgba(52,58,64,0.55)');
    },
    anomaly(ctx, w, h, rng) {
      const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#e9d5ff');
      g.addColorStop(0.7, '#b07fe8'); g.addColorStop(1, '#5b21b6');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#ffffff', '#d8b4fe'], 22, 8, 30, 0.35);
      speckle(ctx, rng, w, h, '#ffffff', 200, 1.5, 0.9);
      ctx.globalAlpha = 0.35; ctx.strokeStyle = '#3b1470'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.52, w * 0.30, h * 0.16, 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    },
  };

  function cloudTexture(seed) {
    const rng = mulberry32(seed);
    return makeTexture(256, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      blobs(ctx, rng, w, h, ['#ffffff'], 34, 10, 34, 0.30);
      blobs(ctx, rng, w, h, ['#ffffff'], 16, 20, 52, 0.16);
    });
  }

  /* soft radial sprite texture, tinted per use */
  function glowTexture(inner, outer) {
    return makeTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0, inner);
      g.addColorStop(0.4, outer);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, false);
  }

  const GLOW_WARM = glowTexture('rgba(255,230,170,1)', 'rgba(255,150,50,0.35)');
  const GLOW_COOL = glowTexture('rgba(190,240,255,1)', 'rgba(90,160,255,0.30)');
  const GLOW_WHITE = glowTexture('rgba(255,255,255,1)', 'rgba(200,200,255,0.25)');

  function addGlow(parent, tex, color, scale, opacity) {
    const m = new THREE.SpriteMaterial({
      map: tex, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const s = new THREE.Sprite(m);
    s.scale.set(scale, scale, 1);
    parent.add(s);
    return s;
  }

  /* ---------------------------------------------------------- the system */

  const systemGroup = new THREE.Group();
  scene.add(systemGroup);

  /* Aurelion, the star */
  const sunTex = makeTexture(256, 256, (ctx, w, h) => {
    const rng = mulberry32(4242);
    ctx.fillStyle = '#ffb84d'; ctx.fillRect(0, 0, w, h);
    blobs(ctx, rng, w, h, ['#ffdf8a', '#ff9a3c', '#ffc46b'], 90, 10, 42, 0.5);
    speckle(ctx, rng, w, h, '#fff3c4', 300, 1.6, 0.8);
  });
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(7, 40, 28),
    new THREE.MeshBasicMaterial({ map: sunTex })
  );
  systemGroup.add(sun);
  addGlow(sun, GLOW_WARM, 0xffdf8a, 30, 0.55);
  addGlow(sun, GLOW_WARM, 0xff9a3c, 52, 0.30);
  addGlow(sun, GLOW_WARM, 0xff7b2f, 88, 0.15);

  /* starfield + nebulae + drifting dust */
  function starPoints(count, rMin, rMax, size, seed, opacity) {
    const rng = mulberry32(seed);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const tints = [[1, 1, 1], [0.75, 0.85, 1], [1, 0.9, 0.75], [0.8, 1, 0.95]];
    for (let i = 0; i < count; i++) {
      const r = rMin + rng() * (rMax - rMin);
      const th = rng() * Math.PI * 2, ph = Math.acos(2 * rng() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.6;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      const t = tints[(rng() * tints.length) | 0], b = 0.45 + rng() * 0.55;
      col[i * 3] = t[0] * b; col[i * 3 + 1] = t[1] * b; col[i * 3 + 2] = t[2] * b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size, sizeAttenuation: false, vertexColors: true, transparent: true,
      opacity, map: GLOW_WHITE, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    return pts;
  }
  starPoints(2400, 620, 880, 2.1, 777, 0.95);

  const nebulaTex = (rgb) => makeTexture(256, 256, (ctx, w, h) => {
    const rng = mulberry32(rgb.length * 131 + 17);
    for (let i = 0; i < 9; i++) {
      const x = 40 + rng() * (w - 80), y = 40 + rng() * (h - 80), r = 40 + rng() * 80;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(${rgb},0.20)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }, false);
  [
    ['20,140,125', -420, 130, -560, 620], ['96,54,170', 480, -60, -520, 700],
    ['150,44,96', -180, -190, -640, 540], ['30,64,150', 240, 210, -600, 580],
    ['16,110,100', 60, -40, 660, 520], ['120,60,160', -560, -120, 300, 560],
  ].forEach(([rgb, x, y, z, s]) => {
    const m = new THREE.SpriteMaterial({ map: nebulaTex(rgb), transparent: true, opacity: 0.85, depthWrite: false });
    const sp = new THREE.Sprite(m);
    sp.position.set(x, y, z); sp.scale.set(s, s * 0.72, 1);
    scene.add(sp);
  });

  const dust = (() => {
    const rng = mulberry32(99);
    const N = 380, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rng() - 0.5) * 300;
      pos[i * 3 + 1] = (rng() - 0.5) * 90;
      pos[i * 3 + 2] = (rng() - 0.5) * 300;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.55, color: 0x9fd8d0, transparent: true, opacity: 0.5,
      map: GLOW_WHITE, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    scene.add(pts);
    return pts;
  })();

  /* orbit guide rings */
  WORLDS.forEach((w) => {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * w.orbit, 0, Math.sin(a) * w.orbit));
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x1d6f63, transparent: true, opacity: 0.42 })
    );
    systemGroup.add(line);
  });

  /* planets */
  const planetGeo = new THREE.SphereGeometry(1, 48, 32);
  WORLDS.forEach((w, idx) => {
    const rng = mulberry32(1000 + idx * 77);
    const tex = makeTexture(512, 256, (ctx, cw, ch) => PAINTERS[w.type](ctx, cw, ch, rng));
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.02 });
    if (w.type === 'anomaly') {
      mat.emissive = new THREE.Color(0x8b5cf6);
      mat.emissiveMap = tex;
      mat.emissiveIntensity = 0.85;
    }
    if (w.type === 'lava' || w.type === 'volcanic') {
      mat.emissive = new THREE.Color(0xff5a1f);
      mat.emissiveMap = tex;
      mat.emissiveIntensity = 0.38;
    }
    const mesh = new THREE.Mesh(planetGeo, mat);
    mesh.scale.setScalar(w.size);
    const group = new THREE.Group();
    group.add(mesh);
    systemGroup.add(group);

    const glow = addGlow(group, w.type === 'anomaly' ? GLOW_WHITE : GLOW_COOL,
      new THREE.Color(w.css), w.size * 4.4, w.type === 'anomaly' ? 0.75 : 0.42);

    let clouds = null;
    if (w.type === 'garden' || w.type === 'ocean') {
      clouds = new THREE.Mesh(
        planetGeo,
        new THREE.MeshStandardMaterial({
          map: cloudTexture(3000 + idx), transparent: true, depthWrite: false,
          roughness: 1, opacity: 0.85,
        })
      );
      clouds.scale.setScalar(w.size * 1.035);
      group.add(clouds);
    }

    let ring = null;
    if (w.type === 'gas') {
      const ringTex = makeTexture(256, 16, (ctx, cw, ch) => {
        const rng2 = mulberry32(55);
        for (let x = 0; x < cw; x += 2) {
          const t = x / cw;
          const a = Math.sin(t * Math.PI) * (0.25 + rng2() * 0.5);
          ctx.fillStyle = `rgba(232,216,168,${a.toFixed(3)})`;
          ctx.fillRect(x, 0, 2, ch);
        }
      });
      ringTex.wrapS = THREE.ClampToEdgeWrapping;
      ring = new THREE.Mesh(
        new THREE.RingGeometry(w.size * 1.45, w.size * 2.35, 96, 1),
        new THREE.MeshBasicMaterial({ map: ringTex, side: THREE.DoubleSide, transparent: true, depthWrite: false })
      );
      /* RingGeometry UVs are planar; remap them radially so the band texture reads as rings. */
      const posA = ring.geometry.attributes.position, uvA = ring.geometry.attributes.uv;
      for (let i = 0; i < posA.count; i++) {
        const px = posA.getX(i), py = posA.getY(i);
        const r = Math.sqrt(px * px + py * py);
        uvA.setXY(i, (r - w.size * 1.45) / (w.size * 0.9), 0.5);
      }
      ring.rotation.x = -Math.PI / 2 + 0.32;
      ring.rotation.y = 0.18;
      group.add(ring);
      /* icy rocks sprinkled through the ring plane */
      const rockGeo = new THREE.DodecahedronGeometry(0.16, 0);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0xd7dee2, roughness: 1, flatShading: true });
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 110);
      const dummy = new THREE.Object3D(), rr = mulberry32(808);
      for (let i = 0; i < 110; i++) {
        const a = rr() * Math.PI * 2, rad = w.size * (1.5 + rr() * 0.8);
        dummy.position.set(Math.cos(a) * rad, (rr() - 0.5) * 0.35, Math.sin(a) * rad);
        dummy.rotation.set(rr() * 3, rr() * 3, rr() * 3);
        dummy.scale.setScalar(0.5 + rr() * 1.5);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      }
      rocks.rotation.x = 0.32; rocks.rotation.y = 0.18;
      group.add(rocks);
    }

    Object.assign(w, {
      group, mesh, glow, clouds,
      spin: 0.05 + rng() * 0.12,
      orbitSpeed: 0.055 / Math.sqrt(w.orbit),
      charted: false,
      pos: new THREE.Vector3(),
    });
  });

  function planetPos(w, t, out) {
    const a = w.angle + t * w.orbitSpeed;
    return out.set(Math.cos(a) * w.orbit, 0, Math.sin(a) * w.orbit);
  }

  /* moons */
  const moons = [];
  function addMoon(worldName, dist, size, color, speed, phase, seed, painter) {
    const w = WORLDS.find((x) => x.name === worldName);
    const tex = makeTexture(256, 128, (ctx, cw, ch) => PAINTERS[painter](ctx, cw, ch, mulberry32(seed)));
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(size, 20, 14),
      new THREE.MeshStandardMaterial({ map: tex, color, roughness: 1 })
    );
    scene.add(m);
    moons.push({ mesh: m, world: w, dist, speed, phase });
  }
  addMoon('Verdance', 6.4, 0.85, 0xffffff, 0.55, 1.2, 61, 'moon');
  addMoon('Frostmere', 5.8, 0.7, 0xe8f2f6, 0.7, 4.0, 62, 'moon');
  addMoon('Halo', 15.5, 1.15, 0xe6cf9e, 0.22, 5.6, 63, 'desert');

  /* asteroid belt between Ochre Dunes and Halo */
  {
    const rng = mulberry32(2024);
    const geo = new THREE.DodecahedronGeometry(0.55, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9a8a76, roughness: 1, flatShading: true });
    const belt = new THREE.InstancedMesh(geo, mat, 640);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 640; i++) {
      const a = rng() * Math.PI * 2, rad = 97 + rng() * 12;
      dummy.position.set(Math.cos(a) * rad, (rng() - 0.5) * 3.4, Math.sin(a) * rad);
      dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      dummy.scale.setScalar(0.35 + rng() * 1.5);
      dummy.updateMatrix();
      belt.setMatrixAt(i, dummy.matrix);
    }
    systemGroup.add(belt);
  }

  /* a slow comet on a long ellipse */
  const comet = new THREE.Group();
  const cometHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0xeaf7ff })
  );
  comet.add(cometHead);
  addGlow(comet, GLOW_COOL, 0x9fd8ff, 7, 0.8);
  const cometTail = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 17, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc, transparent: true, opacity: 0.26,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  comet.add(cometTail);
  scene.add(comet);

  function cometPose(u, outPos, outDir) {
    outPos.set(Math.cos(u) * 215, 7 + Math.sin(u * 2.3) * 5, Math.sin(u) * 132 - 18);
    outDir.set(-Math.sin(u) * 215, Math.cos(u * 2.3) * 11.5, Math.cos(u) * 132).normalize();
  }

  /* ---------------------------------------------------------- the Kestrel */

  const ship = new THREE.Group();
  {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.65, roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a3238, metalness: 0.5, roughness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xff8c3a, metalness: 0.4, roughness: 0.5 });

    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.62, 2.4, 10), hullMat);
    hull.rotation.x = Math.PI / 2;
    ship.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.05, 10), hullMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 1.72;
    ship.add(nose);
    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.30, 18, 12),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0e7490, emissiveIntensity: 0.8, roughness: 0.15, metalness: 0.1 })
    );
    cockpit.scale.set(1, 0.72, 1.6);
    cockpit.position.set(0, 0.30, 0.95);
    ship.add(cockpit);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.7), accentMat);
    stripe.position.set(0, 0.47, -0.15);
    ship.add(stripe);
    [-1, 1].forEach((s) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.85), hullMat);
      wing.position.set(s * 0.98, -0.05, -0.78);
      wing.rotation.y = -s * 0.38;
      ship.add(wing);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.52), accentMat);
      tip.position.set(s * 1.78, -0.02, -1.06);
      tip.rotation.y = -s * 0.38;
      ship.add(tip);
      const nav = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 6),
        new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff4444 : 0x44ff88 })
      );
      nav.position.set(s * 1.92, -0.02, -1.06);
      ship.add(nav);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.20, 0.5, 8), darkMat);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(s * 0.44, -0.05, -1.28);
      ship.add(engine);
    });
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.6), darkMat);
    fin.position.set(0, 0.36, -1.05);
    ship.add(fin);
    const mainEngine = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.62, 10), darkMat);
    mainEngine.rotation.x = Math.PI / 2;
    mainEngine.position.set(0, -0.02, -1.32);
    ship.add(mainEngine);
  }
  const engineGlowMain = addGlow(ship, GLOW_WARM, 0xffa63d, 2.4, 0.85);
  engineGlowMain.position.set(0, -0.02, -1.85);
  const engineGlowL = addGlow(ship, GLOW_COOL, 0x38bdf8, 1.3, 0.7);
  engineGlowL.position.set(-0.44, -0.05, -1.7);
  const engineGlowR = addGlow(ship, GLOW_COOL, 0x38bdf8, 1.3, 0.7);
  engineGlowR.position.set(0.44, -0.05, -1.7);
  scene.add(ship);

  /* engine particle trail */
  const TRAIL_N = 110;
  const trailPos = new Float32Array(TRAIL_N * 3);
  const trailCol = new Float32Array(TRAIL_N * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({
    size: 0.6, vertexColors: true, transparent: true, map: GLOW_WARM,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  trail.frustumCulled = false;
  scene.add(trail);
  const particles = [];
  for (let i = 0; i < TRAIL_N; i++) particles.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, x: 0, y: -999, z: 0 });
  let trailIdx = 0, trailAcc = 0;

  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
  function spawnParticle(origin, dir, spread, speed) {
    const p = particles[trailIdx];
    trailIdx = (trailIdx + 1) % TRAIL_N;
    p.max = 0.5 + Math.random() * 0.45;
    p.life = p.max;
    p.x = origin.x; p.y = origin.y; p.z = origin.z;
    p.vx = dir.x * speed + (Math.random() - 0.5) * spread;
    p.vy = dir.y * speed + (Math.random() - 0.5) * spread;
    p.vz = dir.z * speed + (Math.random() - 0.5) * spread;
  }
  function updateTrail(dt) {
    for (let i = 0; i < TRAIL_N; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vx *= (1 - 1.6 * dt); p.vy *= (1 - 1.6 * dt); p.vz *= (1 - 1.6 * dt);
      }
      const f = Math.max(p.life, 0) / p.max;
      trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y; trailPos[i * 3 + 2] = p.z;
      const b = Math.pow(f, 1.5) * 0.95;
      trailCol[i * 3] = b; trailCol[i * 3 + 1] = b * 0.52; trailCol[i * 3 + 2] = b * 0.14;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  /* scan beam + expanding rings */
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.42, 1, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x5eead4, transparent: true, opacity: 0.34,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  beam.visible = false;
  scene.add(beam);
  const scanRings = [0, 1].map(() => {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    r.visible = false;
    scene.add(r);
    return r;
  });

  /* ---------------------------------------------------------- state & HUD */

  const state = {
    t: 0,
    data: 0, alloys: 0, fuel: 100,
    charted: 0,
    heading: Math.PI, vel: new THREE.Vector3(),
    scanning: false, scanTarget: null, scanProgress: 0,
    complete: false,
  };
  ship.position.set(0, 0, 46);

  const el = (id) => document.getElementById(id);
  const resData = el('res-data'), resAlloys = el('res-alloys'), resFuel = el('res-fuel');
  const fuelFill = el('fuel-fill'), sitesCount = el('sites-count'), statusLine = el('status-line');
  const targetLine = el('target-line');
  const logList = el('log'), logEmpty = el('log-empty');
  const promptBox = el('prompt'), promptText = el('prompt-text'), scanFill = el('scanfill');
  const banner = el('banner');
  const labelsRoot = el('labels');
  WORLDS.forEach((w) => {
    const d = document.createElement('div');
    d.className = 'label';
    d.textContent = w.name.toUpperCase();
    labelsRoot.appendChild(d);
    w.labelEl = d;
  });

  function refreshHUD() {
    resData.textContent = state.data;
    resAlloys.textContent = state.alloys;
    resFuel.textContent = Math.round(state.fuel);
    fuelFill.style.width = clamp(state.fuel, 0, 100) + '%';
    fuelFill.className = state.fuel <= 25 ? 'low' : '';
    sitesCount.textContent = state.charted + ' / ' + WORLDS.length;
  }

  function addLog(html, markerCss, final) {
    logEmpty.style.display = 'none';
    const li = document.createElement('li');
    if (markerCss) li.style.setProperty('--marker', markerCss);
    if (final) li.className = 'final';
    li.innerHTML = html;
    logList.prepend(li);
    while (logList.children.length > 5) logList.removeChild(logList.lastChild);
  }

  function worldLogEntry(w) {
    return `<b>${w.name}</b> — ${w.flavor} <span class="gain">+${w.data} DATA · +${w.alloys} ALLOYS</span>`;
  }

  /* minimap */
  const mm = el('minimap').getContext('2d');
  function drawMinimap() {
    const S = 196, C = S / 2, K = 92 / 190;
    mm.clearRect(0, 0, S, S);
    mm.strokeStyle = 'rgba(94,234,212,0.28)';
    mm.lineWidth = 1;
    WORLDS.forEach((w) => {
      mm.beginPath(); mm.arc(C, C, w.orbit * K, 0, Math.PI * 2); mm.stroke();
    });
    mm.fillStyle = 'rgba(251,191,36,0.9)';
    mm.beginPath(); mm.arc(C, C, 3.2, 0, Math.PI * 2); mm.fill();
    WORLDS.forEach((w) => {
      const x = C + w.pos.x * K, y = C + w.pos.z * K;
      mm.fillStyle = w.css;
      mm.beginPath(); mm.arc(x, y, 3, 0, Math.PI * 2); mm.fill();
      if (w.charted) {
        mm.strokeStyle = '#fbbf24'; mm.lineWidth = 1.4;
        mm.beginPath(); mm.arc(x, y, 5.2, 0, Math.PI * 2); mm.stroke();
      }
      if (w === state.scanTarget) {
        mm.strokeStyle = '#ffffff';
        mm.beginPath(); mm.arc(x, y, 7.4, 0, Math.PI * 2); mm.stroke();
      }
    });
    const sx = C + ship.position.x * K, sy = C + ship.position.z * K;
    mm.save();
    mm.translate(sx, sy);
    mm.rotate(Math.PI - state.heading);
    mm.fillStyle = '#ffffff';
    mm.beginPath();
    mm.moveTo(0, -5.5); mm.lineTo(3.6, 4.4); mm.lineTo(0, 2.4); mm.lineTo(-3.6, 4.4);
    mm.closePath(); mm.fill();
    mm.restore();
  }

  /* ---------------------------------------------------------- audio (synth only) */

  let audioCtx = null, humOsc = null, humGain = null;
  function ensureAudio() {
    if (SHOT || audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { audioCtx = null; }
  }
  function tone(freq, dur, delay, type, vol) {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime + (delay || 0);
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.12, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function setHum(on) {
    if (!audioCtx) return;
    if (on && !humOsc) {
      humOsc = audioCtx.createOscillator();
      humGain = audioCtx.createGain();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 82;
      humGain.gain.value = 0.035;
      humOsc.connect(humGain); humGain.connect(audioCtx.destination);
      humOsc.start();
    } else if (!on && humOsc) {
      try { humOsc.stop(); } catch (e) { /* already stopped */ }
      humOsc = null; humGain = null;
    }
  }

  /* ---------------------------------------------------------- input */

  const keys = {};
  let camYaw = Math.PI, camPitch = 0.34, camDist = 17, dragTimer = 0;
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    ensureAudio();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  let dragging = false, lastX = 0, lastY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY; ensureAudio();
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    camYaw -= (e.clientX - lastX) * 0.005;
    camPitch = clamp(camPitch + (e.clientY - lastY) * 0.004, -0.15, 1.25);
    lastX = e.clientX; lastY = e.clientY;
    dragTimer = 2.5;
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  renderer.domElement.addEventListener('wheel', (e) => {
    camDist = clamp(camDist + e.deltaY * 0.03, 9, 70);
    e.preventDefault();
  }, { passive: false });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ---------------------------------------------------------- scanning */

  function scanRange(w) { return w.size * 3 + 16; }

  function nearestWorld() {
    let best = null, bestD = Infinity;
    WORLDS.forEach((w) => {
      const d = ship.position.distanceTo(w.pos) - w.size;
      if (d < bestD) { bestD = d; best = w; }
    });
    return { world: best, dist: bestD };
  }

  function completeScan(w) {
    w.charted = true;
    state.charted += 1;
    state.data += w.data;
    state.alloys += w.alloys;
    if (w.type === 'gas') state.fuel = 100;
    w.labelEl.classList.add('charted');
    addLog(worldLogEntry(w), w.css, false);
    tone(660, 0.22, 0, 'sine', 0.12);
    tone(880, 0.26, 0.09, 'sine', 0.12);
    tone(1320, 0.4, 0.18, 'sine', 0.10);
    if (state.charted === WORLDS.length && !state.complete) {
      state.complete = true;
      banner.classList.remove('hidden');
      addLog('<b>Vesper Reach fully charted.</b> Every world is on the map — the survey is complete. <span class="gain">SURVEY COMPLETE</span>', '#fbbf24', true);
      tone(523, 0.5, 0.1, 'triangle', 0.14);
      tone(784, 0.7, 0.25, 'triangle', 0.14);
    }
    refreshHUD();
  }

  function chartSilently(w, withLog) {
    w.charted = true;
    state.charted += 1;
    state.data += w.data;
    state.alloys += w.alloys;
    w.labelEl.classList.add('charted');
    if (withLog) addLog(worldLogEntry(w), w.css, false);
  }

  /* ---------------------------------------------------------- screenshot set-dressing
     Deterministic scenes for ?shot=1..4: fixed sim time, fixed ship and
     camera, pre-populated mid-game state. The live game never uses these. */

  const shotCam = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  let shotMode = false;

  function setupShot(n) {
    shotMode = true;
    const byName = {};
    WORLDS.forEach((w) => { byName[w.name] = w; });

    if (n === 1) {
      state.t = 26;
      ['Cinder', 'Verdance', 'Ochre Dunes', 'Pelagia'].forEach((nm) => chartSilently(byName[nm], true));
      state.data = 145; state.alloys = 62; state.fuel = 71;
      const H = planetPos(byName.Halo, state.t, new THREE.Vector3());
      const u = H.clone().setY(0).normalize();
      const perp = new THREE.Vector3(-u.z, 0, u.x);
      /* ship rides wide of the giant so the sightline runs ship -> Halo ->
         Aurelion: the ringed giant right of frame, the sun clear of it */
      ship.position.copy(H).addScaledVector(u, 19).addScaledVector(perp, 15);
      ship.position.y = 3;
      state.heading = Math.atan2(-u.x, -u.z);
      /* three-quarter chase view: ship profiled against the giant, the sun
         ahead of its nose, the ring sweeping under both */
      shotCam.pos.copy(ship.position).addScaledVector(u, 11).addScaledVector(perp, 12);
      shotCam.pos.y = 7.5;
      shotCam.look.copy(ship.position).addScaledVector(u, -18);
      shotCam.look.y = 0.5;
      /* a lit engine trail streaming behind the ship */
      _v1.set(Math.sin(state.heading), 0, Math.cos(state.heading));
      for (let i = 0; i < 46; i++) {
        _v2.copy(ship.position).addScaledVector(_v1, -1.9 - i * 0.34);
        _v2.y += (Math.random() - 0.5) * 0.3;
        spawnParticle(_v2, _v1.clone().multiplyScalar(-1), 0.8, 3);
        particles[(trailIdx + TRAIL_N - 1) % TRAIL_N].life = 0.95 - i * 0.016;
      }
    } else if (n === 2) {
      state.t = 40;
      ['Cinder', 'Ochre Dunes', 'Pelagia', 'Frostmere'].forEach((nm) => chartSilently(byName[nm], true));
      state.data = 118; state.alloys = 47; state.fuel = 64;
      const V = planetPos(byName.Verdance, state.t, new THREE.Vector3());
      ship.position.set(V.x + 7.5, 1.6, V.z + 10.5);
      state.heading = Math.atan2(V.x - ship.position.x, V.z - ship.position.z);
      state.scanTarget = byName.Verdance;
      state.scanning = true;
      state.scanProgress = 0.55;
      _v1.copy(ship.position).sub(V).normalize();
      shotCam.pos.copy(ship.position).addScaledVector(_v1, 11.5);
      shotCam.pos.y = 5.2;
      shotCam.look.copy(V); shotCam.look.y = 0.8;
    } else if (n === 3) {
      state.t = 55;
      ['Cinder', 'Verdance', 'Ochre Dunes', 'Pelagia', 'Frostmere'].forEach((nm) => chartSilently(byName[nm], true));
      state.data = 167; state.alloys = 58; state.fuel = 38;
      const H = planetPos(byName.Halo, state.t, new THREE.Vector3());
      const u = H.clone().setY(0).normalize();
      const perp = new THREE.Vector3(-u.z, 0, u.x);
      ship.position.copy(H).addScaledVector(u, 15).addScaledVector(perp, 5);
      ship.position.y = 2;
      state.heading = Math.atan2(-u.x, -u.z);
      /* not mid-scan here: the shot sells the decision moment — the giant
         filling the frame and the scan prompt lit, fuel already low */
      state.nearWorld = byName.Halo;
      shotCam.pos.copy(ship.position).addScaledVector(u, 13.5).addScaledVector(perp, 3.5);
      shotCam.pos.y = 6.5;
      shotCam.look.copy(H);
    } else if (n === 4) {
      state.t = 70;
      ['Cinder', 'Verdance', 'Pelagia', 'Ochre Dunes', 'Halo', 'Frostmere', 'Ember Rift', 'The Pale Anomaly']
        .forEach((nm) => chartSilently(byName[nm], false));
      addLog(worldLogEntry(byName['Ember Rift']), byName['Ember Rift'].css, false);
      addLog(worldLogEntry(byName['The Pale Anomaly']), byName['The Pale Anomaly'].css, false);
      addLog('<b>Vesper Reach fully charted.</b> Every world is on the map — the survey is complete. <span class="gain">SURVEY COMPLETE</span>', '#fbbf24', true);
      state.complete = true;
      banner.classList.remove('hidden');
      state.data = 342; state.alloys = 121; state.fuel = 83;
      const A = planetPos(byName['The Pale Anomaly'], state.t, new THREE.Vector3());
      byName['The Pale Anomaly'].glow.material.opacity = 0.95;
      byName['The Pale Anomaly'].glow.scale.setScalar(byName['The Pale Anomaly'].size * 6.4);
      byName['The Pale Anomaly'].mesh.material.emissiveIntensity = 1.5;
      ship.position.set(A.x + 10.5, 2, A.z + 7.5);
      state.heading = Math.atan2(A.x - ship.position.x, A.z - ship.position.z);
      _v1.copy(ship.position).sub(A).normalize();
      shotCam.pos.copy(ship.position).addScaledVector(_v1, 9.5);
      shotCam.pos.y = 4.2;
      shotCam.look.copy(A); shotCam.look.y = 0.6;
    }

    ship.rotation.set(0, state.heading, 0);
    WORLDS.forEach((w) => planetPos(w, state.t, w.pos));
    refreshHUD();
    updatePrompt();
    updateTrail(0); /* flush any pre-warmed trail particles into the buffers */
  }

  function updatePrompt() {
    if (state.scanning && state.scanTarget) {
      const w = state.scanTarget;
      promptBox.classList.remove('hidden');
      promptBox.classList.add('scanning');
      promptText.textContent = w.type === 'gas'
        ? 'SCANNING HALO — CHARTING THE GIANT · FUEL SCOOP OPEN'
        : 'SCANNING ' + w.name.toUpperCase();
      scanFill.style.width = (state.scanProgress * 100).toFixed(0) + '%';
      return;
    }
    promptBox.classList.remove('scanning');
    const near = state.nearWorld;
    if (!near) { promptBox.classList.add('hidden'); return; }
    if (near.type === 'gas' && near.charted) {
      promptBox.classList.remove('hidden');
      promptText.textContent = 'HOLD E — SCOOP FUEL FROM HALO';
    } else if (!near.charted) {
      promptBox.classList.remove('hidden');
      promptText.textContent = near.type === 'gas'
        ? 'SCAN HALO — CHART THE GIANT & REFILL FUEL'
        : 'SCAN ' + near.name.toUpperCase() + ' — ' + near.label;
    } else {
      promptBox.classList.add('hidden');
    }
  }

  /* ---------------------------------------------------------- main loop */

  const clock = new THREE.Clock();
  const camTargetPos = new THREE.Vector3();
  let framesRendered = 0;

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!shotMode) state.t += dt;
    const t = state.t;

    /* worlds on their orbits */
    WORLDS.forEach((w) => {
      planetPos(w, t, w.pos);
      w.group.position.copy(w.pos);
      w.mesh.rotation.y = t * w.spin;
      if (w.clouds) w.clouds.rotation.y = t * w.spin * 1.35;
      const pulse = w.type === 'anomaly'
        ? 0.72 + Math.sin(t * 2.1) * 0.18
        : 0.42 + Math.sin(t * 0.9 + w.orbit) * 0.05;
      if (!shotMode || w.type !== 'anomaly') w.glow.material.opacity = pulse;
    });
    sun.rotation.y = t * 0.01;
    dust.rotation.y = t * 0.004;
    moons.forEach((m) => {
      const a = m.phase + t * m.speed;
      m.mesh.position.set(
        m.world.pos.x + Math.cos(a) * m.dist,
        Math.sin(a * 1.7) * 0.8,
        m.world.pos.z + Math.sin(a) * m.dist
      );
    });
    const cu = SHOT ? 0.16 + SHOT * 0.09 : (t * 0.018) % (Math.PI * 2);
    cometPose(cu, comet.position, _v3);
    /* the tail is a child of the comet group: place it behind the head in
       local space, apex toward the head, widening away along -velocity */
    cometTail.position.copy(_v3).multiplyScalar(-8.6);
    cometTail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v3);

    /* flight */
    const thrustKey = keys.KeyW || keys.ArrowUp;
    const brakeKey = keys.KeyS || keys.ArrowDown;
    const turnKey = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    const boost = !!(keys.ShiftLeft || keys.ShiftRight);
    let thrusting = false;
    if (!shotMode) {
      if (turnKey) state.heading += turnKey * 1.9 * dt;
      if (thrustKey && state.fuel > 0) {
        const accel = boost ? 55 : 26;
        _v1.set(Math.sin(state.heading), 0, Math.cos(state.heading));
        state.vel.addScaledVector(_v1, accel * dt);
        state.fuel = Math.max(0, state.fuel - (boost ? 5.5 : 2.4) * dt);
        thrusting = true;
      }
      if (brakeKey) state.vel.multiplyScalar(Math.max(0, 1 - 2.4 * dt));
      state.vel.multiplyScalar(Math.max(0, 1 - 0.32 * dt));
      const maxSpeed = boost ? 85 : 58;
      if (state.vel.length() > maxSpeed) state.vel.setLength(maxSpeed);
      ship.position.addScaledVector(state.vel, dt);
      const rr = Math.hypot(ship.position.x, ship.position.z);
      if (rr > 232) {
        ship.position.x *= 232 / rr; ship.position.z *= 232 / rr;
        state.vel.multiplyScalar(0.6);
      }
      ship.position.y = Math.sin(t * 0.8) * 0.35;
      ship.rotation.set(0, state.heading, 0);
      ship.rotation.z = lerp(ship.rotation.z, turnKey * -0.45, 0.12);
      ship.rotation.x = lerp(ship.rotation.x, thrusting ? -0.06 : 0, 0.1);
    }

    /* engine glow + trail */
    const glowPulse = 0.8 + Math.sin(t * 31) * 0.12;
    const gScale = thrusting ? 3.6 : 2.4;
    engineGlowMain.scale.setScalar(lerp(engineGlowMain.scale.x, gScale, 0.2));
    engineGlowMain.material.opacity = thrusting ? 1 : 0.8 * glowPulse;
    engineGlowL.material.opacity = engineGlowR.material.opacity = thrusting ? 0.95 : 0.6 * glowPulse;
    if (!shotMode) {
      if (thrusting) {
        trailAcc += dt * 55;
        _v1.set(Math.sin(state.heading), 0, Math.cos(state.heading));
        _v2.copy(ship.position).addScaledVector(_v1, -1.9);
        _v2.y = ship.position.y - 0.02;
        while (trailAcc >= 1) {
          trailAcc -= 1;
          spawnParticle(_v2, _v1, 1.4, -11 - Math.random() * 4);
        }
      }
      updateTrail(dt);
    }

    /* scanning */
    const nearInfo = nearestWorld();
    state.nearWorld = nearInfo.world && nearInfo.dist < scanRange(nearInfo.world) ? nearInfo.world : null;
    const holdE = !!keys.KeyE;
    if (!shotMode) {
      const target = state.nearWorld;
      if (target && holdE && target.type === 'gas' && target.charted) {
        state.fuel = Math.min(100, state.fuel + 26 * dt);
        state.scanning = false; state.scanTarget = null; state.scanProgress = 0;
        setHum(false);
      } else if (target && holdE && !target.charted) {
        if (state.scanTarget !== target) { state.scanTarget = target; state.scanProgress = 0; }
        state.scanning = true;
        state.scanProgress += dt / 1.6;
        setHum(true);
        if (state.scanProgress >= 1) {
          completeScan(target);
          state.scanning = false; state.scanTarget = null; state.scanProgress = 0;
          setHum(false);
        }
      } else {
        state.scanning = false; state.scanTarget = null;
        state.scanProgress = Math.max(0, state.scanProgress - dt * 2);
        setHum(false);
      }
      updatePrompt();
    }

    /* scan visuals */
    const showScan = state.scanning && state.scanTarget;
    beam.visible = !!showScan;
    scanRings.forEach((r) => { r.visible = !!showScan; });
    if (showScan) {
      const w = state.scanTarget;
      _v1.copy(w.pos).sub(ship.position);
      const dist = _v1.length();
      _v1.normalize();
      beam.position.copy(ship.position).addScaledVector(_v1, dist / 2);
      beam.scale.set(1, dist, 1);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v1);
      scanRings.forEach((r, i) => {
        const phase = (t * 0.85 + i * 0.5) % 1;
        const s = w.size * (1.15 + phase * 1.7);
        r.position.copy(w.pos);
        r.scale.set(s, s, 1);
        r.material.opacity = 0.75 * (1 - phase);
        r.lookAt(camera.position);
      });
    }

    /* status line + nearest-world readout */
    if (nearInfo.world) {
      targetLine.textContent = 'NEAREST ' + nearInfo.world.name.toUpperCase() +
        ' · RANGE ' + Math.max(0, nearInfo.dist).toFixed(0) +
        (nearInfo.world.charted ? ' · CHARTED' : ' · UNCHARTED');
    }
    const speed = state.vel.length();
    statusLine.textContent = state.fuel <= 0
      ? 'VEL ' + speed.toFixed(1) + ' · FUEL EMPTY — DRIFTING'
      : 'VEL ' + speed.toFixed(1) + ' · ' + (state.scanning ? 'SCAN IN PROGRESS' : thrusting ? (boost ? 'BOOST BURN' : 'THRUST') : 'DRIFT CALM');
    if (!shotMode) refreshHUD();

    /* camera */
    if (shotMode) {
      camera.position.copy(shotCam.pos);
      camera.lookAt(shotCam.look);
    } else {
      if (dragTimer > 0) dragTimer -= dt;
      else camYaw = angleLerp(camYaw, state.heading + Math.PI, 0.02 + dt * 0.25);
      camTargetPos.set(
        ship.position.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
        ship.position.y + Math.sin(camPitch) * camDist + 1.2,
        ship.position.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist
      );
      camera.position.lerp(camTargetPos, 1 - Math.pow(0.0001, dt));
      _v1.copy(ship.position); _v1.y += 1;
      camera.lookAt(_v1);
    }

    /* labels */
    WORLDS.forEach((w) => {
      _v1.copy(w.pos); _v1.y += w.size + 2.4;
      const dist = camera.position.distanceTo(_v1);
      _v1.project(camera);
      const d = w.labelEl;
      if (_v1.z > 1 || _v1.x < -1.05 || _v1.x > 1.05 || _v1.y < -1.05 || _v1.y > 1.05) {
        d.style.display = 'none';
        return;
      }
      d.style.display = 'block';
      d.style.left = ((_v1.x * 0.5 + 0.5) * window.innerWidth) + 'px';
      d.style.top = ((-_v1.y * 0.5 + 0.5) * window.innerHeight) + 'px';
      d.style.fontSize = clamp(330 / dist, 10.5, 32) + 'px';
      d.style.opacity = dist > 175 ? '0.5' : '1';
      d.classList.toggle('target', w === state.scanTarget || w === state.nearWorld);
    });

    drawMinimap();
    renderer.render(scene, camera);

    framesRendered += 1;
    if (SHOT && framesRendered === 4) window.__shotReady = true;
  }

  if (SHOT >= 1 && SHOT <= 4) setupShot(SHOT);
  refreshHUD();
  frame();
})();
