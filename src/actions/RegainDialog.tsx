import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceField } from '@/characters/ChoiceField';
import { FormDialog } from '@/components/FormDialog';
import { FillRoll } from '@/dice/FillRoll';
import { performRoll } from '@/dice/roller';
import type { Character } from '@/domain/character';
import type { FieldIssue } from '@/domain/characterInput';
import {
  firstRegainIssue,
  parseRegainForm,
  parseRoll,
  pickedSoFar,
  regainFields,
  withoutRegainIssue,
  type RegainIssues,
  type RegainTexts,
} from '@/domain/regainInput';
import { DialogField } from '@/gear/DialogField';
import { regainRollPlan } from '@/rules/otherRolls';
import { resourceLeft } from '@/rules/resources';
import {
  slotsToConvert,
  slotsToRegain,
  type FromSlotRegain,
  type RegainPick,
  type RegainRefusal,
  type SlotsRegain,
} from '@/rules/regain';
import {
  convertOptionText,
  highestLevel,
  pickedText,
  regainFieldLabel,
  regainOptionText,
  regainRefusalText,
  regainsByField,
} from './regainView';
import styles from './RegainDialog.module.scss';

interface RegainDialogProps {
  name: string;
  character: Character;
  regain: SlotsRegain | FromSlotRegain;
  onUse: (pick: RegainPick) => RegainRefusal | null;
  onCancel: () => void;
}

// What one use of a line gives back: slots per level, one slot, or a slot to expend for a resource.
export function RegainDialog({ regain, ...props }: RegainDialogProps) {
  return regain.kind === 'fromSlot' ? <ConvertDialog regain={regain} {...props} /> : <SlotsDialog regain={regain} {...props} />;
}

type Choice = 'regain' | 'nothing';

const CHOICES: readonly Choice[] = ['regain', 'nothing'];

function SlotsDialog({ name, character, regain, onUse, onCancel }: RegainDialogProps & { regain: SlotsRegain }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<Choice>('regain');
  const [rollText, setRollText] = useState('');
  const [rollIssue, setRollIssue] = useState<FieldIssue | undefined>(undefined);
  const [texts, setTexts] = useState<RegainTexts>({});
  const [issues, setIssues] = useState<RegainIssues>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<RegainRefusal | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const rollRef = useRef<HTMLInputElement>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const { rolled } = regain;
  const roll = rolled === null ? null : parseRoll(rollText, rolled);
  const highest = roll?.ok === true ? Math.min(roll.value, regain.maxLevel) : highestLevel(regain);
  const options = slotsToRegain(character, regain).filter((option) => option.level <= highest);
  const byField = regainsByField(regain);
  const fields = regainFields(options);
  const keys = options.map((option) => String(option.level));
  const picked = selected !== null && keys.includes(selected) ? selected : (keys[0] ?? null);
  const regaining = choice === 'regain';
  // The first control takes focus when the dialog opens.
  const first = regain.optional ? 'choice' : rolled !== null ? 'roll' : byField ? 'field' : 'slot';

  function edited() {
    setRefusal(null);
  }

  function submit() {
    if (!regaining) {
      setRefusal(onUse({ kind: 'nothing' }));
      return;
    }
    let rollValue: number | null = null;
    if (roll !== null) {
      if (!roll.ok) {
        setRollIssue(roll.issue);
        rollRef.current?.focus();
        return;
      }
      rollValue = roll.value;
    }
    if (!byField) {
      setRefusal(onUse({ kind: 'slots', slots: picked === null ? {} : { [Number(picked)]: 1 }, roll: rollValue }));
      return;
    }
    const parsed = parseRegainForm(fields, texts);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const key = firstRegainIssue(fields, parsed.issues);
      if (key !== undefined) {
        inputs.current.get(key)?.focus();
      }
      return;
    }
    setRefusal(onUse({ kind: 'slots', slots: parsed.slots, roll: rollValue }));
  }

  return (
    <FormDialog
      title={name}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('resources.use')}
      refusal={refusal === null ? null : regainRefusalText(refusal, regain, character.resources, t)}
      initialFocus={firstRef}
      onSubmit={submit}
      onCancel={onCancel}
    >
      {regain.optional && (
        <ChoiceField
          legend={t('actionsTab.regain.dialog.choiceLegend')}
          choices={CHOICES}
          selected={choice}
          label={(each) => t(`actionsTab.regain.dialog.choices.${each}`)}
          onSelect={(each) => {
            setChoice(each);
            edited();
          }}
          selectedRef={firstRef}
        />
      )}
      {regaining && rolled !== null && (
        <DialogField
          label={t('actionsTab.regain.dialog.roll', { die: rolled })}
          value={rollText}
          issue={rollIssue}
          inputMode="numeric"
          inputRef={(element) => {
            rollRef.current = element;
            if (first === 'roll') {
              firstRef.current = element;
            }
          }}
          onChange={(value) => {
            setRollText(value);
            setRollIssue(undefined);
            edited();
          }}
          action={
            <FillRoll
              name={t('rolls.fill.regain', { die: t('dice.die', { sides: rolled }) })}
              onRoll={() => {
                const { label, parts } = regainRollPlan(name, rolled);
                const entry = performRoll(parts, label, { critical: false });
                setRollText(String(entry.outcome.total));
                setRollIssue(undefined);
                edited();
                return entry;
              }}
            />
          }
        />
      )}
      {regaining && options.length === 0 && (
        <p className={styles.about}>{t('actionsTab.regain.blockers.noSpentUpTo', { level: highest })}</p>
      )}
      {regaining &&
        byField &&
        fields.map((field, index) => (
          <DialogField
            key={field.key}
            label={regainFieldLabel(field, regain, t)}
            value={texts[field.key] ?? ''}
            issue={issues[field.key]}
            inputMode="numeric"
            inputRef={(element) => {
              if (element === null) {
                inputs.current.delete(field.key);
              } else {
                inputs.current.set(field.key, element);
              }
              if (first === 'field' && index === 0) {
                firstRef.current = element;
              }
            }}
            onChange={(value) => {
              setTexts((current) => ({ ...current, [field.key]: value }));
              setIssues((current) => withoutRegainIssue(current, field.key));
              edited();
            }}
          />
        ))}
      {regaining && byField && options.length > 0 && (
        <p role="status" className={styles.about}>
          {pickedText(pickedSoFar(fields, texts, regain.levels === null ? 'slot' : 'level'), regain, t)}
        </p>
      )}
      {regaining && !byField && picked !== null && (
        <ChoiceField
          legend={t('actionsTab.regain.dialog.slotLegend')}
          choices={keys}
          selected={picked}
          label={(key) => {
            const option = options.find((each) => String(each.level) === key);
            return option === undefined ? key : regainOptionText(option, regain, character.resources, t);
          }}
          onSelect={(key) => {
            setSelected(key);
            edited();
          }}
          {...(first === 'slot' ? { selectedRef: firstRef } : {})}
        />
      )}
    </FormDialog>
  );
}

