// Two-player rooms. The host creates a room code; the guest joins with it.
// Connection details are exchanged through a public MQTT broker, then the game talks over a
// direct WebRTC data channel. If a direct link can't be made (some mobile/office networks),
// game messages are relayed through the broker instead.

import { BROKERS, Mqtt } from './mqtt.js';

const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const P2P_TIMEOUT = 9000;
const topicOf = (code, who) => `sc26/v1/${code}/${who}`;
const parse = (raw) => { try { const m = JSON.parse(raw); return m && typeof m === 'object' ? m : null; } catch { return null; } };

export function newCode() {
  const a = new Uint32Array(5);
  crypto.getRandomValues(a);
  return [...a].map((n) => CODE_CHARS[n % CODE_CHARS.length]).join('');
}
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

// A connected pair of players. send(msg, fast): fast messages (snapshots) may be dropped or thinned.
class Link {
  constructor({ relaySend, onEnd }) {
    this.kind = 'connecting'; // 'p2p' | 'relay'
    this.rtt = 0;
    this.handler = null;
    this.pending = [];
    this.onclose = null;
    this.closed = false;
    this.relaySend = relaySend;
    this.onEnd = onEnd;
    this.lastRx = performance.now();
  }

  // messages that arrive before a handler is attached are kept and delivered to it
  set onmessage(fn) { this.handler = fn; if (fn) { const p = this.pending; this.pending = []; p.forEach((m) => fn(m)); } }
  get onmessage() { return this.handler; }

  start() {
    this.hb = setInterval(() => {
      this.send({ t: 'ping', ts: performance.now() });
      if (performance.now() - this.lastRx > 12000) this.close('timeout');
    }, 2000);
  }

  receive(raw) {
    const msg = typeof raw === 'string' ? parse(raw) : raw;
    if (!msg || typeof msg !== 'object') return;
    this.lastRx = performance.now();
    if (msg.t === 'ping') { this.send({ t: 'pong', ts: msg.ts }); return; }
    if (msg.t === 'pong') { if (Number.isFinite(msg.ts)) this.rtt = Math.round(performance.now() - msg.ts); return; }
    if (msg.t === 'bye') { this.close('left'); return; }
    if (this.handler) this.handler(msg); else if (this.pending.length < 500) this.pending.push(msg);
  }

  send(msg, fast = false) {
    if (this.closed) return;
    if (this.kind === 'p2p') {
      const ch = fast && this.fast?.readyState === 'open' ? this.fast : this.rel;
      if (ch?.readyState !== 'open') return;
      if (fast && ch.bufferedAmount > 256 * 1024) return; // congested: skip a frame
      ch.send(JSON.stringify(msg));
    } else if (this.kind === 'relay') {
      if (fast) { // the relay is slower: thin snapshots out to ~16 a second
        const now = performance.now();
        if (now - (this.lastFast || 0) < 60) return;
        this.lastFast = now;
      }
      this.relaySend(msg);
    }
  }

  // attach WebRTC data channels; onOpen fires once the reliable channel works
  channel(ch, onOpen) {
    if (ch.label === 'fast') this.fast = ch; else this.rel = ch;
    const opened = () => { if (ch.label === 'rel') onOpen(); };
    ch.onopen = opened;
    if (ch.readyState === 'open') opened();
    ch.onmessage = (e) => { if (this.kind !== 'relay') this.receive(e.data); };
    ch.onclose = () => { if (this.kind === 'p2p' && ch.label === 'rel') this.close('lost'); };
  }

  close(reason = 'closed') {
    if (this.closed) return;
    try { this.send({ t: 'bye' }); } catch { /* ignore */ }
    this.closed = true;
    clearInterval(this.hb);
    try { this.pc?.close(); } catch { /* ignore */ }
    this.onEnd?.();
    this.onclose?.(reason);
  }
}

