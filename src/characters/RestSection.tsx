import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RegainDialog } from '@/actions/RegainDialog';
import { nextOffers, regainApplied, regainParts, regainRefusalText, shortRestOffers } from '@/actions/regainView';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { FillRoll } from '@/dice/FillRoll';
import { performAdjustedRoll } from '@/dice/roller';
import type { Character } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import { playStateOf, type HitDie, type PlayResult, type RestEvent } from '@/domain/play';
import {
  firstRestIssue,
  noRestValues,
  parseRestForm,
  restFields,
  restResult,
  withoutRestIssue,
  type RestField,
  type RestIssues,
  type RestRefusal,
  type RestValues,
} from '@/domain/restInput';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { abilityModifier } from '@/rules/abilities';
import type { ActionLine, SheetSource } from '@/rules/derive';
import { hitDiceOutcome, hitDicePlan, hitPointsAfterRolls, withoutRoll, type RolledHitDice } from '@/rules/otherRolls';
import { applyRegain, needsPick, type RegainPick, type RegainRefusal } from '@/rules/regain';
import { sourceName } from './automationText';
import { HitDiceSection } from './HitDiceSection';
import { PlayButton } from './PlayButton';
import { restFieldLabel } from './playText';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import styles from './RestSection.module.scss';

const REST_EVENTS: readonly RestEvent[] = ['shortRest', 'longRest', 'dawn'];

type OpenRest = (event: RestEvent, opener: HTMLButtonElement | null) => void;

// After a short rest the dialog asks about each line used then, one at a time, and opens its pick on Use. `said`:
// what the rest and the offers so far did, shown in the next offer and read out once the dialog closes, as the
// status lines outside the modal dialog aren't read out while it is open.
type RestStep = { kind: 'rest' } | { kind: 'offer' | 'regain'; lines: readonly ActionLine[]; said: readonly string[] };

interface HitDiceAndRestProps {
  character: Character;
  // Resources of picks whose requirement fails: kept, not asked for.
  lapsed: ReadonlySet<string>;
  // The sheet's action lines, for those a short rest offers.
  actions: readonly ActionLine[];
  // The feat that gives rolled hit dice a minimum (Durable).
  hitDieMinimumFrom: SheetSource | null;
  editing: boolean;
  playValues: boolean;
  save: SaveChange;
}

