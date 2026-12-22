import type { TFunction } from 'i18next';
import type { Character } from '@/domain/character';
import { CREATURE_ACTION_TIMINGS, type CreatureAction, type CreatureAttack, type CreatureFilter } from '@/domain/creature';
import type { Resource } from '@/domain/play';
import { advantageLines } from '@/characters/advantageText';
import { sourceName } from '@/characters/automationText';
import { companionsNotReadyText } from '@/companions/companionView';
import { creatureAttackRequest } from '@/dice/sheetRollText';
import type { LiveValue } from '@/hooks/liveValueState';
import { attackDamageText, usesText } from '@/library/creatureView';
import type { LibraryEntry } from '@/domain/pack';
import type { DamageType } from '@/domain/creature';
import { attackPlan, attackTarget, type AttackRollRequest } from '@/rules/attackRolls';
import type { Attack } from '@/rules/attacks';
import type { BringUpBlock } from '@/rules/bringUp';
import { fittingCreatures } from '@/rules/creatureFilter';
import { plainNumber } from '@/rules/creatureNumbers';
import { formAttackRoll } from '@/rules/creatureRolls';
import type { ActionLine, DerivedState, LineBringsUp, LineHeal, Sheet, StateStop } from '@/rules/derive';
import { formFilter, type FormView } from '@/rules/form';
import { formatBonus } from '@/rules/format';
import { lineHealDice } from '@/rules/lineHeal';
import type { LineRegain } from '@/rules/regain';
import { resourceLeft } from '@/rules/resources';
import { slotsFrom } from '@/rules/spellcasting';
import type { SpellLine } from '@/rules/spellLine';
import { spellLineParts } from '@/spells/spellLineText';
import { damageTypesOf } from '@/spells/spellVisual';
import { damageAmountText, damageText, withModifier } from './damageText';
import { regainParts, regainResourceOf } from './regainView';

export const ACTION_GROUPS = ['action', 'bonus', 'reaction', 'longer', 'other'] as const;

type LineStop = StateStop | { kind: 'offIn'; state: string };

export type ActionGroupKind = (typeof ACTION_GROUPS)[number];

export interface ActionRow {
  key: string;
  name: string;
  // Each part wraps on its own, joined by " · ".
  details: string[];
  // What Use spends, every resource at once.
  costs: { resource: Resource; amount: number }[];
  unlimited: boolean;
  // A resource Use would spend isn't held, so there is no Use.
  unheld: boolean;
  // The state Use starts, whether the character is in it now, the options Use asks for and how long it lasts. `form`:
  // the creatures Use offers for a form, at the level they are read at; `formName` the creature of the form held.
  starts: {
    id: string;
    name: string;
    active: boolean;
    pick: DerivedState['pick'];
    lasts: string | null;
    form: { creatures: CreatureFilter; level: number } | null;
    formName: string | null;
  } | null;
  // Why there is no Use now: the line's or its state's `when` fails, the line is off in a state that holds, or one of
  // the state's ends holds.
  blocked: LineStop | null;
  // What Use gives back, with the resource it gives back or pays a slot with.
  regain: { line: LineRegain; resource: Resource | null } | null;
  // The lowest level of the spell slot Use spends.
  slot: number | null;
  // The companion Use brings up.
  bringsUp: LineBringsUp | null;
  // The hit points Use gives the holder.
  heal: LineHeal | null;
  // The attack an attack line rolls.
  attack?: Attack;
  // The attack of the form's creature a form's attack line rolls.
  creatureAttack?: CreatureAttack;
  // The held spell Cast casts, with the resource of the free cast it is cast from.
  cast: { spellId: string; resource: string | null } | null;
  // The held spell a spell row is for, with its level.
  spell?: { id: string; level: number };
  // A spell row's free uses on the tab, and whether only they cast the spell.
  free?: { uses: FreeUse[]; only: boolean };
}

// A free use of a spell, with the name of what grants it.
export interface FreeUse {
  resource: Resource;
  from: string;
}

