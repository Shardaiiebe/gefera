import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { derive, type DerivedFeature, type OpenChoice, type Warning } from '@/rules/derive';
import { ref, testItem, testLibrary, veylan, veylanItems } from '@/rules/testLibrary';
import {
  abilityPartsText,
  armorClassText,
  choiceStatusText,
  choiceText,
  constitutionOf,
  featureGroups,
  hitPointsText,
  initiativeText,
  invalidPickText,
  missingContentNames,
  missingContentText,
  missingReferenceTexts,
  pickName,
  pickNameInText,
  NO_STORED_NAMES,
  storedNamesKey,
  storedNamesOf,
  namedAfter,
  otherSpeedText,
  senseText,
  shownFeatures,
  slugLabel,
  slugName,
  sourceName,
  speedText,
  spellcastingCountsText,
} from './automationText';

const t = i18n.t;
const library = testLibrary();
const items = veylanItems(library);
const character = veylan();
const build = character.build;
if (build === null) {
  throw new Error('Veylan is filled in from the rules.');
}
const sheet = derive({ ...character, build }, library, items);

describe('automationText', () => {
  it('names a source with its class level when it has one', () => {
    expect(sourceName({ id: 'c', name: 'Cleric', level: 2 }, t)).toBe('Cleric 2');
    expect(sourceName({ id: 'e', name: 'Elf', level: null }, t)).toBe('Elf');
  });

  it("writes Veylan's numbers as their parts", () => {
    expect(abilityPartsText(sheet.abilityBreakdown.wis, t)).toBe('Base 15 · High Elf +1 · Gift of the Deep +1');
    expect(hitPointsText(sheet.maxHitPoints, constitutionOf(sheet), t)).toBe('8 + 5 + 5 + 5 · Constitution +4');
    expect(armorClassText(sheet.armorClass.parts, t)).toBe('Leather armor 11 · Dexterity +3');
    expect(speedText(sheet.speed, t)).toBe('Elf 30');
    expect(initiativeText(sheet.initiative, t)).toBe('Dexterity +3');
  });

  it('ends the ability parts with the cap and the minimum that applied', () => {
    const { wis } = sheet.abilityBreakdown;
    const gauntlets = { id: 'g', name: 'Gauntlets of Ogre Power', level: null };
    expect(abilityPartsText({ ...wis, base: 19, cap: 20 }, t)).toBe('Base 19 · High Elf +1 · Gift of the Deep +1 · Max 20');
    expect(abilityPartsText({ ...wis, base: 8, parts: [], minimum: { value: 19, source: gauntlets } }, t)).toBe(
      'Base 8 · Minimum 19 from Gauntlets of Ogre Power',
    );
  });

  it('lists the initiative bonuses after Dexterity', () => {
    const bard = { id: 'b', name: 'Bard', level: 2 };
    expect(initiativeText({ value: 3, edited: false, dexterity: 2, bonuses: [{ source: bard, value: 1 }] }, t)).toBe('Dexterity +2 · Bard 2 +1');
  });

  it('writes a sense with its range and source', () => {
    expect(senseText({ sense: 'darkvision', range: 60, source: { id: 'e', name: 'Elf', level: null } }, t)).toBe('Darkvision 60 ft · From Elf');
    expect(otherSpeedText({ mode: 'climb', value: 35, source: { id: 'r', name: 'Ranger', level: 6 } }, t)).toBe('Climbing speed 35 ft · From Ranger 6');
    expect(senseText({ sense: 'echolocation', range: 30, source: { id: 'w', name: 'Warlock', level: 3 } }, t)).toBe(
      'echolocation 30 ft · From Warlock 3',
    );
  });

  it('knows when a name already starts with its owner', () => {
    expect(namedAfter('Gift of the Deep: Wisdom', 'Gift of the Deep')).toBe(true);
    expect(namedAfter('Gift of the Deep', 'Gift of the Deep')).toBe(true);
    expect(namedAfter('Wisdom', 'Gift of the Deep')).toBe(false);
    expect(namedAfter('Elfsong', 'Elf')).toBe(false);
  });

  it('counts the spells of a casting class and says when they go over', () => {
    const [cleric] = sheet.spellcasting;
    if (cleric === undefined) {
      throw new Error('Veylan casts as a cleric.');
    }
    expect(spellcastingCountsText({ ...cleric, prepared: { have: 9, max: 8 } }, t)).toBe(
      'Cleric · 9 of 8 prepared · 4 of 4 cantrips · Over by 1',
    );
  });

  it('names what the library lacks once, from the item or the slug', () => {
    const gone = { packId: 'test-extras', entryId: 'test-extras:feat:gift-of-the-deep' };
    const names = missingContentNames(
      [
        { kind: 'missingEntry', ref: gone },
        { kind: 'missingSlug', type: 'spell', slug: 'brine-spark', source: { id: 'c', name: 'Cleric', level: null } },
        { kind: 'missingSlug', type: 'spell', slug: 'brine-spark', source: { id: 'c', name: 'Cleric', level: null } },
      ],
      [],
      NO_STORED_NAMES,
      t,
    );
    expect(names).toEqual(['Gift Of The Deep', 'Brine Spark']);
    expect(missingContentText(['Gift of the Deep'], t)).toBe('Gift of the Deep is not in the library. Import or switch on its pack or rule to change the build.');
    expect(missingContentText(names, t)).toBe(
      'Gift Of The Deep, Brine Spark are not in the library. Import or switch on their packs or rules to change the build.',
    );
    expect(slugName('cloak--of-protection', t)).toBe('Cloak Of Protection');
  });

  it("says what held state changes name that the library lacks, per holder, apart from missing content", () => {
    const cloak = { id: 'item:i1', name: 'Gloam Cloak', level: null };
    const ring = { id: 'item:i2', name: 'Ring', level: null };
    const warnings: Warning[] = [
      { kind: 'missingState', reference: 'tide-riptide#riptide', owner: null, source: cloak },
      { kind: 'missingLine', name: 'Steer the current', source: cloak },
      { kind: 'missingLine', name: 'Steer the current', source: cloak },
      { kind: 'missingLine', name: 'Fly', source: ring },
    ];
    expect(missingReferenceTexts(warnings, NO_STORED_NAMES, t)).toEqual([
      'Gloam Cloak names Tide Riptide, Steer the current, which the library does not have.',
      'Ring names Fly, which the library does not have.',
    ]);
    expect(missingContentNames(warnings, [], NO_STORED_NAMES, t)).toEqual([]);
  });

  it('names the entry a held state change names when only its state is missing', () => {
    const cloak = { id: 'item:i1', name: 'Gloam Cloak', level: null };
    const ring = { id: 'item:i2', name: 'Ring', level: null };
    expect(
      missingReferenceTexts(
        [
          { kind: 'missingState', reference: 'rage#calm-mind', owner: 'Rage', source: cloak },
          { kind: 'missingState', reference: 'rage#calm-mind', owner: 'Rage', source: ring },
          { kind: 'missingLine', name: 'Fly', source: ring },
        ],
        NO_STORED_NAMES,
        t,
      ),
    ).toEqual(['Ring names Fly, which the library does not have.', 'Rage has no state Calm Mind.']);
  });

  describe('homebrew the library lacks', () => {
    const slug = '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c';
    const sturdy = library.bySlug('feat', 'sturdy');
    if (sturdy === undefined) {
      throw new Error('The test library has Sturdy.');
    }
    const fang = { ...sturdy, id: `homebrew:feat:${slug}`, packId: 'homebrew', entry: { ...sturdy.entry, name: 'Dragon Fang' } };
    const stored = storedNamesOf([fang]);
    const cloak = { id: 'item:i1', name: 'Gloam Cloak', level: null };
    const warnings: Warning[] = [
      { kind: 'missingEntry', ref: { packId: 'homebrew', entryId: fang.id } },
      { kind: 'missingSlug', type: 'feat', slug, source: cloak },
      { kind: 'missingState', reference: `${slug}#fury`, owner: null, source: cloak },
    ];

    it('names it from the stored entries, its pack on in the campaign or not', () => {
      expect(missingContentNames(warnings, [], stored, t)).toEqual(['Dragon Fang']);
      expect(missingReferenceTexts(warnings, stored, t)).toEqual(['Gloam Cloak names Dragon Fang, which the library does not have.']);
    });

    it('says a homebrew entry instead of its random id when it is stored nowhere', () => {
      const names = missingContentNames(warnings, [], NO_STORED_NAMES, t);
      expect(names).toEqual(['a homebrew entry']);
      expect(missingContentText(names, t)).toBe('A homebrew entry is not in the library. Import or switch on its pack or rule to change the build.');
      expect(missingContentText(['Gift of the Deep', ...names], t)).toBe(
        'Gift of the Deep, a homebrew entry are not in the library. Import or switch on their packs or rules to change the build.',
      );
      expect(missingReferenceTexts(warnings, NO_STORED_NAMES, t)).toEqual(['Gloam Cloak names a homebrew entry, which the library does not have.']);
    });

    it('looks the stored names up only while a warning needs one', () => {
      expect(storedNamesKey([], [])).toBe('');
      expect(storedNamesKey([{ kind: 'missingState', reference: 'rage#calm', owner: 'Rage', source: cloak }], [])).toBe('');
      expect(storedNamesKey(warnings, [])).not.toBe('');
      const named = { ...testItem(library, 'longsword', 'c1'), libraryRef: { packId: 'homebrew', entryId: fang.id } };
      expect(storedNamesKey([{ kind: 'missingEntry', ref: { packId: 'homebrew', entryId: fang.id } }], [named])).toBe('');
    });
  });

  it('writes a choice as its picks and how many are open', () => {
    const tools = sheet.features.find((feature) => feature.id === ref('background', 'dockhand').entryId)?.choices[0];
    if (tools === undefined) {
      throw new Error('Dockhand has a tool choice.');
    }
    expect(choiceText(tools, library, t)).toBe('Tools: Playing card set');
    expect(choiceText({ ...tools, picked: [] }, library, t)).toBe('Tools: nothing picked yet');
    expect(choiceText({ ...tools, spec: { type: 'size', from: ['small', 'medium'] }, picked: ['small'] }, library, t)).toBe('Size: Small');
    expect(choiceStatusText(tools, t)).toBeNull();
    expect(choiceStatusText({ count: 2, picked: [], wasted: [] }, t)).toBe('2 choices open');
    expect(choiceStatusText({ count: 1, picked: ['a', 'b'], wasted: [] }, t)).toBe('1 too many');
  });
});

