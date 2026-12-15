# Stadium Cricket 26 — Game Plan

An original 3D cricket game in the arcade-sim style (WCC-like depth of controls),
built for the browser with Three.js + Vite. No copied code, art, names or UI from
any existing game — only the genre and its familiar control ideas.

## Tech
- **Three.js** (WebGL) rendered at a capped pixel ratio, instanced crowd, one
  shadow-casting light, merged static geometry → 60 fps on laptops/phones.
- **Fixed-timestep ball physics** (gravity, drag, bounce, seam/swing/spin deviation).
- **Vite** dev server + production build. No external assets: all models are
  procedural, all sounds are synthesised with WebAudio.

## Data (src/data/squads.js)
- **International**: India + all 12 ICC Full Members (AUS, ENG, SA, NZ, PAK, SL,
  BAN, AFG, WI, ZIM, IRE) + associates (NED, SCO, NEP, USA, UAE, OMA, NAM, CAN).
- **IPL 2026**: all 10 franchises (post-Dec 2025 auction squads).
- Every player: name, role (BAT/WK/AR/BOWL), batting hand, bowling style
  (RF/RFM/RM/LF/LFM/LM/OB/LB/SLA/SLC), batting & bowling ratings.
- Squads live in one file so they are easy to update.

## Formats
T10 · T20 · ODI (50) · Test (2 innings each, follow-on, declarations) ·
The 100-style (100 balls) · Custom overs · Super Over on a tied limited-overs game.
Powerplay fielding restrictions, free hit after a no-ball in white-ball cricket.

## Modes
Quick Match · IPL 2026 Season (league + playoffs) · World Cup (groups + knockouts)
· Test Series. Other fixtures in a tournament are simulated; points table + NRR.

## Batting controls
| Key | Action |
| --- | --- |
| Arrow keys / WASD | Shot direction (8 zones: straight, off/cover, point, third man, fine leg, square leg, midwicket, long-on…) |
| Space / J | Ground shot (timed to the ball) |
| Shift / K | Lofted shot |
| S / L (with no direction) | Block / defend |
| Up / Down held at the shot | Front foot / back foot |
| E | Leave the ball |
| R | Run · Q / Esc cancel run · F advance down the pitch (spin) |
Timing (early / good / perfect / late) changes direction, power and edge risk.

## Bowling controls
- Pick bowler + delivery type: pace — normal, inswinger, outswinger, yorker,
  bouncer, slower ball, leg cutter, off cutter; spin — stock, arm ball, doosra /
  googly, top-spinner, flipper, carrom.
- Move the pitch marker (arrows/WASD or mouse) to set line & length.
- Run-up power meter: press Space in the green zone for accuracy & pace;
  off-zone → line drift, wide or no-ball.
- Over / around the wicket toggle, field presets (attacking / balanced / defensive).

## Dismissals & rules
Bowled, caught (incl. keeper/slip edges), LBW (ball-tracking check + DRS review),
run out, stumped, wides, no-balls, byes, boundaries, overthrows-lite.

## Presentation
Broadcast camera behind the bowler, ball-follow camera on shots, replay of the
last ball, live scorebug, full scorecard, commentary, fall of wickets, run rate,
required rate, crowd noise that reacts to fours, sixes and wickets.

## Milestones
1. Squads data  2. 3D stadium + players + physics  3. Batting & bowling  4. Match
engine & formats  5. Menus, tournaments, sound  6. Playtest & performance tuning
