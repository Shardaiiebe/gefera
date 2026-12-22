import { describe, expect, it } from 'vitest';
import { actionGroups } from '@/actions/actionsView';
import { joinedUndo, undoAfter, undoChange } from '@/characters/undo';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { playStateOf } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import type { PlayAction } from '@/characters/undo';
import { slugOf } from '@/domain/library';
import { setCondition } from './conditions';
import { fittingCreatures } from './creatureFilter';
import type { AutomatedCharacter, Sheet } from './derive';
import { applyForm, damageInForm, formMaxHitPoints, formRules, healHolder, startForm } from './form';
import { lineHealDice } from './lineHeal';
import { spendLine } from './lineUse';
import { materializeWithSheet } from './materialize';
import { dawn, longRest, shortRest } from './rests';
import { endState } from './states';
import { testName } from './testLibrary';

const t = i18n.t;
const rules = coreRules();
const { library } = rules;
const context = { library, items: [] };
const shape = `${refIn(rules, 'feature', 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed').entryId}#beast-shape`;
const usesId = `${refIn(rules, 'feature', 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed').entryId}#wild-shape`;

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

function druid(level: number, play: Partial<Character> = {}, circle: string | null = null): { character: Character; sheet: Sheet } {
  const character: AutomatedCharacter = {
    ...newCharacter({ id: 'druid', campaignId: 'k1', name: testName('Druid'), now: 1 }),
    hitPoints: { current: 99, max: 99, temporary: 0 },
    ...play,
    build: {
      ...newBuild({ str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 8 }),
      race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
      classes: [
        {
          class: refIn(rules, 'class', 'druid'),
          subclass: circle === null ? null : refIn(rules, 'subclass', circle),
          levels: levels(level),
          spellsKnown: [],
        },
      ],
    },
  };
  const { character: stored, sheet } = materializeWithSheet(character, library, []);
  if (sheet === null) {
    throw new Error('The druid is filled in from the rules.');
  }
  return { character: stored, sheet };
}

function creature(slug: string) {
  const entry = library.bySlug('creature', slug);
  if (entry === undefined) {
    throw new Error(`No creature ${slug}.`);
  }
  return entry;
}

// A play change as the sheet saves it, and its Undo.
function played(before: Character, after: Character, action: PlayAction) {
  const change = { field: 'play', value: playStateOf(after) } as const;
  const saved = applyChange(before, change, context);
  const undo = undoAfter(before, change, action);
  if (undo === null) {
    throw new Error('A play change can be undone.');
  }
  return { saved, undone: applyChange(saved, undoChange(undo), context) };
}

function inWolf(play: Partial<Character> = {}) {
  const { character, sheet } = druid(2, play);
  const wolf = creature('wolf');
  const started = startForm(character, shape, [{ id: usesId, amount: 1 }], 'wolf', formMaxHitPoints(wolf.entry, shape, character, sheet), sheet.states);
  if (!started.ok) {
    throw new Error('The druid can be a wolf.');
  }
  return { before: character, sheet, ...played(character, started.character, { kind: 'resource', name: 'Wild Shape' }) };
}

