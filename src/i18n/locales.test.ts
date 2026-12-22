import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXHAUSTION_EXPLANATIONS } from '@/conditions/conditionsView';
import { ALLY_FORM_FIELDS, ATTACK_FORM_FIELDS } from '@/domain/allyInput';
import { EFFECT_JSON_PROBLEMS, EFFECT_RULES, JSON_KEY_PROBLEMS, SPELL_LINE_RULES } from '@/domain/characterInput';
import { PROFICIENCY_LISTS } from '@/domain/character';
import { COINS } from '@/domain/coins';
import {
  COMPANION_ROLES,
  CREATURE_ATTACK_TYPES,
  CREATURE_PROFICIENCY_TARGETS,
  CREATURE_RULES,
  CREATURE_SIZES,
  CREATURE_TERM_KINDS,
  CREATURE_TYPES,
  DAMAGE_TYPES,
} from '@/domain/creature';
import {
  BONUS_CHECKS,
  CHOICE_TYPES,
  EFFECT_CHOICE_GROUPS,
  EXPERTISE_FROMS,
  FEATURE_FROMS,
  GRANT_PREPARED,
  LANGUAGE_FROMS,
  MAGICAL_KINDS,
  MAX_LEVEL_KINDS,
  PICK_CHANGES,
  PICK_KINDS,
  PROFICIENCY_TYPES,
  REGAIN_AMOUNTS,
  REGAIN_KINDS,
  SPEED_HOWS,
  SPELL_BONUS,
  SPELL_DAMAGE_OF,
  SPELL_FROMS,
  SWAP_TARGETS,
  TOOL_FROMS,
  VALUE_KINDS,
  WEAPON_FROMS,
} from '@/domain/effectForm';
import { ADVANTAGE_ON, BONUS_WEAPON_SCOPES, EFFECT_KINDS, SLOT_KINDS, SPEED_MODES, STATE_ENDS, SWAP_AT, WHEN } from '@/domain/effects';
import { HOMEBREW_TYPE_GROUPS, HOMEBREW_TYPES, WEAPON_DAMAGE_PICKS } from '@/domain/homebrewForm';
import { NOTE_SUBJECT_KINDS } from '@/domain/note';
import { NOTE_KINDS } from '@/domain/noteInput';
import {
  FOCUS_KINDS,
  ITEM_CATEGORIES,
  LANGUAGE_KINDS,
  MAGIC_ITEM_KINDS,
  RARITIES,
  SPELL_ATTACKS,
  SPELL_COUNT_NOUNS,
  SPELL_HEAL_KINDS,
  SPELL_SAVE_SUCCESS,
  SPELL_SCHOOLS,
  TOOL_CATEGORIES,
} from '@/domain/pack';
import { PARTY_FORM_FIELDS } from '@/domain/partyInput';
import { RECOVER_AMOUNT_KINDS, RECOVERY_EVENTS } from '@/domain/resourceInput';
import { CREATURE_FACTS } from '@/library/creatureView';
import { LIBRARY_FILTERS } from '@/library/libraryView';
import { BUTTON_SHAPES, FONT_SETS, PALETTES, THEME_CHOICES } from '@/looks/looks';
import { NOTE_FILTERS } from '@/notes/noteView';
import { ABILITIES } from '@/rules/abilities';
import { ABILITY_METHODS } from '@/rules/abilityMethods';
import { CONDITIONS } from '@/rules/conditions';
import { GRIPS } from '@/rules/attackRolls';
import { ROLL_LABEL_KINDS, ROLL_LABEL_PARTS, ROLL_MODES } from '@/rules/dice';
import { SKILL_IDS } from '@/rules/skills';
import { SPELL_SECTION_KINDS } from '@/rules/spellRolls';
import en from './locales/en.json';

// The keys an object of the raw JSON names twice, by their path; JSON.parse would silently keep the last one.
function repeatedKeys(json: string): string[] {
  const repeated: string[] = [];
  // Per open object its path and keys; an array is null, as its items have no keys.
  const open: ({ path: string; keys: Set<string> } | null)[] = [];
  let lastKey = '';
  let at = 0;
  while (at < json.length) {
    const char = json.charAt(at);
    if (char === '"') {
      let end = at + 1;
      while (json.charAt(end) !== '"') {
        end += json.charAt(end) === '\\' ? 2 : 1;
      }
      const top = open.at(-1);
      if (/^\s*:/.test(json.slice(end + 1)) && top !== null && top !== undefined) {
        const key = json.slice(at + 1, end);
        if (top.keys.has(key)) {
          repeated.push(`${top.path}${key}`);
        }
        top.keys.add(key);
        lastKey = key;
      }
      at = end + 1;
      continue;
    }
    if (char === '{') {
      const parent = open.at(-1);
      open.push({ path: parent === undefined || parent === null ? '' : `${parent.path}${lastKey}.`, keys: new Set() });
    } else if (char === '[') {
      open.push(null);
    } else if (char === '}' || char === ']') {
      open.pop();
    }
    at += 1;
  }
  return repeated;
}

