import { useTranslation } from 'react-i18next';
import { RollButton } from '@/dice/RollButton';
import type { CharacterChange } from '@/domain/character';
import { nextProficiency } from '@/domain/characterInput';
import { initiativeBonus, type Ability } from '@/rules/abilities';
import { formatBonusIfKnown, formatNumberIfKnown } from '@/rules/format';
import {
  passivePerception,
  SKILL_ABILITY,
  SKILL_IDS,
  skillBonusIfKnown,
  type SkillId,
  type SkillProficiency,
} from '@/rules/skills';
import { DerivedLine } from './DerivedLine';
import { ProficiencyMark } from './ProficiencyMark';
import { Section } from './Section';
import { Stat } from './Stat';
import styles from './SkillsSection.module.scss';

export interface SkillRules {
  skills: Record<SkillId, { bonus: number; halfProficiency: boolean; text: string | null; tags: string[]; edited: boolean }>;
  advantages: string[];
  passivePerception: number;
  passiveText: string | null;
  initiative: number;
  onReset: (skill: SkillId) => void;
}

interface SkillsSectionProps {
  character: {
    abilityScores: Readonly<Record<Ability, number | null>>;
    skills: Readonly<Record<SkillId, SkillProficiency>>;
  };
  proficiencyBonus: number | null;
  editing: boolean;
  rules?: SkillRules | null;
  save: (change: Extract<CharacterChange, { field: 'skill' }>) => void;
}

export function SkillsSection({ character, proficiencyBonus, editing, rules = null, save }: SkillsSectionProps) {
  const { t } = useTranslation();
  const bonusFor = (skill: SkillId) =>
    rules?.skills[skill].bonus ??
    skillBonusIfKnown(character.abilityScores[SKILL_ABILITY[skill]], character.skills[skill], proficiencyBonus);
  const perception = bonusFor('perception');
  const dexterity = character.abilityScores.dex;
  let passive = perception === null ? null : passivePerception(perception);
  let initiative = dexterity === null ? null : initiativeBonus(dexterity);
  if (rules !== null) {
    passive = rules.passivePerception;
    initiative = rules.initiative;
  }

  return (
    <Section title={t('sheet.skills')}>
      <div className={styles.totals}>
        <Stat
          label={t('sheet.passivePerception')}
          value={formatNumberIfKnown(passive)}
          heading="number"
        />
        <Stat
          label={t('sheet.initiative')}
          value={formatBonusIfKnown(initiative)}
          heading="number"
          roll={initiative === null ? null : { kind: 'd20', roll: { kind: 'initiative' }, bonus: initiative, line: null }}
        />
      </div>
      {rules !== null && (
        <DerivedLine
          text={rules.passiveText === null ? null : t('automation.formula', { label: t('sheet.passivePerception'), text: rules.passiveText })}
          edited={false}
          name={t('sheet.passivePerception')}
        />
      )}
      <ul className={styles.list}>
        {SKILL_IDS.map((skill) => {
          const proficiency = character.skills[skill];
          const mark = proficiency === 'none' && rules?.skills[skill].halfProficiency === true ? 'half' : proficiency;
          const name = t(`skills.${skill}`);
          const label = t('sheet.skillState', { skill: name, state: t(`sheet.proficiency.${mark}`) });
          const bonus = bonusFor(skill);
          return (
            <li key={skill} className={styles.item}>
              {editing ? (
                <button
                  type="button"
                  className={styles.button}
                  aria-label={label}
                  onClick={() => {
                    save({ field: 'skill', skill, value: nextProficiency(proficiency) });
                  }}
                >
                  <ProficiencyMark state={mark} />
                  <span>{name}</span>
                </button>
              ) : (
                <span className={styles.text}>
                  <ProficiencyMark state={mark} />
                  <span aria-hidden="true">{name}</span>
                  <span className={styles.hidden}>{label}</span>
                </span>
              )}
              <span className={styles.ability}>{t(`abilityShort.${SKILL_ABILITY[skill]}`)}</span>
              <span className={styles.bonus}>
                <RollButton
                  text={formatBonusIfKnown(bonus)}
                  request={bonus === null ? null : { kind: 'd20', roll: { kind: 'skill', skill }, bonus, line: null }}
                />
              </span>
              {rules?.skills[skill].tags.map((tag) => (
                <span key={tag} className={styles.tag}>
                  {tag}
                </span>
              ))}
              {rules !== null && (
                <DerivedLine
                  text={rules.skills[skill].text}
                  edited={rules.skills[skill].edited}
                  name={name}
                  onReset={
                    editing
                      ? () => {
                          rules.onReset(skill);
                        }
                      : undefined
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      {rules?.advantages.map((line) => <DerivedLine key={line} text={line} edited={false} name={line} />)}
    </Section>
  );
}
