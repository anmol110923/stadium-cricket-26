import { TEAMS, teamById } from '../data/squads.js';
import { makeFormat } from './formats.js';
import { Match } from './match.js';
import { pickXI, simulateMatch } from './sim.js';

const KEY = 'sc26-tournament';

function roundRobin(ids) {
  const list = [...ids];
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]; const b = list[n - 1 - i];
      if (a && b) games.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(games);
    list.splice(1, 0, list.pop());
  }
  return rounds.flat();
}

export function createTournament({ kind, userTeam, formatId = 'T20', opponent, matches = 3 }) {
  let t;
  if (kind === 'ipl') {
    const ids = TEAMS.ipl.map((x) => x.id);
    t = { kind, name: 'IPL 2026', formatId: 'T20', teams: ids, groups: { League: ids } };
    t.fixtures = roundRobin(ids).map(([a, b], i) => ({ id: i, a, b, stage: 'League', group: 'League' }));
  } else if (kind === 'wc') {
    const top = ['IND', 'AUS', 'ENG', 'SA', 'NZ', 'PAK', 'SL', 'AFG', 'WI', 'BAN'];
    if (!top.includes(userTeam)) top[top.length - 1] = userTeam;
    const shuffled = [...top].sort(() => Math.random() - 0.5);
    const A = shuffled.slice(0, 5); const B = shuffled.slice(5);
    t = { kind, name: `World Cup (${formatId === 'ODI' ? 'ODI' : 'T20'})`, formatId, teams: top, groups: { 'Group A': A, 'Group B': B } };
    let i = 0;
    t.fixtures = [
      ...roundRobin(A).map(([a, b]) => ({ id: i++, a, b, stage: 'Group', group: 'Group A' })),
      ...roundRobin(B).map(([a, b]) => ({ id: i++, a, b, stage: 'Group', group: 'Group B' })),
    ];
    // interleave groups
    t.fixtures.sort((x, y) => (x.id % 10) - (y.id % 10));
  } else {
    t = { kind: 'series', name: `${teamById(userTeam).short} v ${teamById(opponent).short} — ${makeFormat(formatId).name} series`, formatId, teams: [userTeam, opponent], groups: {} };
    t.fixtures = Array.from({ length: matches }, (_, i) => ({ id: i, a: i % 2 ? opponent : userTeam, b: i % 2 ? userTeam : opponent, stage: `Match ${i + 1}` }));
  }
  t.userTeam = userTeam;
  t.table = {};
  for (const id of t.teams) t.table[id] = { p: 0, w: 0, l: 0, t: 0, d: 0, pts: 0, rf: 0, bf: 0, ra: 0, bb: 0 };
  t.done = false;
  save(t);
  return t;
}

export function save(t) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* ignore */ } }
export function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function clear() { localStorage.removeItem(KEY); }

export function nrr(row) {
  const f = row.bf ? (row.rf / row.bf) * 6 : 0;
  const a = row.bb ? (row.ra / row.bb) * 6 : 0;
  return f - a;
}

export function standings(t, ids = t.teams) {
  return [...ids].sort((x, y) => {
    const a = t.table[x]; const b = t.table[y];
    return b.pts - a.pts || nrr(b) - nrr(a);
  });
}

export function nextFixture(t) { return t.fixtures.find((f) => !f.result); }

export function buildMatch(t, fx, userSideTeam) {
  const f = makeFormat(t.formatId);
  const A = teamById(fx.a); const B = teamById(fx.b);
  const userSide = fx.a === userSideTeam ? 0 : fx.b === userSideTeam ? 1 : -1;
  return new Match({ teams: [A, B], xis: [pickXI(A, f), pickXI(B, f)], format: f, userSide, superOver: t.kind !== 'series' || f.innings === 1 });
}

export function recordResult(t, fx, match) {
  const r = match.result;
  const [ia, ib] = [0, 1];
  const ids = [fx.a, fx.b];
  const lines = match.innings.filter((i) => !i.superOver).map((i) => match.summaryLine(i));
  fx.result = { winner: r.winner != null ? ids[r.winner] : null, text: r.text, lines, potm: r.potm?.name };
  if (fx.stage === 'League' || fx.stage === 'Group' || t.kind === 'series') {
    for (const side of [ia, ib]) {
      const row = t.table[ids[side]];
      if (!row) continue;
      row.p++;
      if (r.winner === side) { row.w++; row.pts += 2; } else if (r.winner != null) row.l++; else if (r.draw) { row.d++; row.pts += 1; } else { row.t++; row.pts += 1; }
      const n = match.netRunRateData(side);
      row.rf += n.rf; row.bf += n.bf; row.ra += n.ra; row.bb += n.bb;
    }
  }
  advance(t);
  save(t);
}

function winnerOf(t, stage) {
  const fx = t.fixtures.find((f) => f.stage === stage);
  return fx?.result?.winner;
}
function loserOf(t, stage) {
  const fx = t.fixtures.find((f) => f.stage === stage);
  if (!fx?.result) return null;
  return fx.result.winner === fx.a ? fx.b : fx.a;
}

function advance(t) {
  if (nextFixture(t)) return;
  const has = (s) => t.fixtures.some((f) => f.stage === s);
  let id = t.fixtures.length;
  if (t.kind === 'ipl') {
    if (!has('Qualifier 1')) {
      const s = standings(t);
      t.fixtures.push({ id: id++, a: s[0], b: s[1], stage: 'Qualifier 1' }, { id: id++, a: s[2], b: s[3], stage: 'Eliminator' });
      return;
    }
    if (!has('Qualifier 2')) { t.fixtures.push({ id: id++, a: loserOf(t, 'Qualifier 1'), b: winnerOf(t, 'Eliminator'), stage: 'Qualifier 2' }); return; }
    if (!has('Final')) { t.fixtures.push({ id: id++, a: winnerOf(t, 'Qualifier 1'), b: winnerOf(t, 'Qualifier 2'), stage: 'Final' }); return; }
  } else if (t.kind === 'wc') {
    if (!has('Semi-final 1')) {
      const A = standings(t, t.groups['Group A']); const B = standings(t, t.groups['Group B']);
      t.fixtures.push({ id: id++, a: A[0], b: B[1], stage: 'Semi-final 1' }, { id: id++, a: B[0], b: A[1], stage: 'Semi-final 2' });
      return;
    }
    if (!has('Final')) { t.fixtures.push({ id: id++, a: winnerOf(t, 'Semi-final 1'), b: winnerOf(t, 'Semi-final 2'), stage: 'Final' }); return; }
  }
  t.done = true;
  if (t.kind === 'series') {
    const a = t.table[t.teams[0]]; const b = t.table[t.teams[1]];
    t.champion = a.w > b.w ? t.teams[0] : b.w > a.w ? t.teams[1] : null;
    t.championText = t.champion ? `${teamById(t.champion).name} win the series ${Math.max(a.w, b.w)}-${Math.min(a.w, b.w)}` : `Series drawn ${a.w}-${b.w}`;
  } else {
    t.champion = winnerOf(t, 'Final');
    t.championText = t.champion ? `${teamById(t.champion).name} are the ${t.name} champions!` : 'Final tied';
  }
}

// play every AI-only fixture until the user's next game (or the end)
export function simulateUntilUser(t) {
  let fx = nextFixture(t);
  while (fx && fx.a !== t.userTeam && fx.b !== t.userTeam) {
    const m = buildMatch(t, fx, null);
    simulateMatch(m);
    recordResult(t, fx, m);
    fx = nextFixture(t);
  }
  return fx;
}
