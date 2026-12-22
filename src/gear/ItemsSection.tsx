import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOtherChange } from '@/characters/otherChange';
import { Section } from '@/characters/Section';
import { attunedCount, type Holder, type Item } from '@/domain/inventory';
import { gearFromEntry, itemFieldsFromEntry } from '@/domain/libraryCopy';
import { libraryRefOf, type LibraryEntry } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { AddChoiceDialog } from '@/library/AddChoiceDialog';
import { LibraryPickerDialog } from '@/library/LibraryPickerDialog';
import { GEAR_FILTERS, GEAR_TYPES } from '@/library/libraryView';
import { createItem } from '@/platform/storage/items';
import { useGearRules } from './gearLibrary';
import { containerTotal, focusOutcome, gearEntries, offersEquip, ownerHolder, weightText, type GearOwner } from './gearView';
import { EditItemDialog, ItemDialog } from './ItemDialog';
import { ItemRow, type RegisterControl } from './ItemRow';
import { MoveDialog } from './MoveDialog';
import { moveDestinations, type MoveTargetLists } from './moveDestinations';
import styles from './ItemsSection.module.scss';

interface ItemsSectionProps {
  owner: GearOwner;
  campaignId: string;
  items: readonly Item[];
  targets: MoveTargetLists;
  playValues: boolean;
}

type AddStep = 'choose' | 'library' | 'own';

type DialogState =
  | { kind: 'add'; container: Item | null; step: AddStep }
  | { kind: 'edit'; item: Item }
  | { kind: 'move'; item: Item };

type FocusRequest =
  | { kind: 'control'; key: string }
  | { kind: 'item'; id: string; holder: Holder | null; control: 'edit' | 'move' };

type CloseDialog = (focus: FocusRequest) => Promise<void>;

function addKey(container: Item | null): string {
  return `add:${container?.id ?? ''}`;
}

function openerOf(state: DialogState): FocusRequest {
  return state.kind === 'add'
    ? { kind: 'control', key: addKey(state.container) }
    : { kind: 'item', id: state.item.id, holder: state.item.holder, control: state.kind };
}

