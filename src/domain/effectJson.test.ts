import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choiceIdsFor, type ChoiceIds } from './choiceIds';
import { blankEffectForm, effectFormFrom, isSpellBonusTarget, parseEffectList, spellLevelsIn, SPELL_BONUS } from './effectForm';
import { effectFromJson, effectJsonText, refilledJson, type EffectJsonContext } from './effectJson';
import { effectListsOf, type Effect } from './effects';
import { libraryEntriesOf, type EntryType } from './pack';
import { parsePack } from './packSchema';

const NO_IDS: ChoiceIds = { taken: [], style: 'entry', saved: [] };
const context: EffectJsonContext = { ids: NO_IDS, spellLevel: () => null };
const rage: Effect = {
  kind: 'resource',
  id: 'rage',
  name: 'Rage',
  max: { kind: 'fixed', value: 2 },
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
};

function srd() {
  const parsed = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!parsed.ok) {
    throw new Error(`The SRD pack is ${parsed.reason}.`);
  }
  return libraryEntriesOf(parsed.pack);
}

describe('effectFromJson', () => {
  it('reads an effect and gives the form that shows it', () => {
    const effect: Effect = { kind: 'abilityBonus', ability: 'dex', bonus: 2, from: 4 };
    expect(effectFromJson(JSON.stringify(effect), undefined, context)).toEqual({ ok: true, effect, form: effectFormFrom(effect) });
  });

  it('reads the line a note goes with into its form and writes it back', () => {
    const note: Effect = { kind: 'note', label: 'Turn the weave', perLevel: ['Change its style.'], line: 'Turn the weave' };
    const read = effectFromJson(JSON.stringify(note), undefined, context);
    expect(read).toEqual({ ok: true, effect: note, form: effectFormFrom(note) });
    expect(read.ok && read.form).toMatchObject({ kind: 'note', line: 'Turn the weave' });
    expect(read.ok && JSON.parse(effectJsonText(read.form, undefined, context))).toEqual(note);
  });

  it.each([
    ['text that is not JSON', '{ "kind": "sense", ', { kind: 'notJson' }],
    ['an empty text', '', { kind: 'notJson' }],
    ['a list', '[]', { kind: 'effectJson', problem: 'notEffect' }],
    ['no kind', '{}', { kind: 'jsonKey', problem: 'missing', key: 'kind' }],
    ['a kind there is not', '{ "kind": "teleport" }', { kind: 'jsonKind', value: 'teleport' }],
    ['a missing key', '{ "kind": "abilityBonus", "ability": "str" }', { kind: 'jsonKey', problem: 'missing', key: 'bonus' }],
    ['a missing key further in', '{ "kind": "criticalDice", "count": { "kind": "fixed" } }', { kind: 'jsonKey', problem: 'missing', key: 'count.value' }],
    ['a key too many', '{ "kind": "abilityBonus", "ability": "str", "bonus": 2, "extra": 1 }', { kind: 'jsonKey', problem: 'unknown', key: 'extra' }],
    ['a number too high', '{ "kind": "abilityBonus", "ability": "str", "bonus": 11 }', { kind: 'jsonLimit', bound: 'atMost', key: 'bonus', limit: 10 }],
    ['a number too low', '{ "kind": "sense", "sense": "darkvision", "range": 0 }', { kind: 'jsonLimit', bound: 'atLeast', key: 'range', limit: 1 }],
    ['a word for a number', '{ "kind": "abilityBonus", "ability": "str", "bonus": "two" }', { kind: 'jsonKey', problem: 'value', key: 'bonus' }],
    ['an ability there is not', '{ "kind": "abilityBonus", "ability": "luck", "bonus": 2 }', { kind: 'jsonKey', problem: 'value', key: 'ability' }],
    ['a speed of nothing', '{ "kind": "speed", "mode": "fly" }', { kind: 'effectJson', problem: 'refused' }],
    ['a heal with neither a cost nor a slot', '{ "kind": "action", "type": "bonus", "heal": { "dice": "1d8" } }', { kind: 'effectJson', problem: 'refused' }],
  ])('refuses %s in plain words where it can', (_label, text, issue) => {
    expect(effectFromJson(text, undefined, context)).toEqual({ ok: false, issue });
  });

  it('refuses what the form refuses on Save, by its first field', () => {
    const effect = { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 3 }, of: { type: 'skill', from: ['arcana', 'history'] } };
    expect(effectFromJson(JSON.stringify(effect), undefined, context)).toEqual({ ok: false, issue: { kind: 'fewerOptions' } });
  });

  it('switches to the form of the kind the text names', () => {
    const result = effectFromJson('{ "kind": "sense", "sense": "darkvision", "range": 60 }', undefined, context);
    expect(result).toMatchObject({ ok: true, form: { kind: 'sense', sense: 'darkvision', range: '60' } });
  });

  it('takes only the kinds the group takes', () => {
    const proficiencies: EffectJsonContext = { ...context, kinds: ['proficiency', 'choose'], noSaves: true };
    expect(effectFromJson('{ "kind": "sense", "sense": "darkvision", "range": 60 }', undefined, proficiencies)).toEqual({
      ok: false,
      issue: { kind: 'effectJson', problem: 'kindNotHere' },
    });
    expect(effectFromJson('{ "kind": "proficiency", "type": "save", "ability": "con" }', undefined, proficiencies)).toEqual({
      ok: false,
      issue: { kind: 'effectJson', problem: 'kindNotHere' },
    });
    expect(effectFromJson('{ "kind": "proficiency", "type": "skill", "skill": "stealth" }', undefined, proficiencies)).toMatchObject({ ok: true });
    const spellBonus = '{ "kind": "bonus", "to": "cantripDamage", "value": { "kind": "fixed", "value": 1 } }';
    expect(effectFromJson(spellBonus, undefined, { ...context, kinds: ['bonus'] })).toEqual({
      ok: false,
      issue: { kind: 'effectJson', problem: 'kindNotHere' },
    });
    expect(effectFromJson(spellBonus, undefined, { ...context, kinds: [SPELL_BONUS] })).toMatchObject({ ok: true });
  });

  it('keeps the ids as written, and leaves a clash to the check on the list', () => {
    const ids = choiceIdsFor([[rage]], [], 'entry');
    const fury = effectFromJson(JSON.stringify({ ...rage, id: 'fury' }), undefined, { ...context, ids });
    expect(fury).toMatchObject({ ok: true, effect: { id: 'fury' }, form: { id: 'fury' } });
    const clash = effectFromJson(JSON.stringify(rage), undefined, { ...context, ids });
    expect(clash).toMatchObject({ ok: true, effect: { id: 'rage' } });
    expect(clash.ok && parseEffectList([rage, clash.effect], 'feature')).toEqual({ ok: false, issue: { kind: 'effectIds' } });
    const choice = { kind: 'choose', id: 'my-tools', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } };
    expect(effectFromJson(JSON.stringify(choice), undefined, { ...context, ids: choiceIdsFor([], ['skills'], 'entry') })).toMatchObject({
      ok: true,
      effect: { id: 'my-tools' },
    });
  });

  it('refuses a choice id the saved entry holds, unless it is the edited choice its own', () => {
    const skills: Effect = { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } };
    const tools: Effect = { kind: 'choose', id: 'tools', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } };
    const ids = { ...context, ids: choiceIdsFor([[tools]], ['skills', 'tools'], 'entry') };
    const refused = { ok: false, issue: { kind: 'effectJson', problem: 'savedId' } };
    expect(effectFromJson(JSON.stringify(skills), undefined, ids)).toEqual(refused);
    expect(effectFromJson(JSON.stringify(skills), tools, ids)).toEqual(refused);
    expect(effectFromJson(JSON.stringify(skills), skills, ids)).toMatchObject({ ok: true, effect: { id: 'skills' } });
  });

  it('takes the kind and the saving throw of the effect being edited where the group would not', () => {
    const proficiencies: EffectJsonContext = { ...context, kinds: ['proficiency', 'choose'], noSaves: true };
    const sense: Effect = { kind: 'sense', sense: 'darkvision', range: 60 };
    const save: Effect = { kind: 'proficiency', type: 'save', ability: 'con' };
    for (const saved of [sense, save]) {
      const unchanged = effectJsonText(effectFormFrom(saved), saved, proficiencies);
      expect(effectFromJson(unchanged, saved, proficiencies)).toMatchObject({ ok: true, effect: saved });
    }
    expect(effectFromJson(JSON.stringify(save), sense, proficiencies)).toEqual({ ok: false, issue: { kind: 'effectJson', problem: 'kindNotHere' } });
    expect(effectFromJson(JSON.stringify(sense), save, proficiencies)).toEqual({ ok: false, issue: { kind: 'effectJson', problem: 'kindNotHere' } });
  });
});

