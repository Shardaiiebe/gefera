import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { effectListsOf, type Effect } from '../effects';
import { entryIdPrefix, libraryEntriesOf, SRD_PACK_ID, type PackFile } from '../pack';
import { coreRulesProblems, missingListedSpells } from '../packIntegrity';
import { parsePack } from '../packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID, TEST_EXTRAS_PACK_PATH, testExtrasPack } from '../testPacks';

function srd(): PackFile {
  const result = parsePack(readFileSync(packFilePath(SRD_PACK_ID), 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  return result.pack;
}

// An effect's kind with the parts of its shape the tests lean on, as "choose:spell+freeCasts+school".
function signature(effect: Effect): string {
  switch (effect.kind) {
    case 'proficiency':
      return `proficiency:${effect.type}`;
    case 'choose': {
      const parts = [`choose:${effect.of.type}`];
      if (effect.of.type === 'spell') {
        const { from } = effect.of;
        parts.push(
          ...(effect.of.freeCasts === undefined ? [] : ['freeCasts']),
          ...(Array.isArray(from) || from.school === undefined ? [] : ['school']),
          ...(Array.isArray(from) || from.ritual !== true ? [] : ['ritual']),
        );
      }
      if (effect.of.type === 'tool' && !Array.isArray(effect.of.from)) {
        parts.push('category');
      }
      if (effect.swap !== undefined) {
        parts.push('swap');
      }
      return parts.join('+');
    }
    case 'spells':
      return ['spells', ...(effect.spells.some((spell) => spell.from !== undefined) ? ['from'] : []), ...(effect.spells.some((spell) => spell.freeCasts !== undefined) ? ['freeCasts'] : [])].join('+');
    case 'action': {
      const parts = { uses: effect.uses, starts: effect.starts, amount: effect.amount, slot: effect.slot, heal: effect.heal, creatures: effect.creatures, regain: effect.regain, when: effect.when, state: effect.state };
      return [`action:${effect.type}`, ...Object.entries(parts).flatMap(([part, value]) => (value === undefined ? [] : [part]))].join('+');
    }
    case 'note':
      return ['note', ...(effect.from === undefined ? [] : ['from'])].join('+');
    case 'creatureRule':
      return `creatureRule:${effect.rule}`;
    case 'state':
      return ['state', ...(effect.lasts === undefined ? [] : ['lasts']), ...(effect.endsOn === undefined ? [] : ['endsOn'])].join('+');
    case 'advantage':
    case 'disadvantage':
      return [`${effect.kind}:${effect.on}`, ...(effect.state === undefined ? [] : ['state'])].join('+');
    case 'bonus':
      return [`bonus:${effect.to}`, ...(effect.value.kind === 'level' && effect.value.times !== undefined ? ['times'] : [])].join('+');
    default:
      return effect.kind;
  }
}

describe('the test-extras fixture pack', () => {
  const result = parsePack(readFileSync(TEST_EXTRAS_PACK_PATH, 'utf8'));

  it('passes the pack schema as a format 4 pack of its own', () => {
    expect(result.ok).toBe(true);
    expect(testExtrasPack()).toMatchObject({ id: TEST_EXTRAS_PACK_ID, formatVersion: 4, name: 'Test extras', licence: { name: 'Test data for Gefera' } });
  });

  it('holds together with the SRD alone, every reference and listed spell found', () => {
    const packs = [srd(), testExtrasPack()];
    expect(coreRulesProblems(packs)).toEqual([]);
    expect(missingListedSpells(packs)).toEqual([]);
  });

  it('takes no slug the SRD already has, so a lookup by slug finds the same entry with or without it', () => {
    const slugOf = ({ id, packId, type }: { id: string; packId: string; type: Parameters<typeof entryIdPrefix>[1] }) =>
      `${type}:${id.slice(entryIdPrefix(packId, type).length)}`;
    const srdSlugs = new Set(libraryEntriesOf(srd()).map(slugOf));
    expect(libraryEntriesOf(testExtrasPack()).map(slugOf).filter((slug) => srdSlugs.has(slug))).toEqual([]);
  });

  it('holds the effect shapes the tests build on', () => {
    const signatures = new Set(libraryEntriesOf(testExtrasPack()).flatMap((entry) => effectListsOf(entry.entry).flat().map(signature)));
    expect([...signatures]).toEqual(
      expect.arrayContaining([
        'spells+from',
        'action:action',
        'action:action+uses+starts',
        'action:bonus',
        'state+lasts+endsOn',
        'advantage:check+state',
        'proficiency:skill',
        'proficiency:tool',
        'choose:tool+category',
        'feature',
        'choose:feature',
        'abilityBonus',
        'spells+freeCasts',
        'choose:spell+freeCasts+school',
        'choose:ability',
        'choose:skill',
        'choose:language',
        'choose:feat',
        'choose:weapon',
        'choose:spell',
        'choose:spell+freeCasts',
        'choose:spell+ritual',
        'proficiency:armor',
        'proficiency:weapon',
        'proficiency:save',
        'hitDieMinimum',
        'bonus:maxHitPoints+times',
        'bonus:cantripDamage',
        'bonus:passivePerception',
        'ignoresResistance',
        'quietArmor',
        'disadvantage:attack',
        'disadvantage:skill',
        'choose:feature+swap',
        'resource',
        'note+from',
        'action:free+regain',
        'action:action+uses+amount',
        'action:bonus+uses+starts',
        'action:bonus+slot+heal+state',
        'action:bonus+uses+starts+creatures',
        'action:bonus+when+state',
        'state+lasts',
        'advantage:attack+state',
        'companion',
        'creatureRule:widen',
        'creatureRule:proficiencyBonus',
        'creatureRule:minHitPoints',
        'creatureRule:magicalAttacks',
        'creatureRule:attacksPerAction',
        'spellList',
        'bonus:attacksPerAction',
      ]),
    );
  });

  it('holds the entry fields the tests build on', () => {
    const entries = libraryEntriesOf(testExtrasPack());
    const feats = entries.flatMap((entry) => (entry.type === 'feat' ? [entry.entry] : []));
    expect(feats.some((feat) => feat.repeatable === true)).toBe(true);
    expect(feats.some((feat) => feat.requires?.spellcaster === true)).toBe(true);
    expect(feats.some((feat) => feat.requires?.armor !== undefined)).toBe(true);
    expect(feats.some((feat) => (feat.requires?.anyAbility ?? []).length > 1)).toBe(true);
    expect(
      entries.some((entry) => entry.type === 'subrace' && entry.entry.rule !== null && (entry.entry.replaces?.effects ?? []).length > 0),
    ).toBe(true);
    const casting = entries.flatMap((entry) => (entry.type === 'subclass' && entry.entry.spellcasting !== null ? [entry.entry.spellcasting] : []));
    expect(casting.some((each) => each.factor === 'third' && each.schools !== undefined)).toBe(true);
    const rolls = entries.flatMap((entry) => (entry.type === 'spell' ? (entry.entry.damage?.rolls ?? []) : []));
    expect(rolls.some((roll) => roll.save === true)).toBe(true);
    expect(rolls.some((roll) => roll.instead === true)).toBe(true);
  });
});
