import { parseNumberField, type FieldIssue } from '../characterInput';
import {
  EQUIPMENT_CATEGORIES,
  type ClassProgression,
  type EquipmentOption,
  type EquipmentPiece,
  type WeaponClass,
} from '../effects';
import { plainLine } from '../homebrewText';
import { ITEM_LIMITS } from '../inventory';
import { PACK_LIMITS } from '../pack';
import { DICE_PATTERN } from '../packSchema';
import type { HomebrewFormIssues, RowField } from './shared';

type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

export const PIECE_KINDS = ['item', 'weapon', 'category', 'text'] as const;
export const WEAPON_RANGES = ['', 'melee', 'ranged'] as const;

export type PieceForm =
  | { kind: 'item'; item: string | null; quantity: string }
  | { kind: 'weapon'; weapon: WeaponClass; range: (typeof WEAPON_RANGES)[number]; quantity: string }
  | { kind: 'category'; category: EquipmentCategory }
  | { kind: 'text'; name: string };

type PieceKind = PieceForm['kind'];

// One piece is a plain option; two or more are a bundle taken together.
export interface OptionForm {
  pieces: PieceForm[];
}

// `id` null: a new choice, which gets the first free "equipment-N".
export interface ChoiceForm {
  id: string | null;
  options: OptionForm[];
}

export interface EquipmentForm {
  fixed: PieceForm[];
  choices: ChoiceForm[];
}

export const EQUIPMENT_ROWS_LIMIT = PACK_LIMITS.equipmentOptionsMax;
const GOLD_TIMES = { min: 1, max: 100 } as const;

export function blankPiece(kind: PieceKind): PieceForm {
  switch (kind) {
    case 'item':
      return { kind, item: null, quantity: '1' };
    case 'weapon':
      return { kind, weapon: 'simple', range: '', quantity: '1' };
    case 'category':
      return { kind, category: 'holy-symbol' };
    case 'text':
      return { kind, name: '' };
  }
}

export function blankOption(): OptionForm {
  return { pieces: [blankPiece('item')] };
}

export function blankChoice(): ChoiceForm {
  return { id: null, options: [blankOption(), blankOption()] };
}

function pieceFormOf(piece: EquipmentPiece): PieceForm {
  switch (piece.kind) {
    case 'item':
      return { kind: 'item', item: piece.item, quantity: String(piece.quantity) };
    case 'text':
      return { kind: 'text', name: piece.name };
    case 'category':
      return 'weapon' in piece
        ? { kind: 'weapon', weapon: piece.weapon, range: piece.range ?? '', quantity: String(piece.quantity) }
        : { kind: 'category', category: piece.category };
  }
}

const piecesOf = (option: EquipmentOption): EquipmentPiece[] => (option.kind === 'bundle' ? option.items : [option]);

// A bundle among the fixed pieces means the same as its pieces one by one, so they are shown that way.
export function equipmentFormFrom(equipment: ClassProgression['startingEquipment']): EquipmentForm {
  return {
    fixed: equipment.fixed.flatMap(piecesOf).map(pieceFormOf),
    choices: equipment.choices.map((choice) => ({
      id: choice.id,
      options: choice.options.map((option) => ({ pieces: piecesOf(option).map(pieceFormOf) })),
    })),
  };
}

export function equipmentFilled(form: EquipmentForm): boolean {
  return form.fixed.length > 0 || form.choices.length > 0;
}

export function fixedField(index: number, part: 'item' | 'quantity' | 'name'): RowField {
  return `gear.fixed.${String(index)}.${part}`;
}

export function choiceField(choice: number, option: number, piece: number, part: 'item' | 'quantity' | 'name'): RowField {
  return `gear.${String(choice)}.${String(option)}.${String(piece)}.${part}`;
}

export function equipmentFields(form: EquipmentForm): RowField[] {
  const parts = (piece: PieceForm): ('item' | 'quantity' | 'name')[] => {
    switch (piece.kind) {
      case 'item':
        return ['item', 'quantity'];
      case 'weapon':
        return ['quantity'];
      case 'category':
        return [];
      case 'text':
        return ['name'];
    }
  };
  return [
    ...form.fixed.flatMap((piece, index) => parts(piece).map((part) => fixedField(index, part))),
    ...form.choices.flatMap((choice, c) =>
      choice.options.flatMap((option, o) => option.pieces.flatMap((piece, p) => parts(piece).map((part) => choiceField(c, o, p, part)))),
    ),
  ];
}

