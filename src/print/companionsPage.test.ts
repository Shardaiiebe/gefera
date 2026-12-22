import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { newCompanion, type Companion } from '@/domain/companion';
import type { CompanionRole } from '@/domain/creature';
import type { Item } from '@/domain/inventory';
import { libraryOf, type Library } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, libraryEntriesOf, libraryRefOf, type CreatureEntry, type EntryType, type LibraryRef } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import type { Ability } from '@/rules/abilities';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { testItem, testName } from '@/rules/testLibrary';
import { pageChoices } from './export/sheetExport';
import { layoutDocument } from './pdf/pageFlow';
import { availablePages, buildPrintDocument } from './printDocument';
import { printedCompanions } from './printedCompanions';
import { printInputOf, type PrintInput } from './printInput';
import { PRINT_PAGES, type PrintBlock, type PrintSection } from './sheetModel';
import { manual, manualInput } from './testInputs';

const t = i18n.t;
const core = coreRules();
const ref = (type: EntryType, slug: string) => refIn(core, type, slug);
const SCORES: Record<Ability, number> = { str: 10, dex: 14, con: 12, int: 15, wis: 12, cha: 15 };

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

// A human of one class, stored as after a save, as companions.core.test.ts builds them.
function hero(
  className: string,
  subclass: string | null,
  count: number,
  spellsKnown: string[],
  picks: Record<string, string[]> = {},
  library: Library = core.library,
  items: readonly Item[] = [],
): AutomatedCharacter {
  const build = {
    ...newBuild(SCORES),
    race: { race: ref('race', 'human'), subrace: null, label: null },
    classes: [{ class: ref('class', className), subclass: subclass === null ? null : ref('subclass', subclass), levels: levels(count), spellsKnown }],
    picks,
  };
  return { ...materialize({ ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hesk'), now: 1 }), build }, library, items), build };
}

function companion(owner: Character, grant: string | null, role: CompanionRole, entry: { entry: CreatureEntry; ref: LibraryRef }, patch: Partial<Companion> = {}): Companion {
  return {
    ...newCompanion({
      id: `companion-${entry.entry.name}`,
      owner,
      fields: { grant, role, state: null, nickname: null, creature: entry.entry, libraryRef: entry.ref, castLevel: null, creatureType: null, maxHitPoints: 1 },
      now: 2,
    }),
    ...patch,
  };
}

function fromLibrary(slug: string, library: Library = core.library): { entry: CreatureEntry; ref: LibraryRef } {
  const found = library.bySlug('creature', slug);
  if (found?.type !== 'creature') {
    throw new Error(`No creature ${slug}.`);
  }
  return { entry: found.entry, ref: libraryRefOf(found) };
}

function inputOf(character: Character, companions: readonly Companion[], library: Library | null = core.library, items: readonly Item[] = []): PrintInput {
  return printInputOf({ character, items, notes: [], companions, library, packs: [], levelling: 'milestone', t });
}

function sectionsOf(input: PrintInput): PrintSection[] {
  return buildPrintDocument(input, { pages: ['companions'] }).pages[0]?.sections ?? [];
}

function onlySection(input: PrintInput): PrintSection {
  const [found, ...rest] = sectionsOf(input);
  if (found === undefined || rest.length > 0) {
    throw new Error('One companion prints.');
  }
  return found;
}

const paragraphs = (blocks: readonly PrintBlock[]) =>
  blocks.flatMap((block) => (block.kind === 'text' ? block.blocks.flatMap((text) => (text.kind === 'paragraph' ? [text.text] : [])) : []));
const stats = (blocks: readonly PrintBlock[]) => blocks.flatMap((block) => (block.kind === 'stats' ? block.stats.map(({ label, value, note }) => [label, value, note]) : []));
const entries = (blocks: readonly PrintBlock[]) => blocks.flatMap((block) => (block.kind === 'entries' ? block.entries.map(({ label, text }) => `${label} ${text}`) : []));
const list = (blocks: readonly PrintBlock[], title: string) => blocks.find((block) => block.kind === 'list' && block.title === title);
const listItems = (blocks: readonly PrintBlock[], title: string) => {
  const found = list(blocks, title);
  return found?.kind === 'list' ? found.items.map(({ text, detail }) => [text, detail]) : [];
};
const tableRows = (blocks: readonly PrintBlock[], column: string) =>
  blocks.flatMap((block) =>
    block.kind === 'table' && block.columns[0]?.label === column ? block.rows.map((row) => row.cells.map((cell) => (cell.kind === 'text' ? cell.text : cell.mark))) : [],
  );

describe('the Companions page', () => {
  const ranger = hero('ranger', 'houndwarden', 3, []);
  const trailHound = `${ref('feature', 'houndwarden-trail-hound').entryId}#hound`;
  const wolf = companion(ranger, trailHound, 'companion', fromLibrary('wolf'));

  it('is offered and ticked only when the character has a companion, after Features', () => {
    expect(availablePages(inputOf(ranger, []))).not.toContain('companions');
    expect(pageChoices(inputOf(ranger, [wolf]))).toEqual({
      offered: ['main', 'gear', 'spells', 'features', 'companions', 'featureDetails'],
      picked: ['main', 'gear', 'spells', 'features', 'companions'],
    });
    expect(availablePages(manualInput(manual()))).toEqual(['main', 'gear', 'spells', 'features']);
    expect(buildPrintDocument(inputOf(ranger, [wolf]), { pages: PRINT_PAGES }).pages.map((page) => page.id)).toContain('companions');
  });

  it("prints a Houndwarden 3's wolf with the owner's proficiency, as its page shows it", () => {
    const found = onlySection(inputOf(ranger, [wolf]));
    expect(found).toMatchObject({ id: `companion:${wolf.id}`, title: 'Wolf', subtitle: 'Companion of Hesk · Medium beast, challenge 1/4' });
    expect(paragraphs(found.blocks)).toEqual([]);
    expect(stats(found.blocks).slice(0, 6)).toEqual([
      ['Armour class', '13', null],
      ['Initiative', '+2', null],
      ['Speed in feet', '40', null],
      ['Max HP', '15', null],
      ['Current HP', '', null],
      ['Temporary HP', '', null],
    ]);
    expect(stats(found.blocks).slice(6)).toEqual([
      ['Str', '12', '+1'],
      ['Dex', '15', '+2'],
      ['Con', '12', '+1'],
      ['Int', '3', '-4'],
      ['Wis', '12', '+1'],
      ['Cha', '6', '-2'],
    ]);
    expect(entries(found.blocks)).toContain('Max HP: At least 15 from Trail Hound');
    expect(tableRows(found.blocks, 'Skill')).toEqual([
      ['Perception', '+5'],
      ['Stealth', '+6'],
    ]);
    expect(tableRows(found.blocks, 'Save')).toHaveLength(6);
    expect(listItems(found.blocks, 'Rules').map(([text]) => text)).toEqual([
      'Proficiency bonus added to attacks, damage and skills · Trail Hound',
      'Hit points at least 15 · Trail Hound',
    ]);
    const [bite] = listItems(found.blocks, 'Actions');
    expect(bite?.[0]).toBe('Bite');
    expect(bite?.[1]).toContain('+6 to hit');
  });

  it('lays out with every companion on it', () => {
    const page = buildPrintDocument(inputOf(ranger, [wolf, { ...wolf, id: 'companion-two', nickname: testName('Grey') }]), { pages: ['companions'] });
    const pages = layoutDocument(page, { width: (value, _font, size) => value.length * size * 0.5 }, { style: { headingScale: 1 }, notices: [] });
    const texts = new Set(pages.flat().flatMap((op) => (op.kind === 'text' ? [op.text] : [])));
    expect(['Companions', 'Wolf', 'Grey', '15'].filter((text) => !texts.has(text))).toEqual([]);
  });

  it('marks a dismissed companion and keeps the list order, oldest first', () => {
    const dismissed = { ...wolf, id: 'companion-old', setAside: true, createdAt: 1 };
    const sections = sectionsOf(inputOf(ranger, [dismissed, wolf]));
    expect(sections.map((found) => found.id)).toEqual(['companion:companion-old', `companion:${wolf.id}`]);
    expect(paragraphs(sections[0]?.blocks ?? [])).toEqual(['Dismissed.']);
  });

  it("says when a companion isn't granted any more", () => {
    const fighter = hero('fighter', null, 3, []);
    expect(paragraphs(onlySection(inputOf(fighter, [{ ...wolf, characterId: fighter.id }])).blocks)).toEqual(['Not granted any more.']);
  });

  it("prints a familiar's attacks as Can't attack", () => {
    const wizard = hero('wizard', null, 1, ['find-familiar']);
    const bat = companion(wizard, 'srd-5.1:spell:find-familiar#familiar', 'familiar', fromLibrary('bat'));
    const found = onlySection(inputOf(wizard, [bat]));
    expect(found.subtitle).toBe('Familiar of Hesk · Tiny beast, challenge 0');
    expect(listItems(found.blocks, 'Actions')).toEqual([["Can't attack.", null]]);
  });

  it("prints a Pact of the Chain imp's attack as its one reaction attack", () => {
    const warlock = hero('warlock', 'fiend', 3, [], { [`${ref('feature', 'pact-boon').entryId}#option`]: ['pact-of-the-chain'] });
    const imp = companion(warlock, 'srd-5.1:spell:find-familiar#familiar', 'familiar', fromLibrary('imp'));
    const actions = listItems(onlySection(inputOf(warlock, [imp])).blocks, 'Actions');
    expect(actions.slice(0, 2).map(([text]) => text)).toEqual(['One attack as a reaction.', 'Sting (Bite in Beast Form)']);
  });

  it("prints a manual owner's companion against the owner as a whole, uses as text and no conditions", () => {
    const brom = manual();
    const hound = testCreature('srd-5.1', 'hound', {
      speed: { walk: 40, climb: 30 },
      attacks: testCreature().attacks.map((attack) => ({ ...attack, name: 'Fire Breath', uses: { kind: 'recharge', min: 5 } })),
      actions: [{ name: 'Howl', text: 'The hound howls.', uses: { kind: 'perDay', count: 1 }, timing: 'bonusAction' }],
    });
    const pet = companion(brom, null, 'companion', { entry: hound, ref: { packId: 'srd-5.1', entryId: hound.id } }, {
      nickname: testName('Rex'),
      conditions: ['prone'],
    });
    const found = onlySection(inputOf(brom, [pet], null));
    expect(paragraphs(found.blocks)).toEqual([]);
    expect(found).toMatchObject({ title: 'Rex', subtitle: 'Wolf · Companion of Brom · Medium beast, challenge 1/4' });
    expect(entries(found.blocks)).toContain('Other speeds: climb 30 ft');
    expect(listItems(found.blocks, 'Actions').map(([text]) => text)).toEqual(['Fire Breath · Recharge 5-6']);
    expect(listItems(found.blocks, 'Bonus actions')).toEqual([['Howl · 1 per day', 'The hound howls.']]);
    expect(JSON.stringify(found)).not.toContain('Prone');
  });
});

describe('the cloak\'s shadow on the Companions page', () => {
  const fixture = parsePack(readFileSync('src/domain/fixtures/gloam-cloak.pack.json', 'utf8'));
  if (!fixture.ok) {
    throw new Error(`The fixture pack is ${fixture.reason}.`);
  }
  const library = libraryOf([...core.entries, ...libraryEntriesOf(fixture.pack)], [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
  const cloak = testItem(library, 'gloam-cloak', 'hero', true, { attuned: true });
  const cleric = hero('cleric', 'tide', 2, [], {}, library, [cloak]);
  const riptideState = `${ref('feature', 'tide-channel-divinity-riptide').entryId}#riptide`;
  const invoking = { ...cleric, states: [riptideState] };
  const shadow = companion(invoking, `item:${cloak.id}#shadow`, 'summon', fromLibrary('loose-shadow', library), { state: riptideState });

  it('keeps its grant from the owner in Riptide, and says what it ends with', () => {
    const [printed] = printedCompanions(invoking, derive(invoking, library, [cloak]), library, [shadow]);
    expect(printed).toMatchObject({ notGranted: false });
    const found = onlySection(inputOf(invoking, [shadow], library, [cloak]));
    expect(paragraphs(found.blocks)).toEqual([`Ends with ${printed?.stateName ?? ''}.`]);
    expect(printed?.stateName).not.toBeNull();
    expect(stats(found.blocks)[3]).toEqual(['Max HP', '16', null]);
  });

  it('leaves the character\'s own sheet stateless when companions are present', () => {
    const withCompanions = inputOf(invoking, [shadow], library, [cloak]);
    const without = inputOf(invoking, [], library, [cloak]);
    expect(derive(invoking, library, [cloak])).not.toEqual(without.sheet);
    expect(withCompanions.sheet).toEqual(without.sheet);
    expect(withCompanions.character).toEqual(without.character);
  });
});
