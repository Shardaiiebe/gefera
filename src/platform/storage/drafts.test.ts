import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCharacter } from '@/domain/character';
import { emptyDraftBuild, newDraft, type Draft, type DraftChange } from '@/domain/draft';
import { createCampaign } from './campaigns';
import { db } from './db';
import { changeDraft, createDraft, deleteDraft, finishCharacter, watchDraft } from './drafts';
import { readOnce, validName } from './testHelpers';

afterEach(async () => {
  vi.useRealTimers();
  await db.delete({ disableAutoOpen: false });
});

async function setUp(): Promise<Draft> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(1_000);
  const campaign = await createCampaign(validName('Campaign'));
  const created = await createDraft(campaign.id);
  // These tests cover manual drafts; the automated ones are in drafts.build.test.ts.
  await changeDraft(created.id, { field: 'build', value: null });
  vi.setSystemTime(5_000);
  return { ...created, build: null };
}

function completeChanges(): DraftChange[] {
  return [
    { field: 'name', value: validName('Veylan') },
    { field: 'race', value: 'Half-elf' },
    { field: 'classes', value: [{ name: 'Cleric', level: 3 }] },
    ...(['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map(
      (ability): DraftChange => ({ field: 'abilityScore', ability, value: 12 }),
    ),
    { field: 'saveProficiency', ability: 'wis', value: true },
    { field: 'hitPoints', part: 'max', value: 24 },
    { field: 'armorClass', value: 16 },
    { field: 'speed', value: 30 },
    { field: 'proficiencyList', list: 'languages', value: ['Common'] },
  ];
}

async function completeDraft(): Promise<Draft> {
  const draft = await setUp();
  for (const change of completeChanges()) {
    await changeDraft(draft.id, change);
  }
  vi.setSystemTime(9_000);
  return draft;
}

describe('createDraft', () => {
  it('stores an empty draft', async () => {
    const created = await setUp();

    expect(created).toEqual(newDraft({ id: created.id, campaignId: created.campaignId, now: 1_000 }));
    expect(await db.drafts.get(created.id)).toEqual(created);
  });

  it('starts a draft that fills in from the rules', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000);
    const campaign = await createCampaign(validName('Campaign'));
    const created = await createDraft(campaign.id);

    expect(created).toEqual({ ...newDraft({ id: created.id, campaignId: campaign.id, now: 1_000 }), build: emptyDraftBuild() });
    expect(await db.drafts.get(created.id)).toEqual(created);
  });

  it('rejects a campaign that does not exist', async () => {
    await expect(createDraft('missing')).rejects.toThrow('Campaign missing does not exist.');
    expect(await db.drafts.count()).toBe(0);
  });
});

