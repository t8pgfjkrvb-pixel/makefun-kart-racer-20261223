# APEX ACORN GP: 8 Karts, 3 Laps, 8 Systems — Drift-Boost Tiers, Rubber-Band Items, AI Personalities, Best-Lap Ghost (500-Seed Sim: 100% Finish, 49.8s Avg Winning Time, 41 Overtakes/Race)

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/t8pgfjkrvb-pixel/makefun-kart-racer-20261223/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/t8pgfjkrvb-pixel/makefun-kart-racer-20261223/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Eight karts, three laps, one harbour circuit and a very smug acorn. **APEX
ACORN GP** is a complete top-down grand prix in a single static folder:
drift through the esses to charge a three-tier boost, grab item boxes whose
loot table favours whoever is losing, cut the S-bend through the cone-lined
**ACORN CUT**, and chase your own best lap as a translucent ghost. MIRA, the
pink ace, wins 59% of simulated races — she is the one to beat. No install,
no network, no assets: open `game/index.html` in a desktop browser and race.

![Cover: full Acorn Harbor circuit, 8-kart start grid, difficulty select](screenshots/1-cover-grid.jpg)
![Item battle: seeker in flight, peels down, shield up, drift sparks, boost flames](screenshots/2-item-battle.jpg)
![Lap 2 HUD: standings tower, minimap, ghost kart, sector delta, drift bar](screenshots/3-hud-lap2.jpg)
![Podium: top-3 steps, full classification, your race report card](screenshots/4-podium-report.jpg)

## How to play

| Input | Action |
|---|---|
| `W A S D` / arrows | Throttle, brake/reverse, steer |
| `Shift` or `Space` (hold, steering) | Drift — sparks charge SPARK → FLAME → NOVA; release to boost |
| `E` / `Enter` | Use held item |
| `1–3` or `←/→` on title | Difficulty: ROOKIE / CLUB / PRO |
| `P` | Pause |
| `M` | Mute synthesized sound |
| `R` | Restart race |

## 8 systems, all visible in one frame

1. **Drift-boost tiers** — hold drift while steering; spark colour climbs
   blue SPARK → orange FLAME → pink NOVA, release fires a longer boost
   (`driftBoost.js`, HUD charge bar with tier pips).
2. **Rubber-band item table** — 5 item-box rows; leaders draw Bubble Shields
   and Slip Peels, 8th place draws Seeker Sparks 58% of the time
   (`itemSystem.js`). Four original items: Turbo Tonic, Slip Peel,
   Seeker Spark (homing), Bubble Shield.
3. **Track hazards & shortcut** — chevron boost pads, mud patches on corner
   exits, grass that caps your speed, and the ACORN CUT slicing the esses
   (`trackLayout.js` surface model).
4. **AI personalities** — 7 named rivals with aggression / steadiness /
   item-love / drift-love parameters, personal racing lines, item-box
   hunting and gentle rubber-banding toward your pace (`aiDrivers.js`).
5. **Live standings + minimap** — position tower with gaps, big position
   readout, and a minimap tracking all 8 karts plus your ghost dot
   (`minimapHud.js`).
6. **Lap/sector timing + best-lap ghost** — sector splits with ± delta vs
   your best lap, and a translucent ghost kart replaying that lap's line
   (`lapTimer.js`).
7. **Synthesized sound** — WebAudio engine pitch tracking speed, drift
   screech, pickup/boost/hit effects, countdown beeps, finish jingle.
   Zero audio files (`soundSynth.js`).
8. **Podium + race report** — 3-step podium, full classification with
   finish times and best laps, and your report card: best lap, drifts,
   boosts, item hits, overtakes, top speed (`podiumReport.js`).

## Measured, not claimed

`node tests/sim.mjs` runs 500 full AI-vs-AI races through the exact
`stepRace` the browser uses (CLUB difficulty, dt=1/30):

- Races fully finished (all 8 karts): **500/500 (100%)**
- Average winning time **49.84s**, average best lap **17.07s**
- Average 1st-to-8th margin **12.70s**
- Per race: **41.4 overtakes**, 57.6 drifts, 40.0 items used, 14.6 item hits
- Winners: MIRA 294, ZARA 91, stand-in YOU 68, LULU 30, PIP 12, OTTO 4, KOBO 1

`node --test tests/logic.test.mjs` — 11 unit tests (drift tiers, item table,
surfaces, physics caps, grid, positions, lap counting, rubber band, ghost,
clock) all pass.

## Layout

- `game/index.html` — page shell; everything else is ES modules, no build.
- `game/src/trackLayout.js` — circuit spline, surfaces, pads/mud/shortcut, grid.
- `game/src/kartPhysics.js` — velocity/grip kart handling, collisions.
- `game/src/driftBoost.js` — drift charge tiers and boost conversion.
- `game/src/itemSystem.js` — item boxes, loot table, seekers and peels.
- `game/src/aiDrivers.js` — the 8-driver field and AI decisions.
- `game/src/raceDirector.js` — countdown, laps, positions, finish, results.
- `game/src/lapTimer.js` — clock formatting, sectors, ghost recorder.
- `game/src/trackRenderer.js` — top-down world and kart rendering.
- `game/src/minimapHud.js` — standings, minimap, item slot, drift bar.
- `game/src/podiumReport.js` — title screen, podium, classification, report.
- `game/src/soundSynth.js` — all audio, synthesized.
- `game/src/main.js` — boot, input, states, camera, `?shot=1..4` scenes.
- `tests/logic.test.mjs`, `tests/sim.mjs` — unit tests and the 500-seed sim.
- `main.ts` / `serve.ts` / `vendor/makefun-game.ts` — make.fun entry plumbing.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or just open game/index.html in a desktop browser — fully offline
```

Deterministic screenshot scenes: `?shot=1..4&seed=14` (see `shots.json`).

## License

MIT — see `LICENSE`. All names, art and sounds are original to this entry.