describe('Wild Shape in the SRD pack', () => {
  it("derives the form with the pick's filter at the druid level, and the line that starts it", () => {
    const { sheet } = druid(2);
    expect(sheet.states.find((state) => state.id === shape)).toMatchObject({
      name: 'Wild Shape',
      active: false,
      pick: null,
      form: { creatures: { types: ['beast'], maxChallenge: ['1/4', '1/4', '1/4', '1/2', '1/2', '1/2', '1/2', '1'], swimFrom: 4, flyFrom: 8, swarms: false }, level: 2, picked: null },
    });
    const line = sheet.actions.find((action) => action.starts === shape);
    expect(line).toMatchObject({ name: 'Wild Shape', creatures: null, notes: [{ label: 'Lasts', value: '1 hour' }] });
    const row = actionGroups(sheet, druid(2).character.resources, t)
      .flatMap((group) => group.rows)
      .find((each) => each.starts?.id === shape);
    expect(row?.starts?.form).toEqual({ creatures: sheet.states.find((state) => state.id === shape)?.form?.creatures, level: 2 });
  });

  it("starts the form at the wolf's hit points, and Undo takes it back with the use", () => {
    const { before, saved, undone } = inWolf();
    expect(saved).toMatchObject({ states: [shape], statePicks: { [shape]: 'wolf' }, formHitPoints: { current: 11 }, hitPoints: before.hitPoints });
    expect(saved.resources.find((resource) => resource.id === usesId)?.used).toBe(1);
    expect(undone).toMatchObject({ states: [], statePicks: {}, formHitPoints: null });
    expect(undone.resources.find((resource) => resource.id === usesId)?.used).toBe(0);
  });

  it("has the Circle of Hides' Swift Shape spend the same uses and start the same form", () => {
    const { sheet } = druid(2, {}, 'hides');
    expect(sheet.actions.find((line) => line.name === 'Swift Shape')).toMatchObject({ type: 'bonus', costs: [{ resource: usesId, amount: 1 }], starts: shape });
  });

  it('carries damage past 0 over to the druid, and Undo brings the form back', () => {
    const { saved, sheet } = inWolf();
    const result = damageInForm(saved, 15, shape, sheet.states);
    expect(result).toMatchObject({ ended: true, carried: 4 });
    const hit = played(saved, result.character, { kind: 'damage' });
    expect(hit.saved).toMatchObject({ states: [], statePicks: {}, formHitPoints: null, hitPoints: { current: saved.hitPoints.current - 4 } });
    expect(hit.undone).toMatchObject({ states: [shape], statePicks: { [shape]: 'wolf' }, formHitPoints: { current: 11 }, hitPoints: saved.hitPoints });
  });
});

describe('a form holds only with its hit points', () => {
  it('drops the pool when the form ends by hand', () => {
    const { saved, sheet } = inWolf();
    const ended = played(saved, endState(saved, shape, sheet.states), { kind: 'endState', name: 'Wild Shape' });
    expect(ended.saved).toMatchObject({ states: [], statePicks: {}, formHitPoints: null });
    expect(ended.undone).toMatchObject({ states: [shape], formHitPoints: { current: 11 } });
  });

  it('drops the form and its pool when the druid falls unconscious', () => {
    const { saved } = inWolf();
    expect(played(saved, setCondition(saved, 'unconscious', true), { kind: 'conditions' }).saved).toMatchObject({
      states: [],
      statePicks: {},
      formHitPoints: null,
    });
  });

  it('drops a form without a pool, and a pool without a form', () => {
    const { saved } = inWolf();
    expect(applyChange(saved, { field: 'play', value: { ...playStateOf(saved), formHitPoints: null } }, context)).toMatchObject({
      states: [],
      statePicks: {},
      formHitPoints: null,
    });
    const { character } = druid(2);
    expect(applyChange(character, { field: 'play', value: { ...playStateOf(character), formHitPoints: { current: 5 } } }, context).formHitPoints).toBeNull();
  });

  it('drops a form whose pool is at 0', () => {
    const { saved } = inWolf();
    expect(applyChange(saved, { field: 'play', value: { ...playStateOf(saved), formHitPoints: { current: 0 } } }, context)).toMatchObject({
      states: [],
      statePicks: {},
      formHitPoints: null,
    });
  });

  it('ends the form at any rest and at dawn', () => {
    const { saved } = inWolf();
    const rested = longRest(saved, {});
    const shortRested = shortRest(saved, { hitDiceSpent: { d6: 0, d8: 0, d10: 0, d12: 0 }, hitPointsRegained: 0, entered: {} });
    expect(rested.ok && rested.character).toMatchObject({ states: [], formHitPoints: null });
    expect(shortRested.ok && shortRested.character).toMatchObject({ states: [], formHitPoints: null });
    expect(dawn(saved, {})).toMatchObject({ states: [], formHitPoints: null });
  });
});

