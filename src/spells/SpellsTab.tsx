import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayButton } from '@/characters/PlayButton';
import { Section } from '@/characters/Section';
import type { SaveChange } from '@/characters/sheetTypes';
import { BringUpPicker } from '@/companions/BringUpPicker';
import { useBringUp, type BringUpFlow, type BringUpPick, type BringUpRules } from '@/companions/useBringUp';
import { DownArrowIcon } from '@/components/icons/icons';
import { BUILD_LIMITS, type Character, type CharacterChange } from '@/domain/character';
import { newId } from '@/domain/id';
import { slugOf } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { addsSpell, withSavedSpell } from '@/domain/listSpells';
import { libraryRefOf, type LibraryEntry, type LibraryRef } from '@/domain/pack';
import { PLAY_LIMITS, playStateOf, type Spell } from '@/domain/play';
import { useSheetRolls } from '@/dice/sheetRolls';
import { SpellRollDialog } from '@/dice/SpellRollDialog';
import { canAddSpell, holdsSpell, withoutSpell, withSpell } from '@/domain/spellInput';
import type { LiveValue } from '@/hooks/liveValueState';
import { useBackToClose } from '@/hooks/useBackToClose';
import { AddChoiceDialog } from '@/library/AddChoiceDialog';
import { LibraryPickerDialog, type PickerNarrow } from '@/library/LibraryPickerDialog';
import { searchNeedle, SPELL_TYPES } from '@/library/libraryView';
import { summonsGrantOf } from '@/rules/bringUp';
import type { CompanionGrant } from '@/rules/companionGrants';
import type { LapsedRows, ListSpell } from '@/rules/derive';
import { NO_LAPSED_ROWS, shownRows } from '@/rules/lapsedRows';
import type { PreparedOver } from '@/rules/preparedOver';
import { bookCopyable, bookFull, withBookSpell } from '@/rules/spellbook';
import { endConcentration, type TemporaryGain } from '@/rules/spellcasting';
import { onSpellList, type SpellList } from '@/rules/spellList';
import type { AfterCastRoll } from '@/rules/spellRolls';
import { CastDialog } from './CastDialog';
import { PreparedOverDialog } from './PreparedOverDialog';
import { saveCastTemporary } from './saveCastTemporary';
import { SlotsSection } from './SlotsSection';
import { SpellDialog } from './SpellDialog';
import { activeFilters, chipAfterRemoval, filterKey, spellFilterFacts, spellMatches, withoutFilter, type FilterChoice } from './spellFilter';
import { ActiveFilterChips, SpellFilterBar } from './SpellFilterBar';
import { SpellFilterDialog } from './SpellFilterDialog';
import { useSpellFilters } from './spellFilterStore';
import { SpellRow, type RegisterControl, type SpellRowActions } from './SpellRow';
import { SpellSetsSection } from './SpellSetsSection';
import { SpellViewDialog } from './SpellViewDialog';
import type { RowDetails, SpellDetails } from './spellDetails';
import type { SpellLineSource } from './spellLineText';
import {
  aboveHighestSlot,
  castable,
  highestSlotLevel,
  overBoxLines,
  overDialogLines,
  shownGroups,
  shownSpells,
  spellLevelText,
  summonsWaitText,
  temporaryGainText,
  type CountsForChoice,
  type ShownSpell,
} from './spellView';
import { useManualSpellEntries, type EntryOf } from './useManualSpellEntries';
import styles from './SpellsTab.module.scss';

export interface BookRules {
  key: string;
  name: string;
  list: SpellList;
  maxLevel: number;
  known: string[];
  held: string[];
}

export type PrepareChange = Extract<CharacterChange, { field: 'spellPrepared' | 'prepareListSpell' | 'prepareSet' }>;

// A prepare, a save from the spell dialog, or a copy into a spellbook.
export type OverChange = PrepareChange | Extract<CharacterChange, { field: 'spells' | 'build' }>;