function ConvertDialog({ name, character, regain, onUse, onCancel }: RegainDialogProps & { regain: FromSlotRegain }) {
  const { t } = useTranslation();
  const options = slotsToConvert(character, regain);
  const keys = options.map((option) => String(option.level));
  const [selected, setSelected] = useState(keys[0] ?? '');
  const [refusal, setRefusal] = useState<RegainRefusal | null>(null);
  const selectedRef = useRef<HTMLInputElement>(null);
  const option = options.find((each) => String(each.level) === selected) ?? options[0];
  const resource = character.resources.find((each) => each.id === regain.resource);

  return (
    <FormDialog
      title={name}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('resources.use')}
      refusal={refusal === null ? null : regainRefusalText(refusal, regain, character.resources, t)}
      initialFocus={selectedRef}
      onSubmit={() => {
        setRefusal(option === undefined ? 'noSlotLeft' : onUse({ kind: 'fromSlot', level: option.level }));
      }}
      onCancel={onCancel}
    >
      {option !== undefined && (
        <ChoiceField
          legend={t('actionsTab.regain.dialog.slotLegend')}
          choices={keys}
          selected={String(option.level)}
          label={(key) => {
            const each = options.find((candidate) => String(candidate.level) === key);
            return each === undefined ? key : convertOptionText(each, regain, t);
          }}
          onSelect={(key) => {
            setSelected(key);
            setRefusal(null);
          }}
          selectedRef={selectedRef}
        />
      )}
      {resource !== undefined && (
        <p className={styles.about}>
          {t('actionsTab.costLeft', { name: resource.name, left: resourceLeft(resource), max: resource.max })}
        </p>
      )}
      <p role="status" className={styles.about}>
        {option !== undefined && option.fits < option.gain && t('actionsTab.regain.dialog.onlyFit', { count: option.fits })}
      </p>
    </FormDialog>
  );
}
