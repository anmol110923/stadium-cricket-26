import { SUPER_OVER } from './formats.js';

const surname = (p) => {
  const parts = p.name.split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : p.name;
};

export function oversText(balls, bpo = 6) {
  return `${Math.floor(balls / bpo)}.${balls % bpo}`;
}

export class Match {
  constructor({ teams, xis, format, userSide = 0, superOver = true, venue = 'Stadium' }) {
    this.teams = teams; // [teamA, teamB]
    this.xis = xis; // [[players], [players]] in batting order
    this.format = format;
    this.userSide = userSide; // 0, 1, or -1 (AI vs AI)
    this.superOverAllowed = superOver && format.innings === 1;
    this.venue = venue;
    this.innings = [];
    this.result = null;
    this.reviewsPerInnings = format.innings === 2 ? 3 : 2;
    this.inSuperOver = false;
    this.superOvers = [];
  }

  player(side, id) {
    return this.xis[side].find((p) => p.id === id);
  }

  get cur() { return this.innings[this.innings.length - 1]; }

  get fmt() { return this.inSuperOver ? SUPER_OVER : this.format; }

  startInnings(bat, opts = {}) {
    const bowl = 1 - bat;
    const order = this.xis[bat];
    const fmt = opts.superOver ? SUPER_OVER : this.format;
    let battingOrder = order;
    if (opts.superOver) {
      // best three hitters
      battingOrder = [...order].sort((a, b) => b.bat - a.bat).slice(0, 3);
    }
    const inn = {
      num: this.innings.length + 1,
      bat, bowl, runs: 0, wkts: 0, balls: 0,
      extras: { wd: 0, nb: 0, b: 0, lb: 0 },
      batOrder: battingOrder.map((p) => p.id),
      batters: {},
      striker: battingOrder[0].id,
      nonStriker: battingOrder[1].id,
      nextBat: 2,
      bowlers: {}, bowlerOrder: [],
      currentBowler: null, lastOverBowler: null,
      overLog: [], overRuns: 0,
      fow: [], partnership: { runs: 0, balls: 0 },
      freeHit: false,
      target: opts.target ?? null,
      maxBalls: fmt.overs ? fmt.overs * fmt.bpo : null,
      maxWkts: fmt.maxWkts ?? Math.min(10, battingOrder.length - 1),
      closed: false, declared: false, followOn: !!opts.followOn,
      reviews: opts.superOver ? 1 : this.reviewsPerInnings,
      bowlReviews: opts.superOver ? 1 : this.reviewsPerInnings,
      superOver: !!opts.superOver,
      commentary: [],
      fielding: {},
    };
    for (const id of [inn.striker, inn.nonStriker]) inn.batters[id] = this.newBatter();
    this.innings.push(inn);
    return inn;
  }

  newBatter() { return { runs: 0, balls: 0, fours: 0, sixes: 0, out: null }; }

  setBowler(id) {
    const inn = this.cur;
    inn.currentBowler = id;
    if (!inn.bowlers[id]) {
      inn.bowlers[id] = { balls: 0, runs: 0, wkts: 0, maidens: 0, wd: 0, nb: 0 };
      inn.bowlerOrder.push(id);
    }
  }

  canBowl(id) {
    const inn = this.cur;
    if (id === inn.lastOverBowler && this.fmt.id !== 'SUPER') return false;
    const max = this.fmt.maxBowlerOvers;
    if (max == null) return true;
    const b = inn.bowlers[id];
    return !b || b.balls < max * this.fmt.bpo;
  }

  totalOversBowledInMatch() {
    return this.innings.filter((i) => !i.superOver).reduce((s, i) => s + i.balls, 0) / 6;
  }

