import { describe, expect, it } from 'vitest';
import { choiceOptions as offeredOptions, type Rules } from '@/creation/draftBuild';
import { newBuild, newCharacter, type BuildClass, type BuildLevel } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, libraryRefOf, type EntryType, type FeatureEntry, type LibraryEntry, type LibraryEntryOf } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { TEST_FEATS_RULE_ID, testName } from '@/rules/testLibrary';
import {
  firstRefusal,
  groupTarget,
  levelUpPlan,
  lostPicks,
  newLevelUpDraft,
  offeredSpellsKnown,
  stepRefusal,
  targetId,
  withDraftPick,
  withDraftSwap,
  withGroupTarget,
  type LevelUpDraft,
  type LevelUpPlan,
  type LevelUpStep,
  type SwapGroupStep,
} from './levelUpPlan';
import { levelUpSummary } from './levelUpSummary';
import { refusalText, summaryRowText, swapTargetText } from './levelUpText';
import { coreRules, refIn } from './testRules';

const PACK = 'test-options';
const RULE = `${PACK}:rule:class-variants`;
const core = coreRules();

function optionFeature(slug: string, name: string, owner: FeatureEntry['owner'], level: number | null, patch: Partial<FeatureEntry> = {}): LibraryEntry {
  const id = `${PACK}:feature:${slug}`;
  return {
    id,
    packId: PACK,
    type: 'feature',
    entry: {
      id,
      name,
      edition: '2014',
      source: { book: 'Test options', page: null },
      facts: [],
      text: [],
      rule: null,
      effects: [],
      owner,
      level,
      parent: null,
      requires: null,
      ...patch,
    },
  };
}

function optionFeat(slug: string, name: string, effects: Effect[]): LibraryEntry {
  const id = `${PACK}:feat:${slug}`;
  return {
    id,
    packId: PACK,
    type: 'feat',
    entry: {
      id,
      name,
      edition: '2014',
      source: { book: 'Test options', page: null },
      facts: [],
      text: [],
      rule: FEATS_RULE_ID,
      effects,
      prerequisite: null,
      requires: null,
    },
  };
}

const one = { kind: 'fixed', value: 1 } as const;
// Made-up class variants: at a level that grants an Ability Score Improvement, one of the holder's swaps.
const reshapingSwap = (of: string): Effect => ({ kind: 'swap', of, at: 'asiLevels', group: 'reshaping' });
const arcaneReshaping = optionFeature('sorcerer-arcane-reshaping', 'Arcane Reshaping', { type: 'class', slug: 'sorcerer' }, 4, {
  rule: RULE,
  effects: [reshapingSwap('metamagic-1#option'), reshapingSwap('cantrips')],
});
const sidestep = optionFeature('tactician-gambits-sidestep', 'Gambits: Sidestep', { type: 'subclass', slug: 'tactician' }, 3, {
  parent: 'tactician-gambits',
});
const hexDabbler = optionFeat('hex-dabbler', 'Hex Dabbler', [
  { kind: 'choose', id: 'invocations', count: one, of: { type: 'feature', from: { childrenOf: 'eldritch-invocations' } }, swap: 'eachLevel' },
]);
const pactReshaping = optionFeature('warlock-pact-reshaping', 'Pact Reshaping', { type: 'class', slug: 'warlock' }, 4, {
  rule: RULE,
  effects: [
    reshapingSwap('cantrips'),
    reshapingSwap('pact-boon#option'),
    ...[6, 7, 8, 9].map((level) => reshapingSwap(`mystic-arcanum-${String(level)}th-level#arcanum`)),
  ],
});
const drillReshaping = optionFeature('fighter-drill-reshaping', 'Drill Reshaping', { type: 'class', slug: 'fighter' }, 4, {
  rule: RULE,
  effects: [
    reshapingSwap('fighter-fighting-style#option'),
    reshapingSwap('additional-fighting-style#option'),
    reshapingSwap('tactician-gambits#gambits'),
    reshapingSwap('drill-adept#gambits'),
  ],
});
const styleStudent = optionFeat('style-student', 'Style Student', [
  { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: { childrenOf: 'fighter-fighting-style' } }, swap: 'asiLevels' },
]);
const lanternGuard = optionFeature('fighter-fighting-style-lantern-guard', 'Fighting Style: Lantern Guard', { type: 'class', slug: 'fighter' }, 1, {
  rule: RULE,
  parent: 'fighter-fighting-style',
});
const wizard = core.library.bySlug('class', 'wizard');
if (wizard === undefined) {
  throw new Error('The SRD has no wizard.');
}
const tinker: LibraryEntryOf<'class'> = {
  ...wizard,
  id: `${PACK}:class:tinker`,
  packId: PACK,
  entry: {
    ...wizard.entry,
    id: `${PACK}:class:tinker`,
    name: 'Tinker',
    effects: [{ kind: 'spellList', spells: ['guidance', 'light', 'mending', 'grease'] }],
    progression: {
      ...wizard.entry.progression,
      spellcasting: {
        ability: 'int',
        factor: 'halfUp',
        startsAt: 1,
        list: 'tinker',
        cantripsKnown: Array<number>(20).fill(2),
        spellsKnown: null,
        prepares: 'abilityPlusHalfLevel',
        ritual: true,
        focus: null,
      },
    },
  },
};
const tinkerSpellcasting = optionFeature('tinker-spellcasting', 'Spellcasting', { type: 'class', slug: 'tinker' }, 1, {
  effects: [{ kind: 'swap', of: 'cantrips', at: 'eachLevel' }],
});
const extra = [arcaneReshaping, sidestep, hexDabbler, pactReshaping, drillReshaping, styleStudent, lanternGuard, tinker, tinkerSpellcasting];

const rulesWith = (optional: readonly string[]): Rules => {
  const entries = [...core.entries, ...extra];
  return { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID, ...optional]) };
};
const withOptions = rulesWith([RULE]);
const ref = (type: EntryType, slug: string) => refIn(withOptions, type, slug);
const key = (type: EntryType, slug: string, id: string) => `${ref(type, slug).entryId}#${id}`;

function levels(count: number, feats: Record<number, string> = {}, from = 1): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => {
    const feat = feats[from + index];
    return {
      characterLevel: from + index,
      hitPoints: from + index === 1 ? { kind: 'max' } : { kind: 'average' },
      improvement: feat === undefined ? null : { kind: 'feat', feat: ref('feat', feat) },
    };
  });
}

function character(classes: BuildClass[], picks: Record<string, string[]>): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 16 }),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes,
      picks,
    },
  };
}

