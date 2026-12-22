import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayButton } from '@/characters/PlayButton';
import { Section } from '@/characters/Section';
import type { SaveChange } from '@/characters/sheetTypes';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { CHARACTER_LIMITS, type Character, type SpellSet } from '@/domain/character';
import type { FieldIssue } from '@/domain/characterInput';
import { newId } from '@/domain/id';
import { DialogField } from '@/gear/DialogField';
import { useBackToClose } from '@/hooks/useBackToClose';
import { PreparedOverDialog } from './PreparedOverDialog';
import { canAddSet, fitsInSet, parseSetName, preparedSpellIds, renamedSet, savedSet, setNamed, withoutSet } from './spellSets';
import type { PrepareChange } from './SpellsTab';
import styles from './SpellSetsSection.module.scss';

interface SpellSetsSectionProps {
  character: Character;
  playValues: boolean;
  save: SaveChange;
  // The lines of the classes a change leaves over their maximum to prepare; null without the rules.
  overLines: ((change: PrepareChange) => string[]) | null;
}

type DialogState =
  | { kind: 'over'; set: SpellSet; lines: string[] }
  | { kind: 'save' }
  | { kind: 'replace'; name: string; set: SpellSet }
  | { kind: 'rename'; set: SpellSet }
  | { kind: 'delete'; set: SpellSet };

