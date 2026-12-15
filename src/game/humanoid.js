import * as THREE from 'three';

// Shared geometry for all figures (keeps memory and draw setup low)
const G = {
  torso: new THREE.CapsuleGeometry(0.17, 0.32, 3, 8),
  head: new THREE.SphereGeometry(0.105, 12, 10),
  helmet: new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
  grill: new THREE.BoxGeometry(0.16, 0.1, 0.04),
  cap: new THREE.CylinderGeometry(0.11, 0.115, 0.07, 12),
  brim: new THREE.BoxGeometry(0.16, 0.015, 0.12),
  hat: new THREE.CylinderGeometry(0.17, 0.17, 0.02, 14),
  upper: new THREE.CapsuleGeometry(0.05, 0.24, 2, 6),
  lower: new THREE.CapsuleGeometry(0.043, 0.22, 2, 6),
  thigh: new THREE.CapsuleGeometry(0.075, 0.34, 2, 6),
  shin: new THREE.CapsuleGeometry(0.06, 0.34, 2, 6),
  pad: new THREE.BoxGeometry(0.15, 0.5, 0.13),
  shoe: new THREE.BoxGeometry(0.1, 0.07, 0.24),
  glove: new THREE.SphereGeometry(0.06, 8, 6),
  blade: new THREE.BoxGeometry(0.108, 0.56, 0.05),
  handle: new THREE.CylinderGeometry(0.017, 0.017, 0.3, 6),
};
G.torso.translate(0, 0.28, 0);
G.upper.translate(0, -0.15, 0);
G.lower.translate(0, -0.13, 0);
G.thigh.translate(0, -0.22, 0);
G.shin.translate(0, -0.21, 0);
G.pad.translate(0, -0.2, 0.02);

const matCache = new Map();
function mat(color) {
  const key = typeof color === 'number' ? color : new THREE.Color(color).getHex();
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color: key }));
  return matCache.get(key);
}

