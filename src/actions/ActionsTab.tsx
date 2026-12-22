import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayButton } from '@/characters/PlayButton';
import { ResourceLeft } from '@/characters/ResourceLeft';
import type { UseRefusal } from '@/characters/ResourceRow';
import { Section } from '@/characters/Section';
import { BringUpPicker } from '@/companions/BringUpPicker';
import { useBringUp, type BringUpPick, type BringUpRules } from '@/companions/useBringUp';
import { ActionIcon, BonusActionIcon, DownArrowIcon, LongerCastIcon, ReactionIcon } from '@/components/icons/icons';
import { Parts } from '@/components/Parts';
import type { SaveChange } from '@/characters/sheetTypes';
import { AttackRollButton } from '@/dice/AttackRollButton';
import { LineHealDialog } from '@/dice/LineHealDialog';
import { useSheetRolls } from '@/dice/sheetRolls';
import type { Character } from '@/domain/character';
import { slugOf } from '@/domain/library';
import type { LibraryEntry, LibraryEntryOf, SpellEntry } from '@/domain/pack';
import { playStateOf, type Spell } from '@/domain/play';
import type { LiveValue } from '@/hooks/liveValueState';
import { useBackToClose } from '@/hooks/useBackToClose';
import { rollAfterCastingSetting } from '@/platform/device/rollAfterCasting';
import { bringUpBlock, lineCastLevel, lineGrantOf } from '@/rules/bringUp';
import type { CompanionGrant } from '@/rules/companionGrants';
import type { LapsedRows, Sheet } from '@/rules/derive';
import { endForm, formMaxHitPoints, healHolder, startForm } from '@/rules/form';
import { shownRows } from '@/rules/lapsedRows';
import { lineHealParts, spentSlotLevel } from '@/rules/lineHeal';
import { spendLine } from '@/rules/lineUse';
import { applyRegain, needsPick, regainBlocker, type RegainCost, type RegainPick, type RegainRefusal } from '@/rules/regain';
import { resourceLeft, spendCosts } from '@/rules/resources';
import type { SlotSpent } from '@/rules/spellcasting';
import { changeStatePick, startState } from '@/rules/states';
import { FormPickerFlow } from '@/shapes/FormPickerFlow';
import { CastButton } from '@/spells/CastButton';
import type { SpellDetails } from '@/spells/spellDetails';
import type { SpellLineSource } from '@/spells/spellLineText';
import { SpellViewDialog } from '@/spells/SpellViewDialog';
import { castable, summonsWaitText, temporaryGainText } from '@/spells/spellView';
import {
  actionItems,
  activeParts,
  attackDetails,
  attackOf,
  attackRequest,
  canChangePick,
  companionsWaitText,
  formAttackRequest,
  freeParts,
  healText,
  leftCounts,
  lineRefusalText,
  noBringUpText,
  noFormText,
  noFreeText,
  noSlotText,
  shownGroups,
  tabActionGroups,
  usable,
  type ActionForm,
  type ActionGroup,
  type ActionGroupKind,
  type ActionRow,
} from './actionsView';
import { SpellActionRow, WeaponAttackRow } from './ActionRowLayouts';
import { RegainDialog } from './RegainDialog';
import { regainApplied, regainBlockerText, regainRefusalText } from './regainView';
import { SlotUseDialog } from './SlotUseDialog';
import { StatePickDialog } from './StatePickDialog';
import styles from './ActionsTab.module.scss';

// What Cast and the spell view on a spell row need, as the Spells tab has it.
export interface ActionCasting {
  castLineOf: (spell: Spell) => SpellLineSource | null;
  entryOf: (spell: Spell) => SpellEntry | null;
  detailsOf: (spell: Spell) => SpellDetails | null;
  lapsed: LapsedRows;
  onEnded: (ended: string | null) => void;
}

interface ActionsTabProps {
  character: Character;
  sheet: Sheet;
  // The campaign's entries, which the creatures of a form come from.
  entries: readonly LibraryEntry[];
  // The form the character is in, whose creature's attacks and actions show.
  form: ActionForm | null;
  // The maximum of the form's hit points, as the HP card has it; null outside a form or when its creature isn't in the
  // library.
  formMax: number | null;
  playValues: boolean;
  casting: ActionCasting | null;
  // The companions the sheet grants, which a line's Use needs to bring one up, also while the companions load.
  grants: readonly CompanionGrant[];
  // Whether the companions have loaded, which a line's Use needs before it brings one up.
  companions: LiveValue<unknown>['status'];
  summons: BringUpRules | null;
  save: SaveChange;
}

