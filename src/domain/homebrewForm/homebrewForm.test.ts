import { describe, expect, it } from 'vitest';
import { gearFormFrom } from '@/gear/gearForm';
import { blankCoinForm } from '../coinInput';
import { COIN_LIMITS } from '../coins';
import { homebrewPack } from '../homebrewExport';
import { ITEM_LIMITS } from '../inventory';
import { slugOf } from '../library';
import { ENTRY_KEYS, PACK_LIMITS, homebrewEntryId, libraryEntriesOf, type LibraryEntry } from '../pack';
import { FEATURE_LEVEL, homebrewEntrySchema, isStorableHomebrewEntry, parsePack, REQUIREMENT_LISTS_MAX } from '../packSchema';
import { homebrewItem, testPack } from '../testPacks';
import { blankClassForm } from './class';
import { blankCreatureForm } from './creature';
import { plainNumberForm as n } from './creatureNumberForm';
import { blankSubclassForm } from './subclass';
import {
  blankHomebrewForm,
  blankRequirementForm,
  firstHomebrewIssue,
  hasIssue,
  homebrewFormFrom,
  HOMEBREW_TYPES,
  isEditableHomebrew,
  isHomebrewType,
  ownerOptions,
  parseDescription,
  parseHomebrewForm,
  REQUIREMENT_FIELDS,
  requirementFilled,
  showsItemEffects,
  withoutHomebrewIssues,
  type BackgroundHomebrewForm,
  type ClassHomebrewForm,
  type EditableHomebrewEntry,
  type FeatHomebrewForm,
  type FeatureHomebrewForm,
  type HomebrewForm,
  type HomebrewFormResult,
  type ItemHomebrewForm,
  type LanguageHomebrewForm,
  type MagicItemHomebrewForm,
  type RaceHomebrewForm,
  type SpellHomebrewForm,
  type SubclassHomebrewForm,
  type SubraceHomebrewForm,
  type ToolHomebrewForm,
} from '.';
import { blankSpellLineForm, spellLineFormFrom } from './spellLineForm';
import { blankSummonsForm } from './summonsForm';

const PACK = 'homebrew-mine';
const SLUG = '0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b';

const stamp = (type: Parameters<typeof homebrewEntryId>[1]) => ({
  id: homebrewEntryId(PACK, type, SLUG),
  packId: PACK,
  createdAt: 100,
  updatedAt: 200,
});

function spellForm(patch: Partial<SpellHomebrewForm> = {}): SpellHomebrewForm {
  return {
    type: 'spell',
    name: ' Ember Burst ',
    level: 2,
    school: 'evocation',
    castingTime: '1 action',
    range: '30 feet',
    duration: 'Instantaneous',
    verbal: true,
    somatic: false,
    material: '',
    concentration: false,
    ritual: true,
    classes: ['wizard', 'fighter'],
    line: blankSpellLineForm(),
    summons: blankSummonsForm(),
    description: 'Sparks fly.\nThey sting.\n\n- One\n- Two',
    ...patch,
  };
}

function itemForm(patch: Partial<ItemHomebrewForm> = {}): ItemHomebrewForm {
  return {
    type: 'item',
    name: 'Glow Pebbles',
    category: 'gear',
    weight: '1.5',
    valueAmount: '2',
    valueCoin: 'sp',
    bundle: '10',
    isContainer: false,
    contentsWeightless: true,
    gear: gearFormFrom(null),
    focus: '',
    effects: [],
    description: '',
    ...patch,
  };
}

function magicItemForm(patch: Partial<MagicItemHomebrewForm> = {}): MagicItemHomebrewForm {
  return {
    type: 'magic-item',
    name: 'Ember Staff',
    kind: 'staff',
    rarity: 'rare',
    attunement: true,
    by: ' a druid ',
    charges: '5',
    on: 'dawn',
    amountKind: 'fixed',
    amount: '2',
    alsoShortRest: false,
    shortRestAmount: '',
    weight: '4',
    isContainer: false,
    contentsWeightless: false,
    gear: gearFormFrom(null),
    effects: [],
    description: 'It is warm to the touch.',
    ...patch,
  };
}

function featureForm(patch: Partial<FeatureHomebrewForm> = {}): FeatureHomebrewForm {
  return {
    type: 'feature',
    name: 'Ember Heart',
    ownerType: 'class',
    owner: 'fighter',
    level: '3',
    parent: null,
    requires: blankRequirementForm(),
    replaces: [],
    effects: [],
    description: 'You do not feel the cold.',
    ...patch,
  };
}

function toolForm(patch: Partial<ToolHomebrewForm> = {}): ToolHomebrewForm {
  return {
    type: 'tool',
    name: 'Ember Tongs',
    category: 'artisan',
    ability: 'dex',
    weight: '2',
    valueAmount: '15',
    valueCoin: 'gp',
    description: 'For hot work.',
    ...patch,
  };
}