describe('featureGroups', () => {
  it('groups the features by owner in the order they first appear', () => {
    expect(featureGroups(sheet.features, []).map((group) => [group.source.name, group.features.length])).toEqual([
      ['Cleric', 4],
      ['Tide', 2],
      ['Elf', 2],
      ['High Elf', 3],
      ['Dockhand', 2],
      ['Gift of the Deep', 3],
    ]);
  });

  it("puts a struck feature in its owner's group, or in a group of its own after the others", () => {
    const struck = (name: string, source: { id: string; name: string }) => ({ key: `feature:${name}`, name, source: { ...source, level: 8 }, level: 8 });
    const inCleric = struck('Hallowed Blows', { id: ref('class', 'cleric').entryId, name: 'Cleric' });
    const alone = struck('Marked Quarry', { id: 'test:class:ranger', name: 'Ranger' });
    const groups = featureGroups(sheet.features, [inCleric, alone]);
    expect(groups.map((group) => [group.source.name, group.features.length, group.removed.map((entry) => entry.name)])).toEqual([
      ['Cleric', 4, ['Hallowed Blows']],
      ['Tide', 2, []],
      ['Elf', 2, []],
      ['High Elf', 3, []],
      ['Dockhand', 2, []],
      ['Gift of the Deep', 3, []],
      ['Ranger', 0, ['Marked Quarry']],
    ]);
  });
});

