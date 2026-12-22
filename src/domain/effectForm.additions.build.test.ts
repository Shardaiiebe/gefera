import { describe, expect, it } from 'vitest';
import { actionGroups, usable } from '@/actions/actionsView';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type AutomatedCharacter, type Sheet } from '@/rules/derive';
import { endState, startState } from '@/rules/states';
import { testItem, testName } from '@/rules/testLibrary';
import { newBuild, newCharacter, type BuildLevel } from './character';
import { choiceIdsFor } from './choiceIds';
import { blankEffectForm, parseEffectForm, type EffectForm, type FormOf, type ReferenceForm } from './effectForm';
import type { Effect } from './effects';
import { blankHomebrewForm, homebrewFormFrom, parseHomebrewForm, type HomebrewForm } from './homebrewForm';
import { libraryOf } from './library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId } from './pack';

const PACK = 'homebrew-dm';
const SCORES = { str: 10, dex: 14, con: 13, int: 10, wis: 16, cha: 12 };
const RIPTIDE = 'tide-channel-divinity-riptide';
const IN_RIPTIDE = `${RIPTIDE}#riptide`;

// Each effect as its form saves it, the ids it gives avoiding those made before it, as the Effects group does.
function madeInForms(forms: readonly EffectForm[]): Effect[] {
  return forms.reduce<Effect[]>((made, form) => {
    const parsed = parseEffectForm(form, choiceIdsFor([made], [], 'entry'));
    if (!parsed.ok) {
      throw new Error(`The effect form did not parse: ${JSON.stringify(parsed)}`);
    }
    return [...made, parsed.effect];
  }, []);
}

function form<K extends 'state' | 'action' | 'note' | 'stateChange'>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const own = (id: string): ReferenceForm => ({ of: 'own', owner: null, id });
const riptide: ReferenceForm = { of: 'other', owner: RIPTIDE, id: 'riptide' };
const text = (value: string) => [{ level: '1', value }];

const HOOD_NOTE = 'Others have disadvantage on Perception checks to spot you. You can Hide as a bonus action in dim light.';
const SHADOW_NOTES = {
  'Thin thread': 'Riptide also ends if your concentration breaks or the shadow drops to 0 hit points.',
  Concentration: 'One concentration roll covers you and the shadow.',
  Telepathy: 'Within 60 feet you give the shadow orders in your mind. Moving it needs no bonus action.',
  Initiative: 'The shadow acts on your initiative, right after you. With no orders it uses the Dodge action and keeps clear of danger.',
};

// The made-up "Gloam Cloak", from its text, one form at a time.
const effects = madeInForms([
  form('state', { name: 'Hood up' }),
  form('action', { type: 'action', name: 'Draw the hood', starts: own('hood-up'), unlessState: riptide }),
  form('note', { label: 'Hood up', steps: text(HOOD_NOTE), line: 'Hide', state: own('hood-up') }),
  form('action', { type: 'bonus', name: 'Hide', state: own('hood-up'), unlessState: riptide }),
  form('action', { type: 'bonus', name: 'Turn the weave', unlessState: riptide }),
  form('note', { label: 'Turn the weave', steps: text('Make the cloak look plain, fine or worn, in any colour.'), line: 'Turn the weave' }),
  form('stateChange', { target: riptide, lasts: '10 minutes', drops: ['Steer the current'] }),
  ...Object.entries(SHADOW_NOTES).map(([label, value]) => form('note', { label, steps: text(value), state: riptide })),
  form('action', { type: 'action', name: 'Borrowed eyes', state: riptide }),
]);

function cloakEntry() {
  const blank = blankHomebrewForm('magic-item', []);
  if (blank.type !== 'magic-item') {
    throw new Error('A blank magic item form is a magic item form.');
  }
  const homebrew: HomebrewForm = {
    ...blank,
    name: 'Gloam Cloak',
    kind: 'wondrous',
    rarity: 'rare',
    attunement: true,
    effects,
    description: 'Grey wool that drinks the light around it.',
  };
  const stamp = { id: homebrewEntryId(PACK, 'magic-item', 'gloam-cloak'), packId: PACK, createdAt: 1, updatedAt: 1 };
  const result = parseHomebrewForm(homebrew, stamp, null);
  if (!result.ok || result.entry.type !== 'magic-item') {
    throw new Error(`The cloak did not parse: ${JSON.stringify(result)}`);
  }
  return { entry: result.entry, stamp };
}

