import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldIssue } from '@/domain/characterInput';
import { typedRoll, typedRollTotal, type TypedRoll } from '@/domain/typedRollInput';
import { useReportError } from '@/errors/useReportError';
import { DialogField } from '@/gear/DialogField';
import { setCampaignRollEachDart } from '@/platform/storage/campaigns';
import { SPELL_ATTACK_TARGET } from '@/rules/advantages';
import { groupText, type RollMode } from '@/rules/dice';
import { d20Parts } from '@/rules/rollPlans';
import type { SpellLineAt } from '@/rules/spellLine';
import { copiesOutcome, copiesParts, riderCritical, rollsDice, spellPlan, type SpellCopies, type SpellPlan, type SpellSection } from '@/rules/spellRolls';
import { DiceArea } from './DiceArea';
import { performRoll } from './roller';
import { readHistory, type HistoryEntry } from './rollHistory';
import { CriticalCheck, RollActions, RollDialogFrame, RollModes, RollResult, RollTags } from './RollDialogParts';
import { RollStatus } from './RollOutcomeView';
import { announcement } from './rollText';
import { rollAdvantages } from './sheetRollText';
import type { SheetRolls } from './sheetRolls';
import { attackCriticals, copyKey, damageCritical, doublingSections, sectionKey, type Criticals } from './spellCriticals';
import { performCopiesRoll } from './spellRoller';
import { useDiceThrow, type DiceThrow, type ThrowOptions } from './useDiceThrow';
import { bonusToOneText, copiesLines, saveText, sectionLines, sectionTitle, typedRollLine, unrolledText } from './spellRollText';
import parts from './RollDialogParts.module.scss';
import styles from './SpellRollDialog.module.scss';

interface Shown {
  entry: HistoryEntry;
  lines: string[];
}

const MAIN = 'main';
const attackKey = (index: number) => `attack:${String(index)}`;

function startingCriticals(plan: SpellPlan): Criticals {
  const critical = riderCritical(plan, readHistory());
  return Object.fromEntries(doublingSections(plan).map((section) => [sectionKey(section), critical]));
}

interface SpellRollDialogProps {
  name: string;
  line: SpellLineAt;
  rolls: SheetRolls;
  // Gives the caster the healing rolled as temporary hit points, once, and returns the line saying what it applied.
  // Null when the healing goes to no one in particular.
  onTemporary: ((total: number) => string) | null;
  onClose: () => void;
}