describe('shownFeatures', () => {
  const sturdy = { id: 'test:feat:sturdy', name: 'Sturdy', level: null };
  const option: OpenChoice = {
    key: 'test:feat:sturdy#option',
    source: sturdy,
    classId: null,
    spec: { type: 'feature', from: ['sturdy-str', 'sturdy-con'] },
    count: 1,
    picked: ['sturdy-con'],
    wasted: [],
    invalid: [],
    options: ['sturdy-str', 'sturdy-con'],
    classSpells: null,
  };
  const feat: DerivedFeature = {
    id: 'test:feat:sturdy',
    name: 'Sturdy',
    source: sturdy,
    level: null,
    text: [{ kind: 'paragraph', lead: null, text: 'Pick a score.' }],
    notes: [],
    choices: [option],
    removeKey: null,
    unmet: null,
    lapsed: false,
  };
  const picked: DerivedFeature = { id: 'test:feature:sturdy-con', name: 'Sturdy: Constitution', source: sturdy, level: null, text: [], notes: [], choices: [], removeKey: null, unmet: null, lapsed: false };

  it('leaves off a finished choice of features whose picks have cards of their own', () => {
    expect(shownFeatures([feat, picked])).toEqual([{ ...feat, choices: [] }, picked]);
  });

  it('keeps the choice while it is open or over, or while a pick has no card', () => {
    const open = { ...feat, choices: [{ ...option, picked: [] }] };
    const over = { ...feat, choices: [{ ...option, picked: ['sturdy-str', 'sturdy-con'] }] };
    expect(shownFeatures([open])).toEqual([open]);
    expect(shownFeatures([over, picked])).toEqual([over, picked]);
    expect(shownFeatures([feat])).toEqual([feat]);
  });

  it('keeps a finished choice whose pick has a card while its requirement fails, so its mark shows', () => {
    const marked = { ...feat, choices: [{ ...option, invalid: [{ pick: 'sturdy-con', needs: { level: 5 }, levelIn: null, noClassLevel: false }] }] };
    expect(shownFeatures([marked, picked])).toEqual([marked, picked]);
  });

  it('leaves off a finished feat choice whose feat has a card of its own', () => {
    const gift: OpenChoice = { ...option, key: 'test:feature:gift#feat', spec: { type: 'feat', from: 'any' }, picked: ['sturdy'], options: ['sturdy'] };
    const trait: DerivedFeature = { ...feat, id: 'test:feature:gift', name: 'Gift', choices: [gift] };
    expect(shownFeatures([trait, feat, picked])).toEqual([{ ...trait, choices: [] }, { ...feat, choices: [] }, picked]);
    expect(shownFeatures([trait])).toEqual([trait]);
  });

  it('drops a card the choice leaves with nothing to show', () => {
    expect(shownFeatures([{ ...feat, text: [] }, picked])).toEqual([picked]);
  });

  it('keeps a finished choice it is asked to keep, so it can be changed', () => {
    expect(shownFeatures([feat, picked], new Set([option.key]))).toEqual([feat, picked]);
    expect(shownFeatures([{ ...feat, text: [] }, picked], new Set([option.key]))).toEqual([{ ...feat, text: [] }, picked]);
  });

  it("shows Veylan's Gift of the Deep ability choice through the picked card", () => {
    const shown = shownFeatures(sheet.features);
    expect(shown.map((feature) => feature.name)).toEqual(sheet.features.map((feature) => feature.name));
    expect(shown.find((feature) => feature.id === ref('feature', 'gift-of-the-deep-ability').entryId)?.choices).toEqual([]);
  });
});

