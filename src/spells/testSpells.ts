import { readFileSync } from 'node:fs';
import { entryIdPrefix, type SpellEntry } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { packFilePath, testExtrasPack } from '@/domain/testPacks';

function srdSpells(): SpellEntry[] {
  const result = parsePack(readFileSync(packFilePath('srd-5.1'), 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  return result.pack.entries.spells;
}

type MadeUpSpell = Pick<SpellEntry, 'level' | 'school' | 'castingTime' | 'range'> & Partial<Pick<SpellEntry, 'attack' | 'save' | 'damage' | 'conditions' | 'heal'>>;

function madeUp(slug: string, name: string, data: MadeUpSpell): SpellEntry {
  return {
    id: `${entryIdPrefix('test-spells', 'spell')}${slug}`,
    name,
    edition: '2014',
    source: { book: 'Test Book', page: null },
    facts: [],
    text: [{ kind: 'paragraph', lead: null, text: `${name} does what tests need.` }],
    rule: null,
    effects: [],
    duration: 'Instantaneous',
    components: { verbal: true, somatic: true, material: null },
    concentration: false,
    ritual: false,
    classes: [],
    ...data,
  };
}

// Made-up spells for shapes the SRD lacks: six types in one roll, two rolls and a condition, untyped damage on a save,
// an attack roll that grows with a save roll that doesn't, damage with fixed temporary HP.
const MADE_UP_SPELLS: SpellEntry[] = [
  madeUp('prism-shards', 'Prism Shards', {
    level: 2,
    school: 'evocation',
    castingTime: '1 action',
    range: '60 feet',
    save: { ability: 'con', success: 'half' },
    damage: { rolls: [{ type: 'fire, cold, lightning, necrotic, radiant or force', atSlotLevel: { 2: '2d10', 3: '3d10' } }] },
  }),
  madeUp('rime-peal', 'Rime Peal', {
    level: 3,
    school: 'evocation',
    castingTime: '1 action',
    range: '150 feet',
    save: { ability: 'wis', success: 'half' },
    damage: {
      rolls: [
        { type: 'cold', atSlotLevel: { 3: '3d6' } },
        { type: 'bludgeoning or thunder', atSlotLevel: { 3: '2d6' } },
      ],
    },
    conditions: ['deafened'],
  }),
  madeUp('hollow-echo', 'Hollow Echo', {
    level: 2,
    school: 'illusion',
    castingTime: '1 action',
    range: '120 feet',
    save: { ability: 'wis', success: 'half' },
    damage: { rolls: [{ type: 'damage', atSlotLevel: { 2: '2d10', 3: '3d10' } }] },
  }),
  madeUp('ashen-touch', 'Ashen Touch', {
    level: 2,
    school: 'necromancy',
    castingTime: '1 action',
    range: 'Touch',
    attack: 'melee',
    save: { ability: 'wis' },
    damage: {
      rolls: [
        { type: 'necrotic', atSlotLevel: { 2: '2d8', 3: '3d8' } },
        { type: 'psychic', atSlotLevel: { 2: '1d10' }, save: true },
      ],
    },
  }),
  madeUp('marrow-siphon', 'Marrow Siphon', {
    level: 1,
    school: 'necromancy',
    castingTime: '1 action',
    range: '30 feet',
    attack: 'ranged',
    damage: { rolls: [{ type: 'necrotic', atSlotLevel: { 1: '2d6', 2: '3d6' } }] },
    heal: { kind: 'temporary', atSlotLevel: { 1: '4', 2: '8' } },
  }),
];

export const TEST_SPELLS: readonly SpellEntry[] = [...srdSpells(), ...testExtrasPack().entries.spells, ...MADE_UP_SPELLS];

export function testSpell(name: string): SpellEntry {
  const found = TEST_SPELLS.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`No ${name} in the test spells.`);
  }
  return found;
}
