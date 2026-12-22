import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import type { FieldIssue } from '@/domain/characterInput';
import { choiceIdsFor, creatureReferencesIn, formReferencesIn, namedOf, referencedName, sharedPoolsOf, type ChoiceIdStyle } from '@/domain/choiceIds';
import { blankEffectForm, effectFormFrom, type EffectChoice, type EffectForm } from '@/domain/effectForm';
import { lineNames, type Effect } from '@/domain/effects';
import type { HomebrewType } from '@/domain/homebrewForm';
import { effectSummary, type EffectNames } from '@/domain/effectText';
import { useBackToClose } from '@/hooks/useBackToClose';
import type { Library } from '@/platform/storage/packs';
import type { EffectScope } from './EffectFields';
import type { NameLookup } from '../libraryView';
import { EffectFormDialog, EffectKindDialog } from './EffectDialogs';
import type { OwnNamed } from './ReferenceField';
import styles from './effects.module.scss';
import homebrew from './homebrew.module.scss';

// Picking a kind swaps its form in on the same history entry, so Back closes the whole flow.
type EffectsView = { kind: 'choose' } | { kind: 'new'; form: EffectForm } | { kind: 'edit'; index: number };

interface EffectsFieldProps {
  // The group's title, Effects by default.
  legend?: string;
  effects: readonly Effect[];
  // The entry's other effect lists, whose choice ids a new choice here avoids.
  others?: readonly (readonly Effect[])[];
  // The kinds Add effect offers, every kind by default.
  kinds?: readonly EffectChoice[];
  idStyle?: ChoiceIdStyle;
  // The choice ids the saved entry holds: an edit keeps them and a new choice never takes one.
  saved?: readonly string[];
  scope?: EffectScope;
  // How many effects the group takes: fewer than a pack holds when other fields of the entry write some.
  max: number;
  entryType: HomebrewType;
  issue: FieldIssue | undefined;
  library: Library;
  packId: string;
  slug: string;
  ownName: string;
  nameOf: NameLookup;
  register: (element: HTMLElement | null) => void;
  onChange: (effects: Effect[]) => void;
}

