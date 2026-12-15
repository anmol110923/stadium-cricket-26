import * as THREE from 'three';
import { TEAMS, teamById, STYLE_NAMES } from './data/squads.js';
import { FORMATS, makeFormat } from './game/formats.js';
import { Match } from './game/match.js';
import { pickXI, simulateMatch, simulateInnings, aiTossChoice } from './game/sim.js';
import { createWorld } from './game/world.js';
import { Game } from './game/play.js';
import { Sound } from './game/audio.js';
import { Hud, scorecardHTML, contrast } from './ui/hud.js';
import * as Tour from './game/tournament.js';

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'sc26-settings';

const settings = Object.assign(
  { quality: 'high', difficulty: 'medium', manualRun: false, replays: true, pitchMarker: true, sound: true, playMode: 'both' },
  JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'),
);
const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

const sound = new Sound();
const hud = new Hud();
let world = null;
let worldNight = null;
let game = null;
let match = null;
let tournament = null;
let currentFixture = null;
let backTarget = 'menu';

// ------------------------------------------------------------------ world & loop
function ensureWorld(night) {
  if (world && worldNight === night && world.quality === settings.quality) return;
  if (world) {
    world.dispose();
    const old = $('view');
    const c = document.createElement('canvas');
    c.id = 'view';
    old.replaceWith(c);
  }
  world = createWorld($('view'), { quality: settings.quality, night });
  world.quality = settings.quality;
  worldNight = night;
}

let last = performance.now();
let fpsAcc = 0; let fpsN = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game) game.update(dt);
  else if (world) {
    // slow orbit for the menus
    const t = now / 1000 * 0.06;
    world.camera.position.set(Math.cos(t) * 62, 24, Math.sin(t) * 62);
    world.camera.fov = 40; world.camera.updateProjectionMatrix();
    world.camera.lookAt(0, 0, 0);
  }
  if (world) world.renderer.render(world.scene, world.camera);
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { $('fps').textContent = `${Math.round(fpsN / fpsAcc)} fps`; fpsAcc = 0; fpsN = 0; }
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------ screens
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
  if (id) $(`s-${id}`).classList.remove('hidden');
}

function goMenu() {
  if (game) { game.destroy(); game = null; }
  hud.hide();
  ensureWorld(false);
  $('btn-continue').classList.toggle('hidden', !Tour.load() || Tour.load().done);
  show('menu');
}

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  sound.init(); sound.resume(); sound.click();
  if (go === 'menu') goMenu();
  else if (go === 'back') { if (backTarget === 'pause') show('pause'); else goMenu(); }
  else if (go === 'controls') { backTarget = game ? 'pause' : 'menu'; show('controls'); }
  else if (go === 'settings') { backTarget = 'menu'; openSettings(); }
  else if (go === 'continue') { tournament = Tour.load(); showTournament(); }
  else openSetup(go);
});

// ------------------------------------------------------------------ setup
const setup = { kind: 'quick', a: 'IND', b: 'AUS', groupA: 'international', groupB: 'international' };

