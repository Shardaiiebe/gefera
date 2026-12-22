import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RollButton } from '@/dice/RollButton';
import type { SheetRoll } from '@/dice/sheetRolls';
import type { CreatureAttack, CreatureData, CreatureTrait } from '@/domain/creature';
import type { Ability } from '@/rules/abilities';
import { actionGroups, attackLine, creatureFacts, scoreTexts, usesText, type ActionGroup, type CreatureFactKey } from './creatureView';
import styles from './CreatureBlock.module.scss';
import text from './EntryText.module.scss';

// A creature's stat block on its entry dialog, as plain text like the rest of the pack's text.
export function CreatureBlock({ creature }: { creature: CreatureData }) {
  const { t } = useTranslation();
  const traitsId = useId();
  const actionsId = useId();

  return (
    <div className={styles.block}>
      <CreatureFacts creature={creature} />
      <CreatureScores scores={creature.scores} />
      {creature.traits.length > 0 && (
        <section className={styles.section} aria-labelledby={traitsId}>
          <h3 id={traitsId} className={styles.heading}>
            {t('library.creature.traits')}
          </h3>
          <CreatureTraits traits={creature.traits} />
        </section>
      )}
      {actionGroups(creature, t).map((group) => (
        <section key={group.timing} className={styles.section} aria-labelledby={`${actionsId}-${group.timing}`}>
          <h3 id={`${actionsId}-${group.timing}`} className={styles.heading}>
            {group.heading}
          </h3>
          <CreatureActions group={group} note={null} />
        </section>
      ))}
    </div>
  );
}

const NO_FACTS: readonly CreatureFactKey[] = [];

export function CreatureFacts({ creature, omit = NO_FACTS }: { creature: CreatureData; omit?: readonly CreatureFactKey[] }) {
  const { t } = useTranslation();

  return (
    <dl className={text.facts}>
      {creatureFacts(creature, t, omit).map((fact) => (
        <div key={fact.label} className={text.fact}>
          <dt className={text.label}>{fact.label}</dt>
          <dd className={text.value}>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

// `checks`: each modifier opens its ability check where rolls are on.
export function CreatureScores({ scores, checks }: { scores: CreatureData['scores']; checks?: Record<Ability, SheetRoll> }) {
  const { t } = useTranslation();
  const texts = scoreTexts(scores);

  return (
    <table className={styles.scores} aria-label={t('library.creature.scores')}>
      <thead>
        <tr>
          {texts.map(({ ability }) => (
            <th key={ability} scope="col">
              {t(`abilityShort.${ability}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {texts.map(({ ability, score, modifier }) => (
            <td key={ability}>
              <span className={styles.score}>{score}</span>
              <span className={styles.modifier}>{checks === undefined ? modifier : <RollButton text={modifier} request={checks[ability]} />}</span>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function CreatureTraits({ traits }: { traits: readonly CreatureTrait[] }) {
  return traits.map((trait, index) => (
    <p key={index} className={text.paragraph}>
      <strong>{trait.name} </strong>
      {trait.text}
    </p>
  ));
}

interface CreatureActionsProps {
  group: ActionGroup;
  note: { text: string; attacks: boolean } | null;
  attackRoll?: (attack: CreatureAttack) => ReactNode;
}

// `note` stands above the attacks, or in their place when `attacks` is false.
export function CreatureActions({ group, note, attackRoll }: CreatureActionsProps) {
  const { t } = useTranslation();
  const attacks = note === null || note.attacks ? group.attacks : [];

  return (
    <>
      {note !== null && <p className={text.paragraph}>{note.text}</p>}
      {attacks.map((attack, index) => (
        <p key={`attack-${String(index)}`} className={text.paragraph}>
          <strong>{attack.uses === null ? attack.name : t('library.creature.withUses', { name: attack.name, uses: usesText(attack.uses, t) })} </strong>
          {attackLine(attack, t)}
          {attack.text !== null && <span className={styles.prose}>{attack.text}</span>}
          {attackRoll?.(attack)}
        </p>
      ))}
      {group.actions.map((action, index) => (
        <p key={`action-${String(index)}`} className={text.paragraph}>
          <strong>
            {action.uses === null ? action.name : t('library.creature.withUses', { name: action.name, uses: usesText(action.uses, t) })}{' '}
          </strong>
          {action.text}
        </p>
      ))}
    </>
  );
}
