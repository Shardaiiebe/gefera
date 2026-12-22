import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { withChoicePicks, type Rules } from '@/creation/draftBuild';
import type { ChangeContext } from '@/domain/applyChange';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import type { LibraryEntry } from '@/domain/pack';
import { useBackToClose } from '@/hooks/useBackToClose';
import { useLoaded } from '@/hooks/useLoaded';
import { ChoiceStep } from '@/levelup/ChoiceStep';
import { coreProblem, rulesOnIn, shownInCampaign } from '@/library/libraryView';
import { SelectField, type Choice } from '@/library/SelectField';
import { loadCharacterItems } from '@/platform/storage/items';
import { loadCampaignLibrary } from '@/platform/storage/packs';
import {
  automateFormFrom,
  entriesOfType,
  fillInChoices,
  fillInStep,
  parseAutomateForm,
  picksOver,
  subclassesOf,
  subraceRows,
  withStepPicks,
  type AutomatedToggle,
  type AutomateForm,
} from './automateForm';
import styles from './ManualToggle.module.scss';

interface ManualToggleProps {
  character: Character;
  campaign: Campaign;
  onToManual: () => void;
  onToAutomated: (toggle: AutomatedToggle, context: ChangeContext, entries: readonly LibraryEntry[]) => void;
}

export function ManualToggle({ character, campaign, onToManual, onToAutomated }: ManualToggleProps) {
  const { t } = useTranslation();
  const switchRef = useRef<HTMLInputElement>(null);
  const automated = character.build !== null;
  const dialog = useBackToClose(() => {
    switchRef.current?.focus();
  });

  async function close() {
    await dialog.close();
    switchRef.current?.focus();
  }

  return (
    <div className={styles.card}>
      <label className={styles.switch}>
        <input
          ref={switchRef}
          type="checkbox"
          role="switch"
          checked={automated}
          onChange={() => {
            dialog.open();
          }}
        />
        {t('automation.toggle.label')}
      </label>
      {dialog.isOpen && automated && (
        <ConfirmDialog
          title={t('automation.toggle.toManualTitle')}
          message={t('automation.toggle.toManualText')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('automation.toggle.toManual'),
              kind: 'main',
              onSelect: () => {
                onToManual();
                void close();
              },
            },
          ]}
          onCancel={() => {
            void close();
          }}
        />
      )}
      {dialog.isOpen && !automated && (
        <AutomateDialog
          character={character}
          campaign={campaign}
          onCancel={() => {
            void close();
          }}
          onAutomate={(toggle, context, entries) => {
            onToAutomated(toggle, context, entries);
            void close();
          }}
        />
      )}
    </div>
  );
}

function AutomateDialog({
  character,
  campaign,
  onCancel,
  onAutomate,
}: {
  character: Character;
  campaign: Campaign;
  onCancel: () => void;
  onAutomate: ManualToggleProps['onToAutomated'];
}) {
  const { t } = useTranslation();
  const loaded = useLoaded(
    campaign.id,
    async () => {
      const [library, items] = await Promise.all([loadCampaignLibrary(campaign.id), loadCharacterItems(character.id)]);
      return { ...library, entries: shownInCampaign(library.entries, campaign), items };
    },
    coreProblem,
  );

  if (loaded.status !== 'ready') {
    return (
      <FormDialog
        title={t('automation.toggle.automateTitle')}
        cancelLabel={t('actions.cancel')}
        submitLabel={t('automation.toggle.automate')}
        refusal={t(loaded.status === 'loading' ? 'automation.toggle.loading' : 'automation.toggle.loadFailed')}
        onSubmit={() => undefined}
        onCancel={onCancel}
      >
        {null}
      </FormDialog>
    );
  }
  return (
    <AutomateForm
      character={character}
      campaign={campaign}
      entries={loaded.value.entries}
      items={loaded.value.items}
      onCancel={onCancel}
      onAutomate={(toggle, context) => {
        onAutomate(toggle, context, loaded.value.entries);
      }}
    />
  );
}

