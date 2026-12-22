import { describe, expect, it } from 'vitest';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf, type FeatureEntry, type PackFile } from '@/domain/pack';
import { featureKey } from './deriveSources';
import { derive, type AutomatedCharacter } from './derive';
import { companionPack } from './testCompanions';
import { ref, TEST_FEATS_RULE_ID, TEST_PACK_ID, veylan, veylanBuild } from './testLibrary';

const OPTIONAL_RULE = `${TEST_PACK_ID}:rule:optional-features`;
const herdBond = ref('feature', 'herd-bond').entryId;
const primalBond = ref('feature', 'primal-bond').entryId;
const groveSource = { id: ref('feature', 'grove').entryId, name: 'Grove', level: null };
const groveRule = { rule: { rule: 'attacksPerAction', count: 2 }, source: groveSource };

// The companion pack with a cleric feature an optional rule adds that replaces Herd Bond; Grove's rule on
// "herd-bond#companion" stands in for a rule another feature puts on the companion.
function replacingPack(companionId: string): PackFile {
  const pack = companionPack();
  const bond = pack.entries.features.find((feature) => feature.id === herdBond);
  if (bond === undefined) {
    throw new Error('The companion pack holds Herd Bond.');
  }
  const effects: Effect[] = [
    { kind: 'companion', id: companionId, name: 'Primal Bond', role: 'companion', creatures: { slugs: ['wolf'] } },
    { kind: 'creatureRule', on: `#${companionId}`, rule: 'proficiencyBonus', to: ['allSaves', 'abilityChecks'] },
  ];
  const primal: FeatureEntry = { ...bond, id: primalBond, name: 'Primal Bond', rule: OPTIONAL_RULE, replaces: ['Herd Bond'], effects };
  pack.entries.features = [...pack.entries.features, primal];
  return pack;
}

const libraryWith = (pack: PackFile, rules: string[]) => libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID, ...rules]);
const hero = (removed: string[] = []): AutomatedCharacter => ({ ...veylan(), build: { ...veylanBuild(), removed: [...veylanBuild().removed, ...removed] } });

describe('a feature that replaces one holding a companion', () => {
  it("points the replaced feature's companion rules at the replacer's grant and drops the replaced feature's own", () => {
    const sheet = derive(hero(), libraryWith(replacingPack('companion'), [OPTIONAL_RULE]), []);
    const grant = `${primalBond}#companion`;
    expect(sheet.companionGrants.map((each) => each.key)).toEqual([grant]);
    expect(sheet.creatureRules.filter((rule) => rule.on === grant)).toEqual([
      { on: grant, rule: { rule: 'proficiencyBonus', to: ['allSaves', 'abilityChecks'] }, source: { id: primalBond, name: 'Primal Bond', level: null } },
      { on: grant, ...groveRule },
    ]);
    expect(sheet.creatureRules.some((rule) => rule.on.startsWith(herdBond))).toBe(false);
  });

  it('leaves the rule on the replaced companion when the replacer holds no companion of that id', () => {
    const sheet = derive(hero(), libraryWith(replacingPack('beast'), [OPTIONAL_RULE]), []);
    expect(sheet.companionGrants.map((each) => each.key)).toEqual([`${primalBond}#beast`]);
    expect(sheet.creatureRules.filter((rule) => rule.rule.rule === 'attacksPerAction')).toEqual([{ on: `${herdBond}#companion`, ...groveRule }]);
  });

  it('changes nothing while the replacing is off: the optional rule switched off, or the replacer struck', () => {
    const pack = replacingPack('companion');
    for (const sheet of [derive(hero(), libraryWith(pack, []), []), derive(hero([featureKey(primalBond)]), libraryWith(pack, [OPTIONAL_RULE]), [])]) {
      expect(sheet.companionGrants.map((each) => each.key)).toEqual([`${herdBond}#companion`]);
      expect(sheet.creatureRules.filter((rule) => rule.rule.rule === 'attacksPerAction')).toEqual([{ on: `${herdBond}#companion`, ...groveRule }]);
      expect(sheet.creatureRules.some((rule) => rule.on.startsWith(primalBond))).toBe(false);
    }
  });
});