export interface SpellRules {
  // The source of a spell from the rules, which its dialog shows instead of the player's fields.
  fromOf: (spell: Spell) => string | null;
  // In a multiclass a list or player row also names the class it counts for.
  rowFrom: (row: ShownSpell) => string | null;
  // "Cleric list" for a list spell, which opens in the dialog's from-the-rules form.
  listFrom: (row: ShownSpell) => string | null;
  countsFor: (spell: Spell) => CountsForChoice[] | null;
  readyOutsideClass: (spell: Spell) => boolean;
  counts: string[];
  listSpells: readonly ListSpell[];
  preparesFromList: boolean;
  multiclass: boolean;
  over: PreparedOver[];
  overAfter: (change: OverChange) => PreparedOver[];
  // The lists of the classes that don't prepare from their whole list; null when every class does.
  listNarrow: SpellList | null;
  books: BookRules[];
  // Takes a spell the player put in a class's book back out; null for any other row.
  removeFromBook: (spell: Spell) => (() => void) | null;
  // Rows of picks whose requirement fails: kept, not shown.
  lapsed: LapsedRows;
  // The pick that isn't working whose spell the library spell `ref` names, which keeps it from being added by hand.
  lapsedSource: (ref: LibraryRef | null) => string | null;
  // The library spell a row was copied from, null for one added by hand.
  entryOf: EntryOf;
  castLineOf: (spell: Spell) => SpellLineSource | null;
  // Null for a spell without a library entry. Read once per sheet, so a row gets the same details while it stays.
  detailsOf: (spell: Spell) => SpellDetails | null;
}

interface SpellsTabProps {
  character: Character;
  editing: boolean;
  playValues: boolean;
  // The character is in a form that can't cast spells.
  castOff: boolean;
  rules: SpellRules | null;
  rulesFailed: boolean;
  // The companions the sheet grants, which tell a spell that summons also while the companions load.
  grants: readonly CompanionGrant[];
  // Whether the companions have loaded, which a spell that summons needs before it casts.
  companions: LiveValue<unknown>['status'];
  summons: BringUpRules | null;
  save: SaveChange;
  ended: string | null;
  onEnded: (ended: string | null) => void;
}

type AddStep = 'choose' | 'library' | 'own';

type DialogState =
  | { kind: 'cast'; spell: Spell }
  | { kind: 'roll'; spell: Spell; roll: AfterCastRoll }
  | BringingUp
  | { kind: 'add'; step: AddStep }
  | { kind: 'view'; spell: Spell }
  | { kind: 'edit'; spell: Spell; from: string | null; countsFor: CountsForChoice[] | null }
  | { kind: 'book'; book: BookRules }
  | { kind: 'over'; change: OverChange; name: string; lines: string[]; focusKey: string; added: string | null }
  | { kind: 'filters' };

// The creature pick of a cast that waits for it, with what follows once saved.
type BringingUp = { kind: 'bringUp'; spell: Spell; pick: BringUpPick; ended: string | null; temporary: TemporaryGain | null; roll: AfterCastRoll | null };

type FocusRequest = { kind: 'control'; key: string } | { kind: 'group'; level: number } | { kind: 'slots' } | { kind: 'list' };

const ADD_KEY = 'add';
const FILTER_KEY = 'filters';
const NO_LIST_SPELLS: readonly ListSpell[] = [];

function openerOf(state: DialogState): FocusRequest {
  switch (state.kind) {
    case 'add':
      return { kind: 'control', key: ADD_KEY };
    case 'book':
      return { kind: 'control', key: bookKey(state.book) };
    case 'over':
      return { kind: 'control', key: state.focusKey };
    case 'cast':
    case 'roll':
    case 'bringUp':
      return { kind: 'control', key: `cast:${state.spell.id}` };
    case 'view':
      return { kind: 'control', key: `view:${state.spell.id}` };
    case 'edit':
      return { kind: 'control', key: `edit:${state.spell.id}` };
    case 'filters':
      return { kind: 'control', key: FILTER_KEY };
  }
}

function bookKey(book: BookRules): string {
  return `book:${book.key}`;
}

function groupKey(level: number): string {
  return `group:${String(level)}`;
}

function chipKey(choice: FilterChoice): string {
  return `chip:${filterKey(choice)}`;
}

