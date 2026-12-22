import { useTranslation } from 'react-i18next';
import { namedHolder, referableOf, referenceHolderTypes, type Named, type NamedKind } from '@/domain/choiceIds';
import { referenceFields, type EffectField, type EffectFormIssues, type ReferenceForm, type ReferencePrefix } from '@/domain/effectForm';
import { slugOf } from '@/domain/library';
import type { LibraryEntry } from '@/domain/pack';
import type { Library } from '@/platform/storage/packs';
import { upperFirst, type NameLookup } from '../libraryView';
import { SelectField, type Choice } from '../SelectField';
import { Picked } from './Picked';
import type { RegisterEffectField } from './StepsField';

const OTHER = '@other';
const UNPICKED = '#';

const LABELS = {
  resource: {
    other: 'library.homebrew.effects.form.otherResource',
    entry: 'library.homebrew.effects.form.resourceEntry',
    picker: 'library.homebrew.effects.pickers.resourceEntry',
    empty: 'library.homebrew.effects.form.noResourceHolders',
    named: 'library.homebrew.effects.form.resource',
  },
  state: {
    other: 'library.homebrew.effects.form.otherState',
    entry: 'library.homebrew.effects.form.stateEntry',
    picker: 'library.homebrew.effects.pickers.stateEntry',
    empty: 'library.homebrew.effects.form.noStateHolders',
    named: 'library.homebrew.effects.form.stateName',
  },
  creature: {
    other: 'library.homebrew.effects.form.otherCreature',
    entry: 'library.homebrew.effects.form.creatureEntry',
    picker: 'library.homebrew.effects.pickers.creatureEntry',
    empty: 'library.homebrew.effects.form.noCreatureHolders',
    named: 'library.homebrew.effects.form.creatureName',
  },
  companion: {
    other: 'library.homebrew.effects.form.otherCompanion',
    entry: 'library.homebrew.effects.form.companionEntry',
    picker: 'library.homebrew.effects.pickers.companionEntry',
    empty: 'library.homebrew.effects.form.noCompanionHolders',
    named: 'library.homebrew.effects.form.companionName',
  },
} as const satisfies Record<NamedKind, Record<string, string>>;

// The resources, states, companions and forms, companions a line can bring up, and line names of the entry being
// edited, as its effect lists hold them now.
export interface OwnNamed {
  resource: readonly Named[];
  state: readonly Named[];
  creature: readonly Named[];
  companion: readonly Named[];
  lines: readonly string[];
}

interface ReferenceFieldProps {
  kind: NamedKind;
  prefix: ReferencePrefix;
  label: string;
  // The choice for no reference; without it one is needed.
  noneLabel?: string;
  // Only one of another entry's, picked without the first select: `label` is the entry pick's.
  otherOnly?: boolean;
  form: ReferenceForm;
  own: readonly Named[];
  issues: EffectFormIssues;
  library: Library;
  packId: string;
  slug: string;
  nameOf: NameLookup;
  register: RegisterEffectField;
  onChange: (form: ReferenceForm, cleared: readonly EffectField[]) => void;
}

function namedChoices(named: readonly Named[], kept: string | null, value: (id: string) => string): Choice[] {
  const choices = named.map((each) => ({ value: value(each.id), label: each.name }));
  return kept === null || named.some((each) => each.id === kept) ? choices : [{ value: value(kept), label: upperFirst(kept.replaceAll('-', ' ')) }, ...choices];
}

function selected(form: ReferenceForm): string {
  switch (form.of) {
    case 'none':
      return '';
    case 'own':
      return form.id === null ? UNPICKED : `#${form.id}`;
    case 'other':
      return OTHER;
  }
}

// A resource, state, companion or form picked by name: one of this entry's, or one of another entry's after picking that entry.
export function ReferenceField({
  kind,
  prefix,
  label,
  noneLabel,
  otherOnly = false,
  form,
  own,
  issues,
  library,
  packId,
  slug,
  nameOf,
  register,
  onChange,
}: ReferenceFieldProps) {
  const { t } = useTranslation();
  const fields = referenceFields(prefix);
  const holder = form.of === 'other' && form.owner !== null ? namedHolder(library.entries, form.owner, kind) : null;
  const noneYet = { value: UNPICKED, label: t('library.homebrew.noneYet') };
  const labels = LABELS[kind];
  const choices: Choice[] = [
    ...(noneLabel === undefined ? (form.of === 'own' && form.id === null ? [noneYet] : []) : [{ value: '', label: noneLabel }]),
    ...namedChoices(own, form.of === 'own' ? form.id : null, (id) => `#${id}`),
    { value: OTHER, label: t(labels.other) },
  ];
  const holdsKind = (entry: LibraryEntry) => slugOf(entry) !== slug && referableOf(entry, kind).length > 0;

  return (
    <>
      {!otherOnly && (
        <SelectField
          label={label}
          value={selected(form)}
          choices={choices}
          issue={form.of === 'other' ? undefined : issues[prefix]}
          {...(form.of === 'other' ? {} : { selectRef: register(prefix) })}
          onChange={(value) => {
            if (value === UNPICKED) {
              return;
            }
            const next: ReferenceForm =
              value === '' ? { of: 'none', owner: null, id: null } : value === OTHER ? { of: 'other', owner: null, id: null } : { of: 'own', owner: null, id: value.slice(1) };
            onChange(next, fields);
          }}
        />
      )}
      {form.of === 'other' && (
        <>
          <Picked
            field={`${prefix}.entry`}
            label={otherOnly ? label : t(labels.entry)}
            title={t(labels.picker)}
            types={referenceHolderTypes(kind)}
            only={holdsKind}
            empty={t(labels.empty)}
            slug={form.owner}
            issue={issues[`${prefix}.entry`]}
            {...(holder === null ? {} : { name: holder.entry.entry.name })}
            library={library}
            packId={packId}
            nameOf={nameOf}
            register={register}
            onPick={(owner) => {
              const named = namedHolder(library.entries, owner, kind)?.named ?? [];
              onChange({ of: 'other', owner, id: named.length === 1 ? (named[0]?.id ?? null) : null }, fields);
            }}
          />
          {form.owner !== null && (
            <SelectField
              label={t(labels.named)}
              value={form.id ?? ''}
              choices={[...(form.id === null ? [{ value: '', label: t('library.homebrew.noneYet') }] : []), ...namedChoices(holder?.named ?? [], form.id, (id) => id)]}
              issue={issues[prefix]}
              selectRef={register(prefix)}
              onChange={(id) => {
                onChange({ ...form, id: id === '' ? null : id }, [prefix]);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
