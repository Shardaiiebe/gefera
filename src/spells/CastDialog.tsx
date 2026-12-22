import { useId, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog } from "@/components/FormDialog";
import { Parts } from "@/components/Parts";
import { conditionName } from "@/conditions/conditionsView";
import type { Character } from "@/domain/character";
import type { FieldIssue } from "@/domain/characterInput";
import type { Spell } from "@/domain/play";
import { useSheetRolls } from "@/dice/sheetRolls";
import { useReportError } from "@/errors/useReportError";
import { DialogField } from "@/gear/DialogField";
import { LibraryEntrySection } from "@/library/LibraryEntrySection";
import { rollAfterCastingSetting } from "@/platform/device/rollAfterCasting";
import { incapacitatedBy } from "@/rules/conditions";
import { shownRows } from "@/rules/lapsedRows";
import { afterCastRoll, casterTemporary, hasRoll, type AfterCastRoll } from "@/rules/spellRolls";
import { castSpell, slotChoices, type CastResult } from "@/rules/spellcasting";
import { blankCastForm, parseCastForm, type CastForm } from "./castForm";
import { SlotChoiceField } from "./SlotChoiceField";
import { castLineAt, castLineParts, type SpellLineSource } from "./spellLineText";
import { resourceChoiceText } from "./spellView";
import styles from "./CastDialog.module.scss";

let rollAfterFailureReported = false;

interface CastDialogProps {
  character: Character;
  // Resources of picks whose requirement fails: kept, not offered.
  lapsed: ReadonlySet<string>;
  spell: Spell;
  // What the spell's line is read from, null on a manual sheet or without a line.
  line: SpellLineSource | null;
  // The resource of the free use the Actions tab offers first, null elsewhere.
  freeCast: string | null;
  onCancel: () => void;
  // `roll` is what is left to roll at the level cast when the player asked to roll after casting.
  onCast: (result: Extract<CastResult, { ok: true }>, roll: AfterCastRoll | null) => Promise<void>;
}

export function CastDialog({
  character,
  lapsed,
  spell,
  line,
  freeCast,
  onCancel,
  onCast,
}: CastDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const rolls = useSheetRolls();
  const rollAfter = useSyncExternalStore(
    rollAfterCastingSetting.subscribe,
    rollAfterCastingSetting.read,
    () => rollAfterCastingSetting.initial,
  );
  const resources = shownRows(character.resources, lapsed);
  const choices = slotChoices(character, spell.level);
  const [form, setForm] = useState<CastForm>(() =>
    blankCastForm(choices, resources, (line?.fixedLevel ?? null) !== null, freeCast),
  );
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const resourceId = useId();
  const resource = resources.find((entry) => entry.id === form.resourceId);
  const incapacitated = incapacitatedBy(character.conditions);
  const choice = {
    slot: form.slot,
    resourceId: form.useResource ? form.resourceId : null,
  };
  const lineParts =
    line === null
      ? []
      : castLineParts(line, choice, character.pactSlots.level, t);
  const castLine =
    line === null ? null : castLineAt(line, choice, character.pactSlots.level);
  const afterCast =
    line === null || castLine === null ? null : afterCastRoll(line.range, castLine);
  const canRoll = rolls !== null && afterCast !== null && hasRoll(afterCast.line);

  function change(patch: Partial<CastForm>) {
    setForm((current) => ({ ...current, ...patch }));
    setIssue(undefined);
    setRefusal(null);
  }

  async function cast() {
    if (pending.current) {
      return;
    }
    const parsed = parseCastForm(form, resources);
    if (!parsed.ok) {
      if (parsed.problem.kind === "amount") {
        setIssue(parsed.problem.issue);
        amountRef.current?.focus();
      } else {
        setRefusal(
          t("spells.castDialog.noneLeft", { name: parsed.problem.name }),
        );
      }
      return;
    }
    const temporary =
      line === null || castLine === null
        ? null
        : casterTemporary(line.range, castLine.heal);
    const result = castSpell(character, {
      spell,
      ...parsed.input,
      temporary: temporary?.kind === "flat" ? temporary.amount : null,
    });
    if (!result.ok) {
      setRefusal(t(`spells.castDialog.refusals.${result.reason}`));
      return;
    }
    pending.current = true;
    await onCast(result, canRoll && rollAfter ? afterCast : null);
  }

  function chooseRollAfter(on: boolean) {
    try {
      rollAfterCastingSetting.choose(on);
    } catch (error) {
      if (!rollAfterFailureReported) {
        rollAfterFailureReported = true;
        report(error, "errors.rollAfterCastingNotSaved");
      }
    }
  }

  return (
    <FormDialog
      title={t("spells.castDialog.title", { name: spell.name })}
      cancelLabel={t("actions.cancel")}
      submitLabel={t("spells.cast")}
      refusal={refusal}
      onSubmit={() => {
        void cast();
      }}
      onCancel={onCancel}
    >
      {incapacitated !== null && (
        <p className={styles.warning}>
          {t("spells.castDialog.incapacitated", {
            name: conditionName(incapacitated, t),
          })}
        </p>
      )}
      {spell.notes !== "" && <p className={styles.notes}>{spell.notes}</p>}
      {line !== null && (
        <p className={styles.line} aria-live="polite" aria-atomic="true">
          <Parts parts={lineParts} />
        </p>
      )}
      <SlotChoiceField
        character={character}
        choices={choices}
        selected={form.slot}
        onSelect={(slot) => {
          change({ slot });
        }}
      />
      {resources.length > 0 && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={form.useResource}
            onChange={(event) => {
              change({ useResource: event.target.checked });
            }}
          />
          {t("spells.castDialog.useResource")}
        </label>
      )}
      {form.useResource && resources.length > 0 && (
        <div className={styles.resource}>
          <div className={styles.field}>
            <label htmlFor={resourceId} className={styles.label}>
              {t("spells.castDialog.resource")}
            </label>
            <select
              id={resourceId}
              className={styles.select}
              value={form.resourceId}
              onChange={(event) => {
                change({ resourceId: event.target.value });
              }}
            >
              {resources.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {resourceChoiceText(entry, t)}
                </option>
              ))}
            </select>
          </div>
          {resource?.pool === true && (
            <DialogField
              label={t("spells.castDialog.amount")}
              value={form.amount}
              issue={issue}
              inputMode="numeric"
              inputRef={amountRef}
              onChange={(value) => {
                change({ amount: value });
              }}
            />
          )}
        </div>
      )}
      {canRoll && (
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={rollAfter}
            onChange={(event) => {
              chooseRollAfter(event.target.checked);
            }}
          />
          {t("spells.castDialog.rollAfter")}
        </label>
      )}
      {spell.libraryRef !== null && <LibraryEntrySection libraryRef={spell.libraryRef} />}
    </FormDialog>
  );
}
