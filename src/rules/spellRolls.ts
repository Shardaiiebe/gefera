import { diceText, type RolledPart, type RollLabel, type RollOutcome, type RollPart } from './dice';
import { criticalAfter } from './rollPlans';
import type { SpellDamagePart } from './spellDamage';
import type { SpellCountNoun, SpellHealAt, SpellLineAt } from './spellLine';

type RollCopy = NonNullable<Extract<RollLabel, { kind: 'attack' }>['copy']>;
type RollCount = NonNullable<Extract<RollLabel, { kind: 'damage' }>['count']>;

export interface SpellRoll {
  label: RollLabel;
  parts: RollPart[];
}

export const SPELL_SECTION_KINDS = ['instead', 'hit', 'another', 'save', 'heal'] as const;
export type SpellSectionKind = (typeof SPELL_SECTION_KINDS)[number];

// `doubles`: a critical doubles its dice, which only the damage on the hit does (instead and hit damage of an attack).
export interface SpellSection {
  kind: SpellSectionKind;
  roll: SpellRoll;
  doubles: boolean;
  half: boolean;
}

// With beams or rays each attack has its own damage; one attack's damage is the hit section.
export interface SpellAttack {
  label: RollLabel;
  toHit: number;
  damage: SpellRoll | null;
}

// Darts without an attack: one copy's damage, rolled once for all of them or once for each.
export interface SpellCopies {
  noun: SpellCountNoun;
  amount: number;
  roll: SpellRoll;
  half: boolean;
}

// What the dialog's own Roll rolls: the spell attack, the darts, or the first section with dice.
export type SpellMain =
  | { kind: 'attack'; attacks: SpellAttack[] }
  | { kind: 'copies'; copies: SpellCopies }
  | { kind: 'section'; section: SpellSection };

// `rider`: the spell lands with a weapon hit and has no attack of its own. `heals` restore a number without dice
// (Supreme Healing) or raise the maximum (aid), shown as text.
export interface SpellPlan {
  main: SpellMain | null;
  rider: boolean;
  sections: SpellSection[];
  bonusToOne: { bonus: number; noun: SpellCountNoun } | null;
  heals: SpellHealAt[];
}

// null for a die the app does not roll (a d3).
function rollPart(dice: string | null, modifier: number, type: string | null): RollPart | null {
  if (dice === null) {
    return { spec: { dice: [], modifier, mode: 'none' }, type };
  }
  const parsed = diceText(dice);
  return parsed === null ? null : { spec: { dice: parsed.dice, modifier: modifier + parsed.flat, mode: 'none' }, type };
}

// None when one of them cannot be rolled, so the dialog shows the line's text instead of a wrong number.
function damageParts(parts: readonly SpellDamagePart[]): RollPart[] {
  const rolled = parts.map((part) => rollPart(part.dice, part.modifier, part.type));
  return rolled.every((part) => part !== null) ? rolled : [];
}

export function rollsDice(parts: readonly RollPart[]): boolean {
  return parts.some((part) => part.spec.dice.length > 0);
}

type DamageKind = Exclude<SpellSectionKind, 'heal'>;

const DAMAGE_KINDS = ['instead', 'hit', 'another', 'save'] as const satisfies readonly DamageKind[];

export function lineDamage(line: SpellLineAt, kind: DamageKind): readonly SpellDamagePart[] {
  switch (kind) {
    case 'instead':
      return line.insteadDamage;
    case 'hit':
      return line.hitDamage;
    case 'another':
      return line.anotherDamage;
    case 'save':
      return line.saveDamage;
  }
}

function damageGroups(line: SpellLineAt): { kind: DamageKind; parts: readonly SpellDamagePart[] }[] {
  return DAMAGE_KINDS.map((kind) => ({ kind, parts: lineDamage(line, kind) })).filter((group) => group.parts.length > 0);
}

// The beams, darts or rays go with the hit damage, or with the save's when the spell only has that (as the line reads).
function copiesWithSave(line: SpellLineAt): boolean {
  return line.hitDamage.length === 0 && line.insteadDamage.length === 0 && line.saveDamage.length > 0;
}