export interface ActionGroup {
  kind: ActionGroupKind;
  rows: ActionRow[];
  // Muted lines that follow the row keyed `after`: the advantages on attacks, after the last attack.
  notes: { after: string; lines: string[] } | null;
}

function noUse(): Pick<ActionRow, 'costs' | 'unlimited' | 'unheld' | 'starts' | 'blocked' | 'regain' | 'slot' | 'bringsUp' | 'heal' | 'cast'> {
  return { costs: [], unlimited: false, unheld: false, starts: null, blocked: null, regain: null, slot: null, bringsUp: null, heal: null, cast: null };
}

const attackKey = (index: number) => `attack:${String(index)}`;

// A weapon attack row's details line: "Attack +5", the damage with its types, the range or reach, then the rest as
// plain text. Without damage there is no badge.
export interface AttackDetails {
  toHit: string;
  damage: { amount: string; types: DamageType[]; typeText: string } | null;
  distances: { kind: 'range' | 'reach'; text: string }[];
  rest: string[];
}

function attackRest({ source, magical, proficient }: Attack, t: TFunction): string[] {
  return [
    ...(magical ? [t('actionsTab.magical')] : []),
    ...(source.kind === 'natural' ? [t('automation.from', { source: source.from })] : []),
    ...(proficient ? [] : [t('actionsTab.notProficient')]),
  ];
}

export function attackDetails(attack: Attack, t: TFunction): AttackDetails {
  const { damage, range, reach } = attack;
  return {
    toHit: t('spells.details.attack', { bonus: formatBonus(attack.toHit) }),
    damage: damage === null ? null : { amount: damageAmountText(damage, t), types: damageTypesOf(damage.type), typeText: damage.type },
    distances: [
      ...(range === null ? [] : [{ kind: 'range' as const, text: t('actionsTab.range', { normal: range.normal, long: range.long }) }]),
      ...(reach === null ? [] : [{ kind: 'reach' as const, text: t('actionsTab.reach', { feet: reach }) }]),
    ],
    rest: attackRest(attack, t),
  };
}

function attackRow(attack: Attack, index: number, t: TFunction): ActionRow {
  const { source } = attack;
  const name = source.kind === 'unarmed' ? t('actionsTab.unarmed') : source.name;
  return {
    key: attackKey(index),
    name: attack.mode === 'thrown' ? t('actionsTab.thrown', { name }) : name,
    details: [
      t('actionsTab.toHit', { bonus: formatBonus(attack.toHit) }),
      ...(attack.damage === null ? [] : [damageText(attack.damage, t)]),
      ...(attack.range === null ? [] : [t('actionsTab.range', { normal: attack.range.normal, long: attack.range.long })]),
      ...(attack.reach === null ? [] : [t('actionsTab.reach', { feet: attack.reach })]),
      ...attackRest(attack, t),
    ],
    ...noUse(),
    attack,
  };
}

export type ActionForm = Pick<FormView, 'name' | 'numbers'>;

const TIMING_GROUPS = { action: 'action', bonusAction: 'bonus', reaction: 'reaction' } as const satisfies Record<
  (typeof CREATURE_ACTION_TIMINGS)[number],
  ActionGroupKind
>;

function rangeText({ range, reach }: Pick<CreatureAttack, 'range' | 'reach'>, t: TFunction): string[] {
  if (reach !== null) {
    return [t('actionsTab.reach', { feet: reach })];
  }
  if (range === null) {
    return [];
  }
  return [range.long === null ? t('actionsTab.rangeNormal', { normal: range.normal }) : t('actionsTab.range', { normal: range.normal, long: range.long })];
}