describe('invalidPickText', () => {
  const choice: OpenChoice = {
    key: 'test:feat:adept#feat',
    source: { id: 'test:feat:adept', name: 'Adept', level: null },
    classId: null,
    spec: { type: 'feat', from: 'any' },
    count: 1,
    picked: ['gone'],
    wasted: [],
    invalid: [],
    options: [],
    classSpells: null,
  };
  const text = (needs: Parameters<typeof invalidPickText>[1]['needs'], levelIn: string | null = null, noClassLevel = false) =>
    invalidPickText(choice, { pick: 'gone', needs, levelIn, noClassLevel }, library, i18n.t);

  it('names the class whose level counts, or a level in it when the character has none', () => {
    expect(text({ level: 5 }, 'warlock')).toBe('Gone not working, needs Warlock level 5');
    expect(text({ level: 5, features: ['pact-of-the-blade'] }, 'warlock', true)).toBe('Gone not working, needs Warlock level 5 and Pact Of The Blade');
    expect(text({ spells: ['eldritch-blast'] }, 'warlock', true)).toBe('Gone not working, needs a level in Warlock and Eldritch Blast');
    expect(text({}, 'warlock', true)).toBe('Gone not working, needs a level in Warlock');
  });

  it('names only the parts that fail, each in plain words', () => {
    expect(text({ level: 12, abilities: [{ ability: 'str', min: 13 }] })).toBe('Gone not working, needs level 12 and Strength 13');
    expect(
      text({
        anyAbility: [
          { ability: 'int', min: 13 },
          { ability: 'wis', min: 13 },
        ],
      }),
    ).toBe('Gone not working, needs Intelligence 13 or Wisdom 13');
    expect(text({ armor: 'medium', spellcaster: true })).toBe('Gone not working, needs medium armour proficiency and the ability to cast a spell');
    expect(text({ origin: { races: ['no-such-race'], sizes: ['small'] } })).toBe('Gone not working, needs No Such Race or Small');
  });

  it('never names a homebrew entry by its random id, in a sentence or at its start', () => {
    const homebrew = '3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c';
    expect(invalidPickText({ ...choice, picked: [homebrew] }, { pick: homebrew, needs: { features: [homebrew] }, levelIn: homebrew, noClassLevel: true }, library, t)).toBe(
      'A homebrew entry not working, needs a level in a homebrew entry and a homebrew entry',
    );
    expect(choiceText({ ...choice, picked: [homebrew] }, library, t)).toBe('Feats: A homebrew entry');
    expect(pickName(choice, homebrew, library, t)).toBe('A homebrew entry');
    expect(pickNameInText(choice, homebrew, library, t)).toBe('a homebrew entry');
  });
});

describe('slugName', () => {
  it('names an entry from a readable slug, and a homebrew one by a generic name, cased for a sentence or a label', () => {
    expect(slugName('gift-of-the-deep', t)).toBe('Gift Of The Deep');
    expect(slugLabel('gift-of-the-deep', t)).toBe('Gift Of The Deep');
    expect(slugName('3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c', t)).toBe('a homebrew entry');
    expect(slugLabel('3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c', t)).toBe('A homebrew entry');
  });
});