const classOf = (slug: string, count: number, extras: Partial<BuildClass> = {}): BuildClass => ({
  class: ref('class', slug),
  subclass: null,
  levels: levels(count),
  spellsKnown: [],
  ...extras,
});

const planOf = (hero: AutomatedCharacter, rules: Rules, draft: (start: LevelUpDraft) => LevelUpDraft = (start) => start): LevelUpPlan =>
  levelUpPlan({ character: hero, before: derive(hero, rules.library, []), draft: draft(newLevelUpDraft(hero.build)), rules, items: [] });
const swapStep = (plan: LevelUpPlan, choiceKey: string) =>
  plan.steps.find((step): step is Extract<LevelUpStep, { kind: 'swap' }> => step.kind === 'swap' && step.choice.key === choiceKey);
const rowsOf = (plan: LevelUpPlan, rules: Rules) => levelUpSummary(plan, rules.library, i18n.t).rows.map((row) => summaryRowText(row, rules.library, i18n.t));
const groupId = (holder: string) => `swapGroup:${PACK}:feature:${holder}#reshaping`;
const groupOf = (plan: LevelUpPlan, holder: string) =>
  plan.steps.find((step): step is SwapGroupStep => step.kind === 'swapGroup' && step.id === groupId(holder));
const groupTargetOf = (plan: LevelUpPlan, choiceKey: string) =>
  plan.steps.flatMap((step) => (step.kind === 'swapGroup' ? step.targets : [])).find((target) => targetId(target) === choiceKey);
const drafted = (hero: AutomatedCharacter, rules: Rules, change: (draft: LevelUpDraft) => LevelUpDraft) => {
  const draft = change(newLevelUpDraft(hero.build));
  return { draft, plan: levelUpPlan({ character: hero, before: derive(hero, rules.library, []), draft, rules, items: [] }) };
};
const refusedWith = (step: LevelUpStep | undefined, draft: LevelUpDraft, rules: Rules) => {
  const refusal = step === undefined ? null : stepRefusal(step, draft);
  return refusal === null ? null : refusalText(refusal, rules.library, i18n.t);
};

