[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARCHART — The Kestrel Survey of the Vesper Reach

An original 3D space exploration game built for the make.fun bounty
["Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

You are the pilot of the survey ship **Kestrel**, alone in the Vesper Reach
with one job: chart every world around the star **Aurelion**. Fly to a
planet, hold your scan, and log what you find. Each world pays out **DATA**
and **ALLOYS** and writes its own entry into your discovery log. Thrust
burns **FUEL** — skim the ringed giant **Halo** to scoop more. Chart all
eight sites and the Reach is yours.

## The eight worlds

| World | Kind | What the scan finds |
| --- | --- | --- |
| Cinder | Lava world | Basalt plains and rivers of fire |
| Verdance | Garden world | Breathable air, green continents |
| Pelagia | Ocean world | One endless ocean — and something moving beneath it |
| Ochre Dunes | Desert world | Buried riverbeds under red, iron-salted sand |
| Halo | Ringed giant | Banded clouds, an ancient ice ring, free fuel |
| Frostmere | Ice world | A frozen sea over a warm black ocean |
| Ember Rift | Volcanic world | Glowing tectonic rifts, rich angry crust |
| The Pale Anomaly | Anomaly | It reflects the scanner wrong, on purpose |

## How to play

Serve the `game/` folder with any static file server (or open it through
one) and load `game/index.html` in a desktop browser. No build step, no
network calls — every texture, sound and star is generated in code at
runtime.

- **W A S D / arrow keys** — thrust and turn
- **Shift** — boost (burns fuel faster)
- **E** — hold to scan a world in range; hold near Halo to scoop fuel
- **Mouse drag** — orbit the camera · **Mouse wheel** — zoom

The HUD keeps your DATA, ALLOYS and FUEL in view, the system map tracks
every orbit with your ship and your charted sites, and the discovery log
records each world as you chart it. Finish all eight for the
**SYSTEM CHARTED** banner.

## Flight notes

- **Fuel is the real clock.** Boost is fast and thirsty; coast on drift
  whenever a world is coming to you. An empty tank leaves you drifting,
  so keep Halo's orbit in reach until it is charted and scoopable.
- **Order matters a little.** The inner worlds are cheap to reach; save
  the Pale Anomaly for last — it is the farthest out, the best paid, and
  the survey only completes with all eight.
- **Watch the minimap.** Charted worlds gain a gold ring there, your
  scan target a white one, and the ship marker turns with your heading —
  it is the fastest way to plan the next leg.
- **The belt is scenery, not a shortcut.** The rocks between Ochre Dunes
  and Halo are dense; crossing them is safe, just slow to thread.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, `game.js`, and the
  vendored three.js build under `game/vendor/`
- `screenshots/` — four captures of the running game (cover first)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via the kit's `buildDossier`
- `vendor/makefun-game.ts` — the make.fun kit library (vendored, unmodified)

## Screenshots

The captures in `screenshots/` are deterministic scenes from the game's
own photo mode — load `game/index.html?shot=1` … `?shot=4` to see exactly
what was photographed: the wide survey view, a live scan of Verdance, the
fuel stop at Halo, and the completed survey at the Pale Anomaly.
