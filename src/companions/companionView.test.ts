import { describe, expect, it } from 'vitest';
import { newCompanion, type Companion } from '@/domain/companion';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import type { CompanionGrant } from '@/rules/companionGrants';
import { companionSheet, type SourcedCreatureRule } from '@/rules/companionSheet';
import { testName, veylan } from '@/rules/testLibrary';
import {
  addOffer,
  addOptions,
  addRefusalText,
  atCompanionLimit,
  castLevels,
  checkRoll,
  checkRolls,
  companionName,
  companionNumbers,
  companionReadOnly,
  companionRowDetail,
  companionsNotReadyText,
  companionStateName,
  companionSubtitle,
  creatureOffer,
  grantChoiceDetail,
  grantedFields,
  grantOf,
  nextHeld,
  oneAtATimeText,
  ruleLines,
  saveRolls,
  skillRolls,
  typeChoices,
} from './companionView';

const t = i18n.t;
const owl = testCreature('srd-5.1', 'owl', { name: 'Owl', size: 'tiny', challenge: '0', hitPoints: { average: 1, dice: { die: 'd4', count: 1 } } });
const familiarSource = { id: 'srd-5.1:spell:find-familiar', name: 'Find Familiar', level: null };
const chainSource = { id: 'srd-5.1:feature:pact-of-the-chain', name: 'Pact of the Chain', level: 3 };
const companionSource = { id: 'test-extras:feature:houndwarden-trail-hound', name: 'Trail Hound', level: 3 };
const cloakSource = { id: 'item:cloak', name: 'Gloam Cloak', level: null };

function grant(key: string, patch: Partial<CompanionGrant> = {}): CompanionGrant {
  return {
    key,
    name: 'Find Familiar',
    role: 'familiar',
    source: familiarSource,
    level: 3,
    classId: null,
    state: null,
    filter: { slugs: ['owl'] },
    rules: [],
    spellcasting: null,
    spellLevel: 1,
    ...patch,
  };
}

const familiar = grant('srd-5.1:spell:find-familiar#familiar');
const shadow = grant('item:cloak#shadow', {
  name: 'Shadow',
  role: 'summon',
  source: cloakSource,
  state: { key: 'test-extras:feature:tide-channel-divinity-riptide#riptide', name: 'Riptide', active: true },
  spellLevel: null,
});
const riptide = { id: 'test-extras:feature:tide-channel-divinity-riptide#riptide', name: 'Riptide' };
const rangers = grant('test-extras:feature:houndwarden-trail-hound#hound', { name: 'Trail Hound', role: 'companion', source: companionSource, spellLevel: null });

function companion(patch: Partial<Companion> = {}): Companion {
  return {
    ...newCompanion({
      id: 'c1',
      owner: { id: 'veylan', campaignId: 'k1' },
      fields: {
        grant: familiar.key,
        role: 'familiar',
        state: null,
        nickname: null,
        creature: owl,
        libraryRef: { packId: 'srd-5.1', entryId: owl.id },
        castLevel: null,
        creatureType: null,
        maxHitPoints: 1,
      },
      now: 1,
    }),
    ...patch,
  };
}

describe('companionName', () => {
  it('is the nickname, else the creature name', () => {
    expect(companionName(companion())).toBe('Owl');
    expect(companionName(companion({ nickname: testName('Pip') }))).toBe('Pip');
  });
});

describe('grantOf', () => {
  it('finds the grant by its key, none for a companion added by hand or not granted any more', () => {
    expect(grantOf(companion(), [rangers, familiar])).toBe(familiar);
    expect(grantOf(companion({ grant: null }), [familiar])).toBeNull();
    expect(grantOf(companion(), [rangers])).toBeNull();
  });
});

describe('companionStateName', () => {
  const shade = companion({ grant: shadow.key, state: riptide.id });

  it('names the stored state from the owner, so a companion whose grant is gone keeps it', () => {
    expect(companionStateName(shade, null, [riptide])).toBe('Riptide');
    expect(companionStateName(shade, shadow, [{ ...riptide, name: 'Undertow' }])).toBe('Undertow');
  });

  it('falls back to the grant, and is null for a companion that holds in no state', () => {
    expect(companionStateName(shade, shadow, [])).toBe('Riptide');
    expect(companionStateName(shade, null, [])).toBeNull();
    expect(companionStateName(companion(), familiar, [riptide])).toBeNull();
  });
});