function languageForm(patch: Partial<LanguageHomebrewForm> = {}): LanguageHomebrewForm {
  return {
    type: 'language',
    name: 'Emberspeak',
    kind: 'exotic',
    script: 'Ignan',
    speakers: 'Fire folk',
    description: '',
    ...patch,
  };
}

function raceForm(patch: Partial<RaceHomebrewForm> = {}): RaceHomebrewForm {
  return { type: 'race', name: 'Emberkin', size: 'small', effects: [], description: 'Small and warm.', ...patch };
}

function subraceForm(patch: Partial<SubraceHomebrewForm> = {}): SubraceHomebrewForm {
  return {
    type: 'subrace',
    name: 'Ashen Emberkin',
    parent: { type: 'race', slug: 'dwarf' },
    size: '',
    replacesEffects: ['speed'],
    replacesFeatures: ['Dwarven Resilience'],
    effects: [],
    description: '',
    ...patch,
  };
}

function backgroundForm(patch: Partial<BackgroundHomebrewForm> = {}): BackgroundHomebrewForm {
  return {
    type: 'background',
    name: 'Smith',
    effects: [{ kind: 'feature', feature: 'smith-forge-friends' }],
    equipment: [
      { name: 'Smith’s tools', item: null, quantity: '1' },
      { name: 'Torches', item: 'torch', quantity: '3' },
    ],
    coins: { ...blankCoinForm(), gp: '10', sp: '5' },
    description: 'You worked the forge.',
    ...patch,
  };
}

function featForm(patch: Partial<FeatHomebrewForm> = {}): FeatHomebrewForm {
  return {
    type: 'feat',
    name: 'Ember Adept',
    prerequisite: 'Wisdom 13',
    requires: { ...blankRequirementForm(), abilities: { ...blankRequirementForm().abilities, wis: '13' }, level: '4' },
    repeatable: true,
    replaces: ['Fire Sense'],
    effects: [],
    description: 'Flames bend to you.',
    ...patch,
  };
}

function classForm(patch: Partial<ClassHomebrewForm> = {}): ClassHomebrewForm {
  return { ...blankClassForm(), name: 'Ember Knight', subclassTitle: 'Ember Order', ...patch };
}

function subclassForm(patch: Partial<SubclassHomebrewForm> = {}): SubclassHomebrewForm {
  return { ...blankSubclassForm(), name: 'Ash', class: 'fighter', ...patch };
}

const EVERY_FORM: readonly HomebrewForm[] = [
  classForm(),
  subclassForm(),
  raceForm(),
  subraceForm(),
  backgroundForm(),
  featForm(),
  featureForm(),
  spellForm({ name: 'Ember Burst' }),
  itemForm({ contentsWeightless: false }),
  magicItemForm({ by: 'a druid' }),
  toolForm(),
  languageForm(),
  { ...blankCreatureForm(), name: 'Ember Hound', armorClass: n('12'), hitPoints: n('9'), passivePerception: n('10'), proficiencyBonus: n('2') },
];

function parsed(form: HomebrewForm, kept: EditableHomebrewEntry | null = null): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, stamp(form.type), kept);
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function refusal(form: HomebrewForm): Extract<HomebrewFormResult, { ok: false }> | null {
  const result = parseHomebrewForm(form, stamp(form.type));
  return result.ok ? null : result;
}

function issues(form: HomebrewForm) {
  return refusal(form)?.issues ?? null;
}

describe('isHomebrewType', () => {
  it('allows every entry type but references', () => {
    expect(HOMEBREW_TYPES).toHaveLength(13);
    expect(isHomebrewType('creature')).toBe(true);
    expect(isHomebrewType('magic-item')).toBe(true);
    expect(isHomebrewType('tool')).toBe(true);
    expect(isHomebrewType('subrace')).toBe(true);
    expect(isHomebrewType('class')).toBe(true);
    expect(isHomebrewType('subclass')).toBe(true);
    expect(isHomebrewType('reference')).toBe(false);
  });
});

describe('isEditableHomebrew', () => {
  it('allows stored homebrew rows of an editable type only', () => {
    const entries = libraryEntriesOf(testPack('homebrew'));
    const stored = (type: string) =>
      entries.filter((entry) => entry.type === type).map((entry) => ({ ...entry, createdAt: 1, updatedAt: 1 }));

    expect(stored('magic-item').map(isEditableHomebrew)).toEqual([true]);
    expect(stored('tool').map(isEditableHomebrew)).toEqual([true]);
    expect(stored('class').map(isEditableHomebrew)).toEqual([true]);
    expect(stored('reference').every((entry) => !isEditableHomebrew(entry))).toBe(true);
    expect(entries.filter((entry) => entry.type === 'magic-item').map(isEditableHomebrew)).toEqual([false]);
    expect(isEditableHomebrew({ ...homebrewItem('lantern', 1), packId: 'test-book' })).toBe(false);
    expect(isEditableHomebrew(homebrewItem('lantern', 1, {}, PACK))).toBe(true);
  });
});