function openSetup(kind) {
  setup.kind = kind;
  const titles = { quick: 'Quick Match', ipl: 'IPL 2026 Season — pick your franchise', wc: 'World Cup — pick your nation', series: 'Bilateral Series' };
  $('setup-title').textContent = titles[kind];
  if (kind === 'ipl') { setup.groupA = 'ipl'; if (!teamById(setup.a) || teamById(setup.a).group !== 'ipl') setup.a = 'MI'; }
  if (kind === 'wc' || kind === 'series') { setup.groupA = 'international'; setup.groupB = 'international'; if (teamById(setup.a).group !== 'international') setup.a = 'IND'; }
  if (teamById(setup.b).group !== setup.groupB || setup.b === setup.a) setup.b = TEAMS[setup.groupB].find((t) => t.id !== setup.a).id;
  $('opp-col').classList.toggle('hidden', kind === 'ipl' || kind === 'wc');
  $('tabs-a').classList.toggle('hidden', kind !== 'quick');
  $('tabs-b').classList.toggle('hidden', kind !== 'quick');
  const fsel = $('opt-format');
  let fmts = Object.values(FORMATS);
  if (kind === 'ipl') fmts = [FORMATS.T20];
  if (kind === 'wc') fmts = [FORMATS.T20, FORMATS.ODI];
  if (kind === 'series') fmts = [FORMATS.TEST, FORMATS.ODI, FORMATS.T20, FORMATS.TEST3];
  fsel.innerHTML = fmts.map((f) => `<option value="${f.id}">${f.name}</option>`).join('');
  $('lbl-matches').classList.toggle('hidden', kind !== 'series');
  $('opt-mode').value = settings.playMode;
  $('opt-diff').value = settings.difficulty;
  fsel.onchange = () => $('lbl-overs').classList.toggle('hidden', fsel.value !== 'CUSTOM');
  fsel.onchange();
  renderTeams();
  show('setup');
}

function renderTeams() {
  for (const side of ['a', 'b']) {
    const grp = side === 'a' ? setup.groupA : setup.groupB;
    $(`tabs-${side}`).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.g === grp));
    $(`teams-${side}`).innerHTML = TEAMS[grp].map((t) => {
      const on = setup[side] === t.id;
      const dis = side === 'b' && t.id === setup.a;
      return `<div class="team ${on ? 'on' : ''} ${dis ? 'dis' : ''}" data-side="${side}" data-id="${t.id}"><span class="sw" style="background:linear-gradient(135deg,${t.colors[0]} 50%,${t.colors[1]} 50%)"></span>${t.name}</div>`;
    }).join('');
  }
}

for (const side of ['a', 'b']) {
  $(`tabs-${side}`).addEventListener('click', (e) => {
    const g = e.target.dataset.g; if (!g) return;
    if (side === 'a') setup.groupA = g; else setup.groupB = g;
    setup[side] = TEAMS[g].find((t) => t.id !== (side === 'a' ? setup.b : setup.a)).id;
    renderTeams();
  });
  $(`teams-${side}`).addEventListener('click', (e) => {
    const el = e.target.closest('.team'); if (!el) return;
    setup[side] = el.dataset.id;
    if (setup.a === setup.b) setup.b = TEAMS[setup.groupB].find((t) => t.id !== setup.a).id;
    sound.click();
    renderTeams();
  });
}

$('btn-setup-next').addEventListener('click', () => {
  settings.playMode = $('opt-mode').value;
  settings.difficulty = $('opt-diff').value;
  saveSettings();
  setup.formatId = $('opt-format').value;
  setup.overs = +$('opt-overs').value;
  if (setup.kind === 'ipl' || setup.kind === 'wc' || setup.kind === 'series') {
    tournament = Tour.createTournament({ kind: setup.kind, userTeam: setup.a, formatId: setup.formatId, opponent: setup.b, matches: +$('opt-matches').value });
    showTournament();
    return;
  }
  currentFixture = null;
  prepareMatch(setup.a, setup.b, makeFormat(setup.formatId, setup.overs), 0);
});

// ------------------------------------------------------------------ playing XI
let xiState = null;

function prepareMatch(aId, bId, format, userSide) {
  const A = teamById(aId); const B = teamById(bId);
  const userTeam = userSide === 0 ? A : B;
  xiState = { A, B, format, userSide, sel: pickXI(userTeam, format).map((p) => p.id), team: userTeam };
  if (settings.playMode === 'instant' || settings.playMode === 'watch') { startToss(); return; }
  renderXI();
  show('xi');
}

