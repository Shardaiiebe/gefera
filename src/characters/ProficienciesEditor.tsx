import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CHARACTER_LIMITS,
  PROFICIENCY_LISTS,
  type Proficiencies,
  type ProficiencyChange,
  type ProficiencyList,
  type ToolProficiency,
} from '@/domain/character';
import { toolProficiencyFromEntry } from '@/domain/libraryCopy';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import {
  addEntryRow,
  BLANK_TOOL,
  canAddEntryRow,
  changeEntryRow,
  entryRowsFrom,
  listEntries,
  parseExtraEntry,
  removeEntryRow,
  toolEntries,
  WEAPON_GROUP_ENTRIES,
  weaponGroupsToAdd,
  type EntryRows,
} from '@/domain/proficiencyInput';
import { useBackToClose } from '@/hooks/useBackToClose';
import { AddChoiceDialog, type AddGroupChoice } from '@/library/AddChoiceDialog';
import { LibraryPickerDialog } from '@/library/LibraryPickerDialog';
import { isWeaponEntry, LANGUAGE_TYPES, proficiencySummary, TOOL_TYPES, WEAPON_TYPES } from '@/library/libraryView';
import { ABILITIES, type Ability } from '@/rules/abilities';
import { toolBonusText, type ToolProficiencyLevel } from '@/rules/tools';
import { Stat } from './Stat';
import { ValidatedField } from './ValidatedField';
import styles from './ProficienciesEditor.module.scss';

export type SaveProficiencyChange = (change: ProficiencyChange) => void;

export type ProficiencyGroup = 'tools' | ProficiencyList;

interface ProficienciesEditorProps {
  campaignId: string;
  proficiencies: Proficiencies;
  abilityScores: Readonly<Record<Ability, number | null>>;
  proficiencyBonus: number | null;
  before?: Readonly<Record<ProficiencyGroup, ReactNode>>;
  grantedWeapons?: readonly string[];
  // The name of the pick that isn't working whose grant of an entry hides it, so the entry is refused.
  lapsedSource?: (group: ProficiencyGroup, name: string) => string | null;
  save: SaveProficiencyChange;
}

interface ListPicker {
  campaignId: string;
  title: string;
  types: readonly EntryType[];
  only?: (entry: LibraryEntry) => boolean;
  groups?: (taken: readonly string[]) => readonly ListGroup[];
}

interface ListGroup {
  label: string;
  entry: string;
}

interface AddedLine {
  group: ProficiencyGroup;
  name: string;
}

type SetAdded = (name: string | null) => void;

type LapsedSource = (name: string) => string | null;

const TOOL_LEVELS: readonly ToolProficiencyLevel[] = ['proficient', 'expertise'];

const NO_ABILITY = '';

export function ProficienciesEditor({
  campaignId,
  proficiencies,
  abilityScores,
  proficiencyBonus,
  before,
  grantedWeapons = [],
  lapsedSource,
  save,
}: ProficienciesEditorProps) {
  const { t } = useTranslation();
  const [added, setAdded] = useState<AddedLine | null>(null);
  const lapsedIn =
    (group: ProficiencyGroup): LapsedSource =>
    (name) =>
      lapsedSource?.(group, name) ?? null;

  function listPicker(list: ProficiencyList): ListPicker | null {
    switch (list) {
      case 'languages':
        return { campaignId, title: t('library.pickLanguage'), types: LANGUAGE_TYPES };
      case 'weapons':
        return {
          campaignId,
          title: t('library.pickWeapon'),
          types: WEAPON_TYPES,
          only: isWeaponEntry,
          groups: (taken) =>
            weaponGroupsToAdd([...grantedWeapons, ...taken]).map((group) => ({
              label: t(`sheet.weaponGroups.${group}`),
              entry: WEAPON_GROUP_ENTRIES[group],
            })),
        };
      case 'armor':
        return null;
    }
  }

  function addedProps(group: ProficiencyGroup): { added: string | null; setAdded: SetAdded } {
    return {
      added: added?.group === group ? added.name : null,
      setAdded: (name) => {
        setAdded(name === null ? null : { group, name });
      },
    };
  }

  return (
    <div className={styles.groups}>
      <ToolsEditor
        campaignId={campaignId}
        tools={proficiencies.tools}
        abilityScores={abilityScores}
        proficiencyBonus={proficiencyBonus}
        before={before?.tools}
        lapsedSource={lapsedIn('tools')}
        save={save}
        {...addedProps('tools')}
      />
      {PROFICIENCY_LISTS.map((list) => (
        <ListEditor
          key={list}
          list={list}
          entries={proficiencies[list]}
          picker={listPicker(list)}
          before={before?.[list]}
          lapsedSource={lapsedIn(list)}
          save={save}
          {...addedProps(list)}
        />
      ))}
    </div>
  );
}