const { entry: cloak, stamp } = cloakEntry();
const rules = coreRules();
const library = libraryOf([...rules.entries, cloak], [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const levels: BuildLevel[] = [1, 2, 3].map((characterLevel) => ({
  characterLevel,
  hitPoints: { kind: characterLevel === 1 ? 'max' : 'average' },
  improvement: null,
}));
const cleric: AutomatedCharacter = {
  ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
  build: {
    ...newBuild(SCORES),
    race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
    classes: [{ class: refIn(rules, 'class', 'cleric'), subclass: refIn(rules, 'subclass', 'tide'), levels, spellsKnown: [] }],
  },
};
const attuned = testItem(library, 'gloam-cloak', 'hero', true, { attuned: true });
const riptideState = `${refIn(rules, 'feature', RIPTIDE).entryId}#riptide`;
const hoodUp = `item:${attuned.id}#hood-up`;
const CLOAK_LINES = ['Draw the hood', 'Hide', 'Turn the weave'];
const RIPTIDE_LINE = 'Channel Divinity: Riptide';

const sheetIn = (states: string[], item = attuned) => derive({ ...cleric, states }, library, [item]);
const lineNames = (sheet: Sheet) => sheet.actions.map((line) => line.name);
const cloakNotes = (sheet: Sheet) => sheet.features.find((feature) => feature.id === `item:${attuned.id}`)?.notes.map((note) => note.label) ?? [];
const lineNotes = (sheet: Sheet, names: readonly string[]) =>
  names.map((name) => sheet.actions.find((line) => line.name === name)?.notes.map((note) => note.label));
const stateOf = (sheet: Sheet, id: string) => sheet.states.find((state) => state.id === id);
const rowsOf = (sheet: Sheet) => actionGroups(sheet, [], i18n.t).flatMap((group) => group.rows);

describe('the "Gloam Cloak" cloak made in the forms', () => {
  it('is a rare wondrous item needing attunement, with the effects its forms give', () => {
    expect(cloak.entry).toMatchObject({ name: 'Gloam Cloak', kind: 'wondrous', rarity: 'rare', attunement: { required: true, by: null } });
    expect(cloak.entry.effects).toEqual([
      { kind: 'state', id: 'hood-up', name: 'Hood up' },
      { kind: 'action', type: 'action', name: 'Draw the hood', starts: '#hood-up', unlessState: IN_RIPTIDE },
      { kind: 'note', label: 'Hood up', perLevel: [HOOD_NOTE], line: 'Hide', state: '#hood-up' },
      { kind: 'action', type: 'bonus', name: 'Hide', state: '#hood-up', unlessState: IN_RIPTIDE },
      { kind: 'action', type: 'bonus', name: 'Turn the weave', unlessState: IN_RIPTIDE },
      { kind: 'note', label: 'Turn the weave', perLevel: ['Make the cloak look plain, fine or worn, in any colour.'], line: 'Turn the weave' },
      { kind: 'stateChange', of: IN_RIPTIDE, lasts: '10 minutes', drops: ['Steer the current'] },
      ...Object.entries(SHADOW_NOTES).map(([label, value]) => ({ kind: 'note', label, perLevel: [value], state: IN_RIPTIDE })),
      { kind: 'action', type: 'action', name: 'Borrowed eyes', state: IN_RIPTIDE },
    ]);
  });

  it('saves back the same entry from its form', () => {
    const again = parseHomebrewForm(homebrewFormFrom(cloak), stamp, cloak);
    expect(again.ok && again.entry).toEqual(cloak);
  });

  it('gives a level 3 Tide cleric its lines and a 10 minute Riptide without Steer the current, the shadow notes only in it', () => {
    const sheet = sheetIn([]);
    expect(lineNames(sheet)).toEqual(expect.arrayContaining(['Draw the hood', 'Turn the weave', 'Channel Divinity: Riptide']));
    expect(lineNames(sheet).filter((name) => ['Steer the current', 'Hide', 'Borrowed eyes'].includes(name))).toEqual([]);
    expect(sheet.actions.find((line) => line.name === 'Draw the hood')).toMatchObject({ starts: hoodUp, offIn: null });
    expect(stateOf(sheet, riptideState)).toMatchObject({ name: 'Riptide', active: false, lasts: '10 minutes' });
    expect(stateOf(sheet, hoodUp)).toMatchObject({ name: 'Hood up', active: false, lasts: null });
    expect(cloakNotes(sheet)).toEqual(['Turn the weave']);
    expect(lineNotes(sheet, ['Draw the hood', 'Turn the weave'])).toEqual([[], ['Turn the weave']]);
    expect(sheet.warnings).toEqual([]);
  });

  it('pulls the hood up with its line and down again, its note and Hide only while it is up', () => {
    const started = startState(cleric, hoodUp, []);
    if (!started.ok) {
      throw new Error(`The hood did not go up: ${started.reason}`);
    }
    const up = sheetIn(started.character.states);
    expect(stateOf(up, hoodUp)?.active).toBe(true);
    expect(stateOf(up, hoodUp)?.gives).toEqual(
      expect.arrayContaining([
        { kind: 'note', label: 'Hood up', value: HOOD_NOTE },
        { kind: 'action', type: 'bonus', name: 'Hide' },
      ]),
    );
    expect(cloakNotes(up)).toEqual(['Hood up', 'Turn the weave']);
    expect(lineNotes(up, CLOAK_LINES)).toEqual([[], ['Hood up'], ['Turn the weave']]);
    expect(up.actions.find((line) => line.name === 'Hide')).toMatchObject({ type: 'bonus', offIn: null });

    const down = sheetIn(endState(started.character, hoodUp, up.states).states);
    expect(stateOf(down, hoodUp)?.active).toBe(false);
    expect(cloakNotes(down)).not.toContain('Hood up');
    expect(lineNames(down)).not.toContain('Hide');
  });

  it('keeps the cloak lines while Riptide holds, without Use and saying why, but the hood can still come down', () => {
    const inRiptide = sheetIn([riptideState, hoodUp]);
    expect(stateOf(inRiptide, riptideState)).toMatchObject({ active: true, lasts: '10 minutes' });
    expect(inRiptide.actions.filter((line) => CLOAK_LINES.includes(line.name)).map((line) => [line.name, line.offIn])).toEqual([
      ['Draw the hood', 'Riptide'],
      ['Hide', 'Riptide'],
      ['Turn the weave', 'Riptide'],
    ]);
    expect(lineNames(inRiptide)).not.toContain('Steer the current');
    const rows = rowsOf(inRiptide);
    const row = (name: string) => rows.find((candidate) => candidate.name === name);
    expect(row('Turn the weave')).toMatchObject({ blocked: { kind: 'offIn', state: 'Riptide' } });
    expect(row('Turn the weave')?.details.at(-1)).toBe('Not while Riptide');
    expect([row('Turn the weave'), row('Hide')].map((each) => each !== undefined && usable(each))).toEqual([false, false]);
    const drawHood = row('Draw the hood');
    expect(drawHood).toMatchObject({ starts: { id: hoodUp, active: true }, blocked: { kind: 'offIn' } });
    expect(drawHood !== undefined && usable(drawHood)).toBe(true);
    expect(row('Borrowed eyes')).toMatchObject({ blocked: null });
    expect(cloakNotes(inRiptide)).toEqual(['Hood up', 'Turn the weave', ...Object.keys(SHADOW_NOTES)]);
    expect(lineNotes(inRiptide, [...CLOAK_LINES, 'Borrowed eyes', RIPTIDE_LINE])).toEqual([[], ['Hood up'], ['Turn the weave'], [], Object.keys(SHADOW_NOTES)]);
    expect(row(RIPTIDE_LINE)?.details).toEqual(Object.entries(SHADOW_NOTES).map(([label, value]) => `${label}: ${value}`));
    expect(row('Borrowed eyes')?.details).toEqual([]);
    expect(row('Turn the weave')?.details).toEqual(['Turn the weave: Make the cloak look plain, fine or worn, in any colour.', 'Not while Riptide']);
    expect(stateOf(inRiptide, riptideState)?.gives).toEqual(
      expect.arrayContaining([
        ...Object.entries(SHADOW_NOTES).map(([label, value]) => ({ kind: 'note', label, value })),
        { kind: 'action', type: 'action', name: 'Borrowed eyes' },
      ]),
    );
  });

  it('gives Riptide back its 3 rounds and Steer the current without attunement', () => {
    const unattuned = sheetIn([], { ...attuned, attuned: false });
    expect(stateOf(unattuned, riptideState)?.lasts).toBe('3 rounds');
    expect(lineNames(unattuned)).toContain('Steer the current');
    expect(lineNames(unattuned).filter((name) => CLOAK_LINES.includes(name))).toEqual([]);
    expect(stateOf(unattuned, hoodUp)).toBeUndefined();
  });

  it('warns of a note going with a line the cloak no longer has, and shows it on its first line', () => {
    const renamed = {
      ...cloak,
      entry: { ...cloak.entry, effects: cloak.entry.effects.map((effect) => (effect.kind === 'action' && effect.name === 'Turn the weave' ? { ...effect, name: 'Restyle' } : effect)) },
    };
    const renamedLibrary = libraryOf([...rules.entries, renamed], [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
    const sheet = derive({ ...cleric, states: [] }, renamedLibrary, [testItem(renamedLibrary, 'gloam-cloak', 'hero', true, { attuned: true })]);
    expect(lineNotes(sheet, ['Draw the hood', 'Restyle'])).toEqual([['Turn the weave'], []]);
    const source = sheet.features.find((feature) => feature.name === 'Gloam Cloak')?.source;
    expect(source).toMatchObject({ name: 'Gloam Cloak' });
    expect(sheet.warnings).toEqual([{ kind: 'missingLine', name: 'Turn the weave', source }]);
  });
});
