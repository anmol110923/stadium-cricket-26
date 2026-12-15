// Statistical engine: team selection, AI decisions, and instant ball simulation.

const rand = Math.random;
export const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const SPIN = ['OB', 'LB', 'SLA', 'SLC'];
export const isSpinner = (p) => SPIN.includes(p.style);

// Which international format letter a match format draws its players from.
export const formatLetter = (format) => (format.innings === 2 ? 'T' : format.overs >= 40 ? 'O' : 'I');

// Players currently picked for this format; falls back to the whole squad if that pool can't field a side.
function selectionPool(team, format) {
  const F = formatLetter(format);
  const pool = team.players.filter((p) => !p.forms || p.forms.includes(F));
  const ok = pool.length >= 11 && pool.some((p) => p.role === 'W') && pool.filter((p) => p.role === 'P' || p.role === 'A').length >= 5;
  return ok ? pool : team.players;
}

export function pickXI(team, format) {
  const ps = selectionPool(team, format);
  const by = (k) => (a, b) => b[k] - a[k];
  const keepers = ps.filter((p) => p.role === 'W').sort(by('bat'));
  const xi = [];
  const take = (p) => { if (p && !xi.includes(p)) xi.push(p); };
  take(keepers[0]);
  const battingAR = (p) => p.role === 'A' && p.bat - p.bowl >= 15; // e.g. part-time spinners who bat top order
  const batters = ps.filter((p) => (p.role === 'B' || p.role === 'W' || battingAR(p)) && !xi.includes(p)).sort(by('bat'));
  const allr = ps.filter((p) => p.role === 'A' && !battingAR(p)).sort((a, b) => b.bat + b.bowl - a.bat - a.bowl);
  const bowlers = ps.filter((p) => p.role === 'P').sort(by('bowl'));
  const testy = format.innings === 2;
  batters.slice(0, testy ? 5 : 4).forEach(take);
  allr.slice(0, testy ? 1 : 2).forEach(take);
  // bowlers: ensure at least one spinner and two pacers
  const spinners = bowlers.filter(isSpinner);
  const pacers = bowlers.filter((p) => !isSpinner(p));
  const needBowl = 11 - xi.length;
  const chosen = [];
  pacers.slice(0, 2).forEach((p) => chosen.push(p));
  const spinnersInXI = xi.filter((p) => isSpinner(p) && p.bowl >= 65).length;
  if (spinnersInXI === 0 && spinners[0]) chosen.push(spinners[0]);
  for (const p of bowlers) { if (chosen.length >= needBowl) break; if (!chosen.includes(p)) chosen.push(p); }
  chosen.slice(0, needBowl).forEach(take);
  // fill if squad short
  for (const p of [...allr, ...batters, ...bowlers, ...ps]) { if (xi.length >= 11) break; take(p); }
  return battingOrder(xi.slice(0, 11));
}

export function battingOrder(xi) {
  const score = (p) => {
    if (p.role === 'P') return p.bat - 100;
    if (p.role === 'A' && p.bowl > p.bat) return p.bat - 40;
    if (p.role === 'A') return p.bat - 15;
    return p.bat;
  };
  return [...xi].sort((a, b) => score(b) - score(a));
}

export function bowlingOptions(xi) {
  return xi.filter((p) => p.role === 'P' || p.role === 'A' || (p.bowl >= 50 && p.style !== '-'));
}

// How aggressive the batting side should be, 0..1
export function aggression(match) {
  const inn = match.cur;
  const f = match.fmt;
  if (inn.superOver) return 0.95;
  if (!f.overs) {
    // Test: stay calm, speed up when setting a target or chasing a small one late
    let a = 0.14;
    if (inn.target != null) {
      const need = inn.target - inn.runs;
      if (need < 60) a = 0.3;
    }
    if (match.innings.length === 3 && inn.runs > 250) a = 0.4;
    return a;
  }
  const overs = inn.balls / f.bpo;
  const prog = overs / f.overs;
  let a;
  if (f.overs <= 20) a = 0.66 + (prog < 0.3 ? 0.08 : 0) + (prog > 0.75 ? 0.3 : 0);
  else a = 0.3 + (prog < 0.2 ? 0.08 : 0) + (prog > 0.8 ? 0.4 : prog > 0.6 ? 0.15 : 0);
  if (inn.target != null) {
    const rrr = match.requiredRate();
    const base = f.overs <= 20 ? 8.5 : 5.8;
    if (rrr != null) a += (rrr - base) * 0.05;
  }
  const wl = inn.maxWkts - inn.wkts;
  if (wl <= 2) a -= 0.15; else if (wl <= 4) a -= 0.06;
  return Math.max(0.05, Math.min(1, a));
}

