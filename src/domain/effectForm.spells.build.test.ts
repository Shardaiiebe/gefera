import { describe, expect, it } from 'vitest';
import { actionGroups } from '@/actions/actionsView';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import type { Ability } from '@/rules/abilities';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { testName } from '@/rules/testLibrary';
import { newBuild, newCharacter, type BuildLevel, type Character, type Improvement } from './character';
import { blankEffectForm, blankGrantForm, blankValueForm, effectFormFrom, parseEffectForm, SPELL_BONUS, type EffectForm } from './effectForm';
import type { Effect } from './effects';
import { blankHomebrewForm, parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from './homebrewForm';
import { libraryOf, type Library } from './library';
import { spellFromEntry } from './libraryCopy';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryRefOf, type LibraryRef } from './pack';

const t = i18n.t;
const PACK = 'homebrew-mine';
const CLERIC_SCORES = { str: 7, dex: 13, con: 13, int: 9, wis: 15, cha: 11 };

function effect(form: EffectForm): Effect {
  const parsed = parseEffectForm(form);
  if (!parsed.ok) {
    throw new Error(`The effect form did not parse: ${JSON.stringify(parsed)}`);
  }
  return parsed.effect;
}

function made(form: HomebrewForm, slug: string): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, form.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 }, null);
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function blank<T extends HomebrewForm['type']>(type: T): Extract<HomebrewForm, { type: T }> {
  const form = blankHomebrewForm(type, []);
  if (form.type !== type) {
    throw new Error(`A blank ${type} form is a ${type} form.`);
  }
  return form as Extract<HomebrewForm, { type: T }>;
}

function withEntries(entries: readonly EditableHomebrewEntry[]) {
  const rules = coreRules();
  const all = [...rules.entries, ...entries];
  return { entries: all, library: libraryOf(all, [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]) };
}

interface Hero {
  rules: ReturnType<typeof withEntries>;
  className: string;
  subclass?: LibraryRef;
  levels: number;
  scores: Record<Ability, number>;
  spellsKnown?: string[];
  improvements?: Partial<Record<number, Improvement>>;
}

function hero({ rules, className, subclass, levels, scores, spellsKnown = [], improvements = {} }: Hero): AutomatedCharacter {
  const buildLevels: BuildLevel[] = Array.from({ length: levels }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: { kind: index === 0 ? 'max' : 'average' },
    improvement: improvements[index + 1] ?? null,
  }));
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild(scores),
      race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
      classes: [{ class: refIn(rules, 'class', className), subclass: subclass ?? null, levels: buildLevels, spellsKnown }],
    },
  };
}

// As stored after a save, with these spells copied in by hand.
function stored(character: AutomatedCharacter, library: Library, ...copied: string[]): AutomatedCharacter {
  const saved: Character = materialize(character, library, []);
  const copies = copied.map((slug) => {
    const entry = library.bySlug('spell', slug);
    if (entry === undefined) {
      throw new Error(`No spell ${slug}.`);
    }
    return spellFromEntry(entry, `copy-${slug}`);
  });
  return { ...saved, spells: [...saved.spells, ...copies], build: character.build };
}

function spellDetails(character: AutomatedCharacter, library: Library): Record<string, string> {
  const sheet = derive(character, library, []);
  return Object.fromEntries(
    actionGroups(sheet, character.resources, t).flatMap((group) =>
      group.rows.filter((row) => row.key.startsWith('spell:')).map((row) => [row.name, row.details.join(t('automation.separator'))]),
    ),
  );
}

function clericSubclass(name: string, patch: Partial<Extract<HomebrewForm, { type: 'subclass' }>>): EditableHomebrewEntry {
  return made({ ...blank('subclass'), name, class: 'cleric', ...patch }, name.toLowerCase().replaceAll(' ', '-'));
}

describe('a homebrew subclass with domain spells in a second spells effect made under Effects', () => {
  const domain = effect({
    ...blankEffectForm('spells', 'subclass'),
    grants: [
      { ...blankGrantForm('spiritual-weapon', 'spellcasting'), from: '3' },
      { ...blankGrantForm('fireball', 'spellcasting'), from: '5' },
    ],
  } as EffectForm);
  const ash = clericSubclass('Ash Domain', { alwaysPrepared: [{ spell: 'bless', from: '' }], effects: [domain] });

  it('keeps both, the rows first', () => {
    expect(ash.type === 'subclass' && ash.entry.effects).toEqual([
      { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'bless', prepared: 'always' }] },
      {
        kind: 'spells',
        ability: 'spellcasting',
        spells: [
          { spell: 'spiritual-weapon', from: 3, prepared: 'always' },
          { spell: 'fireball', from: 5, prepared: 'always' },
        ],
      },
    ]);
  });

  it('has them always prepared from their levels', () => {
    const rules = withEntries([ash]);
    const alwaysPrepared = (levels: number) =>
      derive(hero({ rules, className: 'cleric', subclass: libraryRefOf(ash), levels, scores: CLERIC_SCORES }), rules.library, [])
        .spells.filter((spell) => spell.alwaysPrepared)
        .map((spell) => spell.slug);
    expect(alwaysPrepared(2)).toEqual(['bless']);
    expect(alwaysPrepared(3)).toEqual(['bless', 'spiritual-weapon']);
    expect(alwaysPrepared(5)).toEqual(['bless', 'spiritual-weapon', 'fireball']);
  });
});