describe('companionRowDetail', () => {
  it('names the creature only when nicknamed, then what grants it', () => {
    expect(companionRowDetail(companion(), familiar, [], t)).toBe('Find Familiar');
    expect(companionRowDetail(companion({ nickname: testName('Pip') }), familiar, [], t)).toBe('Owl · Find Familiar');
  });

  it('says which state a summons holds in', () => {
    expect(companionRowDetail(companion({ nickname: testName('Shade') }), shadow, [], t)).toBe('Owl · While Riptide');
  });

  it('still says the state once the grant is gone', () => {
    const shade = companion({ grant: shadow.key, state: riptide.id });
    expect(companionRowDetail(shade, null, [riptide], t)).toBe('While Riptide');
    expect(companionRowDetail(shade, null, [], t)).toBeNull();
  });

  it('has no line for a companion added by hand without a nickname', () => {
    expect(companionRowDetail(companion({ grant: null }), null, [], t)).toBeNull();
  });
});

describe('companionSubtitle', () => {
  it('says whose it is by its stored role, which outlives the grant', () => {
    expect(companionSubtitle(companion(), 'Hesk', t)).toBe('Familiar of Hesk');
    expect(companionSubtitle(companion({ role: 'companion' }), 'Hesk', t)).toBe('Companion of Hesk');
    expect(companionSubtitle(companion({ role: 'steed' }), 'Hesk', t)).toBe('Steed of Hesk');
    expect(companionSubtitle(companion({ role: 'summon' }), 'Hesk', t)).toBe('Summoned by Hesk');
  });

  it('leads with the creature when nicknamed', () => {
    expect(companionSubtitle(companion({ nickname: testName('Pip') }), 'Hesk', t)).toBe('Owl · Familiar of Hesk');
  });
});

describe('addOptions', () => {
  const clockworkGuard = grant('test-book:feature:clockwork-guard#companion', {
    name: 'Clockwork Guard',
    role: 'companion',
    source: { id: 'test-book:feature:clockwork-guard', name: 'Clockwork Guard', level: 3 },
  });
  const wisp = grant('item:imbue#wisp', {
    name: 'Wisp Servant',
    role: 'companion',
    source: { id: 'item:imbue', name: 'Imbue Item: Wisp Servant', level: null },
  });
  const steed = grant('k#steed', { role: 'steed' });
  const button = (of: CompanionGrant) => ({ grant: of, offer: 'button' as const });

  it('names the role, and the summons itself', () => {
    expect(addOptions([familiar, rangers, steed, shadow].map(button), t)).toEqual([
      { key: 'role:familiar', label: 'Add familiar', grants: [familiar], noneFits: [] },
      { key: 'role:companion', label: 'Add companion', grants: [rangers], noneFits: [] },
      { key: 'role:steed', label: 'Add steed', grants: [steed], noneFits: [] },
      { key: shadow.key, label: 'Add Shadow', grants: [shadow], noneFits: [] },
    ]);
  });

  it('gives grants that share a role one button where the first one sits, and each summons its own', () => {
    const chain = grant('chain#familiar', { source: chainSource });
    const ghost = grant('item:cloak#ghost', { name: 'Ghost', role: 'summon', source: cloakSource });
    expect(addOptions([clockworkGuard, familiar, shadow, wisp, ghost, chain].map(button), t)).toEqual([
      { key: 'role:companion', label: 'Add companion', grants: [clockworkGuard, wisp], noneFits: [] },
      { key: 'role:familiar', label: 'Add familiar', grants: [familiar, chain], noneFits: [] },
      { key: shadow.key, label: 'Add Shadow', grants: [shadow], noneFits: [] },
      { key: ghost.key, label: 'Add Ghost', grants: [ghost], noneFits: [] },
    ]);
  });

  it('keeps the grants no creature fits apart from those it offers, and leaves hidden ones out', () => {
    expect(
      addOptions(
        [
          { grant: clockworkGuard, offer: 'noneFits' },
          button(wisp),
          { grant: familiar, offer: 'noneFits' },
          { grant: grant('chain#familiar', { source: chainSource }), offer: 'hidden' },
          { grant: shadow, offer: 'hidden' },
        ],
        t,
      ),
    ).toEqual([
      { key: 'role:companion', label: 'Add companion', grants: [wisp], noneFits: [clockworkGuard] },
      { key: 'role:familiar', label: 'Add familiar', grants: [], noneFits: [familiar] },
    ]);
  });

  it('lines a grant up under what grants it, unless that has its own name', () => {
    expect(grantChoiceDetail(wisp)).toBe('Imbue Item: Wisp Servant');
    expect(grantChoiceDetail(clockworkGuard)).toBeNull();
  });
});