describe('effectJsonText', () => {
  it('shows the effect as Save would store it, with its new ids', () => {
    const form = effectFormFrom({ ...rage, id: 'old' });
    if (form.kind !== 'resource') {
      throw new Error('A resource gives a resource form.');
    }
    expect(JSON.parse(effectJsonText({ ...form, id: null }, undefined, context))).toEqual(rage);
  });

  it('shows the saved effect while the form does not fit, or a blank one of its kind when new', () => {
    const effect: Effect = { kind: 'abilityBonus', ability: 'dex', bonus: 2 };
    const broken = { ...effectFormFrom(effect), bonus: '0' };
    expect(JSON.parse(effectJsonText(broken, effect, context))).toEqual(effect);
    expect(JSON.parse(effectJsonText(blankEffectForm('abilityBonus'), undefined, context))).toEqual({ kind: 'abilityBonus' });
  });
});

describe('refilledJson', () => {
  const effect: Effect = { kind: 'abilityBonus', ability: 'dex', bonus: 2 };
  const form = effectFormFrom(effect);
  const fill = { form, text: effectJsonText(form, effect, context) };
  const changed = effectFormFrom({ ...effect, ability: 'str' });

  it('refills the text from a changed form while the text is as it was filled', () => {
    const refill = refilledJson(fill, fill.text, changed, effect, context);
    expect(refill?.form).toBe(changed);
    expect(refill === null ? null : JSON.parse(refill.text)).toEqual({ ...effect, ability: 'str' });
  });

  it('keeps the text while the form is the one it was filled from, or once the text is edited', () => {
    expect(refilledJson(fill, fill.text, form, effect, context)).toBeNull();
    expect(refilledJson(fill, `${fill.text} `, changed, effect, context)).toBeNull();
  });
});

describe('the SRD effects as JSON', () => {
  it('give the same form when applied back, sampled by kind', () => {
    const entries = srd();
    const ctx: EffectJsonContext = { ids: NO_IDS, spellLevel: spellLevelsIn(entries) };
    const byKind = new Map<string, { effect: Effect; type: EntryType }[]>();
    for (const entry of entries) {
      if (!('effects' in entry.entry)) {
        continue;
      }
      for (const effect of effectListsOf(entry.entry).flat()) {
        const kind = effect.kind === 'bonus' && isSpellBonusTarget(effect.to) ? SPELL_BONUS : effect.kind;
        const held = byKind.get(kind) ?? [];
        if (held.length < 6) {
          byKind.set(kind, [...held, { effect, type: entry.type }]);
        }
      }
    }
    expect(byKind.size).toBeGreaterThan(15);
    for (const { effect, type } of [...byKind.values()].flat()) {
      const form = effectFormFrom(effect, type);
      const text = effectJsonText(form, effect, { ...ctx, entryType: type });
      const applied = effectFromJson(text, effect, { ...ctx, entryType: type });
      expect(applied.ok && applied.form, text).toEqual(form);
    }
  });
});
