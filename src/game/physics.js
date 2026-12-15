import * as THREE from 'three';
import { PITCH_HALF, BOUNDARY } from './world.js';

export const GRAV = 9.81;
export const R = 0.036;
const DRAG = 0.0056; // quadratic drag coefficient per metre for a hit ball

const SPIN_STYLES = ['OB', 'LB', 'SLA', 'SLC'];

// ---------------------------------------------------------------- deliveries
// turn: physical sideways sign after bounce (+x = into a right-hander)
// swing: 'in' | 'out' relative to the batter
export const DELIVERIES = {
  pace: [
    { id: 'seam', name: 'Seam' },
    { id: 'in', name: 'Inswinger', swing: 'in' },
    { id: 'out', name: 'Outswinger', swing: 'out' },
    { id: 'yorker', name: 'Yorker', len: 0.6, speed: 1.03 },
    { id: 'bouncer', name: 'Bouncer', len: 10.8, speed: 1.04, bounce: 0.08 },
    { id: 'slower', name: 'Slower ball', speed: 0.78, deceive: 0.6 },
    { id: 'offcut', name: 'Off cutter', cut: 'in', speed: 0.9, deceive: 0.25 },
    { id: 'legcut', name: 'Leg cutter', cut: 'out', speed: 0.9, deceive: 0.25 },
  ],
  OB: [
    { id: 'stock', name: 'Off-break', turn: 1 },
    { id: 'arm', name: 'Arm ball', turn: 0, drift: -1, speed: 1.1 },
    { id: 'doosra', name: 'Doosra', turn: -1, deceive: 0.5 },
    { id: 'top', name: 'Top-spinner', turn: 0.15, bounce: 0.12, dip: true },
    { id: 'carrom', name: 'Carrom ball', turn: -0.6, deceive: 0.35 },
    { id: 'flat', name: 'Quicker flat', turn: 0.5, speed: 1.15 },
  ],
  LB: [
    { id: 'stock', name: 'Leg-break', turn: -1 },
    { id: 'googly', name: 'Googly', turn: 1, deceive: 0.55 },
    { id: 'top', name: 'Top-spinner', turn: -0.15, bounce: 0.14, dip: true },
    { id: 'flipper', name: 'Flipper', turn: 0, bounce: -0.18, speed: 1.12, deceive: 0.3 },
    { id: 'slider', name: 'Slider', turn: -0.1, speed: 1.08, bounce: -0.08 },
  ],
  SLA: [
    { id: 'stock', name: 'Stock (away)', turn: -1 },
    { id: 'arm', name: 'Arm ball', turn: 0, drift: 1, speed: 1.1 },
    { id: 'flight', name: 'Flighted', turn: -1.3, speed: 0.88, dip: true },
    { id: 'flat', name: 'Quicker flat', turn: -0.4, speed: 1.15 },
    { id: 'carrom', name: 'Carrom ball', turn: 0.6, deceive: 0.35 },
  ],
  SLC: [
    { id: 'stock', name: 'Wrist-spin', turn: 1 },
    { id: 'googly', name: 'Wrong-un', turn: -1, deceive: 0.55 },
    { id: 'top', name: 'Top-spinner', turn: 0.15, bounce: 0.14, dip: true },
    { id: 'flipper', name: 'Flipper', turn: 0, bounce: -0.18, speed: 1.12 },
  ],
};

export function deliverySet(style) {
  return SPIN_STYLES.includes(style) ? DELIVERIES[style] : DELIVERIES.pace;
}

const BASE_KMH = { RF: 143, RFM: 135, RM: 124, LF: 141, LFM: 133, LM: 123, OB: 86, SLA: 86, LB: 82, SLC: 82 };
export function bowlerKmh(p) {
  const base = BASE_KMH[p.style] ?? 120;
  return base + ((p.bowl - 75) / 25) * (SPIN_STYLES.includes(p.style) ? 4 : 7);
}

export const isSpinStyle = (s) => SPIN_STYLES.includes(s);

// release point x for arm / side of wicket
export function releaseX(arm, around) {
  if (arm === 'R') return around ? 0.75 : -0.38;
  return around ? -0.75 : 0.38;
}