describe('oneAtATimeText', () => {
  it('names the role, or the summons by its grant', () => {
    expect(oneAtATimeText('familiar', familiar, t)).toBe('Only one familiar at a time.');
    expect(oneAtATimeText('companion', null, t)).toBe('Only one companion at a time.');
    expect(oneAtATimeText('summon', shadow, t)).toBe('Only one Shadow at a time.');
  });

  it('keeps the role once the grant is gone, and calls a summons without it a companion', () => {
    expect(oneAtATimeText('familiar', null, t)).toBe('Only one familiar at a time.');
    expect(oneAtATimeText('summon', null, t)).toBe('Only one companion at a time.');
  });
});

describe('addRefusalText', () => {
  it('says why an add was refused', () => {
    expect(addRefusalText('stateEnded', shadow, t)).toBe('Riptide has ended.');
    expect(addRefusalText('oneAtATime', familiar, t)).toBe('Only one familiar at a time.');
    expect(addRefusalText('oneAtATime', null, t)).toBe('Only one companion at a time.');
    expect(addRefusalText('tooMany', familiar, t)).toBe('You can add at most 20.');
  });
});

describe('companionsNotReadyText', () => {
  it('says to wait while the companions load, that they failed, and nothing once they are ready', () => {
    expect(companionsNotReadyText('loading', t)).toBe('Wait until the companions have loaded.');
    expect(companionsNotReadyText('failed', t)).toBe('The companions could not be loaded.');
    expect(companionsNotReadyText('ready', t)).toBeNull();
  });
});

describe('addOffer', () => {
  it('offers a button while a creature fits, and says when none does', () => {
    expect(addOffer(familiar, 15)).toBe('button');
    expect(addOffer(familiar, 1)).toBe('button');
    expect(addOffer(familiar, 0)).toBe('noneFits');
  });

  it('leaves a state grant with one fitting creature to come up by itself', () => {
    expect(addOffer(shadow, 1)).toBe('hidden');
    expect(addOffer(shadow, 2)).toBe('button');
    expect(addOffer(shadow, 0)).toBe('noneFits');
  });
});

describe('atCompanionLimit', () => {
  it('counts dismissed companions too', () => {
    expect(atCompanionLimit(Array.from({ length: 19 }, () => companion()))).toBe(false);
    expect(atCompanionLimit([...Array.from({ length: 19 }, () => companion()), companion({ setAside: true })])).toBe(true);
  });
});

describe('typeChoices', () => {
  const types: SourcedCreatureRule[] = [{ rule: { rule: 'types', types: ['celestial', 'fey', 'fiend'] }, source: familiarSource }];

  it('offers the rule types to a creature that is none of them', () => {
    expect(typeChoices(types, owl)).toEqual(['celestial', 'fey', 'fiend']);
  });

  it('asks nothing of a creature that already is one, or without a types rule', () => {
    expect(typeChoices(types, { creatureType: 'fiend' })).toBeNull();
    expect(typeChoices([], owl)).toBeNull();
  });
});