describe('changeDraft', () => {
  const cases: [string, DraftChange, (draft: Draft) => Draft][] = [
    ['name', { field: 'name', value: validName('Veylan') }, (d) => ({ ...d, name: 'Veylan' })],
    ['an empty name', { field: 'name', value: '' }, (d) => d],
    ['race', { field: 'race', value: 'Half-elf' }, (d) => ({ ...d, race: 'Half-elf' })],
    [
      'the ability score method',
      { field: 'abilityMethod', value: 'standardArray' },
      (d) => ({ ...d, abilityMethod: 'standardArray' }),
    ],
    ['the point-buy budget', { field: 'pointBuyBudget', value: 99 }, (d) => ({ ...d, pointBuyBudget: 99 })],
    ['a point-buy budget of 0', { field: 'pointBuyBudget', value: 0 }, (d) => ({ ...d, pointBuyBudget: 0 })],
    [
      'classes',
      { field: 'classes', value: [{ name: 'Cleric', level: null }] },
      (d) => ({ ...d, classes: [{ name: 'Cleric', level: null }] }),
    ],
    [
      'an ability score',
      { field: 'abilityScore', ability: 'wis', value: 16 },
      (d) => ({ ...d, abilityScores: { ...d.abilityScores, wis: 16 } }),
    ],
    [
      'a save proficiency',
      { field: 'saveProficiency', ability: 'cha', value: true },
      (d) => ({ ...d, saveProficiencies: { ...d.saveProficiencies, cha: true } }),
    ],
    [
      'a skill',
      { field: 'skill', skill: 'stealth', value: 'expertise' },
      (d) => ({ ...d, skills: { ...d.skills, stealth: 'expertise' } }),
    ],
    ['max hit points', { field: 'hitPoints', part: 'max', value: 31 }, (d) => ({ ...d, hitPoints: { max: 31 } })],
    ['armor class', { field: 'armorClass', value: 16 }, (d) => ({ ...d, armorClass: 16 })],
    ['speed', { field: 'speed', value: 25 }, (d) => ({ ...d, speed: 25 })],
    [
      'tools',
      { field: 'tools', value: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }] },
      (d) => ({
        ...d,
        proficiencies: { ...d.proficiencies, tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }] },
      }),
    ],
    [
      'a proficiency list',
      { field: 'proficiencyList', list: 'armor', value: ['Shields'] },
      (d) => ({ ...d, proficiencies: { ...d.proficiencies, armor: ['Shields'] } }),
    ],
  ];

  it.each(cases)('writes only %s and the updated time', async (_label, change, expected) => {
    const draft = await setUp();

    await changeDraft(draft.id, change);

    expect(await db.drafts.get(draft.id)).toEqual({ ...expected(draft), updatedAt: 5_000 });
  });

  it('clears a value back to empty', async () => {
    const draft = await setUp();
    await changeDraft(draft.id, { field: 'abilityScore', ability: 'str', value: 15 });

    await changeDraft(draft.id, { field: 'abilityScore', ability: 'str', value: null });

    expect((await db.drafts.get(draft.id))?.abilityScores).toEqual(draft.abilityScores);
  });

  it('rejects an unknown id', async () => {
    await expect(changeDraft('missing', { field: 'speed', value: 25 })).rejects.toThrow(
      'Draft missing does not exist.',
    );
    expect(await db.drafts.count()).toBe(0);
  });

  it('clears the scores that do not fit a new method and stores the rest', async () => {
    const draft = await setUp();
    for (const [ability, value] of [
      ['str', 15],
      ['dex', 17],
      ['con', 15],
      ['int', 10],
    ] as const) {
      await changeDraft(draft.id, { field: 'abilityScore', ability, value });
    }

    await changeDraft(draft.id, { field: 'abilityMethod', value: 'standardArray' });

    expect(await db.drafts.get(draft.id)).toMatchObject({
      abilityMethod: 'standardArray',
      abilityScores: { str: 15, dex: null, con: null, int: 10, wis: null, cha: null },
    });
  });

  const pointBuyDraft: DraftChange[] = [
    { field: 'abilityMethod', value: 'pointBuy' },
    { field: 'abilityScore', ability: 'str', value: 15 },
    { field: 'abilityScore', ability: 'dex', value: 15 },
    { field: 'abilityScore', ability: 'con', value: 15 },
  ];

  it.each<[string, DraftChange[], DraftChange]>([
    ['a budget of 100', [], { field: 'pointBuyBudget', value: 100 }],
    ['a budget of -1', [], { field: 'pointBuyBudget', value: -1 }],
    ['a fractional budget', [], { field: 'pointBuyBudget', value: 2.5 }],
    ['an unknown method', [], JSON.parse('{ "field": "abilityMethod", "value": "rolled" }') as DraftChange],
    ['a point-buy score over the budget', pointBuyDraft, { field: 'abilityScore', ability: 'int', value: 9 }],
    [
      'a point-buy score out of range',
      [{ field: 'abilityMethod', value: 'pointBuy' }],
      { field: 'abilityScore', ability: 'wis', value: 16 },
    ],
    ['a budget below the points spent', pointBuyDraft, { field: 'pointBuyBudget', value: 26 }],
    [
      'a standard array value used twice',
      [
        { field: 'abilityMethod', value: 'standardArray' },
        { field: 'abilityScore', ability: 'str', value: 15 },
      ],
      { field: 'abilityScore', ability: 'cha', value: 15 },
    ],
    [
      'a tool with an unknown ability',
      [],
      JSON.parse('{ "field": "tools", "value": [{ "name": "Lute", "proficiency": "proficient", "ability": "luck" }] }') as DraftChange,
    ],
  ])('refuses %s and keeps the stored draft', async (_label, before, change) => {
    const draft = await setUp();
    for (const earlier of before) {
      await changeDraft(draft.id, earlier);
    }
    const stored = await db.drafts.get(draft.id);

    await expect(changeDraft(draft.id, change)).rejects.toThrow('Invalid draft.');

    expect(await db.drafts.get(draft.id)).toEqual(stored);
  });

  it('accepts a point-buy score that spends the last points', async () => {
    const draft = await setUp();
    for (const change of pointBuyDraft) {
      await changeDraft(draft.id, change);
    }

    await changeDraft(draft.id, { field: 'abilityScore', ability: 'int', value: 8 });

    expect((await db.drafts.get(draft.id))?.abilityScores.int).toBe(8);
  });
});