export function SpellSetsSection({ character, playValues, save, overLines }: SpellSetsSectionProps) {
  const { t } = useTranslation();
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [status, setStatus] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const controls = useRef(new Map<string, HTMLButtonElement>());
  const focusAfter = useRef<string | null>(null);
  const limitId = useId();
  const dialog = useBackToClose(() => {
    focusAfter.current = openerOf(dialogState);
  });
  const { spellSets } = character;
  const prepared = preparedSpellIds(character.spells);
  const canAdd = canAddSet(spellSets);

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'save') {
      saveRef.current?.focus();
    } else if (target === 'heading') {
      headingRef.current?.focus();
    } else if (target !== null) {
      controls.current.get(target)?.focus();
    }
  });

  function register(key: string, element: HTMLButtonElement | null) {
    if (element === null) {
      controls.current.delete(key);
    } else {
      controls.current.set(key, element);
    }
  }

  function saveSets(sets: readonly SpellSet[]) {
    save({ field: 'spellSets', value: sets });
  }

  function prepare(set: SpellSet) {
    save({ field: 'prepareSet', setId: set.id });
    setStatus(t('automation.sets.prepared', { name: set.name }));
  }

  function open(state: DialogState) {
    setDialogState(state);
    setStatus('');
    dialog.open();
  }

  async function close(focus: string | null) {
    focusAfter.current = focus;
    await dialog.close();
    setDialogState(null);
  }

  return (
    <Section title={t('automation.sets.title')} headingRef={headingRef}>
      <div className={styles.card}>
        {spellSets.length === 0 ? (
          <p className={styles.none}>{t('automation.sets.empty')}</p>
        ) : (
          <ul className={styles.list}>
            {spellSets.map((set) => (
              <li key={set.id} className={styles.row}>
                <span className={styles.name}>{set.name}</span>
                <span className={styles.count}>{t('automation.sets.count', { count: set.spellIds.length })}</span>
                {playValues && (
                  <span className={styles.actions}>
                    <button
                      ref={(element) => {
                        register(`prepare:${set.id}`, element);
                      }}
                      type="button"
                      className={styles.action}
                      aria-label={t('automation.sets.prepareLabel', { name: set.name })}
                      onClick={() => {
                        const lines = overLines?.({ field: 'prepareSet', setId: set.id }) ?? [];
                        if (lines.length > 0) {
                          open({ kind: 'over', set, lines });
                        } else {
                          prepare(set);
                        }
                      }}
                    >
                      {t('automation.sets.prepare')}
                    </button>
                    <button
                      ref={(element) => {
                        register(`rename:${set.id}`, element);
                      }}
                      type="button"
                      className={styles.action}
                      aria-label={t('automation.sets.renameLabel', { name: set.name })}
                      onClick={() => {
                        open({ kind: 'rename', set });
                      }}
                    >
                      {t('actions.rename')}
                    </button>
                    <button
                      ref={(element) => {
                        register(`delete:${set.id}`, element);
                      }}
                      type="button"
                      className={styles.action}
                      aria-label={t('automation.sets.deleteLabel', { name: set.name })}
                      onClick={() => {
                        open({ kind: 'delete', set });
                      }}
                    >
                      {t('actions.delete')}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p role="status" className={styles.status}>
          {status}
        </p>
      </div>
      {playValues && (
        <div className={styles.add}>
          <PlayButton
            className={styles.addButton}
            off={!canAdd}
            buttonRef={saveRef}
            {...(canAdd ? {} : { describedBy: limitId })}
            onPress={() => {
              open({ kind: 'save' });
            }}
          >
            {t('automation.sets.saveAs')}
          </PlayButton>
          {!canAdd && (
            <p id={limitId} className={styles.limit}>
              {t('automation.sets.limit', { max: CHARACTER_LIMITS.spellSetsMax })}
            </p>
          )}
        </div>
      )}
      {dialog.isOpen && dialogState?.kind === 'over' && (
        <PreparedOverDialog
          name={dialogState.set.name}
          lines={dialogState.lines}
          onCancel={() => {
            void close(`prepare:${dialogState.set.id}`);
          }}
          onConfirm={() => {
            prepare(dialogState.set);
            void close(`prepare:${dialogState.set.id}`);
          }}
        />
      )}
      {dialog.isOpen && dialogState?.kind === 'save' && (
        <NameDialog
          title={t('automation.sets.saveAs')}
          initial=""
          refusal={fitsInSet(prepared) ? null : t('automation.sets.tooMany', { max: CHARACTER_LIMITS.spellSetIdsMax })}
          onCancel={() => {
            void close('save');
          }}
          onSave={(name) => {
            const same = setNamed(spellSets, name);
            if (same !== undefined) {
              setDialogState({ kind: 'replace', name, set: same });
              return;
            }
            saveSets(savedSet(spellSets, name, prepared, newId()));
            void close('save');
          }}
        />
      )}
      {dialog.isOpen && dialogState?.kind === 'replace' && (
        <ConfirmDialog
          title={t('automation.sets.replaceTitle', { name: dialogState.set.name })}
          message={t('automation.sets.replaceText')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('automation.sets.replace'),
              kind: 'main',
              onSelect: () => {
                saveSets(savedSet(spellSets, dialogState.name, prepared, newId()));
                void close('save');
              },
            },
          ]}
          onCancel={() => {
            void close('save');
          }}
        />
      )}
      {dialog.isOpen && dialogState?.kind === 'rename' && (
        <NameDialog
          title={t('automation.sets.renameLabel', { name: dialogState.set.name })}
          initial={dialogState.set.name}
          refusal={null}
          taken={(name) => setNamed(spellSets, name, dialogState.set.id) !== undefined}
          onCancel={() => {
            void close(`rename:${dialogState.set.id}`);
          }}
          onSave={(name) => {
            saveSets(renamedSet(spellSets, dialogState.set.id, name));
            void close(`rename:${dialogState.set.id}`);
          }}
        />
      )}
      {dialog.isOpen && dialogState?.kind === 'delete' && (
        <ConfirmDialog
          title={t('automation.sets.deleteTitle', { name: dialogState.set.name })}
          message={t('spells.deleteForGood')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('actions.delete'),
              kind: 'danger',
              onSelect: () => {
                saveSets(withoutSet(spellSets, dialogState.set.id));
                void close('heading');
              },
            },
          ]}
          onCancel={() => {
            void close(`delete:${dialogState.set.id}`);
          }}
        />
      )}
    </Section>
  );
}

function openerOf(state: DialogState | null): string | null {
  switch (state?.kind) {
    case 'over':
      return `prepare:${state.set.id}`;
    case 'rename':
    case 'delete':
      return `${state.kind}:${state.set.id}`;
    case 'save':
    case 'replace':
      return 'save';
    default:
      return null;
  }
}

function NameDialog({
  title,
  initial,
  refusal,
  taken,
  onCancel,
  onSave,
}: {
  title: string;
  initial: string;
  refusal: string | null;
  taken?: (name: string) => boolean;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial);
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const [nameTaken, setNameTaken] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      refusal={refusal ?? (nameTaken ? t('automation.sets.nameTaken') : null)}
      onSubmit={() => {
        const parsed = parseSetName(name);
        if (!parsed.ok) {
          setIssue(parsed.issue);
          nameRef.current?.focus();
          return;
        }
        if (taken?.(parsed.value) === true) {
          setNameTaken(true);
          return;
        }
        if (refusal === null) {
          onSave(parsed.value);
        }
      }}
      onCancel={onCancel}
    >
      <DialogField
        label={t('automation.sets.name')}
        value={name}
        issue={issue}
        inputRef={nameRef}
        onChange={(value) => {
          setName(value);
          setIssue(undefined);
          setNameTaken(false);
        }}
      />
    </FormDialog>
  );
}
