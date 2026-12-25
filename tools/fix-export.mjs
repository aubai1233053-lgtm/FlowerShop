// On Windows, `next build` with `output: 'export'` stores prefetch data as __next.$d$lang/story/__PAGE__.txt,
// while the browser requests __next.$d$lang.story.__PAGE__.txt. This moves the files to the requested names.
// On other systems the files are already right and nothing happens.
import { existsSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

let moved = 0;
function lift(dir, target) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) lift(p, `${target}.${n}`);
    else { renameSync(p, `${target}.${n}`); moved++; }
  }
}
function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (!statSync(p).isDirectory()) continue;
    if (n.startsWith('__next.')) { lift(p, p); rmSync(p, { recursive: true }); } else walk(p);
  }
}
if (existsSync('out')) { walk('out'); if (moved) console.log(`Renamed ${moved} prefetch files.`); }