type PieceResult = { ok: true; piece: EquipmentPiece } | { ok: false; issues: HomebrewFormIssues };

function parsePiece(piece: PieceForm, field: (part: 'item' | 'quantity' | 'name') => RowField): PieceResult {
  switch (piece.kind) {
    case 'item': {
      const quantity = parseNumberField(piece.quantity, ITEM_LIMITS.quantity);
      if (piece.item !== null && quantity.ok) {
        return { ok: true, piece: { kind: 'item', item: piece.item, quantity: quantity.value } };
      }
      const issues: HomebrewFormIssues = {};
      if (piece.item === null) {
        issues[field('item')] = { kind: 'noPick' };
      }
      if (!quantity.ok) {
        issues[field('quantity')] = quantity.issue;
      }
      return { ok: false, issues };
    }
    case 'weapon': {
      const quantity = parseNumberField(piece.quantity, ITEM_LIMITS.quantity);
      if (!quantity.ok) {
        return { ok: false, issues: { [field('quantity')]: quantity.issue } };
      }
      return {
        ok: true,
        piece: { kind: 'category', weapon: piece.weapon, ...(piece.range === '' ? {} : { range: piece.range }), quantity: quantity.value },
      };
    }
    case 'category':
      return { ok: true, piece: { kind: 'category', category: piece.category } };
    case 'text': {
      const name = plainLine(piece.name);
      const issue: FieldIssue | null =
        name === '' ? { kind: 'noText' } : name.length > PACK_LIMITS.nameMaxLength ? { kind: 'tooLong', max: PACK_LIMITS.nameMaxLength } : null;
      return issue === null ? { ok: true, piece: { kind: 'text', name } } : { ok: false, issues: { [field('name')]: issue } };
    }
  }
}

// Choice ids stay as they were; a new one gets the first "equipment-N" no other choice has, so they stay unique.
export function choiceIds(choices: readonly ChoiceForm[]): string[] {
  const used = new Set(choices.flatMap((choice) => (choice.id === null ? [] : [choice.id])));
  let next = 1;
  return choices.map((choice) => {
    if (choice.id !== null) {
      return choice.id;
    }
    while (used.has(`equipment-${String(next)}`)) {
      next += 1;
    }
    const id = `equipment-${String(next)}`;
    used.add(id);
    return id;
  });
}

export type EquipmentResult = { ok: true; equipment: ClassProgression['startingEquipment'] } | { ok: false; issues: HomebrewFormIssues };

// An option with one piece is that piece; with more, a bundle, so a bundle always holds two or more.
export function parseEquipmentForm(form: EquipmentForm): EquipmentResult {
  let issues: HomebrewFormIssues = {};
  const take = (result: PieceResult): EquipmentPiece[] => {
    if (result.ok) {
      return [result.piece];
    }
    issues = { ...issues, ...result.issues };
    return [];
  };
  const fixed = form.fixed.flatMap((piece, index) => take(parsePiece(piece, (part) => fixedField(index, part))));
  const ids = choiceIds(form.choices);
  const choices = form.choices
    .map((choice, c) => ({
      id: ids[c] ?? '',
      options: choice.options
        .map((option, o) => option.pieces.flatMap((piece, p) => take(parsePiece(piece, (part) => choiceField(c, o, p, part)))))
        .flatMap(([first, ...rest]): EquipmentOption[] => (first === undefined ? [] : [rest.length === 0 ? first : { kind: 'bundle', items: [first, ...rest] }])),
    }))
    .filter((choice) => choice.options.length > 0);
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, equipment: { fixed, choices } };
}

type GoldResult = { ok: true; gold: ClassProgression['startingGold'] } | { ok: false; issues: HomebrewFormIssues };

// No dice is no starting gold.
export function parseGold(diceText: string, timesText: string): GoldResult {
  const dice = diceText.trim();
  if (dice === '') {
    return { ok: true, gold: null };
  }
  const times = timesText.trim() === '' ? { ok: true as const, value: 1 } : parseNumberField(timesText, GOLD_TIMES);
  const issues: HomebrewFormIssues = {
    ...(DICE_PATTERN.test(dice) ? {} : { goldDice: { kind: 'dice' } }),
    ...(times.ok ? {} : { goldTimes: times.issue }),
  };
  return !times.ok || Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, gold: { dice, times: times.value } };
}

export function goldForm(gold: ClassProgression['startingGold']): { goldDice: string; goldTimes: string } {
  return gold === null ? { goldDice: '', goldTimes: '' } : { goldDice: gold.dice, goldTimes: String(gold.times) };
}
