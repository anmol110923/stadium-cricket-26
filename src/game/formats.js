export const FORMATS = {
  T20: { id: 'T20', name: 'T20', overs: 20, innings: 1, bpo: 6, maxBowlerOvers: 4, powerplay: 6, freeHit: true, kit: 'colour', ball: 'white' },
  T10: { id: 'T10', name: 'T10', overs: 10, innings: 1, bpo: 6, maxBowlerOvers: 2, powerplay: 3, freeHit: true, kit: 'colour', ball: 'white' },
  HUNDRED: { id: 'HUNDRED', name: '100-Ball', overs: 20, innings: 1, bpo: 5, maxBowlerOvers: 4, powerplay: 5, freeHit: true, kit: 'colour', ball: 'white' },
  ODI: { id: 'ODI', name: 'One Day (50 ov)', overs: 50, innings: 1, bpo: 6, maxBowlerOvers: 10, powerplay: 10, freeHit: true, kit: 'colour', ball: 'white' },
  TEST: { id: 'TEST', name: 'Test (5 days)', overs: null, innings: 2, bpo: 6, maxBowlerOvers: null, powerplay: 0, freeHit: false, kit: 'whites', ball: 'red', oversPerDay: 90, days: 5, followOn: 200 },
  TEST3: { id: 'TEST3', name: 'First-class (3 days)', overs: null, innings: 2, bpo: 6, maxBowlerOvers: null, powerplay: 0, freeHit: false, kit: 'whites', ball: 'red', oversPerDay: 90, days: 3, followOn: 150 },
  CUSTOM: { id: 'CUSTOM', name: 'Custom overs', overs: 5, innings: 1, bpo: 6, maxBowlerOvers: 1, powerplay: 1, freeHit: true, kit: 'colour', ball: 'white' },
};

export function makeFormat(id, customOvers) {
  const f = { ...FORMATS[id] };
  if (id === 'CUSTOM') {
    f.overs = Math.max(1, Math.min(50, customOvers || 5));
    f.maxBowlerOvers = Math.max(1, Math.ceil(f.overs / 5));
    f.powerplay = Math.max(1, Math.round(f.overs * 0.3));
    f.name = `${f.overs}-over match`;
  }
  return f;
}

export const SUPER_OVER = { id: 'SUPER', name: 'Super Over', overs: 1, innings: 1, bpo: 6, maxBowlerOvers: 1, powerplay: 0, freeHit: true, maxWkts: 2, kit: 'colour', ball: 'white' };
