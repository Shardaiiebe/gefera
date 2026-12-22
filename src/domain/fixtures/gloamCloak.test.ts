import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coreRulesProblems } from '../packIntegrity';
import { parsePack } from '../packSchema';
import { TEST_EXTRAS_PACK_PATH } from '../testPacks';

const packFile = (path: string) => parsePack(readFileSync(path, 'utf8'));

describe('the "Gloam Cloak" fixture pack', () => {
  const result = packFile('src/domain/fixtures/gloam-cloak.pack.json');

  it('passes the pack schema as a format 4 pack with the cloak and its shadow', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.pack).toMatchObject({ id: 'gloam-cloak', formatVersion: 4 });
    const [cloak] = result.pack.entries.magicItems;
    expect(cloak).toMatchObject({ name: 'Gloam Cloak', attunement: { required: true } });
    expect(cloak?.effects.at(-1)).toEqual({
      kind: 'companion',
      id: 'shadow',
      name: 'Shadow',
      role: 'summon',
      creatures: { slugs: ['loose-shadow'] },
      state: 'tide-channel-divinity-riptide#riptide',
    });
    expect(result.pack.entries.creatures.map((creature) => creature.id)).toEqual(['gloam-cloak:creature:loose-shadow']);
    expect(result.pack.entries.creatures[0]).toMatchObject({
      source: { book: 'SRD 5.1', page: null },
      armorClass: { value: 12 },
      hitPoints: { average: 16 },
      speed: { walk: 40 },
      challenge: '1/2',
      senses: [{ sense: 'darkvision', range: 60 }],
    });
  });

  it('holds together with the SRD and the made-up Riptide it names', () => {
    const packs = [packFile('public/packs/srd-5.1.json'), packFile(TEST_EXTRAS_PACK_PATH), result].flatMap((each) => (each.ok ? [each.pack] : []));
    expect(packs).toHaveLength(3);
    expect(coreRulesProblems(packs)).toEqual([]);
  });
});
