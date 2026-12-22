import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FieldIssue } from '../characterInput';
import type { Summons } from '../creature';
import { creatureFilterFormFrom } from '../creatureFilterForm';
import { blankCreatureRuleParts } from '../effectForm';
import { homebrewEntryId, libraryEntriesOf } from '../pack';
import { parsePack } from '../packSchema';
import { parseSpellForm, spellFormFrom } from './spell';
import {
  blankSummonsForm,
  parseSummons,
  summonsFields,
  summonsFormFrom,
  summonsIssuesUnder,
  summonsRuleMoreFields,
  summonsRuleMoreFilled,
  type SummonsForm,
} from './summonsForm';

const STAMP = { id: homebrewEntryId('homebrew-mine', 'spell', 'call'), packId: 'homebrew-mine', createdAt: 1, updatedAt: 1 };

function summons(patch: Partial<SummonsForm>): SummonsForm {
  return { ...blankSummonsForm(), role: 'familiar', creatures: creatureFilterFormFrom({ slugs: ['owl'] }), ...patch };
}

describe('the summons of the book spells', () => {
  it('round trip in the SRD through the spell form', () => {
    const parsed = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
    if (!parsed.ok) {
      throw new Error(`The SRD pack is ${parsed.reason}.`);
    }
    const spells = libraryEntriesOf(parsed.pack).flatMap((entry) => (entry.type === 'spell' && entry.entry.summons !== undefined ? [entry.entry] : []));
    expect(spells).not.toHaveLength(0);
    expect(spells.map((spell) => spell.name)).toEqual(expect.arrayContaining(['Find Familiar', 'Find Steed']));
    for (const spell of spells) {
      const saved = parseSpellForm({ ...spellFormFrom(spell), description: 'Text.' }, STAMP, spell);
      expect(saved.ok && saved.entry.entry.summons, spell.name).toStrictEqual(spell.summons);
    }
  });
});

describe('a spell summons', () => {
  it('is left out without a role, and takes the role as its id when new, keeping a stored id', () => {
    expect(parseSummons(blankSummonsForm())).toEqual({ ok: true, summons: null });
    expect(summonsFields(blankSummonsForm())).toEqual([]);
    expect(parseSummons(summons({ role: 'steed' }))).toStrictEqual({ ok: true, summons: { id: 'steed', role: 'steed', creatures: { slugs: ['owl'] } } });
    expect(parseSummons(summons({ id: 'familiar', role: 'summon' }))).toMatchObject({ ok: true, summons: { id: 'familiar', role: 'summon' } });
    expect(summonsFormFrom(undefined)).toEqual(blankSummonsForm());
  });

  it('writes its rules in order, and leaves them out with none', () => {
    const rules = [{ ...blankCreatureRuleParts('types'), types: ['fey' as const] }, blankCreatureRuleParts('noAttacks')];
    expect(parseSummons(summons({ rules }))).toMatchObject({
      ok: true,
      summons: {
        rules: [{ rule: 'types', types: ['fey'] }, { rule: 'noAttacks' }],
      },
    });
  });

  it('reads and writes a minimum score with its ability', () => {
    const steed: Summons = { id: 'steed', role: 'steed', creatures: { slugs: ['warhorse'] }, rules: [{ rule: 'minScore', ability: 'int', value: 6 }] };
    const form = summonsFormFrom(steed);
    expect(form.rules).toEqual([{ ...blankCreatureRuleParts('minScore'), ability: 'int', score: '6' }]);
    expect(parseSummons(form)).toStrictEqual({ ok: true, summons: steed });
    expect(summonsFields(form)).toEqual(expect.arrayContaining(['summons.rules.0.score']));
  });

  it('refuses creatures without a type or a creature, and each refused rule, under its own prefix', () => {
    const noCreatures: FieldIssue = { kind: 'effectRule', rule: 'noCreatures' };
    expect(parseSummons(summons({ creatures: creatureFilterFormFrom({}) }))).toEqual({ ok: false, issues: { 'summons.creatureTypes': noCreatures } });
    const rules = [
      blankCreatureRuleParts('noAttacks'),
      blankCreatureRuleParts('proficiencyBonus'),
      { ...blankCreatureRuleParts('attacksPerAction'), attacks: '9' },
      { ...blankCreatureRuleParts('minScore'), score: '31' },
    ];
    const refused = parseSummons(summons({ rules }));
    expect(refused).toEqual({
      ok: false,
      issues: {
        'summons.rules.1.proficiencyTargets': { kind: 'noOptions' },
        'summons.rules.2.attacks': { kind: 'range', min: 2, max: 5 },
        'summons.rules.3.score': { kind: 'range', min: 1, max: 30 },
      },
    });
    if (refused.ok) {
      throw new Error('The rules are refused.');
    }
    expect(summonsIssuesUnder(refused.issues, 'summons.rules.2')).toEqual({ attacks: { kind: 'range', min: 2, max: 5 } });
    expect(summonsFields(summons({ rules }))).toEqual(expect.arrayContaining(['summons.creatureTypes', 'summons.flyFrom', 'summons.rules.1.proficiencyTargets', 'summons.rules.2.attacks']));
  });

  it("puts a widen rule's limits under More, under the rule's prefix", () => {
    const widen = blankCreatureRuleParts('widen');
    expect(summonsRuleMoreFields(widen, 1)).toEqual(['summons.rules.1.challenge', 'summons.rules.1.flyFrom', 'summons.rules.1.swimFrom']);
    expect(summonsRuleMoreFields(blankCreatureRuleParts('noAttacks'), 0)).toEqual([]);
    expect(summonsRuleMoreFilled(widen)).toBe(false);
    expect(summonsRuleMoreFilled({ ...widen, widen: { ...widen.widen, flyFrom: '8' } })).toBe(true);
    expect(summonsRuleMoreFilled(blankCreatureRuleParts('noAttacks'))).toBe(false);
  });

  it('refuses the spell on its fields', () => {
    const spell = { ...spellFormFrom(parsedSpell()), summons: summons({ creatures: creatureFilterFormFrom({}) }) };
    expect(parseSpellForm(spell, STAMP, null)).toMatchObject({ ok: false, issues: { 'summons.creatureTypes': { kind: 'effectRule', rule: 'noCreatures' } } });
  });
});

function parsedSpell() {
  const parsed = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!parsed.ok) {
    throw new Error('The SRD pack parses.');
  }
  const spell = libraryEntriesOf(parsed.pack).find((entry) => entry.type === 'spell' && entry.entry.name === 'Find Familiar');
  if (spell?.type !== 'spell') {
    throw new Error('The SRD has Find Familiar.');
  }
  return spell.entry;
}
