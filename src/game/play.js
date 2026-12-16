import * as THREE from 'three';
import { Humanoid } from './humanoid.js';
import { PITCH_HALF, BOUNDARY } from './world.js';
import {
  BallSim, R, deliverySet, bowlerKmh, releaseX, isSpinStyle, predictCross,
  resolveShot, shotKind, suitability, worldToAngleRel, lbwCheck, randn,
} from './physics.js';
import { chooseBowler, simulateOver, simulateInnings, aggression, isSpinner, maybeDeclare, bowlingOptions } from './sim.js';
import { commentaryFor } from './commentary.js';

const NULL_HUD = new Proxy({}, { get: () => () => {} });
const SOUND_FX = new Set(['bat', 'edge', 'bounce', 'pad', 'stumps', 'click', 'cheer', 'groan', 'tone']);

const DT = 1 / 240;
const LEAD = 0.2; // seconds from key press to bat reaching the ball
const CREASE_Z = PITCH_HALF - 1.22 - 0.25;
const RUN_FIRST = 3.0;
const RUN_NEXT = 2.65;

const FIELDS = {
  pp: [[165, 14], [100, 24], [62, 26], [22, 24], [-22, 24], [-62, 26], [-100, 24], [148, 58], [-155, 56]],
  middle: [[100, 24], [60, 26], [20, 25], [-20, 25], [-60, 26], [-100, 60], [-15, 70], [55, 66], [-150, 24]],
  death: [[100, 24], [55, 66], [12, 72], [-12, 72], [-55, 68], [-95, 62], [30, 25], [148, 58], [-160, 56]],
  testPace: [[163, 15], [156, 16], [149, 17], [122, 18], [92, 22], [55, 26], [18, 24], [-25, 24], [-160, 54]],
  testSpin: [[170, 3.2], [100, 5], [-100, 5], [60, 26], [18, 24], [-18, 26], [-60, 28], [-95, 58], [-160, 56]],
  defend: [[100, 60], [60, 66], [15, 72], [-15, 72], [-60, 68], [-100, 60], [148, 58], [-155, 56], [40, 25]],
};
const FIELD_MODES = ['auto', 'attack', 'balanced', 'defend'];

const deg = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const darken = (hex, k = 0.55) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return `#${c.getHexString()}`; };