// The Roll dialog of a spell's line at the level it is cast at. Shown while mounted and closed by unmounting.
export function SpellRollDialog({ name, line, rolls, onTemporary, onClose }: SpellRollDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [plan] = useState(() => spellPlan(name, line));
  const [mode, setMode] = useState<RollMode>('none');
  const [criticals, setCriticals] = useState<Criticals>(() => startingCriticals(plan));
  const [results, setResults] = useState<Readonly<Record<string, Shown>>>({});
  const [latest, setLatest] = useState<{ entry: HistoryEntry; after: string[] } | null>(null);
  const [wantedEach, setWantedEach] = useState<boolean | null>(null);
  const [typedLines, setTypedLines] = useState<string[] | null>(null);
  const dice = useDiceThrow();
  const closeRef = useRef<HTMLButtonElement>(null);
  const { campaign } = rolls;
  if (wantedEach !== null && wantedEach === campaign.rollEachDart) {
    setWantedEach(null);
  }
  const each = wantedEach ?? campaign.rollEachDart;
  const { main, rider } = plan;
  const { tags, lines: conditionLines } = rollAdvantages(rolls.advantages, SPELL_ATTACK_TARGET, t);
  const saveSection = plan.sections.some((section) => section.kind === 'save');
  const rolled = main?.kind === 'attack' ? attackKey(0) in results : MAIN in results;
  const attacks = main?.kind === 'attack' ? main.attacks.flatMap((_, index) => results[attackKey(index)]?.entry ?? []) : [];
  const landing = dice.hides(attacks[0]) ? attackCriticals(plan, attacks.map((entry) => entry.outcome)) : null;
  const mainHeals = main?.kind === 'section' && main.section.kind === 'heal';
  const healKey = mainHeals ? MAIN : sectionKey({ kind: 'heal' });
  const healSection = mainHeals ? main.section : plan.sections.find((section) => section.kind === 'heal');
  const healRoll = healSection !== undefined && rollsDice(healSection.roll.parts) ? typedRoll(healSection.roll.parts) : null;
  const temporaryGiven = onTemporary !== null && (healKey in results || typedLines !== null);
  const typedField =
    onTemporary !== null && !temporaryGiven && healSection !== undefined && healRoll !== null ? (
      <>
        <p className={parts.line}>{unrolledText(healSection, line, t)}</p>
        <TypedRollField
          roll={healRoll}
          onUse={(total) => {
            setTypedLines([typedRollLine(total - healRoll.modifier, healRoll.modifier, t), onTemporary(total)]);
          }}
        />
      </>
    ) : null;
  const typedResult = typedLines === null ? null : <TypedResult lines={typedLines} />;

  useEffect(() => {
    if (temporaryGiven) {
      closeRef.current?.focus();
    }
  }, [temporaryGiven]);

  // The dice land in the area of the result's own key.
  function show(key: string, entry: HistoryEntry, lines: string[], options?: ThrowOptions) {
    setResults((current) => ({ ...current, [key]: { entry, lines } }));
    setLatest({ entry, after: lines });
    dice.throwRoll(key, [entry], options);
  }

  function setCritical(key: string, value: boolean) {
    setCriticals((current) => ({ ...current, [key]: value }));
  }

  function rollMain() {
    if (main?.kind === 'attack') {
      const entries = main.attacks.map((attack) => performRoll(d20Parts(attack.toHit, mode), attack.label, { critical: false }));
      const next = attackCriticals(plan, entries.map((entry) => entry.outcome));
      const [first, ...others] = entries;
      if (first === undefined) {
        return;
      }
      const damageKeys = [...main.attacks.map((_, index) => copyKey(index)), ...doublingSections(plan).map(sectionKey)];
      setResults((current) => ({
        ...Object.fromEntries(Object.entries(current).filter(([key]) => !damageKeys.includes(key))),
        ...Object.fromEntries(entries.map((entry, index) => [attackKey(index), { entry, lines: [] }])),
      }));
      setLatest({ entry: first, after: others.map((entry) => announcement(entry.label, entry.outcome, t)) });
      dice.throwRoll(MAIN, entries, {
        onLand: () => {
          setCriticals((current) => ({ ...current, ...next }));
        },
      });
    } else if (main?.kind === 'copies') {
      rollCopies(main.copies);
    } else if (main?.kind === 'section') {
      rollSection(MAIN, main.section);
    }
  }

  function rollCopies(copies: SpellCopies) {
    const bonus = plan.bonusToOne?.bonus ?? 0;
    const { entry, rolled } = performCopiesRoll(copiesParts(copies, each, bonus), copies.roll.label, (outcome) =>
      copiesOutcome(outcome, copies, each, bonus),
    );
    show(MAIN, entry, copiesLines(copies, each, plan.bonusToOne, entry.outcome, t), { thrown: [rolled] });
  }

  function rollSection(key: string, section: SpellSection) {
    const entry = performRoll(section.roll.parts, section.roll.label, { critical: section.doubles && damageCritical(sectionKey(section), criticals, landing) });
    show(key, entry, section.kind === 'heal' && onTemporary !== null ? [onTemporary(entry.outcome.total)] : sectionLines(section, line.heal, entry.outcome, t));
  }

  function chooseEach(value: boolean) {
    setWantedEach(value);
    setCampaignRollEachDart(campaign.id, value).catch((error: unknown) => {
      setWantedEach(null);
      report(error);
    });
  }

  return (
    <RollDialogFrame title={name} onClose={onClose}>
      {line.save !== null && !saveSection && <p className={parts.line}>{saveText(line.save, t)}</p>}
      {plan.heals.map((heal) => (
        <p key={heal.kind} className={parts.line}>
          {t(`spells.line.heal.${heal.kind}`, { amount: String(heal.modifier) })}
        </p>
      ))}
      {main?.kind === 'attack' && (
        <>
          <RollTags tags={tags} lines={conditionLines} />
          <RollModes mode={mode} onMode={setMode} />
        </>
      )}
      {main?.kind === 'section' && rider && <p className={parts.line}>{sectionTitle(main.section, rider, t)}</p>}
      {main?.kind === 'section' && main.section.doubles && (
        <CriticalCheck
          checked={criticals[sectionKey(main.section)] === true}
          onChange={(value) => {
            setCritical(sectionKey(main.section), value);
          }}
        />
      )}
      {main?.kind === 'copies' && (
        <label className={parts.check}>
          <input
            type="checkbox"
            checked={each}
            onChange={(event) => {
              chooseEach(event.target.checked);
            }}
          />
          {t(`spells.roll.eachCopy.${main.copies.noun}`)}
        </label>
      )}
      {healKey === MAIN && typedField}
      <RollActions onClose={onClose} onRoll={main === null || (healKey === MAIN && temporaryGiven) ? null : rollMain} rolled={rolled} closeRef={closeRef} />
      <DiceArea dice={dice} slot={MAIN} />
      {main?.kind === 'attack' && main.attacks.length === 1 && <ShownResult shown={results[attackKey(0)]} dice={dice} />}
      {main?.kind === 'attack' && main.attacks.length > 1 && (
        <ul className={styles.copies}>
          {main.attacks.map((attack, index) => {
            const copy = attack.label.kind === 'attack' ? attack.label.copy : null;
            const { damage } = attack;
            return (
              <li key={index} className={styles.section}>
                {copy !== null && <h3 className={styles.heading}>{t(`dice.copies.${copy.noun}`, { index: copy.index })}</h3>}
                <ShownResult shown={results[attackKey(index)]} dice={dice} inPlaceOfDice={false} />
                {damage !== null && (
                  <>
                    <CriticalCheck
                      checked={criticals[copyKey(index)] === true}
                      onChange={(value) => {
                        setCritical(copyKey(index), value);
                      }}
                    />
                    <button
                      type="button"
                      className={styles.roll}
                      onClick={() => {
                        show(copyKey(index), performRoll(damage.parts, damage.label, { critical: damageCritical(copyKey(index), criticals, landing) }), []);
                      }}
                    >
                      {copy === null
                        ? t('spells.roll.rollDamage')
                        : t('spells.roll.rollCopyDamage', { noun: t(`spells.line.noun.${copy.noun}`), index: copy.index })}
                    </button>
                    <DiceArea dice={dice} slot={copyKey(index)} />
                    <ShownResult shown={results[copyKey(index)]} dice={dice} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {main?.kind === 'attack' && plan.bonusToOne !== null && <p className={parts.line}>{bonusToOneText(plan.bonusToOne, t)}</p>}
      {main?.kind !== 'attack' && <ShownResult shown={results[MAIN]} dice={dice} />}
      {healKey === MAIN && typedResult}
      {plan.sections.map((section) => (
        <SectionView
          key={section.kind}
          section={section}
          title={sectionTitle(section, rider, t)}
          save={section.kind === 'save' && line.save !== null ? saveText(line.save, t) : null}
          unrolled={unrolledText(section, line, t)}
          critical={criticals[sectionKey(section)] === true}
          shown={results[sectionKey(section)]}
          dice={dice}
          slot={sectionKey(section)}
          typedField={sectionKey(section) === healKey ? typedField : null}
          typedResult={sectionKey(section) === healKey ? typedResult : null}
          onCritical={(value) => {
            setCritical(sectionKey(section), value);
          }}
          onRoll={
            sectionKey(section) === healKey && temporaryGiven
              ? null
              : () => {
                  rollSection(sectionKey(section), section);
                }
          }
        />
      ))}
      <RollStatus roll={latest === null || dice.hides(latest.entry) ? null : latest.entry} after={latest?.after ?? []} />
      {onTemporary !== null && (
        <p role="status" className={styles.hidden}>
          {typedLines?.join(' ')}
        </p>
      )}
    </RollDialogFrame>
  );
}

function SectionView({
  section,
  title,
  save,
  unrolled,
  critical,
  shown,
  dice,
  slot,
  typedField,
  typedResult,
  onCritical,
  onRoll,
}: {
  section: SpellSection;
  title: string;
  save: string | null;
  unrolled: string;
  critical: boolean;
  shown: Shown | undefined;
  dice: DiceThrow;
  slot: string;
  typedField: ReactNode;
  typedResult: ReactNode;
  onCritical: (value: boolean) => void;
  // Null once the caster has been given its temporary hit points.
  onRoll: (() => void) | null;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h3 id={headingId} className={styles.heading}>
        {title}
      </h3>
      {save !== null && <p className={parts.line}>{save}</p>}
      {rollsDice(section.roll.parts) ? (
        <>
          {section.doubles && <CriticalCheck checked={critical} onChange={onCritical} />}
          {typedField}
          {onRoll !== null && (
            <button type="button" className={styles.roll} onClick={onRoll}>
              {t(section.kind === 'heal' ? 'spells.roll.rollHealing' : 'spells.roll.rollDamage')}
            </button>
          )}
          <DiceArea dice={dice} slot={slot} />
          <ShownResult shown={shown} dice={dice} />
          {typedResult}
        </>
      ) : (
        <p className={parts.line}>{unrolled}</p>
      )}
    </section>
  );
}

// Scrolled into view after each roll, like the d20 dialog's result.
function ShownResult({ shown, dice, inPlaceOfDice = true }: { shown: Shown | undefined; dice: DiceThrow; inPlaceOfDice?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const landed = shown === undefined || dice.hides(shown.entry) ? null : shown;
  const id = landed?.entry.id;

  useEffect(() => {
    if (id !== undefined) {
      ref.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [id]);

  if (landed === null) {
    return null;
  }
  return (
    <RollResult ref={ref} entry={landed.entry} inPlaceOfDice={inPlaceOfDice && dice.drew(landed.entry)}>
      {landed.lines.length > 0 && (
        <div className={styles.resultLines}>
          {landed.lines.map((text) => (
            <p key={text} className={parts.line}>
              {text}
            </p>
          ))}
        </div>
      )}
    </RollResult>
  );
}

function TypedRollField({ roll, onUse }: { roll: TypedRoll; onUse: (total: number) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dice = roll.dice.map(groupText).join(' + ');

  return (
    <DialogField
      label={t('spells.roll.yourRoll', { dice })}
      value={text}
      issue={issue}
      inputMode="numeric"
      inputRef={inputRef}
      onChange={(value) => {
        setText(value);
        setIssue(null);
      }}
      action={
        <button
          type="button"
          className={styles.use}
          aria-label={t('spells.roll.useLabel', { dice })}
          onClick={() => {
            const total = typedRollTotal(text, roll);
            if (total.ok) {
              onUse(total.value);
            } else {
              setIssue(total.issue);
              inputRef.current?.focus();
            }
          }}
        >
          {t('spells.roll.use')}
        </button>
      }
    />
  );
}

function TypedResult({ lines }: { lines: readonly string[] }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  return (
    <div ref={ref} className={parts.result} role="group" aria-label={t('dice.result')}>
      {lines.map((text) => (
        <p key={text} className={parts.line}>
          {text}
        </p>
      ))}
    </div>
  );
}
