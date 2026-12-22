import type { TFunction } from 'i18next';
import { COINS } from '@/domain/coins';
import { attunedCount, carriedWeight, oldestFirst, type Item } from '@/domain/inventory';
import { containerTotal, gearEntries, itemWeight, offersEquip, type GearOwner } from '@/gear/gearView';
import { carryingCapacity } from '@/rules/carrying';
import { formatHundredths } from '@/rules/format';
import type { PrintInput } from './printInput';
import { column, ITEMS_SECTION, mark, paragraphs, row, section, text, type PrintBlock, type PrintCell, type PrintPage, type PrintRow, type PrintSection } from './sheetModel';

interface GearLine {
  item: Item;
  weight: number;
  indent: number;
}

function weightCell(hundredths: number, t: TFunction): PrintCell {
  return text(hundredths === 0 ? '' : t('gear.pounds', { weight: formatHundredths(hundredths) }));
}

function itemRow({ item, weight, indent }: GearLine, equip: boolean, t: TFunction): PrintRow {
  return row(
    [
      text(item.name),
      text(String(item.quantity)),
      weightCell(weight, t),
      equip ? mark(item.equipped ? 'filled' : 'empty') : text(''),
      item.needsAttunement ? mark(item.attuned ? 'filled' : 'empty') : text(''),
    ],
    indent,
  );
}

// A container's weight is its total with what it holds; its contents follow it, indented.
function gearLines(characterId: string, items: readonly Item[]): GearLine[] {
  const sorted = [...items].sort(oldestFirst);
  return gearEntries({ kind: 'character', id: characterId }, sorted).flatMap((entry) => [
    { item: entry.item, weight: entry.item.isContainer ? containerTotal(entry) : itemWeight(entry.item), indent: 0 },
    ...entry.contents.map((content) => ({ item: content, weight: itemWeight(content), indent: 1 })),
  ]);
}

function itemNotes(lines: readonly GearLine[], t: TFunction): PrintSection | null {
  const blocks = lines.flatMap(({ item }): PrintBlock[] => {
    const body = paragraphs(item.notes, item.name);
    return body.length === 0 ? [] : [{ kind: 'text', blocks: body }];
  });
  return blocks.length === 0 ? null : section('itemNotes', t('print.gear.itemNotes'), blocks);
}

export function gearPage({ character, items, library, t }: PrintInput): PrintPage {
  const weight = formatHundredths(carriedWeight(character.id, items, character.coins));
  const owner: GearOwner = { kind: 'character', id: character.id, name: character.name, attunementLimit: character.attunementLimit };
  const lines = gearLines(character.id, items);
  const notes = itemNotes(lines, t);
  return {
    id: 'gear',
    title: t('print.pages.gear'),
    sections: [
      section('coins', t('gear.coins'), [
        { kind: 'fields', fields: COINS.map((coin) => ({ label: t(`gear.coinNames.${coin}`), value: String(character.coins[coin]) })) },
      ]),
      section('carrying', t('gear.carrying'), [
        {
          kind: 'fields',
          fields: [
            { label: t('gear.carriedWeight'), value: t('gear.carriedOf', { weight, capacity: carryingCapacity(character.abilityScores.str) }) },
            {
              label: t('gear.attunedItems'),
              value: t('gear.attunedOf', { count: attunedCount(character.id, items), limit: character.attunementLimit }),
            },
          ],
        },
      ]),
      ...(lines.length === 0
        ? []
        : [
            section(ITEMS_SECTION, t('gear.items'), [
              {
                kind: 'table',
                columns: [
                  column(t('print.columns.item')),
                  column(t('print.columns.quantity'), 'end'),
                  column(t('print.columns.weight'), 'end'),
                  column(t('equipment.equippedTag'), 'center'),
                  column(t('gear.attunedTag'), 'center'),
                ],
                rows: lines.map((line) => itemRow(line, offersEquip(line.item, owner, library ?? undefined), t)),
              },
            ]),
          ]),
      ...(notes === null ? [] : [notes]),
    ],
  };
}
