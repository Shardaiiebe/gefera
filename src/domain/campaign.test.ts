import { describe, expect, it } from 'vitest';
import {
  lacksPackFields,
  lacksRollEachDart,
  newCampaign,
  upgradeCampaignV1,
  upgradeCampaignV2,
  upgradeCampaignV3,
  withDefaultRules,
  withFirstHomebrewPack,
  withLevelling,
  withOptionalRule,
  withPack,
  withPhbPack,
  withRollEachDart,
  type Campaign,
  type CampaignV2,
} from './campaign';
import { parseName } from './name';

function name(input: string) {
  const result = parseName(input);
  if (!result.ok) {
    throw new Error(input);
  }
  return result.name;
}

const campaign: Campaign = {
  id: 'c1',
  name: 'The Salt Road',
  packIds: ['srd-5.1'],
  optionalRules: [],
  levelling: 'milestone',
  rollEachDart: false,
  createdAt: 1,
  updatedAt: 2,
};

// The campaign as versions 7 to 11 stored it, before levelling.
const v2: CampaignV2 = { id: 'c1', name: 'The Salt Road', packIds: ['srd-5.1'], optionalRules: [], createdAt: 1, updatedAt: 2 };

describe('newCampaign', () => {
  it('starts with no packs, the Feats rule on and both times set to now', () => {
    expect(newCampaign({ id: 'c1', name: name('The Salt Road'), now: 5, installedPackIds: [] })).toEqual({
      ...campaign,
      packIds: [],
      optionalRules: ['srd-5.1:rule:feats'],
      levelling: 'milestone',
      createdAt: 5,
      updatedAt: 5,
    });
  });

  it('switches the PHB on when the device has it, and no other installed pack', () => {
    const create = (installedPackIds: readonly string[]) =>
      newCampaign({ id: 'c1', name: name('The Salt Road'), now: 5, installedPackIds }).packIds;
    expect(create(['test-book'])).toEqual([]);
    expect(create(['test-book', 'phb-2014'])).toEqual(['phb-2014']);
  });
});

describe('withDefaultRules', () => {
  it('switches the Feats rule on and changes nothing else', () => {
    const own = { ...campaign, optionalRules: ['test-book:rule:own-origin'] };
    expect(withDefaultRules(own)).toEqual({
      ...own,
      optionalRules: ['test-book:rule:own-origin', 'srd-5.1:rule:feats'],
      levelling: 'milestone',
    });
  });

  it('leaves a campaign that has it on as it is, so it can run twice', () => {
    const once = withDefaultRules(campaign);
    expect(withDefaultRules(once)).toBe(once);
  });
});

describe('upgradeCampaignV1', () => {
  it('gives an old campaign the SRD and no optional rules', () => {
    expect(upgradeCampaignV1({ id: 'c1', name: 'The Salt Road', createdAt: 1, updatedAt: 2 })).toEqual(v2);
  });

  it('keeps packs and rules the row already has', () => {
    const own = { ...v2, packIds: ['test-book'], optionalRules: ['test-book:rule:own-origin'] };
    expect(upgradeCampaignV1(own)).toEqual(own);
    expect(upgradeCampaignV1({ ...v2, packIds: [] })).toEqual({ ...v2, packIds: [] });
  });
});

describe('upgradeCampaignV2', () => {
  it('levels an old campaign by milestone', () => {
    expect(upgradeCampaignV2(v2)).toEqual(campaign);
  });

  it('keeps the levelling the row already has', () => {
    expect(upgradeCampaignV2({ ...v2, levelling: 'xp' })).toEqual({ ...campaign, levelling: 'xp' });
  });
});

describe('withLevelling', () => {
  it('switches to XP with a new updated time and is the same campaign when nothing changes', () => {
    expect(withLevelling(campaign, 'xp', 9)).toEqual({ ...campaign, levelling: 'xp', updatedAt: 9 });
    expect(withLevelling(campaign, 'milestone', 9)).toBe(campaign);
  });
});

describe('upgradeCampaignV3', () => {
  it('lets the darts of an old campaign share one roll and keeps the choice a row has', () => {
    const { rollEachDart, ...v3 } = campaign;
    expect(rollEachDart).toBe(false);
    expect(lacksRollEachDart(v3)).toBe(true);
    expect(lacksRollEachDart(campaign)).toBe(false);
    expect(upgradeCampaignV3(v3)).toEqual(campaign);
    expect(upgradeCampaignV3({ ...v3, rollEachDart: true })).toEqual({ ...campaign, rollEachDart: true });
  });
});

describe('withRollEachDart', () => {
  it('switches to a roll per dart with a new updated time and is the same campaign when nothing changes', () => {
    expect(withRollEachDart(campaign, true, 9)).toEqual({ ...campaign, rollEachDart: true, updatedAt: 9 });
    expect(withRollEachDart(campaign, false, 9)).toBe(campaign);
  });
});

describe('withFirstHomebrewPack', () => {
  it('switches the first homebrew pack on and changes nothing else', () => {
    expect(withFirstHomebrewPack(campaign)).toEqual({ ...campaign, packIds: ['srd-5.1', 'homebrew'] });
  });

  it('leaves a campaign that has it on as it is, so it can run twice', () => {
    const once = withFirstHomebrewPack(campaign);
    expect(withFirstHomebrewPack(once)).toBe(once);
  });
});

describe('withPhbPack', () => {
  it('switches the PHB on and changes nothing else', () => {
    expect(withPhbPack(campaign)).toEqual({ ...campaign, packIds: ['srd-5.1', 'phb-2014'] });
  });

  it('leaves a campaign that has it on as it is, so it can run twice', () => {
    const once = withPhbPack(campaign);
    expect(withPhbPack(once)).toBe(once);
  });
});

describe('lacksPackFields', () => {
  it('is true until both fields are there', () => {
    expect(lacksPackFields({ id: 'c1' })).toBe(true);
    expect(lacksPackFields({ id: 'c1', packIds: [] })).toBe(true);
    expect(lacksPackFields(campaign)).toBe(false);
  });
});

describe('withPack', () => {
  it('switches a pack on or off and bumps updatedAt', () => {
    const on = withPack(campaign, 'test-book', true, 9);
    expect(on).toEqual({ ...campaign, packIds: ['srd-5.1', 'test-book'], updatedAt: 9 });
    expect(withPack(on, 'srd-5.1', false, 10)).toEqual({ ...campaign, packIds: ['test-book'], updatedAt: 10 });
  });

  it('returns the same campaign when nothing changes', () => {
    expect(withPack(campaign, 'srd-5.1', true, 9)).toBe(campaign);
    expect(withPack(campaign, 'test-book', false, 9)).toBe(campaign);
  });
});

describe('withOptionalRule', () => {
  it('switches a rule on or off and bumps updatedAt', () => {
    const on = withOptionalRule(campaign, 'test-book:rule:own-origin', true, 9);
    expect(on).toEqual({ ...campaign, optionalRules: ['test-book:rule:own-origin'], updatedAt: 9 });
    expect(withOptionalRule(on, 'test-book:rule:own-origin', false, 10)).toEqual({ ...campaign, updatedAt: 10 });
  });

  it('returns the same campaign when nothing changes', () => {
    const on = withOptionalRule(campaign, 'test-book:rule:own-origin', true, 9);
    expect(withOptionalRule(on, 'test-book:rule:own-origin', true, 10)).toBe(on);
    expect(withOptionalRule(campaign, 'test-book:rule:own-origin', false, 10)).toBe(campaign);
  });
});