// "Bite" with "+4 to hit · 2d4 + 2 piercing · Reach 5 ft", then "Magical", the prose and the uses when it has them.
function formAttackRow(attack: CreatureAttack, index: number, magical: boolean, t: TFunction): ActionRow {
  const damage = attackDamageText(attack, t);
  return {
    key: `formAttack:${String(index)}`,
    name: attack.name,
    details: [
      t('actionsTab.toHit', { bonus: formatBonus(plainNumber(attack.toHit)) }),
      ...(damage === '' ? [] : [damage]),
      ...rangeText(attack, t),
      ...(magical ? [t('actionsTab.magical')] : []),
      ...(attack.text === null ? [] : [attack.text]),
      ...(attack.uses === null ? [] : [usesText(attack.uses, t)]),
    ],
    ...noUse(),
    creatureAttack: attack,
  };
}

// A line stands in place of the attacks when the creature can't attack, and before them when it attacks only as a
// reaction, as on a companion page.
function formAttackRows(numbers: ActionForm['numbers'], t: TFunction): ActionRow[] {
  const { attacks } = numbers.creature;
  if (attacks.length === 0) {
    return [];
  }
  const line = (name: string): ActionRow => ({ key: 'formAttacks', name, details: [], ...noUse() });
  if (numbers.attacksHidden) {
    return [line(t('companions.rules.noAttacks'))];
  }
  const rows = attacks.map((attack, index) => formAttackRow(attack, index, numbers.magicalAttacks, t));
  return numbers.reactionAttackOnly ? [line(t('companions.rules.reactionAttack')), ...rows] : rows;
}

function formActionRow(action: CreatureAction, index: number, t: TFunction): ActionRow {
  return {
    key: `formAction:${String(index)}`,
    name: action.name,
    details: [action.text, ...(action.uses === null ? [] : [usesText(action.uses, t)])],
    ...noUse(),
  };
}

// "Fire Bolt" with "+7 to hit · 2d10 fire", "Fireball" with "DC 15 Dex · 8d6 fire · half on save · +1d6 per slot level".
function spellRow({ id, name, level, line, growth }: SpellLine, t: TFunction): ActionRow {
  return {
    key: `spell:${id}`,
    name,
    details: line === null ? [] : spellLineParts(line, t, { growth }),
    ...noUse(),
    cast: { spellId: id, resource: null },
    spell: { id, level },
  };
}

// A free cast's line spends its spell's free-cast resource.
function freeCastOf(line: Pick<ActionLine, 'costs'>, spells: Sheet['spells']): ActionRow['cast'] {
  const [cost] = line.costs;
  const spell = line.costs.length === 1 ? spells.find((held) => held.freeCasts.some((cast) => cast.resource === cost?.resource)) : undefined;
  return spell === undefined || cost === undefined ? null : { spellId: spell.id, resource: cost.resource };
}

// "Hit points regained: 1d10 + 5", "Hit points regained: 1d8 per slot level", and at a spent slot of 3rd level "Hit
// points regained: 3d8".
export function healText(heal: LineHeal, slotLevel: number | null, t: TFunction): string {
  const dice = lineHealDice(heal, slotLevel) ?? heal.dice;
  const grown = heal.perSlotLevel && slotLevel === null ? t('actionsTab.heal.perSlotLevel', { dice }) : dice;
  return t('actionsTab.heal.part', { amount: withModifier(grown, heal.flat, t) });
}

function blockedText(blocked: LineStop, t: TFunction): string {
  switch (blocked.kind) {
    case 'needs':
      return t(`actionsTab.needs.${blocked.when}`);
    case 'offIn':
      return t('actionsTab.offIn', { state: blocked.state });
    case 'ended':
      return t(`actionsTab.endedBy.${blocked.by}`);
  }
}

function castingParts(casting: { attack: number; dc: number }, t: TFunction): string[] {
  return [t('actionsTab.toHit', { bonus: formatBonus(casting.attack) }), t('actionsTab.saveDc', { dc: casting.dc })];
}

