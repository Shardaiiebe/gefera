import { useTranslation } from 'react-i18next';
import { CHARACTER_LIMITS, DETAIL_FIELDS, type Character, type DetailField } from '@/domain/character';
import { parseNameField, parseTextField } from '@/domain/characterInput';
import { AlignmentField } from './AlignmentField';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import { Stat } from './Stat';
import { ValidatedField } from './ValidatedField';
import styles from './BasicsSection.module.scss';

export interface BasicsRules {
  ruleRace: string | null;
  label: string;
  background: string | null;
  size: string | null;
}

interface BasicsSectionProps {
  character: Character;
  editing: boolean;
  buildEditable: boolean;
  rules: BasicsRules | null;
  save: SaveChange;
}

const LONG_DETAILS: readonly DetailField[] = ['personalityTraits', 'ideals', 'bonds', 'flaws', 'backstory'];

export function BasicsSection({ character, editing, buildEditable, rules, save }: BasicsSectionProps) {
  const { t } = useTranslation();
  const filled = DETAIL_FIELDS.filter((field) => character.details[field] !== '');
  const raceText = character.race === '' ? t('sheet.notSet') : character.race;
  const background = rules?.background ?? null;
  const backgroundStat = background === null ? null : <Stat label={t('automation.basics.background')} value={background} />;
  const size = rules?.size ?? null;
  const sizeStat = size === null ? null : <Stat label={t('automation.basics.size')} value={size} />;

  return (
    <Section title={t('sheet.basics')}>
      {editing ? (
        <div className={styles.fields}>
          <ValidatedField
            label={t('sheet.name')}
            savedText={character.name}
            parse={parseNameField}
            onValid={(value) => {
              save({ field: 'name', value });
            }}
          />
          {buildEditable && (rules === null || rules.ruleRace !== null) ? (
            <div className={styles.race}>
              <ValidatedField
                commitOnBlur={rules !== null}
                label={rules === null ? t('sheet.race') : t('automation.basics.raceShownAs')}
                savedText={rules === null ? character.race : rules.label}
                parse={(text) => parseTextField(text, CHARACTER_LIMITS.raceMaxLength)}
                onValid={(value) => {
                  save({ field: 'race', value });
                }}
              />
              {rules !== null && rules.ruleRace !== null && <p className={styles.hint}>{t('automation.basics.raceHint', { name: rules.ruleRace })}</p>}
            </div>
          ) : (
            <Stat label={t('sheet.race')} value={raceText} />
          )}
          {backgroundStat}
          {sizeStat}
          <h3 className={styles.heading}>{t('automation.basics.details')}</h3>
          {DETAIL_FIELDS.map((field) =>
            field === 'alignment' ? (
              <AlignmentField
                key={field}
                stored={character.details.alignment}
                onSave={(value) => {
                  save({ field: 'details', value: { ...character.details, alignment: value } });
                }}
              />
            ) : (
              <ValidatedField
                key={field}
                label={t(`automation.basics.fields.${field}`)}
                savedText={character.details[field]}
                multiline={LONG_DETAILS.includes(field)}
                parse={(text) =>
                  parseTextField(text, field === 'backstory' ? CHARACTER_LIMITS.backstoryMaxLength : CHARACTER_LIMITS.detailMaxLength)
                }
                onValid={(value) => {
                  save({ field: 'details', value: { ...character.details, [field]: value } });
                }}
              />
            ),
          )}
        </div>
      ) : (
        <>
          <Stat label={t('sheet.race')} value={raceText} />
          {backgroundStat}
          {sizeStat}
          {filled.length > 0 && (
            <dl className={styles.details}>
              {filled.map((field) => (
                <div key={field} className={styles.detail}>
                  <dt>{t(`automation.basics.fields.${field}`)}</dt>
                  <dd>{character.details[field]}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </Section>
  );
}