const SKINS = [0x8d5a3b, 0xc68a5a, 0xe0ac7e, 0x6b4430, 0xf1c9a5, 0xa86f48];

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export class Humanoid {
  constructor({ shirt = '#1c4fa1', pants = '#1c4fa1', skin, helmet = false, pads = false, bat = false, gloves = false, umpire = false, capColor } = {}) {
    this.root = new THREE.Group();
    skin ??= SKINS[(Math.random() * SKINS.length) | 0];
    this.opts = { shirt, pants, skin, helmet, pads, bat, gloves, umpire, capColor }; // lets another screen build the same figure
    const skinMat = mat(skin);
    const shirtMat = mat(shirt);
    const pantsMat = mat(pants);
    const white = mat(0xf5f5f5);
    const dark = mat(0x222222);

    this.hips = new THREE.Group();
    this.hips.position.y = 0.98;
    this.root.add(this.hips);

    this.chest = new THREE.Group();
    this.hips.add(this.chest);
    const torso = new THREE.Mesh(G.torso, umpire ? mat(0xf0f0f0) : shirtMat);
    torso.scale.set(1, 1, 0.75);
    this.chest.add(torso);

    const head = new THREE.Mesh(G.head, skinMat);
    head.position.y = 0.72;
    this.chest.add(head);
    if (helmet) {
      const h = new THREE.Mesh(G.helmet, mat(capColor ?? 0x0d1b3e));
      h.position.y = 0.74;
      const gr = new THREE.Mesh(G.grill, mat(0x9a9a9a));
      gr.position.set(0, 0.69, 0.11);
      this.chest.add(h, gr);
    } else if (umpire) {
      const hat = new THREE.Mesh(G.hat, white); hat.position.y = 0.8;
      const top = new THREE.Mesh(G.cap, white); top.position.y = 0.83;
      this.chest.add(hat, top);
    } else {
      const c = new THREE.Mesh(G.cap, mat(capColor ?? shirt)); c.position.y = 0.8;
      const b = new THREE.Mesh(G.brim, mat(capColor ?? shirt)); b.position.set(0, 0.775, 0.1);
      this.chest.add(c, b);
    }

    // arms
    const mkArm = (side) => {
      const sh = new THREE.Group();
      sh.position.set(side * 0.21, 0.52, 0);
      const up = new THREE.Mesh(G.upper, umpire ? mat(0xf0f0f0) : shirtMat);
      const el = new THREE.Group(); el.position.y = -0.3;
      const lo = new THREE.Mesh(G.lower, skinMat);
      el.add(lo);
      if (gloves) { const gl = new THREE.Mesh(G.glove, white); gl.position.y = -0.27; el.add(gl); }
      sh.add(up, el);
      this.chest.add(sh);
      return { sh, el };
    };
    this.armL = mkArm(1);
    this.armR = mkArm(-1);

    // legs
    const mkLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, 0, 0);
      const th = new THREE.Mesh(G.thigh, umpire ? mat(0x1d1d2a) : pantsMat);
      const knee = new THREE.Group(); knee.position.y = -0.46;
      const sh = new THREE.Mesh(G.shin, umpire ? mat(0x1d1d2a) : pantsMat);
      knee.add(sh);
      if (pads) { const p = new THREE.Mesh(G.pad, white); knee.add(p); }
      const shoe = new THREE.Mesh(G.shoe, umpire ? dark : white);
      shoe.position.set(0, -0.47, 0.05);
      knee.add(shoe);
      hip.add(th, knee);
      this.hips.add(hip);
      return { hip, knee };
    };
    this.legL = mkLeg(1);
    this.legR = mkLeg(-1);

    // bat rig: yaw -> tilt -> pitch, attached at the chest
    if (bat) {
      this.batYaw = new THREE.Group();
      this.batYaw.position.set(0, 0.42, 0);
      this.batTilt = new THREE.Group();
      this.batPitch = new THREE.Group();
      this.batYaw.add(this.batTilt);
      this.batTilt.add(this.batPitch);
      this.chest.add(this.batYaw);
      const handle = new THREE.Mesh(G.handle, dark);
      handle.position.y = -0.52;
      const blade = new THREE.Mesh(G.blade, mat(0xe8cf98));
      blade.position.y = -0.95;
      this.batPitch.add(handle, blade);
      // hands on the handle
      const gl1 = new THREE.Mesh(G.glove, white); gl1.position.y = -0.42;
      const gl2 = new THREE.Mesh(G.glove, white); gl2.position.y = -0.52;
      this.batPitch.add(gl1, gl2);
      // arms live inside the bat rig so they always hold the handle
      for (const side of [1, -1]) {
        const a = new THREE.Mesh(G.upper, shirtMat);
        a.scale.set(1, 1.55, 1);
        a.position.set(side * 0.19, 0.08, 0);
        a.rotation.z = -side * 0.36;
        this.batPitch.add(a);
      }
      this.armL.sh.visible = false;
      this.armR.sh.visible = false;
      this.bat = blade;
    }

    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    this.pose = { name: 'idle', t: 0, p: null };
  }

  setShadow(on) { this.root.traverse((o) => { if (o.isMesh) o.castShadow = on; }); }

  reset() {
    this.hips.position.y = 0.98;
    this.root.rotation.z = 0;
    this.hips.rotation.set(0, 0, 0);
    if (this.batYaw) { this.batYaw.rotation.set(0, 0, 0); this.batTilt.rotation.set(0, 0, 0); this.batPitch.rotation.set(0, 0, 0); }
    this.chest.rotation.set(0, 0, 0);
    for (const a of [this.armL, this.armR]) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); }
    for (const l of [this.legL, this.legR]) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); }
  }

  // Apply a pose; pure function of (name, t, params) so replays can re-apply it
  apply(name, t = 0, p = null) {
    this.pose = { name, t, p };
    this.reset();
    const f = this[`pose_${name}`];
    if (f) f.call(this, t, p || {});
  }

  pose_idle(t) {
    const b = Math.sin(t * 1.5) * 0.02;
    this.armL.sh.rotation.z = 0.12 + b; this.armR.sh.rotation.z = -0.12 - b;
    if (this.batYaw) { this.batPitch.rotation.x = -0.4; }
  }

  pose_ready(t) {
    // fielder walking-in / crouch
    this.hips.position.y = 0.86;
    this.chest.rotation.x = 0.35;
    this.legL.hip.rotation.x = -0.5; this.legL.knee.rotation.x = 0.6;
    this.legR.hip.rotation.x = -0.5; this.legR.knee.rotation.x = 0.6;
    this.legL.hip.rotation.z = 0.15; this.legR.hip.rotation.z = -0.15;
    this.armL.sh.rotation.x = -0.6; this.armR.sh.rotation.x = -0.6;
    this.armL.el.rotation.x = -0.4; this.armR.el.rotation.x = -0.4;
  }

  pose_keeper(t) {
    this.hips.position.y = 0.6;
    this.chest.rotation.x = 0.5;
    for (const [l, s] of [[this.legL, 1], [this.legR, -1]]) { l.hip.rotation.x = -1.3; l.knee.rotation.x = 1.9; l.hip.rotation.z = s * 0.35; }
    this.armL.sh.rotation.x = -1.1; this.armR.sh.rotation.x = -1.1;
    this.armL.sh.rotation.z = -0.3; this.armR.sh.rotation.z = 0.3;
  }

  pose_umpire() {
    this.chest.rotation.x = 0.15;
    this.armL.sh.rotation.x = -0.2; this.armR.sh.rotation.x = -0.2;
  }

  pose_finger() {
    this.armR.sh.rotation.x = Math.PI * 0.95;
    this.armR.sh.rotation.z = 0.1;
  }

  pose_run(t, p) {
    const s = Math.sin(t * (p.rate ?? 11));
    const c = Math.cos(t * (p.rate ?? 11));
    const amp = p.amp ?? 0.85;
    this.chest.rotation.x = 0.18;
    this.hips.position.y = 0.95 + Math.abs(c) * 0.04;
    this.legL.hip.rotation.x = -s * amp; this.legR.hip.rotation.x = s * amp;
    this.legL.knee.rotation.x = Math.max(0, s) * 1.1 + 0.2; this.legR.knee.rotation.x = Math.max(0, -s) * 1.1 + 0.2;
    if (this.batYaw) {
      this.batPitch.rotation.x = -0.9 - s * 0.2;
      this.batYaw.rotation.y = 0.4;
    } else {
      this.armL.sh.rotation.x = s * amp; this.armR.sh.rotation.x = -s * amp;
      this.armL.el.rotation.x = -0.9; this.armR.el.rotation.x = -0.9;
    }
  }

  pose_stance(t, p) {
    // batter side-on, bat grounded behind the toe
    this.hips.position.y = 0.92;
    this.chest.rotation.x = 0.22;
    const s = p.s; // +1 if bowler is at local +x
    this.chest.rotation.y = s * 0.35; // head looks toward bowler
    this.legL.hip.rotation.z = 0.14; this.legR.hip.rotation.z = -0.14;
    this.legL.knee.rotation.x = 0.15; this.legR.knee.rotation.x = 0.15;
    this.legL.hip.rotation.x = -0.1; this.legR.hip.rotation.x = -0.1;
    this.batYaw.rotation.y = s * Math.PI / 2 - this.chest.rotation.y;
    this.batPitch.rotation.x = 0.25 + Math.sin(t * 2) * 0.05;
    if (p.trigger) this.batPitch.rotation.x = 0.25 + p.trigger * 1.0;
  }

  // shot: p = { s, yaw (local yaw of swing target), kind, foot } ; t 0..1 ; contact at 0.5
  pose_shot(t, p) {
    const s = p.s;
    const kind = p.kind;
    const front = p.foot === 'front';
    this.hips.position.y = front ? 0.86 : 0.93;
    this.chest.rotation.x = front ? 0.35 : 0.15;
    // footwork
    const stride = ease(clamp01(t / 0.45));
    const fLeg = s > 0 ? this.legL : this.legR; // leg nearer the bowler
    const bLeg = s > 0 ? this.legR : this.legL;
    if (kind === 'advance') {
      this.pose_run(t * 2, { rate: 12, amp: 0.6 });
      return;
    }
    if (front) {
      fLeg.hip.rotation.z = s * 0.55 * stride; fLeg.knee.rotation.x = 0.35 * stride;
      bLeg.hip.rotation.z = -s * 0.12; bLeg.knee.rotation.x = 0.4 * stride;
    } else {
      bLeg.hip.rotation.z = -s * 0.3 * stride; fLeg.hip.rotation.z = s * 0.1;
    }
    // body opens toward the shot after contact
    const open = ease(clamp01((t - 0.4) / 0.5));
    const baseYaw = s * 0.35;
    this.chest.rotation.y = lerp(baseYaw, baseYaw + p.yaw * 0.5, open);
    const toBowler = s * Math.PI / 2;
    let pitchA; let tilt = 0; let yaw;
    const swingYaw = lerp(toBowler, p.yaw, ease(clamp01((t - 0.3) / 0.3)));
    if (kind === 'leave') {
      pitchA = lerp(0.3, 2.6, ease(clamp01(t / 0.4)));
      yaw = toBowler;
    } else if (kind === 'defend') {
      pitchA = t < 0.3 ? lerp(0.3, 1.4, ease(t / 0.3)) : lerp(1.4, -0.35, ease(clamp01((t - 0.3) / 0.25)));
      yaw = lerp(toBowler, p.yaw, 0.5);
    } else {
      const finish = kind === 'loft' ? -2.9 : kind === 'cut' || kind === 'pull' ? -2.2 : -2.3;
      if (t < 0.32) pitchA = lerp(0.3, 2.3, ease(t / 0.32));
      else pitchA = lerp(2.3, finish, ease(clamp01((t - 0.32) / 0.5)));
      yaw = swingYaw;
      if (kind === 'cut' || kind === 'pull') tilt = s * 1.0 * ease(clamp01((t - 0.2) / 0.3));
      if (kind === 'sweep') { tilt = s * 1.3; this.hips.position.y = 0.6; fLeg.knee.rotation.x = 1.4; bLeg.knee.rotation.x = 1.6; }
    }
    this.batYaw.rotation.y = yaw - this.chest.rotation.y;
    this.batTilt.rotation.z = tilt;
    this.batPitch.rotation.x = pitchA;
  }

  // bowler: phase 'runup' (t seconds) or 'deliver' (t 0..1, release ~0.55)
  pose_bowl(t, p) {
    const arm = p.arm === 'L' ? this.armL : this.armR;
    const other = p.arm === 'L' ? this.armR : this.armL;
    if (p.phase === 'runup') {
      this.pose_run(t, { rate: p.pace ? 12 : 9, amp: p.pace ? 0.8 : 0.5 });
      return;
    }
    const k = clamp01(t);
    // gather & leap
    this.chest.rotation.x = lerp(-0.1, 0.55, ease(clamp01((k - 0.3) / 0.5)));
    this.chest.rotation.y = lerp(p.arm === 'L' ? -0.9 : 0.9, 0, ease(clamp01((k - 0.25) / 0.4)));
    this.hips.position.y = 0.98 + Math.sin(clamp01(k / 0.45) * Math.PI) * 0.18;
    this.legL.hip.rotation.x = lerp(-0.6, 0.5, k); this.legR.hip.rotation.x = lerp(0.5, -0.9, k);
    this.legR.knee.rotation.x = 0.6 * (1 - k);
    arm.sh.rotation.x = lerp(0.3, Math.PI * 2.05, ease(clamp01((k - 0.15) / 0.7)));
    other.sh.rotation.x = lerp(-2.6, 0.6, ease(clamp01((k - 0.2) / 0.5)));
  }

  pose_throw(t, p) {
    const k = clamp01(t);
    this.chest.rotation.x = 0.2;
    this.armR.sh.rotation.x = k < 0.5 ? lerp(0, 2.6, k / 0.5) : lerp(2.6, 5.6, (k - 0.5) / 0.5);
    this.armR.el.rotation.x = -0.5;
    this.legL.hip.rotation.x = -0.4 * k; this.legR.hip.rotation.x = 0.3 * k;
  }

  pose_catch(t) {
    this.armL.sh.rotation.x = -1.3; this.armR.sh.rotation.x = -1.3;
    this.armL.el.rotation.x = -0.6; this.armR.el.rotation.x = -0.6;
    this.chest.rotation.x = 0.2;
  }

  pose_dive(t, p) {
    const k = ease(clamp01(t));
    this.root.rotation.z = (p.side || 1) * k * 1.3;
    this.armL.sh.rotation.x = Math.PI * 0.9; this.armR.sh.rotation.x = Math.PI * 0.9;
  }

  pose_celebrate(t) {
    const j = Math.abs(Math.sin(t * 6)) * 0.15;
    this.hips.position.y = 0.98 + j;
    this.armL.sh.rotation.x = Math.PI * 0.95; this.armR.sh.rotation.x = Math.PI * 0.95;
    this.armL.sh.rotation.z = 0.4; this.armR.sh.rotation.z = -0.4;
  }

  pose_raiseBat(t, p) {
    this.batYaw.rotation.y = 0;
    this.batPitch.rotation.x = Math.PI * 0.95;
    this.armR.sh.rotation.x = Math.PI * 0.9;
  }

  pose_dejected() {
    this.chest.rotation.x = 0.5;
    this.hips.position.y = 0.96;
    if (this.batYaw) this.batPitch.rotation.x = -0.2;
  }
}