function featureRow(
  line: ActionLine,
  index: number,
  sheet: Pick<Sheet, 'states' | 'creatureRules'>,
  resources: readonly Resource[],
  form: ActionForm | null,
  t: TFunction,
): ActionRow {
  const costs = line.costs.flatMap(({ resource, amount }) => {
    const found = resources.find((candidate) => candidate.id === resource);
    return found === undefined ? [] : [{ resource: found, amount }];
  });
  const parts =
    line.castingAbility === null
      ? line.notes.map((note) => t('automation.features.note', { label: note.label, value: note.value }))
      : [sourceName(line.source, t), ...(line.spellLine === null ? [] : spellLineParts(line.spellLine, t, { growth: [] }))];
  const { regain } = line;
  const state = sheet.states.find((candidate) => candidate.id === line.starts);
  const held = costs.length === line.costs.length;
  const stateStop = state === undefined || state.active ? null : state.stop;
  const blocked: LineStop | null =
    line.needs !== null ? { kind: 'needs', when: line.needs } : line.offIn !== null ? { kind: 'offIn', state: line.offIn } : stateStop;
  return {
    key: `feature:${String(index)}`,
    name: line.name,
    details: [
      ...parts,
      ...(regain === null ? [] : regainParts(regain, resources, t)),
      ...(line.heal === null ? [] : [healText(line.heal, null, t)]),
      ...(line.slot === null ? [] : [t('actionsTab.slot.part', { level: line.slot })]),
      ...(blocked === null ? [] : [blockedText(blocked, t)]),
    ],
    costs: held ? costs : [],
    unlimited: line.unlimited,
    unheld: line.unheld || !held,
    starts:
      state === undefined
        ? null
        : {
            id: state.id,
            name: state.name,
            active: state.active,
            pick: state.pick,
            lasts: state.lasts,
            form:
              state.form === null
                ? null
                : { creatures: formFilter({ id: state.id, form: state.form }, line, sheet.creatureRules), level: state.form.level },
            formName: state.active && state.form !== null ? (form?.name ?? null) : null,
          },
    blocked,
    regain: regain === null ? null : { line: regain, resource: regainResourceOf(regain, resources) },
    slot: line.slot,
    bringsUp: line.bringsUp,
    heal: line.heal,
    cast: null,
  };
}

// "Active", then the option or creature picked when the state started and how long it lasts: "Active · Archer · 10
// minutes", "Active · Wolf · 1 hour".
export function activeParts({ pick, lasts, formName }: Pick<NonNullable<ActionRow['starts']>, 'pick' | 'lasts' | 'formName'>, t: TFunction): string[] {
  const picked = pick?.options.find((option) => option.slug === pick.picked);
  return [
    t('actionsTab.active'),
    ...(picked === undefined ? [] : [picked.name]),
    ...(formName === null ? [] : [formName]),
    ...(lasts === null ? [] : [lasts]),
  ];
}

// Change shows while the state holds, when its pick may change at this level.
export function canChangePick({ active, pick }: NonNullable<ActionRow['starts']>): boolean {
  return active && pick !== null && pick.change && pick.options.length > 0;
}

// Use spends the costs and the slot, starts the state, brings the companion up or gives back, unless something blocks
// it; End shows on an active state whatever its costs. A line used after a short rest or on initiative has no Use of
// its own: the rest or the roll gives it.
export function usable({
  costs,
  unheld,
  starts,
  blocked,
  regain,
  slot,
  bringsUp,
}: Pick<ActionRow, 'costs' | 'unheld' | 'starts' | 'blocked' | 'regain' | 'slot' | 'bringsUp'>): boolean {
  if (starts?.active === true) {
    return true;
  }
  if (regain !== null) {
    return blocked === null && !unheld && !regain.line.afterShortRest && !(regain.line.kind === 'resource' && regain.line.onInitiative);
  }
  return blocked === null && (costs.length > 0 || ((starts !== null || slot !== null || bringsUp !== null) && !unheld));
}

export function lineRefusalText(reason: 'notEnough' | 'invalidAmount' | 'noSlotLeft', t: TFunction): string {
  return reason === 'noSlotLeft' ? t('spells.castDialog.refusals.noSlotLeft') : t(`resources.refusals.${reason}`);
}

