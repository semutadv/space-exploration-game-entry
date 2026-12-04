[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![entry reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/semutadv/space-exploration-game-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARCHART — The Kestrel Survey of the Vesper Reach

An original 3D space exploration game, entered in make.fun's
["Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200) bounty.

The Vesper Reach is the last unmapped pocket of the Aurelion system: eight
worlds turning around a young star, and nobody has ever written down what
they are. You fly the survey ship **Kestrel**. Chart every world, fill the
discovery log, and mind your fuel — the ringed giant **Halo** is the only
gas station in the Reach.

## The eight worlds

| World | Kind | What the scanner finds |
| --- | --- | --- |
| Pyrrhos | lava | Rivers of basalt between black glass plains |
| Verdance | garden | Continent-spanning forests under a breathable sky |
| Ochre | desert | Dune seas and a canyon you could lose a fleet in |
| Pelagia | ocean | One endless ocean — something large moved under the swell |
| Halo | ringed giant | Scoop its upper clouds to refill the tanks |
| Frostmere | ice | Fissured ice over a dark, warm, hidden sea |
| Cindervale | volcanic | Ash fields, lava lakes and rich volcanic ore |
| Pale Anomaly | anomaly | It is not a planet. It was watching the scanner back. |

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server) and click to begin the survey.

- **W / S** — thrust and brake · **A / D** — turn · **SHIFT** — boost
- **E** — scan the world in range: hold position while the scan ring closes
- **Mouse drag** — orbit the camera · **wheel** — zoom

Scanning a world writes it into the **discovery log** and pays out **DATA**
and **ALLOYS**. Thrust burns **FUEL**; when the tanks run low, skim Halo —
passing close over the giant refills them. The HUD carries the resource
figures, a live system minimap (gold rings mark charted worlds, a white
ring marks your nearest uncharted target) and a nearest-world readout.
Chart all eight worlds to raise the **SYSTEM CHARTED** banner.

## How it is built

- `game/game.js` — the whole game in one file: a seeded procedural star
  system (canvas-painted planet surfaces — garden continents, gas bands
  with a storm spot, lava cracks, ice fissures), a low-poly ship built
  from primitives with an engine particle trail, keyboard/mouse flight,
  the scan-and-discover loop, fuel management, a synthesized WebAudio
  soundscape, the HUD/minimap instruments, and deterministic
  `?shot=1..4` screenshot modes used to take the pictures in
  `screenshots/` — real renders of the game itself.
- `game/index.html` / `game/style.css` — the page and the survey-console
  styling: resource bar, discovery log, minimap, scan prompt and banner.
- `game/vendor/three.min.js` — three.js r128, vendored.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the kit's
  `buildDossier` (`vendor/makefun-game.ts`, the kit's copy, unchanged).

No build step, no network requests at runtime: every texture is painted
on a canvas at load and every sound is synthesized in the browser.

## Checking the hand-in locally

With Node 22.18 or newer, from the repository root:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game`, `out/screenshots` and `out/dossier.json` exactly
as the grader produces them; a refusal prints the cap the input is past
and exits non-zero.

## License

MIT — see `LICENSE`.