function renderXI() {
  const { team, sel } = xiState;
  $('xi-team').textContent = team.name;
  const ordered = [...sel.map((id) => team.players.find((p) => p.id === id)), ...team.players.filter((p) => !sel.includes(p.id))];
  $('xi-list').innerHTML = ordered.map((p) => {
    const on = sel.includes(p.id);
    const idx = sel.indexOf(p.id);
    return `<div class="xi-row ${on ? 'on' : ''}" data-id="${p.id}">
      <input type="checkbox" ${on ? 'checked' : ''} />
      <b>${on ? idx + 1 : ''}</b>
      <span>${p.name}${p.keeper ? ' †' : ''} <i>${p.hand === 'L' ? 'LHB' : 'RHB'}</i>${p.forms ? ` <small class="forms" title="Currently picked for">${[...p.forms].map((f) => ({ T: 'Test', O: 'ODI', I: 'T20I' })[f]).join('·')}</small>` : ''}</span>
      <span class="role">${{ B: 'BAT', W: 'WK', A: 'ALL', P: 'BOWL' }[p.role]}</span>
      <i>${STYLE_NAMES[p.style]}</i>
      <span>🏏 ${p.bat}</span><span>⚾ ${p.bowl}</span>
      <span class="mv">${on ? '<button data-mv="-1">▲</button><button data-mv="1">▼</button>' : ''}</span>
    </div>`;
  }).join('');
  $('xi-count').textContent = `Selected: ${sel.length}/11`;
}

$('xi-list').addEventListener('click', (e) => {
  const row = e.target.closest('.xi-row'); if (!row) return;
  const id = row.dataset.id; const sel = xiState.sel;
  const mv = e.target.dataset.mv;
  if (mv) {
    const i = sel.indexOf(id); const j = i + +mv;
    if (j >= 0 && j < sel.length) [sel[i], sel[j]] = [sel[j], sel[i]];
  } else if (sel.includes(id)) sel.splice(sel.indexOf(id), 1);
  else if (sel.length < 11) sel.push(id);
  renderXI();
});
$('btn-xi-auto').addEventListener('click', () => { xiState.sel = pickXI(xiState.team, xiState.format).map((p) => p.id); renderXI(); });
$('btn-xi-back').addEventListener('click', () => (tournament && currentFixture ? showTournament() : show('setup')));
$('btn-xi-next').addEventListener('click', () => {
  if (xiState.sel.length !== 11) { $('xi-count').textContent = 'Pick exactly 11 players'; return; }
  startToss();
});

// ------------------------------------------------------------------ toss
function startToss() {
  const { A, B, format, userSide } = xiState;
  const xis = [pickXI(A, format), pickXI(B, format)];
  if (userSide >= 0) xis[userSide] = xiState.sel.map((id) => xiState.team.players.find((p) => p.id === id));
  match = new Match({ teams: [A, B], xis, format, userSide: settings.playMode === 'watch' ? userSide : userSide, superOver: true });
  if (settings.playMode === 'instant') {
    simulateMatch(match);
    showResult();
    return;
  }
  show('toss');
  const body = $('toss-body');
  body.innerHTML = `<div class="coin">?</div><p>${match.teams[userSide].name} to call</p><div class="row"><button id="t-h">Heads</button><button id="t-t">Tails</button></div>`;
  const call = () => {
    const coin = body.querySelector('.coin');
    coin.classList.add('spin');
    body.querySelector('.row').remove();
    setTimeout(() => {
      coin.classList.remove('spin');
      const won = Math.random() < 0.5;
      coin.textContent = won ? 'WON' : 'LOST';
      if (won) {
        body.insertAdjacentHTML('beforeend', `<p>You won the toss!</p><div class="row"><button id="t-bat">Bat first</button><button id="t-bowl">Bowl first</button></div>`);
        $('t-bat').onclick = () => beginMatch(userSide);
        $('t-bowl').onclick = () => beginMatch(1 - userSide);
      } else {
        const c = aiTossChoice(format);
        const opp = match.teams[1 - userSide];
        body.insertAdjacentHTML('beforeend', `<p>${opp.name} won the toss and chose to ${c} first.</p><div class="row"><button id="t-go">Continue</button></div>`);
        $('t-go').onclick = () => beginMatch(c === 'bat' ? 1 - userSide : userSide);
      }
    }, 1100);
  };
  $('t-h').onclick = call; $('t-t').onclick = call;
}