// Why a line that spends a slot is off: none of its level or higher is left, pact slots included.
export function noSlotText({ slot }: Pick<ActionRow, 'slot'>, character: Character, t: TFunction): string | null {
  if (slot === null || slotsFrom(character, slot).length > 0) {
    return null;
  }
  return slot === 1 ? t('actionsTab.slot.noneLeft') : t('actionsTab.slot.noneFrom', { level: slot });
}

// Why a line that brings a companion up is off: the character lacks its spell, or holds nothing that grants it.
export function noBringUpText(block: BringUpBlock | null, t: TFunction): string | null {
  if (block === null) {
    return null;
  }
  return block.kind === 'needsSpell' ? t('actionsTab.bringUp.needsSpell', { name: block.name }) : t('actionsTab.bringUp.nothing');
}

// Why a line that brings a companion up is off while the companions load or after they failed to load.
export function companionsWaitText({ bringsUp }: Pick<ActionRow, 'bringsUp'>, companions: LiveValue<unknown>['status'], t: TFunction): string | null {
  return bringsUp === null ? null : companionsNotReadyText(companions, t);
}

// Why a line that starts a form is off: no creature in the library fits it. A form that holds has End instead.
export function noFormText({ starts }: Pick<ActionRow, 'starts'>, entries: readonly LibraryEntry[], t: TFunction): string | null {
  const form = starts === null || starts.active ? null : starts.form;
  return form === null || fittingCreatures(entries, form.creatures, form.level).length > 0 ? null : t('forms.noneFits');
}

// A form's attack rolls with the creature's numbers and the character's features.
export function formAttackRequest(attack: CreatureAttack, sheet: Pick<Sheet, 'criticalRange' | 'criticalDice'>, t: TFunction): AttackRollRequest {
  const roll = formAttackRoll(attack, attackDamageText(attack, t), sheet);
  return { ...creatureAttackRequest(attack.name, roll.plan, t), ...roll };
}

export function attackOf({ attack, blocked }: Pick<ActionRow, 'attack' | 'blocked'>): Attack | null {
  return blocked === null ? (attack ?? null) : null;
}

export function attackRequest(attack: Attack, name: string, sheet: Pick<Sheet, 'criticalRange' | 'criticalDice'>, t: TFunction): AttackRollRequest {
  const plan = attackPlan(attack, sheet.criticalDice);
  const bonus = formatBonus(plan.toHit);
  return {
    name,
    title:
      attack.mode === 'thrown' && attack.source.kind !== 'unarmed'
        ? t('rolls.attack.titleThrown', { name: attack.source.name, bonus })
        : t('rolls.attack.title', { name, bonus }),
    plan,
    target: attackTarget(attack),
    criticalRange: sheet.criticalRange,
  };
}

export interface LeftCount {
  id: string;
  // Null for the only resource; each resource by name when Use spends more than one.
  name: string | null;
  left: number;
  max: number;
}

// A line that spends nothing shows the resource its regain gives back or pays a slot with.
export function leftCounts({ costs, regain }: Pick<ActionRow, 'costs' | 'regain'>): LeftCount[] {
  const shown = costs.length === 0 && regain !== null && regain.resource !== null ? [{ resource: regain.resource }] : costs;
  return shown.map(({ resource }) => ({
    id: resource.id,
    name: shown.length === 1 ? null : resource.name,
    left: resourceLeft(resource),
    max: resource.max,
  }));
}

function groupOf(line: Pick<ActionLine, 'type'>): ActionGroupKind {
  return line.type === 'free' ? 'other' : line.type;
}

// A spell cast in minutes or hours goes under Longer; a feature's free action stays under Other.
function spellGroupOf(line: Pick<SpellLine, 'type'>): ActionGroupKind {
  return line.type === 'free' ? 'longer' : line.type;
}