describe('ownerOptions', () => {
  it('gives one option per slug of the type, in name order', () => {
    const three = testPack('three');
    three.entries.classes = three.entries.classes.map((entry) => ({ ...entry, id: 'three:class:bard', name: 'Bard' }));
    const entries: LibraryEntry[] = [
      ...libraryEntriesOf(testPack('one')),
      ...libraryEntriesOf(testPack('two')),
      ...libraryEntriesOf(three),
    ];

    expect(ownerOptions(entries, 'class')).toEqual([
      { slug: 'bard', name: 'Bard', packId: 'three' },
      { slug: 'fighter', name: 'Fighter', packId: 'one' },
    ]);
    expect(ownerOptions(entries, 'feat')).toEqual([{ slug: 'grappler', name: 'Grappler', packId: 'one' }]);
    expect(ownerOptions([homebrewItem('lantern', 1)], 'class')).toEqual([]);
  });
});

describe('blankHomebrewForm', () => {
  it('starts a feature on the first class in the library, or on none', () => {
    const form = blankHomebrewForm('feature', libraryEntriesOf(testPack()));

    expect(form).toMatchObject({ type: 'feature', ownerType: 'class', owner: 'fighter', parent: null });
    expect(blankHomebrewForm('feature', [])).toMatchObject({ owner: '' });
  });

  it('starts an item as one piece of adventuring gear', () => {
    expect(blankHomebrewForm('item', [])).toMatchObject({ category: 'gear', bundle: '1', weight: '', valueAmount: '' });
  });

  it('starts a race Medium and a subrace under nothing yet', () => {
    expect(blankHomebrewForm('race', [])).toMatchObject({ size: 'medium' });
    expect(blankHomebrewForm('subrace', [])).toMatchObject({ parent: null, size: '' });
  });
});

