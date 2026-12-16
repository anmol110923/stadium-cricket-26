import { oversText } from '../game/match.js';
import { STYLE_NAMES } from '../data/squads.js';

const $ = (id) => document.getElementById(id);
const sur = (n) => { const s = n.split(' '); return s.length > 1 ? s.slice(1).join(' ') : n; };

export class Hud {
  constructor() {
    this.root = $('hud');
    this.flashTimer = null;
  }

  show() { this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); this.closeOverlays(); }

  // Score bug: scoreView() turns the match into plain data, renderScore() draws it (also used for a remote player's screen).
  update(m) { const v = scoreView(m); if (v) this.renderScore(v); return v; }

  renderScore(v) {
    $('sb-team').textContent = v.team;
    $('sb-team').style.background = safeColor(v.color);
    $('sb-team').style.color = contrast(safeColor(v.color));
    $('sb-score').textContent = v.score;
    $('sb-overs').textContent = v.overs;
    $('sb-info').textContent = v.info;
    $('sb-tags').innerHTML = v.tags.map(([cls, t]) => `<span class="tag ${esc(cls)}">${esc(t)}</span>`).join('');
    $('sb-batters').innerHTML = v.batters.map((b) => `<div class="brow ${b.on ? 'on' : ''}"><span>${b.on ? '▸ ' : ''}${esc(b.name)}</span><b>${+b.runs}</b><i>(${+b.balls})</i></div>`).join('');
    $('sb-bowler').innerHTML = v.bowler.name
      ? `<span>${esc(v.bowler.name)}</span><b>${esc(v.bowler.fig)}</b><i>(${esc(v.bowler.overs)})</i>`
      : `<span>${esc(v.bowler.text)}</span>`;
    $('sb-over').innerHTML = v.over.map((s) => `<span class="bl ${s === 'W' ? 'w' : s === '4' ? 'f' : s === '6' ? 's' : s.includes('wd') || s.includes('nb') ? 'x' : ''}">${esc(s)}</span>`).join('');
    $('sb-part').textContent = v.part;
  }

  // Which controls to show on touch screens: 'bat' | 'bowl' | 'watch'
  role(role, { spin = false, manual = false } = {}) {
    this.root.classList.remove('r-bat', 'r-bowl', 'r-watch');
    this.root.classList.add(`r-${role}`);
    this.root.classList.toggle('spin', spin);
    this.root.classList.toggle('manual', manual);
  }

  flash(text, cls = 'info', dur = 1.2) {
    const el = $('flash');
    el.textContent = text;
    el.className = `flash show ${cls}`;
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => { el.className = 'flash'; }, dur * 1000);
  }

  timing(text) {
    const el = $('timing');
    el.textContent = text;
    el.classList.toggle('show', !!text);
    if (text) { clearTimeout(this.tt); this.tt = setTimeout(() => el.classList.remove('show'), 1600); }
  }

  speed(kmh, name) {
    const el = $('speed');
    el.innerHTML = `<b>${(+kmh).toFixed(1)}</b> km/h<br><span>${esc(name)}</span>`;
    el.classList.add('show');
    clearTimeout(this.st); this.st = setTimeout(() => el.classList.remove('show'), 2600);
  }

  meter(visible, v = 0, locked = false) {
    const el = $('meter');
    if (!el) return;
    el.classList.toggle('show', visible);
    if (!visible) return;
    $('meter-needle').style.left = `${Math.min(100, v * 100)}%`;
    el.classList.toggle('locked', locked);
  }

  deliveries(list, sel) {
    const el = $('deliveries');
    if (!list) { el.classList.remove('show'); return; }
    el.innerHTML = list.map((d, i) => `<div class="del ${i === sel ? 'on' : ''}" data-i="${i}"><kbd>${i + 1}</kbd>${esc(d.name)}</div>`).join('');
    el.classList.add('show');
    el.querySelectorAll('.del').forEach((n) => n.addEventListener('click', () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: String(+n.dataset.i + 1), code: `Digit${+n.dataset.i + 1}` }));
    }));
  }

  hint(html) { $('hint').innerHTML = html; }

  commentary(text) {
    const el = $('commentary');
    el.textContent = text;
    el.classList.add('show');
  }

  setAutoplay(on) { $('btn-auto').classList.toggle('on', on); $('btn-auto').textContent = on ? 'AUTOPLAY: ON' : 'AUTOPLAY'; }

  wicket(m, w) { const v = wicketView(m, w); if (v) this.renderWicket(v); return v; }

  renderWicket(v) {
    const el = $('wicket-card');
    el.innerHTML = `<div class="wn">${esc(v.name)}</div><div class="wd">${esc(v.desc)}</div><div class="ws"><b>${+v.runs}</b> (${+v.balls}) · 4s ${+v.fours} · 6s ${+v.sixes}</div>`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3200);
  }

  overSummary(inn) {
    if (!inn.lastOver) return;
    this.commentary(`End of over: ${inn.lastOver.join(' ')}`);
  }

  bowlerSelect(list, fmt, cb) {
    const el = $('bowler-select');
    el.innerHTML = '<h3>Choose bowler</h3>' + list.map(({ p, ok, fig, figs }) => {
      figs ??= fig ? `${oversText(fig.balls, fmt.bpo)}-${fig.maidens}-${fig.runs}-${fig.wkts}` : '0-0-0-0';
      return `<button class="bsel" ${ok ? '' : 'disabled'} data-id="${esc(p.id)}"><span>${esc(p.name)}</span><i>${STYLE_NAMES[p.style] || ''}</i><b>${esc(figs)}</b><em>${+p.bowl}</em></button>`;
    }).join('');
    el.classList.add('show');
    el.querySelectorAll('.bsel').forEach((b) => b.addEventListener('click', () => {
      el.classList.remove('show');
      cb(b.dataset.id);
    }));
  }

  review(given, left, cb) {
    const el = $('review');
    el.innerHTML = `<div class="rt">${given ? 'Given OUT' : 'NOT OUT'} — review? <small>(${+left} left)</small></div><button id="rv-yes">Review (Y)</button><button id="rv-no">Accept (N)</button><div class="rbar"><i></i></div>`;
    el.classList.add('show');
    let done = false;
    const finish = (yes) => { if (done) return; done = true; el.classList.remove('show'); window.removeEventListener('keydown', key); clearTimeout(tm); cb(yes); };
    const key = (e) => { if (e.code === 'KeyY') finish(true); if (e.code === 'KeyN') finish(false); };
    window.addEventListener('keydown', key);
    $('rv-yes').onclick = () => finish(true);
    $('rv-no').onclick = () => finish(false);
    const tm = setTimeout(() => finish(false), 6000);
  }

  tracking(chk, out, given, team) {
    const el = $('tracking');
    const cls = (v, good) => (v === good ? 'red' : v === "Umpire's call" ? 'amber' : 'green');
    el.innerHTML = `<h3>DRS — ${esc(team)} review</h3>
      <div class="trow"><span>Pitching</span><b class="${chk.pitching === 'Outside leg' ? 'green' : 'red'}">${esc(chk.pitching)}</b></div>
      <div class="trow"><span>Impact</span><b class="${chk.impactTxt === 'In line' ? 'red' : 'green'}">${esc(chk.impactTxt)}</b></div>
      <div class="trow"><span>Wickets</span><b class="${cls(chk.wickets, 'Hitting')}">${esc(chk.wickets)}</b></div>
      <div class="tres ${out ? 'red' : 'green'}">${out ? 'OUT' : 'NOT OUT'}${given !== out ? ' — decision overturned' : ''}</div>`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3300);
  }

  replay(on) { $('replay-tag').classList.toggle('show', on); $('btn-skip').classList.toggle('show', on); }

  closeOverlays() {
    for (const id of ['bowler-select', 'review', 'tracking', 'deliveries', 'meter']) $(id).classList.remove('show');
  }
}

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#1f6feb');