type Refusal = UseRefusal | 'tooMany';

// Use asks for the option of a state that has a pick; Change asks again while it holds, without a cost.
interface Picking {
  key: string;
  mode: 'start' | 'change';
}

// A line's Use that spends a slot asks for it first; one that brings up a new companion then asks for the creature,
// with what the Use spent. One that heals then rolls the healing when the player rolls after casting, at the level of
// the slot it spent.
interface LineUse {
  key: string;
  pick: { pending: BringUpPick; spent: Character } | null;
  heal: { slotLevel: number | null } | null;
}

const buttonKey = (key: string, mode: Picking['mode']) => `${key}:${mode}`;

const viewKey = (spellId: string) => `view:${spellId}`;

const GROUP_ICONS: Record<ActionGroupKind, ReactNode> = {
  action: <ActionIcon />,
  bonus: <BonusActionIcon />,
  reaction: <ReactionIcon />,
  longer: <LongerCastIcon />,
  other: undefined,
};

function regainCosts(row: ActionRow): RegainCost[] {
  return row.costs.map(({ resource, amount }) => ({ resource: resource.id, amount }));
}

// Undo names a Use after its one resource, else after the line.
function undoNameOf(row: ActionRow): string {
  const [first] = row.costs;
  return row.costs.length === 1 && first !== undefined ? first.resource.name : row.name;
}