describe('finishCharacter', () => {
  it('turns a complete draft into a character and removes the draft', async () => {
    const draft = await completeDraft();

    const result = await finishCharacter(draft.id);

    expect(result).toMatchObject({ ok: true, character: { id: draft.id, createdAt: 1_000, updatedAt: 9_000 } });
    expect(await db.drafts.count()).toBe(0);
    expect(await db.characters.get(draft.id)).toEqual(result.ok ? result.character : undefined);
  });

  it('writes nothing for an incomplete draft', async () => {
    const draft = await setUp();
    await changeDraft(draft.id, { field: 'race', value: 'Elf' });
    const stored = await db.drafts.get(draft.id);

    expect(await finishCharacter(draft.id)).toEqual({
      ok: false,
      missing: ['basics', 'classes', 'abilities', 'saves', 'combat'],
      unavailable: [],
    });
    expect(await db.drafts.get(draft.id)).toEqual(stored);
    expect(await db.characters.count()).toBe(0);
  });

  it('keeps the draft when the character cannot be added', async () => {
    const draft = await completeDraft();
    const taken = newCharacter({ id: draft.id, campaignId: draft.campaignId, name: validName('Taken'), now: 1 });
    await db.characters.add(taken);
    const stored = await db.drafts.get(draft.id);

    await expect(finishCharacter(draft.id)).rejects.toThrow();

    expect(await db.drafts.get(draft.id)).toEqual(stored);
    expect(await db.characters.toArray()).toEqual([taken]);
  });

  it('rejects an unknown id', async () => {
    await expect(finishCharacter('missing')).rejects.toThrow('Draft missing does not exist.');
  });
});

describe('deleteDraft', () => {
  it('removes only that draft', async () => {
    const kept = await setUp();
    const removed = await createDraft(kept.campaignId);

    await deleteDraft(removed.id);

    expect(await db.drafts.toArray()).toEqual([kept]);
  });
});

describe('watchDraft', () => {
  it('gives the draft with its campaign', async () => {
    const draft = await setUp();
    const campaign = await db.campaigns.get(draft.campaignId);

    expect(await readOnce(watchDraft(draft.id))).toEqual({ draft, campaign });
  });

  it.each(['missing', ''])('gives undefined for the unknown id "%s"', async (id) => {
    expect(await readOnce(watchDraft(id))).toBeUndefined();
  });

  it('emits again after a change and undefined after finishing', async () => {
    const draft = await setUp();
    vi.useRealTimers();
    const values: unknown[] = [];
    const subscription = watchDraft(draft.id).subscribe({
      next: (value) => {
        values.push(value);
      },
      error: vi.fn(),
    });

    await vi.waitFor(() => {
      expect(values).toHaveLength(1);
    });
    await changeDraft(draft.id, { field: 'speed', value: 25 });
    await vi.waitFor(() => {
      expect(values.at(-1)).toMatchObject({ draft: { speed: 25 } });
    });
    for (const change of completeChanges()) {
      await changeDraft(draft.id, change);
    }
    expect((await finishCharacter(draft.id)).ok).toBe(true);
    await vi.waitFor(() => {
      expect(values.at(-1)).toBeUndefined();
    });
    subscription.unsubscribe();
  });
});
