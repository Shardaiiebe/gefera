import type { TFunction } from 'i18next';
import { slugName } from '@/characters/automationText';
import type { Character } from '@/domain/character';
import { SPELL_LEVELS, type Resource } from '@/domain/play';
import type { ActionLine } from '@/rules/derive';
import type { RegainField } from '@/domain/regainInput';
import {
  regainBlocker,
  type ConvertOption,
  type FromSlotRegain,
  type LineRegain,
  type RegainBlocker,
  type RegainOption,
  type RegainRefusal,
  type SlotsRegain,
} from '@/rules/regain';
import { resourceLeft } from '@/rules/resources';
import { slotLineOf, slotLineText } from '@/spells/spellView';
import type { SlotRef } from '@/rules/spellcasting';
import { upperFirst } from '@/library/libraryView';

// The resource a regain gives back or pays a slot with.
export function regainResourceKey(regain: LineRegain): string | null {
  return regain.kind === 'slots' ? (regain.price?.resource ?? null) : regain.resource;
}

export function regainResourceOf(regain: LineRegain, resources: readonly Resource[]): Resource | null {
  const key = regainResourceKey(regain);
  return resources.find((resource) => resource.id === key) ?? null;
}

// An unheld resource still gets a name for the line, from its key ("font-of-magic#sorcery-points").
export function regainResourceName(regain: LineRegain, resources: readonly Resource[], t: TFunction): string {
  const key = regainResourceKey(regain) ?? '';
  return regainResourceOf(regain, resources)?.name ?? slugName(key.slice(key.lastIndexOf('#') + 1), t);
}

// The highest level a slot regain gives before a roll: its cap, or its budget when that is lower.
export function highestLevel(regain: SlotsRegain): number {
  return Math.min(regain.maxLevel, regain.levels ?? regain.maxLevel);
}

function slotsParts(regain: SlotsRegain, name: string, t: TFunction): string[] {
  const pact = regain.of === 'pact';
  if (regain.all) {
    return [t(pact ? 'actionsTab.regain.allPact' : 'actionsTab.regain.allSpell')];
  }
  const amount =
    regain.levels === null
      ? t(pact ? 'actionsTab.regain.pactSlots' : 'actionsTab.regain.spellSlots', { count: regain.count ?? 1 })
      : t('actionsTab.regain.levels', { count: regain.levels });
  let cap: string[] = [];
  if (regain.rolled !== null) {
    cap = [t('actionsTab.regain.rolled', { die: regain.rolled })];
  } else if (regain.maxLevel < SPELL_LEVELS) {
    cap = [t('actionsTab.regain.maxLevel', { level: regain.maxLevel })];
  }
  const prices = regain.price?.perLevel.slice(0, regain.maxLevel) ?? [];
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  let price: string[] = [];
  if (prices.length > 0) {
    price = [low === high ? t('actionsTab.regain.price', { name, amount: low }) : t('actionsTab.regain.priceRange', { name, low, high })];
  }
  return [amount, ...cap, ...price, ...(regain.optional ? [t('actionsTab.regain.optional')] : [])];
}

// "Up to 3 slot levels · Level 5 at most", "1 spell slot · Level 5 at most · Sorcery points 2 to 7", "All pact
// slots", "Spell slot to Sorcery points", "Psionic Energy dice +1", and "After a short rest" or "When you roll
// initiative with none left" when it is used then.
export function regainParts(regain: LineRegain, resources: readonly Resource[], t: TFunction): string[] {
  const name = regainResourceName(regain, resources, t);
  let parts: string[];
  switch (regain.kind) {
    case 'slots':
      parts = slotsParts(regain, name, t);
      break;
    case 'resource':
      parts = [regain.amount === 'all' ? t('actionsTab.regain.resourceAll', { name }) : t('actionsTab.regain.resource', { name, amount: regain.amount })];
      break;
    case 'fromSlot':
      parts = [t(regain.of === 'pact' ? 'actionsTab.regain.fromPact' : 'actionsTab.regain.fromSpell', { name })];
      break;
  }
  const when = [
    ...(regain.afterShortRest ? [t('actionsTab.regain.afterShortRest')] : []),
    ...(regain.kind === 'resource' && regain.onInitiative ? [t('actionsTab.regain.onInitiative')] : []),
  ];
  return [...parts.map(upperFirst), ...when];
}

function nothingToRegainText(regain: LineRegain, t: TFunction): string {
  if (regain.kind !== 'slots') {
    return t('actionsTab.regain.blockers.nothingToRegain');
  }
  if (regain.of === 'pact') {
    return t('actionsTab.regain.blockers.noPactSpent');
  }
  const highest = highestLevel(regain);
  return regain.all || highest >= SPELL_LEVELS
    ? t('actionsTab.regain.blockers.noSpellSpent')
    : t('actionsTab.regain.blockers.noSpentUpTo', { level: highest });
}

