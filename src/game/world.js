import * as THREE from 'three';

export const PITCH_HALF = 10.06; // stumps at z = ±10.06
export const CREASE = 1.22;
export const BOUNDARY = 70;

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const SPONSORS = ['SKYLINE PAINTS', 'NOVA MOBILE', 'ORBIT BANK', 'BOLT ENERGY', 'PEAK TYRES', 'ZEST COLA', 'TERRA TECH', 'AURA AIRWAYS', 'CRICKFAN 26', 'RAPID PAY'];

export function createWorld(canvas, { quality = 'high', night = false } = {}) {
  const dpr = window.devicePixelRatio || 1;
  const touch = matchMedia('(pointer: coarse)').matches;
  // phones have dense screens: skip MSAA there (aliasing is hard to see) and keep the pixel count down
  const antialias = quality === 'high' ? !(touch && dpr >= 2.5) : quality === 'medium' ? !touch && dpr < 2 : false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', stencil: false });
  const maxPR = touch ? { high: 1.5, medium: 1.1, low: 0.85 }[quality] : { high: 1.75, medium: 1.25, low: 1 }[quality];
  const basePR = Math.min(dpr, maxPR ?? 1);
  let resScale = 1;
  renderer.setPixelRatio(basePR);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = night ? 1.05 : 1.0;
  renderer.shadowMap.enabled = quality !== 'low';
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    if (night) { grd.addColorStop(0, '#02040c'); grd.addColorStop(0.6, '#0b1a36'); grd.addColorStop(1, '#1d3560'); }
    else { grd.addColorStop(0, '#3d7fd6'); grd.addColorStop(0.65, '#9cc8f2'); grd.addColorStop(1, '#e8f3ff'); }
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog(night ? 0x0b1a36 : 0xcfe3f7, 220, 520);

  const camera = new THREE.PerspectiveCamera(16, window.innerWidth / window.innerHeight, 0.3, 900);
  camera.position.set(0, 7.5, 48);
  camera.lookAt(0, 1, -7);

  // lights
  const hemi = new THREE.HemisphereLight(night ? 0xbfd4ff : 0xdcecff, 0x3d6b2a, night ? 0.9 : 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xffffff : 0xfff2dd, night ? 2.1 : 2.4);
  sun.position.set(night ? 10 : 35, 70, night ? 15 : 25);
  sun.target.position.set(0, 0, -4);
  scene.add(sun, sun.target);
  if (renderer.shadowMap.enabled) {
    sun.castShadow = true;
    const s = quality === 'high' && !touch ? 2048 : 1024;
    sun.shadow.mapSize.set(s, s);
    const cam = sun.shadow.camera;
    cam.left = -22; cam.right = 22; cam.top = 22; cam.bottom = -22; cam.near = 20; cam.far = 140;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
  }

  // ground with mowing stripes
  const grassTex = canvasTex(512, 512, (g, w, h) => {
    const stripes = 16;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? '#3f8f33' : '#4a9e3b';
      g.fillRect(0, (i * h) / stripes, w, h / stripes + 1);
    }
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.5;
    }
    g.putImageData(img, 0, 0);
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(BOUNDARY + 6, 96), new THREE.MeshLambertMaterial({ map: grassTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // apron beyond the rope
  const apron = new THREE.Mesh(new THREE.RingGeometry(BOUNDARY + 6, BOUNDARY + 14, 96, 1), new THREE.MeshLambertMaterial({ color: 0x356f2a }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.01;
  scene.add(apron);

  // pitch
  const pitchTex = canvasTex(128, 1024, (g, w, h) => {
    g.fillStyle = '#c9b27a'; g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 26;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.7;
    }
    g.putImageData(img, 0, 0);
    // worn areas
    g.fillStyle = 'rgba(150,120,70,0.35)';
    for (const y of [0.18, 0.82]) { g.beginPath(); g.ellipse(w / 2, y * h, w * 0.32, h * 0.06, 0, 0, Math.PI * 2); g.fill(); }
    // creases (pitch length 24m mapped to h)
    const L = 24; const m = (z) => ((z + L / 2) / L) * h;
    g.fillStyle = '#ffffff';
    for (const s of [-1, 1]) {
      const stumpZ = s * PITCH_HALF;
      const pop = s * (PITCH_HALF - CREASE);
      g.fillRect(0, m(pop) - 2, w, 4); // popping crease
      g.fillRect(w * 0.2, m(stumpZ) - 1.5, w * 0.6, 3); // bowling crease
      for (const x of [0.18, 0.82]) g.fillRect(w * x - 2, Math.min(m(pop), m(stumpZ + s * 1.2)), 4, Math.abs(m(pop) - m(stumpZ + s * 1.2)));
      // wide guidelines
      for (const x of [0.08, 0.92]) g.fillRect(w * x - 1.5, m(pop) - (s > 0 ? 0 : 24), 3, 24);
    }
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 24), new THREE.MeshLambertMaterial({ map: pitchTex }));
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.y = 0.005;
  pitch.receiveShadow = true;
  scene.add(pitch);

  // 30-yard circle (dashes)
  const dashGeo = new THREE.PlaneGeometry(0.5, 0.12);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 90);
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r = 27.4;
    const x = Math.cos(a) * r; const z = Math.sin(a) * (r + 6);
    e.set(-Math.PI / 2, 0, -a + Math.PI / 2);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(x, 0.01, z), q, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(i, m4);
  }
  scene.add(dashes);

  // boundary rope
  const rope = new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.13, 6, 160), new THREE.MeshLambertMaterial({ color: night ? 0x2b6cff : 0xe8e8e8 }));
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 0.1;
  scene.add(rope);

  // advertising boards
  const boardTex = canvasTex(2048, 64, (g, w, h) => {
    const n = SPONSORS.length;
    for (let i = 0; i < n; i++) {
      const hue = (i * 37) % 360;
      g.fillStyle = `hsl(${hue},70%,${night ? 40 : 35}%)`;
      g.fillRect((i * w) / n, 0, w / n, h);
      g.fillStyle = '#ffffff';
      g.font = 'bold 34px Arial';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(SPONSORS[i], ((i + 0.5) * w) / n, h / 2);
    }
  }, [-6, 1]);
  const boards = new THREE.Mesh(
    new THREE.CylinderGeometry(BOUNDARY + 5, BOUNDARY + 5, 1.1, 128, 1, true),
    new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide }),
  );
  boards.position.y = 0.55;
  scene.add(boards);

  // stands (lathe profile)
  const profile = [];
  const rIn = BOUNDARY + 14;
  profile.push(new THREE.Vector2(rIn, 0), new THREE.Vector2(rIn, 2.5));
  for (let i = 0; i < 14; i++) {
    const r = rIn + 2 + i * 2.6;
    const y = 2.5 + i * 1.45;
    profile.push(new THREE.Vector2(r - 1.2, y), new THREE.Vector2(r, y));
  }
  profile.push(new THREE.Vector2(rIn + 40, 25), new THREE.Vector2(rIn + 40, 0));
  const stands = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), new THREE.MeshLambertMaterial({ color: night ? 0x3a4250 : 0x8a93a3, side: THREE.DoubleSide }));
  scene.add(stands);

  // roof canopy
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(rIn + 42, rIn + 24, 3, 96, 1, true), new THREE.MeshLambertMaterial({ color: night ? 0x1a1f2a : 0xe9edf2, side: THREE.DoubleSide }));
  roof.position.y = 31;
  scene.add(roof);

  // crowd (single instanced mesh)
  const crowdCount = quality === 'low' ? 2500 : quality === 'medium' ? 6000 : 11000;
  // the crowd jumps on the GPU: a per-person phase and two uniforms, no per-frame CPU work
  const crowdUniforms = { uTime: { value: 0 }, uExcite: { value: 0 } };
  const crowdMat = new THREE.MeshLambertMaterial();
  crowdMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crowdUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;\nuniform float uExcite;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += max(0.0, sin(uTime * 9.0 + aPhase)) * 0.35 * uExcite;');
  };
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.75, 0.42), crowdMat, crowdCount);
  const phases = new Float32Array(crowdCount);
  const col = new THREE.Color();
  const palette = [0xf2f2f2, 0x1c4fa1, 0xf7941d, 0xffd400, 0xe63946, 0x2a9d8f, 0x6a4c93, 0x333333, 0xffffff, 0x88c0ff];
  const crowdBase = [];
  for (let i = 0; i < crowdCount; i++) {
    const tier = Math.floor(Math.random() * 13);
    const a = Math.random() * Math.PI * 2;
    // gaps behind sightscreens
    if (Math.abs(Math.sin(a)) > 0.985) { i--; continue; }
    const r = rIn + 2 + tier * 2.6 - 0.6;
    const y = 2.5 + tier * 1.45 + 0.38;
    const x = Math.cos(a) * r; const z = Math.sin(a) * r;
    crowdBase.push({ x, y, z, a });
    phases[i] = Math.random() * 6.28;
    m4.makeRotationY(-a + Math.PI / 2);
    m4.setPosition(x, y, z);
    crowd.setMatrixAt(i, m4);
    col.setHex(palette[(Math.random() * palette.length) | 0]);
    crowd.setColorAt(i, col);
  }
  crowd.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  crowd.frustumCulled = false; // instances span the whole bowl
  scene.add(crowd);

  // sightscreens
  for (const s of [-1, 1]) {
    const ss = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 0.5), new THREE.MeshLambertMaterial({ color: night ? 0x111111 : 0xf4f4f4 }));
    ss.position.set(0, 3.25, s * (BOUNDARY + 9));
    scene.add(ss);
  }

  // floodlight towers
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x9aa3ad });
  const lampMat = new THREE.MeshBasicMaterial({ color: night ? 0xffffff : 0xd8dde2 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const r = rIn + 46;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.4, 55, 8), towerMat);
    tower.position.set(Math.cos(a) * r, 27.5, Math.sin(a) * r);
    scene.add(tower);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 1), lampMat);
    lamp.position.set(Math.cos(a) * r, 56, Math.sin(a) * r);
    lamp.lookAt(0, 0, 0);
    scene.add(lamp);
  }

  // stumps
  const stumpsGroups = [makeStumps(-PITCH_HALF), makeStumps(PITCH_HALF)];
  stumpsGroups.forEach((s) => scene.add(s.group));

  // bowling target marker
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 24), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(0, 0.02, -4);
  marker.renderOrder = 2;
  scene.add(marker);

  const pitchSpot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 18), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.85, depthWrite: false }));
  pitchSpot.rotation.x = -Math.PI / 2;
  pitchSpot.position.y = 0.015;
  pitchSpot.visible = false;
  scene.add(pitchSpot);

  function resize() {
    const w = window.innerWidth; const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the broadcast framing on portrait screens
    camera.userData.fovBase = w / h < 1 ? 26 : 16;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let crowdT = 0;
  let excite = 0;
  function animateCrowd(dt) {
    crowdT += dt;
    excite = Math.max(0, excite - dt * 0.25);
    crowdUniforms.uTime.value = crowdT % 1000;
    crowdUniforms.uExcite.value = excite;
  }

  // compile every shader now so the first boundary, replay or innings doesn't stall the frame
  renderer.compile(scene, camera);

  return {
    renderer, scene, camera, sun, marker, pitchSpot, stumps: stumpsGroups, crowd,
    cheer(level = 1) { excite = Math.min(1.2, excite + level); },
    animateCrowd,
    setBallColor() {},
    // automatic resolution scaling for slower devices (1 = full)
    get resScale() { return resScale; },
    setResScale(k) {
      resScale = Math.max(0.5, Math.min(1, k));
      renderer.setPixelRatio(basePR * resScale);
      resize();
    },
    // last resort on very slow devices (only possible if the quality setting has shadows at all)
    canShadow: quality !== 'low',
    setShadows(on) {
      on = on && quality !== 'low';
      if (renderer.shadowMap.enabled === on) return;
      renderer.shadowMap.enabled = on;
      scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    },
    dispose() { window.removeEventListener('resize', resize); renderer.dispose(); },
  };
}