// AI bowler selection
export function chooseBowler(match) {
  const inn = match.cur;
  const xi = match.xis[inn.bowl];
  let opts = bowlingOptions(xi).filter((p) => match.canBowl(p.id));
  if (!opts.length) opts = xi.filter((p) => match.canBowl(p.id));
  if (!opts.length) opts = xi.filter((p) => p.id !== inn.lastOverBowler);
  const over = Math.floor(inn.balls / match.fmt.bpo);
  const f = match.fmt;
  const scored = opts.map((p) => {
    let s = p.bowl + rand() * 8;
    const spin = isSpinner(p);
    if (f.overs) {
      const prog = over / f.overs;
      if (prog < 0.25 && spin) s -= 8;
      if (prog > 0.8 && !spin) s += 6;
      // spread overs: penalise heavy usage
      const b = inn.bowlers[p.id];
      if (b && f.maxBowlerOvers) {
        const left = f.maxBowlerOvers - b.balls / f.bpo;
        const oversLeft = f.overs - over;
        if (prog < 0.7 && left <= 1 && oversLeft > 3) s -= 12;
      }
    } else {
      // Tests: new ball with pace, spells of ~6 overs
      if (over < 15 && spin) s -= 10;
      const b = inn.bowlers[p.id];
      if (b) s -= (b.balls / 6) * 0.45;
    }
    if (p.role === 'B' || p.role === 'W') s -= 25;
    return { p, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].p;
}

function weighted(table) {
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [k, w] of table) { r -= w; if (r <= 0) return k; }
  return table[table.length - 1][0];
}

// Instant ball outcome from ratings
export function simBall(match) {
  const inn = match.cur;
  const batter = match.player(inn.bat, inn.striker);
  const bowler = match.player(inn.bowl, inn.currentBowler);
  const a = aggression(match);
  const skill = Math.max(-0.9, Math.min(0.9, (batter.bat - bowler.bowl) / 40));
  const f = match.fmt;

  // extras
  const xr = rand();
  if (f.overs && xr < 0.03) return { extra: 'wd', runs: 0, ran: 0 };
  if (xr < 0.035 + (f.overs ? 0.006 : 0.002) && xr >= 0.03) return { extra: 'nb', runs: 0, ran: 0 };
  if (xr > 0.993) return { extra: rand() < 0.5 ? 'b' : 'lb', runs: 1, ran: 1 };

  const lerp = (x, y) => x + (y - x) * a;
  let pW = lerp(0.012, 0.052) * Math.exp(-skill * 0.8);
  if (inn.freeHit) pW = 0;
  const pDot = lerp(0.74, 0.3) * Math.exp(-skill * 0.25);
  const p1 = lerp(0.16, 0.3);
  const p2 = lerp(0.035, 0.1);
  const p3 = lerp(0.005, 0.01);
  const p4 = lerp(0.045, 0.13) * Math.exp(skill * 0.6);
  const p6 = lerp(0.003, 0.09) * Math.exp(skill * 0.8);
  const k = weighted([['W', pW], [0, pDot], [1, p1], [2, p2], [3, p3], [4, p4], [6, p6]]);
  if (k === 'W') {
    const fielders = match.xis[inn.bowl];
    const keeper = fielders.find((p) => p.role === 'W') || fielders[0];
    const kind = weighted([['caught', 0.56], ['bowled', 0.18], ['lbw', 0.15], ['runout', 0.05], ['stumped', isSpinner(bowler) ? 0.05 : 0.005], ['caughtKeeper', 0.08]]);
    if (kind === 'caughtKeeper') return { runs: 0, ran: 0, wicket: { kind: 'caught', keeper: true, fielderName: keeper.name, fielderId: keeper.id } };
    if (kind === 'caught') {
      const f2 = rand() < 0.1 ? bowler : pick(fielders.filter((p) => p.id !== keeper.id));
      return { runs: 0, ran: 0, wicket: { kind, fielderName: f2.name, fielderId: f2.id } };
    }
    if (kind === 'stumped') return { runs: 0, ran: 0, wicket: { kind, fielderName: keeper.name, fielderId: keeper.id } };
    if (kind === 'runout') {
      const f2 = pick(fielders);
      const who = rand() < 0.5 ? inn.striker : inn.nonStriker;
      const r = rand() < 0.6 ? 0 : 1;
      return { runs: r, ran: r, wicket: { kind, fielderName: f2.name, fielderId: f2.id, batterId: who } };
    }
    return { runs: 0, ran: 0, wicket: { kind } };
  }
  if (k === 4 || k === 6) return { runs: k, ran: 0, boundary: k };
  return { runs: k, ran: k };
}

export function ensureBowler(match) {
  if (!match.cur.currentBowler) match.setBowler(chooseBowler(match).id);
}

// Simulate n legal balls or until over/innings ends. Returns events.
export function simulateOver(match) {
  const evs = [];
  ensureBowler(match);
  while (true) {
    const ev = match.ball(simBall(match));
    evs.push(ev);
    if (ev.overEnd || ev.inningsEnd) break;
  }
  return evs;
}

export function simulateInnings(match) {
  const inn = match.cur;
  while (!inn.closed) {
    simulateOver(match);
    // AI declaration in Tests
    if (!inn.closed && match.format.innings === 2) maybeDeclare(match);
  }
}

export function maybeDeclare(match) {
  const inn = match.cur;
  const n = match.innings.length;
  if (inn.closed) return false;
  if (n === 3) {
    const lead = match.totals(inn.bat) - match.totals(inn.bowl);
    const oversLeft = match.format.oversPerDay * match.format.days - match.totalOversBowledInMatch();
    if (lead > 380 || (lead > 250 && oversLeft < 110)) { match.declare(); return true; }
  }
  if (n <= 2 && inn.runs >= 600) { match.declare(); return true; }
  return false;
}

export function simulateMatch(match) {
  if (!match.innings.length) match.startInnings(0);
  let guard = 0;
  while (!match.result && guard++ < 20) {
    if (match.cur.closed) {
      const n = match.next;
      if (!n) break;
      match.beginNext(n.followOnOption && n.lead >= match.format.followOn + 30 ? 'enforce' : 'bat');
    }
    simulateInnings(match);
  }
  return match.result;
}

export function aiTossChoice(format) {
  if (format.innings === 2) return rand() < 0.75 ? 'bat' : 'bowl';
  return rand() < 0.6 ? 'bowl' : 'bat';
}
