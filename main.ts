// main.ts — the entry program: publish game/ + screenshots/ to the output
// directory and write dossier.json there with the kit's buildDossier.
//
// The one rule this file never breaks: it writes ONLY into the output
// directory (MAKEFUN_OUTPUT_DIR, or /output on the grader). The repository
// is mounted read-only when graded, so nothing here ever writes into the
// entry's own folder. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function publish() {
  mkdirSync(out, { recursive: true });
  for (const dir of ['game', 'screenshots']) {
    cpSync(join(here, dir), join(out, dir), { recursive: true, dereference: false });
  }
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  return dossier.length;
}

try {
  const bytes = publish();
  console.log(`ok: published entry to ${out} (dossier.json ${bytes} bytes)`);
} catch (err) {
  console.error(`main.ts: failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