  // outcome: { runs, ran, extra: null|'wd'|'nb'|'b'|'lb', boundary: 0|4|6,
  //            wicket: null|{kind, fielder, who: 'striker'|'nonStriker', keeper}, shot }
  ball(o) {
    const inn = this.cur;
    const fmt = this.fmt;
    const ev = { overEnd: false, inningsEnd: false, matchEnd: false, wicket: null, text: '' };
    const bowlerId = inn.currentBowler;
    const bw = inn.bowlers[bowlerId];
    const striker = inn.batters[inn.striker];
    const legal = o.extra !== 'wd' && o.extra !== 'nb';
    const wasFreeHit = inn.freeHit;
    let total = 0;
    let symbol = '';

    if (o.extra === 'wd') {
      total = 1 + (o.runs || 0);
      inn.extras.wd += total; bw.runs += total; bw.wd += 1;
      symbol = total > 1 ? `${total}wd` : 'wd';
    } else if (o.extra === 'nb') {
      total = 1 + (o.runs || 0);
      inn.extras.nb += 1; bw.runs += total; bw.nb += 1;
      striker.runs += o.runs || 0; striker.balls += 1;
      if (o.boundary === 4) striker.fours++;
      if (o.boundary === 6) striker.sixes++;
      symbol = o.runs ? `nb+${o.runs}` : 'nb';
    } else if (o.extra === 'b' || o.extra === 'lb') {
      total = o.runs;
      inn.extras[o.extra] += total; striker.balls += 1;
      symbol = total ? `${total}${o.extra}` : '•';
    } else {
      total = o.runs || 0;
      striker.runs += total; striker.balls += 1; bw.runs += total;
      if (o.boundary === 4) striker.fours++;
      if (o.boundary === 6) striker.sixes++;
      symbol = total ? String(total) : '•';
    }
    inn.runs += total;
    inn.overRuns += (o.extra === 'b' || o.extra === 'lb') ? 0 : total;
    inn.partnership.runs += total;
    if (legal) { inn.balls += 1; bw.balls += 1; inn.partnership.balls += 1; }

    // free hit: only run out counts
    if (o.wicket && wasFreeHit && o.wicket.kind !== 'runout') o.wicket = null;
    if (fmt.freeHit) inn.freeHit = o.extra === 'nb' ? true : (o.extra === 'wd' ? inn.freeHit : false);

    // strike rotation for runs physically run
    const ran = o.ran ?? (o.boundary ? 0 : (o.extra === 'wd' || o.extra === 'nb' ? (o.runs || 0) : o.runs || 0));
    if (ran % 2 === 1) this.swapStrike();

    if (o.wicket) {
      const w = o.wicket;
      // who is out: after the swap above, the "striker" flag refers to the original striker
      let outId;
      if (w.kind === 'runout') {
        outId = w.batterId || inn.striker;
      } else {
        outId = ran % 2 === 1 ? inn.nonStriker : inn.striker;
      }
      const bowler = this.player(inn.bowl, bowlerId);
      const desc = this.dismissalText(w, bowler);
      inn.batters[outId].out = { kind: w.kind, desc, bowler: bowlerId };
      inn.wkts += 1;
      if (w.kind !== 'runout') bw.wkts += 1;
      if (w.fielderId) inn.fielding[w.fielderId] = (inn.fielding[w.fielderId] || 0) + 1;
      inn.fow.push({ runs: inn.runs, wkt: inn.wkts, over: oversText(inn.balls, fmt.bpo), id: outId });
      inn.partnership = { runs: 0, balls: 0 };
      ev.wicket = { id: outId, desc };
      symbol = 'W';
      if (inn.wkts < inn.maxWkts && inn.nextBat < inn.batOrder.length) {
        const nid = inn.batOrder[inn.nextBat++];
        inn.batters[nid] = this.newBatter();
        if (outId === inn.striker) inn.striker = nid; else inn.nonStriker = nid;
      }
    }

    inn.overLog.push(symbol);

    if (legal && inn.balls % fmt.bpo === 0) {
      ev.overEnd = true;
      if (inn.overRuns === 0 && inn.overLog.length >= fmt.bpo) bw.maidens += 1;
      inn.overRuns = 0;
      inn.lastOverBowler = bowlerId;
      inn.currentBowler = null;
      inn.lastOver = inn.overLog;
      inn.overLog = [];
      this.swapStrike();
    }

    if (this.inningsShouldEnd()) {
      inn.closed = true;
      ev.inningsEnd = true;
      if (ev.overEnd === false) inn.lastOver = inn.overLog;
      this.afterInnings(ev);
    }
    ev.symbol = symbol;
    ev.total = total;
    return ev;
  }