describe('parseHomebrewForm', () => {
  it('makes a spell with the homebrew edition, source and no facts, trimmed', () => {
    const entry = parsed(spellForm());

    expect(entry).toEqual({
      id: stamp('spell').id,
      packId: PACK,
      type: 'spell',
      createdAt: 100,
      updatedAt: 200,
      entry: {
        id: stamp('spell').id,
        name: 'Ember Burst',
        edition: '2014',
        source: { book: 'Homebrew', page: null },
        rule: null,
        facts: [],
        text: [
          { kind: 'paragraph', lead: null, text: 'Sparks fly.\nThey sting.' },
          { kind: 'list', items: ['One', 'Two'] },
        ],
        level: 2,
        school: 'evocation',
        castingTime: '1 action',
        range: '30 feet',
        duration: 'Instantaneous',
        components: { verbal: true, somatic: false, material: null },
        concentration: false,
        ritual: true,
        classes: ['wizard', 'fighter'],
        effects: [],
      },
    });
  });

  it('gives every new entry no effects', () => {
    for (const form of EVERY_FORM.filter((candidate) => candidate.type !== 'background')) {
      expect(parsed(form).entry.effects).toEqual([]);
    }
  });

  it('makes entries that the pack schema stores, of every type', () => {
    const made = EVERY_FORM.map((form) => parsed(form));

    expect(made.map((entry) => entry.type)).toEqual([...HOMEBREW_TYPES]);
    for (const entry of made) {
      expect(homebrewEntrySchema.safeParse(entry).success).toBe(true);
    }
  });

  it('asks for casting time, range and duration, and limits the material', () => {
    const form = spellForm({
      castingTime: ' ',
      range: '',
      duration: 'd'.repeat(PACK_LIMITS.shortTextMaxLength + 1),
      material: 'm'.repeat(PACK_LIMITS.materialMaxLength + 1),
    });
    expect(issues(form)).toEqual({
      castingTime: { kind: 'noText' },
      range: { kind: 'noText' },
      duration: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength },
      material: { kind: 'tooLong', max: PACK_LIMITS.materialMaxLength },
    });
    expect(issues(spellForm({ name: '' }))).toEqual({ name: { kind: 'empty' } });
  });

  it('turns pasted tabs into spaces and drops other control characters', () => {
    const spell = parsed(
      spellForm({
        name: 'Ember\tBurst\u0000',
        castingTime: '1\taction',
        material: '\tA\u0007 coal',
        description: 'Sparks\tfly.\u0000\n\t\nThey sting.',
      }),
    );
    const item = parsed(magicItemForm({ name: 'a\tb', by: 'a\tdruid' }));
    const feature = parsed(featureForm({ name: 'a\tb', description: 'a\tb' }));

    expect(spell.entry).toMatchObject({
      name: 'Ember Burst',
      castingTime: '1 action',
      components: { material: 'A coal' },
      text: [
        { kind: 'paragraph', lead: null, text: 'Sparks fly.' },
        { kind: 'paragraph', lead: null, text: 'They sting.' },
      ],
    });
    expect(item.entry).toMatchObject({ name: 'a b', attunement: { required: true, by: 'a druid' } });
    expect(feature.entry).toMatchObject({ name: 'a b', text: [{ kind: 'paragraph', lead: null, text: 'a b' }] });
    expect(issues(spellForm({ range: '\t\u0007' }))).toEqual({ range: { kind: 'noText' } });
    expect(parsed(spellForm({ material: '\u0000' })).entry).toMatchObject({ components: { material: null } });
  });

  it('refuses more classes than a pack can hold', () => {
    const classes = Array.from({ length: PACK_LIMITS.referencesMax + 1 }, (_, index) => `class-${String(index)}`);

    expect(parseHomebrewForm(spellForm({ classes, range: '' }), stamp('spell'))).toEqual({
      ok: false,
      issues: { range: { kind: 'noText' } },
      refusal: 'tooManyClasses',
    });
    expect(isStorableHomebrewEntry(parsed(spellForm({ classes: classes.slice(1) })))).toBe(true);
  });

  it('makes an item with its weight in hundredths and its bundle value, and no contents or gear', () => {
    expect(parsed(itemForm()).entry).toMatchObject({
      category: 'gear',
      weightHundredths: 150,
      value: { amount: 2, coin: 'sp' },
      bundle: 10,
      isContainer: false,
      contentsWeightless: false,
      contents: [],
      text: [],
      weapon: null,
      armor: null,
      focus: null,
    });
  });

  it('leaves out an empty weight and value', () => {
    expect(parsed(itemForm({ weight: ' ', valueAmount: '' })).entry).toMatchObject({ weightHundredths: null, value: null });
  });

  it('keeps Contents weigh nothing on a container of one', () => {
    expect(parsed(itemForm({ isContainer: true, bundle: '1' })).entry).toMatchObject({ isContainer: true, contentsWeightless: true });
  });

  it('refuses a container bundle, a bad weight and a value too high for one piece', () => {
    expect(issues(itemForm({ isContainer: true, bundle: '2' }))).toEqual({ bundle: { kind: 'containerQuantity' } });
    expect(issues(itemForm({ weight: '1.234', bundle: '0' }))).toEqual({
      weight: { kind: 'range', min: 0, max: 9_999.99 },
      bundle: { kind: 'range', min: 1, max: 9_999 },
    });
    expect(issues(itemForm({ valueAmount: '999999', valueCoin: 'pp', bundle: '2' }))).toEqual({
      valueAmount: { kind: 'pieceValue' },
    });
  });

  it('makes a weapon and armour from the gear fields, and a focus kind only on a focus', () => {
    const gear = gearFormFrom(null);
    const weapon = { ...gear.weapon, on: true, class: 'martial' as const, dice: '1D8', damageType: 'fire', properties: ['versatile' as const], versatile: '1d10', bonus: '+1' };
    const armor = { ...gear.armor, on: true, category: 'medium' as const, base: '14', maxDex: '2' };
    const item = parsed(itemForm({ category: 'weapon', gear: { weapon, armor } }));

    expect(item.entry).toMatchObject({
      weapon: {
        class: 'martial',
        range: 'melee',
        damage: { dice: '1d8', type: 'fire' },
        versatile: '1d10',
        properties: ['versatile'],
        reach: null,
        bonus: 1,
        base: null,
      },
      armor: { category: 'medium', base: 14, dexBonus: true, maxDex: 2, strength: null, stealthDisadvantage: false, bonus: 0 },
    });
    expect(parsed(itemForm({ category: 'focus', focus: 'holy-symbol' })).entry).toMatchObject({ focus: 'holy-symbol' });
    expect(parsed(itemForm({ category: 'gear', focus: 'holy-symbol' })).entry).toMatchObject({ focus: null });
    expect(issues(magicItemForm({ gear: { ...gear, weapon: { ...weapon, dice: 'd8' } } }))).toEqual({ dice: { kind: 'dice' } });
  });

  it('keeps effects only on a weapon or armour, and refuses them on other plain items', () => {
    const gear = gearFormFrom(null);
    const bonus = { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } } as const;
    const weapon = { ...gear.weapon, on: true, dice: '1d6', damageType: 'piercing' };
    const armor = { ...gear.armor, on: true, base: '2', category: 'shield' as const };

    expect(parsed(itemForm({ gear: { ...gear, weapon }, effects: [bonus] })).entry).toMatchObject({ effects: [bonus] });
    expect(parsed(itemForm({ gear: { ...gear, armor }, effects: [bonus] })).entry).toMatchObject({ effects: [bonus] });
    const trinket = itemForm({ effects: [bonus], weight: 'x' });
    expect(issues(trinket)).toEqual({ weight: { kind: 'range', min: 0, max: 9_999.99 }, effects: { kind: 'effectsNeedGear' } });
    expect(firstHomebrewIssue(trinket, { effects: { kind: 'effectsNeedGear' } })).toBe('effects');
  });

  it('shows the Effects section on a plain item while it is a weapon or armour, or still has effects', () => {
    const gear = gearFormFrom(null);
    const bonus = { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } } as const;

    expect(showsItemEffects(itemForm())).toBe(false);
    expect(showsItemEffects(itemForm({ gear: { ...gear, weapon: { ...gear.weapon, on: true } } }))).toBe(true);
    expect(showsItemEffects(itemForm({ gear: { ...gear, armor: { ...gear.armor, on: true } } }))).toBe(true);
    expect(showsItemEffects(itemForm({ effects: [bonus] }))).toBe(true);
  });

  it('makes a magic item with attunement by someone and charges', () => {
    expect(parsed(magicItemForm()).entry).toMatchObject({
      kind: 'staff',
      rarity: 'rare',
      attunement: { required: true, by: 'a druid' },
      charges: { max: 5, recovery: { on: 'dawn', amount: { kind: 'fixed', amount: 2 } } },
      weightHundredths: 400,
      variantOf: null,
      weapon: null,
      armor: null,
    });
  });

  it('drops By without attunement and the recovery without charges', () => {
    expect(parsed(magicItemForm({ attunement: false, charges: '', amount: '' })).entry).toMatchObject({
      attunement: { required: false, by: null },
      charges: null,
    });
  });

  it('checks the charges and their recovery', () => {
    expect(issues(magicItemForm({ charges: '0', amount: '' }))).toEqual({
      charges: { kind: 'range', min: 1, max: 999 },
      amount: { kind: 'range', min: 1, max: 999 },
    });
    expect(issues(magicItemForm({ on: 'longRest', amountKind: 'all', alsoShortRest: true, shortRestAmount: 'x' }))).toEqual({
      shortRestAmount: { kind: 'range', min: 1, max: 999 },
    });
  });

  it('makes a feature with its owner slug, level, option, requirement and replacements', () => {
    const entry = parsed(
      featureForm({
        parent: 'ember-heart-base',
        requires: { ...blankRequirementForm(), spellcaster: true },
        replaces: [' Old Heart ', ''],
      }),
    );

    expect(entry.entry).toMatchObject({
      owner: { type: 'class', slug: 'fighter' },
      level: 3,
      parent: 'ember-heart-base',
      requires: { spellcaster: true },
      replaces: ['Old Heart'],
    });
    expect(parsed(featureForm()).entry).not.toHaveProperty('replaces');
  });

  it('needs a level on a class or subclass feature and gives the others none', () => {
    expect(issues(featureForm({ level: '' }))).toEqual({ level: { kind: 'range', ...FEATURE_LEVEL } });
    expect(issues(featureForm({ ownerType: 'subclass', owner: 'life', level: String(FEATURE_LEVEL.max + 1) }))).toEqual({
      level: { kind: 'range', ...FEATURE_LEVEL },
    });
    expect(parsed(featureForm({ ownerType: 'race', owner: 'dwarf', level: '5' })).entry).toMatchObject({ level: null });
  });

  it('drops a level stored on a feature that is not a class or subclass one, since pack integrity refuses it', () => {
    const feature = parsed(featureForm({ ownerType: 'race', owner: 'dwarf', level: '' }));
    const levelled = { ...feature, entry: { ...feature.entry, level: 5 } } as EditableHomebrewEntry;

    expect(homebrewFormFrom(levelled)).toMatchObject({ level: '5' });
    expect(parsed(homebrewFormFrom(levelled), levelled).entry).toMatchObject({ level: null });
  });

  it('refuses a feature without an owner', () => {
    expect(parseHomebrewForm(featureForm({ owner: '', level: String(FEATURE_LEVEL.max + 1) }), stamp('feature'))).toEqual({
      ok: false,
      issues: { level: { kind: 'range', ...FEATURE_LEVEL } },
      refusal: 'noOwner',
    });
  });

  it('makes a tool with its ability, weight and value, or none of them', () => {
    expect(parsed(toolForm()).entry).toMatchObject({
      category: 'artisan',
      ability: 'dex',
      weightHundredths: 200,
      value: { amount: 15, coin: 'gp' },
      effects: [],
    });
    expect(parsed(toolForm({ ability: '', weight: '', valueAmount: '' })).entry).toMatchObject({
      ability: null,
      weightHundredths: null,
      value: null,
    });
    expect(issues(toolForm({ weight: 'x', valueAmount: '-1' }))).toEqual({
      weight: { kind: 'range', min: 0, max: ITEM_LIMITS.weightHundredths.max / 100 },
      valueAmount: { kind: 'range', ...ITEM_LIMITS.valueAmount },
    });
  });

  it('makes a language with an optional script and speakers', () => {
    expect(parsed(languageForm()).entry).toMatchObject({ kind: 'exotic', script: 'Ignan', speakers: 'Fire folk' });
    expect(parsed(languageForm({ script: ' ', speakers: '' })).entry).toMatchObject({ script: null, speakers: '' });
    expect(issues(languageForm({ script: 's'.repeat(PACK_LIMITS.shortTextMaxLength + 1), speakers: 's'.repeat(PACK_LIMITS.textMaxLength + 1) }))).toEqual({
      script: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength },
      speakers: { kind: 'tooLong', max: PACK_LIMITS.textMaxLength },
    });
  });

  it('makes a race of a size, or one the player picks', () => {
    expect(parsed(raceForm()).entry).toMatchObject({ size: 'small' });
    expect(parsed(raceForm({ size: '' })).entry).toMatchObject({ size: null });
  });

  it('makes a subrace under its race with what it replaces, and needs a race', () => {
    expect(parsed(subraceForm()).entry).toMatchObject({
      parent: { type: 'race', slug: 'dwarf' },
      size: null,
      replaces: { effects: ['speed'], features: ['Dwarven Resilience'] },
    });
    expect(parsed(subraceForm({ replacesEffects: [], replacesFeatures: [] })).entry).not.toHaveProperty('replaces');
    expect(parsed(subraceForm({ replacesFeatures: [] })).entry).toMatchObject({ replaces: { effects: ['speed'] } });
    expect(parsed(subraceForm({ parent: { type: 'subrace', slug: 'hill-dwarf' }, size: 'medium' })).entry).toMatchObject({
      parent: { type: 'subrace', slug: 'hill-dwarf' },
      size: 'medium',
    });
    expect(refusal(subraceForm({ parent: null, name: '' }))).toEqual({
      ok: false,
      issues: { name: { kind: 'empty' }, parent: { kind: 'noParent' } },
      refusal: null,
    });
  });

  it('refuses more replaced traits than a pack holds', () => {
    const traits = (count: number) => Array.from({ length: count }, (_, index) => `Trait ${String(index)}`);

    expect(issues(subraceForm({ replacesFeatures: traits(REQUIREMENT_LISTS_MAX + 1) }))).toEqual({
      replacesFeatures: { kind: 'tooMany', max: REQUIREMENT_LISTS_MAX },
    });
    expect(parsed(subraceForm({ replacesFeatures: traits(REQUIREMENT_LISTS_MAX) })).entry).toMatchObject({
      replaces: { features: traits(REQUIREMENT_LISTS_MAX) },
    });
  });

  it('makes a background with its feature, equipment and coins', () => {
    expect(parsed(backgroundForm()).entry).toMatchObject({
      effects: [{ kind: 'feature', feature: 'smith-forge-friends' }],
      startingEquipment: [
        { name: 'Smith’s tools', item: null, quantity: 1 },
        { name: 'Torches', item: 'torch', quantity: 3 },
      ],
      startingCoins: { cp: 0, sp: 5, ep: 0, gp: 10, pp: 0 },
    });
    expect(parsed(backgroundForm({ effects: [], equipment: [] })).entry).toMatchObject({ effects: [], startingEquipment: [] });
  });

  it('says which equipment row and coin are refused', () => {
    const form = backgroundForm({
      equipment: [
        { name: 'Torches', item: null, quantity: '1' },
        { name: ' ', item: 'torch', quantity: '0' },
      ],
      coins: { ...blankCoinForm(), gp: 'lots' },
    });

    expect(issues(form)).toEqual({
      'equipmentName.1': { kind: 'noText' },
      'equipmentQuantity.1': { kind: 'range', ...ITEM_LIMITS.quantity },
      gp: { kind: 'range', ...COIN_LIMITS.amount },
    });
    expect(firstHomebrewIssue(form, issues(form) ?? {})).toBe('equipmentName.1');
  });

  it('makes a feat with its prerequisite, requirement, replacements and Repeatable', () => {
    expect(parsed(featForm()).entry).toMatchObject({
      prerequisite: 'Wisdom 13',
      requires: { level: 4, abilities: [{ ability: 'wis', min: 13 }] },
      replaces: ['Fire Sense'],
      repeatable: true,
    });
    const plain = parsed(featForm({ prerequisite: '', requires: blankRequirementForm(), repeatable: false, replaces: [] })).entry;
    expect(plain).toMatchObject({ prerequisite: null, requires: null });
    expect(plain).not.toHaveProperty('repeatable');
    expect(plain).not.toHaveProperty('replaces');
  });

  it('refuses a replacement twice, too long or of the entry itself', () => {
    expect(issues(featForm({ replaces: ['Fire Sense', 'Fire Sense', 'f'.repeat(PACK_LIMITS.nameMaxLength + 1), ' ember adept ', SLUG] }))).toEqual({
      'replaces.1': { kind: 'duplicate' },
      'replaces.2': { kind: 'tooLong', max: PACK_LIMITS.nameMaxLength },
      'replaces.3': { kind: 'replacesItself' },
      'replaces.4': { kind: 'replacesItself' },
    });
  });

  it('refuses on the refusal line what only the pack schema catches', () => {
    const replaces = Array.from({ length: REQUIREMENT_LISTS_MAX + 1 }, (_, index) => `Feature ${String(index)}`);

    expect(refusal(featForm({ replaces }))).toEqual({ ok: false, issues: {}, refusal: 'invalid' });
  });
});

