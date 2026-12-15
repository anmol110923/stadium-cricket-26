# Stadium Cricket 26

An original 3D cricket game for the browser (Three.js + Vite). No downloads or assets:
the stadium, players and sounds are all generated in code.

**Play it:** https://game.meraipu.in · https://stadium-cricket-26.vercel.app · https://anmol110923.github.io/stadium-cricket-26/

## Run it
```bash
npm install
npm run dev        # open the printed localhost URL
npm run build      # production build in dist/
```

## Features
- **Formats:** T20, T10, 100-ball, ODI (50 overs), Test (5 days), first-class (3 days), custom overs, Super Over on ties.
- **Teams:** India and every ICC full member, 8 associates, and all 10 **IPL 2026** squads (`src/data/squads.js`, easy to edit). Each international player is tagged with the formats they're currently picked for, so the auto Playing XI picks a Test side for Tests and a T20I side for T20s.
- **Modes:** Quick match, IPL 2026 season (league + playoffs), World Cup (T20/ODI groups + knockouts), bilateral Test/ODI/T20 series. Tournaments auto-save.
- **Play mode / autoplay:**
  - *Bat & Bowl*: full control.
  - *Bat only*: your bowling innings is calculated instantly.
  - *Bowl only*: your batting innings is calculated instantly.
  - *Watch*: AI vs AI in 3D.
  - *Instant result*: the whole match is calculated.
  - In a match, press `Z` to let the AI take over (or hand control back), or use the pause menu to simulate the over, the innings or the rest of the match.
- **Batting:** 8-way shot direction, ground/loft/defend/leave, charge the spinner, timing feedback (early/late changes the direction), shot-to-ball suitability, edges, manual or auto running.
- **Bowling:** pace (seam, in/outswing, yorker, bouncer, slower ball, cutters) and spin (off-break, leg-break, doosra, googly, top-spinner, flipper, arm ball, carrom ball), aiming marker, run-up release meter, no-balls, over/around the wicket, field presets.
- **Rules:** bowled, caught, LBW with DRS ball-tracking, run out, stumped, wides, no-balls and free hits, powerplays, bowler quotas, follow-on, declarations, NRR.
- **Presentation:** broadcast and spidercam cameras, replays, live scorebug, full scorecards, commentary, crowd reactions.

See **Controls** in the main menu for every key. Plays on touch screens too.

## Squad sources
Rosters were refreshed on 15 Dec 2026:
- **International:** each team's "Current squad" table on Wikipedia (players who have played or been named in the past year, with Test/ODI/T20I tags). Some associate-nation tables were last updated earlier in 2025–26. South Africa's table only covers the current white-ball series, so their rested regulars were kept.
- **IPL:** the IPL 2026 season squads (retentions + Dec 2025 auction) from Wikipedia's *List of 2026 Indian Premier League personnel changes*. The IPL 2027 auction is on 16 Dec 2026, after this update.
- Ratings are game estimates, not real statistics.

## Deploy
- **Vercel:** the repo is connected to the Vercel project `stadium-cricket-26`, so every push to `main` redeploys (custom domain `game.meraipu.in`). Manual deploy: `npx vercel --prod`.
- **GitHub Pages:** `.github/workflows/pages.yml` builds and deploys on every push to `main`.