// A druid in the form of the creature, its sheet in the form and the form's view as the sheet shows it.
function inForm(level: number, slug: string, circle: string | null = null) {
  const { character, sheet } = druid(level, {}, circle);
  const entry = creature(slug);
  const started = startForm(character, shape, [], slug, formMaxHitPoints(entry.entry, shape, character, sheet), sheet.states);
  if (!started.ok) {
    throw new Error(`The druid can be a ${slug}.`);
  }
  const held = applyChange(character, { field: 'play', value: playStateOf(started.character) }, context);
  const { sheet: plain } = materializeWithSheet(held, library, []);
  if (plain === null) {
    throw new Error('The druid is filled in from the rules.');
  }
  return { held, sheet: plain, view: applyForm(plain, entry.entry, held, formRules(shape, plain.creatureRules)) };
}

describe('the Circle of Hides in the test-extras pack', () => {
  // The creatures Use on the line offers, by slug.
  function offered(level: number, circle: string | null, line: string) {
    const { character, sheet } = druid(level, {}, circle);
    const row = actionGroups(sheet, character.resources, t)
      .flatMap((group) => group.rows)
      .find((each) => each.name === line);
    const form = row?.starts?.form ?? null;
    if (row === undefined || form === null) {
      throw new Error(`No line ${line} that starts a form.`);
    }
    return { row, slugs: fittingCreatures(rules.entries, form.creatures, form.level).map(slugOf) };
  }

  it('offers a plain druid at 2nd only beasts up to challenge 1/4', () => {
    const { slugs } = offered(2, null, 'Wild Shape');
    expect(slugs).toContain('wolf');
    expect(slugs).not.toContain('brown-bear');
  });

  it('offers a Hides druid at 2nd beasts up to challenge 1/2 without swimming or flying speeds, from either line', () => {
    const bonus = offered(2, 'hides', 'Swift Shape').slugs;
    expect(offered(2, 'hides', 'Wild Shape').slugs).toEqual(bonus);
    expect(bonus).toEqual(expect.arrayContaining(['wolf', 'black-bear', 'ape']));
    for (const slug of ['brown-bear', 'crocodile', 'giant-wasp', 'swarm-of-quippers']) {
      expect(bonus).not.toContain(slug);
    }
  });

  it('keeps its own limits as the challenge grows: swimming from 3rd, challenge 1 from 4th, challenge 2 and flying from 7th', () => {
    const third = offered(3, 'hides', 'Swift Shape').slugs;
    expect(third).toContain('crocodile');
    expect(third).not.toContain('giant-wasp');
    expect(third).not.toContain('brown-bear');
    const fourth = offered(4, 'hides', 'Swift Shape').slugs;
    expect(fourth).toEqual(expect.arrayContaining(['brown-bear', 'giant-toad']));
    expect(fourth).not.toContain('giant-eagle');
    expect(fourth).not.toContain('giant-elk');
    const seventh = offered(7, 'hides', 'Swift Shape').slugs;
    expect(seventh).toEqual(expect.arrayContaining(['giant-elk', 'polar-bear', 'giant-eagle']));
    expect(seventh).not.toContain('giant-scorpion');
    expect(seventh).not.toContain('swarm-of-poisonous-snakes');
  });

  it('offers only its two elementals from Elder Shape at 9th, for a single use', () => {
    const { row, slugs } = offered(9, 'hides', 'Elder Shape');
    expect(slugs.sort()).toEqual(['earth-elemental', 'fire-elemental']);
    expect(row.costs.map(({ resource, amount }) => [resource.id, amount])).toEqual([[usesId, 1]]);
    expect(row.slot).toBeNull();
    expect(row.starts?.id).toBe(shape);
  });

  it('shows Mend in beast form only in a form, for a slot, with how much it heals', () => {
    expect(druid(2, {}, 'hides').sheet.actions.find((line) => line.name === 'Mend in beast form')).toBeUndefined();
    const { held, sheet, view } = inForm(2, 'black-bear', 'hides');
    expect(sheet.actions.find((line) => line.name === 'Mend in beast form')).toMatchObject({
      type: 'bonus',
      slot: 1,
      heal: { dice: '1d6', flat: 0, perSlotLevel: true },
      notes: [],
    });
    const rows = actionGroups(sheet, held.resources, t, view).flatMap((group) => group.rows);
    expect(rows.find((row) => row.name === 'Mend in beast form')?.details).toContain('Hit points regained: 1d6 per slot level');
  });

  it('heals the form by 1d6 per level of the spent slot up to its maximum, and one Undo takes back the slot and the healing', () => {
    const { held, sheet } = inForm(5, 'brown-bear', 'hides');
    const heal = sheet.actions.find((line) => line.name === 'Mend in beast form')?.heal ?? null;
    if (heal === null) {
      throw new Error('Mend in beast form heals.');
    }
    expect(lineHealDice(heal, 3)).toBe('3d6');
    const hurt = { ...held, formHitPoints: { current: 10 } };
    const spent = spendLine(hurt, [], { kind: 'slot', level: 3 });
    if (!spent.ok) {
      throw new Error('The druid has a 3rd level slot.');
    }
    const max = formMaxHitPoints(creature('brown-bear').entry, shape, held, sheet);
    const healed = healHolder(spent.character, 40, max);
    expect(healed.formHitPoints).toEqual({ current: max });
    expect(healed.hitPoints).toEqual(hurt.hitPoints);
    const action: PlayAction = { kind: 'resource', name: 'Mend in beast form' };
    const use = undoAfter(hurt, { field: 'play', value: playStateOf(spent.character) }, action);
    const joined = joinedUndo(use, undoAfter(spent.character, { field: 'play', value: playStateOf(healed) }, action));
    if (joined === null) {
      throw new Error('The heal can be undone.');
    }
    expect(applyChange(healed, undoChange(joined), context)).toEqual(hurt);
  });

  it("makes the form's attacks magical from 5th", () => {
    const magical = (level: number) => {
      const { held, sheet, view } = inForm(level, 'brown-bear', 'hides');
      return actionGroups(sheet, held.resources, t, view)
        .flatMap((group) => group.rows)
        .filter((row) => row.key.startsWith('formAttack:'))
        .map((row) => row.details.includes('Magical'));
    };
    expect(magical(4)).toEqual([false, false]);
    expect(magical(5)).toEqual([true, true]);
  });
});