// ---------------------------------------------------------------- ball simulation
export class BallSim {
  constructor() {
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.mode = 'held'; // held | delivery | free | dead
    this.swingAcc = 0;
    this.bounced = 0;
    this.bounceSpot = null;
    this.e = 0.68; this.keep = 0.86; this.turn = 0;
    this.touchedGround = false;
    this.t = 0;
  }

  clone() {
    const b = new BallSim();
    b.pos.copy(this.pos); b.vel.copy(this.vel);
    Object.assign(b, { mode: this.mode, swingAcc: this.swingAcc, bounced: this.bounced, e: this.e, keep: this.keep, turn: this.turn, touchedGround: this.touchedGround, bounceSpot: this.bounceSpot ? this.bounceSpot.clone() : null, t: this.t });
    return b;
  }

  // set up a delivery that lands exactly on (tx, tz)
  deliver({ release, tx, tz, speed, swingAcc, e, keep, turn }) {
    this.reset();
    this.mode = 'delivery';
    this.pos.copy(release);
    const dz = tz - release.z;
    const dx = tx - release.x;
    const horiz = Math.hypot(dx, dz);
    const t = horiz / speed;
    this.vel.set((dx - 0.5 * swingAcc * t * t) / t, (R - release.y + 0.5 * GRAV * t * t) / t, dz / t);
    this.swingAcc = swingAcc; this.e = e; this.keep = keep; this.turn = turn;
    this.flightTime = t;
  }

  step(dt) {
    this.t += dt;
    if (this.mode === 'delivery') {
      this.vel.y -= GRAV * dt;
      if (!this.bounced) this.vel.x += this.swingAcc * dt;
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y <= R && this.vel.y < 0) {
        this.pos.y = R;
        if (!this.bounced) {
          this.bounceSpot = this.pos.clone();
          this.vel.y = -this.vel.y * this.e;
          this.vel.z *= this.keep;
          this.vel.x = this.vel.x * this.keep + this.turn;
        } else {
          this.vel.y = -this.vel.y * 0.3;
          this.vel.multiplyScalar(0.7);
        }
        this.bounced++;
      }
    } else if (this.mode === 'free') {
      const sp = this.vel.length();
      const airborne = this.pos.y > R + 0.01 || this.vel.y > 0.05;
      if (airborne) {
        this.vel.addScaledVector(this.vel, -DRAG * sp * dt);
        this.vel.y -= GRAV * dt;
      } else {
        // rolling on the outfield
        const h = Math.hypot(this.vel.x, this.vel.z);
        const dec = 3.4 * dt;
        if (h <= dec) { this.vel.x = 0; this.vel.z = 0; } else { const k = (h - dec) / h; this.vel.x *= k; this.vel.z *= k; }
        this.vel.y = 0;
        this.pos.y = R;
        this.touchedGround = true;
      }
      this.pos.addScaledVector(this.vel, dt);
      if (this.pos.y < R) {
        this.pos.y = R;
        this.touchedGround = true;
        if (this.vel.y < -1.2) {
          this.vel.y = -this.vel.y * 0.32;
          this.vel.x *= 0.72; this.vel.z *= 0.72;
        } else this.vel.y = 0;
      }
    }
  }

  // Predict the rest of the path for fielding decisions
  predict(maxT = 9, dt = 1 / 60) {
    const b = this.clone();
    const out = [];
    let t = 0;
    let crossed = null;
    while (t < maxT) {
      b.step(dt);
      t += dt;
      out.push({ t, x: b.pos.x, y: b.pos.y, z: b.pos.z, ground: b.touchedGround });
      if (!crossed && Math.hypot(b.pos.x, b.pos.z) > BOUNDARY) {
        crossed = { t, six: !b.touchedGround };
        break;
      }
    }
    return { path: out, boundary: crossed };
  }
}

// predict when a delivery reaches plane z = zc
export function predictCross(ball, zc, maxT = 2) {
  const b = ball.clone();
  const dt = 1 / 480;
  let t = 0;
  let prev = b.pos.clone();
  while (t < maxT) {
    b.step(dt); t += dt;
    if (b.pos.z <= zc) {
      const f = (prev.z - zc) / (prev.z - b.pos.z || 1);
      return { t: t - dt + f * dt, pos: prev.clone().lerp(b.pos, f), vel: b.vel.clone(), bounceSpot: b.bounceSpot, bounced: b.bounced };
    }
    prev.copy(b.pos);
  }
  return null;
}

