import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import {
  blankHomebrewForm,
  CLASS_EFFECT_FIELDS,
  firstHomebrewIssue,
  homebrewFormFrom,
  parseHomebrewForm,
  showsItemEffects,
  subclassEffectsMax,
  withoutHomebrewIssues,
  type EditableHomebrewEntry,
  type HomebrewField,
  type HomebrewForm,
  type HomebrewFormIssues,
  type HomebrewRefusal,
  type HomebrewType,
} from '@/domain/homebrewForm';
import { choicesOf } from '@/domain/choiceIds';
import { isEntryNameTaken } from '@/domain/homebrewPack';
import { newId } from '@/domain/id';
import { slugOf } from '@/domain/library';
import { homebrewEntryId, PACK_LIMITS } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { saveHomebrewEntry, type Library } from '@/platform/storage/packs';
import { BackgroundFields } from './homebrew/BackgroundFields';
import { EffectsField } from './homebrew/EffectsField';
import { ClassFields } from './homebrew/ClassFields';
import { CreatureFields } from './homebrew/CreatureFields';
import { FeatFields } from './homebrew/FeatFields';
import { FeatureFields } from './homebrew/FeatureFields';
import { ItemFields } from './homebrew/ItemFields';
import { LanguageFields } from './homebrew/LanguageFields';
import { MagicItemFields } from './homebrew/MagicItemFields';
import type { Cleared, FieldsProps } from './homebrew/parts';
import { RaceFields } from './homebrew/RaceFields';
import { SpellFields } from './homebrew/SpellFields';
import { SubclassFields } from './homebrew/SubclassFields';
import { SubraceFields } from './homebrew/SubraceFields';
import { ToolFields } from './homebrew/ToolFields';
import { nameLookup } from './libraryView';
import { sortPacks } from './packsView';
import { SelectField } from './SelectField';

export type HomebrewEditing =
  // `start`: a type for a blank form, or the form a new entry starts from, such as a feature at a class level.
  | { kind: 'new'; start: HomebrewType | HomebrewForm; packId: string }
  | { kind: 'edit'; entry: EditableHomebrewEntry };

interface HomebrewEditorDialogProps {
  editing: HomebrewEditing;
  library: Library;
  onCancel: () => void;
  onSaved: (entry: EditableHomebrewEntry) => Promise<void>;
}

