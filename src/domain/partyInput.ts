import {
  parseNameField,
  parseOptionalNumberField,
  parseTextField,
  type FieldIssue,
  type FieldResult,
} from './characterInput';
import { PARTY_LIMITS, type PartyMember, type PartyMemberFields } from './party';

export const PARTY_FORM_FIELDS = ['name', 'className', 'player', 'current', 'max', 'armorClass'] as const;

export type PartyFormField = (typeof PARTY_FORM_FIELDS)[number];

export type PartyFormText = Record<PartyFormField, string>;

export type PartyFormIssues = Record<PartyFormField, FieldIssue | null>;

export type PartyFormResult = { ok: true; fields: PartyMemberFields } | { ok: false; issues: PartyFormIssues };

export const NO_PARTY_FORM_ISSUES: PartyFormIssues = {
  name: null,
  className: null,
  player: null,
  current: null,
  max: null,
  armorClass: null,
};

function numberText(value: number | null): string {
  return value === null ? '' : String(value);
}

export function partyFormText(member: PartyMember | null): PartyFormText {
  return {
    name: member?.name ?? '',
    className: member?.className ?? '',
    player: member?.player ?? '',
    current: numberText(member?.hitPoints.current ?? null),
    max: numberText(member?.hitPoints.max ?? null),
    armorClass: numberText(member?.armorClass ?? null),
  };
}

function issueOf<T>(result: FieldResult<T>): FieldIssue | null {
  return result.ok ? null : result.issue;
}

export function parsePartyForm(text: PartyFormText): PartyFormResult {
  const name = parseNameField(text.name);
  const className = parseTextField(text.className, PARTY_LIMITS.classNameMaxLength);
  const player = parseTextField(text.player, PARTY_LIMITS.playerMaxLength);
  const current = parseOptionalNumberField(text.current, PARTY_LIMITS.hitPoints.current);
  const max = parseOptionalNumberField(text.max, PARTY_LIMITS.hitPoints.max);
  const armorClass = parseOptionalNumberField(text.armorClass, PARTY_LIMITS.armorClass);
  if (name.ok && className.ok && player.ok && current.ok && max.ok && armorClass.ok) {
    return {
      ok: true,
      fields: {
        name: name.value,
        className: className.value,
        player: player.value,
        hitPoints: { current: current.value, max: max.value },
        armorClass: armorClass.value,
      },
    };
  }
  return {
    ok: false,
    issues: {
      name: issueOf(name),
      className: issueOf(className),
      player: issueOf(player),
      current: issueOf(current),
      max: issueOf(max),
      armorClass: issueOf(armorClass),
    },
  };
}
