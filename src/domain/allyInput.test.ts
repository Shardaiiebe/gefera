import { describe, expect, it } from 'vitest';
import { ALLY_LIMITS, newAlly, type Ally } from './ally';
import {
  addAttack,
  allyFormText,
  attackInput,
  canAddAttack,
  changeAttack,
  firstAllyFormIssue,
  NO_ALLY_FORM_ISSUES,
  parseAllyForm,
  parseBonusField,
  removeAttack,
  type AllyFormText,
} from './allyInput';
import { parseName, type Name } from './name';

function name(text: string): Name {
  const parsed = parseName(text);
  if (!parsed.ok) {
    throw new Error(`Invalid name ${text}`);
  }
  return parsed.name;
}

const wolf: Ally = newAlly({
  id: 'w',
  campaignId: 'c',
  fields: {
    name: name('Wolf'),
    maxHitPoints: 11,
    armorClass: 13,
    speed: '40 ft.',
    initiativeBonus: -1,
    attacks: [
      { name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' },
      { name: 'Howl', toHit: null, damage: '' },
    ],
    about: 'Loyal.',
  },
  now: 1,
});

const filled: AllyFormText = {
  name: ' Wolf ',
  maxHitPoints: '11',
  armorClass: '13',
  initiativeBonus: '+2',
  speed: ' 40 ft. ',
  about: ' Loyal. ',
  attacks: [{ key: 0, name: ' Bite ', toHit: '+4', damage: ' 2d4 + 2 piercing ' }],
  nextAttackKey: 1,
};

describe('allyFormText', () => {
  it('starts a new ally empty with initiative 0', () => {
    expect(allyFormText(null)).toEqual({
      name: '',
      maxHitPoints: '',
      armorClass: '',
      initiativeBonus: '0',
      speed: '',
      about: '',
      attacks: [],
      nextAttackKey: 0,
    });
  });

  it('fills in an ally, with an empty to hit for none', () => {
    expect(allyFormText(wolf)).toEqual({
      name: 'Wolf',
      maxHitPoints: '11',
      armorClass: '13',
      initiativeBonus: '-1',
      speed: '40 ft.',
      about: 'Loyal.',
      attacks: [
        { key: 0, name: 'Bite', toHit: '4', damage: '2d4 + 2 piercing' },
        { key: 1, name: 'Howl', toHit: '', damage: '' },
      ],
      nextAttackKey: 2,
    });
  });

  it('parses back to the same fields', () => {
    expect(parseAllyForm(allyFormText(wolf))).toEqual({
      ok: true,
      fields: {
        name: 'Wolf',
        maxHitPoints: 11,
        armorClass: 13,
        initiativeBonus: -1,
        speed: '40 ft.',
        attacks: wolf.attacks,
        about: 'Loyal.',
      },
    });
  });
});

describe('attack rows', () => {
  it('adds blank rows with new keys', () => {
    const added = addAttack(addAttack(allyFormText(null)));

    expect(added.attacks).toEqual([
      { key: 0, name: '', toHit: '', damage: '' },
      { key: 1, name: '', toHit: '', damage: '' },
    ]);
    expect(added.nextAttackKey).toBe(2);
  });

  it('never reuses a key after a removal', () => {
    const text = addAttack(removeAttack(addAttack(addAttack(allyFormText(null))), 1));

    expect(text.attacks.map((row) => row.key)).toEqual([0, 2]);
  });

  it('changes one field of one row', () => {
    const text = changeAttack(allyFormText(wolf), 1, 'damage', '1d4');

    expect(text.attacks).toEqual([
      { key: 0, name: 'Bite', toHit: '4', damage: '2d4 + 2 piercing' },
      { key: 1, name: 'Howl', toHit: '', damage: '1d4' },
    ]);
  });

  it('stops adding at the limit', () => {
    let text = allyFormText(null);
    for (let count = 0; count < ALLY_LIMITS.attacksMax; count += 1) {
      expect(canAddAttack(text)).toBe(true);
      text = addAttack(text);
    }

    expect(canAddAttack(text)).toBe(false);
    expect(addAttack(text)).toBe(text);
  });
});

describe('parseBonusField', () => {
  const range = { min: -10, max: 20 };

  it.each([
    ['4', 4],
    ['+4', 4],
    [' +4 ', 4],
    ['-3', -3],
    ['0', 0],
    ['+0', 0],
  ])('reads %j', (text, value) => {
    expect(parseBonusField(text, range)).toEqual({ ok: true, value });
  });

  it.each(['', '+', '++4', '+-3', '4.5', '21', '-11', 'four'])('refuses %j', (text) => {
    expect(parseBonusField(text, range)).toEqual({ ok: false, issue: { kind: 'range', min: -10, max: 20 } });
  });
});

describe('parseAllyForm', () => {
  it('trims the text and reads the numbers', () => {
    expect(parseAllyForm(filled)).toEqual({
      ok: true,
      fields: {
        name: 'Wolf',
        maxHitPoints: 11,
        armorClass: 13,
        initiativeBonus: 2,
        speed: '40 ft.',
        attacks: [{ name: 'Bite', toHit: 4, damage: '2d4 + 2 piercing' }],
        about: 'Loyal.',
      },
    });
  });

  it('drops attack rows left blank', () => {
    const text = { ...filled, attacks: [{ key: 3, name: ' ', toHit: '', damage: '  ' }] };

    expect(parseAllyForm(text)).toMatchObject({ ok: true, fields: { attacks: [] } });
  });

  it('keeps an attack with no to hit and no damage', () => {
    const text = { ...filled, attacks: [{ key: 0, name: 'Shove', toHit: ' ', damage: '' }] };

    expect(parseAllyForm(text)).toMatchObject({
      ok: true,
      fields: { attacks: [{ name: 'Shove', toHit: null, damage: '' }] },
    });
  });

  it('reports every field that is not valid', () => {
    const text: AllyFormText = {
      name: '',
      maxHitPoints: '0',
      armorClass: '',
      initiativeBonus: '21',
      speed: 'x'.repeat(ALLY_LIMITS.speedMaxLength + 1),
      about: 'x'.repeat(ALLY_LIMITS.aboutMaxLength + 1),
      attacks: [
        { key: 0, name: 'Bite', toHit: '4', damage: '1d6' },
        { key: 4, name: '', toHit: '31', damage: 'x'.repeat(ALLY_LIMITS.damageMaxLength + 1) },
      ],
      nextAttackKey: 5,
    };

    expect(parseAllyForm(text)).toEqual({
      ok: false,
      issues: {
        fields: {
          name: { kind: 'empty' },
          maxHitPoints: { kind: 'range', min: 1, max: 999 },
          armorClass: { kind: 'range', min: 0, max: 99 },
          initiativeBonus: { kind: 'range', min: -10, max: 20 },
          speed: { kind: 'tooLong', max: ALLY_LIMITS.speedMaxLength },
          about: { kind: 'tooLong', max: ALLY_LIMITS.aboutMaxLength },
        },
        attacks: {
          4: {
            name: { kind: 'empty' },
            toHit: { kind: 'range', min: -10, max: 30 },
            damage: { kind: 'tooLong', max: ALLY_LIMITS.damageMaxLength },
          },
        },
      },
    });
  });

  it('refuses a form whose only problem is an attack', () => {
    const longName = 'x'.repeat(ALLY_LIMITS.attackNameMaxLength + 1);
    const text = { ...filled, attacks: [{ key: 0, name: longName, toHit: '', damage: '' }] };

    expect(parseAllyForm(text)).toEqual({
      ok: false,
      issues: {
        fields: NO_ALLY_FORM_ISSUES.fields,
        attacks: { 0: { name: { kind: 'tooLong', max: ALLY_LIMITS.attackNameMaxLength }, toHit: null, damage: null } },
      },
    });
  });
});

describe('firstAllyFormIssue', () => {
  const twoAttacks = {
    ...filled,
    attacks: [
      { key: 2, name: 'Bite', toHit: '', damage: '' },
      { key: 5, name: '', toHit: 'x', damage: '' },
    ],
  };

  it('gives nothing without issues', () => {
    expect(firstAllyFormIssue(filled, NO_ALLY_FORM_ISSUES)).toBeNull();
  });

  it('takes the stats before the attacks and the attacks before About', () => {
    const result = parseAllyForm({ ...twoAttacks, armorClass: '', about: 'x'.repeat(ALLY_LIMITS.aboutMaxLength + 1) });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(firstAllyFormIssue(twoAttacks, result.issues)).toBe('armorClass');
    }
  });

  it('takes the first field of the first refused attack in the shown order', () => {
    const result = parseAllyForm({ ...twoAttacks, about: 'x'.repeat(ALLY_LIMITS.aboutMaxLength + 1) });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(firstAllyFormIssue(twoAttacks, result.issues)).toBe(attackInput(5, 'name'));
    }
  });

  it('ends with About', () => {
    const result = parseAllyForm({ ...filled, about: 'x'.repeat(ALLY_LIMITS.aboutMaxLength + 1) });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(firstAllyFormIssue(filled, result.issues)).toBe('about');
    }
  });

  it('ignores messages of rows that were removed', () => {
    const issues = {
      ...NO_ALLY_FORM_ISSUES,
      attacks: { 9: { name: { kind: 'empty' as const }, toHit: null, damage: null } },
    };

    expect(firstAllyFormIssue(filled, issues)).toBeNull();
  });
});

describe('attackInput', () => {
  it('names the field of a row', () => {
    expect(attackInput(3, 'toHit')).toBe('attack.3.toHit');
  });
});
