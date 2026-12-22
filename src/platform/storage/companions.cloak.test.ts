import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, libraryEntriesOf } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { playStateOf } from '@/domain/play';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { dawn, longRest } from '@/rules/rests';
import { endState, startState } from '@/rules/states';
import { testItem, testName } from '@/rules/testLibrary';
import { updateCharacter } from './characters';
import { applyCompanionHitPoints } from './companions';
import { db } from './db';
import { attuneItem } from './items';

const SCORES = { str: 10, dex: 14, con: 13, int: 10, wis: 16, cha: 12 };
const RIPTIDE = 'tide-channel-divinity-riptide';

function fixture() {
  const result = parsePack(readFileSync('src/domain/fixtures/gloam-cloak.pack.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The fixture pack is ${result.reason}.`);
  }
  return result.pack;
}

const rules = coreRules();
const library = libraryOf([...rules.entries, ...libraryEntriesOf(fixture())], [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const levels: BuildLevel[] = [1, 2].map((characterLevel) => ({ characterLevel, hitPoints: { kind: characterLevel === 1 ? 'max' : 'average' }, improvement: null }));
const build = {
  ...newBuild(SCORES),
  race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
  classes: [{ class: refIn(rules, 'class', 'cleric'), subclass: refIn(rules, 'subclass', 'tide'), levels, spellsKnown: [] }],
};
const cloak = testItem(library, 'gloam-cloak', 'hero', true, { attuned: true });
const riptideState = `${refIn(rules, 'feature', RIPTIDE).entryId}#riptide`;
const shadowGrant = `item:${cloak.id}#shadow`;

const withBuild = (character: Character): AutomatedCharacter => ({ ...character, build });
const sheetOf = (character: Character) => derive(withBuild(character), library, [cloak]);

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function stored(id: string): Promise<Character> {
  const character = await db.characters.get(id);
  if (character === undefined) {
    throw new Error(`No character ${id}.`);
  }
  return character;
}

async function setUp() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(5_000);
  await db.campaigns.add(newCampaign({ id: 'k1', name: testName('Campaign'), now: 1, installedPackIds: [] }));
  const hero = materialize({ ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }), build }, library, [cloak]);
  await db.characters.add(hero);
  await db.items.add(cloak);
  return hero;
}

// Uses Channel Divinity: Riptide as the Actions tab does, with every use regained first.
async function invokeRiptide(hero: Character) {
  const regained = { ...hero, resources: hero.resources.map((resource) => ({ ...resource, used: 0 })) };
  const line = sheetOf(regained).actions.find((action) => action.name === 'Channel Divinity: Riptide');
  if (line === undefined) {
    throw new Error('The cleric has Riptide.');
  }
  const started = startState(regained, riptideState, line.costs.map((cost) => ({ id: cost.resource, amount: cost.amount })));
  if (!started.ok) {
    throw new Error(`Riptide did not start: ${started.reason}`);
  }
  await updateCharacter(hero.id, { field: 'play', value: playStateOf(started.character) }, library);
  return stored(hero.id);
}

async function shadows() {
  return (await db.companions.toArray()).filter((companion) => companion.grant === shadowGrant);
}

describe('the shadow of "Gloam Cloak"', () => {
  it('comes up once at 16 hit points when Riptide starts, and no later save adds another', async () => {
    const hero = await setUp();
    expect(await db.companions.count()).toBe(0);

    const invoking = await invokeRiptide(hero);
    expect(invoking.states).toEqual([riptideState]);
    const [shadow] = await shadows();
    expect(shadow).toMatchObject({
      grant: shadowGrant,
      role: 'summon',
      state: riptideState,
      nickname: null,
      libraryRef: { packId: 'gloam-cloak', entryId: 'gloam-cloak:creature:loose-shadow' },
      creature: { name: 'Loose Shadow' },
      hitPoints: { current: 16, max: 16, temporary: 0 },
      castLevel: null,
      creatureType: null,
    });
    expect(await db.companions.count()).toBe(1);

    await updateCharacter(hero.id, { field: 'play', value: playStateOf(invoking) }, library);
    await updateCharacter(hero.id, { field: 'coins', coin: 'gp', value: 3 }, library);
    expect((await shadows()).map((companion) => companion.id)).toEqual([shadow?.id]);
  });

  it('ends Riptide and goes when damage takes it to 0, in one save, and a second tap finds it gone', async () => {
    const hero = await setUp();
    const invoking = await invokeRiptide(hero);
    const [shadow] = await shadows();
    if (shadow === undefined) {
      throw new Error('The shadow came up.');
    }
    const spent = invoking.resources.find((resource) => resource.name === 'Channel Divinity');
    expect(spent?.used).toBe(1);

    expect(await applyCompanionHitPoints(shadow.id, 'damage', 10, 16, { library })).toBe('saved');
    expect((await db.companions.get(shadow.id))?.hitPoints).toEqual({ current: 6, max: 16, temporary: 0 });
    expect(await applyCompanionHitPoints(shadow.id, 'damage', 6, 16, { library })).toBe('stateEnded');

    const after = await stored(hero.id);
    expect(after.states).toEqual([]);
    expect(after.resources.find((resource) => resource.name === 'Channel Divinity')?.used).toBe(1);
    expect(await db.companions.count()).toBe(0);
    expect(await applyCompanionHitPoints(shadow.id, 'damage', 1, 16, { library })).toBe('gone');
  });

  it('goes when Riptide is ended, undone, or over at a long rest or dawn', async () => {
    const hero = await setUp();
    const ways: ((invoking: Character) => Character)[] = [
      (invoking) => endState(invoking, riptideState, sheetOf(invoking).states),
      () => hero,
      (invoking) => {
        const rested = longRest(invoking, {});
        if (!rested.ok) {
          throw new Error(`No long rest: ${rested.reason}`);
        }
        return rested.character;
      },
      (invoking) => dawn(invoking, {}),
    ];
    for (const way of ways) {
      const invoking = await invokeRiptide(await stored(hero.id));
      expect(await db.companions.count()).toBe(1);

      await updateCharacter(hero.id, { field: 'play', value: playStateOf(way(invoking)) }, library);

      expect(await db.companions.count()).toBe(0);
      expect((await stored(hero.id)).states).toEqual([]);
    }
  });

  it('stays while Riptide holds after the cloak is unattuned, and goes with the state', async () => {
    const hero = await setUp();
    const invoking = await invokeRiptide(hero);

    expect(await attuneItem(cloak.id, false, library)).toEqual({ ok: true });
    expect(await db.companions.count()).toBe(1);
    expect((await stored(hero.id)).states).toEqual([riptideState]);

    await updateCharacter(hero.id, { field: 'play', value: { ...playStateOf(invoking), states: [] } }, library);
    expect(await db.companions.count()).toBe(0);
  });
});
