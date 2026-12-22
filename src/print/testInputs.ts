import type { Character } from '@/domain/character';
import { newCharacter } from '@/domain/character';
import { newItem, type Item } from '@/domain/inventory';
import { newNote } from '@/domain/note';
import { SRD_PACK_ID, type EntryType } from '@/domain/pack';
import { emptyPlayFields } from '@/domain/play';
import { TEST_EXTRAS_PACK_ID } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { testItem, testName, veylan, veylanCoreBuild, veylanItems } from '@/rules/testLibrary';
import type { PrintInput } from './printInput';

const t = i18n.t;

const rules = coreRules();
const { library } = rules;
const refOf = (type: EntryType, slug: string) => refIn(rules, type, slug);
export const idOf = (type: EntryType, slug: string) => refOf(type, slug).entryId;

// Veylan at level 4 on the bundled SRD and the made-up test-extras pack, as derive.veylan.test.ts builds him.
const build = veylanCoreBuild(library);

const inBackpack = { holder: { kind: 'container', id: 'item-backpack' } } as const;
const gloamCloak: Item = {
  ...newItem({
    id: 'item-shadow',
    campaignId: 'k1',
    holder: { kind: 'character', id: 'veylan' },
    fields: {
      name: testName('Gloam Cloak'),
      quantity: 1,
      weightHundredths: 0,
      value: { amount: 0, coin: 'gp' },
      notes: 'Once a day, advantage on a lie.',
      needsAttunement: true,
      isContainer: false,
      contentsWeightless: false,
    },
    libraryRef: null,
    now: 2,
  }),
  attuned: true,
};
const items: Item[] = [
  ...veylanItems(library),
  testItem(library, 'backpack', 'veylan', false, { createdAt: 2 }),
  testItem(library, 'bedroll', 'veylan', false, { ...inBackpack, createdAt: 3 }),
  testItem(library, 'tinderbox', 'veylan', false, { ...inBackpack, createdAt: 4 }),
  gloamCloak,
];
const playing: Character = {
  ...materialize({ ...veylan(), build, coins: { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 } }, library, items),
  details: { ...veylan().details, alignment: 'Chaotic good', ideals: 'Fair shares. Every hand on the crew gets a cut.' },
};
// Play values in use, which the printed sheet leaves blank.
const character: Character = {
  ...playing,
  hitPoints: { current: 12, max: playing.hitPoints.max, temporary: 5 },
  spellSlots: playing.spellSlots.map((slot) => ({ ...slot, used: Math.min(1, slot.max) })),
  hitDice: { ...playing.hitDice, d8: { max: 4, used: 2 } },
  resources: playing.resources.map((resource) => ({ ...resource, used: resource.max })),
  deathSaves: { successes: 1, failures: 2 },
  spells: playing.spells.map((spell) => (spell.name === 'Brine Spark' ? { ...spell, notes: 'Salt in the eyes.\nSave: Constitution.' } : spell)),
  spellSets: [
    {
      id: 'set-1',
      name: 'Harbour fight',
      spellIds: ['gone', ...['Web', 'Entangle'].flatMap((name) => playing.spells.find((spell) => spell.name === name)?.id ?? [])],
    },
  ],
};
const sheet = derive({ ...character, build }, library, items);
const note = newNote({ id: 'n1', campaignId: 'k1', about: { kind: 'character', id: 'veylan' }, title: 'Contact', text: 'Ask for Bren at the east quay.', now: 5 });
const packs = [
  { id: SRD_PACK_ID, name: 'SRD 5.1' },
  { id: TEST_EXTRAS_PACK_ID, name: 'Test extras' },
];
export const veylanInput: PrintInput = { character, items, notes: [note], companions: [], sheet, library, packs, levelling: 'xp', t };

export function manual(): Character {
  const base = newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 });
  const slots = emptyPlayFields().spellSlots.map((slot, index) => (index === 0 ? { max: 2, used: 1 } : slot));
  return {
    ...base,
    race: 'Hill dwarf',
    classes: [
      { name: 'Fighter', level: 3 },
      { name: '', level: 1 },
    ],
    abilityScores: { str: 16, dex: 12, con: 15, int: 8, wis: 13, cha: 10 },
    saveProficiencies: { ...base.saveProficiencies, str: true, con: true },
    skills: { ...base.skills, athletics: 'expertise', perception: 'proficient' },
    hitPoints: { current: 3, max: 34, temporary: 2 },
    armorClass: 18,
    speed: 25,
    proficiencies: { tools: [{ name: "Smith's tools", proficiency: 'proficient', ability: null }], languages: ['Common', 'Dwarvish'], armor: [], weapons: ['Martial weapons'] },
    spellSlots: slots,
    hitDice: { ...base.hitDice, d10: { max: 3, used: 3 }, d8: { max: 1, used: 0 } },
    resources: [
      { id: 'r1', name: 'Second Wind', max: 1, used: 1, pool: false, recovery: { on: 'shortRest', amount: { kind: 'all' } }, source: null },
    ],
    spells: [
      { id: 's1', name: 'Shield', level: 1, prepared: false, alwaysPrepared: false, concentration: false, ritual: false, notes: '', libraryRef: null, source: null, countsFor: null },
    ],
    details: { ...base.details, backstory: 'Born under the hill.\n\nLeft at twenty.' },
  };
}

export function manualInput(character: Character, patch: Partial<PrintInput> = {}): PrintInput {
  return { character, items: [], notes: [], companions: [], sheet: null, library: null, packs: [], levelling: 'milestone', t, ...patch };
}
