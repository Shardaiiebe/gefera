import { describe, expect, it } from 'vitest';
import { subracesOf } from '@/characters/automateForm';
import { featOptions } from '@/levelup/levelUpPlan';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { ref, testLibrary, testName, testRulesPack, VEYLAN_SCORES, veylanBuild } from '@/rules/testLibrary';
import { newBuild, newCharacter } from '../character';
import { blankCoinForm } from '../coinInput';
import { finishDraft, newDraft, type Draft } from '../draft';
import { libraryOf } from '../library';
import { CUSTOM_ORIGIN_RULE_ID, homebrewEntryId, libraryEntriesOf, libraryRefOf } from '../pack';
import { blankRequirementForm, parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from '.';

const PACK = 'homebrew-mine';

function made(form: HomebrewForm, slug: string): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, form.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 });
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `i${String(next)}`;
  };
}

describe('a homebrew background in creation', () => {
  it('gives a character built with it its equipment and coins', () => {
    const smith = made(
      {
        type: 'background',
        name: 'Smith',
        effects: [],
        equipment: [
          { name: 'Hammer', item: null, quantity: '1' },
          { name: 'Crowbar', item: 'crowbar', quantity: '2' },
        ],
        coins: { ...blankCoinForm(), gp: '12', sp: '3' },
        description: '',
      },
      'smith',
    );
    const library = libraryOf([...libraryEntriesOf(testRulesPack()), smith], [CUSTOM_ORIGIN_RULE_ID]);
    const { abilityBonusTargets, picks, race } = veylanBuild();
    const draft: Draft = {
      ...newDraft({ id: 'd1', campaignId: 'k1', now: 1_000 }),
      name: 'Bryn',
      abilityMethod: 'standardArray',
      abilityScores: { ...VEYLAN_SCORES },
      build: {
        race,
        background: libraryRefOf(smith),
        classes: [{ class: ref('class', 'cleric'), subclass: ref('subclass', 'tide'), levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: [] }],
        abilityBonusTargets,
        picks: Object.fromEntries(Object.entries(picks).filter(([key]) => key.includes('high-elf'))),
        equipmentChoices: { 'equipment-2': 1, 'equipment-3': 0 },
        startingGold: null,
        removed: [],
        equipAtStart: {},
      },
    };

    const result = finishDraft(draft, library, 9_000, ids());
    if (!result.ok) {
      throw new Error(`Should finish: ${result.missing.join(', ')}`);
    }
    expect(result.character.coins).toEqual({ cp: 0, sp: 3, ep: 0, gp: 12, pp: 0 });
    expect(result.items.filter((item) => ['Hammer', 'Crowbar'].includes(item.name)).map((item) => [item.name, item.quantity, item.libraryRef !== null])).toEqual([
      ['Hammer', 1, false],
      ['Crowbar', 2, true],
    ]);
  });
});

describe('a homebrew subrace in creation', () => {
  it('is offered under the race it was made for', () => {
    const entries = [...libraryEntriesOf(testRulesPack()), made({ type: 'subrace', name: 'Ash elf', parent: { type: 'race', slug: 'elf' }, size: '', replacesEffects: [], replacesFeatures: [], effects: [], description: '' }, 'ash-elf')];
    const elf = testLibrary().bySlug('race', 'elf');

    expect(subracesOf(entries, elf?.id ?? '').map((subrace) => subrace.entry.name)).toContain('Ash elf');
  });
});

describe('a homebrew feat in the level-up', () => {
  it('is offered only when its requirement holds', () => {
    const rules = coreRules();
    const feat = made(
      {
        type: 'feat',
        name: 'Forge Born',
        prerequisite: 'Dexterity 15',
        requires: { ...blankRequirementForm(), abilities: { ...blankRequirementForm().abilities, dex: '15' } },
        repeatable: false,
        replaces: [],
        effects: [],
        description: '',
      },
      'forge-born',
    );
    const withFeat = { ...rules, entries: [...rules.entries, feat] };
    const hero = (dex: number): AutomatedCharacter => ({
      ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
      build: {
        ...newBuild({ str: 15, dex, con: 13, int: 12, wis: 10, cha: 8 }),
        race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
        classes: [
          {
            class: refIn(rules, 'class', 'fighter'),
            subclass: null,
            levels: [1, 2, 3].map((characterLevel) => ({ characterLevel, hitPoints: { kind: characterLevel === 1 ? 'max' : 'average' }, improvement: null })),
            spellsKnown: [],
          },
        ],
      },
    });
    const offered = (character: AutomatedCharacter) =>
      featOptions(withFeat, character.build, derive(character, rules.library, [])).map((option) => option.entry.name);

    expect(offered(hero(14))).toContain('Forge Born');
    expect(offered(hero(13))).not.toContain('Forge Born');
  });
});
