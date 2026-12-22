import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { splitSetAside } from '@/allies/allyView';
import { useOtherChange } from '@/characters/otherChange';
import { PlayButton } from '@/characters/PlayButton';
import { Section } from '@/characters/Section';
import type { SheetRules } from '@/characters/useSheetRules';
import { CollapsedGroup } from '@/components/CollapsedGroup';
import type { Character } from '@/domain/character';
import { COMPANION_LIMITS, type Companion } from '@/domain/companion';
import type { LibraryEntryOf } from '@/domain/pack';
import { useBackToClose } from '@/hooks/useBackToClose';
import { addGrantedCompanion } from '@/platform/storage/companions';
import { addableGrants, bringBackRefusal, type CompanionGrant } from '@/rules/companionGrants';
import { fittingCreatures } from '@/rules/creatureFilter';
import { AddCompanionFlow } from './AddCompanionFlow';
import { CompanionRow, DismissedActions } from './CompanionRow';
import {
  addOffer,
  addOptions,
  addRefusalText,
  atCompanionLimit,
  companionNumbers,
  companionRowDetail,
  creatureOffer,
  grantedFields,
  grantOf,
  oneAtATimeText,
  type AddOption,
} from './companionView';
import type { CreatureChoice } from './CreatureTypeForm';
import { GrantChoiceDialog } from './GrantChoiceDialog';
import styles from './CompanionsSection.module.scss';

interface CompanionsSectionProps {
  character: Character;
  rules: SheetRules | null;
  grants: readonly CompanionGrant[];
  companions: readonly Companion[];
  // Archived: the rows only.
  playValues: boolean;
}

const ANY = 'any';

type Opened = { key: string; label: string } & ({ step: 'choose'; grants: readonly CompanionGrant[] } | { step: 'add'; grant: CompanionGrant | null });
type FocusRequest = { kind: 'heading' } | { kind: 'button'; key: string } | { kind: 'row'; id: string };
// A refused Bring back keeps its reason until the watched companions change and say it themselves.
type Refused = { id: string; reason: 'oneAtATime'; companions: readonly Companion[] };

