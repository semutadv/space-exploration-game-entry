// main.ts — the hand-in program for STARCHART: The Kestrel Survey of the Vesper Reach.
//
// Run by the make.fun grader on Node 22 with no network and a read-only
// repository: it copies the game and its screenshots into the output
// directory and writes the dossier the judge reads, using the kit's own
// buildDossier so the bytes match the gate's rebuild exactly.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The caps the dossier is built under: how much source text the judge's
// copy carries, how many screenshots and how large each may be, and the
// size limits the game tree itself must stay inside.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The repository root is the directory this file sits in, wherever the
// grader mounted it; the output directory is /output there, or the
// directory MAKEFUN_OUTPUT_DIR names when run by hand.
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The kit's library reports a refusal as a single DossierError naming the
// cap the input is past. Spell the refusal out on stderr — the cap and the
// message — so a failed hand-in says what to fix, and mark the run failed
// without throwing over the grader's own reporting.
function reportRefusal(err: DossierError): void {
  const cap = err.limit === null ? 'input' : err.limit;
  console.error(`dossier refused [${cap}]: ${err.message}`);
}

function handIn(): void {
  // The output directory is a mount point in the grader: create it if it
  // is missing, but never delete it or anything already inside it.
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  // A one-line receipt on stdout: what was handed in and how large the
  // dossier came out, so a local run is easy to eyeball before entering.
  console.log(`STARCHART hand-in complete: game/ + screenshots/ copied, dossier.json ${dossier.byteLength} bytes.`);
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    reportRefusal(err);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
