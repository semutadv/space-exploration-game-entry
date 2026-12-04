// STARCHART — entry hand-in for the make.fun space exploration bounty.
//
// Copies the static game (game/) and its screenshots (screenshots/) into the
// output directory and writes dossier.json there with the kit's
// buildDossier, exactly as the bounty contract requires. The output
// directory is a mount point in the grader: it is never deleted, only
// written into.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Human-readable list of every reason the dossier refused this entry. */
function refusalReport(dir: string, sub: string, err: DossierError): string {
  const lines = [`dossier refused for ${join(dir, sub)}: ${err.message}`];
  if (err.limit) lines.push(`cap exceeded: ${err.limit}`);
  try {
    const walk = (d: string, prefix: string) => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        const rel = prefix ? `${prefix}/${name}` : name;
        const st = statSync(p);
        if (st.isDirectory()) walk(p, rel);
        else if (st.size > caps.screenshots.max_bytes && prefix === 'screenshots') {
          lines.push(`screenshot too large: ${rel} is ${st.size} bytes (cap ${caps.screenshots.max_bytes})`);
        }
      }
    };
    walk(dir, '');
  } catch {
    // The refusal itself is the report; a failed inventory adds nothing.
  }
  return lines.join('\n');
}

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`starchart: dossier written (${dossier.byteLength} bytes) to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(refusalReport(out, 'game', err));
    process.exitCode = 1;
  } else {
    throw err;
  }
}