export function scoreView(m) {
  const inn = m.cur;
  if (!inn) return null;
  const bat = m.teams[inn.bat]; const bowl = m.teams[inn.bowl];
  const bpo = m.fmt.bpo;
  let info = `CRR ${m.runRate().toFixed(2)}`;
  const rr = m.requiredRate();
  if (inn.target != null) {
    const need = inn.target - inn.runs;
    info = inn.maxBalls ? `Need ${need} off ${inn.maxBalls - inn.balls} · RRR ${rr != null ? rr.toFixed(2) : '-'}` : `Need ${need} to win`;
  } else if (m.format.innings === 2 && m.innings.filter((i) => !i.superOver).length > 1) {
    const lead = m.totals(inn.bat) - m.totals(inn.bowl);
    info = lead >= 0 ? `Lead by ${lead}` : `Trail by ${-lead}`;
  }
  if (inn.superOver) info = `SUPER OVER · ${info}`;
  const tags = [];
  if (inn.freeHit) tags.push(['fh', 'FREE HIT']);
  if (m.isPowerplay()) tags.push(['pp', 'POWERPLAY']);
  if (m.format.innings === 2) tags.push(['', `DAY ${Math.min(m.format.days, Math.floor(m.totalOversBowledInMatch() / m.format.oversPerDay) + 1)}`]);
  tags.push(['', `DRS ${inn.reviews}`]);
  const batters = [];
  for (const [id, on] of [[inn.striker, true], [inn.nonStriker, false]]) {
    const p = m.player(inn.bat, id); const b = inn.batters[id];
    if (p && b) batters.push({ name: p.name, runs: b.runs, balls: b.balls, on });
  }
  let bowler = { text: `${bowl.short} bowling` };
  if (inn.currentBowler) {
    const p = m.player(inn.bowl, inn.currentBowler); const b = inn.bowlers[p.id];
    bowler = { name: p.name, fig: `${b.wkts}-${b.runs}`, overs: oversText(b.balls, bpo) };
  }
  return {
    team: bat.short, color: bat.colors[0], score: `${inn.runs}-${inn.wkts}${inn.declared ? 'd' : ''}`,
    overs: `${oversText(inn.balls, bpo)}${inn.maxBalls ? ` / ${inn.maxBalls / bpo}` : ''} ov`,
    info, tags, batters, bowler, over: [...(inn.overLog || [])], part: `P'ship ${inn.partnership.runs} (${inn.partnership.balls})`,
  };
}

