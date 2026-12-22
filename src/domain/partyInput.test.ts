import { describe, expect, it } from 'vitest';
import { NAME_MAX_LENGTH, parseName } from './name';
import { newPartyMember } from './party';
import { NO_PARTY_FORM_ISSUES, parsePartyForm, partyFormText, type PartyFormText } from './partyInput';

const name = parseName('Brom');
if (!name.ok) {
  throw new Error('Invalid test name');
}
const blank = newPartyMember({ id: 'm1', campaignId: 'k1', name: name.name, now: 1 });

const text: PartyFormText = {
  name: ' Brom ',
  className: ' Fighter ',
  player: 'Sam',
  current: '20',
  max: '30',
  armorClass: '17',
};

describe('partyFormText', () => {
  it('starts empty for a new member', () => {
    expect(partyFormText(null)).toEqual({ name: '', className: '', player: '', current: '', max: '', armorClass: '' });
  });

  it('shows unknown stats as empty fields', () => {
    expect(partyFormText(blank)).toEqual({ ...partyFormText(null), name: 'Brom' });
  });

  it('shows known stats as numbers', () => {
    const member = { ...blank, className: 'Fighter', hitPoints: { current: 0, max: 30 }, armorClass: 17 };
    expect(partyFormText(member)).toEqual({
      name: 'Brom',
      className: 'Fighter',
      player: '',
      current: '0',
      max: '30',
      armorClass: '17',
    });
  });
});

describe('parsePartyForm', () => {
  it('trims text and reads numbers', () => {
    expect(parsePartyForm(text)).toEqual({
      ok: true,
      fields: {
        name: 'Brom',
        className: 'Fighter',
        player: 'Sam',
        hitPoints: { current: 20, max: 30 },
        armorClass: 17,
      },
    });
  });

  it('reads empty number fields as unknown', () => {
    const result = parsePartyForm({ ...text, current: ' ', max: '', armorClass: '' });
    expect(result.ok && result.fields).toMatchObject({ hitPoints: { current: null, max: null }, armorClass: null });
  });

  it('gives an issue for each field that is not valid', () => {
    expect(
      parsePartyForm({
        name: ' ',
        className: 'x'.repeat(101),
        player: 'Sam',
        current: '-1',
        max: '0',
        armorClass: 'ten',
      }),
    ).toEqual({
      ok: false,
      issues: {
        ...NO_PARTY_FORM_ISSUES,
        name: { kind: 'empty' },
        className: { kind: 'tooLong', max: 100 },
        current: { kind: 'range', min: 0, max: 999 },
        max: { kind: 'range', min: 1, max: 999 },
        armorClass: { kind: 'range', min: 0, max: 99 },
      },
    });
  });

  it('names a name that is too long', () => {
    const result = parsePartyForm({ ...text, name: 'x'.repeat(NAME_MAX_LENGTH + 1) });
    expect(result).toEqual({
      ok: false,
      issues: { ...NO_PARTY_FORM_ISSUES, name: { kind: 'tooLong', max: NAME_MAX_LENGTH } },
    });
  });
});
