import { describe, expect, it } from 'vitest';
import { emptyPlayFields, noExtraSlots, type Resource, type Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import type { CompanionGrant } from '@/rules/companionGrants';
import type { ListSpell } from '@/rules/derive';
import {
  aboveHighestSlot,
  castable,
  countsForChoices,
  countsForValue,
  hasPreparedToggle,
  isSpellMark,
  highestSlotLevel,
  keptWhenPreparedOnly,
  listRow,
  overBoxLines,
  overDialogLines,
  sameDrawnSpell,
  shownGroups,
  shownSpells,
  resourceChoiceText,
  slotChoiceText,
  slotLineOf,
  slotLines,
  slotLineText,
  spellGroups,
  spellLevelText,
  spellTags,
  spellViewLine,
  summonsWaitText,
  temporaryGainText,
} from './spellView';

const t = i18n.t;

function spell(name: string, level: number, patch: Partial<Spell> = {}): Spell {
  return {
    id: name,
    name,
    level,
    prepared: false,
    alwaysPrepared: false,
    concentration: false,
    ritual: false,
    notes: '',
    libraryRef: null,
    source: null,
    countsFor: null,
    ...patch,
  };
}

function slots(levels: Readonly<Record<number, { max: number; used: number }>>) {
  return emptyPlayFields().spellSlots.map((slot, index) => levels[index + 1] ?? slot);
}

describe('spellGroups', () => {
  it('groups cantrips first, then each level in order, names sorted, empty levels left out', () => {
    const groups = spellGroups([
      spell('Fireball', 3),
      spell('Shield', 1),
      spell('Guidance', 0),
      spell('bless', 1),
      spell('Light', 0),
    ]);

    expect(groups.map((group) => [group.level, group.spells.map((entry) => entry.name)])).toEqual([
      [0, ['Guidance', 'Light']],
      [1, ['bless', 'Shield']],
      [3, ['Fireball']],
    ]);
  });

  it('gives nothing for no spells', () => {
    expect(spellGroups([])).toEqual([]);
  });
});

describe('spellLevelText', () => {
  it('names cantrips and levels', () => {
    expect(spellLevelText(0, t)).toBe('Cantrips');
    expect(spellLevelText(9, t)).toBe('Level 9');
  });
});

describe('spellViewLine', () => {
  it('gives the library level and school, else the level alone', () => {
    expect(spellViewLine(3, 'evocation', t)).toBe('Level 3 evocation');
    expect(spellViewLine(0, 'conjuration', t)).toBe('Conjuration cantrip');
    expect(spellViewLine(1, 'conjuration', t)).toBe('Level 1 conjuration');
    expect(spellViewLine(2, null, t)).toBe('Level 2');
    expect(spellViewLine(0, null, t)).toBe('Cantrip');
  });
});

describe('hasPreparedToggle', () => {
  it('is only for levelled spells that are not always prepared', () => {
    expect(hasPreparedToggle(spell('Bless', 1))).toBe(true);
    expect(hasPreparedToggle(spell('Light', 0))).toBe(false);
    expect(hasPreparedToggle(spell('Bless', 1, { alwaysPrepared: true }))).toBe(false);
  });
});

describe('isSpellMark', () => {
  it('marks concentration and ritual, not the prepared tags', () => {
    const tags = spellTags(spell('Detect', 1, { concentration: true, ritual: true, alwaysPrepared: true }), true);
    expect(tags.filter(isSpellMark)).toEqual(['concentration', 'ritual']);
    expect(tags.filter((tag) => !isSpellMark(tag))).toEqual(['alwaysPrepared']);
  });
});

describe('spellTags', () => {
  it('lists concentration, ritual and always prepared', () => {
    expect(spellTags(spell('Detect', 1, { concentration: true, ritual: true, alwaysPrepared: true }), true)).toEqual([
      'concentration',
      'ritual',
      'alwaysPrepared',
    ]);
    expect(spellTags(spell('Bless', 1, { prepared: true }), true)).toEqual([]);
  });

  it('does not call a cantrip always prepared', () => {
    expect(spellTags(spell('Light', 0, { alwaysPrepared: true }), true)).toEqual([]);
  });

  it('tags a prepared spell when the checkbox is not shown', () => {
    expect(spellTags(spell('Bless', 1, { prepared: true }), false)).toEqual(['prepared']);
    expect(spellTags(spell('Bless', 1), false)).toEqual([]);
    expect(spellTags(spell('Light', 0, { prepared: true }), false)).toEqual([]);
    expect(spellTags(spell('Bless', 1, { prepared: true, alwaysPrepared: true }), false)).toEqual(['alwaysPrepared']);
  });

  it('leaves Always prepared off a spell learned outside a class, and keeps it on a domain or hand-made one', () => {
    const feat = spell('Inflict Wounds', 1, { alwaysPrepared: true, source: 'feat#spell' });
    const domain = spell('Disguise Self', 1, { alwaysPrepared: true, source: 'tide#0' });
    const handMade = spell('Gloom Mark', 1, { alwaysPrepared: true });
    expect(spellTags(feat, true, true)).toEqual([]);
    expect(spellTags(feat, false, true)).toEqual([]);
    expect(spellTags(domain, true, false)).toEqual(['alwaysPrepared']);
    expect(spellTags(handMade, true)).toEqual(['alwaysPrepared']);
  });
});

describe('slotLines', () => {
  it('lists levels with a maximum, then pact slots', () => {
    const lines = slotLines({
      extraSlots: noExtraSlots(),
      spellSlots: slots({ 1: { max: 4, used: 2 }, 3: { max: 2, used: 0 } }),
      pactSlots: { count: 2, level: 3, used: 1 },
    });

    expect(lines).toEqual([
      { ref: 1, level: 1, left: 2, max: 4, extra: 0 },
      { ref: 3, level: 3, left: 2, max: 2, extra: 0 },
      { ref: 'pact', level: 3, left: 1, max: 2, extra: 0 },
    ]);
  });

  it('keeps extra slots apart from the normal ones, also on a level without a maximum', () => {
    const character = {
      extraSlots: [0, 0, 1, 1, 0, 0, 0, 0, 0],
      spellSlots: slots({ 3: { max: 2, used: 2 } }),
      pactSlots: { count: 0, level: 1, used: 0 },
    };

    expect(slotLines(character)).toEqual([
      { ref: 3, level: 3, left: 0, max: 2, extra: 1 },
      { ref: 4, level: 4, left: 0, max: 0, extra: 1 },
    ]);
    expect(slotChoiceText({ kind: 'slot', level: 4 }, character, t)).toBe('Level 4 slot, 1 left');
  });

  it('leaves out pact slots with no count', () => {
    expect(slotLines({ extraSlots: noExtraSlots(), spellSlots: slots({}), pactSlots: { count: 0, level: 1, used: 0 } })).toEqual([]);
  });
});

describe('highestSlotLevel', () => {
  it('takes the highest level with a maximum, used up or not', () => {
    const character = {
      extraSlots: noExtraSlots(),
      spellSlots: slots({ 1: { max: 4, used: 0 }, 3: { max: 2, used: 2 } }),
      pactSlots: { count: 0, level: 5, used: 0 },
    };

    expect(highestSlotLevel(character)).toBe(3);
  });

  it('counts pact slots, also above the normal slots', () => {
    expect(highestSlotLevel({ extraSlots: noExtraSlots(), spellSlots: slots({}), pactSlots: { count: 2, level: 3, used: 2 } })).toBe(3);
    expect(highestSlotLevel({ extraSlots: noExtraSlots(), spellSlots: slots({ 2: { max: 3, used: 0 } }), pactSlots: { count: 1, level: 5, used: 0 } })).toBe(5);
    expect(highestSlotLevel({ extraSlots: noExtraSlots(), spellSlots: slots({ 4: { max: 1, used: 0 } }), pactSlots: { count: 1, level: 2, used: 0 } })).toBe(4);
  });

  it('gives 0 without any slots', () => {
    expect(highestSlotLevel({ extraSlots: noExtraSlots(), spellSlots: slots({}), pactSlots: { count: 0, level: 1, used: 0 } })).toBe(0);
  });

  it('leaves extra slots out', () => {
    const extra = [0, 0, 0, 0, 1, 0, 0, 0, 0];
    expect(highestSlotLevel({ extraSlots: extra, spellSlots: slots({ 2: { max: 3, used: 3 } }), pactSlots: { count: 0, level: 1, used: 0 } })).toBe(2);
    expect(highestSlotLevel({ extraSlots: extra, spellSlots: slots({}), pactSlots: { count: 0, level: 1, used: 0 } })).toBe(0);
  });
});

describe('aboveHighestSlot', () => {
  it('is true only for a level above the highest slot', () => {
    expect(aboveHighestSlot(0, 3)).toBe(false);
    expect(aboveHighestSlot(3, 3)).toBe(false);
    expect(aboveHighestSlot(4, 3)).toBe(true);
    expect(aboveHighestSlot(9, 3)).toBe(true);
  });

  it('is never true without slots', () => {
    expect(aboveHighestSlot(1, 0)).toBe(false);
    expect(aboveHighestSlot(9, 0)).toBe(false);
  });
});

describe('slotLineText', () => {
  it('words level and pact lines', () => {
    expect(slotLineText({ ref: 1, level: 1, left: 2, max: 4, extra: 0 }, t)).toBe('Level 1: 2 of 4 left');
    expect(slotLineText({ ref: 'pact', level: 3, left: 1, max: 2, extra: 0 }, t)).toBe('Pact slots, level 3: 1 of 2 left');
  });

  it('adds extra slots as their own part, and words a level with only extra slots', () => {
    expect(slotLineText({ ref: 1, level: 1, left: 4, max: 4, extra: 2 }, t)).toBe('Level 1: 4 of 4 left · 2 extra');
    expect(slotLineText({ ref: 4, level: 4, left: 0, max: 0, extra: 1 }, t)).toBe('Level 4: 1 extra');
  });

  it('words a level whose last extra slot was spent', () => {
    const spent = { extraSlots: noExtraSlots(), spellSlots: slots({ 1: { max: 4, used: 1 } }), pactSlots: { count: 2, level: 3, used: 1 } };
    expect(slotLineText(slotLineOf(spent, 4), t)).toBe('Level 4: 0 extra');
    expect(slotLineText(slotLineOf(spent, 1), t)).toBe('Level 1: 3 of 4 left');
    expect(slotLineText(slotLineOf(spent, 'pact'), t)).toBe('Pact slots, level 3: 1 of 2 left');
  });
});

describe('slotChoiceText', () => {
  const character = {
    extraSlots: noExtraSlots(),
    spellSlots: slots({ 2: { max: 3, used: 2 } }),
    pactSlots: { count: 2, level: 3, used: 0 },
  };

  it('words each slot choice', () => {
    expect(slotChoiceText({ kind: 'slot', level: 2 }, character, t)).toBe('Level 2 slot, 1 left');
    expect(slotChoiceText({ kind: 'pact' }, character, t)).toBe('Pact slot, level 3');
    expect(slotChoiceText({ kind: 'none' }, character, t)).toBe('No slot');
  });
});

describe('resourceChoiceText', () => {
  it('names the resource with what is left', () => {
    const resource: Resource = {
      id: 'r',
      name: 'Sorcery points',
      max: 5,
      used: 2,
      pool: true,
      source: null,
      recovery: { on: 'manual' },
    };

    expect(resourceChoiceText(resource, t)).toBe('Sorcery points, 3 left');
  });
});

function listed(slug: string, level: number, classes: string[] = ['cleric']): ListSpell {
  return {
    slug,
    name: slug,
    level,
    concentration: false,
    ritual: false,
    libraryRef: { packId: 'srd-5.1', entryId: `srd-5.1:spell:${slug}` },
    classes,
  };
}

function held(slug: string, level: number, patch: Partial<Spell> = {}): Spell {
  return spell(slug, level, { id: `row-${slug}`, libraryRef: { packId: 'test-book', entryId: `test-book:spell:${slug}` }, ...patch });
}

describe('shownSpells', () => {
  const list = [listed('bless', 1), listed('cure-wounds', 1, ['cleric', 'druid']), listed('aid', 2)];

  it('adds a virtual unprepared row with the list id for each list spell no stored spell holds by slug', () => {
    const rows = shownSpells([held('bless', 1, { prepared: true }), spell('Guidance', 0)], list);
    expect(rows.map((row) => [row.spell.id, row.virtual, row.classes])).toEqual([
      ['row-bless', false, ['cleric']],
      ['Guidance', false, []],
      ['list:cure-wounds', true, ['cleric', 'druid']],
      ['list:aid', true, ['cleric']],
    ]);
    expect(rows[2]?.spell).toEqual(listRow(listed('cure-wounds', 1, ['cleric', 'druid'])));
    expect(rows[2]?.spell).toMatchObject({ prepared: false, source: null, countsFor: null, notes: '' });
  });

  it('shows only the stored spells without list spells', () => {
    const stored = [held('bless', 1), spell('Guidance', 0)];
    expect(shownSpells(stored, []).map((row) => row.spell)).toEqual(stored);
  });
});

describe('castable', () => {
  it('casts a stored list spell only while it is ready, never a list row, and any other stored row', () => {
    const row = (spell: Spell, virtual = false) => castable({ spell, virtual });
    const revivify = spell('Revivify', 3, { id: 'list:revivify', notes: 'Diamonds' });
    expect(row(revivify)).toBe(false);
    expect(row({ ...revivify, prepared: true })).toBe(true);
    expect(row({ ...revivify, alwaysPrepared: true })).toBe(true);
    expect(row(listRow(listed('revivify', 3)), true)).toBe(false);
    expect(row(held('revivify', 3))).toBe(true);
    expect(row(spell('Guidance', 0, { id: 'list:guidance' }))).toBe(true);
  });
});

describe('summonsWaitText', () => {
  const FAMILIAR = 'srd-5.1:spell:find-familiar';
  const familiar: CompanionGrant = {
    key: `${FAMILIAR}#familiar`,
    name: 'Find Familiar',
    role: 'familiar',
    source: { id: FAMILIAR, name: 'Find Familiar', level: null },
    level: 3,
    classId: null,
    state: null,
    filter: { slugs: ['owl'] },
    rules: [],
    spellcasting: null,
    spellLevel: 1,
  };
  const findFamiliar = spell('Find Familiar', 1, { libraryRef: { packId: 'srd-5.1', entryId: FAMILIAR } });

  it('keeps Cast off for a spell that summons until the companions have loaded', () => {
    expect(summonsWaitText(findFamiliar, [familiar], 'loading', t)).toBe('Wait until the companions have loaded.');
    expect(summonsWaitText(findFamiliar, [familiar], 'failed', t)).toBe('The companions could not be loaded.');
    expect(summonsWaitText(findFamiliar, [familiar], 'ready', t)).toBeNull();
  });

  it('leaves a spell that summons nothing as it was', () => {
    expect(summonsWaitText(spell('Shield', 1), [familiar], 'loading', t)).toBeNull();
    expect(summonsWaitText(findFamiliar, [], 'failed', t)).toBeNull();
  });
});

describe('shownGroups', () => {
  it('groups the rows by level with names sorted, so each level counts the rows shown', () => {
    const rows = shownSpells([held('bless', 1, { prepared: true }), spell('Guidance', 0)], [listed('aid', 2), listed('bane', 1)]);
    expect(shownGroups(rows).map((group) => [group.level, group.rows.map((row) => row.spell.name)])).toEqual([
      [0, ['Guidance']],
      [1, ['bane', 'bless']],
      [2, ['aid']],
    ]);
  });
});

describe('sameDrawnSpell', () => {
  it('ignores what a row does not draw, and sees the prepared mark', () => {
    const row = listRow(listed('bless', 1));
    expect(sameDrawnSpell(row, listRow(listed('bless', 1)))).toBe(true);
    expect(sameDrawnSpell(row, { ...row, notes: 'Two targets' })).toBe(true);
    expect(sameDrawnSpell(row, { ...row, prepared: true })).toBe(false);
  });
});

describe('over lines', () => {
  const over = [
    { key: 'cleric', name: 'Cleric', have: 9, max: 8 },
    { key: 'druid', name: 'Druid', have: 5, max: 4 },
  ];

  it('names the class in the warning box only when more than one class prepares', () => {
    expect(overBoxLines(over.slice(0, 1), false, t)).toEqual(['9 prepared, maximum 8.']);
    expect(overBoxLines(over, true, t)).toEqual(['Cleric: 9 prepared, maximum 8.', 'Druid: 5 prepared, maximum 4.']);
  });

  it('names the class in the dialog only when more than one class prepares', () => {
    expect(overDialogLines(over.slice(0, 1), false, t)).toEqual(['That makes 9 prepared. Your maximum is 8.']);
    expect(overDialogLines(over, true, t)).toEqual([
      'Cleric: that makes 9 prepared. Your maximum is 8.',
      'Druid: that makes 5 prepared. Your maximum is 4.',
    ]);
  });
});

describe('countsForChoices', () => {
  const classes = [
    { key: 'cleric', name: 'Cleric' },
    { key: 'druid', name: 'Druid' },
  ];

  it("puts the rules' pick first under its class name, then the other classes", () => {
    expect(countsForChoices(classes, 'druid')).toEqual([
      { value: null, name: 'Druid' },
      { value: 'cleric', name: 'Cleric' },
    ]);
    expect(countsForChoices(classes, 'cleric')).toEqual([
      { value: null, name: 'Cleric' },
      { value: 'druid', name: 'Druid' },
    ]);
  });

  it('falls back on the first class, and offers nothing without classes', () => {
    expect(countsForChoices(classes, 'wizard')[0]).toEqual({ value: null, name: 'Cleric' });
    expect(countsForChoices([], 'cleric')).toEqual([]);
  });
});

describe('countsForValue', () => {
  const choices = [
    { value: null, name: 'Cleric' },
    { value: 'druid', name: 'Druid' },
  ];

  it("keeps an offered class and turns the rules' pick or an unknown class into null", () => {
    expect(countsForValue('druid', choices)).toBe('druid');
    expect(countsForValue('cleric', choices)).toBeNull();
    expect(countsForValue('wizard', choices)).toBeNull();
    expect(countsForValue(null, choices)).toBeNull();
  });
});

describe('keptWhenPreparedOnly', () => {
  it('keeps cantrips, always prepared and prepared spells', () => {
    expect(keptWhenPreparedOnly(spell('Guidance', 0))).toBe(true);
    expect(keptWhenPreparedOnly(spell('Bless', 1, { prepared: true }))).toBe(true);
    expect(keptWhenPreparedOnly(spell('Bless', 1, { alwaysPrepared: true }))).toBe(true);
    expect(keptWhenPreparedOnly(spell('Bless', 1))).toBe(false);
  });
});

describe('temporaryGainText', () => {
  it('says what the cast gave, or what was kept', () => {
    expect(temporaryGainText({ kind: 'gained', amount: 7, temporary: 7 }, t)).toBe('Gained 7 temporary hit points.');
    expect(temporaryGainText({ kind: 'gained', amount: 1, temporary: 1 }, t)).toBe('Gained 1 temporary hit point.');
    expect(temporaryGainText({ kind: 'kept', amount: 6, temporary: 9 }, t)).toBe('Kept 9 temporary hit points. The spell gave 6.');
  });
});