// ---------------------------------------------------------------- shot model
const deg = Math.PI / 180;
const smooth = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));

export function shotKind(angleRel, type) {
  if (type === 'defend') return 'defend';
  if (type === 'leave') return 'leave';
  const a = angleRel;
  if (a > 128) return 'glide';
  if (a > 62) return 'cut';
  if (a > -28) return type === 'loft' ? 'loft' : 'drive';
  if (a > -78) return type === 'loft' ? 'loft' : 'flick';
  if (a > -132) return 'pull';
  return 'glance';
}

// xRel: + is outside off (m from middle), len: bounce distance from striker stumps (m), h: height at bat
export function suitability(kind, xRel, len, h) {
  const full = 1 - smooth(len, 6.8, 9.5);
  const short = smooth(len, 6.5, 9);
  const width = smooth(xRel, 0.1, 0.45);
  const onStumps = 1 - smooth(Math.abs(xRel), 0.2, 0.6);
  const leg = smooth(-xRel, -0.1, 0.25);
  const high = h > 1.25 ? 0.4 : 1;
  switch (kind) {
    case 'defend': return 0.85;
    case 'leave': return 1;
    case 'drive': return (0.35 + 0.65 * full) * (0.55 + 0.45 * Math.max(onStumps, width)) * high;
    case 'loft': return (0.25 + 0.75 * full) * (0.5 + 0.5 * Math.max(onStumps, width * 0.9)) * (h > 1.1 ? 0.3 : 1);
    case 'cut': return (0.3 + 0.7 * short) * (0.2 + 0.8 * width) * (h > 1.5 ? 0.5 : 1);
    case 'glide': return (0.3 + 0.7 * width) * 0.85;
    case 'flick': return (0.35 + 0.65 * full) * (0.3 + 0.7 * Math.max(leg, onStumps * 0.8));
    case 'pull': return (0.15 + 0.85 * short) * (0.5 + 0.5 * (1 - width)) * (h > 0.6 ? 1 : 0.5);
    case 'glance': return (0.3 + 0.7 * leg) * 0.9;
    default: return 0.5;
  }
}

export function timingLabel(e, win) {
  const a = Math.abs(e);
  if (a <= win.perfect) return { label: 'PERFECT', q: 1 };
  if (a <= win.good) return { label: e > 0 ? 'GOOD (early)' : 'GOOD (late)', q: 0.86 };
  if (a <= win.ok) return { label: e > 0 ? 'EARLY' : 'LATE', q: 0.62 };
  return { label: e > 0 ? 'TOO EARLY' : 'TOO LATE', q: 0.35 };
}