// The tab's spell rows by level, then name: the spells that can be cast now, and each spell only a free use casts, every
// one with its free uses. Cast starts on the first free use left.
function tabSpellRows(sheet: Pick<Sheet, 'spellLines' | 'actions' | 'spells'>, resources: readonly Resource[], t: TFunction): { type: SpellLine['type']; level: number; row: ActionRow }[] {
  const withFree = (row: ActionRow, spellId: string, only: boolean): ActionRow => {
    const uses = (sheet.spells.find((held) => held.id === spellId)?.freeCasts ?? []).flatMap((cast) => {
      const resource = resources.find((candidate) => candidate.id === cast.resource);
      return resource === undefined ? [] : [{ resource, from: cast.source.name }];
    });
    const use = uses.find(({ resource }) => resourceLeft(resource) > 0) ?? (only ? uses[0] : undefined);
    return { ...row, cast: { spellId, resource: use?.resource.id ?? null }, free: { uses, only } };
  };
  const rows = sheet.spellLines.map((line) => ({ type: line.type, level: line.level, row: withFree(spellRow(line, t), line.id, false) }));
  for (const line of sheet.actions) {
    const spell = sheet.spells.find((held) => held.id === freeCastOf(line, sheet.spells)?.spellId);
    if (spell !== undefined && !rows.some(({ row }) => row.spell?.id === spell.id)) {
      const draft: ActionRow = {
        key: `spell:${spell.id}`,
        name: spell.name,
        details: line.spellLine === null ? [] : spellLineParts(line.spellLine, t, { growth: [] }),
        ...noUse(),
        spell: { id: spell.id, level: spell.level },
      };
      const row = withFree(draft, spell.id, true);
      const castLevel = spell.freeCasts.find((cast) => cast.resource === row.cast?.resource)?.castLevel ?? spell.level;
      rows.push({ type: line.type, level: spell.level, row: { ...row, spell: { id: spell.id, level: castLevel } } });
    }
  }
  return rows.sort((a, b) => a.level - b.level || a.row.name.localeCompare(b.row.name, 'en'));
}

// Per group: attacks, then spellcasting and the spells that can be cast now, cantrips first, then features in the
// sheet's order (design 4.5). Notes such as the attacks per action close the Other group. In a form the creature's attacks and actions take the
// place of the character's attacks, and the spellcasting, spell and free cast lines show only when its rules let it cast.
// The attacks per action are the larger of the character's and the form's, as Extra Attack features don't add together.
// The tab has no spellcasting lines, and a spell's free casts show in its spell row instead of lines of their own.
function groupsFor(view: 'tab' | 'print', sheet: Sheet, resources: readonly Resource[], t: TFunction, form: ActionForm | null): ActionGroup[] {
  const rows: Record<ActionGroupKind, ActionRow[]> = { action: [], bonus: [], reaction: [], longer: [], other: [] };
  const casting = form === null || form.numbers.canCast;
  const attackRows = form === null ? sheet.attacks.map((attack, index) => attackRow(attack, index, t)) : formAttackRows(form.numbers, t);
  rows.action.push(...attackRows);
  form?.numbers.creature.actions.forEach((action, index) => {
    rows[TIMING_GROUPS[action.timing]].push(formActionRow(action, index, t));
  });
  if (casting && view === 'print') {
    rows.action.push(
      ...sheet.spellcasting.map((line, index) => ({
        key: `spells:${String(index)}`,
        name: t('actionsTab.spells', { name: line.name }),
        details: castingParts(line, t),
        ...noUse(),
      })),
    );
    for (const line of sheet.spellLines) {
      rows[spellGroupOf(line)].push(spellRow(line, t));
    }
  }
  if (casting && view === 'tab') {
    for (const { type, row } of tabSpellRows(sheet, resources, t)) {
      rows[spellGroupOf({ type })].push(row);
    }
  }
  sheet.actions.forEach((line, index) => {
    if (freeCastOf(line, sheet.spells) === null || (casting && view === 'print')) {
      rows[groupOf(line)].push(featureRow(line, index, sheet, resources, form, t));
    }
  });
  const attacksPerAction = Math.max(sheet.attacksPerAction, form?.numbers.attacksPerAction ?? 1);
  if (attacksPerAction > 1) {
    rows.other.push({
      key: 'attacksPerAction',
      name: t('actionsTab.attacksPerAction', { count: attacksPerAction }),
      details: [],
      ...noUse(),
    });
  }
  const attackLines = advantageLines(
    sheet.advantages.filter((marker) => marker.on === 'attack'),
    t,
  );
  const lastAttack = attackRows.findLast((row) => row.attack !== undefined || row.creatureAttack !== undefined);
  const notes = attackLines.length === 0 || lastAttack === undefined ? null : { after: lastAttack.key, lines: attackLines };
  return ACTION_GROUPS.map((kind) => ({ kind, rows: rows[kind], notes: kind === 'action' ? notes : null }));
}

