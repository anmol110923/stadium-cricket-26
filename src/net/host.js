// Host side of an online match: this device runs the game and streams it to the opponent,
// who sends back their inputs. The Game talks to it through event(), tick() and the HUD proxies.

const SNAP_RATE = 1 / 30;
// HUD calls both players see
const SHARED = ['flash', 'timing', 'speed', 'commentary', 'replay', 'tracking', 'closeOverlays', 'show', 'hide'];

export class NetHost {
  constructor(link) {
    this.link = link;
    this.connected = true;
    this.remoteAuto = false;
    this.acc = 0;
    this.pending = {}; // callbacks waiting for the opponent: pick, review
    this.queue = [];
  }

  // a one-off message for the opponent's screen (sounds, stumps, figures…), sent in order
  event(name, args) { this.queue.push([name, args]); this.flush(); }

  flush() {
    if (!this.queue.length || !this.connected) { this.queue.length = 0; return; }
    this.link.send({ t: 'ev', e: this.queue });
    this.queue = [];
  }

  tick(game, dt) {
    this.flush();
    this.acc += dt;
    if (this.acc < SNAP_RATE || !this.connected) return;
    this.acc = 0;
    this.link.send({ t: 'snap', s: game.snapshot() }, true);
  }

  hud(method, args) { this.event('hud', [method, args]); }

  // shared HUD: draws here and on the opponent's screen
  broadcastHud(local) {
    return new Proxy(local, {
      get: (t, k) => {
        if (k === 'update') return (m) => { const v = t.update(m); if (v) this.event('score', [v]); return v; };
        if (k === 'wicket') return (m, w) => { const v = t.wicket(m, w); if (v) this.event('wicket', [v]); return v; };
        if (k === 'overSummary') return (inn) => { t.overSummary(inn); if (inn.lastOver) this.hud('commentary', [`End of over: ${inn.lastOver.join(' ')}`]); };
        if (k === 'deliveries') return (list, sel) => { t.deliveries(list, sel); if (!list) this.hud('deliveries', [null]); };
        const v = t[k];
        if (typeof v !== 'function') return v;
        if (SHARED.includes(k)) return (...a) => { this.hud(k, a); return v.apply(t, a); };
        return v.bind(t);
      },
    });
  }

  // the opponent's screen only (their bowling/batting controls)
  remoteHud() {
    const send = (k) => (...a) => this.hud(k, a);
    return {
      flash: send('flash'), timing: send('timing'), commentary: send('commentary'), hint: send('hint'),
      role: send('role'), setAutoplay: send('setAutoplay'), closeOverlays: send('closeOverlays'),
      meter: (visible, v, locked, dur) => this.hud('meter', [visible, v, locked, dur]),
      deliveries: (list, sel) => this.hud('deliveries', [list ? list.map((d) => ({ name: d.name })) : null, sel]),
      bowlerSelect: (list, fmt, cb) => {
        this.pending.pick = cb;
        const rows = list.map(({ p, ok, fig }) => ({
          p: { id: p.id, name: p.name, style: p.style, bowl: p.bowl }, ok,
          figs: fig ? `${Math.floor(fig.balls / fmt.bpo)}${fig.balls % fmt.bpo ? `.${fig.balls % fmt.bpo}` : ''}-${fig.maidens}-${fig.runs}-${fig.wkts}` : '0-0-0-0',
        }));
        this.hud('bowlerSelect', [rows]);
      },
      review: (given, left, cb) => { this.pending.review = cb; this.hud('review', [given, left]); },
      update() {}, wicket() {}, speed() {}, replay() {}, tracking() {}, show() {}, hide() {},
    };
  }

  // a game message from the opponent
  handle(msg, game) {
    if (!game) return;
    switch (msg.t) {
      case 'in':
        if (typeof msg.c !== 'string' || msg.c.length > 20) return;
        game.rkeys[msg.c] = true;
        game.input(msg.c, String(msg.k ?? '').slice(0, 2), 'remote', { d: msg.d, bt: msg.bt });
        break;
      case 'up': if (typeof msg.c === 'string') game.rkeys[msg.c] = false; break;
      case 'aim': game.remoteAim(msg.x, msg.z); break;
      case 'meter': game.remoteMeter(msg.v); break;
      case 'noshot': game.remoteNoShotUntil(msg.bt); break;
      case 'pick': { const cb = this.pending.pick; this.pending.pick = null; if (cb && typeof msg.id === 'string') cb(msg.id); break; }
      case 'review': { const cb = this.pending.review; this.pending.review = null; cb?.(!!msg.yes); break; }
      default: break;
    }
  }
}