describe('swapping a pick on level-up', () => {
  const invocations = key('feature', 'eldritch-invocations', 'invocations');
  const held = ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-armor-of-shadows', 'eldritch-invocation-devils-sight'];
  const warlock = character([classOf('warlock', 5, { spellsKnown: ['eldritch-blast'] })], { [invocations]: held });

  it('lets a warlock 5 → 6 replace one invocation with one it could learn at 6th', () => {
    const plan = planOf(warlock, core);
    const step = swapStep(plan, invocations);
    expect(step?.held).toEqual(held);
    expect(plan.steps.some((each) => each.kind === 'choice' && each.choice.key === invocations)).toBe(false);
    const offered = step?.choice.options ?? [];
    expect(offered).toEqual(expect.arrayContaining(['eldritch-invocation-mire-the-mind', 'eldritch-invocation-beast-speech']));
    expect(offered).not.toContain('eldritch-invocation-dreadful-word');
    expect(offered).not.toContain('eldritch-invocation-thirsting-blade');

    const swapped = planOf(warlock, core, (draft) =>
      withDraftSwap(draft, invocations, { out: 'eldritch-invocation-armor-of-shadows', in: 'eldritch-invocation-mire-the-mind' }),
    );
    expect(swapped.levelUp?.picks[invocations]).toEqual([
      'eldritch-invocation-agonizing-blast',
      'eldritch-invocation-mire-the-mind',
      'eldritch-invocation-devils-sight',
    ]);
    const names = swapped.after.features.map((feature) => feature.name);
    expect(names).toContain('Eldritch Invocation: Mire the Mind');
    expect(names).not.toContain('Eldritch Invocation: Armor of Shadows');
    expect(rowsOf(swapped, core)).toContain('Warlock: Eldritch Invocation: Armor of Shadows → Eldritch Invocation: Mire the Mind');
    expect(rowsOf(swapped, core).some((row) => row.startsWith('New:') && row.includes('Mire the Mind'))).toBe(false);
  });

  it('keeps the swap under a new pick of the same choice, and offers no swap at another class level', () => {
    const atFour = character([classOf('warlock', 4, { spellsKnown: ['eldritch-blast'] })], { [invocations]: held.slice(0, 2) });
    const swap = { out: 'eldritch-invocation-armor-of-shadows', in: 'eldritch-invocation-beast-speech' };
    const plan = planOf(atFour, core, (draft) => withDraftPick(withDraftSwap(draft, invocations, swap), invocations, ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-beast-speech', 'eldritch-invocation-devils-sight']));
    expect(swapStep(plan, invocations)).toBeDefined();
    expect(plan.levelUp?.picks[invocations]).toEqual([
      'eldritch-invocation-agonizing-blast',
      'eldritch-invocation-beast-speech',
      'eldritch-invocation-devils-sight',
    ]);

    const multiclass = character([classOf('warlock', 5, { spellsKnown: ['eldritch-blast'] }), classOf('fighter', 1)], { [invocations]: held });
    const fighterLevel = planOf(multiclass, core, (draft) => ({ ...draft, class: ref('class', 'fighter') }));
    expect(swapStep(fighterLevel, invocations)).toBeUndefined();
  });

  it('lets a Tactician replace a gambit only when it learns new ones', () => {
    const gambits = key('feature', 'tactician-gambits', 'gambits');
    const known = ['tactician-gambits-feint', 'tactician-gambits-warning-shout'];
    const master = (count: number) =>
      character([classOf('fighter', count, { subclass: ref('subclass', 'tactician') })], { [gambits]: known });
    expect(swapStep(planOf(master(5), core), gambits)).toBeUndefined();
    const plan = planOf(master(6), core, (draft) =>
      withDraftSwap(draft, gambits, { out: 'tactician-gambits-feint', in: 'tactician-gambits-fall-back' }),
    );
    expect(swapStep(plan, gambits)?.held).toEqual(known);
    expect(plan.levelUp?.picks[gambits]).toEqual(['tactician-gambits-fall-back', 'tactician-gambits-warning-shout']);
    expect(plan.steps.find((step) => step.kind === 'choice' && step.choice.key === gambits)).toMatchObject({ choice: { count: 4 } });
  });

  it('lets a sorcerer replace a Metamagic option or a cantrip at an ASI level with the class variants on, one of the two', () => {
    const metamagic = key('feature', 'metamagic-1', 'option');
    const picked = ['metamagic-quickened-spell', 'metamagic-subtle-spell'];
    const sorcerer = character([classOf('sorcerer', 3, { spellsKnown: ['fire-bolt', 'light', 'mage-hand', 'prestidigitation', 'shield', 'sleep'] })], {
      [metamagic]: picked,
    });
    expect(groupOf(planOf(sorcerer, rulesWith([])), 'sorcerer-arcane-reshaping')).toBeUndefined();
    const toTwinned = (draft: LevelUpDraft) => withDraftSwap(draft, metamagic, { out: 'metamagic-subtle-spell', in: 'metamagic-twinned-spell' });
    const toFrost = (draft: LevelUpDraft): LevelUpDraft => ({ ...draft, cantripOut: 'light', cantripIn: 'ray-of-frost' });

    const plan = planOf(sorcerer, withOptions, toTwinned);
    const step = groupOf(plan, 'sorcerer-arcane-reshaping');
    expect(swapStep(plan, metamagic)).toBeUndefined();
    expect(step?.name).toBe('Arcane Reshaping');
    expect(step?.targets.map(targetId)).toEqual([metamagic, 'cantrips']);
    expect(step?.targets).toMatchObject([{ held: picked }, { held: ['fire-bolt', 'light', 'mage-hand', 'prestidigitation'] }]);
    expect(plan.levelUp?.picks[metamagic]).toEqual(['metamagic-quickened-spell', 'metamagic-twinned-spell']);
    expect(spellsOf(plan)?.cantripGroup?.name).toBe('Arcane Reshaping');

    const cantrip = planOf(sorcerer, withOptions, toFrost);
    expect(cantrip.levelUp?.spellsKnown.cantripSwapped).toEqual({ out: 'light', in: 'ray-of-frost' });
    expect(cantrip.build.classes[0]?.spellsKnown).toEqual(['fire-bolt', 'mage-hand', 'prestidigitation', 'shield', 'sleep', 'ray-of-frost']);
    expect(rowsOf(cantrip, withOptions)).toContain('Sorcerer: Light → Ray of Frost');

    const both = drafted(sorcerer, withOptions, (draft) => toFrost(toTwinned(draft)));
    const bothStep = groupOf(both.plan, 'sorcerer-arcane-reshaping');
    expect(refusedWith(bothStep, both.draft, withOptions)).toBe('Replace only one of these.');
    expect(firstRefusal(both.plan, both.draft)).toMatchObject({ step: { id: groupId('sorcerer-arcane-reshaping') }, refusal: { kind: 'onlyOne' } });

    const atFive = character([classOf('sorcerer', 4)], { [metamagic]: picked });
    expect(groupOf(planOf(atFive, withOptions), 'sorcerer-arcane-reshaping')).toBeUndefined();
  });
});

describe("options of another feature (childrenOf)", () => {
  it("offers Drill Adept the Tactician's gambits from every pack", () => {
    const fighter = character([{ ...classOf('fighter', 4), levels: levels(4, { 4: 'drill-adept' }) }], {});
    const choice = derive(fighter, withOptions.library, []).allChoices.find((each) => each.key === key('feat', 'drill-adept', 'gambits'));
    expect(choice?.options).toEqual(expect.arrayContaining(['tactician-gambits-feint', 'tactician-gambits-sidestep']));
    // The six of test-extras and Sidestep.
    expect(choice?.options).toHaveLength(7);
  });

  it("offers Hex Dabbler an invocation with a prerequisite only to a warlock who meets it", () => {
    const adept = key('feat', 'hex-dabbler', 'invocations');
    const optionsOf = (hero: AutomatedCharacter) => derive(hero, withOptions.library, []).allChoices.find((each) => each.key === adept)?.options ?? [];
    const fighter = optionsOf(character([{ ...classOf('fighter', 8), levels: levels(8, { 4: 'hex-dabbler' }) }], {}));
    expect(fighter).toContain('eldritch-invocation-armor-of-shadows');
    expect(fighter).not.toContain('eldritch-invocation-mire-the-mind');
    expect(fighter).not.toContain('eldritch-invocation-agonizing-blast');

    const warlock = optionsOf(character([{ ...classOf('warlock', 5, { spellsKnown: ['eldritch-blast'] }), levels: levels(5, { 4: 'hex-dabbler' }) }], {}));
    expect(warlock).toEqual(expect.arrayContaining(['eldritch-invocation-mire-the-mind', 'eldritch-invocation-agonizing-blast']));
    expect(warlock).not.toContain('eldritch-invocation-dreadful-word');
  });
});

const spellsOf = (plan: LevelUpPlan) =>
  plan.steps.find((step): step is Extract<LevelUpStep, { kind: 'spells' }> => step.kind === 'spells')?.spells;
const choiceOptions = (plan: LevelUpPlan, choiceKey: string) =>
  plan.steps.find((step): step is Extract<LevelUpStep, { kind: 'choice' }> => step.kind === 'choice' && step.choice.key === choiceKey)?.choice.options ?? [];

describe('swaps on level-up, review fixes', () => {
  const invocations = key('feature', 'eldritch-invocations', 'invocations');
  const held = ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-armor-of-shadows'];
  const atFour = character([classOf('warlock', 4, { spellsKnown: ['eldritch-blast'] })], { [invocations]: held });
  const swap = { out: 'eldritch-invocation-armor-of-shadows', in: 'eldritch-invocation-beast-speech' };
  const withSwap = (draft: LevelUpDraft) => withDraftSwap(draft, invocations, swap);

  it('keeps the replaced pick when the choice step drops the swapped-in option, and ends the swap when it is picked again', () => {
    const dropped = planOf(atFour, core, (draft) => withDraftPick(withSwap(draft), invocations, ['eldritch-invocation-agonizing-blast']));
    expect(dropped.levelUp?.picks[invocations]).toEqual(held);
    expect(dropped.swapped).toEqual([]);

    const both = ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-beast-speech', 'eldritch-invocation-armor-of-shadows'];
    const again = planOf(atFour, core, (draft) => withDraftPick(withSwap(draft), invocations, both));
    expect(again.levelUp?.picks[invocations]).toEqual(both);
    expect(again.swapped).toEqual([]);
    expect(withDraftPick(withSwap(newLevelUpDraft(atFour.build)), invocations, both).swaps[invocations]).toBeUndefined();
  });

  it('lets a tinker replace a cantrip at each level, on a spells step that asks nothing else', () => {
    const tinker3 = character([classOf('tinker', 3, { spellsKnown: ['guidance', 'mending'] })], {});
    const plan = planOf(tinker3, withOptions, (draft) => ({ ...draft, cantripOut: 'mending', cantripIn: 'light' }));
    expect(spellsOf(plan)).toMatchObject({ cantrips: null, known: null, book: null, replaceable: [], cantripsReplaceable: ['guidance', 'mending'] });
    expect(plan.levelUp?.spellsKnown.cantripSwapped).toEqual({ out: 'mending', in: 'light' });
    const rows = rowsOf(plan, withOptions);
    expect(rows).toContain('Tinker: Mending → Light');
    expect(rows.some((row) => row.startsWith('Spells:'))).toBe(false);
  });

  it('shows a replaced spell and cantrip of the spells step as swaps, not as new spells', () => {
    const sorcerer = character([classOf('sorcerer', 3, { spellsKnown: ['fire-bolt', 'light', 'mage-hand', 'prestidigitation', 'shield', 'sleep'] })], {});
    const plan = planOf(sorcerer, withOptions, (draft) => ({ ...draft, swapOut: 'sleep', swapIn: 'magic-missile', cantripOut: 'light', cantripIn: 'ray-of-frost' }));
    const rows = rowsOf(plan, withOptions);
    expect(rows).toEqual(expect.arrayContaining(['Sorcerer: Sleep → Magic Missile', 'Sorcerer: Light → Ray of Frost']));
    expect(rows.filter((row) => row.startsWith('Spells:')).join()).not.toMatch(/Magic Missile|Ray of Frost/);
  });

  it("lets Hex Dabbler's invocation be replaced at any class's level", () => {
    const adept = key('feat', 'hex-dabbler', 'invocations');
    const fighter = { ...classOf('fighter', 4), levels: levels(4, { 4: 'hex-dabbler' }) };
    const picks = { [adept]: ['eldritch-invocation-armor-of-shadows'] };
    expect(swapStep(planOf(character([fighter], picks), withOptions), adept)?.held).toEqual(['eldritch-invocation-armor-of-shadows']);
    const rogueLevel = planOf(character([fighter, { ...classOf('rogue', 1), levels: levels(1, {}, 5) }], picks), withOptions, (draft) => ({
      ...draft,
      class: ref('class', 'rogue'),
    }));
    expect(swapStep(rogueLevel, adept)).toBeDefined();
  });

  it("lets Style Student's style be replaced at another class's improvement level only", () => {
    const initiate = key('feat', 'style-student', 'option');
    const rogue = { ...classOf('rogue', 4), levels: levels(4, { 4: 'style-student' }) };
    const picks = { [initiate]: ['fighter-fighting-style-archery'] };
    const fighterFrom = (count: number) =>
      planOf(character([rogue, { ...classOf('fighter', count), levels: levels(count, {}, 5) }], picks), withOptions, (draft) => ({
        ...draft,
        class: ref('class', 'fighter'),
      }));
    expect(swapStep(fighterFrom(5), initiate)?.held).toEqual(['fighter-fighting-style-archery']);
    expect(swapStep(fighterFrom(4), initiate)).toBeUndefined();
  });

  it("follows a swapped-in option with its own choice: Pact of the Tome's cantrips", () => {
    const pactBoon = key('feature', 'pact-boon', 'option');
    const tomeCantrips = `choice:${key('feature', 'pact-of-the-tome', 'cantrips')}`;
    const warlock = character([classOf('warlock', 3, { spellsKnown: ['eldritch-blast', 'minor-illusion'] })], { [pactBoon]: ['pact-of-the-blade'] });
    expect(planOf(warlock, withOptions).steps.map((step) => step.id)).not.toContain(tomeCantrips);
    const swapped = planOf(warlock, withOptions, (draft) => withDraftSwap(draft, pactBoon, { out: 'pact-of-the-blade', in: 'pact-of-the-tome' }));
    const ids = swapped.steps.map((step) => step.id);
    expect(ids.indexOf(groupId('warlock-pact-reshaping'))).toBeGreaterThan(-1);
    expect(ids.indexOf(tomeCantrips)).toBeGreaterThan(ids.indexOf(groupId('warlock-pact-reshaping')));
  });

  it('replaces a spell choice pick, Mystic Arcanum, and lists the new spell once', () => {
    const arcanum = key('feature', 'mystic-arcanum-6th-level', 'arcanum');
    const warlock = character([classOf('warlock', 11, { spellsKnown: ['eldritch-blast'] })], { [arcanum]: ['mass-suggestion'] });
    const plan = planOf(warlock, withOptions, (draft) => withDraftSwap(draft, arcanum, { out: 'mass-suggestion', in: 'eyebite' }));
    expect(groupTargetOf(plan, arcanum)).toMatchObject({ held: ['mass-suggestion'] });
    expect(plan.levelUp?.picks[arcanum]).toEqual(['eyebite']);
    const slugs = plan.after.spells.map((spell) => spell.slug);
    expect(slugs).toContain('eyebite');
    expect(slugs).not.toContain('mass-suggestion');
    expect(rowsOf(plan, withOptions).filter((row) => row.includes('Eyebite'))).toEqual([expect.stringMatching(/: Mass Suggestion → Eyebite$/)]);
  });

  it('refuses a cantrip swap for a cantrip the step does not list, a spell of 1st level, a known cantrip or one added', () => {
    const spellLevels: Record<string, number> = { light: 0, 'fire-bolt': 0, 'ray-of-frost': 0, 'mage-hand': 0, sleep: 1 };
    const levelOf = (slug: string) => spellLevels[slug] ?? null;
    const spells = {
      classId: 'sorcerer',
      list: { classes: ['sorcerer'], spells: [] },
      maxLevel: 1,
      cantrips: { have: 2, max: 3 },
      known: null,
      book: null,
      schools: null,
      replaceable: [],
      cantripsReplaceable: ['light', 'fire-bolt'],
      cantripGroup: null,
    };
    const known = ['light', 'fire-bolt'];
    const draft = { added: [], copied: [], swapOut: null, swapIn: null, cantripOut: 'light', cantripIn: 'ray-of-frost' };
    const swapped = (patch: { added?: string[]; cantripOut?: string; cantripIn?: string }, step = spells) =>
      offeredSpellsKnown(step, known, { ...draft, ...patch }, levelOf).cantripSwapped;
    expect(swapped({})).toEqual({ out: 'light', in: 'ray-of-frost' });
    expect(swapped({}, { ...spells, cantripsReplaceable: ['fire-bolt'] })).toBeNull();
    expect(swapped({ cantripOut: 'mage-hand' })).toBeNull();
    expect(swapped({ cantripIn: 'sleep' })).toBeNull();
    expect(swapped({ cantripIn: 'fire-bolt' })).toBeNull();
    expect(swapped({ added: ['ray-of-frost'] })).toBeNull();
  });
});

describe("the Champion's Additional Fighting Style", () => {
  it("offers the fighter's fighting styles from every pack, the variant one only with its optional rule on", () => {
    const style = key('feature', 'additional-fighting-style', 'option');
    const champion = character([classOf('fighter', 9, { subclass: ref('subclass', 'champion') })], {
      [key('feature', 'fighter-fighting-style', 'option')]: ['fighter-fighting-style-defense'],
    });
    expect(choiceOptions(planOf(champion, withOptions), style)).toEqual(
      expect.arrayContaining(['fighter-fighting-style-lantern-guard', 'fighter-fighting-style-archery']),
    );
    const without = choiceOptions(planOf(champion, rulesWith([])), style);
    expect(without).toContain('fighter-fighting-style-archery');
    expect(without).not.toContain('fighter-fighting-style-lantern-guard');
  });
});

describe('picks a level-up leaves without their requirement', () => {
  const invocations = key('feature', 'eldritch-invocations', 'invocations');
  const pactBoon = key('feature', 'pact-boon', 'option');
  const thirstingBlade = 'eldritch-invocation-thirsting-blade';
  const held = ['eldritch-invocation-agonizing-blast', thirstingBlade, 'eldritch-invocation-devils-sight', 'eldritch-invocation-armor-of-shadows'];
  const bladeWarlock = character([classOf('warlock', 7, { spellsKnown: ['eldritch-blast', 'minor-illusion', 'chill-touch'] })], {
    [invocations]: held,
    [pactBoon]: ['pact-of-the-blade'],
  });
  const toTome = (draft: LevelUpDraft) => withDraftSwap(draft, pactBoon, { out: 'pact-of-the-blade', in: 'pact-of-the-tome' });
  const refusalOf = (plan: LevelUpPlan, choiceKey: string) => {
    const step = swapStep(plan, choiceKey);
    const refusal = step === undefined ? null : stepRefusal(step, newLevelUpDraft(bladeWarlock.build));
    return refusal === null ? null : refusalText(refusal, withOptions.library, i18n.t);
  };

  it('puts the Pact Boon before the invocations that need it, and asks for nothing while they qualify', () => {
    const plan = planOf(bladeWarlock, withOptions);
    const ids = plan.steps.map((step) => step.id);
    expect(groupTargetOf(plan, pactBoon)).toMatchObject({ held: ['pact-of-the-blade'] });
    expect(ids.indexOf(groupId('warlock-pact-reshaping'))).toBeGreaterThan(-1);
    expect(ids.indexOf(groupId('warlock-pact-reshaping'))).toBeLessThan(ids.indexOf(`swap:${invocations}`));
    expect(swapStep(plan, invocations)?.replace).toEqual([]);
    expect(refusalOf(plan, invocations)).toBeNull();
  });

  it('asks to replace Thirsting Blade when Pact Reshaping replaces Pact of the Blade', () => {
    const plan = planOf(bladeWarlock, withOptions, toTome);
    expect(swapStep(plan, invocations)?.replace).toEqual([thirstingBlade]);
    expect(refusalOf(plan, invocations)).toBe('Replace Eldritch Invocation: Thirsting Blade.');
    expect(plan.after.allChoices.find((choice) => choice.key === invocations)?.invalid).toEqual([
      { pick: thirstingBlade, needs: { features: ['pact-of-the-blade'] }, levelIn: 'warlock', noClassLevel: false },
    ]);

    const other = planOf(bladeWarlock, withOptions, (draft) =>
      withDraftSwap(toTome(draft), invocations, { out: 'eldritch-invocation-devils-sight', in: 'eldritch-invocation-mire-the-mind' }),
    );
    expect(swapStep(other, invocations)?.replace).toEqual([thirstingBlade]);

    const replaced = planOf(bladeWarlock, withOptions, (draft) =>
      withDraftSwap(toTome(draft), invocations, { out: thirstingBlade, in: 'eldritch-invocation-mire-the-mind' }),
    );
    expect(swapStep(replaced, invocations)?.replace).toEqual([]);
    expect(refusalOf(replaced, invocations)).toBeNull();
    expect(replaced.levelUp?.picks[invocations]).not.toContain(thirstingBlade);
    expect(replaced.after.allChoices.find((choice) => choice.key === invocations)?.invalid).toEqual([]);
    expect(rowsOf(replaced, withOptions)).toEqual(
      expect.arrayContaining([
        'Warlock: Pact of the Blade → Pact of the Tome',
        'Warlock: Eldritch Invocation: Thirsting Blade → Eldritch Invocation: Mire the Mind',
      ]),
    );
  });

  it('offers the replacement even where the swap timing would not, and asks it to qualify', () => {
    const bladeAdept = optionFeat('blade-adept', 'Blade Adept', [
      { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: [thirstingBlade, 'eldritch-invocation-armor-of-shadows'] } },
    ]);
    const entries = [...withOptions.entries, bladeAdept];
    const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID, RULE]) };
    const adeptKey = `${bladeAdept.id}#option`;
    const warlock = character(
      [
        {
          ...classOf('warlock', 7, { spellsKnown: ['eldritch-blast', 'minor-illusion', 'chill-touch'] }),
          levels: levels(7, {}).map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat' as const, feat: libraryRefOf(bladeAdept) } } : level)),
        },
      ],
      { [invocations]: held.filter((pick) => pick !== thirstingBlade), [pactBoon]: ['pact-of-the-blade'], [adeptKey]: [thirstingBlade] },
    );
    expect(swapStep(planOf(warlock, rules), adeptKey)).toBeUndefined();

    const plan = planOf(warlock, rules, toTome);
    expect(swapStep(plan, adeptKey)).toMatchObject({ held: [thirstingBlade], replace: [thirstingBlade] });
    const fixed = planOf(warlock, rules, (draft) => withDraftSwap(toTome(draft), adeptKey, { out: thirstingBlade, in: 'eldritch-invocation-armor-of-shadows' }));
    expect(swapStep(fixed, adeptKey)?.replace).toEqual([]);
    expect(fixed.levelUp?.picks[adeptKey]).toEqual(['eldritch-invocation-armor-of-shadows']);
  });

  it('asks to replace Agonizing Blast when the spells step replaces eldritch blast', () => {
    const plan = planOf(bladeWarlock, withOptions, (draft) => ({ ...draft, cantripOut: 'eldritch-blast', cantripIn: 'fire-bolt' }));
    expect(swapStep(plan, invocations)?.replace).toEqual(['eldritch-invocation-agonizing-blast']);
  });

  it('goes back to the first step that refuses, as Level up on the last step does', () => {
    const planWith = (change: (draft: LevelUpDraft) => LevelUpDraft) => {
      const draft = change(newLevelUpDraft(bladeWarlock.build));
      return { draft, plan: levelUpPlan({ character: bladeWarlock, before: derive(bladeWarlock, withOptions.library, []), draft, rules: withOptions, items: [] }) };
    };
    const noBlast = (draft: LevelUpDraft): LevelUpDraft => ({ ...draft, cantripOut: 'eldritch-blast', cantripIn: 'fire-bolt' });
    const broken = planWith(noBlast);
    expect(broken.plan.steps.at(-1)?.kind).toBe('spells');
    expect(firstRefusal(broken.plan, broken.draft)).toMatchObject({
      step: { id: `swap:${invocations}` },
      refusal: { kind: 'replace', pick: 'eldritch-invocation-agonizing-blast' },
    });

    const fixed = planWith((draft) => withDraftSwap(noBlast(draft), invocations, { out: 'eldritch-invocation-agonizing-blast', in: 'eldritch-invocation-mire-the-mind' }));
    expect(firstRefusal(fixed.plan, fixed.draft)).toMatchObject({ step: { id: 'improvement' }, refusal: { kind: 'pickTwo' } });
  });
});