// ------------------------------------------------------------------ host
// Opens a room and waits for one opponent. onGuest(link, info) when they connect.
export async function hostRoom({ onGuest, onStatus }) {
  const code = newCode();
  let mq = null;
  for (const url of BROKERS) {
    try { mq = await new Mqtt(url).connect(); break; } catch { /* try the next one */ }
  }
  if (!mq) throw new Error('Could not reach the matchmaking server. Check your internet connection.');
  let current = null; // gid of the player being connected / playing
  let cancelled = false;
  const handlers = new Map();

  mq.subscribe(topicOf(code, 'h'), (raw) => {
    const m = parse(raw);
    if (!m || typeof m.gid !== 'string' || m.gid.length > 40) return;
    const out = topicOf(code, `g-${m.gid}`);
    if (m.type === 'hello') {
      if (current || cancelled) { mq.publish(out, JSON.stringify({ type: 'full' })); return; }
      current = m.gid;
      onStatus?.('Opponent found — connecting…');
      connect(m.gid, out).then(
        (link) => onGuest(link, m.info && typeof m.info === 'object' ? m.info : {}),
        () => { current = null; onStatus?.('Connection failed — still waiting for an opponent…'); },
      );
    } else handlers.get(m.gid)?.(m);
  });

  async function connect(gid, out) {
    const pub = (o) => mq.publish(out, JSON.stringify(o));
    const link = new Link({
      relaySend: (msg) => pub({ type: 'd', d: msg }),
      onEnd: () => { handlers.delete(gid); if (current === gid) current = null; },
    });
    const pc = new RTCPeerConnection({ iceServers: ICE });
    link.pc = pc;
    let ready;
    const done = new Promise((res) => { ready = res; });
    const onOpen = () => { if (link.kind === 'connecting') { link.kind = 'p2p'; pub({ type: 'p2p' }); ready(); } };
    link.channel(pc.createDataChannel('rel', { ordered: true }), onOpen);
    link.channel(pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }), onOpen);
    pc.onicecandidate = (e) => { if (e.candidate) pub({ type: 'ice', c: e.candidate }); };
    handlers.set(gid, (m) => {
      if (m.type === 'answer' && typeof m.sdp === 'string') pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
      else if (m.type === 'ice' && m.c && typeof m.c === 'object') pc.addIceCandidate(m.c).catch(() => {});
      else if (m.type === 'd' && link.kind === 'relay') link.receive(m.d);
    });
    pub({ type: 'welcome' });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    pub({ type: 'offer', sdp: offer.sdp });
    // no direct link in time: relay through the broker
    const timer = setTimeout(() => {
      if (link.kind !== 'connecting') return;
      link.kind = 'relay';
      try { pc.close(); } catch { /* ignore */ }
      pub({ type: 'relay' });
      ready();
    }, P2P_TIMEOUT);
    await done;
    clearTimeout(timer);
    link.start();
    return link;
  }

  return { code, cancel() { cancelled = true; mq.close(); } };
}

// ------------------------------------------------------------------ guest
export async function joinRoom(code, info, onStatus) {
  code = cleanCode(code);
  if (code.length !== 5) throw new Error('Room codes have 5 characters.');
  const gid = Math.random().toString(36).slice(2, 12);
  let reached = false;
  for (const url of BROKERS) {
    let mq;
    try { mq = await new Mqtt(url).connect(); } catch { continue; }
    reached = true;
    onStatus?.('Looking for the room…');
    try {
      return await tryJoin(mq, code, gid, info, onStatus);
    } catch (e) {
      mq.close();
      if (e.message !== 'no-room') throw e;
    }
  }
  if (!reached) throw new Error('Could not reach the matchmaking server. Check your internet connection.');
  throw new Error('Room not found. Check the code, and that the host is still on the invite screen.');
}

function tryJoin(mq, code, gid, info, onStatus) {
  return new Promise((resolve, reject) => {
    const toHost = topicOf(code, 'h');
    const pub = (o) => mq.publish(toHost, JSON.stringify({ ...o, gid }));
    const link = new Link({ relaySend: (msg) => pub({ type: 'd', d: msg }), onEnd: () => mq.close() });
    let pc = null;
    let settled = false;
    let giveUp = null;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(noRoom); clearTimeout(giveUp);
      if (err) { try { pc?.close(); } catch { /* ignore */ } reject(err); return; }
      link.start();
      resolve(link);
    };
    const noRoom = setTimeout(() => finish(new Error('no-room')), 4500);
    mq.subscribe(topicOf(code, `g-${gid}`), async (raw) => {
      const m = parse(raw);
      if (!m) return;
      if (m.type === 'full') { finish(new Error('That room already has two players.')); return; }
      if (m.type === 'welcome' && !pc) {
        clearTimeout(noRoom);
        onStatus?.('Connecting…');
        pc = new RTCPeerConnection({ iceServers: ICE });
        link.pc = pc;
        const onOpen = () => { if (link.kind === 'connecting') { link.kind = 'p2p'; finish(); } };
        pc.ondatachannel = (e) => link.channel(e.channel, onOpen);
        pc.onicecandidate = (e) => { if (e.candidate) pub({ type: 'ice', c: e.candidate }); };
        giveUp = setTimeout(() => finish(new Error('Could not connect to the host.')), P2P_TIMEOUT + 6000);
      } else if (m.type === 'offer' && pc && typeof m.sdp === 'string') {
        try {
          await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          pub({ type: 'answer', sdp: ans.sdp });
        } catch { /* the host will fall back to relay */ }
      } else if (m.type === 'ice' && pc && m.c && typeof m.c === 'object') {
        pc.addIceCandidate(m.c).catch(() => {});
      } else if (m.type === 'p2p') {
        if (link.kind === 'connecting') { link.kind = 'p2p'; finish(); }
      } else if (m.type === 'relay') {
        link.kind = 'relay';
        try { pc?.close(); } catch { /* ignore */ }
        finish();
      } else if (m.type === 'd' && link.kind === 'relay') link.receive(m.d);
    });
    pub({ type: 'hello', info });
  });
}