// The groups the print and the rules read.
export function actionGroups(sheet: Sheet, resources: readonly Resource[], t: TFunction, form: ActionForm | null = null): ActionGroup[] {
  return groupsFor('print', sheet, resources, t, form);
}

export function tabActionGroups(sheet: Sheet, resources: readonly Resource[], t: TFunction, form: ActionForm | null = null): ActionGroup[] {
  return groupsFor('tab', sheet, resources, t, form);
}

// The groups the tab shows: Longer than a turn only when it has spells, the others always.
export function shownGroups(groups: readonly ActionGroup[]): ActionGroup[] {
  return groups.filter((group) => group.kind !== 'longer' || group.rows.length > 0);
}

// What a group lists in order: its rows, then the spells that use a slot folded into one item. Cantrips stay rows of
// their own.
type ActionItem = { kind: 'row'; row: ActionRow } | { kind: 'slotSpells'; rows: ActionRow[] };

export function actionItems(rows: readonly ActionRow[]): ActionItem[] {
  const usesSlot = (row: ActionRow) => row.spell !== undefined && row.spell.level > 0;
  const folded = rows.filter(usesSlot);
  const items = rows.filter((row) => !usesSlot(row)).map((row): ActionItem => ({ kind: 'row', row }));
  return folded.length === 0 ? items : [...items, { kind: 'slotSpells', rows: folded }];
}

// A spell row's free uses: "1 free left", or each by what grants it when there is more than one.
export function freeParts({ uses }: NonNullable<ActionRow['free']>, t: TFunction): string[] {
  const [first] = uses;
  if (uses.length === 1 && first !== undefined) {
    return [t('actionsTab.freeLeft', { count: resourceLeft(first.resource) })];
  }
  return uses.map(({ resource, from }) => t('actionsTab.freeLeftFrom', { name: from, count: resourceLeft(resource) }));
}

// Why Cast is off on a spell only a free use casts: none is left.
export function noFreeText({ free }: Pick<ActionRow, 'free'>, t: TFunction): string | null {
  const first = free?.uses[0];
  if (free === undefined || !free.only || first === undefined || free.uses.some(({ resource }) => resourceLeft(resource) > 0)) {
    return null;
  }
  return t('spells.castDialog.noneLeft', { name: first.resource.name });
}

type PrintGroupKind = Exclude<ActionGroupKind, 'longer'>;

// The print lists only the spells with a line, and those cast in minutes or hours under Other with the free actions.
export function printActionGroups(groups: readonly ActionGroup[]): { kind: PrintGroupKind; rows: ActionRow[] }[] {
  const lined = (group: ActionGroup | undefined) => (group?.rows ?? []).filter((row) => row.spell === undefined || row.details.length > 0);
  const longer = groups.find((group) => group.kind === 'longer');
  return groups.flatMap((group) => {
    if (group.kind === 'longer') {
      return [];
    }
    return [{ kind: group.kind, rows: group.kind === 'other' ? [...lined(longer), ...lined(group)] : lined(group) }];
  });
}