function makeStumps(z) {
  const group = new THREE.Group();
  group.position.set(0, 0, z);
  const mat = new THREE.MeshLambertMaterial({ color: 0xf1e3c4 });
  const geo = new THREE.CylinderGeometry(0.018, 0.018, 0.71, 8);
  const stumps = [];
  for (const x of [-0.0953, 0, 0.0953]) {
    const s = new THREE.Mesh(geo, mat);
    s.position.set(x, 0.355, 0);
    s.castShadow = true;
    group.add(s);
    stumps.push({ mesh: s, base: s.position.clone(), vel: new THREE.Vector3(), rot: new THREE.Vector3() });
  }
  const bailGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6);
  const bails = [];
  for (const x of [-0.048, 0.048]) {
    const b = new THREE.Mesh(bailGeo, mat);
    b.rotation.z = Math.PI / 2;
    b.position.set(x, 0.715, 0);
    group.add(b);
    bails.push({ mesh: b, base: b.position.clone(), vel: new THREE.Vector3(), rot: new THREE.Vector3() });
  }
  const parts = [...stumps, ...bails];
  let flying = false;
  return {
    group, z,
    break(dir = new THREE.Vector3(0, 0, -1), power = 1) {
      flying = true;
      for (const p of parts) {
        p.vel.set(dir.x * 2 * power + (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 2.5 * power, dir.z * 3 * power + (Math.random() - 0.5));
        p.rot.set((Math.random() - 0.5) * 10, 0, (Math.random() - 0.5) * 10);
      }
      bails.forEach((b) => { b.vel.y += 3; });
    },
    reset() {
      flying = false;
      for (const p of parts) {
        p.mesh.position.copy(p.base);
        p.mesh.rotation.set(0, 0, p === bails[0] || p === bails[1] ? Math.PI / 2 : 0);
      }
    },
    update(dt) {
      if (!flying) return;
      for (const p of parts) {
        if (p.mesh.position.y <= 0.02 && p.vel.y <= 0) continue;
        p.vel.y -= 9.81 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rot.x * dt;
        p.mesh.rotation.z += p.rot.z * dt;
        if (p.mesh.position.y < 0.02) { p.mesh.position.y = 0.02; p.vel.set(0, 0, 0); }
      }
    },
  };
}