describe('a homebrew feat granting a cantrip with Intelligence', () => {
  it('gives the fighter who takes it a casting line of its own', () => {
    const adept = made(
      { ...blank('feat'), name: 'Ember Adept', effects: [effect({ ...blankEffectForm('spells'), ability: 'int', grants: [blankGrantForm('fire-bolt', 'int')] } as EffectForm)] },
      'ember-adept',
    );
    expect(adept.type === 'feat' && adept.entry.effects).toEqual([{ kind: 'spells', ability: 'int', spells: [{ spell: 'fire-bolt', prepared: 'known' }] }]);
    const rules = withEntries([adept]);
    const sheet = derive(
      hero({ rules, className: 'fighter', levels: 4, scores: CLERIC_SCORES, improvements: { 4: { kind: 'feat', feat: libraryRefOf(adept) } } }),
      rules.library,
      [],
    );
    expect(sheet.spellcasting.map(({ name, ability, attack, dc }) => ({ name, ability, attack, dc }))).toEqual([
      { name: 'Ember Adept', ability: 'int', attack: 2, dc: 10 },
    ]);
    expect(sheet.spells.find((spell) => spell.slug === 'fire-bolt')).toMatchObject({ ability: 'int', from: { name: 'Ember Adept' } });
  });
});

describe('a cantrip damage bonus made under Effects', () => {
  const wisdom = { ...blankValueForm(), kind: 'abilityModifier' as const, ability: 'wis' as const };
  const potent = effect({ ...blankEffectForm(SPELL_BONUS), to: 'cantripDamage', amount: wisdom, from: '8' } as EffectForm);
  const ember = clericSubclass('Ember Domain', { effects: [potent] });

  it("adds the cleric's Wisdom to cantrip damage on the Actions tab from level 8", () => {
    expect(potent).toEqual({ kind: 'bonus', to: 'cantripDamage', value: { kind: 'abilityModifier', ability: 'wis' }, from: 8 });
    const rules = withEntries([ember]);
    const cleric = (levels: number) =>
      stored(
        hero({ rules, className: 'cleric', subclass: libraryRefOf(ember), levels, scores: CLERIC_SCORES, spellsKnown: ['sacred-flame'] }),
        rules.library,
        'guiding-bolt',
      );
    expect(spellDetails(cleric(7), rules.library)['Sacred Flame']).toBe('DC 14 Dex · 2d8 radiant');
    const details = spellDetails(cleric(8), rules.library);
    expect(details['Sacred Flame']).toBe('DC 14 Dex · 2d8 + 3 radiant');
    expect(details['Guiding Bolt']).toBe('+6 to hit · 4d6 radiant · +1d6 per slot level');
  });
});

describe("Disciple of Life's shape made under Effects", () => {
  const disciple = effect({ ...blankEffectForm(SPELL_BONUS), to: 'spellHealing', amount: { ...blankValueForm(), fixed: '2' }, plusSpellLevel: true } as EffectForm);

  it('round trips through its form', () => {
    expect(disciple).toEqual({ kind: 'bonus', to: 'spellHealing', value: { kind: 'fixed', value: 2 }, plusSpellLevel: true });
    expect(parseEffectForm(effectFormFrom(disciple))).toEqual({ ok: true, effect: disciple });
  });

  it("adds 2 and the spell's level to a cleric's cure wounds", () => {
    const vigour = clericSubclass('Vigour Domain', { effects: [disciple] });
    const rules = withEntries([vigour]);
    const cleric = stored(hero({ rules, className: 'cleric', subclass: libraryRefOf(vigour), levels: 1, scores: CLERIC_SCORES }), rules.library, 'cure-wounds');
    expect(spellDetails(cleric, rules.library)['Cure Wounds']).toBe('1d8 + 6 hit points · +1d8 + 1 per slot level');
  });
});
