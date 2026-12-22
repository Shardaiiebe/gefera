import { describe, expect, it } from 'vitest';
import { buildPrintDocument } from './printDocument';
import { PRINT_PAGES, type PrintBlock, type PrintDocument, type PrintPageId, type PrintSection } from './sheetModel';
import { idOf, veylanInput } from './testInputs';

const all: PrintDocument = buildPrintDocument(veylanInput, { pages: PRINT_PAGES });

function pageOf(id: PrintPageId) {
  const page = all.pages.find((candidate) => candidate.id === id);
  if (page === undefined) {
    throw new Error(`No ${id} page.`);
  }
  return page;
}

function sectionOf(page: PrintPageId, id: string): PrintSection {
  const found = pageOf(page).sections.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No ${id} section on the ${page} page.`);
  }
  return found;
}

function blockOf<K extends PrintBlock['kind']>(found: PrintSection, kind: K, index = 0): Extract<PrintBlock, { kind: K }> {
  const block = found.blocks.filter((candidate): candidate is Extract<PrintBlock, { kind: K }> => candidate.kind === kind)[index];
  if (block === undefined) {
    throw new Error(`No ${kind} block in ${found.id}.`);
  }
  return block;
}

function cellsOf(found: PrintSection): string[][] {
  return blockOf(found, 'table').rows.map((tableRow) =>
    tableRow.cells.map((cell) => (cell.kind === 'text' ? cell.text : `(${cell.mark})`)),
  );
}

function fieldsOf(found: PrintSection, index = 0): Record<string, string> {
  return Object.fromEntries(blockOf(found, 'fields', index).fields.map(({ label, value }) => [label, value]));
}

function entriesOf(found: PrintSection): Record<string, string> {
  return Object.fromEntries(blockOf(found, 'entries').entries.map(({ label, text }) => [label, text]));
}

describe('the printed sheet of Veylan at level 4', () => {
  it('prints every page in order, the details after the sheet', () => {
    expect(all.title).toBe('Veylan Ostré');
    expect(all.pages.map((page) => [page.id, page.title])).toEqual([
      ['main', 'Character'],
      ['gear', 'Gear'],
      ['spells', 'Spells'],
      ['features', 'Features and notes'],
      ['spellDetails', 'Spell details'],
      ['featureDetails', 'Feature details'],
    ]);
  });

  it('heads the main page with his name, class line, race shown as, background, size and XP', () => {
    expect(fieldsOf(sectionOf('main', 'identity'))).toEqual({
      Name: 'Veylan Ostré',
      Class: 'Cleric (Tide) 4',
      Race: 'Shore elf',
      Background: 'Dockhand',
      Size: 'Medium',
      Experience: '2,700 XP · 6,500 for level 5',
    });
  });

  it('prints a homebrew background the library lacks by a generic name, never its random id', () => {
    const { build } = veylanInput.character;
    if (build === null) {
      throw new Error('Veylan is filled in from the rules.');
    }
    const character = { ...veylanInput.character, build: { ...build, background: { packId: 'homebrew', entryId: 'homebrew:background:3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c' } } };
    const main = buildPrintDocument({ ...veylanInput, character }, { pages: ['main'] }).pages.find((page) => page.id === 'main');
    const identity = main?.sections.find((section) => section.id === 'identity');
    expect(identity === undefined ? null : fieldsOf(identity).Background).toBe('A homebrew entry');
  });

  it('prints his scores with modifiers and his saves with the cleric proficiency marks', () => {
    expect(blockOf(sectionOf('main', 'abilities'), 'stats').stats.map(({ label, value, note: modifier }) => [label, value, modifier])).toEqual([
      ['Strength', '8', '-1'],
      ['Dexterity', '16', '+3'],
      ['Constitution', '13', '+1'],
      ['Intelligence', '10', '+0'],
      ['Wisdom', '17', '+3'],
      ['Charisma', '12', '+1'],
    ]);
    expect(cellsOf(sectionOf('main', 'saves'))).toEqual([
      ['(empty)', 'Strength', '-1'],
      ['(empty)', 'Dexterity', '+3'],
      ['(empty)', 'Constitution', '+1'],
      ['(empty)', 'Intelligence', '+0'],
      ['(filled)', 'Wisdom', '+5'],
      ['(filled)', 'Charisma', '+3'],
    ]);
  });

  // Athletics: Str -1 + 2. Sleight of Hand: Dex +3 + 2. Deception unproficient: Cha +1.
  it('marks Athletics, Perception and Sleight of Hand and totals every skill', () => {
    const skills = cellsOf(sectionOf('main', 'skills'));
    expect(skills).toHaveLength(18);
    expect(skills.filter(([proficiency]) => proficiency === '(filled)')).toEqual([
      ['(filled)', 'Athletics', 'Str', '+1'],
      ['(filled)', 'Perception', 'Wis', '+5'],
      ['(filled)', 'Sleight of Hand', 'Dex', '+5'],
    ]);
    expect(skills.find(([, name]) => name === 'Deception')).toEqual(['(empty)', 'Deception', 'Cha', '+1']);
    expect(skills.find(([, name]) => name === 'Insight')).toEqual(['(empty)', 'Insight', 'Wis', '+3']);
    expect(skills.find(([, name]) => name === 'Religion')).toEqual(['(empty)', 'Religion', 'Int', '+0']);
  });

  it('prints AC 14, initiative +3, speed 30, passive Perception 15 and max HP 27, with current and temporary HP blank', () => {
    const combat = sectionOf('main', 'combat');
    expect(blockOf(combat, 'stats').stats.map(({ label, value }) => [label, value])).toEqual([
      ['Proficiency bonus', '+2'],
      ['Armour class', '14'],
      ['Initiative', '+3'],
      ['Speed in feet', '30'],
      ['Passive Perception', '15'],
      ['Max HP', '27'],
      ['Current HP', ''],
      ['Temporary HP', ''],
    ]);
    expect(blockOf(combat, 'entries').entries).toEqual([
      { label: 'Senses:', text: 'Darkvision 60 ft', indent: 0 },
      { label: 'Advantage:', text: 'Saves against being charmed', indent: 0 },
      { label: 'Riptide:', text: '3 rounds · Advantage on Strength checks', indent: 0 },
    ]);
  });

  it('leaves the four d8 hit dice and the death saves as empty boxes', () => {
    expect(blockOf(sectionOf('main', 'hitDice'), 'boxes').rows).toEqual([{ label: '4 d8', count: 4, tally: false, note: null }]);
    expect(sectionOf('main', 'deathSaves').blocks).toEqual([
      {
        kind: 'boxGroups',
        groups: [
          { label: 'Successes', count: 3 },
          { label: 'Failures', count: 3 },
        ],
        separator: ' · ',
      },
    ]);
  });

  it('lists the attacks, spellcasting and feature actions of the Actions tab', () => {
    const lists = sectionOf('main', 'actions').blocks.map((block) =>
      block.kind === 'list' ? [block.title, block.items.map(({ text, detail }) => [text, detail])] : null,
    );
    expect(lists).toEqual([
      [
        'Action',
        [
          ['Rapier', '+5 to hit · 1d8 + 3 piercing'],
          ['Shortsword', '+5 to hit · 1d6 + 3 piercing'],
          ['Crossbow, light', '+5 to hit · 1d8 + 3 piercing · 80/320 ft'],
          ['Dagger', '+5 to hit · 1d4 + 3 piercing'],
          ['Dagger, thrown', '+5 to hit · 1d4 + 3 piercing · 20/60 ft'],
          ['Unarmed strike', '+1 to hit · 0 bludgeoning'],
          ['Cleric spells', '+5 to hit · Save DC 13'],
          ['High Elf spells', '+2 to hit · Save DC 10'],
          ['Gift of the Deep spells', '+5 to hit · Save DC 13'],
          ['Entangle', 'DC 13 Str · restrained'],
          ['Guiding Bolt', '+5 to hit · 4d6 radiant · +1d6 per slot level'],
          ['Web', 'DC 13 Dex · restrained'],
          ['Channel Divinity: Turn Undead', 'Uses Channel Divinity'],
          ['Salt Ward', null],
          ['Channel Divinity: Riptide', 'Uses Channel Divinity'],
          ['Web', 'Gift of the Deep · DC 13 Dex · restrained · Uses Web'],
          ['Guiding Bolt', 'Gift of the Deep · +5 to hit · 4d6 radiant · Uses Guiding Bolt'],
        ],
      ],
      ['Bonus action', [['Steer the current', null]]],
    ]);
  });

  it('prints each resource maximum as empty boxes with its recovery', () => {
    expect(blockOf(sectionOf('main', 'resources'), 'boxes').rows).toEqual([
      { label: 'Web', count: 1, tally: false, note: 'Long rest · All back' },
      { label: 'Guiding Bolt', count: 1, tally: false, note: 'Short rest · All back' },
      { label: 'Channel Divinity', count: 1, tally: false, note: 'Short rest · All back' },
    ]);
  });

  it('prints his tools with their bonus, languages, armour and weapons', () => {
    expect(fieldsOf(sectionOf('main', 'proficiencies'))).toEqual({
      Tools: "Navigator's tools +5, Playing card set +5, Disguise kit +3",
      Languages: 'Common, Elvish, Celestial',
      Armour: 'Light armour, Medium armour, Shields',
      Weapons: 'Simple weapons, Shortsword, Longbow, Rapier',
    });
  });

  it('names his features with where they come from', () => {
    const items = blockOf(sectionOf('main', 'features'), 'list').items;
    expect(items).toContainEqual({ text: 'Channel Divinity', detail: 'Cleric 2' });
    expect(items).toContainEqual({ text: 'Salt Ward', detail: 'Tide 1' });
    expect(items).toContainEqual({ text: 'Fey Ancestry', detail: 'Elf' });
    expect(items).toContainEqual({ text: 'Harbour Friends', detail: 'Dockhand' });
  });

  it('prints his gear with containers, marks, coins, carried weight and attunement', () => {
    expect(fieldsOf(sectionOf('gear', 'coins'))).toEqual({ Copper: '0', Silver: '0', Electrum: '0', Gold: '15', Platinum: '0' });
    expect(fieldsOf(sectionOf('gear', 'carrying'))).toEqual({ 'Carried weight': '34.9 of 120 lb', 'Attuned items': '1 of 3' });
    const table = blockOf(sectionOf('gear', 'items'), 'table');
    expect(table.columns.map((tableColumn) => tableColumn.label)).toEqual(['Item', 'Quantity', 'Weight', 'Equipped', 'Attuned']);
    expect(table.rows.map((tableRow) => tableRow.indent)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 0]);
    expect(cellsOf(sectionOf('gear', 'items'))).toEqual([
      ['Crossbow bolt', '20', '1.6 lb', '', ''],
      ['Crossbow, light', '1', '5 lb', '(filled)', ''],
      ['Dagger', '1', '1 lb', '(filled)', ''],
      ['Leather Armor', '1', '10 lb', '(filled)', ''],
      ['Rapier', '1', '2 lb', '(filled)', ''],
      ['Shortsword', '1', '2 lb', '(filled)', ''],
      ['Backpack', '1', '13 lb', '', ''],
      ['Bedroll', '1', '7 lb', '', ''],
      ['Tinderbox', '1', '1 lb', '', ''],
      ['Gloam Cloak', '1', '', '(empty)', '(filled)'],
    ]);
  });

  it('prints his spellcasting lines and slots, with the used slots blank', () => {
    expect(cellsOf(sectionOf('spells', 'spellcasting'))).toEqual([
      ['Cleric', 'Wisdom', '+5', '13', 'Prepares 7 · 4 cantrips'],
      ['High Elf', 'Intelligence', '+2', '10', ''],
      ['Gift of the Deep', 'Wisdom', '+5', '13', ''],
    ]);
    expect(blockOf(sectionOf('spells', 'slots'), 'boxes').rows).toEqual([
      { label: 'Level 1', count: 4, tally: false, note: null },
      { label: 'Level 2', count: 3, tally: false, note: null },
    ]);
  });

  it('lists cantrips and spells per level with the prepared mark and short facts', () => {
    expect(sectionOf('spells', 'spells:0').title).toBe('Cantrips');
    expect(cellsOf(sectionOf('spells', 'spells:0')).map(([name]) => name)).toEqual([
      'Brine Spark',
      'Guidance',
      'Mage Hand',
      'Spare the Dying',
      'Thaumaturgy',
    ]);
    expect(blockOf(sectionOf('spells', 'spells:0'), 'table').columns.map(({ label }) => label)).toEqual([
      'Spell',
      'From',
      'Casting time',
      'Range',
      'Components',
      'Duration',
      'Notes',
    ]);
    expect(cellsOf(sectionOf('spells', 'spells:0')).find(([name]) => name === 'Guidance')).toEqual(['Guidance', 'Cleric', '1 action', 'Touch', 'V, S', 'Up to 1 minute', 'Concentration']);
    const levelOne = cellsOf(sectionOf('spells', 'spells:1'));
    expect(levelOne.filter(([prepared]) => prepared === '(double)')).toEqual([
      ['(double)', 'Entangle', 'Tide', '1 action', '90 feet', 'V, S', 'Up to 1 minute', 'DC 13 Str · restrained · Concentration'],
      ['(double)', 'Guiding Bolt', 'Gift of the Deep', '1 action', '120 feet', 'V, S', '1 round', '+5 to hit · 4d6 radiant · +1d6 per slot level'],
      ['(double)', 'Silent Image', 'Tide', '1 action', '60 feet', 'V, S, M', 'Up to 10 minutes', 'Concentration'],
    ]);
    expect(levelOne.find(([, name]) => name === 'Bless')).toEqual(['(empty)', 'Bless', 'Cleric', '1 action', '30 feet', 'V, S, M', 'Up to 1 minute', 'Concentration']);
    expect(levelOne).toHaveLength(17);
    const levelTwo = cellsOf(sectionOf('spells', 'spells:2'));
    expect(levelTwo.filter(([prepared]) => prepared === '(double)').map(([, name]) => name)).toEqual(['Blur', 'Darkvision', 'Web']);
    expect(levelTwo.filter(([prepared]) => prepared === '(empty)').map(([, name]) => name)).toEqual([
      'Aid',
      'Augury',
      'Blindness/Deafness',
      'Calm Emotions',
      'Continual Flame',
      'Enhance Ability',
      'Find Traps',
      'Gentle Repose',
      'Hold Person',
      'Lesser Restoration',
      'Locate Object',
      'Prayer of Healing',
      'Protection from Poison',
      'Silence',
      'Spiritual Weapon',
      'Warding Bond',
      'Zone of Truth',
    ]);
    expect(pageOf('spells').sections.map(({ id }) => id)).not.toContain('spells:3');
  });

  it('names the source of each spell, so the reader knows its spellcasting line', () => {
    expect(cellsOf(sectionOf('spells', 'spells:0')).find(([name]) => name === 'Mage Hand')?.[1]).toBe('High Elf');
  });

  it('prints his own spell notes after concentration and ritual', () => {
    expect(cellsOf(sectionOf('spells', 'spells:0')).find(([name]) => name === 'Brine Spark')?.at(-1)).toBe('Salt in the eyes. · Save: Constitution.');
  });

  it('lists his spell sets with the spells they hold', () => {
    const spellsPage = pageOf('spells');
    expect(spellsPage.sections.at(-1)?.id).toBe('sets');
    expect(sectionOf('spells', 'sets').title).toBe('Spell sets');
    expect(blockOf(sectionOf('spells', 'sets'), 'list').items).toEqual([{ text: 'Harbour fight', detail: 'Web, Entangle' }]);
  });

  it('puts his features by owner, his details and his notes on the features page', () => {
    const cleric = sectionOf('features', `features:${idOf('class', 'cleric')}`);
    expect(cleric.title).toBe('Cleric');
    expect(blockOf(cleric, 'list').items).toContainEqual({ text: 'Channel Divinity', detail: 'Level 2' });
    const skillsChoice = blockOf(cleric, 'list').items.find((item) => item.text === 'Cleric');
    expect(skillsChoice?.detail).toBe('Skills: nothing picked yet');
    const details = sectionOf('features', 'details');
    expect(entriesOf(details)).toEqual({ 'Alignment:': 'Chaotic good', 'Ideals:': 'Fair shares. Every hand on the crew gets a cut.' });
    expect(fieldsOf(details)).toMatchObject({ Bonds: '' });
    expect(blockOf(sectionOf('features', 'notes'), 'text').blocks).toEqual([{ kind: 'paragraph', lead: 'Contact', text: 'Ask for Bren at the east quay.' }]);
  });

  it('leaves the cards that only hold a choice off the main page', () => {
    const names = blockOf(sectionOf('main', 'features'), 'list').items.map((item) => item.text);
    expect(names).not.toContain('Cleric');
    expect(names).toContain('Channel Divinity');
  });

  it('prints the notes of his items below the gear', () => {
    expect(sectionOf('gear', 'itemNotes').blocks).toEqual([
      { kind: 'text', blocks: [{ kind: 'paragraph', lead: 'Gloam Cloak', text: 'Once a day, advantage on a lie.' }] },
    ]);
  });

  it('attaches the full spell and feature text after the sheet', () => {
    const web = sectionOf('spellDetails', `spell:${idOf('spell', 'web')}`);
    expect(web.title).toBe('Web');
    expect(web.subtitle).toBe('Level 2 conjuration');
    expect(entriesOf(web)).toMatchObject({ 'Casting time:': '1 action', 'Range:': '60 feet', 'Concentration:': 'Yes', 'Source:': 'SRD 5.1' });
    expect(blockOf(web, 'text').blocks.length).toBeGreaterThan(0);
    expect(pageOf('spellDetails').sections).toHaveLength(11);
    const turnUndead = pageOf('featureDetails').sections.find((found) => found.title === 'Channel Divinity: Turn Undead');
    expect(turnUndead?.subtitle).toBe('Cleric 2');
    expect(turnUndead?.blocks[0]?.kind).toBe('text');
  });

  it('prints his derived sheet without a library, the spell facts blank and no spell details', () => {
    const bare = buildPrintDocument({ ...veylanInput, library: null }, { pages: PRINT_PAGES });
    expect(bare.pages.map((page) => page.id)).toEqual(['main', 'gear', 'spells', 'features', 'featureDetails']);
    const cantrips = bare.pages.find((page) => page.id === 'spells')?.sections.find((found) => found.id === 'spells:0');
    expect(cantrips === undefined ? [] : cellsOf(cantrips).find(([name]) => name === 'Mage Hand')).toEqual(['Mage Hand', 'High Elf', '', '', '', '', '']);
    const cleric = bare.pages.find((page) => page.id === 'features')?.sections.find((found) => found.id === `features:${idOf('class', 'cleric')}`);
    expect(cleric === undefined ? null : blockOf(cleric, 'list').items.find((item) => item.text === 'Cleric')?.detail).toBe('Skills: nothing picked yet');
  });
});