function beginMatch(batFirst) {
  sound.init(); sound.resume();
  match.startInnings(batFirst);
  const night = match.format.innings === 1;
  ensureWorld(night);
  if (game) game.destroy();
  show(null);
  hud.show();
  game = new Game({
    world, match, hud, sound, settings,
    callbacks: { onInningsEnd, onPause: pause },
  });
  hud.setAutoplay(game.autoplay);
  game.startInnings();
}

// ------------------------------------------------------------------ innings breaks & results
function onInningsEnd() {
  if (match.result) { setTimeout(showResult, 900); return; }
  setTimeout(() => {
    const prev = match.cur;
    const n = match.next;
    $('break-title').textContent = prev.superOver ? 'Super Over' : n?.superOver ? 'Scores level — SUPER OVER!' : 'Innings Break';
    let sub = `${match.summaryLine(prev)}`;
    if (n?.target) sub += ` · ${match.teams[n.bat].name} need ${n.target - (n.superOver ? 0 : 0)} to win`;
    $('break-sub').textContent = sub;
    const btns = $('break-btns');
    btns.innerHTML = '';
    const go = (choice) => { match.beginNext(choice); show(null); hud.show(); game.startInnings(); };
    if (n?.followOnOption) {
      const decider = n.bat; // team that batted first decides
      if (decider === match.userSide && settings.playMode !== 'watch') {
        btns.innerHTML = `<button id="fo-yes">Enforce follow-on (lead ${n.lead})</button><button id="fo-no" class="ghost">Bat again</button>`;
        $('fo-yes').onclick = () => go('enforce');
        $('fo-no').onclick = () => go('bat');
      } else {
        const enforce = n.lead >= match.format.followOn + 20;
        btns.innerHTML = `<button id="b-next">${enforce ? `${match.teams[decider].short} enforce the follow-on` : `${match.teams[decider].short} bat again`} ▸</button>`;
        $('b-next').onclick = () => go(enforce ? 'enforce' : 'bat');
      }
    } else {
      btns.innerHTML = '<button id="b-next">Start next innings ▸</button><button id="b-simall" class="ghost">Simulate rest of match</button>';
      $('b-next').onclick = () => go();
      $('b-simall').onclick = () => { simRestOfMatch(); };
    }
    $('break-card').innerHTML = scorecardHTML(match);
    hud.hide();
    show('break');
  }, 1200);
}

function simRestOfMatch() {
  let guard = 0;
  while (!match.result && guard++ < 20) {
    if (match.cur.closed) {
      const n = match.next; if (!n) break;
      match.beginNext(n.followOnOption && n.lead >= match.format.followOn + 20 ? 'enforce' : 'bat');
    }
    simulateInnings(match);
  }
  showResult();
}

function showResult() {
  if (game) { game.destroy(); game = null; }
  hud.hide();
  const r = match.result;
  $('break-title').innerHTML = `<div class="result-banner">${r.text}</div>`;
  $('break-sub').textContent = `${match.innings.map((i) => match.summaryLine(i)).join('  ·  ')}${r.potm ? `  ·  Player of the Match: ${r.potm.name}` : ''}`;
  const btns = $('break-btns');
  if (tournament && currentFixture) {
    Tour.recordResult(tournament, currentFixture, match);
    currentFixture = null;
    btns.innerHTML = '<button id="r-tour">Back to tournament ▸</button>';
    $('r-tour').onclick = showTournament;
  } else {
    btns.innerHTML = '<button id="r-again">Rematch</button><button id="r-menu" class="ghost">Main menu</button>';
    $('r-again').onclick = () => prepareMatch(match.teams[0].id, match.teams[1].id, match.format, Math.max(0, match.userSide));
    $('r-menu').onclick = goMenu;
  }
  $('break-card').innerHTML = scorecardHTML(match);
  ensureWorld(worldNight ?? false);
  show('break');
  if (r.winner === match.userSide) { sound.cheer(1, 4); }
}

