import { describe, expect, it } from 'vitest';
import { gearFormFrom } from '@/gear/gearForm';
import {
  exportFormFor,
  firstExportIssue,
  homebrewPack,
  packIdFromName,
  parseExportForm,
  withoutExportIssue,
  type ExportForm,
} from './homebrewExport';
import { blankRequirementForm, blankSummonsForm, parseHomebrewForm, type HomebrewForm } from './homebrewForm';
import { homebrewEntryId, type HomebrewEntry } from './pack';
import { planImport } from './packImport';
import { parsePack } from './packSchema';

const fields: ExportForm = { name: 'Ember Things', id: 'ember-things', attribution: 'Test Author', licence: 'Personal use' };

function made(form: HomebrewForm, slug: string): HomebrewEntry {
  const packId = 'homebrew-mine';
  const result = parseHomebrewForm(form, { id: homebrewEntryId(packId, form.type, slug), packId, createdAt: 1, updatedAt: 2 });
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

const entries: HomebrewEntry[] = [
  made(
    {
      type: 'spell',
      name: 'Ember Burst',
      level: 1,
      school: 'evocation',
      castingTime: '1 action',
      range: 'Self',
      duration: '1 minute',
      verbal: true,
      somatic: true,
      material: 'A warm coal',
      concentration: true,
      ritual: false,
      classes: ['wizard'],
      line: {
        attack: null,
        save: 'dex',
        success: 'half',
        damage: [
          {
            type: 'fire',
            steps: { byCharacterLevel: false, rows: [{ level: 1, value: '2d6' }, { level: 2, value: '3d6' }] },
            plusModifier: false,
            save: false,
            instead: false,
            another: false,
          },
        ],
        count: null,
        conditions: ['prone'],
        heal: null,
      },
      summons: blankSummonsForm(),
      description: 'Sparks fly.\nThey sting.',
    },
    'aaaa-1',
  ),
  made(
    {
      type: 'magic-item',
      name: 'Ember Staff',
      kind: 'staff',
      rarity: 'rare',
      attunement: true,
      by: '',
      charges: '3',
      on: 'dawn',
      amountKind: 'entered',
      amount: '',
      alsoShortRest: false,
      shortRestAmount: '',
      weight: '4',
      isContainer: false,
      contentsWeightless: false,
      gear: gearFormFrom(null),
      effects: [],
      description: '',
    },
    'bbbb-2',
  ),
  made(
    {
      type: 'feature',
      name: 'Ember Heart',
      ownerType: 'class',
      owner: 'wizard',
      level: '1',
      parent: null,
      requires: blankRequirementForm(),
      replaces: [],
      effects: [],
      description: 'Warm.',
    },
    'cccc-3',
  ),
];

describe('packIdFromName', () => {
  it.each([
    ['Ember Things', 'ember-things'],
    ['  My   Homebrew!! ', 'my-homebrew'],
    ["Tester's Pack v2.0", 'tester-s-pack-v2-0'],
    ['Élan', 'lan'],
    ['!!!', ''],
    [`${'a'.repeat(59)} b`, 'a'.repeat(59)],
  ])('turns %j into %j', (name, id) => {
    expect(packIdFromName(name)).toBe(id);
  });

  it.each([
    ['Homebrew', 'my-homebrew'],
    ['Homebrew 2', 'my-homebrew-2'],
    ['HOMEBREW mine!', 'my-homebrew-mine'],
    [`Homebrew ${'a'.repeat(60)}`, `my-homebrew-${'a'.repeat(48)}`],
    [`Homebrew ${'a'.repeat(47)} b`, `my-homebrew-${'a'.repeat(47)}`],
    ['PHB 2014', 'my-phb-2014'],
    ['Tashas', 'my-tashas'],
    ['Xanathars', 'my-xanathars'],
  ])('puts "my-" before a reserved id: %j becomes %j', (name, id) => {
    expect(packIdFromName(name)).toBe(id);
    expect(parseExportForm({ ...exportFormFor(name, 'Personal use'), attribution: 'Test Author' }).ok).toBe(true);
  });
});

describe('parseExportForm', () => {
  it('trims every field', () => {
    expect(parseExportForm({ name: ' Ember Things ', id: ' ember-things ', attribution: ' Test Author ', licence: ' Personal use ' })).toEqual(
      { ok: true, fields },
    );
  });

  it('turns pasted tabs into spaces and drops other control characters, so the pack parses', () => {
    const result = parseExportForm({ name: 'Ember\tThings', id: 'ember-things', attribution: 'a\tb\u0000', licence: '\tPersonal\tuse' });

    expect(result).toEqual({
      ok: true,
      fields: { name: 'Ember Things', id: 'ember-things', attribution: 'a b', licence: 'Personal use' },
    });
    if (!result.ok) {
      return;
    }
    expect(parsePack(JSON.stringify(homebrewPack(entries, result.fields, 1_000))).ok).toBe(true);
  });

  it('starts with the pack name, an id made from it and the licence it is given', () => {
    expect(exportFormFor('My Brew', 'Personal use')).toEqual({
      name: 'My Brew',
      id: 'my-brew',
      attribution: '',
      licence: 'Personal use',
    });
    expect(exportFormFor('Homebrew', 'Personal use').id).toBe('my-homebrew');
  });

  it('says why each field is refused', () => {
    expect(parseExportForm({ name: '', id: 'Ember', attribution: ' ', licence: '' })).toEqual({
      ok: false,
      issues: {
        name: { kind: 'empty' },
        id: { kind: 'packId' },
        attribution: { kind: 'noMaker' },
        licence: { kind: 'noText' },
      },
    });
    expect(parseExportForm({ ...fields, id: 'homebrew' })).toEqual({ ok: false, issues: { id: { kind: 'reservedPackId' } } });
    expect(parseExportForm({ ...fields, id: 'srd-5.1' })).toEqual({ ok: false, issues: { id: { kind: 'reservedPackId' } } });
    for (const id of ['phb-2014', 'tashas', 'xanathars']) {
      expect(parseExportForm({ ...fields, id })).toEqual({ ok: false, issues: { id: { kind: 'reservedPackId' } } });
    }
    expect(parseExportForm({ ...fields, id: 'homebrew-mine' })).toEqual({
      ok: false,
      issues: { id: { kind: 'reservedPackId' } },
    });
    expect(parseExportForm({ ...fields, id: 'a'.repeat(61) })).toEqual({
      ok: false,
      issues: { id: { kind: 'tooLong', max: 60 } },
    });
    expect(parseExportForm({ ...fields, id: '-ember' })).toEqual({ ok: false, issues: { id: { kind: 'packId' } } });
    expect(parseExportForm({ ...fields, licence: 'l'.repeat(101) })).toEqual({
      ok: false,
      issues: { licence: { kind: 'tooLong', max: 100 } },
    });
  });

  it('finds the first refused field and drops one issue', () => {
    const issues = { licence: { kind: 'noText' }, id: { kind: 'packId' } } as const;

    expect(firstExportIssue(issues)).toBe('id');
    expect(withoutExportIssue(issues, 'id')).toEqual({ licence: { kind: 'noText' } });
  });
});

describe('homebrewPack', () => {
  it('makes a pack that parses and would install', () => {
    const pack = homebrewPack(entries, fields, 1_765_000_000_000);
    const result = parsePack(JSON.stringify(pack));

    expect(result).toEqual({ ok: true, pack });
    expect(planImport(result, [])).toEqual({ kind: 'install', pack });
  });

  it('fills the header from the form, with the UTC time as its version', () => {
    const pack = homebrewPack(entries, fields, Date.UTC(2026, 11, 5, 14, 32, 10, 999));

    expect({ ...pack, entries: undefined }).toEqual({
      format: 'gefera-pack',
      formatVersion: 4,
      id: 'ember-things',
      name: 'Ember Things',
      version: 20_261_205_143_210,
      edition: '2014',
      source: { name: 'Ember Things', url: null },
      licence: { name: 'Personal use', url: null },
      attribution: 'Test Author',
      notices: [],
      optionalRules: [],
      entries: undefined,
    });
  });

  it('replaces an earlier export when imported later', () => {
    const earlier = homebrewPack(entries, fields, Date.UTC(2026, 11, 31, 23, 59, 59));
    const later = homebrewPack(entries, fields, Date.UTC(2027, 0, 1, 0, 0, 0));

    expect(later.version).toBe(20_270_101_000_000);
    expect(later.version).toBeGreaterThan(earlier.version);
    expect(planImport(parsePack(JSON.stringify(later)), [earlier])).toEqual({
      kind: 'replace',
      pack: later,
      installedVersion: 20_261_231_235_959,
    });
  });

  it('rewrites the entry ids and leaves the slugs they point at alone', () => {
    const pack = homebrewPack(entries, fields, 1_000);

    expect(pack.entries.spells.map((spell) => [spell.id, spell.classes])).toEqual([
      ['ember-things:spell:aaaa-1', ['wizard']],
    ]);
    expect(pack.entries.magicItems.map((item) => [item.id, item.variantOf])).toEqual([
      ['ember-things:magic-item:bbbb-2', null],
    ]);
    expect(pack.entries.features.map((feature) => [feature.id, feature.owner])).toEqual([
      ['ember-things:feature:cccc-3', { type: 'class', slug: 'wizard' }],
    ]);
    expect(JSON.stringify(pack)).not.toContain('homebrew');
    expect(JSON.stringify(pack)).not.toContain('createdAt');
    expect(JSON.stringify(pack)).not.toContain('updatedAt');
  });

  it('exports an empty list of entries as an empty pack', () => {
    expect(homebrewPack([], fields, 1).entries).toEqual({
      classes: [],
      subclasses: [],
      races: [],
      subraces: [],
      backgrounds: [],
      feats: [],
      features: [],
      spells: [],
      items: [],
      magicItems: [],
      tools: [],
      languages: [],
      creatures: [],
      references: [],
    });
  });
});