describe('homebrewFormFrom', () => {
  it.each(EVERY_FORM.map((form) => [form.type, form] as const))('fills the form back from a %s it made', (_type, form) => {
    expect(homebrewFormFrom(parsed(form))).toEqual(form);
  });

  it.each<[string, HomebrewForm]>([
    ['magic item without charges', magicItemForm({ by: '', charges: '', on: 'longRest', amountKind: 'all', amount: '' })],
    ['race of no size', raceForm({ size: '' })],
    ['subrace under a subrace', subraceForm({ parent: { type: 'subrace', slug: 'hill-dwarf' }, replacesEffects: [] })],
    ['background without feature', backgroundForm({ effects: [] })],
    ['feature of a race', featureForm({ ownerType: 'race', owner: 'dwarf', level: '' })],
  ])('fills the form back from a %s', (_label, form) => {
    expect(homebrewFormFrom(parsed(form))).toEqual(form);
  });
});

describe('an edit', () => {
  it('saves an unchanged entry identical, keeping what the form does not show', () => {
    const rows: EditableHomebrewEntry[] = EVERY_FORM.map((form) => parsed(form));
    for (const row of rows) {
      const withHidden = {
        ...row,
        entry: { ...row.entry, facts: [{ label: 'Origin', value: 'The forge' }], source: { book: 'Ember Notes', page: 12 } },
      } as EditableHomebrewEntry;
      expect(parsed(homebrewFormFrom(withHidden), withHidden)).toEqual({ ...withHidden, updatedAt: 200 });
    }
  });

  it('keeps the effects, a spell line, what a spell summons, contents and a variant', () => {
    const effects = [{ kind: 'note' as const, label: 'Glow', perLevel: ['Sheds light.'] }];
    const spell = parsed(spellForm());
    const summons = { id: 'familiar', role: 'familiar' as const, creatures: { slugs: ['owl'] }, rules: [{ rule: 'noAttacks' as const }] };
    const lined = {
      ...spell,
      entry: { ...spell.entry, attack: 'ranged' as const, damage: { rolls: [{ type: 'fire', atSlotLevel: { 2: '3d6' } }] }, summons },
    } as EditableHomebrewEntry;
    const item = parsed(itemForm({ isContainer: true, bundle: '1' }));
    const holding = { ...item, entry: { ...item.entry, contents: [{ item: 'torch', quantity: 2 }] } } as EditableHomebrewEntry;
    const magic = parsed(magicItemForm());
    const variant = { ...magic, entry: { ...magic.entry, variantOf: 'staff-of-fire', effects } } as EditableHomebrewEntry;

    for (const row of [lined, holding, variant]) {
      expect(parsed(homebrewFormFrom(row), row).entry).toEqual(row.entry);
    }
    expect(parsed(spellForm({ name: 'Ember Blast' }), lined).entry).not.toHaveProperty('attack');
  });

  it('refuses a level that the spell line does not fit, on Level', () => {
    const spell = parsed(spellForm());
    const lined = { ...spell, entry: { ...spell.entry, damage: { rolls: [{ type: 'fire', atSlotLevel: { 2: '3d6', 3: '4d6' } }] } } } as EditableHomebrewEntry;
    const line = spellLineFormFrom({ damage: { rolls: [{ type: 'fire', atSlotLevel: { 2: '3d6', 3: '4d6' } }] } });

    for (const level of [0, 3]) {
      expect(parseHomebrewForm(spellForm({ level, line }), stamp('spell'), lined)).toEqual({
        ok: false,
        issues: { level: { kind: 'lineLevel' } },
        refusal: null,
      });
    }
    expect(parsed(spellForm({ level: 1 })).entry).toMatchObject({ level: 1 });
    expect(firstHomebrewIssue(spellForm(), { level: { kind: 'lineLevel' }, range: { kind: 'noText' } })).toBe('level');
  });

  it('keeps an unticked Repeatable as the feat had it', () => {
    const feat = parsed(featForm());
    const unticked = { ...feat, entry: { ...feat.entry, repeatable: false } } as EditableHomebrewEntry;

    expect(parsed(featForm({ repeatable: false }), unticked).entry).toMatchObject({ repeatable: false });
    expect(parsed(featForm({ repeatable: false }), feat).entry).not.toHaveProperty('repeatable');
  });
});

