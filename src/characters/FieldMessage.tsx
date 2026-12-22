import { useTranslation } from 'react-i18next';
import type { FieldIssue } from '@/domain/characterInput';
import styles from './FieldMessage.module.scss';

export function FieldMessage({ id, issue }: { id: string; issue: FieldIssue | null }) {
  const { t } = useTranslation();

  return (
    <p id={id} role="status" className={styles.error}>
      {issue?.kind === 'range' && t('sheet.rangeError', { min: issue.min, max: issue.max })}
      {issue?.kind === 'empty' && t('names.empty')}
      {issue?.kind === 'tooLong' && t('names.tooLong', { max: issue.max })}
      {issue?.kind === 'totalLevel' && t('sheet.totalLevelError', { max: issue.max })}
      {issue?.kind === 'containerQuantity' && t('gear.refusals.containerQuantity')}
      {issue?.kind === 'noText' && t('notes.issues.noText')}
      {issue?.kind === 'sessionDate' && t('notes.issues.sessionDate')}
      {issue?.kind === 'noSubject' && t('notes.issues.noSubject')}
      {issue?.kind === 'noHitDiceSpent' && t('rests.issues.noHitDiceSpent')}
      {issue?.kind === 'pointBudget' && t('creation.issues.pointBudget')}
      {issue?.kind === 'budgetBelowSpent' && t('creation.issues.budgetBelowSpent')}
      {issue?.kind === 'notInArray' && t('creation.issues.notInArray', {
          values: issue.values.join(t('creation.valuesSeparator')),
        })}
      {issue?.kind === 'arrayValueUsed' && t('creation.issues.arrayValueUsed', { value: issue.value })}
      {issue?.kind === 'tooManyBlocks' && t('library.homebrew.issues.tooManyBlocks', { max: issue.max })}
      {issue?.kind === 'paragraphTooLong' && t('library.homebrew.issues.paragraphTooLong', { max: issue.max })}
      {issue?.kind === 'tooManyListItems' && t('library.homebrew.issues.tooManyListItems', { max: issue.max })}
      {issue?.kind === 'listItemTooLong' && t('library.homebrew.issues.listItemTooLong', { max: issue.max })}
      {issue?.kind === 'pieceValue' && t('library.homebrew.issues.pieceValue')}
      {issue?.kind === 'packId' && t('library.homebrew.issues.packId')}
      {issue?.kind === 'reservedPackId' && t('library.homebrew.issues.reservedPackId')}
      {issue?.kind === 'noMaker' && t('library.homebrew.issues.noMaker')}
      {issue?.kind === 'nameTaken' && t('library.homebrew.issues.nameTaken')}
      {issue?.kind === 'entryNameTaken' && t('library.homebrew.issues.entryNameTaken')}
      {issue?.kind === 'dice' && t('equipment.issues.dice')}
      {issue?.kind === 'damageType' && t('equipment.issues.damageType')}
      {issue?.kind === 'rangePair' && t('equipment.issues.rangePair')}
      {issue?.kind === 'anyAbilityTwo' && t('library.homebrew.issues.anyAbilityTwo')}
      {issue?.kind === 'duplicate' && t('library.homebrew.issues.duplicate')}
      {issue?.kind === 'replacesItself' && t('library.homebrew.issues.replacesItself')}
      {issue?.kind === 'noPick' && t('library.homebrew.issues.noPick')}
      {issue?.kind === 'bookWithKnown' && t('library.homebrew.issues.bookWithKnown')}
      {issue?.kind === 'noOptions' && t('library.homebrew.issues.noOptions')}
      {issue?.kind === 'fewerOptions' && t('library.homebrew.issues.fewerOptions')}
      {issue?.kind === 'tooMany' && t('library.homebrew.atMost', { max: issue.max })}
      {issue?.kind === 'lineLevel' && t('library.homebrew.issues.lineLevel')}
      {issue?.kind === 'spellLine' && t(`library.homebrew.spellLine.issues.${issue.rule}`)}
      {issue?.kind === 'noParent' && t('library.homebrew.issues.noParent')}
      {issue?.kind === 'noClass' && t('library.homebrew.issues.noClass')}
      {issue?.kind === 'lapsedGrant' && t('sheet.lapsedGrant', { name: issue.name, source: issue.source })}
      {issue?.kind === 'notZero' && t('library.homebrew.issues.notZero')}
      {issue?.kind === 'noSteps' && t('library.homebrew.issues.noSteps')}
      {issue?.kind === 'notPicked' && t('library.homebrew.issues.notPicked')}
      {issue?.kind === 'walkItself' && t('library.homebrew.issues.walkItself')}
      {issue?.kind === 'effectIds' && t('library.homebrew.issues.effectIds')}
      {issue?.kind === 'loneSwapGroup' && t('library.homebrew.issues.loneSwapGroup')}
      {issue?.kind === 'sharedResource' && t('library.homebrew.issues.sharedResource')}
      {issue?.kind === 'effectsNeedGear' && t('library.homebrew.issues.effectsNeedGear')}
      {issue?.kind === 'hoverNeedsFly' && t('library.homebrew.issues.hoverNeedsFly')}
      {issue?.kind === 'longRange' && t('library.homebrew.issues.longRange')}
      {issue?.kind === 'flatDamage' && t('library.homebrew.issues.flatDamage')}
      {issue?.kind === 'partNameTaken' && t('library.homebrew.issues.partNameTaken')}
      {issue?.kind === 'spellAttackWithoutTerm' && t('library.homebrew.issues.spellAttackWithoutTerm')}
      {issue?.kind === 'spellAttackTerm' && t('library.homebrew.issues.spellAttackTerm')}
      {issue?.kind === 'creatureText' && t('library.homebrew.issues.creatureText', { max: issue.max })}
      {issue?.kind === 'workedOutRange' &&
        t('library.homebrew.issues.workedOutRange', { value: issue.value, min: issue.min, max: issue.max })}
      {issue?.kind === 'noBase' && t('library.homebrew.issues.noBase')}
      {issue?.kind === 'effectRule' && t(`library.homebrew.effects.issues.${issue.rule}`)}
      {issue?.kind === 'notJson' && t('library.homebrew.effects.json.notJson')}
      {issue?.kind === 'effectJson' && t(`library.homebrew.effects.json.problems.${issue.problem}`)}
      {issue?.kind === 'jsonKey' && t(`library.homebrew.effects.json.keys.${issue.problem}`, { key: issue.key })}
      {issue?.kind === 'jsonKind' && t('library.homebrew.effects.json.kind', { value: issue.value })}
      {issue?.kind === 'jsonLimit' && t(`library.homebrew.effects.json.${issue.bound}`, { key: issue.key, limit: issue.limit })}
    </p>
  );
}
