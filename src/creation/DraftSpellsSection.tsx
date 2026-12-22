import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { slugLabel } from '@/characters/automationText';
import { Section } from '@/characters/Section';
import { slugOf } from '@/domain/library';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import type { PickerNarrow } from '@/library/LibraryPickerDialog';
import type { OpenChoice, SpellcastingSource } from '@/rules/derive';
import { otherSchoolsLeft } from '@/rules/spellbook';
import { onSpellList, type SpellList } from '@/rules/spellList';
import { choiceTitle, pickCountText, schoolsText } from './creationText';
import {
  spellHeldElsewhere,
  highestSpellLevel,
  knownSchools,
  partChoices,
  spellChoiceOffers,
  spellLevelOffers,
  spellSchoolOffers,
  withPick,
  withSpellKnown,
} from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import { PickButton } from './PickButton';
import styles from './DraftBuild.module.scss';

export function DraftSpellsSection(props: BuildPartProps) {
  const { build, sheet } = props;
  const [buildClass] = build.classes;
  const lines = sheet.spellcasting.filter((line) => line.list !== null && line.key === buildClass?.class.entryId);

  return (
    <>
      {lines.map((line) => (
        <ClassSpells key={line.key} line={line} {...props} />
      ))}
      {partChoices(sheet, build, 'spells').map((choice) => (
        <ChoiceSpells key={choice.key} choice={choice} {...props} />
      ))}
    </>
  );
}

interface PickGroupProps {
  campaignId: string;
  title: string;
  status: string;
  pickLabel: string;
  types: readonly EntryType[];
  picked: readonly string[];
  offers: (entry: LibraryEntry) => boolean;
  held?: (entry: LibraryEntry) => boolean;
  narrow?: PickerNarrow;
  nameOf: (slug: string) => string;
  onChange: (slug: string, picked: boolean) => void;
  from?: string;
  note?: string;
  noOptions?: string;
}

function PickedRows({ picked, nameOf, onChange }: Pick<PickGroupProps, 'picked' | 'nameOf' | 'onChange'>) {
  const { t } = useTranslation();

  return picked.length === 0 ? null : (
    <ul className={styles.rows}>
      {picked.map((slug) => (
        <li key={slug} className={styles.row}>
          <span className={styles.rowText}>{nameOf(slug)}</span>
          <button
            type="button"
            className={styles.button}
            aria-label={t('creationRules.removeNamed', { name: nameOf(slug) })}
            onClick={() => {
              onChange(slug, false);
            }}
          >
            {t('creationRules.remove')}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function classListNarrow(list: SpellList, t: TFunction, fits: (entry: LibraryEntry) => boolean = () => true): PickerNarrow {
  return { label: t('automation.spells.allSpells'), keep: (entry) => onSpellList(list, entry) && fits(entry) };
}

export function PickGroup({ campaignId, title, status, pickLabel, types, picked, offers, held, narrow, nameOf, onChange, from, note, noOptions }: PickGroupProps) {
  return (
    <div className={styles.group}>
      <h3 className={styles.subheading}>{title}</h3>
      {from !== undefined && <p className={styles.muted}>{from}</p>}
      <p className={styles.muted}>{status}</p>
      {note !== undefined && <p className={styles.muted}>{note}</p>}
      <PickedRows picked={picked} nameOf={nameOf} onChange={onChange} />
      {noOptions === undefined ? (
        <PickButton
          campaignId={campaignId}
          label={pickLabel}
          title={pickLabel}
          types={types}
          only={offers}
          taken={picked.map(nameOf)}
          {...(held === undefined ? {} : { held })}
          narrow={narrow}
          onPick={(entry) => {
            onChange(slugOf(entry), true);
          }}
        />
      ) : (
        <p className={styles.muted}>{noOptions}</p>
      )}
    </div>
  );
}

function ClassSpells({ line, draft, build, sheet, rules, saveBuild }: BuildPartProps & { line: SpellcastingSource }) {
  const { t } = useTranslation();
  const [buildClass] = build.classes;
  const known = buildClass?.spellsKnown ?? [];
  const levelOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.level ?? null;
  const nameOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
  const list = line.list ?? { classes: [], spells: [] };
  const missing = known.filter((slug) => levelOf(slug) === null);
  const levelled = known.filter((slug) => (levelOf(slug) ?? 0) > 0);
  const maxLevel = highestSpellLevel(sheet);
  const count = line.spellsKnown?.max ?? line.book?.free ?? null;
  const { schools } = line;
  const left = schools === null ? 0 : otherSchoolsLeft(schools, buildClass?.levels.length ?? 0, knownSchools(levelled, rules.library));
  const change = (slug: string, picked: boolean) => {
    saveBuild(withSpellKnown(build, slug, picked));
  };
  const held = (entry: LibraryEntry) => spellHeldElsewhere(sheet.spells, known, slugOf(entry));

  return (
    <Section title={line.name}>
      {line.cantripsKnown !== null && (
        <PickGroup
          campaignId={draft.campaignId}
          title={t('creationRules.cantrips')}
          status={pickCountText({ count: line.cantripsKnown.max, picked: known.filter((slug) => levelOf(slug) === 0) }, t)}
          pickLabel={t('creationRules.pickCantrip')}
          types={['spell']}
          picked={known.filter((slug) => levelOf(slug) === 0)}
          offers={(entry) => spellLevelOffers(true, 0, entry)}
          held={held}
          narrow={classListNarrow(list, t)}
          nameOf={nameOf}
          onChange={change}
        />
      )}
      {count !== null && (count > 0 || levelled.length > 0) && (
        <PickGroup
          campaignId={draft.campaignId}
          title={t(line.book === null ? 'creationRules.spellsKnown' : 'creationRules.spellbook')}
          status={pickCountText({ count, picked: levelled }, t)}
          {...(schools === null ? {} : { note: schoolsText(schools, left, t) })}
          pickLabel={t('creationRules.pickSpell')}
          types={['spell']}
          picked={levelled}
          offers={(entry) => spellLevelOffers(false, maxLevel, entry)}
          held={held}
          narrow={classListNarrow(list, t, (entry) => spellSchoolOffers(schools, left, entry))}
          nameOf={nameOf}
          onChange={change}
        />
      )}
      {missing.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.subheading}>{t('creationRules.notInLibrary')}</h3>
          <PickedRows picked={missing} nameOf={nameOf} onChange={change} />
        </div>
      )}
      {line.prepared !== null && <p className={styles.muted}>{t('creationRules.prepareLater')}</p>}
    </Section>
  );
}

function ChoiceSpells({ choice, draft, build, sheet, rules, saveBuild }: BuildPartProps & { choice: OpenChoice }) {
  const { t } = useTranslation();
  const { spec } = choice;
  const nameOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);

  return (
    <Section title={choice.source.name}>
      <PickGroup
        campaignId={draft.campaignId}
        title={choiceTitle(choice, t)}
        status={pickCountText(choice, t)}
        pickLabel={isCantripChoice(spec) ? t('creationRules.pickCantrip') : t('creationRules.pickSpell')}
        types={['spell']}
        picked={choice.picked}
        offers={(entry) => spec.type === 'spell' && spellChoiceOffers(spec, entry, sheet, choice.classId)}
        nameOf={nameOf}
        onChange={(slug, picked) => {
          saveBuild(withPick(build, choice.key, slug, picked));
        }}
      />
    </Section>
  );
}

export function isCantripChoice(spec: OpenChoice['spec']): boolean {
  return spec.type === 'spell' && !Array.isArray(spec.from) && spec.from.maxLevel === 0;
}