export function wicketView(m, w) {
  const inn = m.cur;
  const p = m.player(inn.bat, w.id); const b = inn.batters[w.id];
  if (!p || !b) return null;
  return { name: p.name, desc: w.desc, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes };
}

// Allow-list sanitiser for HTML that arrives from the other player (scorecards, hints).
const OK_TAGS = new Set(['DIV', 'SPAN', 'B', 'I', 'SMALL', 'TABLE', 'TBODY', 'THEAD', 'TR', 'TD', 'TH', 'H3', 'H4', 'P', 'EM', 'KBD', 'STRONG', 'BR']);
export function safeHTML(html) {
  const doc = new DOMParser().parseFromString(`<div>${String(html)}</div>`, 'text/html');
  const walk = (el) => {
    for (const c of [...el.children]) {
      if (!OK_TAGS.has(c.tagName)) { c.remove(); continue; }
      for (const a of [...c.attributes]) {
        if (a.name === 'class' || a.name === 'colspan') continue;
        if (a.name === 'style' && /^border-color:#[0-9a-f]{6}$/i.test(a.value.replace(/\s/g, ''))) continue;
        c.removeAttribute(a.name);
      }
      walk(c);
    }
  };
  const root = doc.body.firstChild;
  walk(root);
  return root.innerHTML;
}

export function contrast(hex) {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16); const g = parseInt(c.slice(2, 4), 16); const b = parseInt(c.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
}

export function scorecardHTML(m) {
  let html = '';
  for (const inn of m.innings) {
    const bat = m.teams[inn.bat];
    const bpo = inn.superOver ? 6 : m.format.bpo;
    html += `<div class="card"><h3 style="border-color:${bat.colors[0]}">${bat.name} ${inn.superOver ? '— Super Over' : inn.num > 2 ? '— 2nd innings' : ''}<span>${inn.runs}/${inn.wkts}${inn.declared ? 'd' : ''} (${oversText(inn.balls, bpo)} ov)</span></h3>`;
    html += '<table><tr><th>Batter</th><th></th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>';
    for (const id of inn.batOrder) {
      const b = inn.batters[id];
      const p = m.player(inn.bat, id);
      if (!b) continue;
      html += `<tr><td>${p.name}${p.keeper ? ' †' : ''}</td><td class="dsc">${b.out ? b.out.desc : 'not out'}</td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '-'}</td></tr>`;
    }
    const ex = inn.extras;
    html += `<tr class="ex"><td>Extras</td><td class="dsc">wd ${ex.wd}, nb ${ex.nb}, b ${ex.b}, lb ${ex.lb}</td><td><b>${ex.wd + ex.nb + ex.b + ex.lb}</b></td><td colspan="4"></td></tr></table>`;
    const yet = inn.batOrder.filter((id) => !inn.batters[id]).map((id) => sur(m.player(inn.bat, id).name));
    if (yet.length) html += `<p class="yet">Yet to bat: ${yet.join(', ')}</p>`;
    if (inn.fow.length) html += `<p class="yet">FoW: ${inn.fow.map((f) => `${f.runs}/${f.wkt} (${sur(m.player(inn.bat, f.id).name)}, ${f.over})`).join(', ')}</p>`;
    html += '<table><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr>';
    for (const id of inn.bowlerOrder) {
      const b = inn.bowlers[id]; const p = m.player(inn.bowl, id);
      html += `<tr><td>${p.name}</td><td>${oversText(b.balls, bpo)}</td><td>${b.maidens}</td><td>${b.runs}</td><td><b>${b.wkts}</b></td><td>${b.balls ? ((b.runs / b.balls) * 6).toFixed(2) : '-'}</td></tr>`;
    }
    html += '</table></div>';
  }
  return html;
}
