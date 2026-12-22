import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaveChange } from '@/characters/sheetTypes';
import { BringUpPicker } from '@/companions/BringUpPicker';
import { useBringUp, type BringUpPick, type BringUpRules } from '@/companions/useBringUp';
import type { Character } from '@/domain/character';
import { playStateOf, type Spell } from '@/domain/play';
import { useSheetRolls } from '@/dice/sheetRolls';
import { SpellRollDialog } from '@/dice/SpellRollDialog';
import { useDialogButton } from '@/hooks/useDialogButton';
import { summonsGrantOf } from '@/rules/bringUp';
import type { CastResult } from '@/rules/spellcasting';
import type { AfterCastRoll } from '@/rules/spellRolls';
import { CastDialog } from './CastDialog';
import { saveCastTemporary } from './saveCastTemporary';
import type { SpellLineSource } from './spellLineText';

type CastDone = Extract<CastResult, { ok: true }>;

interface CastButtonProps {
  character: Character;
  spell: Spell;
  line: SpellLineSource | null;
  lapsed: ReadonlySet<string>;
  freeCast: string | null;
  className: string | undefined;
  summons: BringUpRules | null;
  // Why Cast is off, with the id of the line that says it, null while it is on.
  wait: { text: string; id: string } | null;
  // The id of the spell's details line, which describes Cast.
  lineId: string | null;
  save: SaveChange;
  // Once the cast is saved, with what it brought up.
  onCast: (result: CastDone, status: string | null) => void;
  onRefused: (status: string) => void;
}

type Step = { kind: 'roll'; roll: AfterCastRoll } | { kind: 'pick'; pick: BringUpPick; result: CastDone; roll: AfterCastRoll | null };

// Cast outside the Spells tab: the same Cast dialog, the creature pick when the spell brings up a new companion, then
// the Roll dialog when the player asked to roll after casting.
export function CastButton({ character, spell, line, lapsed, freeCast, className, summons, wait, lineId, save, onCast, onRefused }: CastButtonProps) {
  const { t } = useTranslation();
  const rolls = useSheetRolls();
  const bringUp = useBringUp(character, summons, save);
  const [step, setStep] = useState<Step | null>(null);
  const { buttonRef, open, close: closeDialog, portal } = useDialogButton();
  const describedBy = [wait?.id ?? null, lineId].filter((id) => id !== null).join(' ');

  function close() {
    void closeDialog();
  }

  // The Roll dialog takes the dialog's place under the same history entry, opened by the Cast tap.
  async function cast(result: CastDone, status: string | null, roll: AfterCastRoll | null) {
    onCast(result, status);
    if (roll !== null && rolls !== null) {
      setStep({ kind: 'roll', roll });
      return;
    }
    await closeDialog();
  }

  function dialog() {
    if (step?.kind === 'roll' && rolls !== null) {
      return (
        <SpellRollDialog
          name={spell.name}
          line={step.roll.line}
          rolls={rolls}
          onTemporary={step.roll.casterTemporary ? (total) => saveCastTemporary(character, spell, total, save, t) : null}
          onClose={close}
        />
      );
    }
    if (step?.kind === 'pick') {
      return (
        <BringUpPicker
          campaignId={character.campaignId}
          pick={step.pick}
          bringUp={bringUp}
          onSaved={(status) => cast(step.result, status, step.roll)}
          onCancel={close}
        />
      );
    }
    return (
      <CastDialog
        character={character}
        lapsed={lapsed}
        spell={spell}
        line={line}
        freeCast={freeCast}
        onCancel={close}
        onCast={async (result, roll) => {
          if (wait !== null) {
            onRefused(wait.text);
            await closeDialog();
            return;
          }
          const outcome = await bringUp.save(summonsGrantOf(spell, summons?.grants ?? []), result.castLevel, { field: 'play', value: playStateOf(result.character) }, { kind: 'cast', name: spell.name });
          switch (outcome.kind) {
            case 'pick':
              setStep({ kind: 'pick', pick: outcome.pick, result, roll });
              return;
            case 'saved':
              await cast(result, outcome.status, roll);
              return;
            case 'refused':
              onRefused(outcome.status);
              await closeDialog();
              return;
            case 'notSaved':
              await closeDialog();
          }
        }}
      />
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-label={t('spells.castLabel', { name: spell.name })}
        aria-disabled={wait === null ? undefined : true}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        onClick={() => {
          if (wait !== null) {
            return;
          }
          setStep(null);
          open();
        }}
      >
        {t('spells.cast')}
      </button>
      {portal(dialog())}
    </>
  );
}
