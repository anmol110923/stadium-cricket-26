// Guest side of an online match: draws what the host streams and sends this player's inputs.
import * as THREE from 'three';
import { Humanoid } from '../game/humanoid.js';
import { R } from '../game/physics.js';
import { safeHTML } from '../ui/hud.js';

const DELAY = 0.09; // seconds of buffering so movement stays smooth over a bumpy connection
const SOUND_FX = new Set(['bat', 'edge', 'bounce', 'pad', 'stumps', 'click', 'cheer', 'groan', 'tone']);
const HUD_OK = new Set(['flash', 'timing', 'speed', 'commentary', 'replay', 'tracking', 'closeOverlays', 'show', 'hide', 'hint', 'role', 'setAutoplay', 'meter', 'deliveries', 'bowlerSelect', 'review']);
const FORWARD = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyH', 'KeyF',
  'Space', 'Enter', 'ShiftLeft', 'ShiftRight', 'KeyO', 'KeyG', 'KeyZ', 'KeyP', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8']);
const SHOT_KEYS = new Set(['KeyJ', 'Space', 'KeyK', 'ShiftLeft', 'ShiftRight', 'KeyL', 'KeyH']);
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

export class GuestView {
  constructor({ world, hud, sound, link, ballColor, onPause }) {
    this.w = world; this.hud = hud; this.snd = sound; this.link = link; this.onPause = onPause;
    this.scene = world.scene; this.cam = world.camera;
    this.figs = [];
    this.snaps = [];
    this.offset = null;
    this.keys = {};
    this.touchDir = null;
    this.contactT = null;
    this.meterAnim = null;
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R * 1.8, 14, 10), new THREE.MeshStandardMaterial({ color: ballColor === 'red' ? 0xb3141c : 0xf7f7f7, roughness: 0.4 }));
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
    this.camLook = new THREE.Vector3(0, 1, -7);
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.onKeyDown = (e) => this.keyDown(e);
    this.onKeyUp = (e) => { this.keys[e.code] = false; if (FORWARD.has(e.code)) this.link.send({ t: 'up', c: e.code }); };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const cv = world.renderer.domElement;
    this.onPointer = (e) => this.pointer(e);
    this.onPointerDown = (e) => { this.lastPointer = e.pointerType; this.pointer(e); };
    this.onClick = () => {
      const st = this.view?.st;
      if (st === 'replay' || st === 'after') { this.sendKey('Space', ' '); return; } // skip replay / wait
      if (this.lastPointer === 'mouse' && st === 'aim' && this.role === 'bowl') this.sendKey('Space', ' ');
    };
    cv.addEventListener('pointermove', this.onPointer);
    cv.addEventListener('pointerdown', this.onPointerDown);
    cv.addEventListener('click', this.onClick);
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    const cv = this.w.renderer.domElement;
    cv.removeEventListener('pointermove', this.onPointer);
    cv.removeEventListener('pointerdown', this.onPointerDown);
    cv.removeEventListener('click', this.onClick);
    this.clearFigs();
    this.scene.remove(this.ballMesh);
    this.w.marker.visible = false;
    this.w.pitchSpot.visible = false;
  }

  clearFigs() { for (const h of this.figs) this.scene.remove(h.root); this.figs = []; }

  // ------------------------------------------------------------ messages from the host
  handle(msg) {
    if (msg.t === 'snap' && msg.s && typeof msg.s === 'object') { this.addSnap(msg.s); return; }
    if (msg.t !== 'ev' || !Array.isArray(msg.e)) return;
    for (const ev of msg.e) {
      if (!Array.isArray(ev) || typeof ev[0] !== 'string' || !Array.isArray(ev[1])) continue;
      try { this.event(ev[0], ev[1]); } catch (err) { console.warn('net event', ev[0], err); }
    }
  }

  event(name, a) {
    switch (name) {
      case 'figs': {
        this.clearFigs();
        for (const o of (Array.isArray(a[0]) ? a[0] : []).slice(0, 40)) {
          const opts = {};
          for (const k of ['shirt', 'pants', 'capColor']) if (/^#[0-9a-f]{6}$/i.test(o?.[k])) opts[k] = o[k];
          if (Number.isFinite(o?.skin)) opts.skin = o.skin;
          for (const k of ['helmet', 'pads', 'bat', 'gloves', 'umpire']) opts[k] = !!o?.[k];
          const h = new Humanoid(opts);
          h.setShadow(true);
          this.scene.add(h.root);
          this.figs.push(h);
        }
        break;
      }
      case 'score': if (a[0] && typeof a[0] === 'object') this.hud.renderScore(a[0]); break;
      case 'wicket': if (a[0] && typeof a[0] === 'object') this.hud.renderWicket(a[0]); break;
      case 'snd': if (SOUND_FX.has(a[0]) && typeof this.snd[a[0]] === 'function') this.snd[a[0]](...a.slice(1).map((v) => num(v))); break;
      case 'stumps': {
        const s = this.w.stumps[a[0] === 1 ? 1 : 0];
        s.break(new THREE.Vector3(num(a[1]), num(a[2]), num(a[3], -1)), num(a[4], 1));
        break;
      }
      case 'stumpsReset': this.w.stumps.forEach((s) => s.reset()); break;
      case 'cheer': this.w.cheer(num(a[0], 0.5)); break;
      case 'delivery': this.contactT = num(a[0], 0.6); this.shotSent = false; this.noShotSent = false; break;
      case 'hud': this.hudCall(a[0], Array.isArray(a[1]) ? a[1] : []); break;
      default: break;
    }
  }

  hudCall(k, a) {
    if (!HUD_OK.has(k)) return;
    const h = this.hud;
    switch (k) {
      case 'hint': h.hint(safeHTML(a[0])); break;
      case 'role': this.role = ['bat', 'bowl', 'watch'].includes(a[0]) ? a[0] : 'watch'; h.role(this.role, a[1] || {}); break;
      case 'meter': {
        const [visible, , locked, dur] = a;
        if (!visible) { this.meterAnim = null; h.meter(false); break; }
        if (!locked && Number.isFinite(dur) && dur > 0) { this.meterAnim = { t: 0, dur, locked: null }; h.meter(true, 0); }
        break;
      }
      case 'deliveries': h.deliveries(Array.isArray(a[0]) ? a[0].map((d) => ({ name: String(d?.name ?? '') })) : null, num(a[1])); break;
      case 'bowlerSelect': {
        const rows = (Array.isArray(a[0]) ? a[0] : []).map((r) => ({ p: { id: String(r?.p?.id ?? ''), name: String(r?.p?.name ?? ''), style: String(r?.p?.style ?? ''), bowl: num(r?.p?.bowl) }, ok: !!r?.ok, figs: String(r?.figs ?? '') }));
        h.bowlerSelect(rows, { bpo: 6 }, (id) => this.link.send({ t: 'pick', id }));
        break;
      }
      case 'review': h.review(!!a[0], num(a[1]), (yes) => this.link.send({ t: 'review', yes })); break;
      case 'tracking': h.tracking(a[0] || {}, !!a[1], !!a[2], String(a[3] ?? '')); break;
      case 'speed': h.speed(num(a[0]), String(a[1] ?? '')); break;
      case 'flash': h.flash(String(a[0] ?? ''), String(a[1] ?? 'info').replace(/[^a-z]/g, ''), num(a[2], 1.2)); break;
      default: h[k](...a.map((v) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v == null ? v : String(v))));
    }
  }

  addSnap(s) {
    const now = performance.now() / 1000;
    const ht = num(s.ht);
    const off = ht - now;
    // track the host clock: follow quickly when packets arrive early, slowly when late
    if (this.offset == null || off > this.offset) this.offset = off;
    else this.offset += (off - this.offset) * 0.02;
    if (this.snaps.length && ht <= this.snaps[this.snaps.length - 1].ht - 1) this.snaps = []; // host clock jumped (new match)
    this.snaps.push({ ...s, ht });
    if (this.snaps.length > 40) this.snaps.shift();
  }

  // ------------------------------------------------------------ input
  dir() {
    const k = this.keys;
    let x = 0; let y = 0;
    if (k.ArrowLeft || k.KeyA) x -= 1;
    if (k.ArrowRight || k.KeyD) x += 1;
    if (k.ArrowUp || k.KeyW) y += 1;
    if (k.ArrowDown || k.KeyS) y -= 1;
    if (this.touchDir) { x += this.touchDir.x; y += this.touchDir.y; }
    return [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
  }

  sendKey(code, key) {
    const msg = { t: 'in', c: code, k: key };
    if (this.role === 'bat' && SHOT_KEYS.has(code)) {
      msg.d = this.dir();
      msg.bt = this.view?.bt ?? 0;
      if (this.view?.st === 'flight') this.shotSent = true;
    }
    this.link.send(msg);
  }

  keyDown(e) {
    if (e.repeat) return;
    this.keys[e.code] = true;
    this.snd.resume();
    if (e.code === 'Escape') { this.onPause?.(); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    // the release needle runs on this screen, so the press is judged on what this player saw
    if ((e.code === 'Space' || e.code === 'Enter') && this.meterAnim && this.meterAnim.locked == null) {
      this.lockMeter(this.meterAnim.t / this.meterAnim.dur);
      return;
    }
    if (FORWARD.has(e.code)) this.sendKey(e.code, e.key);
  }

  lockMeter(v) {
    const m = this.meterAnim;
    m.locked = Math.min(1, v);
    this.hud.meter(true, m.locked, true);
    this.link.send({ t: 'meter', v: m.locked });
  }

  pointer(e) {
    if (this.role !== 'bowl' || this.view?.st !== 'aim') return;
    if (e.type === 'pointermove' && e.pointerType !== 'mouse' && !e.buttons) return;
    const now = performance.now();
    if (now - (this.lastAim || 0) < 50) return;
    this.lastAim = now;
    const rect = this.w.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.cam);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.ground, hit)) this.link.send({ t: 'aim', x: hit.x, z: hit.z });
  }

  // ------------------------------------------------------------ frame
  update(dt) {
    this.w.stumps.forEach((s) => s.update(dt));
    this.w.animateCrowd(dt);
    if (this.meterAnim && this.meterAnim.locked == null) {
      this.meterAnim.t += dt;
      const v = this.meterAnim.t / this.meterAnim.dur;
      if (v >= 1) this.lockMeter(1); else this.hud.meter(true, v);
    }
    if (!this.snaps.length || this.offset == null) return;
    const rt = performance.now() / 1000 + this.offset - DELAY;
    let a = this.snaps[0]; let b = a;
    for (let i = 0; i < this.snaps.length; i++) {
      if (this.snaps[i].ht <= rt) a = this.snaps[i];
      if (this.snaps[i].ht >= rt) { b = this.snaps[i]; break; }
      b = this.snaps[i];
    }
    const span = b.ht - a.ht;
    const k = span > 1e-4 ? Math.max(0, Math.min(1, (rt - a.ht) / span)) : 1;
    const teleport = a.st !== b.st && (a.st === 'replay' || b.st === 'replay');
    const kk = teleport ? 1 : k;
    this.view = { st: kk < 0.5 ? a.st : b.st, bt: lerp(num(a.bt), num(b.bt), kk) };
    this.apply(a, b, kk);
    // tell the host when the ball has reached the bat on this screen without a shot
    if (this.role === 'bat' && this.view.st === 'flight' && this.contactT != null && !this.shotSent && !this.noShotSent && this.view.bt >= this.contactT - 0.03) {
      this.noShotSent = true;
      this.link.send({ t: 'noshot', bt: this.contactT });
    }
  }

  apply(a, b, k) {
    const ba = a.b || []; const bb = b.b || [];
    this.ballMesh.position.set(lerp(num(ba[0]), num(bb[0]), k), lerp(num(ba[1]), num(bb[1]), k), lerp(num(ba[2]), num(bb[2]), k));
    this.ballMesh.visible = !!(k < 0.5 ? ba[3] : bb[3]);
    const ha = Array.isArray(a.h) ? a.h : []; const hb = Array.isArray(b.h) ? b.h : [];
    this.figs.forEach((h, i) => {
      const fa = ha[i]; const fb = hb[i] || fa;
      if (!Array.isArray(fa)) return;
      h.root.position.set(lerp(num(fa[0]), num(fb[0]), k), lerp(num(fa[1]), num(fb[1]), k), lerp(num(fa[2]), num(fb[2]), k));
      h.root.rotation.y = lerpAng(num(fa[3]), num(fb[3]), k);
      const same = fa[4] === fb[4];
      const src = k < 0.5 || !same ? fa : fb;
      const t = same ? lerp(num(fa[5]), num(fb[5]), k) : num(src[5]);
      if (typeof src[4] === 'string') { try { h.apply(src[4], t, src[6] && typeof src[6] === 'object' ? src[6] : {}); } catch { /* unknown pose */ } }
    });
    // camera: same shot as the host, with the field of view adjusted to this screen's shape
    const ca = a.c || []; const cb = b.c || [];
    if (ca.length >= 8) {
      this.cam.position.set(lerp(num(ca[0]), num(cb[0]), k), lerp(num(ca[1]), num(cb[1]), k), lerp(num(ca[2]), num(cb[2]), k));
      this.camLook.set(lerp(num(ca[3]), num(cb[3]), k), lerp(num(ca[4]), num(cb[4]), k), lerp(num(ca[5]), num(cb[5]), k));
      this.cam.lookAt(this.camLook);
      const hostFov = lerp(num(ca[6], 16), num(cb[6], 16), k);
      const hostBase = num(cb[7], 16);
      const mine = this.cam.userData.fovBase ?? 16;
      const fov = hostFov < 30 ? hostFov - hostBase + mine : hostFov;
      if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    }
    const mk = b.mk;
    this.w.marker.visible = Array.isArray(mk);
    if (Array.isArray(mk)) { this.w.marker.position.set(num(mk[0]), 0.02, num(mk[1])); this.w.marker.scale.setScalar(num(mk[2], 1)); }
    const ps = b.ps;
    this.w.pitchSpot.visible = Array.isArray(ps);
    if (Array.isArray(ps)) this.w.pitchSpot.position.set(num(ps[0]), 0.015, num(ps[1]));
  }
}
