// Regenerates public/packs/srd-5.1.json from 5e-bits at SOURCE_COMMIT. See docs/build.md, "Regenerating the SRD pack".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { PackEntriesV1 } from '@/domain/pack';
import { buildPack } from './build.ts';
import { removedEntryIds } from './slugGuard.ts';
import { fetchSource } from './source.ts';

const OUTPUT = 'public/packs/srd-5.1.json';
const ALLOW_REMOVALS = process.argv.includes('--allow-removals');

const pack = buildPack(await fetchSource());

if (existsSync(OUTPUT)) {
  const previous = JSON.parse(readFileSync(OUTPUT, 'utf8')) as { entries: PackEntriesV1 };
  const removed = removedEntryIds(previous.entries, pack.entries);
  if (removed.length > 0 && !ALLOW_REMOVALS) {
    console.error(`Refusing to remove ${String(removed.length)} entries (pass --allow-removals to accept):`);
    console.error(removed.join('\n'));
    process.exit(1);
  }
}

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, `${JSON.stringify(pack, null, 2)}\n`);
const counts = Object.entries(pack.entries).map(
  ([key, list]: [string, readonly unknown[]]) => `${key} ${String(list.length)}`,
);
console.log(`Wrote ${OUTPUT}: ${counts.join(', ')}`);