const FULL_PARAGRAPH = 'a'.repeat(PACK_LIMITS.paragraphMaxLength);
const FULL_PARAGRAPHS = PACK_LIMITS.entryTextMax / PACK_LIMITS.paragraphMaxLength;

describe('parseDescription', () => {
  it('gives no blocks for an empty description', () => {
    expect(parseDescription('  ')).toEqual({ ok: true, value: [] });
  });

  it('says why a description is over the pack limits', () => {
    expect(parseDescription(Array(PACK_LIMITS.blocksMax + 1).fill('p').join('\n\n'))).toEqual({
      ok: false,
      issue: { kind: 'tooManyBlocks', max: PACK_LIMITS.blocksMax },
    });
    expect(parseDescription('a'.repeat(PACK_LIMITS.paragraphMaxLength + 1))).toEqual({
      ok: false,
      issue: { kind: 'paragraphTooLong', max: PACK_LIMITS.paragraphMaxLength },
    });
    expect(parseDescription(Array(PACK_LIMITS.listItemsMax + 1).fill('- a').join('\n'))).toEqual({
      ok: false,
      issue: { kind: 'tooManyListItems', max: PACK_LIMITS.listItemsMax },
    });
    expect(parseDescription(`- ${'a'.repeat(PACK_LIMITS.listItemMaxLength + 1)}`)).toEqual({
      ok: false,
      issue: { kind: 'listItemTooLong', max: PACK_LIMITS.listItemMaxLength },
    });
    expect(parseDescription(Array(FULL_PARAGRAPHS + 1).fill(FULL_PARAGRAPH).join('\n\n'))).toEqual({
      ok: false,
      issue: { kind: 'tooLong', max: PACK_LIMITS.entryTextMax },
    });
  });

  it('accepts a description at the limits', () => {
    expect(parseDescription(Array(FULL_PARAGRAPHS).fill(FULL_PARAGRAPH).join('\n\n')).ok).toBe(true);
    expect(parseDescription(Array(PACK_LIMITS.listItemsMax).fill(`- ${'a'.repeat(100)}`).join('\n')).ok).toBe(true);
  });
});

