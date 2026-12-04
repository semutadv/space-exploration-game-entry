[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARCHART — The Kestrel Survey of the Vesper Reach

An original 3D space exploration game, built for the
[make.fun "Make the best space exploration game" bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

Eight worlds hang around the star **Aurelion**, and not one of them is on the
chart. You fly the survey ship **Kestrel**: cross the Vesper Reach, get in
range of each world, and scan it. Every scan writes a discovery into the ship's
log and pays out **DATA** and **ALLOYS**. Thrust drinks **FUEL** the whole
time — when the tanks run low, your only fuel stop is **Halo**, the ringed gas
giant, whose clouds you can skim to refill. Chart all eight worlds and the
system is yours: **SYSTEM CHARTED**.

## The worlds

| World | Kind | What the scan pays |
| --- | --- | --- |
| Cindervale | Lava world | Alloys from open metal veins |
| Verdance | Garden world | Rich survey data |
| Ochre Dunes | Desert world | Iron-rich alloys |
| Pelagia | Ocean world | Data — and something moves below |
| Halo | Ringed gas giant | Data, and a full tank of skimmed hydrogen |
| Frostmere | Ice world | Data from under the ice |
| Ember Rift | Volcanic world | Rich, angry alloys |
| The Pale Anomaly | Anomaly | The biggest data haul in the Reach |

## Flying a good survey

The Reach rewards a route, not a rush. The inner worlds are cheap to reach
and pay mostly ALLOYS; the rich DATA is out at Frostmere, Ember Rift and the
Pale Anomaly, a long burn from the star. Every burn drinks fuel, and Halo —
sitting between the asteroid belt and the outer dark — is the only place to
take on more. A captain who charts the inner system first, tops up at Halo,
and only then pushes outward finishes the survey. One who boosts straight
for the Anomaly comes home drifting on an empty tank, one world short.

## Controls

- **W / S** or **↑ / ↓** — thrust & brake
- **A / D** or **← / →** — turn
- **Shift** — boost (burns fuel faster)
- **E** — scan a world in range · skim Halo for fuel
- **Drag mouse** — swing the camera · **Wheel** — zoom

## Playing it

The game is plain static files — serve `game/` with any static HTTP server
and open `game/index.html` in desktop Chrome. No build step, no network
requests; three.js is vendored under `game/vendor/`, and every sound is
synthesised live with WebAudio.

Deterministic screenshot scenes are staged with `game/index.html?shot=1..4`
(a wide system view, a scan in range of Verdance, the Halo fuel stop, and the
completed survey) — the same seed renders the same scene on every load, which
is how the screenshots in `screenshots/` were taken.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the kit library.
- `game/index.html` — the page and the HUD (resources, system map, log).
- `game/game.js` — the whole game: system, ship, flight, scanning, sound.
- `game/style.css` — the survey-console styling.
- `game/vendor/three.min.js` — three.js r128, vendored.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `screenshots/` — four real renders of the game, cover first.

## License

MIT — see `LICENSE`.
