import { readFileSync } from 'node:fs';
import type { Rules } from '@/creation/draftBuild';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, libraryEntriesOf, libraryRefOf, type EntryType, type LibraryRef, type PackFile } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { packFilePath, testExtrasPack } from '@/domain/testPacks';
import { TEST_FEATS_RULE_ID } from '@/rules/testLibrary';

function bundledFile(id: string): PackFile {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return result.pack;
}

// The bundled SRD and the made-up test-extras pack.
export function coreRules(): Rules {
  const entries = [...libraryEntriesOf(bundledFile('srd-5.1')), ...libraryEntriesOf(testExtrasPack())];
  return { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]) };
}

export function refIn(rules: Rules, type: EntryType, slug: string): LibraryRef {
  const entry = rules.library.bySlug(type, slug);
  if (entry === undefined) {
    throw new Error(`No ${type} ${slug} in the library.`);
  }
  return libraryRefOf(entry);
}