describe('firstHomebrewIssue and withoutHomebrewIssues', () => {
  it('finds the first refused field in the order of the form, and drops issues', () => {
    const found = { description: { kind: 'noText' }, by: { kind: 'noText' }, dice: { kind: 'dice' } } as const;

    expect(firstHomebrewIssue(magicItemForm(), found)).toBe('by');
    expect(firstHomebrewIssue(magicItemForm(), { description: found.description, dice: found.dice })).toBe('dice');
    expect(firstHomebrewIssue(spellForm(), {})).toBeUndefined();
    expect(withoutHomebrewIssues(found, ['by', 'dice'])).toEqual({ description: { kind: 'noText' } });
  });

  it('puts the requirement and replacement fields between the type fields and the description', () => {
    const form = featForm({ replaces: ['a', 'b'] });
    const found = { description: { kind: 'noText' }, 'replaces.1': { kind: 'duplicate' }, 'requiresAny.cha': { kind: 'anyAbilityTwo' } } as const;

    expect(firstHomebrewIssue(form, found)).toBe('requiresAny.cha');
    expect(firstHomebrewIssue(form, { description: found.description, 'replaces.1': found['replaces.1'] })).toBe('replaces.1');
  });
});

describe('a homebrew pack of every type', () => {
  it('exports with one entry of each type and parses as a pack', () => {
    const entries = EVERY_FORM.map((form) => parsed(form));
    const pack = homebrewPack(entries, { name: 'Ember Things', id: 'ember-things', attribution: 'Test Author', licence: 'Personal use' }, 1_765_000_000_000);
    const result = parsePack(JSON.stringify(pack));

    expect(result).toEqual({ ok: true, pack });
    expect(HOMEBREW_TYPES.map((type) => pack.entries[ENTRY_KEYS[type]].length)).toEqual(HOMEBREW_TYPES.map(() => 1));
    expect(entries.map(slugOf)).toEqual(HOMEBREW_TYPES.map(() => SLUG));
  });
});

describe('the Requirements box', () => {
  it('is open on an entry that requires something, and a refusal of its fields opens it', () => {
    const form = featForm();
    expect(requirementFilled(form.requires)).toBe(true);
    expect(requirementFilled(featForm({ requires: blankRequirementForm() }).requires)).toBe(false);

    const refused = parseHomebrewForm({ ...form, requires: { ...form.requires, text: 'x'.repeat(PACK_LIMITS.textMaxLength + 1) } }, stamp('feat'));
    expect(!refused.ok && hasIssue(refused.issues, REQUIREMENT_FIELDS)).toBe(true);
    const nameOnly = parseHomebrewForm({ ...form, name: '' }, stamp('feat'));
    expect(nameOnly.ok).toBe(false);
    expect(!nameOnly.ok && hasIssue(nameOnly.issues, REQUIREMENT_FIELDS)).toBe(false);
  });
});
