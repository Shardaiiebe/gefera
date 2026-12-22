import type { Effect } from '@/domain/effects';
import type { FeatureEntry, MagicItemEntry, PackFile } from '@/domain/pack';
import { testCreature } from '@/domain/testPacks';
import { ref, TEST_PACK_ID, testRulesPack } from './testLibrary';

const IN_RIPTIDE = 'tide-channel-divinity-riptide#riptide';

// The test rules with companions: a cleric's herd bond and its rules, a find familiar summons widened by a chain
// feature, a Wild Shape form, a cloak whose shadow holds in Riptide, a ring whose echo holds while a shield
// is worn, and the wolf they can be.
export function companionPack(): PackFile {
  const pack = testRulesPack();
  const featureTemplate = pack.entries.features.find((feature) => feature.id === ref('feature', 'spellcasting').entryId);
  const spellTemplate = pack.entries.spells.find((spell) => spell.id === ref('spell', 'guidance').entryId);
  const itemTemplate = pack.entries.magicItems.find((item) => item.id === ref('magic-item', 'ring-of-protection').entryId);
  if (featureTemplate === undefined || spellTemplate === undefined || itemTemplate === undefined) {
    throw new Error('The test rules hold the templates.');
  }
  const feature = (slug: string, name: string, owner: FeatureEntry['owner'], level: number, effects: Effect[]): FeatureEntry => ({
    ...featureTemplate,
    id: ref('feature', slug).entryId,
    name,
    owner,
    level,
    effects,
  });
  const item = (slug: string, name: string, attunement: boolean, effects: Effect[]): MagicItemEntry => ({
    ...itemTemplate,
    id: ref('magic-item', slug).entryId,
    name,
    attunement: { required: attunement, by: null },
    effects,
  });
  const cleric = { type: 'class', slug: 'cleric' } as const;
  const tide = { type: 'subclass', slug: 'tide' } as const;
  const duplicate: Effect = { kind: 'state', id: 'riptide', name: 'Riptide' };
  pack.entries.features = [
    ...pack.entries.features.map((entry) =>
      entry.id === ref('feature', 'tide-channel-divinity-riptide').entryId ? { ...entry, effects: [duplicate, ...entry.effects] } : entry,
    ),
    feature('herd-bond', 'Herd Bond', cleric, 1, [
      { kind: 'companion', id: 'companion', name: 'Herd Bond', role: 'companion', creatures: { types: ['beast'], maxChallenge: ['1/2'], maxSize: 'large' } },
      { kind: 'creatureRule', on: '#companion', rule: 'proficiencyBonus', to: ['armorClass', 'attacks', 'saves'] },
      { kind: 'creatureRule', on: '#companion', rule: 'minHitPoints', value: { kind: 'level', times: 3 } },
      { kind: 'creatureRule', on: '#companion', rule: 'magicalAttacks', from: 9 },
    ]),
    feature('wild-shape', 'Wild Shape', cleric, 2, [
      { kind: 'state', id: 'wild-shape', name: 'Wild Shape', pick: { id: 'form', of: { type: 'creature', creatures: { types: ['beast'], maxChallenge: ['1/4'] } } } },
      { kind: 'creatureRule', on: '#wild-shape', rule: 'noAttacks' },
    ]),
    feature('chain', 'Chain', cleric, 3, [
      { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'widen', creatures: { slugs: ['imp'] } },
      { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'reactionAttack' },
      { kind: 'creatureRule', on: 'nothing#here', rule: 'noAttacks' },
    ]),
    feature('grove', 'Grove', tide, 2, [
      { kind: 'creatureRule', on: 'wild-shape#wild-shape', rule: 'widen', creatures: { maxChallenge: ['1/2'] } },
      { kind: 'creatureRule', on: 'herd-bond#companion', rule: 'attacksPerAction', count: 2 },
    ]),
  ];
  pack.entries.spells = [
    ...pack.entries.spells,
    {
      ...spellTemplate,
      id: ref('spell', 'find-familiar').entryId,
      name: 'Find Familiar',
      level: 1,
      school: 'conjuration',
      classes: ['wizard', 'cleric'],
      summons: {
        id: 'familiar',
        role: 'familiar',
        creatures: { slugs: ['bat', 'cat', 'owl'] },
        rules: [{ rule: 'types', types: ['celestial', 'fey', 'fiend'] }, { rule: 'noAttacks' }],
      },
    },
  ];
  pack.entries.magicItems = [
    ...pack.entries.magicItems,
    item('shadow-cloak', 'Shadow cloak', false, [
      { kind: 'companion', id: 'shadow', name: 'Shadow', role: 'summon', creatures: { slugs: ['loose-shadow'] }, state: IN_RIPTIDE },
      { kind: 'companion', id: 'ghost', name: 'Ghost', role: 'summon', creatures: { slugs: ['ghost'] }, state: 'nothing#gone' },
    ]),
    item('echo-ring', 'Echo ring', true, [
      { kind: 'state', id: 'braced', name: 'Braced', when: 'shield' },
      { kind: 'companion', id: 'echo', name: 'Echo', role: 'summon', creatures: { slugs: ['wolf'] }, state: '#braced' },
    ]),
  ];
  pack.entries.creatures = [testCreature(TEST_PACK_ID)];
  return pack;
}
