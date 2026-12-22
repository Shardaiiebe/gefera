import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { packFilePath, TEST_EXTRAS_PACK_ID } from '@/domain/testPacks';
import { parsePack } from '../packSchema';
import { parseSpellLine, spellLineFormFrom } from './spellLineForm';

function spellsOf(id: string) {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return result.pack.entries.spells;
}

describe('the bundled spell lines in the editor', () => {
  for (const id of ['srd-5.1', TEST_EXTRAS_PACK_ID]) {
    it(`saves every ${id} spell line back unchanged`, () => {
      const lined = spellsOf(id).filter((spell) => [spell.attack, spell.save, spell.damage, spell.count, spell.conditions, spell.heal].some((field) => field !== undefined));
      expect(lined.length).toBeGreaterThan(0);
      for (const { level, attack, save, damage, count, conditions, heal } of lined) {
        const line = {
          ...(attack === undefined ? {} : { attack }),
          ...(save === undefined ? {} : { save }),
          ...(damage === undefined ? {} : { damage }),
          ...(count === undefined ? {} : { count }),
          ...(conditions === undefined ? {} : { conditions }),
          ...(heal === undefined ? {} : { heal }),
        };
        expect(parseSpellLine(spellLineFormFrom(line), level)).toEqual({ ok: true, line });
      }
    });
  }
});