function ToolsEditor({
  campaignId,
  tools,
  abilityScores,
  proficiencyBonus,
  before,
  lapsedSource,
  save,
  added,
  setAdded,
}: {
  campaignId: string;
  tools: readonly ToolProficiency[];
  abilityScores: Readonly<Record<Ability, number | null>>;
  proficiencyBonus: number | null;
  before: ReactNode;
  lapsedSource: LapsedSource;
  save: SaveProficiencyChange;
  added: string | null;
  setAdded: SetAdded;
}) {
  const { t } = useTranslation();
  const radioName = useId();
  const selectId = useId();
  const { state, edit } = useEntryRows(tools);
  const { addRef, focusAddNext } = useFocusAddAfterRemove();

  function update(change: (current: EntryRows<ToolProficiency>) => EntryRows<ToolProficiency>) {
    save({ field: 'tools', value: toolEntries(edit(change)) });
  }

  return (
    <Group title={t('sheet.tools')}>
      {before}
      {state.rows.map((row, index) => {
        const number = index + 1;
        const bonus = toolBonusText(row.value, abilityScores, proficiencyBonus);
        const abilityId = `${selectId}-${String(row.key)}`;
        return (
          <fieldset key={row.key} className={styles.tool}>
            <legend className={styles.legend}>{t('sheet.toolRow', { number })}</legend>
            <div className={styles.field}>
              <ValidatedField
                label={t('sheet.toolName')}
                savedText={row.value.name}
                parse={(text) => parseExtraEntry(text, lapsedSource)}
                onValid={(name) => {
                  update((current) => changeEntryRow(current, row.key, (tool) => ({ ...tool, name })));
                }}
              />
            </div>
            <div className={styles.ability}>
              <label htmlFor={abilityId} className={styles.abilityLabel}>
                {t('sheet.toolAbility')}
              </label>
              <select
                id={abilityId}
                className={styles.select}
                value={row.value.ability ?? NO_ABILITY}
                onChange={(event) => {
                  const ability = ABILITIES.find((candidate) => candidate === event.target.value) ?? null;
                  update((current) => changeEntryRow(current, row.key, (tool) => ({ ...tool, ability })));
                }}
              >
                <option value={NO_ABILITY}>{t('sheet.noAbility')}</option>
                {ABILITIES.map((ability) => (
                  <option key={ability} value={ability}>
                    {t(`abilities.${ability}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.levels}>
              <fieldset className={styles.levelGroup}>
                <legend className={styles.levelLegend}>{t('sheet.toolLevel.label')}</legend>
                <div className={styles.levelOptions}>
                  {TOOL_LEVELS.map((level) => (
                    <label key={level} className={styles.level}>
                      <input
                        type="radio"
                        name={`${radioName}-${String(row.key)}`}
                        value={level}
                        checked={row.value.proficiency === level}
                        onChange={() => {
                          update((current) =>
                            changeEntryRow(current, row.key, (tool) => ({ ...tool, proficiency: level })),
                          );
                        }}
                      />
                      {t(`sheet.toolLevel.${level}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              {bonus !== null && <Stat label={t('sheet.toolBonus')} value={bonus} />}
            </div>
            <RemoveButton
              label={t('sheet.removeTool', { number })}
              onRemove={() => {
                update((current) => removeEntryRow(current, row.key));
                focusAddNext();
              }}
            />
          </fieldset>
        );
      })}
      <LibraryAddButton
        addRef={addRef}
        label={t('sheet.addTool')}
        picker={{ campaignId, title: t('library.pickTool'), types: TOOL_TYPES }}
        taken={state.rows.map((row) => row.value.name)}
        lapsedSource={lapsedSource}
        full={!canAddEntryRow(state)}
        added={added}
        setAdded={setAdded}
        onOwn={() => {
          edit((current) => addEntryRow(current, BLANK_TOOL));
        }}
        onPick={(entry) => {
          if (entry.type === 'tool') {
            update((current) => addEntryRow(current, toolProficiencyFromEntry(entry)));
          }
        }}
      />
    </Group>
  );
}

function ListEditor({
  list,
  entries,
  picker,
  before,
  lapsedSource,
  save,
  added,
  setAdded,
}: {
  list: ProficiencyList;
  entries: readonly string[];
  picker: ListPicker | null;
  before: ReactNode;
  lapsedSource: LapsedSource;
  save: SaveProficiencyChange;
  added: string | null;
  setAdded: SetAdded;
}) {
  const { t } = useTranslation();
  const { state, edit } = useEntryRows(entries);
  const { addRef, focusAddNext } = useFocusAddAfterRemove();
  const label = t(`sheet.proficiencyLists.${list}.add`);
  const full = !canAddEntryRow(state);
  const taken = state.rows.map((row) => row.value);

  function update(change: (current: EntryRows<string>) => EntryRows<string>) {
    save({ field: 'proficiencyList', list, value: listEntries(edit(change)) });
  }

  return (
    <Group title={t(`sheet.proficiencyLists.${list}.title`)}>
      {before}
      {state.rows.map((row, index) => {
        const number = index + 1;
        return (
          <div key={row.key} className={styles.entry}>
            <div className={styles.field}>
              <ValidatedField
                label={t(`sheet.proficiencyLists.${list}.entry`, { number })}
                savedText={row.value}
                parse={(text) => parseExtraEntry(text, lapsedSource)}
                onValid={(value) => {
                  update((current) => changeEntryRow(current, row.key, () => value));
                }}
              />
            </div>
            <RemoveButton
              label={t(`sheet.proficiencyLists.${list}.remove`, { number })}
              onRemove={() => {
                update((current) => removeEntryRow(current, row.key));
                focusAddNext();
              }}
            />
          </div>
        );
      })}
      {picker === null ? (
        <AddButton
          ref={addRef}
          label={label}
          full={full}
          onAdd={() => {
            edit((current) => addEntryRow(current, ''));
          }}
        />
      ) : (
        <LibraryAddButton
          addRef={addRef}
          label={label}
          picker={picker}
          taken={taken}
          groups={(picker.groups?.(taken) ?? []).map(({ label: groupLabel, entry }) => ({
            label: groupLabel,
            onSelect: () => {
              update((current) => addEntryRow(current, entry));
            },
          }))}
          lapsedSource={lapsedSource}
          full={full}
          added={added}
          setAdded={setAdded}
          onOwn={() => {
            edit((current) => addEntryRow(current, ''));
          }}
          onPick={(entry) => {
            update((current) => addEntryRow(current, entry.entry.name));
          }}
        />
      )}
    </Group>
  );
}

type AddStep = 'choose' | 'library';

function LibraryAddButton({
  addRef,
  label,
  picker,
  taken,
  groups = [],
  lapsedSource,
  full,
  added,
  setAdded,
  onOwn,
  onPick,
}: {
  addRef: RefObject<HTMLButtonElement | null>;
  label: string;
  picker: ListPicker;
  taken: readonly string[];
  groups?: readonly AddGroupChoice[];
  lapsedSource: LapsedSource;
  full: boolean;
  added: string | null;
  setAdded: SetAdded;
  onOwn: () => void;
  onPick: (entry: LibraryEntry) => void;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState<AddStep>('choose');
  const [refusal, setRefusal] = useState<string | null>(null);
  const focusAdd = useRef(false);
  const dialog = useBackToClose(() => {
    focusAdd.current = true;
  });

  useEffect(() => {
    if (!focusAdd.current) {
      return;
    }
    focusAdd.current = false;
    addRef.current?.focus();
  });

  function close() {
    focusAdd.current = true;
    void dialog.close();
  }

  return (
    <>
      <AddButton
        ref={addRef}
        label={label}
        full={full}
        onAdd={() => {
          if (full) {
            return;
          }
          setStep('choose');
          setAdded(null);
          setRefusal(null);
          dialog.open();
        }}
      >
        <p role="status" className={styles.added}>
          {added === null ? '' : t('library.added', { name: added })}
        </p>
      </AddButton>
      {dialog.isOpen &&
        (step === 'choose' ? (
          <AddChoiceDialog
            title={label}
            groups={groups.map((group) => ({
              label: group.label,
              onSelect: () => {
                group.onSelect();
                setAdded(group.label);
                close();
              },
            }))}
            onOwn={() => {
              close();
              onOwn();
            }}
            onLibrary={() => {
              setStep('library');
            }}
            onCancel={close}
          />
        ) : (
          <LibraryPickerDialog
            campaignId={picker.campaignId}
            title={picker.title}
            types={picker.types}
            filters={null}
            {...(picker.only === undefined ? {} : { only: picker.only })}
            taken={taken}
            summarize={proficiencySummary}
            refusal={refusal}
            onPick={(entry) => {
              const name = entry.entry.name;
              const source = lapsedSource(name);
              if (source !== null) {
                setRefusal(t('sheet.lapsedGrant', { name, source }));
                return;
              }
              onPick(entry);
              setAdded(entry.entry.name);
              close();
            }}
            onCancel={close}
          />
        ))}
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.group}>
      <h3 className={styles.heading}>{title}</h3>
      {children}
    </div>
  );
}

function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      className={styles.remove}
      aria-label={label}
      onClick={onRemove}
    >
      {t('sheet.remove')}
    </button>
  );
}

function AddButton({
  ref,
  label,
  full,
  onAdd,
  children,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  label: string;
  full: boolean;
  onAdd: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const limitId = useId();

  return (
    <div className={styles.add}>
      <button
        ref={ref}
        type="button"
        className={styles.addButton}
        aria-disabled={full ? true : undefined}
        aria-describedby={full ? limitId : undefined}
        onClick={onAdd}
      >
        {label}
      </button>
      {full && (
        <p id={limitId} className={styles.limit}>
          {t('sheet.entryLimit', { max: CHARACTER_LIMITS.proficiencyEntriesMax })}
        </p>
      )}
      {children}
    </div>
  );
}

function useEntryRows<T>(values: readonly T[]) {
  // The rows start from the saved values; while the editor is open it is their only writer.
  const [state, setState] = useState(() => entryRowsFrom(values));
  // A field's blur restore and a removal can run in one click, so each edit builds on the one before.
  const latest = useRef(state);

  return {
    state,
    edit: (change: (current: EntryRows<T>) => EntryRows<T>): EntryRows<T> => {
      const next = change(latest.current);
      latest.current = next;
      setState(next);
      return next;
    },
  };
}

// The focused Remove button is gone after a removal, so focus moves to the group's Add button.
function useFocusAddAfterRemove() {
  const addRef = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);

  useEffect(() => {
    if (!pending.current) {
      return;
    }
    pending.current = false;
    addRef.current?.focus();
  });

  return {
    addRef,
    focusAddNext: () => {
      pending.current = true;
    },
  };
}