export function ActionsTab({ character, sheet, entries, form, formMax, playValues, casting, grants, companions, summons, save }: ActionsTabProps) {
  const { t } = useTranslation();
  const rolls = useSheetRolls();
  const bringUp = useBringUp(character, summons, save);
  const [applied, setApplied] = useState('');
  const [refused, setRefused] = useState<{ key: string; text: string } | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [pickRefused, setPickRefused] = useState<Refusal | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfter = useRef<string | null>(null);
  const pending = useRef(false);
  const [regaining, setRegaining] = useState<string | null>(null);
  const [lineUse, setLineUse] = useState<LineUse | null>(null);
  // The key of the line whose Use asks for the creature of a form.
  const [forming, setForming] = useState<string | null>(null);
  const [formRefused, setFormRefused] = useState<string | null>(null);
  // The spell whose view is open, and the groups whose spells that use a slot are unfolded.
  const [viewing, setViewing] = useState<string | null>(null);
  const [openFolds, setOpenFolds] = useState<ReadonlySet<ActionGroupKind>>(() => new Set());
  const reasonIds = useId();
  const pickDialog = useBackToClose(() => {
    focusAfter.current = picking === null ? null : buttonKey(picking.key, picking.mode);
  });
  const regainDialog = useBackToClose(() => {
    focusAfter.current = regaining === null ? null : buttonKey(regaining, 'start');
  });
  const lineDialog = useBackToClose(() => {
    focusAfter.current = lineUse === null ? null : buttonKey(lineUse.key, 'start');
  });
  const formDialog = useBackToClose(() => {
    focusAfter.current = forming === null ? null : buttonKey(forming, 'start');
  });
  const viewDialog = useBackToClose(() => {
    focusAfter.current = viewing === null ? null : viewKey(viewing);
  });
  const viewingSpell = viewing === null ? undefined : character.spells.find((spell) => spell.id === viewing);
  const groups = tabActionGroups(sheet, character.resources, t, form);
  const pickingRow = groups.flatMap((group) => group.rows).find((row) => row.key === picking?.key);
  const pickingState = pickingRow?.starts ?? null;
  const pickingOptions = pickingState?.pick ?? null;
  const regainingRow = groups.flatMap((group) => group.rows).find((row) => row.key === regaining);
  const regainingLine = regainingRow?.regain?.line ?? null;
  const lineRow = groups.flatMap((group) => group.rows).find((row) => row.key === lineUse?.key);
  const linePick = lineUse?.pick ?? null;
  const lineHeal = lineUse?.heal ?? null;
  const formingRow = groups.flatMap((group) => group.rows).find((row) => row.key === forming);
  const formingStarts = formingRow?.starts ?? null;
  const formingFilter = formingStarts?.form ?? null;

  useEffect(() => {
    if (focusAfter.current !== null) {
      buttons.current.get(focusAfter.current)?.focus();
      focusAfter.current = null;
    }
  });

  const buttonRef = (key: string) => (button: HTMLButtonElement | null) => {
    if (button === null) {
      buttons.current.delete(key);
    } else {
      buttons.current.set(key, button);
    }
  };

  function openPick(row: ActionRow, mode: Picking['mode']) {
    setRefused(null);
    setPickRefused(null);
    setPicking({ key: row.key, mode });
    pickDialog.open();
  }

  async function closePick(focus: string) {
    focusAfter.current = focus;
    await pickDialog.close();
    setPicking(null);
  }

  async function closeRegain(key: string) {
    focusAfter.current = buttonKey(key, 'start');
    await regainDialog.close();
    setRegaining(null);
  }

  async function closeLineUse(key: string) {
    focusAfter.current = buttonKey(key, 'start');
    await lineDialog.close();
    setLineUse(null);
  }

  async function closeView(spellId: string) {
    focusAfter.current = viewKey(spellId);
    await viewDialog.close();
    setViewing(null);
  }

  async function closeForm(key: string) {
    focusAfter.current = buttonKey(key, 'start');
    await formDialog.close();
    setForming(null);
  }

  function lineApplied(spent: Character, status: string | null): string {
    return [...regainApplied(character, spent, t), ...(status === null ? [] : [status])].join(t('actionsTab.sentenceSeparator'));
  }

  // Spends the costs and the slot as one play change, saved with the companion the line brings up. A line that brings
  // one up spends nothing without its grant or the companions. Resolves to a refusal, or null once saved or waiting for
  // the creature pick.
  async function spendBringingUp(row: ActionRow, slot: SlotSpent | null): Promise<string | null> {
    const blocked = noBringUpReason(row);
    if (blocked !== null) {
      return blocked;
    }
    const costs = row.costs.map(({ resource, amount }) => ({ id: resource.id, amount }));
    const spent = spendLine(character, costs, slot);
    if (!spent.ok) {
      return lineRefusalText(spent.reason, t);
    }
    const grant = lineGrantOf(row.bringsUp?.key ?? null, summons?.grants ?? []);
    const slotLevel = slot === null ? null : spentSlotLevel(slot, character.pactSlots.level);
    const change = { field: 'play', value: playStateOf(spent.character) } as const;
    const outcome = await bringUp.save(grant, lineCastLevel(grant, slotLevel), change, { kind: 'resource', name: undoNameOf(row) });
    switch (outcome.kind) {
      case 'pick':
        setLineUse({ key: row.key, pick: { pending: outcome.pick, spent: spent.character }, heal: null });
        lineDialog.open();
        return null;
      case 'saved':
        setApplied(lineApplied(spent.character, outcome.status));
        if (rollsHeal(row)) {
          setLineUse({ key: row.key, pick: null, heal: { slotLevel } });
          return null;
        }
        break;
      case 'refused':
        setApplied(outcome.status);
        break;
      case 'notSaved':
        break;
    }
    await closeLineUse(row.key);
    return null;
  }

  // A line that heals rolls it after its Use when the player rolls after casting.
  function rollsHeal(row: ActionRow): boolean {
    return row.heal !== null && rolls !== null && rollAfterCastingSetting.read();
  }

  // Heals whoever holds the hit points as a play change that one Undo takes back with the Use. A form whose creature
  // isn't in the library has no maximum, so nothing heals, as on the HP card.
  function applyHeal(row: ActionRow, total: number): string {
    if (character.formHitPoints !== null && formMax === null) {
      return t('forms.notInLibrary');
    }
    const healed = healHolder(character, total, formMax);
    if (!save({ field: 'play', value: playStateOf(healed) }, { kind: 'resource', name: undoNameOf(row) }, { joinUndo: true })) {
      return t('actionsTab.heal.notSaved');
    }
    const { temporary } = healed.hitPoints;
    return healed.formHitPoints === null || formMax === null
      ? t('hitPoints.applied', { current: healed.hitPoints.current, temporary })
      : t('forms.applied', { current: healed.formHitPoints.current, max: formMax, temporary });
  }

  // Pays the costs and gives back what the pick says, as one play change that Undo names after the line.
  function regain(row: ActionRow, pick: RegainPick | null): RegainRefusal | null {
    if (row.regain === null) {
      return null;
    }
    const result = applyRegain(character, regainCosts(row), row.regain.line, pick);
    if (!result.ok) {
      return result.reason;
    }
    save({ field: 'play', value: playStateOf(result.character) }, { kind: 'resource', name: row.name });
    setApplied(regainApplied(character, result.character, t).join(t('actionsTab.sentenceSeparator')));
    return null;
  }

  function noBringUpReason(row: ActionRow): string | null {
    const block = bringUpBlock(row.bringsUp, grants, entries, character.spells, sheet.lapsedRows.spells);
    return noBringUpText(block, t) ?? companionsWaitText(row, companions, t);
  }

  // Use is off when not enough is left; a line that brings a companion up also without its grant or the companions, one
  // that spends a slot also without one, and one that gives back also when there is nothing to give, and each says why.
  function whyOff(row: ActionRow): { off: boolean; reason: string | null } {
    if (row.regain === null) {
      const reason = noBringUpReason(row) ?? noSlotText(row, character, t) ?? noFormText(row, entries, t);
      return { off: reason !== null || row.costs.some(({ resource, amount }) => resourceLeft(resource) < amount), reason };
    }
    const blocker = regainBlocker(character, regainCosts(row), row.regain.line);
    return { off: blocker !== null, reason: blocker === null ? null : regainBlockerText(blocker, row.regain.line, character.resources, t) };
  }

  function spend(row: ActionRow, pick: string | null = null): { ok: false; reason: Refusal } | { ok: true; saved: boolean } {
    const costs = row.costs.map(({ resource, amount }) => ({ id: resource.id, amount }));
    const result = row.starts === null ? spendCosts(character, costs) : startState(character, row.starts.id, costs, pick);
    if (!result.ok) {
      return result;
    }
    return { ok: true, saved: saveSpent(row, result.character, row.starts?.pick?.options.find((option) => option.slug === pick)?.name) };
  }

  // A tap on a creature spends the costs and starts the form in one play change, as Use does.
  function startFormOf(row: ActionRow, entry: LibraryEntryOf<'creature'>) {
    const { starts } = row;
    if (starts === null) {
      return;
    }
    const costs = row.costs.map(({ resource, amount }) => ({ id: resource.id, amount }));
    const max = formMaxHitPoints(entry.entry, starts.id, character, sheet);
    const result = startForm(character, starts.id, costs, slugOf(entry), max, sheet.states);
    if (!result.ok) {
      setFormRefused(t(`resources.refusals.${result.reason}`));
      return;
    }
    saveSpent(row, result.character, entry.entry.name);
    void closeForm(row.key);
  }

  function saveSpent(row: ActionRow, spent: Character, pickName: string | undefined): boolean {
    if (!save({ field: 'play', value: playStateOf(spent) }, { kind: 'resource', name: undoNameOf(row) })) {
      return false;
    }
    const { starts } = row;
    const started =
      starts === null
        ? []
        : [pickName === undefined ? t('actionsTab.started', { name: starts.name }) : t('actionsTab.startedWith', { name: starts.name, pick: pickName })];
    setApplied(
      [
        ...row.costs.map(({ resource, amount }) => t('resources.applied', { name: resource.name, left: resourceLeft(resource) - amount, max: resource.max })),
        ...started,
      ].join(t('actionsTab.sentenceSeparator')),
    );
    return true;
  }

  function press(row: ActionRow) {
    if ((row.starts?.form ?? null) !== null) {
      setRefused(null);
      setFormRefused(null);
      setForming(row.key);
      formDialog.open();
      return;
    }
    if (row.starts !== null && (row.starts.pick?.options.length ?? 0) > 0) {
      openPick(row, 'start');
      return;
    }
    if (row.regain !== null) {
      setRefused(null);
      if (needsPick(row.regain.line)) {
        setRegaining(row.key);
        regainDialog.open();
        return;
      }
      const reason = regain(row, null);
      setRefused(reason === null ? null : { key: row.key, text: regainRefusalText(reason, row.regain.line, character.resources, t) });
      return;
    }
    if (row.slot !== null) {
      setRefused(null);
      setLineUse({ key: row.key, pick: null, heal: null });
      lineDialog.open();
      return;
    }
    if (row.bringsUp !== null) {
      if (pending.current) {
        return;
      }
      pending.current = true;
      setRefused(null);
      void spendBringingUp(row, null).then((text) => {
        pending.current = false;
        setRefused(text === null ? null : { key: row.key, text });
      });
      return;
    }
    const spent = spend(row);
    setRefused(spent.ok ? null : { key: row.key, text: t(`resources.refusals.${spent.reason}`) });
    if (spent.ok && spent.saved && rollsHeal(row)) {
      setLineUse({ key: row.key, pick: null, heal: { slotLevel: null } });
      lineDialog.open();
    }
  }

  function pick(row: ActionRow, mode: Picking['mode'], slug: string) {
    const { starts } = row;
    if (starts === null) {
      return;
    }
    if (mode === 'start') {
      const spent = spend(row, slug);
      setPickRefused(spent.ok ? null : spent.reason);
      if (spent.ok) {
        void closePick(buttonKey(row.key, 'start'));
      }
      return;
    }
    if (slug === starts.pick?.picked) {
      void closePick(buttonKey(row.key, 'change'));
      return;
    }
    save({ field: 'play', value: playStateOf(changeStatePick(character, starts.id, slug)) }, { kind: 'statePick', name: starts.name });
    const pickName = starts.pick?.options.find((option) => option.slug === slug)?.name ?? slug;
    setApplied(t('actionsTab.changed', { name: starts.name, pick: pickName }));
    void closePick(buttonKey(row.key, 'change'));
  }

  // A spell row casts the held spell when the Spells tab would.
  function castSpellOf(row: ActionRow): Spell | null {
    if (!playValues || casting === null || row.cast === null) {
      return null;
    }
    const { spellId } = row.cast;
    const spell = shownRows(character.spells, casting.lapsed.spells).find((held) => held.id === spellId);
    return spell !== undefined && castable({ spell, virtual: false }) ? spell : null;
  }

  function end(row: ActionRow) {
    if (row.starts === null) {
      return;
    }
    setRefused(null);
    save({ field: 'play', value: playStateOf(endForm(character, row.starts.id, sheet.states)) }, { kind: 'endState', name: row.starts.name });
    setApplied(t('actionsTab.ended', { name: row.starts.name }));
  }

  function castButton(row: ActionRow, castSpell: Spell, castWait: string | null, lineId: string | null): ReactNode {
    if (casting === null) {
      return null;
    }
    return (
      <CastButton
        character={character}
        spell={castSpell}
        line={casting.castLineOf(castSpell)}
        lapsed={casting.lapsed.resources}
        freeCast={row.cast?.resource ?? null}
        className={styles.use}
        summons={summons}
        wait={castWait === null ? null : { text: castWait, id: castWaitId(row) }}
        lineId={lineId}
        save={save}
        onCast={(result, status) => {
          const ended = result.endedConcentration;
          casting.onEnded(ended);
          setApplied(
            [ended === null ? null : t('spells.ended', { name: ended }), result.temporary === null ? null : temporaryGainText(result.temporary, t), status]
              .filter((text) => text !== null)
              .join(t('actionsTab.sentenceSeparator')),
          );
        }}
        onRefused={setApplied}
      />
    );
  }

  function castWaitId(row: ActionRow): string {
    return `${reasonIds}${row.key}:cast`;
  }

  function castWaitLine(row: ActionRow, castWait: string | null): ReactNode {
    return (
      castWait !== null && (
        <p id={castWaitId(row)} className={styles.reason}>
          {castWait}
        </p>
      )
    );
  }

  function spellRowItem(row: ActionRow, spell: Spell, level: number): ReactElement {
    const castSpell = castSpellOf(row);
    const castWait = castSpell === null ? null : (noFreeText(row, t) ?? summonsWaitText(castSpell, grants, companions, t));
    const details = casting === null ? null : casting.detailsOf(spell);
    const lineId = `${reasonIds}${row.key}:line`;
    return (
      <SpellActionRow
        key={row.key}
        name={row.name}
        spell={spell}
        level={level}
        details={details}
        free={row.free === undefined ? [] : freeParts(row.free, t)}
        lineId={lineId}
        nameRef={buttonRef(viewKey(spell.id))}
        onView={() => {
          setViewing(spell.id);
          viewDialog.open();
        }}
        buttons={castSpell === null ? null : castButton(row, castSpell, castWait, details === null ? null : lineId)}
      >
        {castWaitLine(row, castWait)}
      </SpellActionRow>
    );
  }

  function rowItem(row: ActionRow): ReactElement {
    const held = row.spell;
    const spell = held === undefined ? undefined : character.spells.find((candidate) => candidate.id === held.id);
    if (held !== undefined && spell !== undefined) {
      return spellRowItem(row, spell, held.level);
    }
    if (row.attack !== undefined) {
      const attack = attackOf(row);
      return (
        <WeaponAttackRow
          key={row.key}
          name={row.name}
          details={attackDetails(row.attack, t)}
          buttons={rolls === null || attack === null ? null : <AttackRollButton request={attackRequest(attack, row.name, sheet, t)} className={styles.use} />}
        />
      );
    }
    const { off, reason } = whyOff(row);
    const reasonId = `${reasonIds}${row.key}`;
    const counts = leftCounts(row);
    return (
      <li key={row.key} className={styles.row}>
        <div className={styles.line}>
          <span className={styles.name}>{row.name}</span>
          {rolls !== null && row.creatureAttack !== undefined && (
            <span className={styles.buttons}>
              <AttackRollButton request={formAttackRequest(row.creatureAttack, sheet, t)} className={styles.use} />
            </span>
          )}
          {playValues && usable(row) && (
            <span className={styles.buttons}>
              {row.starts !== null && canChangePick(row.starts) && (
                <PlayButton
                  className={styles.use}
                  label={t('actionsTab.changeLabel', { name: row.starts.name })}
                  buttonRef={buttonRef(buttonKey(row.key, 'change'))}
                  onPress={() => {
                    openPick(row, 'change');
                  }}
                >
                  {t('actionsTab.change')}
                </PlayButton>
              )}
              {row.starts?.active === true ? (
                <PlayButton
                  className={styles.use}
                  label={t('actionsTab.endLabel', { name: row.starts.name })}
                  buttonRef={buttonRef(buttonKey(row.key, 'start'))}
                  onPress={() => {
                    end(row);
                  }}
                >
                  {t('actionsTab.end')}
                </PlayButton>
              ) : (
                <PlayButton
                  className={styles.use}
                  label={t('actionsTab.useLabel', { name: row.name })}
                  off={off}
                  {...(reason === null ? {} : { describedBy: reasonId })}
                  buttonRef={buttonRef(buttonKey(row.key, 'start'))}
                  onPress={() => {
                    press(row);
                  }}
                >
                  {t('resources.use')}
                </PlayButton>
              )}
            </span>
          )}
        </div>
        {row.unlimited && <span className={styles.left}>{t('automation.unlimited')}</span>}
        {counts.length > 0 && (
          <span className={styles.counts}>
            {counts.map((count) => (
              <ResourceLeft key={count.id} left={count.left} max={count.max} name={count.name} />
            ))}
          </span>
        )}
        {row.starts?.active === true && <Parts className={styles.active} parts={activeParts(row.starts, t)} />}
        {row.details.length > 0 && (
          <p className={styles.details}>
            <Parts parts={row.details} />
          </p>
        )}
        {playValues && usable(row) && reason !== null && (
          <p id={reasonId} className={styles.reason}>
            {reason}
          </p>
        )}
        {playValues && usable(row) && (
          <p role="status" className={styles.refusal}>
            {refused?.key === row.key && refused.text}
          </p>
        )}
      </li>
    );
  }

  function rowItems(row: ActionRow, group: ActionGroup): ReactElement[] {
    return [
      rowItem(row),
      ...(group.notes?.after === row.key
        ? group.notes.lines.map((line) => (
            <li key={line} className={styles.note}>
              {line}
            </li>
          ))
        : []),
    ];
  }

  function toggleFold(kind: ActionGroupKind) {
    setOpenFolds((current) => {
      const next = new Set(current);
      if (!next.delete(kind)) {
        next.add(kind);
      }
      return next;
    });
  }

  return (
    <div className={styles.tab}>
      {shownGroups(groups).map((group) => (
        <Section key={group.kind} title={t(`actionsTab.groups.${group.kind}`)} icon={GROUP_ICONS[group.kind]}>
          {group.rows.length === 0 ? (
            <p className={styles.none}>{t('actionsTab.empty')}</p>
          ) : (
            <ul className={styles.list}>
              {actionItems(group.rows).flatMap((item) => {
                if (item.kind === 'row') {
                  return rowItems(item.row, group);
                }
                const open = openFolds.has(group.kind);
                const foldId = `${reasonIds}fold:${group.kind}`;
                return [
                  <li key="slotSpells" className={styles.fold}>
                    <button
                      type="button"
                      className={styles.foldToggle}
                      aria-expanded={open}
                      aria-controls={foldId}
                      onClick={() => {
                        toggleFold(group.kind);
                      }}
                    >
                      {t('actionsTab.slotSpells', { count: item.rows.length })}
                      <span className={styles.arrow}>
                        <DownArrowIcon />
                      </span>
                    </button>
                    <ul id={foldId} className={styles.list} hidden={!open}>
                      {open && item.rows.flatMap((row) => rowItems(row, group))}
                    </ul>
                  </li>,
                ];
              })}
            </ul>
          )}
        </Section>
      ))}
      <p role="status" className={styles.status}>
        {applied}
      </p>
      {regainDialog.isOpen && regainingRow !== undefined && regainingLine !== null && regainingLine.kind !== 'resource' && (
        <RegainDialog
          name={regainingRow.name}
          character={character}
          regain={regainingLine}
          onUse={(pick) => {
            const reason = regain(regainingRow, pick);
            if (reason === null) {
              void closeRegain(regainingRow.key);
            }
            return reason;
          }}
          onCancel={() => {
            void closeRegain(regainingRow.key);
          }}
        />
      )}
      {lineDialog.isOpen && lineRow !== undefined && linePick !== null && (
        <BringUpPicker
          campaignId={character.campaignId}
          pick={linePick.pending}
          bringUp={bringUp}
          onSaved={async (status) => {
            setApplied(lineApplied(linePick.spent, status));
            await closeLineUse(lineRow.key);
          }}
          onCancel={() => {
            void closeLineUse(lineRow.key);
          }}
        />
      )}
      {lineDialog.isOpen && lineRow !== undefined && lineHeal !== null && lineRow.heal !== null && rolls !== null && (
        <LineHealDialog
          name={lineRow.name}
          amount={healText(lineRow.heal, lineHeal.slotLevel, t)}
          rollParts={lineHealParts(lineRow.heal, lineHeal.slotLevel)}
          rolls={rolls}
          onRolled={(total) => applyHeal(lineRow, total)}
          onClose={() => {
            void closeLineUse(lineRow.key);
          }}
        />
      )}
      {lineDialog.isOpen && lineRow !== undefined && linePick === null && lineHeal === null && lineRow.slot !== null && (
        <SlotUseDialog
          name={lineRow.name}
          character={character}
          level={lineRow.slot}
          onUse={(slot) => spendBringingUp(lineRow, slot)}
          onCancel={() => {
            void closeLineUse(lineRow.key);
          }}
        />
      )}
      {formDialog.isOpen && formingRow !== undefined && formingStarts !== null && formingFilter !== null && (
        <FormPickerFlow
          campaignId={character.campaignId}
          title={formingStarts.name}
          creatures={formingFilter.creatures}
          level={formingFilter.level}
          recentForms={character.recentForms}
          refusal={formRefused}
          onPick={(entry) => {
            startFormOf(formingRow, entry);
          }}
          onCancel={() => {
            void closeForm(formingRow.key);
          }}
        />
      )}
      {viewDialog.isOpen && viewingSpell !== undefined && (
        <SpellViewDialog
          spell={viewingSpell}
          entry={casting?.entryOf(viewingSpell) ?? null}
          source={casting?.castLineOf(viewingSpell) ?? null}
          onClose={() => {
            void closeView(viewingSpell.id);
          }}
        />
      )}
      {pickDialog.isOpen && picking !== null && pickingRow !== undefined && pickingState !== null && pickingOptions !== null && (
        <StatePickDialog
          name={pickingState.name}
          options={pickingOptions.options}
          picked={picking.mode === 'change' ? pickingOptions.picked : null}
          submitLabel={t(picking.mode === 'change' ? 'actionsTab.change' : 'resources.use')}
          refusal={pickRefused === null ? null : t(`resources.refusals.${pickRefused}`)}
          onPick={(slug) => {
            pick(pickingRow, picking.mode, slug);
          }}
          onCancel={() => {
            void closePick(buttonKey(picking.key, picking.mode));
          }}
        />
      )}
    </div>
  );
}