export function SpellsTab({ character, editing, playValues, castOff, rules, rulesFailed, grants, companions, summons, save, ended, onEnded }: SpellsTabProps) {
  const { t } = useTranslation();
  const bringUp = useBringUp(character, summons, save);
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [folded, setFolded] = useState<ReadonlySet<number>>(() => new Set());
  const slotsHeadingRef = useRef<HTMLHeadingElement>(null);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const controls = useRef(new Map<string, HTMLElement>());
  const focusRequest = useRef<FocusRequest | null>(null);
  const rowHandlers = useRef<SpellRowActions | null>(null);
  const limitId = useId();
  const bookLimitId = useId();
  const dialog = useBackToClose(() => {
    if (dialogState !== null) {
      focusRequest.current = openerOf(dialogState);
    }
  });
  const { concentration, archived } = character;
  const full = !canAddSpell(character.spells);
  const fromList = rules !== null && !archived && rules.preparesFromList;
  const listSpells = fromList ? rules.listSpells : NO_LIST_SPELLS;
  const lapsed = rules?.lapsed ?? NO_LAPSED_ROWS;
  const manual = useManualSpellEntries(character.build === null);
  const entryOf = rules?.entryOf ?? manual.entryOf;
  const detailsOf = rules?.detailsOf ?? manual.detailsOf;
  const waiting = character.build === null ? manual.loading : rules === null && !rulesFailed;
  const heldSpells = useMemo(() => shownRows(character.spells, lapsed.spells), [character.spells, lapsed]);
  const rows = useMemo(() => shownSpells(heldSpells, listSpells), [heldSpells, listSpells]);
  const [storedFilters, updateFilters] = useSpellFilters(character.id);
  // Prepared only stays stored but is off while no class prepares from its whole list.
  const filters = useMemo(() => (fromList ? storedFilters : { ...storedFilters, preparedOnly: false }), [fromList, storedFilters]);
  const chips = useMemo(() => activeFilters(filters), [filters]);
  const matchingRows = useMemo(
    () => rows.filter((row) => spellMatches(spellFilterFacts(row.spell, waiting ? null : entryOf(row.spell)), filters)),
    [rows, filters, waiting, entryOf],
  );
  const groups = useMemo(() => shownGroups(matchingRows), [matchingRows]);
  const narrowed = chips.length > 0 || searchNeedle(filters.query) !== '';
  // Until the library entries load, the count and the no-match line would be wrong.
  const rowsWaiting = waiting && rows.some((row) => row.spell.libraryRef !== null);
  const register = useCallback<RegisterControl>((key, element) => {
    if (element === null) {
      controls.current.delete(key);
    } else {
      controls.current.set(key, element);
    }
  }, []);
  // The same functions for every render, so the rows that didn't change don't draw again.
  const [rowActions] = useState<SpellRowActions>(() => ({
    view: (id) => {
      rowHandlers.current?.view(id);
    },
    edit: (id) => {
      rowHandlers.current?.edit(id);
    },
    cast: (id) => {
      rowHandlers.current?.cast(id);
    },
    prepared: (id, value) => {
      rowHandlers.current?.prepared(id, value);
    },
  }));

  useEffect(() => {
    const request = focusRequest.current;
    focusRequest.current = null;
    if (request?.kind === 'control') {
      controls.current.get(request.key)?.focus();
    } else if (request?.kind === 'group') {
      (controls.current.get(groupKey(request.level)) ?? listHeadingRef.current)?.focus();
    } else if (request?.kind === 'slots') {
      slotsHeadingRef.current?.focus();
    } else if (request?.kind === 'list') {
      listHeadingRef.current?.focus();
    }
  });

  useLayoutEffect(() => {
    rowHandlers.current = { view: viewRow, edit: editRow, cast: castRow, prepared: prepareRow };
  });

  function rowDetailsOf(spell: Spell): RowDetails {
    return waiting && spell.libraryRef !== null ? 'waiting' : detailsOf(spell);
  }

  function matches(spell: Spell): boolean {
    return spellMatches(spellFilterFacts(spell, waiting ? null : entryOf(spell)), filters);
  }

  function removeChip(choice: FilterChoice, index: number) {
    const next = chipAfterRemoval(chips, index);
    focusRequest.current = { kind: 'control', key: next === null ? FILTER_KEY : chipKey(next) };
    updateFilters((current) => withoutFilter(current, choice));
  }

  function rowOf(id: string): ShownSpell | undefined {
    return rows.find((row) => row.spell.id === id);
  }

  function viewRow(id: string) {
    const row = rowOf(id);
    if (row !== undefined) {
      open({ kind: 'view', spell: row.spell });
    }
  }

  function editRow(id: string) {
    const row = rowOf(id);
    if (row !== undefined) {
      open({
        kind: 'edit',
        spell: row.spell,
        from: rules?.fromOf(row.spell) ?? rules?.listFrom(row) ?? null,
        countsFor: rules?.countsFor(row.spell) ?? null,
      });
    }
  }

  function castRow(id: string) {
    const row = rowOf(id);
    if (row !== undefined) {
      open({ kind: 'cast', spell: row.spell });
    }
  }

  function prepareRow(id: string, value: boolean) {
    const row = rowOf(id);
    if (row === undefined || (row.virtual && !value)) {
      return;
    }
    setAdded(null);
    if (row.virtual && full) {
      setAdded(t('sheet.entryLimit', { max: PLAY_LIMITS.spellsMax }));
      return;
    }
    const lapsedFrom = row.virtual ? (rules?.lapsedSource(row.spell.libraryRef) ?? null) : null;
    if (lapsedFrom !== null) {
      setAdded(t('sheet.lapsedGrant', { name: row.spell.name, source: lapsedFrom }));
      return;
    }
    const change: PrepareChange = row.virtual
      ? { field: 'prepareListSpell', spell: row.spell }
      : { field: 'spellPrepared', spellId: id, value };
    const over = value && rules !== null ? rules.overAfter(change) : [];
    if (over.length > 0 && rules !== null) {
      const lines = overDialogLines(over, rules.multiclass, t);
      open({ kind: 'over', change, name: row.spell.name, lines, focusKey: `prepared:${id}`, added: null });
      return;
    }
    // The filters hide the row, and its level too when nothing else is left there.
    if (!matches({ ...row.spell, prepared: value })) {
      focusRequest.current = { kind: 'group', level: row.spell.level };
    }
    save(change);
  }

  function open(state: DialogState) {
    setDialogState(state);
    setAdded(null);
    dialog.open();
  }

  async function closeDialog(focus: FocusRequest) {
    focusRequest.current = focus;
    await dialog.close();
  }

  // The Roll dialog takes the dialog's place under the same history entry, opened by the Cast tap.
  async function afterCast(spell: Spell, endedConcentration: string | null, temporary: TemporaryGain | null, roll: AfterCastRoll | null, status: string | null) {
    onEnded(endedConcentration);
    const said = [temporary === null ? null : temporaryGainText(temporary, t), status].filter((text) => text !== null);
    setAdded(said.length === 0 ? null : said.join(t('actionsTab.sentenceSeparator')));
    if (roll !== null) {
      setDialogState({ kind: 'roll', spell, roll });
      return;
    }
    await closeDialog({ kind: 'control', key: `cast:${spell.id}` });
  }

  function saveSpells(spells: readonly Spell[]) {
    save({ field: 'spells', value: spells });
  }

  function savedSpells(spell: Spell): Spell[] {
    return withSavedSpell(character.spells, spell, new Set(listSpells.map(({ slug }) => slug)));
  }

  function saveOverLines(spell: Spell): string[] {
    return rules === null ? [] : overDialogLines(rules.overAfter({ field: 'spells', value: savedSpells(spell) }), rules.multiclass, t);
  }

  function toggleGroup(level: number) {
    setFolded((current) => {
      const next = new Set(current);
      if (!next.delete(level)) {
        next.add(level);
      }
      return next;
    });
  }

  return (
    <div className={styles.spells}>
      <div className={styles.summary}>
        {castOff && <p className={styles.status}>{t('forms.noCasting')}</p>}
        {concentration !== null && (
          <div className={styles.concentration}>
            <p className={styles.concentrating}>{t('spells.concentrating', { name: concentration })}</p>
            {playValues && (
              <button
                type="button"
                className={styles.end}
                aria-label={t('spells.endLabel', { name: concentration })}
                onClick={() => {
                  focusRequest.current = { kind: 'slots' };
                  save(
                    { field: 'play', value: playStateOf(endConcentration(character)) },
                    { kind: 'endConcentration', name: concentration },
                  );
                }}
              >
                {t('spells.end')}
              </button>
            )}
          </div>
        )}
        <p role="status" className={styles.ended}>
          {ended === null ? '' : t('spells.ended', { name: ended })}
        </p>
        <SlotsSection
          character={character}
          editing={editing && rules === null}
          playValues={playValues}
          headingRef={slotsHeadingRef}
          save={save}
        />
        <SpellSetsSection
          character={character}
          playValues={playValues}
          save={save}
          overLines={rules === null ? null : (change) => overDialogLines(rules.overAfter(change), rules.multiclass, t)}
        />
      </div>
      <Section title={t('spells.list')} headingRef={listHeadingRef}>
        {rules !== null && rules.counts.length > 0 && (
          <ul className={styles.counts}>
            {rules.counts.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {rules !== null && !archived && rules.over.length > 0 && (
          <div className={styles.over}>
            <p className={styles.overTitle}>{t('spells.over.boxTitle')}</p>
            <ul className={styles.overLines}>
              {overBoxLines(rules.over, rules.multiclass, t).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        {editing && (
          <div className={styles.add}>
            <PlayButton
              className={styles.addButton}
              off={full}
              buttonRef={(element) => {
                register(ADD_KEY, element);
              }}
              {...(full ? { describedBy: limitId } : {})}
              onPress={() => {
                open({ kind: 'add', step: 'choose' });
              }}
            >
              {t('spells.add')}
            </PlayButton>
            {full && (
              <p id={limitId} className={styles.limit}>
                {t('sheet.entryLimit', { max: PLAY_LIMITS.spellsMax })}
              </p>
            )}
            {rules?.books.map((book) => (
              <PlayButton
                key={book.key}
                className={styles.addButton}
                off={bookFull(book.known)}
                buttonRef={(element) => {
                  register(bookKey(book), element);
                }}
                {...(bookFull(book.known) ? { describedBy: bookLimitId } : {})}
                onPress={() => {
                  open({ kind: 'book', book });
                }}
              >
                {rules.books.length === 1 ? t('spells.addToBook') : t('spells.addToBookNamed', { name: book.name })}
              </PlayButton>
            ))}
            {rules?.books.some((book) => bookFull(book.known)) === true && (
              <p id={bookLimitId} className={styles.limit}>
                {t('sheet.entryLimit', { max: BUILD_LIMITS.spellsKnownMax })}
              </p>
            )}
          </div>
        )}
        <p role="status" className={styles.added}>
          {added ?? ''}
        </p>
        {rows.length > 0 && (
          <SpellFilterBar
            query={filters.query}
            count={chips.length}
            buttonRef={(element) => {
              register(FILTER_KEY, element);
            }}
            onQuery={(query) => {
              updateFilters((current) => ({ ...current, query }));
            }}
            onOpen={() => {
              open({ kind: 'filters' });
            }}
          />
        )}
        {rows.length > 0 && chips.length > 0 && (
          <ActiveFilterChips
            chips={chips}
            chipRef={(choice, element) => {
              register(chipKey(choice), element);
            }}
            onRemove={removeChip}
          />
        )}
        <p role="status" className={styles.showing}>
          {rows.length > 0 && narrowed && !rowsWaiting ? t('spells.filters.showing', { shown: matchingRows.length, total: rows.length }) : ''}
        </p>
        {groups.length === 0 ? (
          <p className={styles.status}>{rows.length === 0 ? t('spells.empty') : rowsWaiting ? '' : t('spells.filters.noMatch')}</p>
        ) : (
          groups.map((group) => (
            <SpellGroup
              key={group.level}
              level={group.level}
              title={spellLevelText(group.level, t)}
              count={group.rows.length}
              open={!folded.has(group.level)}
              register={register}
              onToggle={toggleGroup}
            >
              {group.rows.map((row) => (
                <li key={row.spell.id}>
                  <SpellRow
                    spell={row.spell}
                    castable={!castOff && castable(row)}
                    castWait={summonsWaitText(row.spell, grants, companions, t)}
                    editing={editing}
                    playValues={playValues}
                    register={register}
                    from={rules?.rowFrom(row) ?? null}
                    readyOutsideClass={rules?.readyOutsideClass(row.spell) ?? false}
                    details={rowDetailsOf(row.spell)}
                    actions={rowActions}
                  />
                </li>
              ))}
            </SpellGroup>
          ))
        )}
      </Section>
      {dialog.isOpen && dialogState?.kind === 'filters' && (
        <SpellFilterDialog
          filters={filters}
          preparedOnlyShown={fromList}
          matches={rowsWaiting ? null : matchingRows.length}
          onChange={updateFilters}
          onClose={() => {
            void closeDialog({ kind: 'control', key: FILTER_KEY });
          }}
        />
      )}
      {dialog.isOpen && dialogState !== null && dialogState.kind !== 'filters' && (
        <SpellsDialog
          state={dialogState}
          character={character}
          rules={rules}
          entryOf={entryOf}
          onCancel={() => {
            void closeDialog(openerOf(dialogState));
          }}
          onStep={(step) => {
            setDialogState({ kind: 'add', step });
          }}
          onPick={async (entry) => {
            if (entry.type !== 'spell') {
              return;
            }
            const { name, level } = entry.entry;
            const change: OverChange = { field: 'spells', value: withSpell(character.spells, spellFromEntry(entry, newId())) };
            const message = aboveHighestSlot(level, highestSlotLevel(character))
              ? t('library.addedTooHigh', { name })
              : t('library.added', { name });
            const over = rules === null ? [] : rules.overAfter(change);
            if (over.length > 0 && rules !== null) {
              setDialogState({ kind: 'over', change, name, lines: overDialogLines(over, rules.multiclass, t), focusKey: ADD_KEY, added: message });
              return;
            }
            save(change);
            setAdded(message);
            await closeDialog({ kind: 'control', key: ADD_KEY });
          }}
          onCopy={async (book, entry) => {
            if (character.build === null) {
              return;
            }
            const { name } = entry.entry;
            const change: OverChange = { field: 'build', value: withBookSpell(character.build, book.key, slugOf(entry)) };
            const message = t('spells.addedToBook', { name });
            const over = rules === null ? [] : rules.overAfter(change);
            if (over.length > 0 && rules !== null) {
              setDialogState({ kind: 'over', change, name, lines: overDialogLines(over, rules.multiclass, t), focusKey: bookKey(book), added: message });
              return;
            }
            save(change);
            setAdded(message);
            await closeDialog({ kind: 'control', key: bookKey(book) });
          }}
          onCast={async (result, spell, roll) => {
            const wait = summonsWaitText(spell, grants, companions, t);
            if (wait !== null) {
              setAdded(wait);
              await closeDialog(openerOf(dialogState));
              return;
            }
            const outcome = await bringUp.save(summonsGrantOf(spell, summons?.grants ?? []), result.castLevel, { field: 'play', value: playStateOf(result.character) }, { kind: 'cast', name: spell.name });
            switch (outcome.kind) {
              case 'pick':
                setDialogState({ kind: 'bringUp', spell, pick: outcome.pick, ended: result.endedConcentration, temporary: result.temporary, roll });
                return;
              case 'saved':
                await afterCast(spell, result.endedConcentration, result.temporary, roll, outcome.status);
                return;
              case 'refused':
                setAdded(outcome.status);
                await closeDialog(openerOf(dialogState));
                return;
              case 'notSaved':
                await closeDialog(openerOf(dialogState));
            }
          }}
          bringUp={bringUp}
          onBroughtUp={(state, status) => afterCast(state.spell, state.ended, state.temporary, state.roll, status)}
          onOver={async (change, message) => {
            save(change);
            setAdded(message);
            await closeDialog(openerOf(dialogState));
          }}
          overLines={saveOverLines}
          onTemporary={(spell, total) => saveCastTemporary(character, spell, total, save, t)}
          onSave={async (spell) => {
            const next = savedSpells(spell);
            // A list spell saved as it was on the list stays virtual: nothing to store.
            if (next.length !== character.spells.length || character.spells.some((held) => held.id === spell.id)) {
              saveSpells(next);
            }
            if (dialogState.kind === 'add') {
              await closeDialog({ kind: 'control', key: ADD_KEY });
            } else if (!matches(spell)) {
              await closeDialog({ kind: 'group', level: dialogState.kind === 'edit' ? dialogState.spell.level : spell.level });
            } else {
              await closeDialog({ kind: 'control', key: `edit:${spell.id}` });
            }
          }}
          onDelete={async (spell) => {
            saveSpells(withoutSpell(character.spells, spell.id));
            await closeDialog({ kind: 'list' });
          }}
          onRemoveFromBook={async (remove) => {
            remove();
            await closeDialog({ kind: 'list' });
          }}
        />
      )}
    </div>
  );
}

function SpellGroup({
  level,
  title,
  count,
  open,
  register,
  onToggle,
  children,
}: {
  level: number;
  title: string;
  count: number;
  open: boolean;
  register: RegisterControl;
  onToggle: (level: number) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const listId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.group}>
      <h3 id={headingId} className={styles.groupTitle}>
        <button
          ref={(element) => {
            register(groupKey(level), element);
          }}
          type="button"
          className={styles.groupToggle}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            onToggle(level);
          }}
        >
          {t('spells.levelCount', { level: title, count })}
          <span className={styles.arrow}>
            <DownArrowIcon />
          </span>
        </button>
      </h3>
      <ul id={listId} className={styles.list} hidden={!open}>
        {open && children}
      </ul>
    </section>
  );
}

function SpellsDialog({
  state,
  character,
  rules,
  entryOf,
  onCancel,
  onStep,
  onPick,
  onCopy,
  onCast,
  bringUp,
  onBroughtUp,
  onOver,
  overLines,
  onTemporary,
  onSave,
  onDelete,
  onRemoveFromBook,
}: {
  state: Exclude<DialogState, { kind: 'filters' }>;
  character: Character;
  rules: SpellRules | null;
  entryOf: EntryOf;
  onCancel: () => void;
  onStep: (step: AddStep) => void;
  onPick: (entry: LibraryEntry) => Promise<void>;
  onCopy: (book: BookRules, entry: LibraryEntry) => Promise<void>;
  onCast: (result: Parameters<ComponentProps<typeof CastDialog>['onCast']>[0], spell: Spell, roll: AfterCastRoll | null) => Promise<void>;
  bringUp: BringUpFlow;
  onBroughtUp: (state: BringingUp, status: string | null) => Promise<void>;
  onOver: (change: OverChange, message: string | null) => Promise<void>;
  overLines: (spell: Spell) => string[];
  onTemporary: (spell: Spell, total: number) => string;
  onSave: (spell: Spell) => Promise<void>;
  onDelete: (spell: Spell) => Promise<void>;
  onRemoveFromBook: (remove: () => void) => Promise<void>;
}) {
  const { t } = useTranslation();
  const rolls = useSheetRolls();
  const [refusal, setRefusal] = useState<string | null>(null);
  const picking = useRef(false);
  const listClasses = rules?.listNarrow?.classes.join() ?? '';
  const listSpells = rules?.listNarrow?.spells.join() ?? '';
  const listed = rules?.listSpells;
  const listSlugs = useMemo(() => new Set(listed?.map((spell) => spell.slug)), [listed]);
  const lapsed = rules?.lapsed ?? NO_LAPSED_ROWS;
  const highest = highestSlotLevel(character);
  const narrows = useMemo(() => {
    const split = (joined: string) => (joined === '' ? [] : joined.split(','));
    const list = { classes: split(listClasses), spells: split(listSpells) };
    const shown: PickerNarrow[] = [];
    if (list.classes.length > 0) {
      shown.push({ label: t('automation.spells.allSpells'), keep: (entry) => onSpellList(list, entry) });
    }
    if (highest > 0) {
      shown.push({
        label: t('automation.spells.allLevels'),
        keep: (entry) => entry.type === 'spell' && !aboveHighestSlot(entry.entry.level, highest),
      });
    }
    return shown;
  }, [listClasses, listSpells, highest, t]);

  if (state.kind === 'cast') {
    return (
      <CastDialog
        character={character}
        lapsed={lapsed.resources}
        spell={state.spell}
        line={rules?.castLineOf(state.spell) ?? null}
        freeCast={null}
        onCancel={onCancel}
        onCast={(result, roll) => onCast(result, state.spell, roll)}
      />
    );
  }
  if (state.kind === 'roll') {
    return rolls === null ? null : (
      <SpellRollDialog
        name={state.spell.name}
        line={state.roll.line}
        rolls={rolls}
        onTemporary={state.roll.casterTemporary ? (total) => onTemporary(state.spell, total) : null}
        onClose={onCancel}
      />
    );
  }
  if (state.kind === 'bringUp') {
    return (
      <BringUpPicker
        campaignId={character.campaignId}
        pick={state.pick}
        bringUp={bringUp}
        onSaved={(status) => onBroughtUp(state, status)}
        onCancel={onCancel}
      />
    );
  }
  if (state.kind === 'view') {
    return (
      <SpellViewDialog spell={state.spell} entry={entryOf(state.spell)} source={rules?.castLineOf(state.spell) ?? null} onClose={onCancel} />
    );
  }
  if (state.kind === 'over') {
    return (
      <PreparedOverDialog
        name={state.name}
        lines={state.lines}
        onCancel={onCancel}
        onConfirm={() => {
          void onOver(state.change, state.added);
        }}
      />
    );
  }
  if (state.kind === 'book') {
    const { book } = state;
    return (
      <LibraryPickerDialog
        campaignId={character.campaignId}
        title={t('spells.pickBookSpell')}
        types={SPELL_TYPES}
        filters={null}
        only={(entry) => entry.type === 'spell' && bookCopyable(book, entry.entry.level, slugOf(entry))}
        refusal={null}
        narrow={{ label: t('automation.spells.allSpells'), keep: (entry) => onSpellList(book.list, entry) }}
        onPick={(entry) => {
          if (picking.current) {
            return;
          }
          picking.current = true;
          void onCopy(book, entry);
        }}
        onCancel={onCancel}
      />
    );
  }
  if (state.kind === 'add' && state.step === 'choose') {
    return (
      <AddChoiceDialog
        title={t('spells.add')}
        onOwn={() => {
          onStep('own');
        }}
        onLibrary={() => {
          onStep('library');
        }}
        onCancel={onCancel}
      />
    );
  }
  if (state.kind === 'add' && state.step === 'library') {
    return (
      <LibraryPickerDialog
        campaignId={character.campaignId}
        title={t('library.pickSpell')}
        types={SPELL_TYPES}
        filters={null}
        only={(entry) => !holdsSpell(shownRows(character.spells, lapsed.spells), slugOf(entry)) && !listSlugs.has(slugOf(entry))}
        refusal={refusal}
        narrow={narrows}
        onPick={(entry) => {
          if (picking.current) {
            return;
          }
          const lapsedFrom = rules?.lapsedSource(libraryRefOf(entry)) ?? null;
          if (lapsedFrom !== null) {
            setRefusal(t('sheet.lapsedGrant', { name: entry.entry.name, source: lapsedFrom }));
            return;
          }
          if (!canAddSpell(character.spells)) {
            setRefusal(t('sheet.entryLimit', { max: PLAY_LIMITS.spellsMax }));
            return;
          }
          picking.current = true;
          void onPick(entry);
        }}
        onCancel={onCancel}
      />
    );
  }
  const edited = state.kind === 'edit' ? state : null;
  const removeFromBook = edited === null ? null : (rules?.removeFromBook(edited.spell) ?? null);
  return (
    <SpellDialog
      spell={edited?.spell ?? null}
      from={edited?.from ?? null}
      countsFor={edited?.countsFor ?? null}
      entry={edited === null ? null : entryOf(edited.spell)}
      source={edited === null ? null : (rules?.castLineOf(edited.spell) ?? null)}
      refusal={(saved) => {
        if (!addsSpell(character.spells, saved, listSlugs)) {
          return null;
        }
        const lapsedFrom = rules?.lapsedSource(saved.libraryRef) ?? null;
        if (lapsedFrom !== null) {
          return t('sheet.lapsedGrant', { name: saved.name, source: lapsedFrom });
        }
        return canAddSpell(character.spells) ? null : t('sheet.entryLimit', { max: PLAY_LIMITS.spellsMax });
      }}
      overLines={overLines}
      onCancel={onCancel}
      onSave={onSave}
      onDelete={onDelete}
      onRemove={removeFromBook === null ? null : () => onRemoveFromBook(removeFromBook)}
    />
  );
}
