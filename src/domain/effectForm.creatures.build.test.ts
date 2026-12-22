import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coreRules, refIn } from '@/levelup/testRules';
import { companionGrants, stateCompanionSync } from '@/rules/companionGrants';
import { fittingCreatures } from '@/rules/creatureFilter';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { testItem, testName } from '@/rules/testLibrary';
import { newBuild, newCharacter, type BuildLevel } from './character';
import { choiceIdsFor, creatureReferencesIn } from './choiceIds';
import { creatureFilterFormFrom } from './creatureFilterForm';
import { blankEffectForm, parseEffectForm, type EffectForm } from './effectForm';
import { blankHomebrewForm, parseHomebrewForm, type HomebrewForm } from './homebrewForm';
import { libraryOf } from './library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryEntriesOf } from './pack';
import { parsePack } from './packSchema';

const PACK = 'homebrew-dm';
const SCORES = { str: 10, dex: 14, con: 13, int: 10, wis: 16, cha: 12 };
const RIPTIDE = 'tide-channel-divinity-riptide';

function fixture() {
  const result = parsePack(readFileSync('src/domain/fixtures/gloam-cloak.pack.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The fixture pack is ${result.reason}.`);
  }
  return libraryEntriesOf(result.pack);
}

const fixtureEntries = fixture();
const fixtureCompanion = fixtureEntries.flatMap((entry) => entry.entry.effects).find((effect) => effect.kind === 'companion');
const shadow = fixtureEntries.filter((entry) => entry.type === 'creature');

// The cloak's companion as a player fills in its form: the name, Summon, the shadow by a pick, and under More the state of
// another entry with Riptide picked.
const blank = blankEffectForm('companion');
const companionForm: EffectForm =
  blank.kind === 'companion'
    ? {
        ...blank,
        name: 'Shadow',
        role: 'summon',
        creatures: { ...blank.creatures, slugs: ['loose-shadow'] },
        state: { of: 'other', owner: RIPTIDE, id: 'riptide' },
      }
    : blank;
const rules = coreRules();
const parsed = parseEffectForm(companionForm, { ...choiceIdsFor([], [], 'entry'), creatures: creatureReferencesIn(rules.entries) });

function cloakEntry() {
  const homebrewBlank = blankHomebrewForm('magic-item', []);
  if (homebrewBlank.type !== 'magic-item' || !parsed.ok) {
    throw new Error('A blank magic item form is a magic item form, and the companion parses.');
  }
  const homebrew: HomebrewForm = { ...homebrewBlank, name: 'Gloam Cloak', kind: 'wondrous', rarity: 'rare', attunement: true, effects: [parsed.effect] };
  const result = parseHomebrewForm(homebrew, { id: homebrewEntryId(PACK, 'magic-item', 'gloam-cloak'), packId: PACK, createdAt: 1, updatedAt: 1 }, null);
  if (!result.ok) {
    throw new Error(`The cloak did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

const cloak = cloakEntry();
const library = libraryOf([...rules.entries, ...shadow, cloak], [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const levels: BuildLevel[] = [1, 2].map((characterLevel) => ({ characterLevel, hitPoints: { kind: characterLevel === 1 ? 'max' : 'average' }, improvement: null }));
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
const shadowGrant = `item:${attuned.id}#shadow`;

describe("the cloak's shadow made in the companion form", () => {
  it("is the fixture's companion effect", () => {
    expect(fixtureCompanion).toBeDefined();
    expect(parsed).toStrictEqual({ ok: true, effect: fixtureCompanion });
    expect(creatureFilterFormFrom({ slugs: ['loose-shadow'] })).toStrictEqual(companionForm.kind === 'companion' ? companionForm.creatures : null);
  });

  it('gives a level 2 Tide cleric a companion of the Riptide state, brought up with it as the only creature that fits', () => {
    const grantIn = (states: string[]) => {
      const character = { ...cleric, states };
      return companionGrants(character, derive(character, library, [attuned]), library).find((grant) => grant.key === shadowGrant);
    };
    expect(grantIn([])).toMatchObject({ name: 'Shadow', role: 'summon', state: { key: riptideState, active: false }, filter: { slugs: ['loose-shadow'] } });
    const held = grantIn([riptideState]);
    expect(held).toMatchObject({ state: { key: riptideState, active: true } });
    const sync = stateCompanionSync({
      companions: [],
      activeStates: new Set([riptideState]),
      grants: held === undefined ? [] : [held],
      creatures: (filter, level) => fittingCreatures(library.entries, filter, level),
    });
    expect(sync.bringUp.map(({ grant, creature }) => [grant.key, creature.entry.name])).toEqual([[shadowGrant, shadow[0]?.entry.name]]);
  });
});