export function HitDiceAndRest({ character, lapsed, actions, hitDieMinimumFrom, editing, playValues, save }: HitDiceAndRestProps) {
  const { t } = useTranslation();
  const [event, setEvent] = useState<RestEvent>('shortRest');
  const [step, setStep] = useState<RestStep>({ kind: 'rest' });
  const [done, setDone] = useState<{ event: RestEvent; times: number } | null>(null);
  const [regained, setRegained] = useState('');
  const opener = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useRef(false);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });
  const fields = restFields(character, event, lapsed);

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    opener.current?.focus();
  });

  const open: OpenRest = (next, from) => {
    opener.current = from;
    setEvent(next);
    setStep({ kind: 'rest' });
    setRegained('');
    dialog.open();
  };

  async function close() {
    returnFocus.current = true;
    await dialog.close();
  }

  function rest(values: RestValues): RestRefusal | null {
    const result = restResult(character, event, values);
    if (!result.ok) {
      return result.reason;
    }
    const offers = event === 'shortRest' ? shortRestOffers(result.character, actions) : [];
    save({ field: 'play', value: playStateOf(result.character) }, { kind: event });
    if (offers.length === 0) {
      void close();
      setDone((last) => ({ event, times: (last?.times ?? 0) + 1 }));
    } else {
      setStep({ kind: 'offer', lines: offers, said: [t(`rests.done.${event}`)] });
    }
    return null;
  }

  async function finish(said: readonly string[]) {
    await close();
    setRegained(said.join(t('actionsTab.sentenceSeparator')));
  }

  // The offers left after the first line, from the character as that line left it: a recovery may have taken the
  // last spent slot the next one could regain.
  function next(lines: readonly ActionLine[], now: Character, said: readonly string[]) {
    const rest = nextOffers(now, lines);
    if (rest.length === 0) {
      void finish(said);
    } else {
      setStep({ kind: 'offer', lines: rest, said });
    }
  }

  // Its own play change after the rest's, so Undo takes back only this.
  function regain(line: ActionLine, pick: RegainPick | null): PlayResult<RegainRefusal> {
    if (line.regain === null) {
      return { ok: true, character };
    }
    const result = applyRegain(character, line.costs, line.regain, pick);
    if (result.ok) {
      save({ field: 'play', value: playStateOf(result.character) }, { kind: 'resource', name: line.name });
    }
    return result;
  }

  function regainedThen(lines: readonly ActionLine[], now: Character, said: readonly string[]) {
    next(lines, now, [...said, ...regainApplied(character, now, t)]);
  }

  function accept(lines: readonly ActionLine[], said: readonly string[]) {
    const [line] = lines;
    if (line === undefined || line.regain === null) {
      return;
    }
    if (needsPick(line.regain)) {
      setStep({ kind: 'regain', lines, said });
      return;
    }
    const result = regain(line, null);
    if (result.ok) {
      regainedThen(lines, result.character, said);
    } else {
      next(lines, character, [...said, regainRefusalText(result.reason, line.regain, character.resources, t)]);
    }
  }

  const [offered] = step.kind === 'rest' ? [] : step.lines;
  const offeredRegain = offered?.regain ?? null;

  return (
    <>
      <HitDiceSection
        character={character}
        editing={editing}
        save={save}
        {...(playValues
          ? {
              onSpend: (from: HTMLButtonElement | null) => {
                open('shortRest', from);
              },
            }
          : {})}
      />
      {playValues && <RestSection character={character} done={done} regained={regained} onOpen={open} />}
      {dialog.isOpen && step.kind === 'offer' && offered !== undefined && offeredRegain !== null && (
        <ConfirmDialog
          // A new dialog per line, so each offer is read out.
          key={step.lines.length}
          title={t('actionsTab.regain.offer.title', { name: offered.name })}
          message={[...step.said, regainParts(offeredRegain, character.resources, t).join(t('automation.separator'))]}
          cancelLabel={t('actionsTab.regain.offer.notNow')}
          actions={[
            {
              label: t('resources.use'),
              kind: 'main',
              onSelect: () => {
                accept(step.lines, step.said);
              },
            },
          ]}
          onCancel={() => {
            next(step.lines, character, step.said);
          }}
        />
      )}
      {dialog.isOpen && step.kind === 'regain' && offered !== undefined && offeredRegain !== null && offeredRegain.kind !== 'resource' && (
        <RegainDialog
          name={offered.name}
          character={character}
          regain={offeredRegain}
          onUse={(pick) => {
            const result = regain(offered, pick);
            if (!result.ok) {
              return result.reason;
            }
            regainedThen(step.lines, result.character, step.said);
            return null;
          }}
          onCancel={() => {
            next(step.lines, character, step.said);
          }}
        />
      )}
      {dialog.isOpen &&
        step.kind === 'rest' &&
        (fields.length === 0 ? (
          <ConfirmDialog
            title={t(`rests.${event}`)}
            message={t(`rests.about.${event}`)}
            cancelLabel={t('actions.cancel')}
            actions={[
              {
                label: t('rests.rest'),
                kind: 'main',
                onSelect: () => {
                  // A refusal here means HP reached 0 meanwhile; the card then says why.
                  if (rest(noRestValues()) !== null) {
                    void close();
                  }
                },
              },
            ]}
            onCancel={() => {
              void close();
            }}
          />
        ) : (
          <RestDialog
            event={event}
            fields={fields}
            constitutionModifier={abilityModifier(character.abilityScores.con)}
            minimumFrom={hitDieMinimumFrom === null ? null : sourceName(hitDieMinimumFrom, t)}
            onRest={rest}
            onCancel={() => {
              void close();
            }}
          />
        ))}
    </>
  );
}

interface RestSectionProps {
  character: Character;
  done: { event: RestEvent; times: number } | null;
  // What a line used after the rest gave back.
  regained: string;
  onOpen: OpenRest;
}

function RestSection({ character, done, regained, onOpen }: RestSectionProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const down = character.hitPoints.current === 0;

  return (
    <Section title={t('rests.title')}>
      <div className={styles.card}>
        <div className={styles.buttons}>
          {REST_EVENTS.map((event) => (
            <RestButton
              key={event}
              event={event}
              {...(event === 'longRest' && down ? { offReason: reasonId } : {})}
              onOpen={onOpen}
            />
          ))}
        </div>
        {down && (
          <p id={reasonId} className={styles.reason}>
            {t('rests.needsHitPoints')}
          </p>
        )}
        <p role="status" className={styles.status}>
          {/* A new node each time, so the same rest twice is read out again. */}
          {done !== null && <span key={done.times}>{t(`rests.done.${done.event}`)}</span>}
        </p>
        <p role="status" className={styles.status}>
          {regained}
        </p>
      </div>
    </Section>
  );
}

interface RestButtonProps {
  event: RestEvent;
  // The id of the line that says why the button is off.
  offReason?: string;
  onOpen: OpenRest;
}

function RestButton({ event, offReason, onOpen }: RestButtonProps) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <PlayButton
      className={styles.button}
      off={offReason !== undefined}
      {...(offReason === undefined ? {} : { describedBy: offReason })}
      buttonRef={buttonRef}
      onPress={() => {
        onOpen(event, buttonRef.current);
      }}
    >
      {t(`rests.${event}`)}
    </PlayButton>
  );
}