// Why Use is off, under the line; nothing when the line's own count already shows it.
export function regainBlockerText(blocker: RegainBlocker, regain: LineRegain, resources: readonly Resource[], t: TFunction): string | null {
  switch (blocker) {
    case 'notEnough':
      return null;
    case 'nothingToRegain':
      return nothingToRegainText(regain, t);
    case 'noSlotLeft':
      return t(regain.kind === 'fromSlot' && regain.of === 'pact' ? 'actionsTab.regain.blockers.noPactLeft' : 'actionsTab.regain.blockers.noSpellLeft');
    case 'priceShort':
      return t('actionsTab.regain.blockers.priceShort', { name: regainResourceName(regain, resources, t) });
  }
}

export function regainRefusalText(reason: RegainRefusal, regain: LineRegain, resources: readonly Resource[], t: TFunction): string {
  switch (reason) {
    case 'notEnough':
      return t('resources.refusals.notEnough');
    case 'invalidAmount':
      return t('resources.refusals.invalidAmount');
    case 'nothingToRegain':
    case 'noSlotLeft':
    case 'priceShort':
      return regainBlockerText(reason, regain, resources, t) ?? '';
    case 'overLevels':
      return t('actionsTab.regain.refusals.overLevels', { count: regain.kind === 'slots' ? (regain.levels ?? 0) : 0 });
    case 'nothingPicked':
    case 'tooManySlots':
    case 'notSpent':
    case 'tooHigh':
      return t(`actionsTab.regain.refusals.${reason}`);
  }
}

// "Level 1 slot, 2 spent", with its price when the slot is bought: "Level 4 slot, 0 spent · 6 Sorcery points".
export function regainOptionText({ level, spent, price }: RegainOption, regain: SlotsRegain, resources: readonly Resource[], t: TFunction): string {
  const option = regain.of === 'pact' ? t('actionsTab.regain.dialog.pactOption', { level, spent }) : t('actionsTab.regain.dialog.slotOption', { level, spent });
  return price === null ? option : t('actionsTab.regain.dialog.priced', { option, amount: price, name: regainResourceName(regain, resources, t) });
}

export function convertOptionText({ level, left }: ConvertOption, regain: FromSlotRegain, t: TFunction): string {
  return regain.of === 'pact' ? t('actionsTab.regain.dialog.convertPact', { level, left }) : t('actionsTab.regain.dialog.convertOption', { level, left });
}

export function regainFieldLabel({ level, spent }: RegainField, regain: SlotsRegain, t: TFunction): string {
  return regain.of === 'pact' ? t('actionsTab.regain.dialog.budgetPact', { spent }) : t('actionsTab.regain.dialog.budgetField', { level, spent });
}

// A budget of slot levels, or more than one slot, gets a number field per level; one slot gets a pick.
export function regainsByField(regain: SlotsRegain): boolean {
  return regain.levels !== null || (regain.count ?? 1) > 1;
}

// "2 of 3 slot levels picked."
export function pickedText(picked: number, regain: SlotsRegain, t: TFunction): string {
  return regain.levels === null
    ? t('actionsTab.regain.dialog.pickedSlots', { picked, count: regain.count ?? 1 })
    : t('actionsTab.regain.dialog.pickedLevels', { picked, count: regain.levels });
}

const SLOT_REFS: readonly SlotRef[] = [...Array.from({ length: SPELL_LEVELS }, (_, index) => index + 1), 'pact'];

// What a regain or a line's Use changed, for the status line: the slot lines, then the resources.
export function regainApplied(before: Character, after: Character, t: TFunction): string[] {
  const slots = SLOT_REFS.flatMap((ref) => {
    const was = slotLineOf(before, ref);
    const now = slotLineOf(after, ref);
    return was.left === now.left && was.extra === now.extra ? [] : [t('actionsTab.regain.slotApplied', { line: slotLineText(now, t) })];
  });
  const resources = after.resources.flatMap((resource) => {
    const was = before.resources.find((each) => each.id === resource.id);
    return was === undefined || was.used === resource.used
      ? []
      : [t('resources.applied', { name: resource.name, left: resourceLeft(resource), max: resource.max })];
  });
  return [...slots, ...resources];
}

// What an initiative roll gives back of each resource with none left, by the first held line that gives it, also while
// its `when` fails.
export function initiativeResources(actions: readonly ActionLine[]): ReadonlyMap<string, number | 'all'> {
  return new Map(
    actions
      .flatMap(({ regain, unheld }) => (regain?.kind === 'resource' && regain.onInitiative && !unheld ? [regain] : []))
      .reverse()
      .map(({ resource, amount }) => [resource, amount]),
  );
}

export function afterShortRestResources(actions: readonly ActionLine[]): ReadonlySet<string> {
  return new Set(actions.flatMap(({ regain, costs }) => (regain?.afterShortRest === true ? costs.map(({ resource }) => resource) : [])));
}

// The offers still open after the first of `offered` was used or declined, for the character as it is now.
export function nextOffers(character: Character, offered: readonly ActionLine[]): ActionLine[] {
  return shortRestOffers(character, offered.slice(1));
}

// The lines a short rest that just ended offers: held, used after a short rest, usable now, with a use left and
// something to regain.
export function shortRestOffers(character: Character, actions: readonly ActionLine[]): ActionLine[] {
  return actions.filter(
    ({ regain, unheld, needs, offIn, costs }) =>
      regain !== null && regain.afterShortRest && !unheld && needs === null && offIn === null && regainBlocker(character, costs, regain) === null,
  );
}