  swapStrike() {
    const inn = this.cur;
    [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
  }

  dismissalText(w, bowler) {
    const b = surname(bowler);
    switch (w.kind) {
      case 'bowled': return `b ${b}`;
      case 'lbw': return `lbw b ${b}`;
      case 'caught':
        if (w.fielderName === bowler.name) return `c & b ${b}`;
        return `c ${w.keeper ? '†' : ''}${w.fielderName ? surname({ name: w.fielderName }) : 'sub'} b ${b}`;
      case 'stumped': return `st †${surname({ name: w.fielderName || 'keeper' })} b ${b}`;
      case 'runout': return `run out (${w.fielderName ? surname({ name: w.fielderName }) : 'direct hit'})`;
      case 'hitwicket': return `hit wicket b ${b}`;
      default: return 'out';
    }
  }

  inningsShouldEnd() {
    const inn = this.cur;
    if (inn.declared) return true;
    if (inn.wkts >= inn.maxWkts) return true;
    if (inn.maxBalls && inn.balls >= inn.maxBalls) return true;
    if (inn.target != null && inn.runs >= inn.target) return true;
    if (this.format.innings === 2 && !inn.superOver && this.timeUp()) return true;
    if (this.format.innings === 2 && !inn.superOver && this.innings.length === 3) {
      // innings victory check: team batting 3rd still behind after being all out handled in afterInnings
    }
    return false;
  }

  timeUp() {
    const f = this.format;
    return f.oversPerDay && this.totalOversBowledInMatch() >= f.oversPerDay * f.days;
  }

  declare() {
    const inn = this.cur;
    inn.declared = true;
    inn.closed = true;
    const ev = { inningsEnd: true, matchEnd: false };
    this.afterInnings(ev);
    return ev;
  }

  totals(side) {
    return this.innings.filter((i) => i.bat === side && !i.superOver).reduce((s, i) => s + i.runs, 0);
  }

  // Decide what happens after an innings closes. Sets this.next = {bat, target, followOnOption} or result
  afterInnings(ev) {
    const f = this.format;
    const inns = this.innings.filter((i) => !i.superOver);
    const last = this.cur;
    this.next = null;

    if (last.superOver) {
      const so = this.innings.filter((i) => i.superOver);
      if (so.length % 2 === 1) {
        this.next = { bat: 1 - last.bat, target: last.runs + 1, superOver: true };
      } else {
        const [a, b] = so.slice(-2);
        if (a.runs === b.runs) {
          this.finish({ tie: true, text: 'Super Over tied — match tied' });
        } else {
          const win = a.runs > b.runs ? a.bat : b.bat;
          this.finish({ winner: win, text: `${this.teams[win].name} won the Super Over` });
        }
        ev.matchEnd = true;
      }
      return;
    }

    if (f.innings === 1) {
      if (inns.length === 1) {
        this.next = { bat: 1 - last.bat, target: last.runs + 1 };
        return;
      }
      const [a, b] = inns;
      ev.matchEnd = true;
      if (b.runs >= b.target) {
        const wl = b.maxWkts - b.wkts;
        const ballsLeft = b.maxBalls - b.balls;
        this.finish({ winner: b.bat, text: `${this.teams[b.bat].name} won by ${wl} wicket${wl === 1 ? '' : 's'}${ballsLeft ? ` (${ballsLeft} balls left)` : ''}` });
      } else if (b.runs === a.runs) {
        if (this.superOverAllowed) {
          ev.matchEnd = false;
          this.next = { bat: b.bat, superOver: true };
        } else this.finish({ tie: true, text: 'Match tied' });
      } else {
        const m = a.runs - b.runs;
        this.finish({ winner: a.bat, text: `${this.teams[a.bat].name} won by ${m} run${m === 1 ? '' : 's'}` });
      }
      return;
    }

    // two-innings match
    const n = inns.length;
    const firstBat = inns[0].bat;
    const other = 1 - firstBat;
    if (this.timeUp() && !(n === 4 && last.runs >= (last.target ?? Infinity))) {
      if (!(n === 4 && last.wkts >= last.maxWkts)) {
        ev.matchEnd = true;
        this.finish({ draw: true, text: 'Match drawn' });
        return;
      }
    }
    if (n === 1) { this.next = { bat: other }; return; }
    if (n === 2) {
      const lead = inns[0].runs - inns[1].runs;
      if (lead >= f.followOn) this.next = { bat: firstBat, followOnOption: true, lead };
      else this.next = { bat: firstBat };
      return;
    }
    if (n === 3) {
      const thirdBat = inns[2].bat;
      const fourthBat = 1 - thirdBat;
      const deficit = this.totals(fourthBat) - this.totals(thirdBat);
      if (deficit > 0 && inns[2].wkts >= inns[2].maxWkts) {
        // innings victory
        ev.matchEnd = true;
        this.finish({ winner: fourthBat, text: `${this.teams[fourthBat].name} won by an innings and ${deficit} run${deficit === 1 ? '' : 's'}` });
        return;
      }
      if (deficit > 0 && !inns[2].declared) {
        ev.matchEnd = true;
        this.finish({ winner: fourthBat, text: `${this.teams[fourthBat].name} won by an innings and ${deficit} runs` });
        return;
      }
      this.next = { bat: fourthBat, target: this.totals(thirdBat) - this.totals(fourthBat) + 1 };
      return;
    }
    // n === 4
    ev.matchEnd = true;
    const chaser = last.bat;
    const defender = 1 - chaser;
    const tc = this.totals(chaser);
    const td = this.totals(defender);
    if (tc > td) {
      const wl = last.maxWkts - last.wkts;
      this.finish({ winner: chaser, text: `${this.teams[chaser].name} won by ${wl} wicket${wl === 1 ? '' : 's'}` });
    } else if (tc === td && last.wkts >= last.maxWkts) {
      this.finish({ tie: true, text: 'Match tied' });
    } else if (last.wkts >= last.maxWkts) {
      const m = td - tc;
      this.finish({ winner: defender, text: `${this.teams[defender].name} won by ${m} run${m === 1 ? '' : 's'}` });
    } else {
      this.finish({ draw: true, text: 'Match drawn' });
    }
  }

  beginNext(choice) {
    const n = this.next;
    if (!n) return null;
    if (n.superOver) {
      this.inSuperOver = true;
      return this.startInnings(n.bat, { superOver: true, target: n.target ?? null });
    }
    let bat = n.bat;
    let followOn = false;
    if (n.followOnOption && choice === 'enforce') { bat = 1 - bat; followOn = true; }
    const inn = this.startInnings(bat, { target: n.target ?? null, followOn });
    return inn;
  }

  finish(r) {
    this.result = r;
    this.result.potm = this.playerOfMatch();
  }

  playerOfMatch() {
    const score = {};
    for (const inn of this.innings) {
      for (const [id, b] of Object.entries(inn.batters)) score[id] = (score[id] || 0) + b.runs + b.sixes * 2 + (b.runs >= 50 ? 15 : 0) + (b.runs >= 100 ? 25 : 0);
      for (const [id, b] of Object.entries(inn.bowlers)) score[id] = (score[id] || 0) + b.wkts * 22 - Math.max(0, b.runs - b.balls * 1.2) * 0.3 + (b.wkts >= 5 ? 20 : 0);
      for (const [id, c] of Object.entries(inn.fielding)) score[id] = (score[id] || 0) + c * 8;
    }
    const winner = this.result?.winner;
    let best = null; let bestS = -1e9;
    for (const [id, s] of Object.entries(score)) {
      const side = this.xis[0].some((p) => p.id === id) ? 0 : 1;
      const adj = s + (winner === side ? 15 : 0);
      if (adj > bestS) { bestS = adj; best = { id, side }; }
    }
    return best ? this.player(best.side, best.id) : null;
  }

  // helpers for HUD
  runRate(inn = this.cur) { return inn.balls ? (inn.runs / inn.balls) * 6 : 0; }
  requiredRate(inn = this.cur) {
    if (inn.target == null || !inn.maxBalls) return null;
    const left = inn.maxBalls - inn.balls;
    return left > 0 ? ((inn.target - inn.runs) / left) * 6 : null;
  }
  isPowerplay(inn = this.cur) { return this.fmt.powerplay && Math.floor(inn.balls / this.fmt.bpo) < this.fmt.powerplay; }

  summaryLine(inn) {
    const t = this.teams[inn.bat];
    return `${t.short} ${inn.runs}/${inn.wkts}${inn.declared ? 'd' : ''} (${oversText(inn.balls, inn.superOver ? 6 : this.format.bpo)})`;
  }

  netRunRateData(side) {
    // runs for, balls faced (all out counts full quota), runs against, balls bowled
    const res = { rf: 0, bf: 0, ra: 0, bb: 0 };
    for (const inn of this.innings.filter((i) => !i.superOver)) {
      const balls = inn.wkts >= inn.maxWkts && inn.maxBalls ? inn.maxBalls : inn.balls;
      if (inn.bat === side) { res.rf += inn.runs; res.bf += balls; } else { res.ra += inn.runs; res.bb += balls; }
    }
    return res;
  }
}