// What a spell's line at the level it is cast at rolls. A damage label names its part only when the line deals damage
// in more than one way ("Ice Knife damage · Save").
export function spellPlan(name: string, line: SpellLineAt): SpellPlan {
  const groups = damageGroups(line);
  const named = groups.length > 1;
  const damageLabel = (kind: DamageKind | null, copy: RollCopy | null, count: RollCount | null = null): RollLabel => ({
    kind: 'damage',
    name,
    copy,
    count,
    part: named ? kind : null,
  });
  const withAttack = line.attack !== null;
  const copiesOf = line.count !== null && line.count.amount > 1 ? line.count : null;
  const copiesKind: DamageKind = copiesWithSave(line) ? 'save' : 'hit';
  const half = line.save?.half === true;
  const hitParts = damageParts(line.hitDamage);
  const beamsDamage = copiesOf !== null && line.attack?.kind === 'spell' && hitParts.length > 0;
  let main: SpellMain | null = null;
  const sections: SpellSection[] = [];
  if (line.attack?.kind === 'spell') {
    const { toHit } = line.attack;
    const each = copiesOf === null ? [null] : Array.from({ length: copiesOf.amount }, (_, index) => ({ noun: copiesOf.noun, index: index + 1 }));
    main = {
      kind: 'attack',
      attacks: each.map((copy) => ({
        label: { kind: 'attack', name, copy },
        toHit,
        damage: copy === null || !beamsDamage ? null : { label: damageLabel('hit', copy), parts: hitParts },
      })),
    };
  }
  const copies: SpellCopies | null =
    copiesOf === null || withAttack
      ? null
      : { noun: copiesOf.noun, amount: copiesOf.amount, roll: { label: damageLabel(copiesKind, null, copiesOf), parts: damageParts(lineDamage(line, copiesKind)) }, half: copiesKind === 'save' && half };
  const dartsMain = copies !== null && rollsDice(copies.roll.parts);
  if (copies !== null && dartsMain) {
    main = { kind: 'copies', copies };
  }
  for (const group of groups) {
    if ((beamsDamage && group.kind === 'hit') || (dartsMain && group.kind === copiesKind)) {
      continue;
    }
    sections.push({
      kind: group.kind,
      roll: { label: damageLabel(group.kind, null), parts: damageParts(group.parts) },
      doubles: withAttack && (group.kind === 'hit' || group.kind === 'instead'),
      half: group.kind === 'save' && half,
    });
  }
  const { heal } = line;
  if (heal !== null && heal.dice !== null) {
    const healPart = rollPart(heal.dice, heal.modifier, null);
    sections.push({ kind: 'heal', roll: { label: { kind: 'healing', name }, parts: healPart === null ? [] : [healPart] }, doubles: false, half: false });
  }
  const first = main === null ? sections.findIndex((section) => rollsDice(section.roll.parts)) : -1;
  const [section] = first === -1 ? [] : sections.splice(first, 1);
  if (section !== undefined) {
    main = { kind: 'section', section };
  }
  return {
    main,
    rider: line.attack?.kind === 'weapon',
    sections,
    bonusToOne: line.count === null || line.bonusToOne === 0 ? null : { bonus: line.bonusToOne, noun: line.count.noun },
    heals: heal === null || heal.dice !== null ? [] : [heal],
  };
}

// Whether a spell's line gives the Roll dialog something to roll: a spell attack, or dice.
export function hasRoll(line: SpellLineAt): boolean {
  return spellPlan('', line).main !== null;
}

// Shared, the darts all deal what one roll gives (PHB 2014, magic missile); each rolls one copy per dart. The bonus to
// one dart counts once.
export function copiesParts(copies: SpellCopies, each: boolean, bonusToOne: number): RollPart[] {
  if (!each) {
    return copies.roll.parts;
  }
  const type = copies.roll.parts[0]?.type ?? null;
  const bonus: RollPart[] = bonusToOne === 0 ? [] : [{ spec: { dice: [], modifier: bonusToOne, mode: 'none' }, type }];
  return [...Array.from({ length: copies.amount }, () => copies.roll.parts).flat(), ...bonus];
}

// Shared, the one dart rolled is repeated for each dart, its dice as they fell, then the bonus to one dart.
export function copiesOutcome(outcome: RollOutcome, copies: Pick<SpellCopies, 'amount'>, each: boolean, bonusToOne: number): RollOutcome {
  if (each) {
    return outcome;
  }
  const type = outcome.parts[0]?.type ?? null;
  const bonus: RolledPart[] =
    bonusToOne === 0 ? [] : [{ type, result: { spec: { dice: [], modifier: bonusToOne, mode: 'none' }, dice: [], total: bonusToOne, natural: null } }];
  return {
    ...outcome,
    parts: [...Array.from({ length: copies.amount }, () => outcome.parts).flat(), ...bonus],
    total: outcome.total * copies.amount + bonusToOne,
  };
}

// A spell's attack is a critical on a natural 20 only: Improved Critical reaches weapon attacks.
export function attackCritical(outcome: RollOutcome): boolean {
  return outcome.natural === 20;
}

// A line on a weapon hit starts on the critical of the attack rolled just before it.
export function riderCritical(plan: Pick<SpellPlan, 'rider'>, history: Parameters<typeof criticalAfter>[0]): boolean {
  return plan.rider && criticalAfter(history);
}

export function halfOf(total: number): number {
  return Math.floor(total / 2);
}

// The temporary hit points a spell gives its caster at the level cast: a flat amount the cast gives, or dice rolled
// after it. Only a range of Self tells from the data that the caster is the one who gets them.
export type CasterTemporary = { kind: 'flat'; amount: number } | { kind: 'dice' };

export function casterTemporary(range: string, heal: SpellHealAt | null): CasterTemporary | null {
  if (heal?.kind !== 'temporary' || range.trim().toLowerCase() !== 'self') {
    return null;
  }
  return heal.dice === null ? { kind: 'flat', amount: heal.modifier } : { kind: 'dice' };
}

// `casterTemporary`: rolling the line's heal gives its caster that many temporary hit points.
export interface AfterCastRoll {
  line: SpellLineAt;
  casterTemporary: boolean;
}

// What is left to roll after a cast: a flat amount the cast already gave its caster is not offered again.
export function afterCastRoll(range: string, line: SpellLineAt): AfterCastRoll {
  const temporary = casterTemporary(range, line.heal);
  return temporary?.kind === 'flat' ? { line: { ...line, heal: null }, casterTemporary: false } : { line, casterTemporary: temporary !== null };
}