export function HomebrewEditorDialog({ editing, library, onCancel, onSaved }: HomebrewEditorDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const entry = editing.kind === 'edit' ? editing.entry : null;
  const [form, setForm] = useState<HomebrewForm>(() =>
    editing.kind === 'edit'
      ? homebrewFormFrom(editing.entry)
      : typeof editing.start === 'string'
        ? blankHomebrewForm(editing.start, library.entries)
        : editing.start,
  );
  const [packId, setPackId] = useState(editing.kind === 'new' ? editing.packId : editing.entry.packId);
  const [slug] = useState(() => (editing.kind === 'new' ? newId() : slugOf(editing.entry)));
  const [issues, setIssues] = useState<HomebrewFormIssues>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const fields = useRef(new Map<HomebrewField, HTMLElement>());
  const nameOf = useMemo(() => nameLookup(library.entries), [library.entries]);

  function register(field: HomebrewField) {
    return (element: HTMLElement | null) => {
      if (element === null) {
        fields.current.delete(field);
      } else {
        fields.current.set(field, element);
      }
    };
  }

  function change(next: HomebrewForm, cleared?: Cleared) {
    setForm(next);
    setRefusal(null);
    if (cleared !== undefined) {
      setIssues((current) => withoutHomebrewIssues(current, typeof cleared === 'string' ? [cleared] : cleared));
    }
  }

  function refusalText(reason: HomebrewRefusal | null): string | null {
    switch (reason) {
      case 'noOwner':
        return form.type === 'feature' ? t(`library.homebrew.noOwners.${form.ownerType}`) : null;
      case 'tooManyClasses':
        return t('library.homebrew.tooManyClasses', { max: PACK_LIMITS.referencesMax });
      case 'invalid':
        return t('library.homebrew.invalid');
      case null:
        return null;
    }
  }

  async function save() {
    if (pending.current) {
      return;
    }
    const now = Date.now();
    const parsed = parseHomebrewForm(
      form,
      {
        id: entry?.id ?? homebrewEntryId(packId, form.type, slug),
        packId,
        createdAt: entry?.createdAt ?? now,
        updatedAt: now,
      },
      entry,
    );
    if (!parsed.ok) {
      // Rendered at once, so a refused field under a collapsed More is open before it takes focus.
      flushSync(() => {
        setIssues(parsed.issues);
        setRefusal(refusalText(parsed.refusal));
      });
      const first = firstHomebrewIssue(form, parsed.issues);
      if (first !== undefined) {
        fields.current.get(first)?.focus();
      }
      return;
    }
    if (isEntryNameTaken(parsed.entry, library.entries)) {
      setIssues({ name: { kind: 'entryNameTaken' } });
      setRefusal(null);
      fields.current.get('name')?.focus();
      return;
    }
    pending.current = true;
    setRefusal(null);
    try {
      await saveHomebrewEntry(parsed.entry);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    await onSaved(parsed.entry);
  }

  const shared = { issues, library, packId, slug, nameOf, register };
  const saved = useMemo(() => (entry === null ? [] : choicesOf(entry.entry).map((choice) => choice.id)), [entry]);

  return (
    <FormDialog
      title={
        editing.kind === 'new'
          ? t(`library.homebrew.newTitles.${form.type}`)
          : t('library.homebrew.editTitle', { name: editing.entry.entry.name })
      }
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      refusal={refusal}
      onSubmit={() => {
        void save();
      }}
      onCancel={onCancel}
    >
      {editing.kind === 'new' && (
        <SelectField
          label={t('library.homebrew.form.pack')}
          value={packId}
          choices={sortPacks(library.homebrewPacks).map((pack) => ({ value: pack.id, label: pack.name }))}
          onChange={(next) => {
            setPackId(next);
            setIssues((current) => withoutHomebrewIssues(current, ['name']));
          }}
        />
      )}
      <DialogField
        label={t('library.homebrew.form.name')}
        value={form.name}
        issue={issues.name}
        inputRef={(element) => {
          register('name')(element);
        }}
        onChange={(name) => {
          change({ ...form, name }, 'name');
        }}
      />
      <TypeFields form={form} isNew={editing.kind === 'new'} saved={saved} shared={shared} onChange={change} />
      {form.type !== 'spell' &&
        form.type !== 'tool' &&
        form.type !== 'language' &&
        form.type !== 'creature' &&
        (form.type !== 'item' || showsItemEffects(form)) && (
        <EffectsField
          effects={form.effects}
          {...(form.type === 'class' ? { others: [form.proficiencies, form.multiclassProficiencies] } : {})}
          saved={saved}
          {...(form.type === 'feature' ? { scope: { featureOwner: form.ownerType } } : {})}
          max={form.type === 'subclass' ? subclassEffectsMax(form) : PACK_LIMITS.effectsMax}
          entryType={form.type}
          issue={issues.effects}
          library={library}
          packId={packId}
          slug={slug}
          ownName={form.name.trim() === '' ? t(`library.homebrew.types.${form.type}`) : form.name.trim()}
          nameOf={nameOf}
          register={register('effects')}
          onChange={(effects) => {
            change({ ...form, effects }, form.type === 'class' ? CLASS_EFFECT_FIELDS : 'effects');
          }}
        />
      )}
      <DialogField
        label={t('library.homebrew.form.description')}
        value={form.description}
        issue={issues.description}
        textareaRef={(element) => {
          register('description')(element);
        }}
        rows={6}
        onChange={(description) => {
          change({ ...form, description }, 'description');
        }}
      />
    </FormDialog>
  );
}

function TypeFields({
  form,
  isNew,
  saved,
  shared,
  onChange,
}: {
  form: HomebrewForm;
  isNew: boolean;
  // The choice ids the saved entry holds.
  saved: readonly string[];
  shared: Omit<FieldsProps<HomebrewForm>, 'form' | 'onChange'>;
  onChange: (form: HomebrewForm, cleared?: Cleared) => void;
}) {
  switch (form.type) {
    case 'class':
      return <ClassFields form={form} isNew={isNew} saved={saved} onChange={onChange} {...shared} />;
    case 'subclass':
      return <SubclassFields form={form} onChange={onChange} {...shared} />;
    case 'race':
      return <RaceFields form={form} onChange={onChange} {...shared} />;
    case 'subrace':
      return <SubraceFields form={form} onChange={onChange} {...shared} />;
    case 'background':
      return <BackgroundFields form={form} onChange={onChange} {...shared} />;
    case 'feat':
      return <FeatFields form={form} onChange={onChange} {...shared} />;
    case 'feature':
      return <FeatureFields form={form} onChange={onChange} {...shared} />;
    case 'spell':
      return <SpellFields form={form} onChange={onChange} {...shared} />;
    case 'item':
      return <ItemFields form={form} onChange={onChange} {...shared} />;
    case 'magic-item':
      return <MagicItemFields form={form} onChange={onChange} {...shared} />;
    case 'tool':
      return <ToolFields form={form} onChange={onChange} {...shared} />;
    case 'language':
      return <LanguageFields form={form} onChange={onChange} {...shared} />;
    case 'creature':
      return <CreatureFields form={form} onChange={onChange} {...shared} />;
  }
}