describe('cast levels', () => {
  it('runs from the spell level to 9', () => {
    expect(castLevels(2)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(castLevels(9)).toEqual([9]);
    expect(castLevels(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('companionNumbers', () => {
  const rules: SourcedCreatureRule[] = [{ rule: { rule: 'minHitPoints', value: 12 }, source: companionSource }];

  it('holds the stored current HP to the maximum, which follows the grant', () => {
    const wolf = companion({ creature: testCreature('srd-5.1', 'wolf'), hitPoints: { current: 20, max: 20, temporary: 3 } });
    expect(companionNumbers(wolf, veylan(), null, { ...rangers, rules }).hitPoints).toEqual({ current: 12, max: 12, temporary: 3 });
    expect(companionNumbers(wolf, veylan(), null, null).hitPoints).toEqual({ current: 11, max: 11, temporary: 3 });
  });

  it('heals by what the maximum gained since the hit points were written', () => {
    const wolf = companion({ creature: testCreature('srd-5.1', 'wolf'), hitPoints: { current: 8, max: 11, temporary: 0 } });
    expect(companionNumbers(wolf, veylan(), null, { ...rangers, rules }).hitPoints).toEqual({ current: 9, max: 12, temporary: 0 });
  });
});

describe('creatureOffer', () => {
  it("offers the grant's creatures, rules and spell level, with the level it was just cast at", () => {
    expect(creatureOffer(familiar, 3)).toEqual({ filter: { creatures: { slugs: ['owl'] }, level: 3 }, rules: [], spellLevel: 1, castLevel: 3 });
    expect(creatureOffer(rangers, null)).toMatchObject({ spellLevel: null, castLevel: null });
  });

  it('offers every creature without a grant', () => {
    expect(creatureOffer(null, null)).toEqual({ filter: null, rules: [], spellLevel: null, castLevel: null });
  });
});

describe('grantedFields', () => {
  const entry = { id: owl.id, packId: 'srd-5.1', type: 'creature', entry: owl } as const;
  const rules: SourcedCreatureRule[] = [{ rule: { rule: 'minHitPoints', value: 12 }, source: companionSource }];

  it("names the grant and works out the hit points with the grant's rules", () => {
    expect(grantedFields(veylan(), null, { ...rangers, rules }, entry, { creatureType: 'fey', castLevel: 2 })).toEqual({
      grant: rangers.key,
      role: 'companion',
      state: null,
      nickname: null,
      creature: owl,
      libraryRef: { packId: 'srd-5.1', entryId: owl.id },
      castLevel: 2,
      creatureType: 'fey',
      maxHitPoints: 12,
    });
    expect(grantedFields(veylan(), null, shadow, entry, { creatureType: null, castLevel: null })).toMatchObject({ role: 'summon', state: shadow.state?.key });
  });

  it('makes a companion added by hand a plain companion', () => {
    expect(grantedFields(veylan(), null, null, entry, { creatureType: null, castLevel: null })).toMatchObject({
      grant: null,
      role: 'companion',
      state: null,
      maxHitPoints: 1,
    });
  });
});

describe('companionReadOnly', () => {
  it('is read-only when dismissed, the owner is archived, its state ended or the owner rules failed to load', () => {
    const out = companion();
    const owner = { archived: false };
    expect(companionReadOnly(out, owner, null, false)).toBe(false);
    expect(companionReadOnly(companion({ setAside: true }), owner, null, false)).toBe(true);
    expect(companionReadOnly(out, { archived: true }, null, false)).toBe(true);
    expect(companionReadOnly(out, owner, 'Riptide', false)).toBe(true);
    expect(companionReadOnly(out, owner, null, true)).toBe(true);
  });
});

describe('nextHeld', () => {
  it('holds the page, marks a state ended and lets go', () => {
    expect(nextHeld(null, 'page', undefined)).toEqual({ shown: 'page', ended: null });
    expect(nextHeld({ shown: 'old', ended: null }, 'page', 'Riptide')).toEqual({ shown: 'page', ended: 'Riptide' });
    expect(nextHeld({ shown: 'old', ended: null }, 'page', null)).toBeNull();
  });

  it('keeps a recorded end when a later write lets go or holds again', () => {
    const ended = { shown: 'old', ended: 'Riptide' };

    expect(nextHeld(ended, 'page', null)).toBe(ended);
    expect(nextHeld(ended, 'page', undefined)).toBe(ended);
    expect(nextHeld(ended, 'page', 'Other')).toBe(ended);
  });
});

describe('ruleLines', () => {
  const ctx = { proficiencyBonus: 2, abilityModifiers: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, level: 3, spellcasting: null, castLevel: null };

  it('says what each rule does and where it comes from', () => {
    const rules: SourcedCreatureRule[] = [
      { rule: { rule: 'proficiencyBonus', to: ['attacks', 'damage', 'skills'] }, source: companionSource },
      { rule: { rule: 'minHitPoints', value: 15 }, source: companionSource },
      { rule: { rule: 'magicalAttacks' }, source: { ...companionSource, name: 'Pack Bond' } },
      { rule: { rule: 'proficiencyBonus', to: ['armorClass', 'allSaves'] }, source: { ...companionSource, name: 'Pack Bond' } },
      { rule: { rule: 'attacksPerAction', count: 2 }, source: { ...companionSource, name: 'Twin Bite' } },
      { rule: { rule: 'canCast' }, source: { ...companionSource, name: 'Kindred Bond' } },
      { rule: { rule: 'minScore', ability: 'int', value: 6 }, source: { ...familiarSource, name: 'Find Steed' } },
    ];
    expect(ruleLines(companionSheet(owl, ctx, rules, null), owl.creatureType, t)).toEqual([
      'Proficiency bonus added to attacks, damage and skills · Trail Hound',
      'Hit points at least 15 · Trail Hound',
      'Magical attacks · Pack Bond',
      'Proficiency bonus added to armour class and all saves · Pack Bond',
      '2 attacks with the Attack action · Twin Bite',
      'Can cast spells · Kindred Bond',
      'Intelligence at least 6 · Find Steed',
    ]);
  });

  it("names Kindred Bond's saves and ability checks", () => {
    const rules: SourcedCreatureRule[] = [{ rule: { rule: 'proficiencyBonus', to: ['allSaves', 'abilityChecks'] }, source: { ...companionSource, name: 'Kindred Bond' } }];
    expect(ruleLines(companionSheet(owl, ctx, rules, null), owl.creatureType, t)).toEqual([
      'Proficiency bonus added to all saves and ability checks · Kindred Bond',
    ]);
  });

  it('names a picked type, and the reaction attack Pact of the Chain allows', () => {
    const rules: SourcedCreatureRule[] = [
      { rule: { rule: 'types', types: ['celestial', 'fey', 'fiend'] }, source: familiarSource },
      { rule: { rule: 'noAttacks' }, source: familiarSource },
      { rule: { rule: 'reactionAttack' }, source: chainSource },
      { rule: { rule: 'widen', creatures: { slugs: ['imp'] } }, source: chainSource },
    ];
    expect(ruleLines(companionSheet(owl, ctx, rules, 'fey'), owl.creatureType, t)).toEqual([
      'Fey in place of beast · Find Familiar',
      "Can't attack · Find Familiar",
      'One attack as a reaction · Pact of the Chain',
    ]);
  });

  it('leaves out a type rule when the creature keeps its own type', () => {
    const rules: SourcedCreatureRule[] = [{ rule: { rule: 'types', types: ['celestial', 'fey', 'fiend'] }, source: familiarSource }];
    expect(ruleLines(companionSheet(owl, ctx, rules, null), owl.creatureType, t)).toEqual([]);
  });
});

describe('companion roll requests', () => {
  const ctx = { proficiencyBonus: 2, abilityModifiers: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, level: 3, spellcasting: null, castLevel: null };
  const kindredBond = { ...companionSource, name: 'Kindred Bond' };
  const wolf = testCreature('srd-5.1', 'wolf', { saves: [{ ability: 'dex', bonus: 4 }] });
  const plain = companionSheet(wolf, ctx, [], null);
  const bonded = companionSheet(wolf, ctx, [{ rule: { rule: 'proficiencyBonus', to: ['abilityChecks'] }, source: kindredBond }], null);

  it('rolls an ability check, naming its parts only when a rule adds to it', () => {
    expect(checkRoll(plain, 'dex', t)).toEqual({ kind: 'd20', roll: { kind: 'check', ability: 'dex' }, bonus: 2, line: null });
    expect(checkRoll(bonded, 'dex', t)).toEqual({ kind: 'd20', roll: { kind: 'check', ability: 'dex' }, bonus: 4, line: 'Dexterity +2 · Kindred Bond +2' });
    expect(checkRoll(bonded, 'int', t)).toMatchObject({ bonus: -2, line: 'Intelligence -4 · Kindred Bond +2' });
    expect(checkRolls(bonded, t).str).toEqual(checkRoll(bonded, 'str', t));
  });

  it('rolls all six saves and only the listed skills', () => {
    expect(saveRolls(plain).map(({ ability, roll }) => [ability, roll.bonus])).toEqual([
      ['str', 1],
      ['dex', 4],
      ['con', 1],
      ['int', -4],
      ['wis', 1],
      ['cha', -2],
    ]);
    expect(saveRolls(plain)[1]?.roll).toEqual({ kind: 'd20', roll: { kind: 'save', ability: 'dex' }, bonus: 4, line: null });
    expect(skillRolls(bonded)).toEqual([
      { skill: 'perception', roll: { kind: 'd20', roll: { kind: 'skill', skill: 'perception' }, bonus: 5, line: null } },
      { skill: 'stealth', roll: { kind: 'd20', roll: { kind: 'skill', skill: 'stealth' }, bonus: 6, line: null } },
    ]);
  });
});