export function CompanionsSection({ character, rules, grants, companions, playValues }: CompanionsSectionProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const rowLinks = useRef(new Map<string, HTMLAnchorElement>());
  const focusRequest = useRef<FocusRequest | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [status, setStatus] = useState('');
  const [refused, setRefused] = useState<Refused | null>(null);
  const otherChange = useOtherChange();
  const flow = useBackToClose(() => {
    if (opened !== null) {
      focusRequest.current = { kind: 'button', key: opened.key };
    }
  });
  const { active, setAside } = splitSetAside(companions);
  const full = atCompanionLimit(companions);
  const options = addOptions(
    (playValues ? addableGrants(grants, companions) : []).map((grant) => ({
      grant,
      offer: addOffer(grant, fittingCreatures(rules?.entries ?? [], grant.filter, grant.level).length),
    })),
    t,
  );

  // A new row only shows once the live list has it.
  useEffect(() => {
    const request = focusRequest.current;
    if (request === null) {
      return;
    }
    if (request.kind === 'row') {
      const link = rowLinks.current.get(request.id);
      if (link !== undefined) {
        focusRequest.current = null;
        link.focus();
      }
      return;
    }
    focusRequest.current = null;
    if (request.kind === 'heading') {
      headingRef.current?.focus();
    } else {
      buttons.current.get(request.key)?.focus();
    }
  });

  function registerButton(key: string, element: HTMLButtonElement | null) {
    if (element === null) {
      buttons.current.delete(key);
    } else {
      buttons.current.set(key, element);
    }
  }

  function registerRow(id: string, element: HTMLAnchorElement | null) {
    if (element === null) {
      rowLinks.current.delete(id);
    } else {
      rowLinks.current.set(id, element);
    }
  }

  function open(next: Opened) {
    setOpened(next);
    setStatus('');
    flow.open();
  }

  function press({ key, label, grants: offered }: AddOption) {
    const [first, ...more] = offered;
    if (first === undefined) {
      return;
    }
    open(more.length === 0 ? { key, label, step: 'add', grant: first } : { key, label, step: 'choose', grants: offered });
  }

  function noneFitsId(option: number, grant: number): string {
    return `${limitId}-${String(option)}-${String(grant)}`;
  }

  async function cancel(key: string) {
    focusRequest.current = { kind: 'button', key };
    await flow.close();
  }

  async function add(grant: CompanionGrant | null, entry: LibraryEntryOf<'creature'>, choice: CreatureChoice): Promise<string | null> {
    const result = await addGrantedCompanion(character.id, grantedFields(character, rules?.sheet ?? null, grant, entry, choice));
    if (!result.ok) {
      return addRefusalText(result.reason, grant, t);
    }
    otherChange();
    await flow.close();
    focusRequest.current = { kind: 'row', id: result.companion.id };
    setStatus(t('companions.added', { name: entry.entry.name }));
    return null;
  }

  function row(companion: Companion) {
    const grant = grantOf(companion, grants);
    const refusal = bringBackRefusal(companion, companions) ?? (refused?.id === companion.id && refused.companions === companions ? refused.reason : null);
    return (
      <CompanionRow
        key={companion.id}
        companion={companion}
        detail={companionRowDetail(companion, grant, rules?.sheet.states ?? [], t)}
        hitPoints={companionNumbers(companion, character, rules?.sheet ?? null, grant).hitPoints}
        register={registerRow}
        actions={
          companion.setAside && playValues ? (
            <DismissedActions
              companion={companion}
              refusal={refusal === null ? null : oneAtATimeText(companion.role, grant, t)}
              onRefused={(reason) => {
                setRefused({ id: companion.id, reason, companions });
              }}
              onDone={() => {
                otherChange();
                focusRequest.current = { kind: 'heading' };
              }}
            />
          ) : null
        }
      />
    );
  }

  return (
    <Section title={t('companions.heading')} headingRef={headingRef}>
      <div className={styles.card}>
        {active.length === 0 ? <p className={styles.none}>{t('companions.empty')}</p> : <ul className={styles.list}>{active.map(row)}</ul>}
        <p role="status" className={styles.status}>
          {status}
        </p>
      </div>
      {playValues && (
        <div className={styles.add}>
          <div className={styles.buttons}>
            {options.map((option, index) => {
              const noneFits = option.grants.length === 0;
              return (
                <AddButton
                  key={option.key}
                  id={option.key}
                  label={option.label}
                  off={full || noneFits}
                  describedBy={full ? limitId : noneFits ? option.noneFits.map((_, at) => noneFitsId(index, at)).join(' ') : null}
                  register={registerButton}
                  onPress={() => {
                    press(option);
                  }}
                />
              );
            })}
            <AddButton
              id={ANY}
              label={t('companions.addAny')}
              off={full}
              describedBy={full ? limitId : null}
              register={registerButton}
              onPress={() => {
                open({ key: ANY, label: t('companions.addAny'), step: 'add', grant: null });
              }}
            />
          </div>
          {full && (
            <p id={limitId} className={styles.limit}>
              {t('sheet.entryLimit', { max: COMPANION_LIMITS.perCharacter })}
            </p>
          )}
          {!full &&
            options.flatMap((option, index) =>
              option.noneFits.map((grant, at) => (
                <p key={grant.key} id={noneFitsId(index, at)} className={styles.limit}>
                  {t('companions.noneFits', { name: grant.name })}
                </p>
              )),
            )}
        </div>
      )}
      {setAside.length > 0 && <CollapsedGroup label={t('companions.dismissedGroup', { amount: setAside.length })}>{setAside.map(row)}</CollapsedGroup>}
      {flow.isOpen && opened?.step === 'choose' && (
        <GrantChoiceDialog
          title={opened.label}
          grants={opened.grants}
          onPick={(grant) => {
            setOpened({ key: opened.key, label: t('companions.addNamed', { name: grant.name }), step: 'add', grant });
          }}
          onCancel={() => {
            void cancel(opened.key);
          }}
        />
      )}
      {flow.isOpen && opened?.step === 'add' && (
        <AddCompanionFlow
          campaignId={character.campaignId}
          title={opened.label}
          offer={creatureOffer(opened.grant, null)}
          formTitle={(name) => t('companions.addTitle', { name })}
          submitLabel={t('actions.add')}
          onPick={(entry, choice) => add(opened.grant, entry, choice)}
          onCancel={() => {
            void cancel(opened.key);
          }}
        />
      )}
    </Section>
  );
}

interface AddButtonProps {
  id: string;
  label: string;
  off: boolean;
  describedBy: string | null;
  register: (id: string, element: HTMLButtonElement | null) => void;
  onPress: () => void;
}

function AddButton({ id, label, off, describedBy, register, onPress }: AddButtonProps) {
  return (
    <PlayButton
      className={styles.addButton}
      off={off}
      opensDialog
      buttonRef={(element) => {
        register(id, element);
      }}
      {...(describedBy === null ? {} : { describedBy })}
      onPress={onPress}
    >
      {label}
    </PlayButton>
  );
}