const randn = () => { let u = 0; let v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
export { randn };

/**
 * Resolve bat-on-ball.
 * ctx: { e (timing error s), win, angleRel (deg, + = off side), type, kind, offSign, contact {pos, vel},
 *        len, batSkill (0..1), difficulty (0..1 how hard the ball is), deceive }
 */
export function resolveShot(ctx) {
  const { e, win, angleRel, type, kind, offSign, contact, len, batSkill, difficulty } = ctx;
  const xRel = contact.pos.x * offSign;
  const tl = timingLabel(e, win);
  const suit = suitability(kind, xRel, len, contact.pos.y);
  const q = Math.max(0.05, tl.q * (0.55 + 0.45 * suit) * (0.8 + 0.2 * batSkill));
  const inSpeed = contact.vel.length();

  if (kind === 'leave') return { result: 'leave', q, timing: tl, suit };

  // miss / edge chances grow with poor quality and testing deliveries
  const diff = 0.6 + difficulty * 0.9;
  const tooFar = Math.abs(e) > win.ok * 1.9;
  let pMiss = tooFar ? 0.9 : Math.min(0.75, (1 - q) * 0.42 * diff);
  let pEdge = tooFar ? 0.08 : Math.min(0.5, (1 - q) * (kind === 'defend' ? 0.25 : 0.36) * diff);
  if (kind === 'defend') pMiss *= 0.5;
  if (kind === 'cut' || kind === 'glide') pEdge *= 1.25;
  const r = Math.random();
  if (r < pMiss) return { result: 'miss', q, timing: tl, suit };

  let ang; let speed; let elev;
  if (r < pMiss + pEdge) {
    // edge
    const thin = Math.random() < 0.6;
    const offEdge = kind !== 'flick' && kind !== 'pull' && kind !== 'glance' ? true : Math.random() < 0.35;
    const side = offEdge ? 1 : -1;
    if (thin) {
      ang = side * (158 + Math.random() * 16);
      speed = inSpeed * (0.45 + Math.random() * 0.25);
      elev = (Math.random() * 10 - 1) * deg;
    } else {
      ang = side * (112 + Math.random() * 35);
      speed = 12 + Math.random() * 10;
      elev = (Math.random() * 22 - 4) * deg;
    }
    return { result: 'edge', q, timing: tl, suit, vel: dirVec(ang, elev, speed, offSign), angleRel: ang };
  }

  // clean-ish contact: direction shifts with timing (early -> leg side, late -> off side)
  ang = angleRel - e * 260 + randn() * (1 - q) * 16;
  if (kind === 'defend') {
    speed = 3 + Math.random() * 4 + inSpeed * 0.05;
    elev = -8 * deg;
    ang = angleRel * 0.4 + randn() * 10;
  } else if (type === 'loft') {
    speed = 15 + 19 * q + batSkill * 3 + inSpeed * 0.04;
    elev = (q > 0.7 ? 26 + Math.random() * 10 : 34 + (1 - q) * 30 + Math.random() * 10) * deg;
  } else {
    speed = 10 + 19 * q + batSkill * 3 + inSpeed * 0.06;
    // ground shots are hit down; mistimed ones can pop up
    elev = (q < 0.45 && Math.random() < 0.4 ? 12 + Math.random() * 18 : -7 + Math.random() * 7) * deg;
    if (kind === 'pull' && contact.pos.y > 1.0) elev += 8 * deg;
  }
  return { result: 'hit', q, timing: tl, suit, vel: dirVec(ang, elev, speed, offSign), angleRel: ang };
}

// angleRel (deg, 0 = straight back past the bowler, + = off side) -> world velocity
export function dirVec(angleRel, elev, speed, offSign) {
  const a = angleRel * deg;
  const h = Math.cos(elev) * speed;
  return new THREE.Vector3(Math.sin(a) * offSign * h, Math.sin(elev) * speed, Math.cos(a) * h);
}

// world xz direction -> angleRel
export function worldToAngleRel(dx, dz, offSign) {
  return Math.atan2(dx * offSign, dz) / deg;
}

// ---------------------------------------------------------------- LBW / ball tracking
export function lbwCheck({ bounceSpot, impact, vel, offSign, shotOffered }) {
  const xb = bounceSpot ? bounceSpot.x * offSign : 0;
  const xi = impact.x * offSign;
  const pitchedOutsideLeg = bounceSpot ? xb < -0.13 : false;
  const inLine = Math.abs(xi) <= 0.13;
  const outsideOff = xi > 0.13;
  // project to the stumps
  const dz = impact.z - -PITCH_HALF;
  const t = dz / Math.max(1, -vel.z);
  const x = impact.x + vel.x * t;
  const y = impact.y + vel.y * t - 0.5 * GRAV * t * t;
  const ax = Math.abs(x);
  const hitting = ax < 0.114 + R && y < 0.71 + R && y > 0;
  const clipping = hitting && (ax > 0.08 || y > 0.64);
  const out = !pitchedOutsideLeg && (inLine || (outsideOff && !shotOffered)) && hitting;
  return {
    out, clipping,
    pitching: pitchedOutsideLeg ? 'Outside leg' : xb > 0.13 ? 'Outside off' : 'In line',
    impactTxt: inLine ? 'In line' : outsideOff ? 'Outside off' : 'Outside leg',
    wickets: hitting ? (clipping ? "Umpire's call" : 'Hitting') : 'Missing',
  };
}