// The entry's effects as cards in creation order, each opening its form, and Add effect opening "What does it do?".
export function EffectsField({
  legend,
  effects,
  others = [],
  kinds,
  idStyle = 'entry',
  saved = [],
  scope = {},
  max,
  entryType,
  issue,
  library,
  packId,
  slug,
  ownName,
  nameOf,
  register,
  onChange,
}: EffectsFieldProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const errorId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const cards = useRef(new Map<number, HTMLButtonElement>());
  const focusAfter = useRef<number | 'add' | null>(null);
  const [view, setView] = useState<EffectsView | null>(null);
  const flow = useBackToClose(() => {
    focusAfter.current = view?.kind === 'edit' ? view.index : 'add';
    setView(null);
  });
  const full = effects.length >= max;
  const lists = [effects, ...others];
  const own: OwnNamed = {
    resource: namedOf(lists, 'resource'),
    state: namedOf(lists, 'state'),
    creature: namedOf(lists, 'creature'),
    companion: namedOf(lists, 'companion'),
    lines: lineNames({ name: ownName, effects: lists.flat() }),
  };
  const names: EffectNames = {
    entry: (types, entrySlug) => {
      const all = typeof types === 'string' ? [types] : types;
      const found = all.map((type) => nameOf.found(packId, type, entrySlug)).find((name) => name !== null);
      return found ?? nameOf(packId, all[0] ?? 'feature', entrySlug);
    },
    own: ownName,
    state: (reference) => referencedName(reference, 'state', own.state, library.entries),
    creature: (reference) => referencedName(reference, 'creature', own.creature, library.entries),
  };
  const choiceIds = (without: number | null) => {
    const ids = choiceIdsFor([effects.filter((_, at) => at !== without), ...others], saved, idStyle);
    return {
      ...ids,
      sharedKeys: [...sharedPoolsOf(library.entries).keys()],
      creatures: [...(ids.creatures ?? []), ...creatureReferencesIn(library.entries)],
      forms: [...(ids.forms ?? []), ...formReferencesIn(library.entries)],
    };
  };
  const open = flow.isOpen ? view : null;
  const editing = open?.kind === 'edit' ? effects[open.index] : undefined;

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'add') {
      addRef.current?.focus();
    } else if (target !== null) {
      (cards.current.get(target) ?? addRef.current)?.focus();
    }
  });

  function start(next: EffectsView) {
    setView(next);
    flow.open();
  }

  async function close(focus: number | 'add', next?: Effect[]) {
    if (next !== undefined) {
      onChange(next);
    }
    focusAfter.current = focus;
    await flow.close();
    setView(null);
  }

  return (
    <fieldset
      ref={full ? register : undefined}
      tabIndex={full ? -1 : undefined}
      className={homebrew.group}
      {...(issue === undefined ? {} : { 'aria-describedby': errorId })}
    >
      <legend className={homebrew.legend}>{legend ?? t('library.homebrew.effects.legend')}</legend>
      {effects.length === 0 ? (
        <p className={homebrew.none}>{t('library.homebrew.effects.none')}</p>
      ) : (
        <ul className={styles.list}>
          {effects.map((effect, index) => (
            <li key={index} className={styles.card}>
              <button
                ref={(element) => {
                  if (element === null) {
                    cards.current.delete(index);
                  } else {
                    cards.current.set(index, element);
                  }
                }}
                type="button"
                className={styles.open}
                onClick={() => {
                  start({ kind: 'edit', index });
                }}
              >
                {effectSummary(effect, names, t)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={homebrew.picked}>
        <button
          ref={(element) => {
            addRef.current = element;
            if (!full) {
              register(element);
            }
          }}
          type="button"
          className={homebrew.button}
          disabled={full}
          {...(full ? { 'aria-describedby': limitId } : {})}
          onClick={() => {
            start({ kind: 'choose' });
          }}
        >
          {t('library.homebrew.effects.add')}
        </button>
        {full && (
          <p id={limitId} className={homebrew.none}>
            {t('library.homebrew.atMost', { max })}
          </p>
        )}
      </div>
      <FieldMessage id={errorId} issue={issue ?? null} />
      {open?.kind === 'choose' && (
        <EffectKindDialog
          {...(kinds === undefined ? {} : { kinds })}
          onPick={(kind) => {
            setView({ kind: 'new', form: blankEffectForm(kind, entryType, scope.featureOwner) });
          }}
          onCancel={() => {
            void close('add');
          }}
        />
      )}
      {open?.kind === 'new' && (
        <EffectFormDialog
          initial={open.form}
          library={library}
          packId={packId}
          slug={slug}
          entryType={entryType}
          scope={scope}
          nameOf={nameOf}
          own={own}
          choiceIds={choiceIds(null)}
          {...(kinds === undefined ? {} : { kinds })}
          onSave={(effect) => {
            void close(effects.length, [...effects, effect]);
          }}
          onCancel={() => {
            void close('add');
          }}
        />
      )}
      {open?.kind === 'edit' && editing !== undefined && (
        <EffectFormDialog
          initial={effectFormFrom(editing, entryType, scope.featureOwner)}
          library={library}
          packId={packId}
          slug={slug}
          entryType={entryType}
          scope={scope}
          nameOf={nameOf}
          own={own}
          choiceIds={choiceIds(open.index)}
          {...(kinds === undefined ? {} : { kinds })}
          saved={editing}
          onSave={(effect) => {
            void close(
              open.index,
              effects.map((held, at) => (at === open.index ? effect : held)),
            );
          }}
          onDelete={() => {
            void close(
              'add',
              effects.filter((_, at) => at !== open.index),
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