// Two steps in one dialog: the entries, then the choices they bring when there are any.
function AutomateForm({
  character,
  campaign,
  entries,
  items,
  onCancel,
  onAutomate,
}: {
  character: Character;
  campaign: Campaign;
  entries: readonly LibraryEntry[];
  items: readonly Item[];
  onCancel: () => void;
  onAutomate: (toggle: AutomatedToggle, context: ChangeContext) => void;
}) {
  const { t } = useTranslation();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<AutomateForm>(() => automateFormFrom(character, entries));
  const [missing, setMissing] = useState<readonly number[]>([]);
  const [picking, setPicking] = useState<AutomatedToggle | null>(null);
  const [tooMany, setTooMany] = useState(false);
  const rules = useMemo<Rules>(() => ({ library: libraryOf(entries, rulesOnIn(campaign)), entries }), [entries, campaign]);
  const context = useMemo<ChangeContext>(() => ({ library: rules.library, items }), [rules, items]);
  const parsed = useMemo(() => parseAutomateForm(form, entries), [form, entries]);
  const start = useMemo(() => (parsed.ok ? fillInStep(character, parsed.toggle, context) : null), [parsed, character, context]);
  const startChoices = useMemo(() => (start === null ? [] : fillInChoices(start, start.sheet.choices, rules.library)), [start, rules]);
  const step = useMemo(() => (picking === null ? null : fillInStep(character, picking, context)), [picking, character, context]);
  const stepChoices = step === null || start === null ? [] : fillInChoices(step, start.sheet.choices, rules.library);
  const onPicks = picking !== null;
  const shownStep = useRef(onPicks);
  const none: Choice = { value: '', label: t('automation.toggle.none') };
  const choicesOf = (list: readonly LibraryEntry[]): Choice[] => [none, ...list.map((entry) => ({ value: entry.id, label: entry.entry.name }))];

  useEffect(() => {
    if (shownStep.current !== onPicks) {
      shownStep.current = onPicks;
      bodyRef.current?.focus();
    }
  }, [onPicks]);

  function submit() {
    if (picking !== null) {
      if (step !== null && picksOver(stepChoices, step.build, rules.library)) {
        setTooMany(true);
      } else {
        onAutomate(picking, context);
      }
      return;
    }
    if (!parsed.ok) {
      setMissing(parsed.missingClasses);
    } else if (startChoices.length === 0) {
      onAutomate(parsed.toggle, context);
    } else {
      setPicking(parsed.toggle);
    }
  }

  return (
    <FormDialog
      title={t('automation.toggle.automateTitle')}
      cancelLabel={t('actions.cancel')}
      submitLabel={picking === null && startChoices.length > 0 ? t('automation.toggle.next') : t('automation.toggle.automate')}
      {...(picking === null ? {} : { refusal: tooMany ? t('automation.toggle.tooMany') : null })}
      extraAction={
        picking !== null && (
          <button
            type="button"
            className={styles.back}
            onClick={() => {
              setPicking(null);
              setTooMany(false);
            }}
          >
            {t('automation.toggle.back')}
          </button>
        )
      }
      onSubmit={submit}
      onCancel={onCancel}
    >
      <div ref={bodyRef} tabIndex={-1} className={styles.body}>
        {picking !== null && step !== null ? (
          <>
            <p className={styles.text}>{t('automation.toggle.picksText')}</p>
            {stepChoices.map((choice) => (
              <ChoiceStep
                key={choice.key}
                choice={choice}
                sheet={step.sheet}
                build={step.build}
                rules={rules}
                campaignId={campaign.id}
                onChange={(picks) => {
                  setPicking(withStepPicks(picking, withChoicePicks(step.build, choice, picks)));
                  setTooMany(false);
                }}
              />
            ))}
          </>
        ) : (
          <>
            <p className={styles.text}>{t('automation.toggle.automateText')}</p>
            <SelectField
              label={t('automation.toggle.race')}
              value={form.race}
              choices={choicesOf(entriesOfType(entries, 'race'))}
              onChange={(race) => {
                setForm((current) => ({ ...current, race, subrace: '' }));
              }}
            />
            {subraceRows(entries, form).map(({ parent, options, picked, none }) => (
              <SelectField
                key={parent.id}
                label={parent.type === 'race' ? t('automation.toggle.subrace') : t('automation.toggle.subraceOf', { name: parent.entry.name })}
                value={picked ?? form.subrace}
                choices={choicesOf(options)}
                onChange={(subrace) => {
                  setForm((current) => ({ ...current, subrace: subrace === '' ? none : subrace }));
                }}
              />
            ))}
            <SelectField
              label={t('automation.toggle.background')}
              value={form.background}
              choices={choicesOf(entriesOfType(entries, 'background'))}
              onChange={(background) => {
                setForm((current) => ({ ...current, background }));
              }}
            />
            {form.classes.map((row, index) => {
              const number = index + 1;
              const subclasses = subclassesOf(entries, row.class);
              const change = (patch: Partial<AutomateForm['classes'][number]>) => {
                setForm((current) => ({
                  ...current,
                  classes: current.classes.map((candidate, position) => (position === index ? { ...candidate, ...patch } : candidate)),
                }));
                setMissing((current) => current.filter((position) => position !== index));
              };
              return (
                <div key={index} className={styles.classRow}>
                  <SelectField
                    label={t('automation.toggle.classRow', { number, level: character.classes[index]?.level ?? 1 })}
                    value={row.class}
                    choices={choicesOf(entriesOfType(entries, 'class'))}
                    onChange={(cls) => {
                      change({ class: cls, subclass: '' });
                    }}
                  />
                  {missing.includes(index) && (
                    <p role="status" className={styles.error}>
                      {t('automation.toggle.pickClass')}
                    </p>
                  )}
                  {subclasses.length > 0 && (
                    <SelectField
                      label={t('automation.toggle.subclass', { number })}
                      value={row.subclass}
                      choices={choicesOf(subclasses)}
                      onChange={(subclass) => {
                        change({ subclass });
                      }}
                    />
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </FormDialog>
  );
}
