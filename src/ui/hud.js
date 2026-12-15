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

  update(m) {
    const inn = m.cur;
    if (!inn) return;
    const bat = m.teams[inn.bat]; const bowl = m.teams[inn.bowl];
    const bpo = m.fmt.bpo;
    $('sb-team').textContent = bat.short;
    $('sb-team').style.background = bat.colors[0];
    $('sb-team').style.color = contrast(bat.colors[0]);
    $('sb-score').textContent = `${inn.runs}-${inn.wkts}${inn.declared ? 'd' : ''}`;
    $('sb-overs').textContent = `${oversText(inn.balls, bpo)}${inn.maxBalls ? ` / ${inn.maxBalls / bpo}` : ''} ov`;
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
    $('sb-info').textContent = info;
    const tags = [];
    if (inn.freeHit) tags.push('<span class="tag fh">FREE HIT</span>');
    if (m.isPowerplay()) tags.push('<span class="tag pp">POWERPLAY</span>');
    if (m.format.innings === 2) {
      const day = Math.min(m.format.days, Math.floor(m.totalOversBowledInMatch() / m.format.oversPerDay) + 1);
      tags.push(`<span class="tag">DAY ${day}</span>`);
    }
    tags.push(`<span class="tag">DRS ${inn.reviews}</span>`);
    $('sb-tags').innerHTML = tags.join('');
    const row = (id, star) => {
      const p = m.player(inn.bat, id); const b = inn.batters[id];
      if (!p || !b) return '';
      return `<div class="brow ${star ? 'on' : ''}"><span>${star ? '▸ ' : ''}${p.name}</span><b>${b.runs}</b><i>(${b.balls})</i></div>`;
    };
    $('sb-batters').innerHTML = row(inn.striker, true) + row(inn.nonStriker, false);
    if (inn.currentBowler) {
      const p = m.player(inn.bowl, inn.currentBowler); const b = inn.bowlers[p.id];
      $('sb-bowler').innerHTML = `<span>${p.name}</span><b>${b.wkts}-${b.runs}</b><i>(${oversText(b.balls, bpo)})</i>`;
    } else $('sb-bowler').innerHTML = `<span>${bowl.short} bowling</span>`;
    const last = inn.overLog.length ? inn.overLog : [];
    $('sb-over').innerHTML = last.map((s) => `<span class="bl ${s === 'W' ? 'w' : s === '4' ? 'f' : s === '6' ? 's' : s.includes('wd') || s.includes('nb') ? 'x' : ''}">${s}</span>`).join('');
    const p = inn.partnership;
    $('sb-part').textContent = `P'ship ${p.runs} (${p.balls})`;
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
    el.innerHTML = `<b>${kmh.toFixed(1)}</b> km/h<br><span>${name}</span>`;
    el.classList.add('show');
    clearTimeout(this.st); this.st = setTimeout(() => el.classList.remove('show'), 2600);
  }

  meter(visible, v = 0, locked = false) {
    const el = $('meter');
    el.classList.toggle('show', visible);
    if (!visible) return;
    $('meter-needle').style.left = `${Math.min(100, v * 100)}%`;
    el.classList.toggle('locked', locked);
  }

  deliveries(list, sel) {
    const el = $('deliveries');
    if (!list) { el.classList.remove('show'); return; }
    el.innerHTML = list.map((d, i) => `<div class="del ${i === sel ? 'on' : ''}" data-i="${i}"><kbd>${i + 1}</kbd>${d.name}</div>`).join('');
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

  wicket(m, w) {
    const inn = m.cur;
    const p = m.player(inn.bat, w.id); const b = inn.batters[w.id];
    if (!p || !b) return;
    const el = $('wicket-card');
    el.innerHTML = `<div class="wn">${p.name}</div><div class="wd">${w.desc}</div><div class="ws"><b>${b.runs}</b> (${b.balls}) · 4s ${b.fours} · 6s ${b.sixes}</div>`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3200);
  }

  overSummary(inn) {
    if (!inn.lastOver) return;
    this.commentary(`End of over: ${inn.lastOver.join(' ')}`);
  }

  bowlerSelect(list, fmt, cb) {
    const el = $('bowler-select');
    el.innerHTML = '<h3>Choose bowler</h3>' + list.map(({ p, ok, fig }) => {
      const figs = fig ? `${oversText(fig.balls, fmt.bpo)}-${fig.maidens}-${fig.runs}-${fig.wkts}` : '0-0-0-0';
      return `<button class="bsel" ${ok ? '' : 'disabled'} data-id="${p.id}"><span>${p.name}</span><i>${STYLE_NAMES[p.style] || ''}</i><b>${figs}</b><em>${p.bowl}</em></button>`;
    }).join('');
    el.classList.add('show');
    el.querySelectorAll('.bsel').forEach((b) => b.addEventListener('click', () => {
      el.classList.remove('show');
      cb(b.dataset.id);
    }));
  }

  review(given, left, cb) {
    const el = $('review');
    el.innerHTML = `<div class="rt">${given ? 'Given OUT' : 'NOT OUT'} — review? <small>(${left} left)</small></div><button id="rv-yes">Review (Y)</button><button id="rv-no">Accept (N)</button><div class="rbar"><i></i></div>`;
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
    el.innerHTML = `<h3>DRS — ${team} review</h3>
      <div class="trow"><span>Pitching</span><b class="${chk.pitching === 'Outside leg' ? 'green' : 'red'}">${chk.pitching}</b></div>
      <div class="trow"><span>Impact</span><b class="${chk.impactTxt === 'In line' ? 'red' : 'green'}">${chk.impactTxt}</b></div>
      <div class="trow"><span>Wickets</span><b class="${cls(chk.wickets, 'Hitting')}">${chk.wickets}</b></div>
      <div class="tres ${out ? 'red' : 'green'}">${out ? 'OUT' : 'NOT OUT'}${given !== out ? ' — decision overturned' : ''}</div>`;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3300);
  }

  replay(on) { $('replay-tag').classList.toggle('show', on); }

  closeOverlays() {
    for (const id of ['bowler-select', 'review', 'tracking', 'deliveries', 'meter']) $(id).classList.remove('show');
  }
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