// ------------------------------------------------------------------ pause
function pause() {
  if (!game) return;
  game.paused = true;
  $('p-declare').classList.toggle('hidden', !(match.format.innings === 2 && match.cur.bat === match.userSide));
  $('pause-card').innerHTML = '';
  show('pause');
}
function resume() { show(null); if (game) game.paused = false; }
$('btn-menu').addEventListener('click', pause);
$('btn-auto').addEventListener('click', () => game && game.toggleAutoplay());
$('p-resume').onclick = resume;
$('p-card').onclick = () => { $('pause-card').innerHTML = scorecardHTML(match); };
$('p-auto').onclick = () => { resume(); game.toggleAutoplay(); };
$('p-over').onclick = () => { resume(); game.simOver(); };
$('p-inn').onclick = () => { resume(); game.simInnings(); };
$('p-match').onclick = () => { resume(); game.paused = true; simRestOfMatch(); };
$('p-declare').onclick = () => { resume(); game.declare(); };
$('p-replay').onclick = () => { resume(); game.startReplay(true); };
$('p-settings').onclick = () => { backTarget = 'pause'; openSettings(); };
$('p-quit').onclick = () => { currentFixture = null; goMenu(); };
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !$('s-pause').classList.contains('hidden')) { e.stopImmediatePropagation(); resume(); }
}, true);

// ------------------------------------------------------------------ settings
function openSettings() {
  $('set-quality').value = settings.quality;
  $('set-diff').value = settings.difficulty;
  $('set-manual').checked = settings.manualRun;
  $('set-replays').checked = settings.replays;
  $('set-marker').checked = settings.pitchMarker;
  $('set-sound').checked = settings.sound;
  show('settings');
}
for (const [id, key, prop] of [['set-quality', 'quality', 'value'], ['set-diff', 'difficulty', 'value'], ['set-manual', 'manualRun', 'checked'], ['set-replays', 'replays', 'checked'], ['set-marker', 'pitchMarker', 'checked'], ['set-sound', 'sound', 'checked']]) {
  $(id).addEventListener('change', () => {
    settings[key] = $(id)[prop];
    sound.enabled = settings.sound;
    if (sound.master) sound.master.gain.value = settings.sound ? 0.7 : 0;
    saveSettings();
    if (game) game.refreshHints();
  });
}

