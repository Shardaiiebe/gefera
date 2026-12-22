import { useEffect, useRef, useState, type ComponentType } from 'react';
import { useBackToClose } from '@/hooks/useBackToClose';
import type { PartDialogProps } from './CreaturePartDialogs';
import { AddButton } from './parts';
import effects from './effects.module.scss';
import styles from './homebrew.module.scss';

type PartsView = { kind: 'new' } | { kind: 'edit'; index: number };

interface CreaturePartsFieldProps<P> {
  legend: string;
  none: string;
  addLabel: string;
  parts: readonly P[];
  max: number;
  cardText: (part: P) => string;
  // The names of the creature's other attacks and actions, apart from the part at `index`.
  taken: (index: number | null) => string[];
  dialog: ComponentType<PartDialogProps<P>>;
  onChange: (parts: P[]) => void;
}

// A creature's attacks or other actions as cards, each opening its form, and an Add opening a blank one.
export function CreaturePartsField<P>({ legend, none, addLabel, parts, max, cardText, taken, dialog: Dialog, onChange }: CreaturePartsFieldProps<P>) {
  const addRef = useRef<HTMLButtonElement>(null);
  const cards = useRef(new Map<number, HTMLButtonElement>());
  const focusAfter = useRef<number | 'add' | null>(null);
  const [view, setView] = useState<PartsView | null>(null);
  const flow = useBackToClose(() => {
    focusAfter.current = view?.kind === 'edit' ? view.index : 'add';
    setView(null);
  });
  const open = flow.isOpen ? view : null;
  const editing = open?.kind === 'edit' ? parts[open.index] : undefined;

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'add') {
      addRef.current?.focus();
    } else if (target !== null) {
      (cards.current.get(target) ?? addRef.current)?.focus();
    }
  });

  function start(next: PartsView) {
    setView(next);
    flow.open();
  }

  async function close(focus: number | 'add', next?: P[]) {
    if (next !== undefined) {
      onChange(next);
    }
    focusAfter.current = focus;
    await flow.close();
    setView(null);
  }

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {parts.length === 0 ? (
        <p className={styles.none}>{none}</p>
      ) : (
        <ul className={effects.list}>
          {parts.map((part, index) => (
            <li key={index} className={effects.card}>
              <button
                ref={(element) => {
                  if (element === null) {
                    cards.current.delete(index);
                  } else {
                    cards.current.set(index, element);
                  }
                }}
                type="button"
                className={effects.open}
                onClick={() => {
                  start({ kind: 'edit', index });
                }}
              >
                {cardText(part)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddButton
        label={addLabel}
        count={parts.length}
        max={max}
        buttonRef={addRef}
        onAdd={() => {
          start({ kind: 'new' });
        }}
      />
      {open?.kind === 'new' && (
        <Dialog
          taken={taken(null)}
          onSave={(part) => {
            void close(parts.length, [...parts, part]);
          }}
          onCancel={() => {
            void close('add');
          }}
        />
      )}
      {open?.kind === 'edit' && editing !== undefined && (
        <Dialog
          saved={editing}
          taken={taken(open.index)}
          onSave={(part) => {
            void close(
              open.index,
              parts.map((held, at) => (at === open.index ? part : held)),
            );
          }}
          onDelete={() => {
            void close(
              'add',
              parts.filter((_, at) => at !== open.index),
            );
          }}
          onCancel={() => {
            void close(open.index);
          }}
        />
      )}
    </fieldset>
  );
}
