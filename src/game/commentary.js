const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sur = (p) => { const s = p.name.split(' '); return s.length > 1 ? s.slice(1).join(' ') : p.name; };

function region(angle) {
  if (angle == null) return 'the off side';
  const a = angle;
  if (a > 150) return 'third man';
  if (a > 115) return 'gully';
  if (a > 80) return 'point';
  if (a > 50) return 'cover';
  if (a > 25) return 'extra cover';
  if (a > 8) return 'mid-off';
  if (a > -8) return 'straight down the ground';
  if (a > -30) return 'mid-on';
  if (a > -70) return 'midwicket';
  if (a > -110) return 'square leg';
  if (a > -150) return 'backward square';
  return 'fine leg';
}

export function commentaryFor(o, ev, { batter, bowler, shot, shotType, del }) {
  const b = sur(batter); const w = sur(bowler);
  const where = region(shot?.angleRel);
  const pre = `${w} to ${b}: `;
  const delTxt = del ? `${del.d.name.toLowerCase()} at ${del.kmh.toFixed(0)} km/h` : '';
  if (ev.wicket) {
    const k = o.wicket?.kind;
    if (k === 'bowled') return pre + pick([`OUT! Bowled him! The ${delTxt} crashes into the stumps.`, 'OUT! Timber! Through the gate and the stumps are a mess.']);
    if (k === 'lbw') return pre + pick(['OUT! Trapped in front, the finger goes up.', 'OUT! Plumb LBW — that was hitting.']);
    if (k === 'caught') return pre + (o.wicket.keeper ? 'OUT! Feather edge and the keeper takes it cleanly.' : `OUT! Picks out ${o.wicket.fielderName} at ${where}.`);
    if (k === 'stumped') return pre + 'OUT! Down the track, beaten, and stumped in a flash!';
    if (k === 'runout') return pre + `OUT! Run out — a terrible mix-up and ${o.wicket.fielderName} does the rest.`;
    return pre + 'OUT!';
  }
  if (o.extra === 'wd') return pre + 'Wide, strays too far from the batter.';
  if (o.boundary === 6) return pre + pick([`SIX! Launched over ${where}!`, `SIX! Into the stands at ${where}, massive hit!`, `SIX! ${b} clears the rope with ease.`]);
  if (o.boundary === 4) return pre + pick([`FOUR! Creamed through ${where}.`, `FOUR! Beautifully timed to ${where}, no one moves.`, `FOUR! Races away to the ${where} fence.`]);
  if (o.extra === 'nb') return pre + `No ball! ${o.runs ? `${o.runs} off the bat too.` : ''} Free hit coming${ev.matchEnd ? '' : '.'}`;
  if (o.runs === 1) return pre + pick([`worked to ${where} for a single.`, `pushed into the gap at ${where}, they take one.`]);
  if (o.runs === 2) return pre + `driven to ${where}, they come back for two.`;
  if (o.runs === 3) return pre + `well run! Three to ${where}.`;
  if (shot?.result === 'edge') return pre + 'edged! but it falls safely.';
  if (!shot) return pre + pick([`${delTxt}, beats the bat!`, `${delTxt}, left alone.`, `${delTxt}, dot ball.`]);
  if (shotType === 'defend') return pre + pick(['solidly defended.', 'dead bat, no run.', 'blocked back to the bowler.']);
  if (shot.result === 'hit') return pre + pick([`straight to the fielder at ${where}.`, `good stop at ${where}, no run.`, `hit hard but finds ${where}.`]);
  return pre + 'no run.';
}