interface RestDialogProps {
  event: RestEvent;
  fields: readonly RestField[];
  constitutionModifier: number;
  minimumFrom: string | null;
  onRest: (values: RestValues) => RestRefusal | null;
  onCancel: () => void;
}

function RestDialog({ event, fields, constitutionModifier, minimumFrom, onRest, onCancel }: RestDialogProps) {
  const { t } = useTranslation();
  const [texts, setTexts] = useState<Readonly<Record<string, string>>>({});
  const [issues, setIssues] = useState<RestIssues>({});
  const [refusal, setRefusal] = useState<RestRefusal | null>(null);
  // What the newest roll of each die size regained, added up in the HP field.
  const [rolled, setRolled] = useState<RolledHitDice>({});
  // The HP field after each die size's newest roll, read out with that roll.
  const [said, setSaid] = useState<Partial<Record<HitDie, string>>>({});
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const hitPointsKey = fields.find((field) => field.kind === 'hitPoints')?.key;

  function register(key: string, element: HTMLInputElement | null) {
    if (element === null) {
      inputs.current.delete(key);
    } else {
      inputs.current.set(key, element);
    }
  }

  // Returns the HP field's new text, or null without an HP field.
  function changeRolls(next: RolledHitDice): string | null {
    setRolled(next);
    if (hitPointsKey === undefined) {
      return null;
    }
    const hitPoints = hitPointsAfterRolls(texts[hitPointsKey] ?? '', rolled, next);
    setTexts((current) => ({ ...current, [hitPointsKey]: hitPoints }));
    setIssues((current) => withoutRestIssue(current, hitPointsKey));
    return hitPoints;
  }

  function edit(field: RestField, value: string) {
    setTexts((current) => ({ ...current, [field.key]: value }));
    setIssues((current) => withoutRestIssue(current, field.key));
    setRefusal(null);
    if (field.kind === 'hitDie' && rolled[field.die] !== undefined) {
      changeRolls(withoutRoll(rolled, field.die));
    }
  }

  function rollHitDice(field: Extract<RestField, { kind: 'hitDie' }>) {
    const count = parseNumberField(texts[field.key] ?? '', { min: 1, max: field.left });
    if (!count.ok) {
      setIssues((current) => ({ ...current, [field.key]: count.issue }));
      inputs.current.get(field.key)?.focus();
      return null;
    }
    const { parts } = hitDicePlan(field.die, count.value, constitutionModifier);
    const entry = performAdjustedRoll(parts, (outcome) => hitDiceOutcome(outcome, constitutionModifier, minimumFrom));
    const hitPoints = changeRolls({ ...rolled, [field.die]: entry.outcome.total });
    if (hitPoints !== null) {
      setSaid((current) => ({ ...current, [field.die]: t('rests.hitPointsAfterRoll', { amount: hitPoints }) }));
    }
    setRefusal(null);
    return entry;
  }

  function hitDieRoll(field: Extract<RestField, { kind: 'hitDie' }>) {
    const after = said[field.die];
    return (
      <FillRoll
        // Keyed by the count, so editing it drops the roll shown.
        key={texts[field.key] ?? ''}
        name={t('rolls.fill.hitDice', { die: field.die })}
        {...(after === undefined ? {} : { after })}
        onRoll={() => rollHitDice(field)}
      />
    );
  }

  function submit() {
    const parsed = parseRestForm(fields, texts);
    if (!parsed.ok) {
      setIssues(parsed.issues);
      const first = firstRestIssue(fields, parsed.issues);
      if (first !== undefined) {
        inputs.current.get(first)?.focus();
      }
      return;
    }
    setRefusal(onRest(parsed.values));
  }

  return (
    <FormDialog
      title={t(`rests.${event}`)}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('rests.rest')}
      refusal={refusal === null ? null : t(`rests.refusals.${refusal}`)}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <p className={styles.about}>{t(`rests.about.${event}`)}</p>
      {fields.map((field) => (
        <RestAmountField
          key={field.key}
          field={field}
          value={texts[field.key] ?? ''}
          issue={issues[field.key]}
          register={register}
          onChange={(value) => {
            edit(field, value);
          }}
          {...(field.kind === 'hitDie' && field.left > 0 ? { action: hitDieRoll(field) } : {})}
        />
      ))}
    </FormDialog>
  );
}

interface RestAmountFieldProps {
  field: RestField;
  value: string;
  issue: RestIssues[string] | undefined;
  register: (key: string, element: HTMLInputElement | null) => void;
  onChange: (value: string) => void;
  action?: ReactNode;
}

function RestAmountField({ field, value, issue, register, onChange, action }: RestAmountFieldProps) {
  const { t } = useTranslation();

  return (
    <DialogField
      label={restFieldLabel(field, t)}
      value={value}
      issue={issue}
      inputMode="numeric"
      inputRef={(element) => {
        register(field.key, element);
      }}
      onChange={onChange}
      action={action}
    />
  );
}

