import type { MagicItemEntry } from '@/domain/pack';
import type { Recovery } from '@/domain/play';
import { entryBase, fact } from '../common.ts';
import type { RawMagicItem } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';

const KINDS: Readonly<Record<string, MagicItemEntry['kind']>> = {
  ammunition: 'weapon',
  armor: 'armor',
  potion: 'potion',
  ring: 'ring',
  rod: 'rod',
  scroll: 'scroll',
  staff: 'staff',
  wand: 'wand',
  weapon: 'weapon',
  'wondrous-items': 'wondrous',
};

const RARITIES = [
  'common',
  'uncommon',
  'rare',
  'very-rare',
  'legendary',
  'artifact',
  'varies',
] as const satisfies readonly MagicItemEntry['rarity'][];

const ATTUNEMENT = /\(requires attunement\b([^)]*)\)/i;
const ATTUNED_BY = /^by (.+)$/i;
const CHARGES = /\b(?:has|have|starts with|of its) (\d+) charges\b/;
const DAWN_RECOVERY = /\bregains? (all|\d+d\d+(?: ?[+-] ?\d+)?|\d+) (?:of its )?(?:expended )?charges? daily at dawn/;

function kindOf(raw: RawMagicItem): MagicItemEntry['kind'] {
  const kind = KINDS[raw.equipment_category.index];
  if (kind === undefined) {
    throw new Error(`Unknown magic item category for ${raw.index}.`);
  }
  return kind;
}

function rarityOf(raw: RawMagicItem): MagicItemEntry['rarity'] {
  const slug = raw.rarity.name.toLowerCase().replace(/ /g, '-');
  const rarity = RARITIES.find((candidate) => candidate === slug);
  if (rarity === undefined) {
    throw new Error(`Unknown rarity for ${raw.index}.`);
  }
  return rarity;
}

export function chargesOf(text: string): MagicItemEntry['charges'] {
  const charges = CHARGES.exec(text);
  if (charges === null) {
    return null;
  }
  const regain = DAWN_RECOVERY.exec(text)?.[1];
  let recovery: Recovery;
  if (regain === undefined) {
    recovery = { on: 'manual' };
  } else if (regain === 'all') {
    recovery = { on: 'dawn', amount: { kind: 'all' } };
  } else if (/^\d+$/.test(regain)) {
    recovery = { on: 'dawn', amount: { kind: 'fixed', amount: Number(regain) } };
  } else {
    recovery = { on: 'dawn', amount: { kind: 'entered' } };
  }
  return { max: Number(charges[1]), recovery };
}

// The first description line is the item's type line, such as "Wand, rare (requires attunement by a spellcaster)".
export function mapMagicItem(raw: RawMagicItem, variantOf: string | null): MagicItemEntry {
  const [typeLine = '', ...desc] = raw.desc;
  const type = cleanText(typeLine);
  const attunement = ATTUNEMENT.exec(type);
  const text = toBlocks(desc);
  return {
    ...entryBase('magic-item', raw.index, raw.name, [fact('Type', type)], text),
    kind: kindOf(raw),
    rarity: rarityOf(raw),
    attunement: { required: attunement !== null, by: ATTUNED_BY.exec(attunement?.[1]?.trim() ?? '')?.[1] ?? null },
    charges: chargesOf(desc.map((line) => cleanText(line)).join(' ')),
    weightHundredths: null,
    isContainer: false,
    contentsWeightless: false,
    variantOf,
    weapon: null,
    armor: null,
  };
}