describe('en', () => {
  it('names no key twice in one object', () => {
    expect(repeatedKeys(readFileSync('src/i18n/locales/en.json', 'utf8'))).toEqual([]);
    expect(repeatedKeys('{ "a": { "b": 1, "c": [{ "b": 2 }], "b": 3 }, "d": "x" }')).toEqual(['a.b']);
  });

  it('names every ability', () => {
    expect(Object.keys(en.abilities)).toEqual([...ABILITIES]);
  });

  it('names every skill', () => {
    expect(Object.keys(en.skills)).toEqual([...SKILL_IDS]);
  });

  it('names every ability score method', () => {
    expect(Object.keys(en.creation.abilityMethods)).toEqual([...ABILITY_METHODS]);
  });

  it('names every proficiency list', () => {
    expect(Object.keys(en.sheet.proficiencyLists)).toEqual([...PROFICIENCY_LISTS]);
  });

  it('labels every party form field', () => {
    expect(Object.keys(en.party.fields)).toEqual([...PARTY_FORM_FIELDS]);
  });

  it('labels every ally form field', () => {
    expect(Object.keys(en.allies.fields)).toEqual([...ALLY_FORM_FIELDS]);
    expect(Object.keys(en.allies.attackFields)).toEqual([...ATTACK_FORM_FIELDS]);
  });

  it('names every coin', () => {
    expect(Object.keys(en.gear.coinNames)).toEqual([...COINS]);
  });

  it('names every note kind and filter', () => {
    expect(Object.keys(en.notes.kinds)).toEqual([...NOTE_KINDS]);
    expect(Object.keys(en.notes.filters)).toEqual([...NOTE_FILTERS]);
    expect(Object.keys(en.notes.subjects)).toEqual([...NOTE_SUBJECT_KINDS]);
    expect(Object.keys(en.notes.aboutUnknown)).toEqual([...NOTE_SUBJECT_KINDS]);
  });

  it('names every look choice', () => {
    expect(Object.keys(en.settings.themes)).toEqual([...THEME_CHOICES]);
    expect(Object.keys(en.settings.palettes)).toEqual([...PALETTES]);
    expect(Object.keys(en.settings.fontSets)).toEqual([...FONT_SETS]);
    expect(Object.keys(en.settings.buttonShapes)).toEqual([...BUTTON_SHAPES]);
  });

  it('names every condition', () => {
    expect(Object.keys(en.conditions.names)).toEqual([...CONDITIONS]);
    expect(Object.keys(en.spells.line.conditions)).toEqual([...CONDITIONS]);
  });

  it('explains every condition and exhaustion level', () => {
    expect(Object.keys(en.conditions.explain)).toEqual([...CONDITIONS]);
    expect(Object.keys(en.conditions.exhaustionExplain)).toEqual([...EXHAUSTION_EXPLANATIONS]);
  });

  it('names every roll mode', () => {
    expect(Object.keys(en.dice.modes)).toEqual([...ROLL_MODES]);
  });

  it('words every roll label kind, part and copy', () => {
    expect(Object.keys(en.dice.labels)).toEqual([...ROLL_LABEL_KINDS]);
    expect(Object.keys(en.dice.parts)).toEqual([...ROLL_LABEL_PARTS]);
    expect(Object.keys(en.dice.copies)).toEqual([...SPELL_COUNT_NOUNS]);
  });

  it('names every grip', () => {
    expect(Object.keys(en.rolls.attack.grips)).toEqual([...GRIPS]);
  });

  it('names every spell count and healing kind', () => {
    expect(Object.keys(en.spells.line.noun)).toEqual([...SPELL_COUNT_NOUNS]);
    expect(Object.keys(en.spells.line.count)).toEqual(SPELL_COUNT_NOUNS.flatMap((noun) => [`${noun}_one`, `${noun}_other`]));
    expect(Object.keys(en.spells.line.heal)).toEqual([...SPELL_HEAL_KINDS]);
  });

  it("names every choice and refusal of the homebrew spell's line", () => {
    const spellLine = en.library.homebrew.spellLine;
    expect(Object.keys(spellLine.attacks)).toEqual(['none', ...SPELL_ATTACKS]);
    expect(Object.keys(spellLine.successes)).toEqual(['full', ...SPELL_SAVE_SUCCESS]);
    expect(Object.keys(spellLine.counts)).toEqual(['none', ...SPELL_COUNT_NOUNS]);
    expect(Object.keys(spellLine.heals)).toEqual(['none', ...SPELL_HEAL_KINDS]);
    expect(Object.keys(spellLine.issues)).toEqual([...SPELL_LINE_RULES]);
  });

  it("names every section of a spell's Roll dialog and each roll of every copy", () => {
    expect(Object.keys(en.spells.roll.sections)).toEqual([...SPELL_SECTION_KINDS, 'weaponHit']);
    expect(Object.keys(en.spells.roll.eachCopy)).toEqual([...SPELL_COUNT_NOUNS]);
  });

  it('names every resource recovery choice', () => {
    expect(Object.keys(en.resources.on)).toEqual([...RECOVERY_EVENTS]);
    expect(Object.keys(en.resources.summary.on)).toEqual([...RECOVERY_EVENTS]);
    expect(Object.keys(en.resources.amounts)).toEqual([...RECOVER_AMOUNT_KINDS]);
  });

  it('names every library filter and entry kind', () => {
    expect(Object.keys(en.library.filters)).toEqual([...LIBRARY_FILTERS]);
    expect(Object.keys(en.library.coins)).toEqual([...COINS]);
    expect(Object.keys(en.library.schools)).toEqual([...SPELL_SCHOOLS]);
    expect(Object.keys(en.library.itemCategories)).toEqual([...ITEM_CATEGORIES]);
    expect(Object.keys(en.library.magicItemKinds)).toEqual([...MAGIC_ITEM_KINDS]);
    expect(Object.keys(en.library.rarities)).toEqual(RARITIES.filter((rarity) => rarity !== 'varies'));
    expect(Object.keys(en.library.toolCategories)).toEqual([...TOOL_CATEGORIES]);
    expect(Object.keys(en.library.summary.languages)).toEqual([...LANGUAGE_KINDS]);
    expect(Object.keys(en.library.charges)).toEqual([...RECOVER_AMOUNT_KINDS, 'alsoShortRest', 'manual']);
    for (const kind of RECOVER_AMOUNT_KINDS) {
      expect(Object.keys(en.library.charges[kind])).toEqual(RECOVERY_EVENTS.filter((on) => on !== 'manual'));
    }
  });

  it('names every creature size, type, fact, term and attack, and the companion and creature rule words', () => {
    const { creature } = en.library;
    expect(Object.keys(en.library.creatureSizes)).toEqual([...CREATURE_SIZES]);
    expect(Object.keys(en.sizes)).toEqual([...CREATURE_SIZES]);
    expect(Object.keys(en.library.creatureTypes)).toEqual([...CREATURE_TYPES]);
    expect(Object.keys(en.library.creatureTypePlurals)).toEqual([...CREATURE_TYPES]);
    expect(Object.keys(creature.facts)).toEqual([...CREATURE_FACTS]);
    expect(Object.keys(creature.terms)).toEqual([...CREATURE_TERM_KINDS, 'spellLevelAbove']);
    expect(Object.keys(creature.attackTypes)).toEqual([...CREATURE_ATTACK_TYPES]);
    const { summary } = en.library.homebrew.effects;
    expect(Object.keys(summary.companionRoles)).toEqual([...COMPANION_ROLES]);
    expect(Object.keys(summary.creatureTargets)).toEqual([...CREATURE_PROFICIENCY_TARGETS]);
    expect(Object.keys(summary.creatureRules)).toEqual([...CREATURE_RULES]);
  });

  it('names every damage type, weapon damage choice and term kind of the creature form', () => {
    const { creature } = en.library.homebrew;
    expect(Object.keys(creature.damageTypes)).toEqual([...DAMAGE_TYPES, 'other']);
    expect(Object.keys(creature.weaponDamagePicks)).toEqual([...WEAPON_DAMAGE_PICKS]);
    expect(Object.keys(creature.termKinds)).toEqual([...CREATURE_TERM_KINDS]);
  });

  it('names every companion role and the rules a companion page shows', () => {
    const { companions } = en;
    expect(Object.keys(companions.of)).toEqual([...COMPANION_ROLES]);
    expect(Object.keys(companions.tags)).toEqual([...COMPANION_ROLES]);
    expect(Object.keys(companions.add)).toEqual(COMPANION_ROLES.filter((role) => role !== 'summon'));
    expect(Object.keys(companions.roleNouns)).toEqual(COMPANION_ROLES.filter((role) => role !== 'summon'));
    expect(Object.keys(companions.ruleTargets)).toEqual([...CREATURE_PROFICIENCY_TARGETS]);
    expect(Object.keys(companions.rules)).toEqual(CREATURE_RULES.filter((rule) => rule !== 'widen'));
  });

  it('names every homebrew type, its group and every effect kind', () => {
    expect(Object.keys(en.library.homebrew.types)).toEqual([...HOMEBREW_TYPES]);
    expect(Object.keys(en.library.homebrew.newTitles)).toEqual([...HOMEBREW_TYPES]);
    expect(Object.keys(en.library.homebrew.typeGroups)).toEqual(HOMEBREW_TYPE_GROUPS.map(({ group }) => group));
    expect(HOMEBREW_TYPE_GROUPS.flatMap(({ types }) => types)).toEqual([...HOMEBREW_TYPES]);
    expect(Object.keys(en.library.homebrew.focusKinds)).toEqual([...FOCUS_KINDS]);
    expect(Object.keys(en.library.homebrew.effectKinds)).toEqual([...EFFECT_KINDS]);
  });

  it('names every effect kind, group and choice of the effect forms', () => {
    const { effects } = en.library.homebrew;
    expect(Object.keys(effects.kinds)).toEqual([...EFFECT_KINDS, SPELL_BONUS]);
    expect(Object.keys(effects.groups)).toEqual(EFFECT_CHOICE_GROUPS.map(({ group }) => group));
    expect(Object.keys(effects.when)).toEqual([...WHEN]);
    expect(Object.keys(effects.form.proficiencyTypes)).toEqual([...PROFICIENCY_TYPES]);
    expect(Object.keys(effects.form.speedModes)).toEqual([...SPEED_MODES]);
    expect(Object.keys(effects.summary.speedModes)).toEqual([...SPEED_MODES]);
    expect(Object.keys(effects.form.hows)).toEqual([...SPEED_HOWS]);
    expect(Object.keys(effects.form.valueKinds)).toEqual([...VALUE_KINDS]);
    expect(Object.keys(effects.form.preparedKinds)).toEqual([...GRANT_PREPARED]);
    expect(Object.keys(effects.form.damageOfs)).toEqual([...SPELL_DAMAGE_OF]);
  });

  it('names every choice of the choice and swap forms', () => {
    const { form } = en.library.homebrew.effects;
    expect(Object.keys(form.chooseTypes)).toEqual([...CHOICE_TYPES]);
    expect(Object.keys(form.expertiseFroms)).toEqual([...EXPERTISE_FROMS]);
    expect(Object.keys(form.toolFroms)).toEqual([...TOOL_FROMS]);
    expect(Object.keys(form.languageFroms)).toEqual([...LANGUAGE_FROMS]);
    expect(Object.keys(form.weaponFroms)).toEqual([...WEAPON_FROMS]);
    expect(Object.keys(form.featureFroms)).toEqual([...FEATURE_FROMS]);
    expect(Object.keys(form.spellFroms)).toEqual([...SPELL_FROMS]);
    expect(Object.keys(form.swapAts)).toEqual(['never', ...SWAP_AT]);
    expect(Object.keys(form.swapTargets)).toEqual([...SWAP_TARGETS]);
  });

  it('names every choice and refusal of the resource, state, action, bonus and advantage forms', () => {
    const { form, issues } = en.library.homebrew.effects;
    expect(Object.keys(issues)).toEqual([...EFFECT_RULES]);
    expect(Object.keys(form.stateEnds)).toEqual([...STATE_ENDS]);
    expect(Object.keys(form.pickChanges)).toEqual([...PICK_CHANGES]);
    expect(Object.keys(form.pickKinds)).toEqual([...PICK_KINDS]);
    expect(Object.keys(form.regainKinds)).toEqual([...REGAIN_KINDS]);
    expect(Object.keys(form.slotKinds)).toEqual([...SLOT_KINDS]);
    expect(Object.keys(form.highestSlots)).toEqual([...MAX_LEVEL_KINDS]);
    expect(Object.keys(form.regainAmounts)).toEqual([...REGAIN_AMOUNTS]);
    expect(Object.keys(form.magicals)).toEqual([...MAGICAL_KINDS]);
    expect(Object.keys(form.weaponScopes)).toEqual(['any', ...BONUS_WEAPON_SCOPES]);
    expect(Object.keys(form.bonusChecks)).toEqual([...BONUS_CHECKS]);
    expect(Object.keys(form.ons)).toEqual([...ADVANTAGE_ON]);
  });

  it('names every refusal of Edit as JSON', () => {
    const { json } = en.library.homebrew.effects;
    expect(Object.keys(json.problems)).toEqual([...EFFECT_JSON_PROBLEMS]);
    expect(Object.keys(json.keys)).toEqual([...JSON_KEY_PROBLEMS]);
  });
});
