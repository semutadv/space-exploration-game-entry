// STARCHART — hand-in program for the make.fun space exploration bounty.
// Copies game/ and screenshots/ into the output directory and writes the
// dossier the judges read, using the kit's own library so the bytes match
// what the gate builds again from the same files.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The caps this entry holds itself to, exactly as the bounty states them.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// A refusal is reported, never hidden: when the dossier cannot be built the
// run says why on stderr and fails, instead of handing in something broken.
function refusalReport(dir: string, kind: string, capsObj: object, err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return JSON.stringify({ refused: true, dir, kind, caps: capsObj, error: message }, null, 2);
}

function main(): void {
  const root = dirname(fileURLToPath(import.meta.url));
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  // The output directory itself is never deleted or cleared: on the grader
  // it is a mount point, and removing it fails the whole run.
  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });

  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log('STARCHART hand-in written to ' + out + ' — dossier.json is ' + dossier.length + ' bytes.');
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(refusalReport(out, 'game', caps, err));
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