describe('Beast Spells in the SRD pack', () => {
  const casting = (level: number) => {
    const { held, sheet, view } = inForm(level, 'wolf');
    const rows = actionGroups(sheet, held.resources, t, view).flatMap((group) => group.rows);
    return { canCast: view.numbers.canCast, spellRows: rows.filter((row) => row.key.startsWith('spells:')).length };
  };

  it('lets a druid cast in a form from 18th, and not before', () => {
    expect(casting(17)).toEqual({ canCast: false, spellRows: 0 });
    expect(casting(18)).toEqual({ canCast: true, spellRows: 1 });
  });
});

describe('recent forms', () => {
  it('puts the started form first, and Undo takes it back off', () => {
    const { saved, undone } = inWolf({ recentForms: ['brown-bear'] });
    expect(saved.recentForms).toEqual(['wolf', 'brown-bear']);
    expect(undone.recentForms).toEqual(['brown-bear']);
  });

  it('keeps the list through End, the form dropping to 0, any rest and a switch to manual', () => {
    const { saved, sheet } = inWolf({ recentForms: ['brown-bear'] });
    const kept = ['wolf', 'brown-bear'];
    expect(played(saved, endState(saved, shape, sheet.states), { kind: 'endState', name: 'Wild Shape' }).saved.recentForms).toEqual(kept);
    expect(damageInForm(saved, 15, shape, sheet.states).character.recentForms).toEqual(kept);
    const rested = longRest(saved, {});
    expect(rested.ok && rested.character.recentForms).toEqual(kept);
    expect(dawn(saved, {}).recentForms).toEqual(kept);
    expect(applyChange(saved, { field: 'manualToggle', value: { to: 'manual' } }, context).recentForms).toEqual(kept);
  });
});
