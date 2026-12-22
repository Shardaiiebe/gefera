import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { invalidPicksText, slugLabel } from '@/characters/automationText';
import type { DraftBuild } from '@/domain/draft';
import { slugOf, type Library } from '@/domain/library';
import type { OpenChoice, Sheet } from '@/rules/derive';
import { alsoFrom, type BuildGrant } from '@/rules/deriveProficiencies';
import { choiceTitle, optionLabelText, pickCountText } from './creationText';
import { buildGrants, choiceOptions, choicePickToggled, withPicks, type ChoiceOption, type Rules } from './draftBuild';
import { PickGroup } from './DraftSpellsSection';
import styles from './DraftBuild.module.scss';

interface DraftChoicesProps {
  choices: readonly OpenChoice[];
  campaignId: string;
  sheet: Sheet;
  rules: Rules;
  build: DraftBuild;
  saveBuild: (build: DraftBuild) => void;
}

export function DraftChoices({ choices, ...props }: DraftChoicesProps) {
  const grants = buildGrants(props.build, props.rules.library);
  return choices.map((choice) => <ChoiceGroup key={choice.key} choice={choice} grants={grants} {...props} />);
}

type ChoiceGroupProps = { choice: OpenChoice; grants: readonly BuildGrant[] } & Omit<DraftChoicesProps, 'choices'>;

function ChoiceGroup({ choice, grants, campaignId, sheet, rules, build, saveBuild }: ChoiceGroupProps) {
  const also = alsoFrom(choice, grants);
  const toggle = (id: string, picked: boolean) => {
    saveBuild(withPicks(build, choice.key, choicePickToggled(choice, also, id, picked)));
  };
  if (choice.spec.type === 'feat') {
    return <FeatChoice choice={choice} rules={rules} campaignId={campaignId} onToggle={toggle} />;
  }
  return <ChoiceChecks choice={choice} options={choiceOptions(choice, rules, sheet)} also={also} library={rules.library} onToggle={toggle} />;
}

interface FeatChoiceProps {
  choice: OpenChoice;
  rules: Rules;
  campaignId: string;
  onToggle: (slug: string, picked: boolean) => void;
}

export function FeatChoice({ choice, rules, campaignId, onToggle }: FeatChoiceProps) {
  const { t } = useTranslation();
  const { library } = rules;
  const offered = choice.options ?? [];
  const invalid = invalidPicksText(choice, library, t);

  return (
    <PickGroup
      campaignId={campaignId}
      title={choiceTitle(choice, t)}
      from={t('creationRules.from', { name: choice.source.name })}
      status={pickCountText(choice, t)}
      pickLabel={t('creationRules.pickFeat')}
      types={['feat']}
      picked={choice.picked}
      offers={(entry) => offered.includes(slugOf(entry)) && library.bySlug('feat', slugOf(entry))?.id === entry.id}
      nameOf={(slug) => library.bySlug('feat', slug)?.entry.name ?? slugLabel(slug, t)}
      onChange={onToggle}
      {...(invalid.length > 0 ? { note: invalid.join(t('automation.separator')) } : {})}
      {...(offered.length === 0 ? { noOptions: t('creationRules.noOptions') } : {})}
    />
  );
}

interface ChoiceChecksProps {
  choice: OpenChoice;
  options: readonly ChoiceOption[];
  also: ReadonlyMap<string, string>;
  library: Library;
  onToggle: (id: string, picked: boolean) => void;
}

// One choice as checkboxes, used by the creation guide, the level-up and the sheet's open choices.
export function ChoiceChecks({ choice, options, also, library, onToggle }: ChoiceChecksProps) {
  const { t } = useTranslation();
  const statusId = useId();

  return (
    <fieldset className={styles.group} aria-describedby={statusId}>
      <legend className={styles.legend}>{choiceTitle(choice, t)}</legend>
      <p className={styles.muted}>{t('creationRules.from', { name: choice.source.name })}</p>
      {options.length === 0 ? (
        <p className={styles.muted}>{t('creationRules.noOptions')}</p>
      ) : (
        <div className={styles.checks}>
          {options.map((option) => {
            const elsewhere = also.get(option.id);
            return (
              <label key={option.id} className={styles.check}>
                <input
                  type="checkbox"
                  checked={choice.picked.includes(option.id)}
                  onChange={(event) => {
                    onToggle(option.id, event.target.checked);
                  }}
                />
                {optionLabelText(option.label, t)}
                {elsewhere !== undefined && <span className={styles.muted}>{t('creationRules.alsoFrom', { name: elsewhere })}</span>}
              </label>
            );
          })}
        </div>
      )}
      <p id={statusId} className={styles.muted}>
        {pickCountText({ count: choice.count, picked: choice.picked.filter((id) => !also.has(id)) }, t)}
      </p>
      {invalidPicksText(choice, library, t).map((text) => (
        <p key={text} className={styles.muted}>
          {text}
        </p>
      ))}
    </fieldset>
  );
}