export function ItemsSection({ owner, campaignId, items, targets, playValues }: ItemsSectionProps) {
  const { t } = useTranslation();
  const [dialogState, setDialogState] = useState<DialogState | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const controls = useRef(new Map<string, HTMLElement>());
  const focusRequest = useRef<FocusRequest | null>(null);
  const { library } = useGearRules();
  const dialog = useBackToClose(() => {
    if (dialogState !== null) {
      focusRequest.current = openerOf(dialogState);
    }
  });
  const entries = gearEntries(ownerHolder(owner), items);
  const attunement =
    owner.kind === 'character' ? { limit: owner.attunementLimit, count: attunedCount(owner.id, items) } : null;

  // Focus waits for the live list: a moved item shows up in its new place, a deleted or given one disappears.
  useEffect(() => {
    const request = focusRequest.current;
    if (request === null) {
      return;
    }
    if (request.kind === 'control') {
      focusRequest.current = null;
      controls.current.get(request.key)?.focus();
      return;
    }
    const outcome = focusOutcome(request.id, request.holder, items);
    if (outcome === 'wait') {
      return;
    }
    focusRequest.current = null;
    if (outcome === 'item') {
      controls.current.get(`${request.control}:${request.id}`)?.focus();
    } else {
      headingRef.current?.focus();
    }
  });

  function register(key: string, element: HTMLElement | null) {
    if (element === null) {
      controls.current.delete(key);
    } else {
      controls.current.set(key, element);
    }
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

  function row(item: Item) {
    return (
      <ItemRow
        item={item}
        attunement={attunement}
        equip={offersEquip(item, owner, library)}
        playValues={playValues}
        register={register}
        onEdit={() => {
          open({ kind: 'edit', item });
        }}
        onMove={() => {
          open({ kind: 'move', item });
        }}
      />
    );
  }

  return (
    <Section title={t('gear.items')} headingRef={headingRef}>
      {playValues && (
        <AddItemButton
          container={null}
          register={register}
          onAdd={() => {
            open({ kind: 'add', container: null, step: 'choose' });
          }}
        />
      )}
      {playValues && (
        <p role="status" className={styles.added}>
          {added === null ? '' : t('library.added', { name: added })}
        </p>
      )}
      {entries.length === 0 ? (
        <p className={styles.status}>{t('gear.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {entries.map((entry) => {
            const total = weightText(containerTotal(entry));
            return (
              <li key={entry.item.id} className={styles.entry}>
                {row(entry.item)}
                {entry.item.isContainer && (
                  <div className={styles.contents}>
                    {playValues && (
                      <AddItemButton
                        container={entry.item}
                        register={register}
                        onAdd={() => {
                          open({ kind: 'add', container: entry.item, step: 'choose' });
                        }}
                      />
                    )}
                    {entry.contents.length === 0 ? (
                      <p className={styles.status}>{t('gear.containerEmpty')}</p>
                    ) : (
                      <ul className={styles.list}>
                        {entry.contents.map((item) => (
                          <li key={item.id}>{row(item)}</li>
                        ))}
                      </ul>
                    )}
                    {entry.item.contentsWeightless && <p className={styles.status}>{t('gear.weightless')}</p>}
                    {entry.contents.length > 0 && total !== null && (
                      <p className={styles.total}>{t('gear.containerTotal', { weight: total })}</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {dialog.isOpen && dialogState !== null && (
        <GearDialog
          state={dialogState}
          owner={owner}
          campaignId={campaignId}
          items={items}
          targets={targets}
          onStep={(step) => {
            if (dialogState.kind === 'add') {
              setDialogState({ ...dialogState, step });
            }
          }}
          onAdded={async (name) => {
            setAdded(name);
            await closeDialog(openerOf(dialogState));
          }}
          onClose={closeDialog}
        />
      )}
    </Section>
  );
}

function AddItemButton({
  container,
  register,
  onAdd,
}: {
  container: Item | null;
  register: RegisterControl;
  onAdd: () => void;
}) {
  const { t } = useTranslation();

  return (
    <button
      ref={(element) => {
        register(addKey(container), element);
      }}
      type="button"
      className={styles.add}
      {...(container === null ? {} : { 'aria-label': t('gear.addTo', { name: container.name }) })}
      onClick={onAdd}
    >
      {t('gear.add')}
    </button>
  );
}

function GearDialog({
  state,
  owner,
  campaignId,
  items,
  targets,
  onStep,
  onAdded,
  onClose,
}: {
  state: DialogState;
  owner: GearOwner;
  campaignId: string;
  items: readonly Item[];
  targets: MoveTargetLists;
  onStep: (step: AddStep) => void;
  onAdded: (name: string) => Promise<void>;
  onClose: CloseDialog;
}) {
  const { t } = useTranslation();
  const opener = openerOf(state);
  const cancel = () => {
    void onClose(opener);
  };

  switch (state.kind) {
    case 'add': {
      const holder: Holder =
        state.container === null ? ownerHolder(owner) : { kind: 'container', id: state.container.id };
      const title = state.container === null ? t('gear.add') : t('gear.addTo', { name: state.container.name });
      switch (state.step) {
        case 'choose':
          return (
            <AddChoiceDialog
              title={title}
              onOwn={() => {
                onStep('own');
              }}
              onLibrary={() => {
                onStep('library');
              }}
              onCancel={cancel}
            />
          );
        case 'library':
          return (
            <GearPicker
              campaignId={campaignId}
              holder={holder}
              title={
                state.container === null
                  ? t('library.pickItem')
                  : t('library.pickItemTo', { name: state.container.name })
              }
              onCancel={cancel}
              onAdded={onAdded}
            />
          );
        case 'own':
          return (
            <ItemDialog
              item={null}
              holder={holder}
              title={title}
              owner={owner}
              contentsCount={0}
              onCancel={cancel}
              onSaved={() => onClose(opener)}
            />
          );
      }
    }
    case 'edit':
      return (
        <EditItemDialog
          item={state.item}
          holder={state.item.holder}
          title={t('gear.edit', { name: state.item.name })}
          owner={owner}
          contentsCount={
            items.filter((item) => item.holder.kind === 'container' && item.holder.id === state.item.id).length
          }
          onCancel={cancel}
          onSaved={() => onClose(opener)}
          onDeleted={() => onClose({ kind: 'item', id: state.item.id, holder: null, control: 'edit' })}
        />
      );
    case 'move': {
      const item = items.find((candidate) => candidate.id === state.item.id) ?? state.item;
      return (
        <MoveDialog
          item={item}
          destinations={moveDestinations(item, owner, items, targets)}
          onCancel={cancel}
          onMoved={(to, count) =>
            onClose({
              kind: 'item',
              id: item.id,
              holder: count === item.quantity ? to : item.holder,
              control: 'move',
            })
          }
        />
      );
    }
  }
}

function GearPicker({
  campaignId,
  holder,
  title,
  onCancel,
  onAdded,
}: {
  campaignId: string;
  holder: Holder;
  title: string;
  onCancel: () => void;
  onAdded: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const report = useReportError();
  const otherChange = useOtherChange();
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);

  async function add(entry: LibraryEntry) {
    if (pending.current || (entry.type !== 'item' && entry.type !== 'magic-item' && entry.type !== 'tool')) {
      return;
    }
    pending.current = true;
    setRefusal(null);
    let created: Awaited<ReturnType<typeof createItem>>;
    try {
      created = await createItem(holder, itemFieldsFromEntry(entry), libraryRefOf(entry), gearFromEntry(entry));
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    if (!created.ok) {
      setRefusal(t(`gear.refusals.${created.reason}`));
      pending.current = false;
      return;
    }
    otherChange();
    await onAdded(entry.entry.name);
  }

  return (
    <LibraryPickerDialog
      campaignId={campaignId}
      title={title}
      types={GEAR_TYPES}
      filters={GEAR_FILTERS}
      refusal={refusal}
      onPick={(entry) => {
        void add(entry);
      }}
      onCancel={onCancel}
    />
  );
}
