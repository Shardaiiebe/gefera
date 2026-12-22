import { useTranslation } from 'react-i18next';
import type { PlayChange, SaveChange } from '@/characters/sheetTypes';
import type { PlayAction } from '@/characters/undo';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { LibraryEntry, LibraryEntryOf } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import type { BringUp, BringingUpResult } from '@/platform/storage/characters';
import { asksCastLevel, bringUpPlan, followedCastLevel, restoredPatch } from '@/rules/bringUp';
import type { CompanionGrant } from '@/rules/companionGrants';
import { fittingCreatures } from '@/rules/creatureFilter';
import type { Sheet } from '@/rules/derive';
import { addRefusalText, companionName, companionNumbers, grantedFields, typeChoices } from './companionView';
import type { CreatureChoice } from './CreatureTypeForm';

// What the sheet gives a cast or a line that can bring a companion up: its rules and the companions it holds.
export interface BringUpRules {
  sheet: Sheet;
  entries: readonly LibraryEntry[];
  grants: readonly CompanionGrant[];
  companions: readonly Companion[];
  // Saves the play change and its companion together; null when the sheet refuses the change.
  save: (change: PlayChange, action: PlayAction, bringUp: BringUp) => Promise<BringingUpResult | null>;
}

// A cast or a line's Use that waits for the owner to pick its new companion. A line casts nothing, so its cast level is
// null, unless it spends a slot to bring up a spell's summons.
export interface BringUpPick {
  grant: CompanionGrant;
  castLevel: number | null;
  change: PlayChange;
  action: PlayAction;
}

export type BringUpSaved = { kind: 'saved'; status: string | null } | { kind: 'refused'; status: string } | { kind: 'notSaved' };

export type BringUpOutcome = BringUpSaved | { kind: 'pick'; pick: BringUpPick };

export interface BringUpFlow {
  // Saves a play change with the companion of its grant, or asks for the creature first. Without a grant it saves alone.
  save: (grant: CompanionGrant | null, castLevel: number | null, change: PlayChange, action: PlayAction) => Promise<BringUpOutcome>;
  pick: (pick: BringUpPick, entry: LibraryEntryOf<'creature'>, choice: CreatureChoice) => Promise<BringUpSaved>;
}

export function useBringUp(character: Character, rules: BringUpRules | null, save: SaveChange): BringUpFlow {
  const { t } = useTranslation();
  const report = useReportError();

  function saveAlone(change: PlayChange, action: PlayAction): BringUpSaved {
    return save(change, action) ? { kind: 'saved', status: null } : { kind: 'notSaved' };
  }

  async function write(ruled: BringUpRules, pending: Omit<BringUpPick, 'castLevel'>, bringUp: BringUp, status: string): Promise<BringUpSaved> {
    const result = await ruled.save(pending.change, pending.action, bringUp);
    if (result === null) {
      return { kind: 'notSaved' };
    }
    return result.ok ? { kind: 'saved', status } : { kind: 'refused', status: addRefusalText(result.reason, pending.grant, t) };
  }

  async function writeReported(...args: Parameters<typeof write>): Promise<BringUpSaved> {
    try {
      return await write(...args);
    } catch (error) {
      report(error);
      return { kind: 'notSaved' };
    }
  }

  async function saveWith(grant: CompanionGrant | null, castLevel: number | null, change: PlayChange, action: PlayAction): Promise<BringUpOutcome> {
    if (rules === null || grant === null) {
      return saveAlone(change, action);
    }
    const fitting = fittingCreatures(rules.entries, grant.filter, grant.level);
    const plan = bringUpPlan(
      grant,
      rules.companions,
      fitting,
      (entry) => typeChoices(grant.rules, entry.entry) !== null || asksCastLevel(grant, castLevel, entry.entry),
    );
    switch (plan.kind) {
      case 'none':
        return saveAlone(change, action);
      case 'restore': {
        const maxOf = (current: Companion) =>
          companionNumbers({ ...current, castLevel: followedCastLevel(current.creature, castLevel) ?? current.castLevel }, character, rules.sheet, grant)
            .sheet.maxHitPoints;
        const bringUp: BringUp = { kind: 'restore', id: plan.companion.id, patch: (current) => restoredPatch(current, maxOf(current), castLevel) };
        return writeReported(rules, { grant, change, action }, bringUp, t('companions.backAtFull', { name: companionName(plan.companion) }));
      }
      case 'add': {
        const { only } = plan;
        if (only === null) {
          return { kind: 'pick', pick: { grant, castLevel, change, action } };
        }
        const fields = grantedFields(character, rules.sheet, grant, only, { creatureType: null, castLevel: followedCastLevel(only.entry, castLevel) });
        return writeReported(rules, { grant, change, action }, { kind: 'add', fields }, t('companions.added', { name: only.entry.name }));
      }
    }
  }

  // A failed write is left to the picker, which reports it and stays open.
  async function pick(pending: BringUpPick, entry: LibraryEntryOf<'creature'>, choice: CreatureChoice): Promise<BringUpSaved> {
    if (rules === null) {
      return { kind: 'notSaved' };
    }
    const fields = grantedFields(character, rules.sheet, pending.grant, entry, choice);
    return write(rules, pending, { kind: 'add', fields }, t('companions.added', { name: entry.entry.name }));
  }

  return { save: saveWith, pick };
}