describe('lostPicks', () => {
  const invocations = key('feature', 'eldritch-invocations', 'invocations');
  const pactBoon = key('feature', 'pact-boon', 'option');
  const adeptKey = key('feat', 'hex-dabbler', 'invocations');
  const thirstingBlade = 'eldritch-invocation-thirsting-blade';
  const warlock = (pact: string, adept: string[]) =>
    character([{ ...classOf('warlock', 7, { spellsKnown: ['eldritch-blast'] }), levels: levels(7, { 4: 'hex-dabbler' }) }], {
      [invocations]: ['eldritch-invocation-agonizing-blast', thirstingBlade, 'eldritch-invocation-devils-sight', 'eldritch-invocation-armor-of-shadows'],
      [pactBoon]: [pact],
      [adeptKey]: adept,
    });
  const lostIn = (plan: LevelUpPlan) => lostPicks(plan.before, plan.after, withOptions.library);
  const toTome = (draft: LevelUpDraft) => withDraftSwap(draft, pactBoon, { out: 'pact-of-the-blade', in: 'pact-of-the-tome' });

  it('leaves out a pick already invalid before the level, so it is not asked again', () => {
    const plan = planOf(warlock('pact-of-the-tome', ['eldritch-invocation-mire-the-mind']), withOptions);
    expect(plan.before.allChoices.find((choice) => choice.key === invocations)?.invalid.map(({ pick }) => pick)).toEqual([thirstingBlade]);
    expect(lostIn(plan)).toEqual(new Map());
    expect(swapStep(plan, invocations)?.replace).toEqual([]);
  });

  it('lists a pick held by two choices under each of them', () => {
    const plan = planOf(warlock('pact-of-the-blade', [thirstingBlade]), withOptions, toTome);
    expect(lostIn(plan)).toEqual(
      new Map([
        [invocations, [thirstingBlade]],
        [adeptKey, [thirstingBlade]],
      ]),
    );
    expect(swapStep(plan, invocations)?.replace).toEqual([thirstingBlade]);
    expect(swapStep(plan, adeptKey)?.replace).toEqual([thirstingBlade]);
  });
});