export class Game {
  // net: present when this machine hosts an online match; the other player's side is then 'remote'.
  constructor({ world, match, hud, sound, settings, callbacks, net = null }) {
    this.w = world; this.m = match;
    this.net = net;
    this.lhud = hud; // this player's screen
    this.hud = net ? net.broadcastHud(hud) : hud; // both screens
    this.rhud = net ? net.remoteHud() : NULL_HUD; // the other player's screen
    this.snd = net ? new Proxy(sound, {
      get: (t, k) => {
        const v = t[k];
        if (typeof v !== 'function') return v;
        return SOUND_FX.has(k) ? (...a) => { net.event('snd', [k, ...a]); return v.apply(t, a); } : v.bind(t);
      },
    }) : sound;
    this.set = settings; this.cb = callbacks;
    this.rkeys = {}; // keys held by the remote player
    this.scene = world.scene; this.cam = world.camera;
    this.keys = {};
    this.autoplay = settings.playMode === 'watch';
    this.paused = false;
    this.deliveryIdx = 0;
    this.around = false;
    this.fieldMode = 0;
    this.marker = new THREE.Vector3(0, 0, -4);
    this.ball = new BallSim();
    this.time = 0;
    this.camPos = new THREE.Vector3(0, 7.5, 50);
    this.camLook = new THREE.Vector3(0, 1, -7);
    this.replayFrames = [];
    this.lastReplay = null;
    this.figs = [];

    const ballMat = new THREE.MeshStandardMaterial({ color: match.format.ball === 'red' ? 0xb3141c : 0xf7f7f7, roughness: 0.4 });
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R * 1.8, 14, 10), ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
    const trailGeo = new THREE.BufferGeometry();
    this.trailPts = new Float32Array(30 * 3);
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPts, 3));
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);

    this.onKeyDown = (e) => this.keyDown(e);
    this.onKeyUp = (e) => { this.keys[e.code] = false; };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.onPointer = (e) => this.pointer(e);
    // click to bowl with a mouse; on touch screens dragging aims and the BOWL button runs in
    this.onPointerDown = (e) => { this.lastPointer = e.pointerType; this.pointer(e); };
    this.onClick = (e) => {
      if (e.target !== this.w.renderer.domElement || this.paused) return;
      if (this.skipWait()) return; // tap/click skips a replay or the pause after a ball
      if (this.lastPointer === 'mouse' && this.state === 'aim' && this.userBowling()) this.startRunup();
    };
    world.renderer.domElement.addEventListener('pointermove', this.onPointer);
    world.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    world.renderer.domElement.addEventListener('click', this.onClick);
  }

  destroy() {
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.w.renderer.domElement.removeEventListener('pointermove', this.onPointer);
    this.w.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.w.renderer.domElement.removeEventListener('click', this.onClick);
    this.clearFigures();
    this.scene.remove(this.ballMesh, this.trail);
  }

  // ------------------------------------------------------------ control helpers
  get inn() { return this.m.cur; }
  humanCanBat() { return ['both', 'bat'].includes(this.set.playMode); }
  humanCanBowl() { return ['both', 'bowl'].includes(this.set.playMode); }
  // Who controls a side: 'local' (this device), 'remote' (online opponent) or 'ai'.
  ctrl(side) {
    if (this.net) {
      if (side === this.m.userSide) return this.autoplay ? 'ai' : 'local';
      return this.net.connected && !this.net.remoteAuto ? 'remote' : 'ai';
    }
    if (side !== this.m.userSide || this.autoplay) return 'ai';
    return (side === this.inn.bat ? this.humanCanBat() : this.humanCanBowl()) ? 'local' : 'ai';
  }
  batCtl() { return this.ctrl(this.inn.bat); }
  bowlCtl() { return this.ctrl(this.inn.bowl); }
  userBatting() { return this.batCtl() === 'local'; }
  userBowling() { return this.bowlCtl() === 'local'; }
  humanBatting() { return this.batCtl() !== 'ai'; }
  humanBowling() { return this.bowlCtl() !== 'ai'; }
  hudOf(ctl) { return ctl === 'local' ? this.lhud : ctl === 'remote' ? this.rhud : NULL_HUD; }

  breakStumps(i, dir, power) { this.w.stumps[i].break(dir, power); this.net?.event('stumps', [i, dir.x, dir.y, dir.z, power]); }
  resetStumps() { this.w.stumps.forEach((s) => s.reset()); this.net?.event('stumpsReset', []); }
  cheer(level) { this.w.cheer(level); this.net?.event('cheer', [level]); }

  // Should this innings be calculated instantly (user's side not played in this mode)?
  instantInnings() {
    const mode = this.set.playMode;
    if (mode === 'watch' || this.m.userSide < 0) return false;
    if (mode === 'bat' && this.inn.bowl === this.m.userSide) return true;
    if (mode === 'bowl' && this.inn.bat === this.m.userSide) return true;
    return false;
  }

  toggleAutoplay() {
    this.autoplay = !this.autoplay;
    this.lhud.flash(this.autoplay ? 'AUTOPLAY ON' : 'AUTOPLAY OFF', 'info', 1.2);
    this.lhud.setAutoplay(this.autoplay);
    this.handOver();
  }

  // the online opponent switched their autoplay
  toggleRemoteAutoplay() {
    if (!this.net) return;
    this.net.remoteAuto = !this.net.remoteAuto;
    this.rhud.flash(this.net.remoteAuto ? 'AUTOPLAY ON' : 'AUTOPLAY OFF', 'info', 1.2);
    this.rhud.setAutoplay(this.net.remoteAuto);
    this.handOver();
  }

  // control of a side changed mid-ball (autoplay toggled, opponent left): let the AI pick up any pending input
  handOver() {
    if (this.state === 'aim' && !this.humanBowling()) { this.hud.deliveries(null); this.aiChooseDelivery(); this.startRunup(); }
    if (this.state === 'select' && !this.humanBowling()) { this.hud.closeOverlays(); this.newBall(); }
    if (this.meter && !this.humanBowling() && this.meter.locked == null) this.meter.locked = 0.77;
    if (this.state === 'flight' && !this.shot && !this.aiShotPlan && !this.humanBatting()) this.aiBat();
    this.refreshHints();
  }

  // ------------------------------------------------------------ innings setup
  clearFigures() {
    for (const f of this.figs) this.scene.remove(f.h.root);
    this.figs = [];
  }

  startInnings() {
    const inn = this.inn;
    this.hud.update(this.m);
    if (this.instantInnings()) {
      this.hud.flash(`Calculating ${this.m.teams[inn.bat].short} innings…`, 'info', 1.2);
      this.state = 'instant';
      this.timer = 0.6;
      return;
    }
    this.buildFigures();
    this.newBall();
  }

  buildFigures() {
    this.clearFigures();
    const inn = this.inn;
    const f = this.m.format;
    const whites = f.kit === 'whites';
    const kit = (team) => ({
      shirt: whites ? '#f2f2f2' : team.colors[0],
      pants: whites ? '#efefef' : darken(team.colors[0], 0.5),
      capColor: team.colors[0],
    });
    const bk = kit(this.m.teams[inn.bat]);
    const fk = kit(this.m.teams[inn.bowl]);
    // shadows: everyone on high; on medium only the figures the camera sees up close
    const q = this.set.quality;
    this.batFigs = {};
    for (const id of [inn.striker, inn.nonStriker]) {
      const h = new Humanoid({ ...bk, helmet: true, pads: true, bat: true, gloves: true, capColor: whites ? '#13294b' : bk.capColor });
      this.addFig(h, 'bat', this.m.player(inn.bat, id));
      this.batFigs[id] = h;
    }
    this.fielders = [];
    for (const p of this.m.xis[inn.bowl]) {
      const h = new Humanoid({ ...fk, gloves: p.keeper, pads: p.keeper });
      const fig = this.addFig(h, 'field', p);
      this.fielders.push(fig);
    }
    this.keeperFig = this.fielders.find((x) => x.player.keeper) || this.fielders[0];
    this.umpires = [new Humanoid({ umpire: true }), new Humanoid({ umpire: true })];
    this.umpires.forEach((h) => this.addFig(h, 'ump'));
    for (const fg of this.figs) fg.h.setShadow(q === 'high' || (q === 'medium' && (fg.kind === 'bat' || fg.player?.keeper)));
    this.w.renderer.compile(this.scene, this.cam); // avoid a shader-compile stall on the first ball
    if (this.net) this.net.event('figs', [this.figs.map((fg) => fg.h.opts)]);
  }

  addFig(h, kind, player) {
    this.scene.add(h.root);
    const fig = { h, kind, player, target: null, speed: 0 };
    this.figs.push(fig);
    return fig;
  }

  batFigFor(id) {
    if (this.batFigs[id]) return this.batFigs[id];
    // a new batter takes over the figure of the dismissed one
    const inn = this.inn;
    const freeId = Object.keys(this.batFigs).find((k) => k !== inn.striker && k !== inn.nonStriker);
    const h = this.batFigs[freeId];
    delete this.batFigs[freeId];
    this.batFigs[id] = h;
    const fig = this.figs.find((f) => f.h === h);
    fig.player = this.m.player(inn.bat, id);
    return h;
  }

  // ------------------------------------------------------------ ball lifecycle
  newBall() {
    const inn = this.inn;
    if (inn.closed) return;
    this.resetStumps();
    this.w.pitchSpot.visible = false;
    this.ball.reset();
    this.shot = null; this.contact = null; this.live = null; this.outcome = null;
    this.pressT = null; this.advance = 0; this.meter = null; this.remoteNoShot = false; this.holdT = 0;
    this.deadInfo = null; this.padChecked = false; this.stumpsChecked = false; this.del = null;
    this.lbw = null; this.replayAfter = false; this.aiShotPlan = null; this.shotAnimT = undefined;
    this.replayFrames = [];
    this.hud.timing('');
    this.hud.update(this.m);

    if (!inn.currentBowler) {
      if (this.humanBowling()) {
        this.state = 'select';
        const opts = bowlingOptions(this.m.xis[inn.bowl]);
        const all = this.m.xis[inn.bowl];
        const list = [...opts, ...all.filter((p) => !opts.includes(p))].map((p) => ({ p, ok: this.m.canBowl(p.id), fig: inn.bowlers[p.id] }));
        this.hudOf(this.bowlCtl()).bowlerSelect(list, this.m.fmt, (id) => {
          if (this.state !== 'select' || inn.currentBowler) return;
          if (!this.m.player(inn.bowl, id) || !this.m.canBowl(id)) { this.newBall(); return; } // ask again
          this.m.setBowler(id); this.newBall();
        });
        this.refreshHints();
        this.positionForBall();
        return;
      }
      this.m.setBowler(chooseBowler(this.m).id);
    }
    this.bowler = this.m.player(inn.bowl, inn.currentBowler);
    this.striker = this.m.player(inn.bat, inn.striker);
    this.nonStriker = this.m.player(inn.bat, inn.nonStriker);
    this.offSign = this.striker.hand === 'R' ? -1 : 1;
    this.spin = isSpinStyle(this.bowler.style);
    this.dels = deliverySet(this.bowler.style);
    if (this.deliveryIdx >= this.dels.length) this.deliveryIdx = 0;
    if (!this.humanBowling()) this.around = Math.random() < (this.spin ? 0.3 : 0.15);
    this.positionForBall();

    if (this.humanBowling()) {
      this.state = 'aim';
      if (!this.markerSet) this.resetMarker();
      this.w.marker.visible = true;
      this.hudOf(this.bowlCtl()).deliveries(this.dels, this.deliveryIdx);
    } else {
      this.state = 'aiAim';
      this.timer = this.autoplay && this.set.playMode === 'watch' ? 0.45 : 0.6;
      this.w.marker.visible = false;
      this.hud.deliveries(null);
      this.aiChooseDelivery();
    }
    this.refreshHints();
  }

  resetMarker() {
    this.marker.set(this.offSign * 0.2, 0, -PITCH_HALF + (this.spin ? 5 : 6.5));
    this.markerSet = true;
  }

  refreshHints() {
    this.showHints(this.lhud, 'local', this.autoplay);
    if (this.net) this.showHints(this.rhud, 'remote', this.net.remoteAuto);
  }

  showHints(hud, who, auto) {
    let h = '';
    const inn = this.inn;
    const bat = inn && this.batCtl() === who; const bowl = inn && this.bowlCtl() === who;
    hud.role(bat ? 'bat' : bowl ? 'bowl' : 'watch', { spin: !!this.spin, manual: bat && this.set.manualRun && who === 'local' });
    if (auto) h = '<b>AUTOPLAY</b> — press <kbd>Z</kbd> to take control · <kbd>Esc</kbd> menu';
    else if (bat) {
      h = `<b>BAT</b> &nbsp;<kbd>←↑→↓</kbd>/<kbd>WASD</kbd> direction · <kbd>J</kbd>/<kbd>Space</kbd> ground · <kbd>K</kbd>/<kbd>Shift</kbd> loft · <kbd>L</kbd> defend · <kbd>H</kbd> leave${this.spin ? ' · <kbd>F</kbd> charge' : ''}`;
      if (this.set.manualRun && who === 'local') h += ' · <kbd>R</kbd> run · <kbd>X</kbd> back';
      h += ' · <kbd>Z</kbd> autoplay';
    } else if (bowl) {
      h = '<b>BOWL</b> &nbsp;<kbd>1-8</kbd> delivery · <kbd>WASD</kbd>/<kbd>arrows</kbd>/mouse aim · <kbd>Space</kbd>/click run-up, then <kbd>Space</kbd> in the green · <kbd>O</kbd> over/around · <kbd>G</kbd> field · <kbd>Z</kbd> autoplay';
    } else h = this.net ? 'Opponent to play… <kbd>Esc</kbd> menu' : 'Watching… <kbd>Esc</kbd> menu';
    hud.hint(h);
  }

  fieldPreset() {
    const f = this.m.fmt;
    const inn = this.inn;
    const mode = FIELD_MODES[this.humanBowling() ? this.fieldMode : 0];
    if (mode === 'attack') return this.spin ? FIELDS.testSpin : FIELDS.testPace;
    if (mode === 'defend') return FIELDS.defend;
    if (mode === 'balanced') return FIELDS.middle;
    if (!f.overs) {
      if (inn.target != null && inn.target - inn.runs < 30) return FIELDS.middle;
      return this.spin ? FIELDS.testSpin : FIELDS.testPace;
    }
    const over = inn.balls / f.bpo;
    if (over < f.powerplay) return FIELDS.pp;
    if (over >= f.overs * 0.8) return FIELDS.death;
    return FIELDS.middle;
  }

  relPos(angle, dist) {
    const a = angle * deg;
    let x = Math.sin(a) * this.offSign * dist;
    let z = -PITCH_HALF + Math.cos(a) * dist;
    const r = Math.hypot(x, z);
    if (r > BOUNDARY - 4) { x *= (BOUNDARY - 4) / r; z *= (BOUNDARY - 4) / r; }
    return new THREE.Vector3(x, 0, z);
  }

  positionForBall() {
    const inn = this.inn;
    if (!this.bowler && !inn.currentBowler) {
      // selecting a bowler: keep everyone where they are
    }
    const striker = this.m.player(inn.bat, inn.striker);
    this.offSign = striker.hand === 'R' ? -1 : 1;
    const legSign = -this.offSign;
    const sH = this.batFigFor(inn.striker);
    const nH = this.batFigFor(inn.nonStriker);
    this.sFig = sH; this.nFig = nH;
    sH.root.position.set(legSign * 0.1, 0, -CREASE_Z - 0.05);
    sH.root.rotation.y = this.offSign * Math.PI / 2;
    this.batS = this.offSign === -1 ? 1 : -1; // bowler on local +x for a right-hander
    sH.apply('stance', 0, { s: this.batS });

    const arm = this.bowler ? this.bowler.bowlArm : 'R';
    const relX = releaseX(arm, this.around);
    this.bodyX = relX + (arm === 'R' ? -0.28 : 0.28);
    const nsSide = this.bodyX < 0 ? 1 : -1;
    nH.root.position.set(nsSide * 1.3, 0, CREASE_Z - 0.3);
    nH.root.rotation.y = Math.PI;
    nH.apply('idle', 0);

    const preset = this.fieldPreset();
    let k = 0;
    const spinUp = this.spin;
    for (const f of this.fielders) {
      f.h.root.rotation.z = 0;
      if (this.bowler && f.player.id === this.bowler.id) {
        f.role = 'bowler';
        f.h.root.position.set(this.bodyX, 0, PITCH_HALF + (this.spin ? 7 : 16));
        f.h.root.rotation.y = Math.PI;
        f.h.apply('idle', 0);
        if (this.set.quality === 'medium' && this.bowlerFig !== f) { this.bowlerFig?.h.setShadow(this.bowlerFig.player.keeper); f.h.setShadow(true); }
        this.bowlerFig = f;
      } else if (f === this.keeperFig) {
        f.role = 'keeper';
        f.home = new THREE.Vector3(this.offSign * 0.25, 0, -PITCH_HALF - (spinUp ? 0.9 : 13));
        f.h.root.position.copy(f.home);
        f.h.root.rotation.y = 0;
        f.h.apply('keeper', 0);
      } else {
        f.role = 'field';
        const [a, d] = preset[k++ % preset.length];
        f.home = this.relPos(a, d);
        f.h.root.position.copy(f.home);
        this.face(f.h, sH.root.position);
        f.h.apply('ready', 0);
      }
      f.target = null;
    }
    if (!this.bowler) this.bowlerFig = null;
    this.umpires[0].root.position.set(-nsSide * 0.9 + (nsSide > 0 ? 0 : 0), 0, PITCH_HALF + 1.6);
    this.umpires[0].root.position.x = this.bodyX < 0 ? 0.9 : -0.9;
    this.umpires[0].root.rotation.y = Math.PI;
    this.umpires[0].apply('umpire', 0);
    this.umpires[1].root.position.set(legSign * 24, 0, -PITCH_HALF + 1);
    this.face(this.umpires[1], sH.root.position);
    this.umpires[1].apply('umpire', 0);
  }

  face(h, target) {
    h.root.rotation.y = Math.atan2(target.x - h.root.position.x, target.z - h.root.position.z);
  }

  // ------------------------------------------------------------ bowling
  aiChooseDelivery() {
    const inn = this.inn;
    const f = this.m.fmt;
    const dels = this.dels;
    const death = f.overs && inn.balls / f.bpo >= f.overs * 0.8;
    const test = !f.overs;
    const weights = dels.map((d) => {
      if (this.spin) return d.id === 'stock' ? 4 : 1;
      switch (d.id) {
        case 'seam': return 3;
        case 'out': return 2;
        case 'in': return 1.5;
        case 'yorker': return death ? 3 : 0.4;
        case 'bouncer': return test ? 1.1 : 0.8;
        case 'slower': return test ? 0.3 : death ? 2 : 1.2;
        default: return 0.7;
      }
    });
    const tot = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot; let idx = 0;
    for (; idx < dels.length; idx++) { r -= weights[idx]; if (r <= 0) break; }
    this.deliveryIdx = Math.min(idx, dels.length - 1);
    const d = dels[this.deliveryIdx];
    let len; let x;
    if (this.spin) {
      len = 4.3 + Math.random() * 2;
      x = this.offSign * (0.05 + Math.random() * 0.3) - (d.turn || 0) * 0.25;
    } else {
      len = d.len ?? (death ? 4.5 + Math.random() * 3 : 5.6 + Math.random() * 2.6);
      if (d.id === 'yorker') len = 0.5 + Math.random() * 0.8;
      if (d.id === 'bouncer') len = 10 + Math.random() * 1.5;
      x = this.offSign * (0.06 + Math.random() * 0.36);
      if (d.swing === 'in') x += this.offSign * 0.15;
    }
    this.marker.set(x, 0, -PITCH_HALF + len);
  }

  startRunup() {
    if (this.state !== 'aim' && this.state !== 'aiAim') return;
    this.hud.deliveries(null);
    this.w.marker.visible = false;
    this.state = 'runup';
    this.timer = 0;
    this.runDur = this.spin ? 1.05 : 1.85;
    this.runStartZ = PITCH_HALF + (this.spin ? 7 : 16);
    this.meter = this.humanBowling() ? { v: 0, locked: null, who: this.bowlCtl() } : null;
    // the remote screen animates its own needle over runDur, so its press is judged on what that player saw
    if (this.meter) this.hudOf(this.meter.who).meter(true, 0, false, this.runDur);
    this.recordStart = true;
  }

  release() {
    const d = this.dels[this.deliveryIdx];
    const b = this.bowler;
    const f = this.m.fmt;
    let sigma; let noBall = false; let speedMul = 1; let accText = '';
    if (this.meter) {
      const v = this.meter.locked ?? 1;
      const err = Math.abs(v - 0.77);
      if (v > 0.95) noBall = true;
      sigma = err < 0.05 ? 0.035 : err < 0.15 ? 0.13 : 0.32;
      speedMul = 1 + (0.05 - Math.min(err, 0.2)) * 0.35;
      accText = err < 0.05 ? 'PERFECT RELEASE' : err < 0.15 ? 'GOOD RELEASE' : 'POOR RELEASE';
      this.hudOf(this.meter.who).meter(false);
      if (this.set.difficulty === 'easy') sigma *= 0.7;
    } else {
      sigma = 0.05 + ((100 - b.bowl) / 100) * 0.3;
      if (this.m.userSide === this.inn.bat && this.set.difficulty === 'easy') sigma *= 1.4;
      noBall = Math.random() < (f.overs ? 0.012 : 0.008);
    }
    const tx = this.marker.x + randn() * sigma * 0.55;
    const tz = clamp(this.marker.z + randn() * sigma * 1.4, -PITCH_HALF + 0.3, PITCH_HALF - 3);
    const kmh = (bowlerKmh(b) * (d.speed ?? 1) * speedMul) + randn() * 2;
    const speed = kmh / 3.6;
    const legSign = -this.offSign;
    const redBall = this.m.format.ball === 'red';
    const overs = this.inn.balls / 6;
    let swingAmt = (1.4 + 2.8 * (b.bowl / 100)) * (redBall && overs % 80 < 20 ? 1.3 : 1) * (!redBall && overs > 10 ? 0.6 : 1);
    let swingAcc = 0;
    let turn = 0; let e; let keep;
    if (this.spin) {
      const wear = this.m.format.innings === 2 ? (this.m.innings.length - 1) * 0.15 : 0;
      const mag = (1.1 + 1.7 * clamp((b.bowl - 55) / 40, 0, 1)) * (1 + wear);
      turn = (d.turn ?? 0) * mag + randn() * 0.15;
      swingAcc = (d.drift ?? 0) * 0.8;
      e = 0.56 + (d.bounce ?? 0) + Math.random() * 0.03;
      keep = 0.78;
    } else {
      if (d.swing === 'in') swingAcc = legSign * swingAmt;
      else if (d.swing === 'out') swingAcc = this.offSign * swingAmt;
      else swingAcc = randn() * 0.6;
      if (d.cut === 'in') turn = legSign * 1.0;
      else if (d.cut === 'out') turn = this.offSign * 1.0;
      else turn = randn() * 0.32 * (b.bowl / 100) * (redBall ? 1.3 : 1);
      e = 0.63 + (d.bounce ?? 0) + Math.random() * 0.04;
      keep = 0.86;
    }
    const relX = releaseX(b.bowlArm, this.around);
    const release = new THREE.Vector3(relX, this.spin ? 1.95 : 2.15, PITCH_HALF - 1.0);
    this.ball.deliver({ release, tx, tz, speed, swingAcc, e, keep, turn });
    this.del = {
      d, kmh, noBall, swingAcc, turn,
      len: tz + PITCH_HALF,
      xRel: tx * this.offSign,
      deceive: d.deceive ?? 0,
    };
    const corridor = this.del.xRel > 0.02 && this.del.xRel < 0.45 && this.del.len > 4.5 && this.del.len < 8.2 ? 0.3 : 0;
    this.del.difficulty = clamp(Math.abs(swingAcc) / 6 + Math.abs(turn) / 3.2 + corridor + (kmh > 142 ? 0.15 : 0) + (this.del.len < 1.4 ? 0.3 : 0) + (this.spin ? 0 : 0) - (this.del.xRel > 0.7 || this.del.xRel < -0.45 ? 0.3 : 0), 0, 1);
    this.ballT = 0;
    this.state = 'flight';
    this.releaseFrame = this.replayFrames.length;
    if (noBall) { this.hud.flash('NO BALL', 'warn', 1.2); this.snd.tone(420, 0.25, 0.2, 'square'); }
    else if (accText) this.hud.timing(accText);
    this.hud.speed(kmh, d.name);
    this.ballMesh.visible = true;
    // when the opponent bats online, tell their screen when the ball reaches the bat (for lag compensation)
    const cross = predictCross(this.ball, this.batterContactZ(true));
    this.contactT = cross ? cross.t : 0.6;
    if (this.batCtl() === 'remote') this.net.event('delivery', [this.contactT]);
    if (!this.humanBatting()) this.aiBat();
    this.snd.click();
  }

  // ------------------------------------------------------------ batting
  batterContactZ(front) {
    const base = front ? -CREASE_Z + 0.95 : -CREASE_Z + 0.15;
    return base + this.advance;
  }

  // gather the batter's input
  readDirection() {
    const k = this.keys;
    let x = 0; let y = 0;
    if (k.ArrowLeft || k.KeyA) x -= 1;
    if (k.ArrowRight || k.KeyD) x += 1;
    if (k.ArrowUp || k.KeyW) y += 1;
    if (k.ArrowDown || k.KeyS) y -= 1;
    if (this.touchDir) { x += this.touchDir.x; y += this.touchDir.y; }
    return { x, y };
  }

  // pressAt: ball time at which the press happened (remote players press against a slightly delayed picture)
  playShot(type, dirOverride = null, pressDelay = 0, pressAt = null) {
    if (this.shot || !['runup', 'flight', 'delivering'].includes(this.state)) return;
    if (this.state === 'delivering' && type !== 'advance') return;
    if (this.state === 'runup' && type !== 'advance') return;
    if (type === 'advance') {
      if (!this.spin || this.state !== 'runup') return;
      this.advance = 1.4;
      this.sFig.root.position.z += 1.4;
      this.hud.timing('CHARGING!');
      return;
    }
    const dir = dirOverride ?? this.readDirection();
    // predict the ball at the contact plane for footwork
    const pre = predictCross(this.ball, this.batterContactZ(true));
    const lenNow = pre?.bounceSpot ? pre.bounceSpot.z + PITCH_HALF : this.del.len;
    const front = this.advance > 0 || lenNow < 7.2;
    const cz = this.batterContactZ(front);
    const cross = predictCross(this.ball, cz);
    let angleRel;
    if (dir.x === 0 && dir.y === 0) {
      const xr = cross ? cross.pos.x * this.offSign : 0;
      angleRel = xr > 0.25 ? 35 : xr < -0.05 ? -40 : 5;
      if (type === 'loft') angleRel *= 0.6;
    } else angleRel = worldToAngleRel(dir.x, dir.y, this.offSign);
    const kind = shotKind(angleRel, type);
    const tArrive = cross ? cross.t : 0.05;
    this.shot = {
      type, kind, angleRel, front, contactZ: cz, pressT: pressAt ?? this.ballT + pressDelay,
      animStart: this.ballT + pressDelay, animContact: this.ballT + Math.max(tArrive, pressDelay + 0.06),
    };
    const sH = this.sFig;
    // yaw of the swing in the batter's local frame
    const a = angleRel * deg;
    const worldYaw = Math.atan2(Math.sin(a) * this.offSign, Math.cos(a));
    this.shot.localYaw = worldYaw - sH.root.rotation.y;
  }

  aiBat() {
    const zc = this.batterContactZ(true);
    const cross = predictCross(this.ball, zc);
    if (!cross) return;
    const bounceLen = cross.bounceSpot ? cross.bounceSpot.z + PITCH_HALF : 0;
    const xRel = cross.pos.x * this.offSign;
    const a = aggression(this.m);
    const test = !this.m.fmt.overs;
    // leave balls well outside off in long formats
    if ((test || a < 0.3) && xRel > 0.32 && Math.random() < 0.75) {
      this.playShot('leave', { x: 0, y: 0 }, Math.max(0, cross.t - LEAD));
      return;
    }
    if (xRel > 0.9 || xRel < -0.6) { // wide: often leave
      if (Math.random() < 0.7) return;
    }
    // choose direction with best suitability
    const cands = [-150, -110, -60, -20, 10, 40, 80, 120];
    let best = null; let bestS = -1;
    for (const ang of cands) {
      const k = shotKind(ang, 'ground');
      const s = suitability(k, xRel, bounceLen, cross.pos.y) + Math.random() * 0.15;
      if (s > bestS) { bestS = s; best = ang; }
    }
    let type = 'ground';
    const loftP = a * a * (bestS > 0.6 ? 0.5 : 0.15) - (test ? 0.1 : 0);
    if (Math.random() < loftP) type = 'loft';
    else if (a < 0.35 && (bestS < 0.55 || this.del.difficulty > 0.6) && Math.random() < 0.6) type = 'defend';
    if (this.inn.freeHit) type = 'loft';
    if (type === 'loft') {
      // aim lofted shots between the deep fielders
      let gapBest = best; let gapScore = -1;
      for (const ang of [-110, -75, -45, -20, 0, 20, 45, 75]) {
        const k = shotKind(ang, 'loft');
        const s2 = suitability(k === 'loft' ? 'loft' : k, xRel, bounceLen, cross.pos.y);
        if (s2 < 0.35) continue;
        let minGap = 180;
        for (const f of this.fielders) {
          const p = f.h.root.position;
          if (Math.hypot(p.x, p.z) < 45) continue;
          const fa = worldToAngleRel(p.x, p.z + PITCH_HALF, this.offSign);
          minGap = Math.min(minGap, Math.abs(fa - ang));
        }
        const sc = minGap * (0.5 + s2);
        if (sc > gapScore) { gapScore = sc; gapBest = ang; }
      }
      best = gapBest;
    }
    const bat = this.striker.bat / 100;
    const bowl = this.bowler.bowl / 100;
    let sigma = 0.036 + 0.04 * (1 - bat) + 0.024 * bowl + this.del.difficulty * 0.018;
    if (this.del.deceive && Math.random() < this.del.deceive) sigma *= 1.9;
    if (this.m.userSide === this.inn.bowl) sigma *= { easy: 1.35, medium: 1.05, hard: 0.85 }[this.set.difficulty] ?? 1;
    const e = randn() * sigma;
    const ang = best * deg;
    const dir = { x: Math.sin(ang) * this.offSign, y: Math.cos(ang) };
    // pressDelay so that press happens LEAD+e before arrival
    const delay = Math.max(0, cross.t - LEAD - e);
    this.aiShotPlan = { type, dir, at: delay };
  }

  timingWindows() {
    const m = { easy: 1.5, medium: 1, hard: 0.72 }[this.set.difficulty] ?? 1;
    return { perfect: 0.024 * m, good: 0.052 * m, ok: 0.095 * m };
  }

  // the ball reached the batter's plane
  atContactPlane() {
    const s = this.shot;
    const ball = this.ball;
    if (!s || s.resolved) return;
    s.resolved = true;
    if (s.type === 'leave') { s.result = 'leave'; return; }
    const e = (this.ballT - s.pressT) - LEAD;
    const win = this.timingWindows();
    if (e > win.ok * 2.4 || e < -LEAD) { s.result = 'miss'; this.hud.timing(e > 0 ? 'TOO EARLY' : 'TOO LATE'); return; }
    const res = resolveShot({
      e, win, angleRel: s.angleRel, type: s.type, kind: s.kind, offSign: this.offSign,
      contact: { pos: ball.pos.clone(), vel: ball.vel.clone() },
      len: ball.bounceSpot ? ball.bounceSpot.z + PITCH_HALF : 0,
      batSkill: this.striker.bat / 100,
      difficulty: this.del.difficulty,
    });
    s.result = res.result;
    if (this.humanBatting() || this.set.showTiming) this.hud.timing(res.timing.label);
    if (res.result === 'miss') return;
    if (res.result === 'edge') this.snd.edge(); else this.snd.bat(Math.min(1.2, res.q + 0.2));
    ball.mode = 'free';
    ball.touchedGround = false;
    ball.vel.copy(res.vel);
    ball.pos.y = Math.max(ball.pos.y, 0.15);
    this.contact = res;
    this.startLive();
  }

  // ------------------------------------------------------------ live ball (fielding & running)
  startLive() {
    const pred = this.ball.predict(10);
    const path = pred.path;
    const boundaryT = pred.boundary ? pred.boundary.t : Infinity;
    let best = null;
    for (const f of this.fielders) {
      const pos = f.h.root.position;
      const close = pos.distanceTo(this.sFig.root.position) < 20;
      const react = f.role === 'keeper' ? 0.08 : f.role === 'bowler' ? 0.45 : close ? 0.2 : 0.32;
      const speed = f.role === 'keeper' ? 5 : f.role === 'bowler' ? 5 : 6.4;
      const gSpeed = f.role === 'keeper' ? 4 : 4.6;
      const reachC = f.role === 'keeper' ? 1.4 : 1.2;
      const reachG = f.role === 'keeper' ? 1.2 : 0.75;
      for (const p of path) {
        if (p.t >= boundaryT) break;
        const airborne = !p.ground;
        const low = p.y < (airborne ? 2.7 : 0.7);
        if (!low) continue;
        if (airborne && p.y < 0.12) continue;
        const d = Math.hypot(p.x - pos.x, p.z - pos.z);
        const can = Math.max(0, p.t - react) * (airborne ? speed : gSpeed) + (airborne ? reachC : reachG);
        if (d <= can) {
          if (!best || p.t < best.t) best = { f, t: p.t, p, catch: airborne && p.y > 0.12, slack: can - d, react, runDist: d };
          break;
        }
      }
    }
    if (!best && !pred.boundary) {
      // nobody gets there in time: nearest fielder chases the stopped ball
      const last = path[path.length - 1];
      let nearest = null; let nd = 1e9;
      for (const f of this.fielders) { const d = Math.hypot(last.x - f.h.root.position.x, last.z - f.h.root.position.z); if (d < nd) { nd = d; nearest = f; } }
      best = { f: nearest, t: Math.max(last.t, nd / 7 + 0.3), p: last, catch: false, slack: 0, react: 0.3 };
    }
    this.state = 'live';
    this.live = {
      t: 0, plan: best, boundary: pred.boundary, boundaryT,
      held: false, throwing: null, dead: false, deadT: 0,
      runs: 0, run: null, queue: 0, ends: { s: -1, n: 1 }, wicket: null, maxDist: 0,
      p0: this.ball.pos.clone(), v0: this.ball.vel.clone(), pred,
    };
    if (best) {
      const f = best.f;
      f.target = new THREE.Vector3(best.p.x, 0, best.p.z);
      const dist = f.h.root.position.distanceTo(f.target);
      f.runStart = best.react;
      f.speed = dist > 0.3 ? Math.min(7.5, dist / Math.max(0.15, best.t - best.react)) : 0;
      f.dive = best.slack < 0.5 && dist > 1.5;
    }
    // running decisions for AI/auto
    if (!this.userBatting() || !this.set.manualRun) {
      this.live.autoRuns = this.planRuns();
      if (this.live.autoRuns > 0) this.callRun();
    }
  }

  ballBackTime() {
    const plan = this.live.plan;
    if (!plan) return 99;
    if (this.live.boundary && this.live.boundaryT < plan.t) return 99;
    const p = plan.p;
    const dB = Math.hypot(p.x, p.z - -PITCH_HALF);
    const dN = Math.hypot(p.x, p.z - PITCH_HALF);
    return plan.t + 0.55 + Math.min(dB, dN) / 26 + 0.3;
  }

  planRuns() {
    const plan = this.live.plan;
    if (this.live.boundary && (!plan || this.live.boundaryT < plan.t)) return 0;
    if (!plan) return 0;
    const catchChance = plan.catch && plan.slack > 0.4;
    if (catchChance && !this.m.fmt.overs) return 0;
    const back = this.ballBackTime();
    const a = aggression(this.m);
    const margin = 0.35 - a * 0.3 + (this.inn.freeHit ? -0.1 : 0);
    let n = 0; let t = 0;
    while (n < 4) {
      t += n === 0 ? RUN_FIRST : RUN_NEXT;
      if (t + margin > back) break;
      n++;
    }
    return n;
  }

  callRun() {
    const L = this.live;
    if (!L || L.dead) return;
    if (!L.run) {
      L.run = { t: 0, dur: L.runs === 0 ? RUN_FIRST : RUN_NEXT, back: false };
      this.hud.timing(L.runs === 0 ? 'RUN!' : 'ANOTHER!');
    } else L.queue = Math.min(L.queue + 1, 3);
  }

  sendBack() {
    const L = this.live;
    if (L && L.run && !L.run.back && L.run.t < L.run.dur * 0.5) { L.run.back = true; L.queue = 0; this.hud.timing('NO! GO BACK'); }
  }

  runnerPos(which) {
    // which: 's' or 'n'; returns z and heading
    const L = this.live;
    const from = L.ends[which];
    if (!L.run) return { z: from * CREASE_Z, moving: false, heading: from };
    const f = clamp(L.run.t / L.run.dur, 0, 1);
    const z = from * CREASE_Z + (-from * CREASE_Z - from * CREASE_Z) * f;
    return { z, moving: true, heading: L.run.back ? from : -from };
  }

  updateRunning(dt) {
    const L = this.live;
    if (!L.run) return;
    const r = L.run;
    r.t += r.back ? -dt * 1.2 : dt;
    if (r.back && r.t <= 0) { L.run = null; return; }
    if (!r.back && r.t >= r.dur) {
      L.runs++;
      L.ends.s *= -1; L.ends.n *= -1;
      L.run = null;
      const want = this.set.manualRun && this.userBatting() ? L.queue > 0 : L.runs < (L.autoRuns ?? 0);
      if (L.queue > 0) L.queue--;
      // AI may push for an extra run if the throw is still far away
      if (want && !L.dead && !L.ballReturned) this.callRun();
    }
  }

  placeRunners(dt) {
    const L = this.live;
    for (const [which, h] of [['s', this.sFig], ['n', this.nFig]]) {
      const rp = this.runnerPos(which);
      const legX = which === 's' ? -this.offSign * 0.6 : (this.bodyX < 0 ? 1.2 : -1.2);
      h.root.position.x += (legX - h.root.position.x) * Math.min(1, dt * 3);
      if (rp.moving) {
        h.root.position.z = rp.z;
        h.root.rotation.y = rp.heading > 0 ? 0 : Math.PI;
        h.apply('run', this.time, { rate: 12 });
      } else if (L.runs > 0 || L.everRan) {
        h.root.position.z += (rp.z - h.root.position.z) * Math.min(1, dt * 4);
        h.apply('idle', this.time);
      }
    }
    if (L.run) L.everRan = true;
  }

  updateLive(dt) {
    const L = this.live;
    L.t += dt;
    const plan = L.plan;

    // move the chasing fielder
    for (const f of this.fielders) {
      if (f.target && L.t >= (f.runStart ?? 0) && !L.held) {
        const p = f.h.root.position;
        const to = f.target.clone().sub(p); to.y = 0;
        const d = to.length();
        if (d > 0.05) {
          const step = Math.min(d, f.speed * dt);
          p.addScaledVector(to.normalize(), step);
          f.h.root.rotation.y = Math.atan2(to.x, to.z);
          if (f.dive && d < 2.2) f.h.apply('dive', 1 - d / 2.2, { side: 1 });
          else f.h.apply('run', this.time, { rate: 13 });
        } else if (!L.held) f.h.apply(plan?.catch ? 'catch' : 'ready', 0);
      } else if (f.role === 'field' && !f.target && !L.held) {
        this.face(f.h, this.ball.pos);
      }
    }

    // ball flight until a fielder has it
    if (!L.held && !L.throwing) {
      let acc = dt;
      while (acc > 1e-6) { const s = Math.min(DT, acc); this.ball.step(s); acc -= s; }
      L.maxDist = Math.max(L.maxDist, Math.hypot(this.ball.pos.x, this.ball.pos.z + PITCH_HALF));
      // boundary
      if (!L.dead && Math.hypot(this.ball.pos.x, this.ball.pos.z) > BOUNDARY - 0.2 && (!plan || L.t < plan.t)) {
        const six = !this.ball.touchedGround;
        L.boundaryRuns = six ? 6 : 4;
        this.endLive(six ? 'six' : 'four');
        return;
      }
      if (plan && L.t >= plan.t) this.intercept();
    }

    // fielder holding the ball -> throw
    if (L.held && !L.throwing && !L.dead) {
      L.holdT -= dt;
      const f = plan.f;
      this.ball.pos.copy(f.h.root.position).add(new THREE.Vector3(0, 1.3, 0));
      if (L.holdT <= 0) this.throwBall();
    }

    if (L.throwing) {
      const th = L.throwing;
      th.t += dt;
      const k = clamp(th.t / th.dur, 0, 1);
      this.ball.pos.lerpVectors(th.from, th.to, k);
      this.ball.pos.y += Math.sin(k * Math.PI) * th.arc;
      if (k >= 1 && !th.arrived) { th.arrived = true; th.arriveT = L.t; this.throwArrived(); }
      if (th.arrived && th.breakAt != null && L.t >= th.breakAt && !L.dead) this.checkRunOut(true);
    }

    this.updateRunning(dt);
    this.placeRunners(dt);

    // safety: ball stopped with nobody assigned, or play dragging on
    if (!L.dead && !L.held && !L.throwing && (!plan || L.t > plan.t + 1) && this.ball.vel.lengthSq() < 0.01) {
      let nearest = null; let nd = 1e9;
      for (const f of this.fielders) { const d = f.h.root.position.distanceTo(this.ball.pos); if (d < nd) { nd = d; nearest = f; } }
      L.plan = { f: nearest, t: L.t + nd / 7 + 0.2, p: { x: this.ball.pos.x, y: R, z: this.ball.pos.z }, catch: false, slack: 1, react: 0 };
      nearest.target = new THREE.Vector3(this.ball.pos.x, 0, this.ball.pos.z);
      nearest.runStart = 0; nearest.speed = 7;
    }
    if (!L.dead && L.t > 22) this.endLive('returned');
    if (L.dead) {
      L.deadT += dt;
      if (L.deadT > 0.2 && !L.run) this.finishBall();
    } else if (L.ballReturned && !L.run) {
      this.endLive('returned');
    }
  }

  intercept() {
    const L = this.live;
    const plan = L.plan;
    const f = plan.f;
    if (plan.catch) {
      let p = plan.slack > 1 ? 0.88 : plan.slack > 0.3 ? 0.7 : 0.42;
      p -= Math.max(0, (plan.runDist ?? 0) - 5) * 0.018;
      if (f.role === 'keeper') p = Math.min(0.96, p + 0.05);
      if (this.ball.vel.length() > 25) p -= 0.12;
      if (Math.random() < p) {
        L.held = true;
        f.h.apply('catch', 0);
        this.ball.mode = 'held';
        this.ball.pos.copy(f.h.root.position).add(new THREE.Vector3(0, 1.2, 0));
        const noBall = this.del.noBall;
        if (this.inn.freeHit || noBall) {
          this.hud.flash(noBall ? 'Caught… but NO BALL!' : 'Caught… but FREE HIT!', 'warn', 1.4);
          L.holdT = 0.5;
          return;
        }
        L.wicket = { kind: 'caught', fielderName: f.player.name, fielderId: f.player.id, keeper: f.role === 'keeper' };
        this.endLive('caught');
        return;
      }
      this.hud.flash('DROPPED!', 'warn', 1.2);
      this.snd.groan();
      this.ball.vel.multiplyScalar(-0.15);
      this.ball.vel.y = 1;
      L.plan = { ...plan, t: L.t + 0.9, catch: false };
      f.target = new THREE.Vector3(this.ball.pos.x, 0, this.ball.pos.z);
      f.speed = 3;
      return;
    }
    L.held = true;
    this.ball.mode = 'held';
    const misfield = Math.random() < 0.04 && plan.slack < 0.8;
    L.holdT = misfield ? 1.2 : 0.35 + Math.random() * 0.15;
    if (misfield) this.hud.timing('MISFIELD');
    f.h.apply('ready', 0);
  }

  throwBall() {
    const L = this.live;
    const f = L.plan.f;
    const from = this.ball.pos.clone();
    // choose the end where a run-out is most likely
    let end = from.z < 0 ? -1 : 1;
    if (L.run && !L.run.back) {
      const rem = (L.run.dur - L.run.t);
      const tB = from.distanceTo(new THREE.Vector3(0, 0.8, -PITCH_HALF)) / 30;
      const tN = from.distanceTo(new THREE.Vector3(0, 0.8, PITCH_HALF)) / 30;
      end = (rem - tB) > (rem - tN) ? -1 : 1;
      if (Math.abs(tB - tN) < 0.3) end = -1;
    }
    if (f.role === 'keeper') end = -1;
    const to = new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6, end * PITCH_HALF);
    const dist = from.distanceTo(to);
    const dur = f.role === 'keeper' && dist < 3 ? 0.15 : dist / 30 + 0.1;
    L.throwing = { from, to, dur, t: 0, arc: Math.min(6, dist * 0.06), end, direct: Math.random() < (dist < 15 ? 0.55 : 0.3) };
    f.h.apply('throw', 0.8);
  }

  throwArrived() {
    const L = this.live;
    const th = L.throwing;
    L.ballReturned = true;
    // will a runner be short of their ground at this end?
    const at = th.end;
    const danger = this.runnerInDanger(at);
    if (danger && th.direct) { this.checkRunOut(false); return; }
    if (danger) th.breakAt = L.t + 0.3;
    // after the ball is returned, no further runs are started
    L.queue = 0; L.autoRuns = L.runs + (L.run ? 1 : 0);
  }

  runnerInDanger(end) {
    const L = this.live;
    if (!L.run) return null;
    for (const w of ['s', 'n']) {
      const rp = this.runnerPos(w);
      if (rp.heading === end) {
        const remaining = L.run.back ? L.run.t : L.run.dur - L.run.t;
        if (remaining > 0.05) return { w, remaining };
      }
    }
    return null;
  }

  checkRunOut() {
    const L = this.live;
    const th = L.throwing;
    const danger = this.runnerInDanger(th.end);
    if (!danger) return;
    const inn = this.inn;
    // map runner to player id: 's' started as striker
    const id = danger.w === 's' ? inn.striker : inn.nonStriker;
    L.wicket = { kind: 'runout', fielderName: L.plan.f.player.name, fielderId: L.plan.f.player.id, batterId: id };
    this.breakStumps(th.end < 0 ? 0 : 1, new THREE.Vector3(0, 0, -th.end), 0.6);
    this.snd.stumps();
    L.run = null;
    this.endLive('runout');
  }

  endLive(reason) {
    const L = this.live;
    if (L.dead) return;
    L.dead = true;
    L.reason = reason;
    if (reason === 'six' || reason === 'four') {
      L.run = null;
      this.hud.flash(reason === 'six' ? 'SIX!' : 'FOUR!', reason, 1.8);
      this.snd.cheer(reason === 'six' ? 1 : 0.7);
      this.cheer(reason === 'six' ? 1 : 0.6);
    } else if (reason === 'caught') {
      L.run = null;
      this.hud.flash('CAUGHT!', 'out', 2);
      this.snd.cheer(0.9);
      this.cheer(0.8);
    } else if (reason === 'runout') {
      this.hud.flash('RUN OUT!', 'out', 2);
      this.snd.cheer(0.9);
      this.cheer(0.8);
    }
  }

  // ------------------------------------------------------------ outcomes
  finishBall() {
    if (this.outcome) return;
    const L = this.live;
    const o = { runs: 0, ran: 0, extra: null, boundary: 0, wicket: null };
    if (L) {
      if (L.reason === 'six' || L.reason === 'four') { o.runs = L.boundaryRuns; o.boundary = L.boundaryRuns; }
      else { o.runs = L.runs; o.ran = L.runs; }
      if (L.wicket) o.wicket = L.wicket;
      if (L.wicket && L.wicket.kind === 'caught') { o.runs = 0; o.ran = 0; }
    }
    if (this.deadInfo) Object.assign(o, this.deadInfo);
    if (this.del.noBall) o.extra = 'nb';
    if (this.del.wide && !o.extra) { o.extra = 'wd'; }
    if (this.del.noBall && o.wicket && o.wicket.kind !== 'runout') o.wicket = null;
    this.outcome = o;
    this.commit(o);
  }

  commit(o) {
    const inn = this.inn;
    const batter = this.striker;
    const bowler = this.bowler;
    const ev = this.m.ball(o);
    const line = commentaryFor(o, ev, { batter, bowler, shot: this.contact, shotType: this.shot?.type, del: this.del, live: this.live, match: this.m });
    this.hud.commentary(line);
    this.hud.update(this.m);
    if (ev.wicket) {
      if (!this.live || !['caught', 'runout'].includes(this.live.reason)) this.hud.flash('OUT!', 'out', 2);
      this.hud.wicket(this.m, ev.wicket);
      const bH = this.batFigs[ev.wicket.id];
      if (bH) bH.apply('dejected', 0);
      if (this.bowlerFig) this.bowlerFig.h.apply('celebrate', 0);
    } else if (!o.boundary && o.extra !== 'wd') {
      if (o.runs === 0 && !o.extra) this.hud.flash('•', 'dot', 0.6);
      else if (o.runs) this.hud.flash(`${o.runs} RUN${o.runs > 1 ? 'S' : ''}`, 'runs', 1);
    }
    if (o.extra === 'wd') this.hud.flash('WIDE', 'warn', 1.2);
    // milestone
    const bs = inn.batters[batter.id];
    if (bs && !bs.out && o.runs && (bs.runs >= 50 && bs.runs - o.runs < 50 || bs.runs >= 100 && bs.runs - o.runs < 100)) {
      this.hud.flash(`${batter.name} — ${bs.runs >= 100 ? 'HUNDRED!' : 'FIFTY!'}`, 'six', 2.5);
      this.snd.cheer(1, 3.5); this.cheer(1);
      this.sFig.apply('raiseBat', 0);
    }
    if (this.replayFrames.length > 20) {
      // replays start just before the ball is released (the run-up is skipped)
      this.lastReplay = this.replayFrames.slice(Math.max(0, (this.releaseFrame ?? 0) - 24));
    }
    this.state = 'after';
    this.timer = ev.wicket ? 1.8 : o.boundary ? 1.5 : 0.9;
    if (this.set.playMode === 'watch' || this.autoplay) this.timer *= 0.75;
    this.pendingEv = ev;
    if (this.set.replays && (ev.wicket || o.boundary === 6) && this.lastReplay) {
      this.timer = 1.3;
      this.replayAfter = true;
    }
  }

  afterBall() {
    const ev = this.pendingEv;
    this.pendingEv = null;
    if (ev && ev.inningsEnd) { this.state = 'innbreak'; this.cb.onInningsEnd(); return; }
    // AI declaration (Tests)
    if (this.m.format.innings === 2 && !this.humanBatting() && this.ctrl(this.inn.bat) === 'ai' && this.inn.bat !== this.m.userSide && maybeDeclare(this.m)) {
      this.hud.flash(`${this.m.teams[this.inn.bat].short} DECLARE`, 'info', 2);
      this.state = 'innbreak'; this.cb.onInningsEnd(); return;
    }
    if (ev && ev.overEnd) {
      this.hud.overSummary(this.inn);
      if (this.humanBowling()) this.markerSet = false;
    }
    this.newBall();
  }

  // ball passed the batter without bat contact
  noContactChecks(prevZ) {
    const b = this.ball;
    const inn = this.inn;
    const shot = this.shot;
    const padZ = shot ? shot.contactZ : this.batterContactZ(false);
    // pad
    if (!this.padChecked && prevZ > padZ && b.pos.z <= padZ) {
      this.padChecked = true;
      const xr = b.pos.x * this.offSign;
      let lo = -0.32; let hi = 0.1;
      if (shot && shot.front && shot.kind !== 'leave') { lo += 0.15; hi += 0.18; }
      if (this.advance) { lo += 0.1; hi += 0.1; }
      if (xr > lo && xr < hi && b.pos.y < 0.78 && (!shot || shot.result === 'miss' || shot.result === 'leave')) {
        this.padHit(shot);
        return true;
      }
    }
    // stumps
    if (!this.stumpsChecked && prevZ > -PITCH_HALF && b.pos.z <= -PITCH_HALF) {
      this.stumpsChecked = true;
      const hit = Math.abs(b.pos.x) < 0.114 + R && b.pos.y < 0.71 + R;
      if (hit && !this.advanceRecovered) {
        this.breakStumps(0, b.vel.clone().normalize(), 1);
        this.snd.stumps();
        this.cheer(0.8); this.snd.cheer(0.9);
        b.vel.multiplyScalar(0.3);
        if (this.del.noBall || inn.freeHit) { this.hud.flash('Bowled… but ' + (this.del.noBall ? 'NO BALL' : 'FREE HIT'), 'warn', 1.5); this.deadBall({}); return true; }
        this.hud.flash('BOWLED!', 'out', 2);
        this.deadBall({ wicket: { kind: 'bowled' } });
        return true;
      }
      // wide?
      const xr = b.pos.x * this.offSign;
      const limited = !!this.m.fmt.overs;
      const offW = limited ? 0.9 : 1.25;
      const tooHigh = limited && b.pos.y > 1.95;
      const wideLeg = xr < -(limited ? 0.45 : 0.9);
      if ((!shot || shot.result === 'leave' || shot.result === 'miss') && (xr > offW || wideLeg || tooHigh)) {
        this.del.wide = true;
      }
    }
    // keeper collects
    const kp = this.keeperFig.h.root.position;
    if (b.pos.z <= kp.z + 0.3) {
      const stumped = this.advance > 0 && this.spin && (!shot || shot.result === 'miss');
      if (stumped && Math.random() < 0.85 && !this.del.noBall && !this.del.wide) {
        this.breakStumps(0, new THREE.Vector3(0, 0, 1), 0.5);
        this.snd.stumps();
        this.hud.flash('STUMPED!', 'out', 2);
        this.deadBall({ wicket: { kind: 'stumped', fielderName: this.keeperFig.player.name, fielderId: this.keeperFig.player.id } });
        return true;
      }
      // bye chance when the keeper is beaten badly
      this.deadBall({});
      return true;
    }
    return false;
  }

  padHit(shot) {
    const b = this.ball;
    this.snd.pad();
    const chk = lbwCheck({ bounceSpot: b.bounceSpot, impact: b.pos.clone(), vel: b.vel.clone(), offSign: this.offSign, shotOffered: !!shot && shot.kind !== 'leave' });
    b.vel.set(b.vel.x * 0.1, 1.2, 1.5);
    b.mode = 'free';
    let given;
    if (chk.out && !chk.clipping) given = Math.random() < 0.9;
    else if (chk.out) given = Math.random() < 0.5;
    else given = Math.random() < (chk.wickets !== 'Missing' ? 0.15 : 0.03);
    if (this.del.noBall || this.inn.freeHit) { given = false; chk.out = false; }
    this.lbw = chk;
    this.hud.flash('HOWZAT?', 'warn', 1.1);
    const decide = (out) => {
      if (out) { this.hud.flash('OUT! LBW', 'out', 2); this.umpires[0].apply('finger', 0); this.deadBall({ wicket: { kind: 'lbw' } }); }
      else { this.hud.flash('NOT OUT', 'info', 1.2); this.deadBall({}); }
    };
    this.state = 'review';
    const inn = this.inn;
    const actualOut = chk.out && (!chk.clipping || given);
    // who may review: batting side if given out, bowling side if not out
    const side = given ? inn.bat : inn.bowl;
    const key = given ? 'reviews' : 'bowlReviews';
    const who = given ? this.batCtl() : this.bowlCtl();
    const human = who !== 'ai';
    const runReview = () => {
      inn[key]--;
      if (given !== actualOut) inn[key]++; // successful review is retained
      this.hud.tracking(chk, actualOut, given, this.m.teams[side].short);
      this.later(3.4, () => decide(actualOut));
    };
    this.later(0.9, () => {
      if (human && inn[key] > 0) {
        let done = false;
        const answer = (yes) => { if (done) return; done = true; if (yes) runReview(); else decide(given); };
        this.hudOf(who).review(given, inn[key], answer);
        if (who === 'remote') this.later(9, () => answer(false)); // no reply from the opponent
      } else if (!human && inn[key] > 0 && given !== actualOut && Math.random() < 0.7) {
        this.hud.flash(`${this.m.teams[side].short} REVIEW`, 'info', 1.2);
        runReview();
      } else decide(given);
    });
  }

  later(sec, fn) { (this.timers ||= []).push({ t: sec, fn }); }

  deadBall(info) {
    this.deadInfo = info;
    this.state = 'deadwait';
    this.timer = 0.5;
  }

  // ------------------------------------------------------------ input
  keyDown(e) {
    if (e.repeat) return;
    this.keys[e.code] = true;
    this.snd.resume();
    if (this.paused) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    this.input(e.code, e.key, 'local');
  }

  // A key press from this device ('local') or from the online opponent ('remote').
  // extra (remote only): { d: [x, y] shot direction, bt: ball time the opponent saw when pressing }
  input(c, key, who, extra = {}) {
    if (this.paused) return;
    if (c === 'Escape' && this.state === 'replay') { this.endReplay(); return; }
    if (c === 'Escape') { if (who === 'local') this.cb.onPause(); else this.cb.onRemotePause?.(); return; }
    if (c === 'KeyZ') { if (who === 'local') this.toggleAutoplay(); else this.toggleRemoteAutoplay(); return; }
    if (c === 'KeyP' && ['after', 'aim', 'aiAim', 'select'].includes(this.state) && this.lastReplay) { this.startReplay(true); return; }
    if ((c === 'Space' || c === 'Enter') && this.skipWait()) return;
    const hud = this.hudOf(who);

    if (this.bowlCtl() === who) {
      if (this.state === 'aim') {
        const n = parseInt(key, 10);
        if (n >= 1 && n <= this.dels.length) {
          this.deliveryIdx = n - 1;
          const d = this.dels[this.deliveryIdx];
          if (d.id === 'yorker') this.marker.z = -PITCH_HALF + 0.8;
          if (d.id === 'bouncer') this.marker.z = -PITCH_HALF + 10.8;
          hud.deliveries(this.dels, this.deliveryIdx);
          this.snd.click();
        }
        if (c === 'KeyO') { this.around = !this.around; this.positionForBall(); this.hud.timing(this.around ? 'Around the wicket' : 'Over the wicket'); }
        if (c === 'KeyG') { this.fieldMode = (this.fieldMode + 1) % FIELD_MODES.length; this.positionForBall(); this.hud.timing(`Field: ${FIELD_MODES[this.fieldMode]}`); }
        if (c === 'Space' || c === 'Enter') this.startRunup();
      } else if (who === 'local' && this.state === 'runup' && (c === 'Space' || c === 'Enter') && this.meter && this.meter.locked == null) {
        this.meter.locked = this.meter.v;
        this.lhud.meter(true, this.meter.v, true);
      }
    }
    if (this.batCtl() === who) {
      const dir = who === 'remote' && Array.isArray(extra.d) ? { x: clamp(+extra.d[0] || 0, -1, 1), y: clamp(+extra.d[1] || 0, -1, 1) } : null;
      // the opponent pressed while watching a slightly delayed picture: judge the press at the ball time they saw
      let at = null;
      if (who === 'remote' && Number.isFinite(extra.bt) && this.state === 'flight') at = clamp(extra.bt, 0, this.ballT);
      if (c === 'KeyJ' || c === 'Space') this.playShot('ground', dir, 0, at);
      if (c === 'KeyK' || c === 'ShiftLeft' || c === 'ShiftRight') this.playShot('loft', dir, 0, at);
      if (c === 'KeyL') this.playShot('defend', dir, 0, at);
      if (c === 'KeyH') this.playShot('leave', { x: 0, y: 0 }, 0, at);
      if (c === 'KeyF') this.playShot('advance');
      if (who === 'local' && c === 'KeyR' && this.state === 'live' && this.set.manualRun) this.callRun();
      if (who === 'local' && c === 'KeyX' && this.state === 'live' && this.set.manualRun) this.sendBack();
    }
  }

  // other online messages from the opponent
  remoteAim(x, z) {
    if (this.state !== 'aim' || this.bowlCtl() !== 'remote') return;
    this.marker.x = clamp(+x || 0, -1.6, 1.6);
    this.marker.z = clamp(+z || 0, -PITCH_HALF + 0.3, -PITCH_HALF + 12);
  }

  remoteMeter(v) {
    if (this.meter && this.meter.who === 'remote' && this.meter.locked == null && ['runup', 'delivering'].includes(this.state)) this.meter.locked = clamp(+v || 0, 0, 1);
  }

  remoteNoShotUntil(bt) { if (this.batCtl() === 'remote' && Number.isFinite(bt)) this.remoteNoShot = Math.max(this.remoteNoShot || 0, bt); }

  pointer(e) {
    if (this.state !== 'aim' || !this.userBowling()) return;
    const rect = this.w.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.cam);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.marker.x = clamp(hit.x, -1.6, 1.6);
      this.marker.z = clamp(hit.z, -PITCH_HALF + 0.3, -PITCH_HALF + 12);
    }
  }

  // ------------------------------------------------------------ sim shortcuts
  simOver() {
    if (!['aim', 'aiAim', 'select', 'after'].includes(this.state) || this.inn.closed) return;
    this.hud.closeOverlays();
    const evs = simulateOver(this.m);
    this.hud.update(this.m);
    const last = evs[evs.length - 1];
    this.hud.commentary(`Over simulated: ${evs.map((e) => e.symbol).join(' ')}`);
    if (last.inningsEnd) { this.state = 'innbreak'; this.cb.onInningsEnd(); return; }
    this.newBall();
  }

  simInnings() {
    if (this.inn.closed) return;
    this.hud.closeOverlays();
    simulateInnings(this.m);
    this.hud.update(this.m);
    this.state = 'innbreak';
    this.cb.onInningsEnd();
  }

  declare() {
    if (this.m.format.innings !== 2 || this.inn.closed) return;
    this.m.declare();
    this.state = 'innbreak';
    this.cb.onInningsEnd();
  }

  // ------------------------------------------------------------ replay
  record() {
    const f = { b: [this.ballMesh.position.x, this.ballMesh.position.y, this.ballMesh.position.z, this.ballMesh.visible], h: [] };
    for (const fg of this.figs) {
      const r = fg.h.root;
      f.h.push([r.position.x, r.position.y, r.position.z, r.rotation.y, fg.h.pose.name, fg.h.pose.t, fg.h.pose.p]);
    }
    f.cam = [this.cam.position.x, this.cam.position.y, this.cam.position.z, this.camLook.x, this.camLook.y, this.camLook.z];
    if (this.replayFrames.length < 1500) this.replayFrames.push(f);
  }

  startReplay(manual = false) {
    if (!this.lastReplay) return;
    this.replayState = { prev: this.state, prevTimer: this.timer, i: 0, frames: this.lastReplay, manual };
    this.state = 'replay';
    this.hud.replay(true);
    this.saved = this.figs.map((fg) => ({ fg, pos: fg.h.root.position.clone(), ry: fg.h.root.rotation.y, pose: { ...fg.h.pose } }));
  }

  endReplay() {
    const rs = this.replayState;
    if (!rs) return;
    for (const s of this.saved) { s.fg.h.root.position.copy(s.pos); s.fg.h.root.rotation.y = s.ry; s.fg.h.apply(s.pose.name, s.pose.t, s.pose.p); }
    this.hud.replay(false);
    this.replayState = null;
    this.state = rs.prev;
    this.timer = rs.manual ? rs.prevTimer : 0.3;
  }

  // Skip a replay, or the short pause after a ball. Returns true if something was skipped.
  skipWait() {
    if (this.state === 'replay') { this.endReplay(); return true; }
    if (this.state === 'after' && this.timer > 0.05) { this.replayAfter = false; this.timer = 0.05; return true; }
    return false;
  }

  updateReplay(dt) {
    const rs = this.replayState;
    rs.i += dt * 60 * 0.6;
    const i = Math.floor(rs.i);
    if (i >= rs.frames.length) { this.endReplay(); return; }
    const f = rs.frames[i];
    this.ballMesh.position.set(f.b[0], f.b[1], f.b[2]);
    this.ballMesh.visible = f.b[3];
    f.h.forEach((hh, k) => {
      const fg = this.figs[k];
      if (!fg) return;
      fg.h.root.position.set(hh[0], hh[1], hh[2]);
      fg.h.root.rotation.y = hh[3];
      fg.h.apply(hh[4], hh[5], hh[6]);
    });
    // side-on replay camera that follows the ball
    const bp = this.ballMesh.position;
    const far = Math.hypot(bp.x, bp.z + PITCH_HALF) > 18;
    let target;
    if (far) {
      const flat = new THREE.Vector3(bp.x, 0, bp.z);
      const dir = flat.lengthSq() > 25 ? flat.clone().normalize() : new THREE.Vector3(bp.x, 0, bp.z + PITCH_HALF).normalize();
      target = flat.clone().multiplyScalar(0.6).addScaledVector(dir, -20).add(new THREE.Vector3(0, 15, 0));
    } else target = new THREE.Vector3(-this.offSign * 14, 2.2, -PITCH_HALF + 6);
    this.cam.position.lerp(target, far ? 0.08 : 0.2);
    this.camLook.lerp(far ? new THREE.Vector3(bp.x, Math.min(bp.y, 6) * 0.6, bp.z) : new THREE.Vector3(bp.x * 0.5, 0.8, Math.max(bp.z, -PITCH_HALF - 1)), 0.25);
    this.cam.fov = far ? 42 : 26;
    this.cam.updateProjectionMatrix();
    this.cam.lookAt(this.camLook);
  }

  // ------------------------------------------------------------ frame update
  update(dt) {
    if (this.paused) return;
    this.time += dt;
    if (this.state === 'replay') { this.updateReplay(dt); return; }
    if (this.timers && this.timers.length) {
      const due = [];
      this.timers = this.timers.filter((tm) => { tm.t -= dt; if (tm.t <= 0) { due.push(tm.fn); return false; } return true; });
      due.forEach((fn) => fn());
    }
    this.w.stumps.forEach((s) => s.update(dt));
    this.w.animateCrowd(dt);

    switch (this.state) {
      case 'instant': {
        this.timer -= dt;
        if (this.timer <= 0) {
          simulateInnings(this.m);
          this.hud.update(this.m);
          this.state = 'innbreak';
          this.cb.onInningsEnd();
        }
        break;
      }
      case 'aim': {
        const k = this.bowlCtl() === 'remote' ? this.rkeys : this.keys;
        const sx = 0.9 * dt; const sz = 3.2 * dt;
        if (k.ArrowLeft || k.KeyA) this.marker.x -= sx;
        if (k.ArrowRight || k.KeyD) this.marker.x += sx;
        if (k.ArrowUp || k.KeyW) this.marker.z += sz;
        if (k.ArrowDown || k.KeyS) this.marker.z -= sz;
        this.marker.x = clamp(this.marker.x, -1.6, 1.6);
        this.marker.z = clamp(this.marker.z, -PITCH_HALF + 0.3, -PITCH_HALF + 12);
        this.w.marker.position.set(this.marker.x, 0.02, this.marker.z);
        this.w.marker.scale.setScalar(1 + Math.sin(this.time * 6) * 0.08);
        this.idleAnims();
        break;
      }
      case 'aiAim': {
        this.timer -= dt;
        this.idleAnims();
        if (this.timer <= 0) this.startRunup();
        break;
      }
      case 'runup': {
        this.timer += dt;
        const k = clamp(this.timer / this.runDur, 0, 1);
        const bf = this.bowlerFig.h;
        const z = this.runStartZ + (PITCH_HALF - 0.6 - this.runStartZ) * k;
        bf.root.position.set(this.bodyX, 0, z);
        bf.root.rotation.y = Math.PI;
        bf.apply('bowl', this.time, { phase: 'runup', arm: this.bowler.bowlArm, pace: !this.spin });
        if (this.meter) {
          this.meter.v = this.meter.locked ?? k;
          this.hud.meter(true, this.meter.v, this.meter.locked != null);
        }
        this.sFig.apply('stance', this.time, { s: this.batS, trigger: k > 0.8 ? (k - 0.8) * 2 : 0 });
        this.idleFielders(true);
        if (k >= 1) { this.state = 'delivering'; this.timer = 0; }
        break;
      }
      case 'delivering': {
        this.timer += dt;
        const t = this.timer / 0.42;
        const bf = this.bowlerFig.h;
        bf.root.position.z = PITCH_HALF - 0.6 - t * 1.2;
        bf.apply('bowl', t, { phase: 'deliver', arm: this.bowler.bowlArm });
        // an online bowler's needle press may still be on its way: hold the release briefly for it
        if (t >= 0.55 && this.meter?.who === 'remote' && this.meter.locked == null && this.holdT < 0.6) { this.timer -= dt; this.holdT += dt; break; }
        if (t >= 0.55 && this.ball.mode === 'held') { this.release(); this.state = 'flight'; this.timer = 0; }
        break;
      }
      case 'flight': {
        // bowler follow-through
        const bf = this.bowlerFig.h;
        this.timer += dt;
        if (this.timer < 0.25) bf.apply('bowl', 0.55 + this.timer * 1.8, { phase: 'deliver', arm: this.bowler.bowlArm });
        else { bf.root.position.z = Math.max(PITCH_HALF - 5, bf.root.position.z - dt * 4); bf.apply('run', this.time, { rate: 8, amp: 0.4 }); }
        // AI shot press
        if (this.aiShotPlan && this.ballT >= this.aiShotPlan.at) {
          const p = this.aiShotPlan; this.aiShotPlan = null;
          this.playShot(p.type, p.dir);
        }
        let acc = dt;
        // online batter: don't let the ball reach the bat until their press (or "no shot") has arrived
        if (this.batCtl() === 'remote' && !this.shot && this.contactT != null) {
          const limit = this.contactT - 0.004;
          const waiting = (this.remoteNoShot || 0) < this.contactT - 0.01 && this.holdT < 0.45;
          if (waiting && this.ballT + acc > limit) { const allowed = Math.max(0, limit - this.ballT); this.holdT += acc - allowed; acc = allowed; }
        }
        while (acc > 1e-6 && this.state === 'flight') {
          const s = Math.min(DT, acc); acc -= s;
          const prevZ = this.ball.pos.z;
          const bounced = this.ball.bounced;
          this.ball.step(s);
          this.ballT += s;
          if (!bounced && this.ball.bounced) {
            this.snd.bounce();
            if (this.set.pitchMarker) { this.w.pitchSpot.position.set(this.ball.pos.x, 0.015, this.ball.pos.z); this.w.pitchSpot.visible = true; }
          }
          const cz = this.shot ? this.shot.contactZ : this.batterContactZ(false);
          if (this.shot && !this.shot.resolved && prevZ > cz && this.ball.pos.z <= cz) {
            this.atContactPlane();
            if (this.state === 'live') break;
          }
          if (this.ball.mode === 'delivery' && this.noContactChecks(prevZ)) break;
        }
        this.animateShot();
        this.idleFielders(false);
        if (this.live && this.state === 'flight') this.state = 'live';
        break;
      }
      case 'live': {
        this.animateShot();
        this.updateLive(dt);
        break;
      }
      case 'deadwait': {
        this.animateShot();
        this.ball.step(dt);
        if (this.ball.pos.y <= R + 0.001 && this.ball.mode === 'free') this.ball.vel.multiplyScalar(0.95);
        this.timer -= dt;
        if (this.timer <= 0) { this.live = null; this.finishBall(); }
        break;
      }
      case 'after': {
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.replayAfter) { this.replayAfter = false; this.startReplay(false); break; }
          this.afterBall();
        }
        break;
      }
      default:
        break;
    }
    if (['flight', 'live', 'deadwait', 'delivering', 'runup'].includes(this.state) || (this.state === 'after' && this.timer > 0.6)) this.record();
    this.syncBall();
    this.updateCamera(dt);
    if (this.net) this.net.tick(this, dt);
  }

  // what the online opponent's screen needs to draw this frame
  snapshot() {
    const q = (v) => Math.round(v * 1000) / 1000;
    const b = this.ballMesh;
    const mk = this.w.marker; const ps = this.w.pitchSpot;
    return {
      ht: q(this.time), bt: q(this.ballT || 0), st: this.state,
      b: [q(b.position.x), q(b.position.y), q(b.position.z), b.visible ? 1 : 0, this.trail.visible ? 1 : 0],
      h: this.figs.map((fg) => { const r = fg.h.root; return [q(r.position.x), q(r.position.y), q(r.position.z), q(r.rotation.y), fg.h.pose.name, q(fg.h.pose.t || 0), fg.h.pose.p]; }),
      c: [q(this.cam.position.x), q(this.cam.position.y), q(this.cam.position.z), q(this.camLook.x), q(this.camLook.y), q(this.camLook.z), q(this.cam.fov), q(this.cam.userData.fovBase ?? 16)],
      mk: mk.visible ? [q(mk.position.x), q(mk.position.z), q(mk.scale.x)] : null,
      ps: ps.visible ? [q(ps.position.x), q(ps.position.z)] : null,
    };
  }

  idleAnims() {
    this.sFig.apply('stance', this.time, { s: this.batS });
    this.idleFielders(false);
  }

  idleFielders(walkIn) {
    for (const f of this.fielders) {
      if (f.role === 'field' && !f.target) {
        if (walkIn && f.home) {
          const toward = this.sFig.root.position.clone().sub(f.home).normalize();
          f.h.root.position.copy(f.home).addScaledVector(toward, Math.min(2, this.timer * 1.1));
        }
        f.h.apply('ready', 0);
      }
    }
  }

  animateShot() {
    const s = this.shot;
    if (!s) return;
    const h = this.sFig;
    let t;
    if (this.ballT <= s.animContact) t = 0.5 * clamp((this.ballT - s.animStart) / Math.max(0.05, s.animContact - s.animStart), 0, 1);
    else t = 0.5 + 0.5 * clamp((this.ballT - s.animContact) / 0.4, 0, 1);
    if (this.state === 'live' || this.state === 'deadwait') {
      if (this.live && (this.live.run || this.live.runs > 0)) return; // runner animation takes over
      this.shotAnimT = (this.shotAnimT ?? t) + 1 / 60 * 1.25;
      t = Math.min(1, Math.max(t, this.shotAnimT));
    } else this.shotAnimT = t;
    h.apply('shot', t, { s: this.batS, yaw: s.localYaw, kind: s.kind === 'glide' || s.kind === 'glance' ? 'drive' : s.kind === 'flick' ? 'drive' : s.kind, foot: s.front ? 'front' : 'back' });
  }

  syncBall() {
    if (this.state === 'replay') return;
    const b = this.ball;
    const vis = b.mode !== 'held' || this.state === 'live';
    if (b.mode === 'held' && this.bowlerFig && ['aim', 'aiAim', 'runup', 'delivering'].includes(this.state)) {
      const p = this.bowlerFig.h.root.position;
      this.ballMesh.position.set(p.x + 0.25, 1.1, p.z - 0.1);
      this.ballMesh.visible = true;
    } else {
      this.ballMesh.position.copy(b.pos);
      this.ballMesh.visible = vis || b.mode === 'held';
    }
    // trail
    const tp = this.trailPts;
    tp.copyWithin(3, 0, tp.length - 3);
    tp[0] = this.ballMesh.position.x; tp[1] = this.ballMesh.position.y; tp[2] = this.ballMesh.position.z;
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.visible = ['flight', 'live'].includes(this.state);
  }

  updateCamera(dt) {
    const cam = this.cam;
    const base = cam.userData.fovBase ?? 16;
    let pos; let look; let fov = base;
    const L = this.live;
    const b = this.ballMesh.position;
    const sp = this.sFig ? this.sFig.root.position : new THREE.Vector3(0, 0, -PITCH_HALF);
    if (L && (this.state === 'live' || this.state === 'after' || this.state === 'deadwait') && L.maxDist > 14) {
      const flat = new THREE.Vector3(b.x, 0, b.z);
      const dir = flat.lengthSq() > 25 ? flat.clone().normalize() : new THREE.Vector3(b.x - sp.x, 0, b.z - sp.z).normalize();
      pos = flat.clone().multiplyScalar(0.6).addScaledVector(dir, -20).add(new THREE.Vector3(0, 15, 0));
      look = new THREE.Vector3(b.x, Math.min(b.y, 6) * 0.6, b.z);
      fov = 42;
    } else {
      pos = new THREE.Vector3(0, 8.6, 47);
      look = new THREE.Vector3(0, 0.7, -6.5);
    }
    const k = 1 - Math.exp(-dt * (fov > 30 ? 3.5 : 2.5));
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, Math.min(1, k * 1.6));
    cam.position.copy(this.camPos);
    cam.lookAt(this.camLook);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * k; cam.updateProjectionMatrix(); }
  }
}