// ------------------------------------------------------------------ tournaments
function showTournament() {
  const t = tournament;
  if (!t) { goMenu(); return; }
  Tour.simulateUntilUser(t);
  Tour.save(t);
  ensureWorld(false);
  $('tour-title').textContent = t.name;
  const next = Tour.nextFixture(t);
  const me = teamById(t.userTeam);
  $('tour-sub').textContent = t.done ? t.championText : next ? `Next: ${teamById(next.a).short} v ${teamById(next.b).short} — ${next.stage}` : '';
  const btns = $('tour-btns');
  if (t.done) {
    btns.innerHTML = '<button id="tr-menu">Main menu</button>';
    $('tr-menu').onclick = () => { Tour.clear(); goMenu(); };
  } else if (next) {
    btns.innerHTML = '<button id="tr-play">Play match ▸</button><button id="tr-sim" class="ghost">Simulate my match</button><button id="tr-menu" class="ghost">Save &amp; exit</button>';
    $('tr-play').onclick = () => {
      currentFixture = next;
      const userSide = next.a === t.userTeam ? 0 : 1;
      prepareMatch(next.a, next.b, makeFormat(t.formatId), userSide);
    };
    $('tr-sim').onclick = () => {
      const m = Tour.buildMatch(t, next, t.userTeam);
      simulateMatch(m);
      Tour.recordResult(t, next, m);
      showTournament();
    };
    $('tr-menu').onclick = goMenu;
  } else {
    btns.innerHTML = '<p class="sub">You are out of the tournament.</p><button id="tr-simall">Simulate to the end</button>';
    $('tr-simall').onclick = showTournament;
  }
  // table(s)
  const groups = Object.keys(t.groups).length ? t.groups : { Table: t.teams };
  let html = '';
  for (const [g, ids] of Object.entries(groups)) {
    html += `<h4>${g}</h4><table><tr><th>Team</th><th>P</th><th>W</th><th>L</th>${t.kind === 'series' ? '<th>D</th>' : '<th>T</th>'}<th>Pts</th><th>NRR</th></tr>`;
    for (const id of Tour.standings(t, ids)) {
      const r = t.table[id];
      html += `<tr class="${id === t.userTeam ? 'me' : ''}"><td>${teamById(id).name}</td><td>${r.p}</td><td>${r.w}</td><td>${r.l}</td><td>${t.kind === 'series' ? r.d : r.t}</td><td><b>${r.pts}</b></td><td>${Tour.nrr(r).toFixed(3)}</td></tr>`;
    }
    html += '</table>';
  }
  $('tour-table').innerHTML = html;
  $('tour-fix').innerHTML = '<h4>Fixtures</h4>' + t.fixtures.map((f) => {
    const mine = f.a === me.id || f.b === me.id;
    return `<div class="fx ${mine ? 'me' : ''}"><b>${f.stage}</b> ${teamById(f.a).short} v ${teamById(f.b).short}${f.result ? `<small>${f.result.lines.join(' · ')} — ${f.result.text}</small>` : '<small>upcoming</small>'}</div>`;
  }).join('');
  show('tour');
}

// ------------------------------------------------------------------ touch controls
const touch = $('touch');
let touchDir = null;
touch.querySelectorAll('[data-dir]').forEach((b) => {
  const [x, y] = b.dataset.dir.split(',').map(Number);
  b.addEventListener('pointerdown', () => {
    touch.querySelectorAll('[data-dir]').forEach((o) => o.classList.remove('on'));
    if (touchDir && touchDir.x === x && touchDir.y === y) { touchDir = null; } else { touchDir = { x, y }; b.classList.add('on'); }
    if (game) game.touchDir = touchDir;
  });
});
touch.querySelectorAll('[data-key]').forEach((b) => {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const code = b.dataset.key;
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Space' ? ' ' : code }));
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code })), 80);
  });
});

// ------------------------------------------------------------------ boot
ensureWorld(false);
goMenu();
requestAnimationFrame(loop);
window.__debug = { get game() { return game; }, get match() { return match; }, THREE };

// dev helpers for automated playtesting (console only)
if (import.meta.env.DEV) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.__debug.quick = async (fmt = 'T20', mode = 'both', bat = true) => {
    const q = (s) => document.querySelector(s);
    openSetup('quick'); await sleep(50);
    $('opt-format').value = fmt; $('opt-mode').value = mode;
    $('btn-setup-next').click(); await sleep(50);
    if (!$('s-xi').classList.contains('hidden')) $('btn-xi-next').click();
    await sleep(50);
    if (!match.innings.length && !match.result) beginMatch(bat ? match.userSide : 1 - match.userSide);
  };
  window.__debug.run = (maxSec = 1500, auto = true) => {
    game.autoplay = auto; settings.replays = false;
    let frames = 0;
    for (let i = 0; i < 60 * maxSec && game && game.state !== 'innbreak' && !match.result; i++) { game.update(1 / 60); frames++; }
    const inn = match.cur; const kinds = {}; let fours = 0; let sixes = 0;
    for (const b of Object.values(inn.batters)) { fours += b.fours; sixes += b.sixes; if (b.out) kinds[b.out.kind] = (kinds[b.out.kind] || 0) + 1; }
    return { state: game?.state, score: match.summaryLine(inn), fours, sixes, kinds, extras: inn.extras, secPerBall: (frames / 60 / (inn.balls || 1)).toFixed(1) };
  };
}