describe('one of the following: a group of swaps (a class variant)', () => {
  const invocations = key('feature', 'eldritch-invocations', 'invocations');
  const pactBoon = key('feature', 'pact-boon', 'option');
  const eldritch = 'warlock-pact-reshaping';
  const warlock = (invocationPicks: string[]) =>
    character([classOf('warlock', 7, { spellsKnown: ['eldritch-blast', 'minor-illusion', 'chill-touch'] })], {
      [invocations]: invocationPicks,
      [pactBoon]: ['pact-of-the-blade'],
    });
  const plain = warlock(['eldritch-invocation-armor-of-shadows', 'eldritch-invocation-devils-sight', 'eldritch-invocation-beast-speech']);
  const toTome = (draft: LevelUpDraft) => withDraftSwap(draft, pactBoon, { out: 'pact-of-the-blade', in: 'pact-of-the-tome' });
  const toMageHand = (draft: LevelUpDraft): LevelUpDraft => ({ ...draft, cantripOut: 'minor-illusion', cantripIn: 'mage-hand' });

  it('lets a warlock at an improvement level replace a cantrip or the Pact Boon, not both', () => {
    const start = planOf(plain, withOptions);
    const step = groupOf(start, eldritch);
    expect(step?.name).toBe('Pact Reshaping');
    expect(step?.targets.map(targetId)).toEqual(['cantrips', pactBoon]);
    expect(step?.targets).toMatchObject([{ kind: 'cantrips', held: ['eldritch-blast', 'minor-illusion', 'chill-touch'] }, { held: ['pact-of-the-blade'] }]);
    expect(swapStep(start, pactBoon)).toBeUndefined();
    expect(spellsOf(start)?.cantripGroup?.name).toBe('Pact Reshaping');
    expect(groupOf(planOf(character([classOf('warlock', 6)], { [pactBoon]: ['pact-of-the-blade'] }), withOptions), eldritch)).toBeUndefined();

    const both = drafted(plain, withOptions, (draft) => toMageHand(toTome(draft)));
    const bothStep = groupOf(both.plan, eldritch);
    expect(refusedWith(bothStep, both.draft, withOptions)).toBe('Replace only one of these.');
    if (bothStep === undefined) {
      throw new Error('No group step.');
    }

    const boon = withGroupTarget(both.draft, bothStep, pactBoon);
    expect(groupTarget(bothStep, boon)).toMatchObject({ choice: { key: pactBoon } });
    expect(boon).toMatchObject({ cantripOut: null, cantripIn: null, swaps: { [pactBoon]: { out: 'pact-of-the-blade', in: 'pact-of-the-tome' } } });
    expect(stepRefusal(bothStep, boon)).toBeNull();
    const boonPlan = planOf(plain, withOptions, () => boon);
    expect(boonPlan.levelUp?.picks[pactBoon]).toEqual(['pact-of-the-tome']);
    expect(boonPlan.levelUp?.spellsKnown.cantripSwapped).toBeNull();
    expect(rowsOf(boonPlan, withOptions)).toContain('Warlock: Pact of the Blade → Pact of the Tome');

    const cantrip = withGroupTarget(both.draft, bothStep, 'cantrips');
    expect(groupTarget(bothStep, cantrip)?.kind).toBe('cantrips');
    expect(cantrip.swaps[pactBoon]).toBeUndefined();
    expect(stepRefusal(bothStep, cantrip)).toBeNull();
    const cantripPlan = planOf(plain, withOptions, () => cantrip);
    expect(cantripPlan.levelUp?.picks[pactBoon]).toBeUndefined();
    expect(rowsOf(cantripPlan, withOptions)).toContain('Warlock: Minor Illusion → Mage Hand');

    const kept = withGroupTarget(both.draft, bothStep, null);
    expect(groupTarget(bothStep, kept)).toBeNull();
    expect(kept).toMatchObject({ cantripOut: null, cantripIn: null, swaps: {} });
  });

  it('lets a fighter replace a fighting style or a gambit with Drill Reshaping', () => {
    const style = key('feature', 'fighter-fighting-style', 'option');
    const gambits = key('feature', 'tactician-gambits', 'gambits');
    const known = ['tactician-gambits-feint', 'tactician-gambits-warning-shout'];
    const master = (count: number) =>
      character([classOf('fighter', count, { subclass: ref('subclass', 'tactician') })], {
        [style]: ['fighter-fighting-style-defense'],
        [gambits]: known,
      });
    const toArchery = (draft: LevelUpDraft) => withDraftSwap(draft, style, { out: 'fighter-fighting-style-defense', in: 'fighter-fighting-style-archery' });
    const toFallBack = (draft: LevelUpDraft) => withDraftSwap(draft, gambits, { out: 'tactician-gambits-feint', in: 'tactician-gambits-fall-back' });

    const plan = planOf(master(7), withOptions, toFallBack);
    const step = groupOf(plan, 'fighter-drill-reshaping');
    expect(step?.name).toBe('Drill Reshaping');
    expect(step?.targets.map(targetId)).toEqual([style, gambits]);
    expect(step === undefined ? [] : step.targets.map((target) => swapTargetText(step, target, withOptions.library, i18n.t))).toEqual(['Fighting Style', 'Gambits']);
    expect(swapStep(plan, gambits)).toBeUndefined();
    expect(plan.levelUp?.picks[gambits]).toEqual(['tactician-gambits-fall-back', 'tactician-gambits-warning-shout']);
    expect(rowsOf(plan, withOptions)).toContain('Tactician: Gambits: Feint → Gambits: Fall Back');

    const both = drafted(master(7), withOptions, (draft) => toFallBack(toArchery(draft)));
    expect(refusedWith(groupOf(both.plan, 'fighter-drill-reshaping'), both.draft, withOptions)).toBe('Replace only one of these.');

    const learns = planOf(master(6), withOptions);
    expect(groupOf(learns, 'fighter-drill-reshaping')).toBeUndefined();
    expect(swapStep(learns, gambits)?.held).toEqual(known);
  });

  it("offers each take of a repeatable feat's choice under its own key", () => {
    const adeptId = ref('feat', 'drill-adept').entryId;
    const repeatableEntries = withOptions.entries.map((entry) =>
      entry.type === 'feat' && entry.id === adeptId ? { ...entry, entry: { ...entry.entry, repeatable: true } } : entry,
    );
    const repeatable: Rules = { entries: repeatableEntries, library: libraryOf(repeatableEntries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID, RULE]) };
    const first = `${adeptId}#gambits`;
    const second = `${adeptId}#gambits#2`;
    const twice = character([{ ...classOf('fighter', 7), levels: levels(7, { 4: 'drill-adept', 6: 'drill-adept' }) }], {
      [first]: ['tactician-gambits-feint', 'tactician-gambits-warning-shout'],
      [second]: ['tactician-gambits-probe', 'tactician-gambits-fall-back'],
    });
    const plan = planOf(twice, repeatable);
    expect(groupOf(plan, 'fighter-drill-reshaping')?.targets.map(targetId)).toEqual(expect.arrayContaining([first, second]));
    expect(groupTargetOf(plan, second)).toMatchObject({
      name: 'Drill Adept',
      held: ['tactician-gambits-probe', 'tactician-gambits-fall-back'],
    });
  });

  const bardic = optionFeature('bard-muse-reshaping', 'Muse Reshaping', { type: 'class', slug: 'bard' }, 4, {
    rule: RULE,
    effects: [reshapingSwap('bard-expertise-1#expertise'), reshapingSwap('bard-expertise-2#expertise'), reshapingSwap('cantrips')],
  });
  const bardEntries = [...withOptions.entries, bardic];
  const bardRules: Rules = { entries: bardEntries, library: libraryOf(bardEntries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID, RULE]) };
  const firstExpertise = key('feature', 'bard-expertise-1', 'expertise');
  const secondExpertise = key('feature', 'bard-expertise-2', 'expertise');
  const cantripBard = character([classOf('bard', 11, { spellsKnown: ['vicious-mockery', 'light', 'mage-hand'] })], {
    [firstExpertise]: ['stealth', 'perception'],
    [secondExpertise]: ['arcana', 'history'],
  });

  it("names a target by its picks when two share a name: Muse Reshaping's Expertise", () => {
    const step = groupOf(planOf(cantripBard, bardRules), 'bard-muse-reshaping');
    expect(step === undefined ? [] : step.targets.map((target) => swapTargetText(step, target, bardRules.library, i18n.t))).toEqual([
      'Expertise: Stealth, Perception',
      'Expertise: Arcana, History',
      'Cantrip',
    ]);
  });

  it('offers an Expertise replacement only a proficient skill without Expertise', () => {
    const bard = character([classOf('bard', 11)], {
      [`${ref('class', 'bard').entryId}#skills`]: ['stealth', 'perception', 'arcana'],
      [firstExpertise]: ['stealth', 'perception'],
      [secondExpertise]: ['arcana', 'insight'],
    });
    const acolyte = { ...bard, build: { ...bard.build, background: ref('background', 'acolyte') } };
    const plan = planOf(acolyte, bardRules, (draft) => withDraftSwap(draft, firstExpertise, { out: 'stealth', in: null }));
    const target = groupTargetOf(plan, firstExpertise);
    const offered = target?.kind === 'choice' ? offeredOptions(target.choice, bardRules, plan.after).map((option) => option.id) : [];
    expect(offered).toEqual(expect.arrayContaining(['stealth', 'perception', 'religion']));
    expect(offered).not.toContain('arcana');
    expect(offered).not.toContain('insight');
  });

  it("leaves out the spells step when the group's cantrip swap is all it asks: a bard 11 → 12", () => {
    const start = planOf(cantripBard, bardRules);
    const step = groupOf(start, 'bard-muse-reshaping');
    if (step === undefined) {
      throw new Error('No group step.');
    }
    expect(start.steps.map((candidate) => candidate.kind)).not.toContain('spells');

    const plan = planOf(cantripBard, bardRules, (draft) => ({ ...withGroupTarget(draft, step, 'cantrips'), cantripOut: 'light', cantripIn: 'message' }));
    expect(plan.steps.map((candidate) => candidate.kind)).not.toContain('spells');
    expect(plan.levelUp?.spellsKnown.cantripSwapped).toEqual({ out: 'light', in: 'message' });
    expect(rowsOf(plan, bardRules)).toContain('Bard: Light → Message');
  });

  it('puts the group before the invocations when a cantrip there is one an invocation needs: Agonizing Blast', () => {
    const chain = character([classOf('warlock', 7, { spellsKnown: ['eldritch-blast', 'minor-illusion', 'chill-touch'] })], {
      [invocations]: ['eldritch-invocation-agonizing-blast', 'eldritch-invocation-devils-sight', 'eldritch-invocation-armor-of-shadows'],
      [pactBoon]: ['pact-of-the-chain'],
    });
    const ids = planOf(chain, withOptions).steps.map((step) => step.id);
    expect(ids.indexOf(groupId(eldritch))).toBeGreaterThan(-1);
    expect(ids.indexOf(groupId(eldritch))).toBeLessThan(ids.indexOf(`swap:${invocations}`));
  });

  it('keeps asking to replace what the group\'s change breaks: the Pact Boon or a cantrip breaks an invocation', () => {
    const thirstingBlade = 'eldritch-invocation-thirsting-blade';
    const blade = warlock(['eldritch-invocation-agonizing-blast', thirstingBlade, 'eldritch-invocation-devils-sight']);
    const viaGroup = (change: (draft: LevelUpDraft) => LevelUpDraft) => (draft: LevelUpDraft) => {
      const step = groupOf(planOf(blade, withOptions), eldritch);
      if (step === undefined) {
        throw new Error('No group step.');
      }
      return change(withGroupTarget(draft, step, change === toTome ? pactBoon : 'cantrips'));
    };

    const tome = drafted(blade, withOptions, viaGroup(toTome));
    const ids = tome.plan.steps.map((step) => step.id);
    expect(ids.indexOf(groupId(eldritch))).toBeLessThan(ids.indexOf(`swap:${invocations}`));
    expect(refusedWith(groupOf(tome.plan, eldritch), tome.draft, withOptions)).toBeNull();
    expect(refusedWith(swapStep(tome.plan, invocations), tome.draft, withOptions)).toBe('Replace Eldritch Invocation: Thirsting Blade.');
    expect(firstRefusal(tome.plan, tome.draft)).toMatchObject({ step: { id: `swap:${invocations}` }, refusal: { kind: 'replace', pick: thirstingBlade } });

    const noBlast = (draft: LevelUpDraft): LevelUpDraft => ({ ...draft, cantripOut: 'eldritch-blast', cantripIn: 'mage-hand' });
    const cantrip = drafted(blade, withOptions, viaGroup(noBlast));
    expect(firstRefusal(cantrip.plan, cantrip.draft)).toMatchObject({
      step: { id: `swap:${invocations}` },
      refusal: { kind: 'replace', pick: 'eldritch-invocation-agonizing-blast' },
    });
  });

  it('gives a target with a lost pick its own step, outside the one replacement of the group', () => {
    const thirstingBlade = 'eldritch-invocation-thirsting-blade';
    const bladeAdept = optionFeat('blade-adept', 'Blade Adept', [
      { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: [thirstingBlade, 'eldritch-invocation-beast-speech'] } },
    ]);
    const bladeReshaping = optionFeature('warlock-blade-reshaping', 'Blade Reshaping', { type: 'class', slug: 'warlock' }, 4, {
      effects: [reshapingSwap('pact-boon#option'), reshapingSwap('blade-adept#option')],
    });
    const entries = [...rulesWith([]).entries, bladeAdept, bladeReshaping];
    const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
    const adeptKey = `${bladeAdept.id}#option`;
    const hero = character(
      [
        {
          ...classOf('warlock', 7, { spellsKnown: ['eldritch-blast', 'minor-illusion', 'chill-touch'] }),
          levels: levels(7).map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat' as const, feat: libraryRefOf(bladeAdept) } } : level)),
        },
      ],
      { [invocations]: ['eldritch-invocation-devils-sight'], [pactBoon]: ['pact-of-the-blade'], [adeptKey]: [thirstingBlade] },
    );
    expect(groupOf(planOf(hero, rules), 'warlock-blade-reshaping')?.targets.map(targetId)).toEqual([pactBoon, adeptKey]);

    const tome = drafted(hero, rules, toTome);
    expect(groupOf(tome.plan, 'warlock-blade-reshaping')?.targets.map(targetId)).toEqual([pactBoon]);
    expect(swapStep(tome.plan, adeptKey)).toMatchObject({ held: [thirstingBlade], replace: [thirstingBlade] });

    const fixed = drafted(hero, rules, (draft) => withDraftSwap(toTome(draft), adeptKey, { out: thirstingBlade, in: 'eldritch-invocation-beast-speech' }));
    expect(firstRefusal(fixed.plan, fixed.draft)).toMatchObject({ step: { id: 'improvement' } });
    expect(fixed.plan.levelUp?.picks).toMatchObject({ [pactBoon]: ['pact-of-the-tome'], [adeptKey]: ['eldritch-invocation-beast-speech'] });
  });

  it("keeps a choice whose own swap applies at this level out of the group: the invocations' swap at each level", () => {
    const boonReshaping = optionFeature('warlock-boon-reshaping', 'Boon Reshaping', { type: 'class', slug: 'warlock' }, 4, {
      effects: [reshapingSwap('pact-boon#option'), reshapingSwap('eldritch-invocations#invocations')],
    });
    const entries = [...rulesWith([]).entries, boonReshaping];
    const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
    const plan = planOf(plain, rules);
    expect(groupOf(plan, 'warlock-boon-reshaping')?.targets.map(targetId)).toEqual([pactBoon]);
    expect(swapStep(plan, invocations)?.held).toHaveLength(3);
  });
});
