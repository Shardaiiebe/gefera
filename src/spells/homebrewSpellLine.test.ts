import { describe, expect, it } from 'vitest';
import { actionGroups } from '@/actions/actionsView';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { blankSummonsForm, parseHomebrewForm, type SpellHomebrewForm, type SpellLineForm } from '@/domain/homebrewForm';
import { libraryOf, slugOf } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryRefOf, type LibraryEntry } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { coreRules } from '@/levelup/testRules';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { spellPlan } from '@/rules/spellRolls';
import { TEST_FEATS_RULE_ID, testName } from '@/rules/testLibrary';
import { castLineAt, castLineParts, rowLineParts, spellLineSource } from './spellLineText';

const t = i18n.t;
const PACK = 'homebrew-mine';

function homebrewSpell(slug: string, name: string, level: number, line: SpellLineForm): LibraryEntry {
  const form: SpellHomebrewForm = {
    type: 'spell',
    name,
    level,
    school: 'evocation',
    castingTime: '1 action',
    range: '150 feet',
    duration: 'Instantaneous',
    verbal: true,
    somatic: true,
    material: '',
    concentration: false,
    ritual: false,
    classes: ['wizard'],
    line,
    summons: blankSummonsForm(),
    description: 'It burns.',
  };
  const parsed = parseHomebrewForm(form, { id: homebrewEntryId(PACK, 'spell', slug), packId: PACK, createdAt: 1, updatedAt: 1 });
  if (!parsed.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(parsed)}`);
  }
  return parsed.entry;
}

const blank = { attack: null, save: null, success: 'full', damage: [], count: null, conditions: [], heal: null } as const satisfies SpellLineForm;
const flags = { plusModifier: false, save: false, instead: false, another: false };

// A fireball clone: Dexterity save for half, 8d6 fire at 3rd and 1d6 more per slot level.
const emberBall = homebrewSpell('ember-ball', 'Ember Ball', 3, {
  ...blank,
  save: 'dex',
  success: 'half',
  damage: [
    {
      type: 'fire',
      steps: { byCharacterLevel: false, rows: [3, 4, 5, 6, 7, 8, 9].map((level) => ({ level, value: `${String(level + 5)}d6` })) },
      ...flags,
    },
  ],
});

// A cantrip by character level that knocks its target prone.
const frostLash = homebrewSpell('frost-lash', 'Frost Lash', 0, {
  ...blank,
  save: 'str',
  damage: [
    {
      type: 'cold',
      steps: { byCharacterLevel: true, rows: [1, 5, 11, 17].map((level, index) => ({ level, value: `${String(index + 1)}d8` })) },
      ...flags,
    },
  ],
  conditions: ['prone'],
});

const core = coreRules();
const library = libraryOf([...core.entries, emberBall, frostLash], [FEATS_RULE_ID, TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({ characterLevel: index + 1, hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' }, improvement: null }));
}

// Human wizard 5 with Intelligence 16: spell attack +6, save DC 14.
function wizard(): AutomatedCharacter {
  const wizardClass = library.bySlug('class', 'wizard');
  const human = library.bySlug('race', 'human');
  if (wizardClass === undefined || human === undefined) {
    throw new Error('No wizard or human in the library.');
  }
  const character: AutomatedCharacter = {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild({ str: 7, dex: 13, con: 13, int: 15, wis: 11, cha: 9 }),
      race: { race: libraryRefOf(human), subrace: null, label: null },
      classes: [{ class: libraryRefOf(wizardClass), subclass: null, levels: levels(5), spellsKnown: [] }],
      picks: {},
    },
  };
  const saved: Character = materialize(character, library, []);
  const spells = [emberBall, frostLash].flatMap((entry) => (entry.type === 'spell' ? [spellFromEntry(entry, `copy-${slugOf(entry)}`)] : []));
  return { ...saved, spells: [...saved.spells, ...spells], build: character.build };
}

describe('a homebrew spell line on the sheet', () => {
  const character = wizard();
  const sheet = derive(character, library, []);
  const source = (name: string) => {
    const spell = character.spells.find((each) => each.name === name);
    return spell === undefined ? null : spellLineSource(spell, sheet, library);
  };

  it('shows on the Spells tab and the Actions tab like a book spell, with its growth', () => {
    const details = Object.fromEntries(
      actionGroups(sheet, character.resources, t).flatMap((group) =>
        group.rows.filter((row) => row.key.startsWith('spell:')).map((row) => [row.name, row.details.join(t('automation.separator'))]),
      ),
    );
    expect(details['Ember Ball']).toBe('DC 14 Dex · 8d6 fire · half on save · +1d6 per slot level');
    expect(rowLineParts(source('Ember Ball'), t).join(' · ')).toBe('DC 14 Dex · 8d6 fire · half on save · +1d6 per slot level');
    expect(details['Frost Lash']).toBe('DC 14 Str · 2d8 cold · prone');
    expect(rowLineParts(source('Frost Lash'), t).join(' · ')).toBe('DC 14 Str · 2d8 cold · prone');
  });

  it('casts and rolls higher with a higher slot', () => {
    const ball = source('Ember Ball');
    if (ball === null) {
      throw new Error('No line for Ember Ball.');
    }
    const atFifth = { slot: { kind: 'slot' as const, level: 5 }, resourceId: null };
    expect(castLineParts(ball, atFifth, 0, t).join(' · ')).toBe('DC 14 DEX · 10d6 fire · half on save');
    const plan = spellPlan('Ember Ball', castLineAt(ball, atFifth, 0));
    expect(plan.main).toMatchObject({ kind: 'section', section: { kind: 'save', half: true, roll: { parts: [{ spec: { dice: [{ count: 10, sides: 6 }] }, type: 'fire' }] } } });
  });
});
