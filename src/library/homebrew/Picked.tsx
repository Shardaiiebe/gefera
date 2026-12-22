import { useId } from 'react';
import { FieldMessage } from '@/characters/FieldMessage';
import type { FieldIssue } from '@/domain/characterInput';
import type { EffectField } from '@/domain/effectForm';
import { slugOf } from '@/domain/library';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import type { Library } from '@/platform/storage/packs';
import type { NameLookup } from '../libraryView';
import { PickField } from './PickField';
import type { RegisterEffectField } from './StepsField';
import styles from './effects.module.scss';

interface PickedProps {
  field: EffectField;
  label: string;
  title: string;
  types: readonly EntryType[];
  slug: string | null;
  issue: FieldIssue | undefined;
  only?: (entry: LibraryEntry) => boolean;
  // Shown instead of Pick while nothing is picked and there is nothing to pick.
  empty?: string;
  // The picked entry's name, when the slug alone can't find it.
  name?: string;
  library: Library;
  packId: string;
  nameOf: NameLookup;
  register: RegisterEffectField;
  onPick: (slug: string) => void;
}

// A pick with its message; the wrapper takes focus when the pick is missing on Save.
export function Picked({ field, label, title, types, slug, issue, only, empty, name, library, packId, nameOf, register, onPick }: PickedProps) {
  const errorId = useId();
  const type = types[0] ?? 'feature';

  return (
    <div ref={register(field)} tabIndex={-1} className={styles.pick} {...(issue === undefined ? {} : { 'aria-describedby': errorId })}>
      <PickField
        label={label}
        name={slug === null ? null : (name ?? nameOf(packId, type, slug))}
        picker={{ library, title, types, ...(only === undefined ? {} : { only }) }}
        {...(empty === undefined ? {} : { empty })}
        onPick={(entry) => {
          onPick(slugOf(entry));
        }}
      />
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

export function isWeapon(entry: LibraryEntry): boolean {
  return entry.type === 'item' && entry.entry.weapon !== null;
}
