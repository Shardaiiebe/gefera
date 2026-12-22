import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DownArrowIcon } from '@/components/icons/icons';
import type { Library } from '@/domain/library';
import { OpenChoiceButton, type OpenChoicePicking } from '@/levelup/OpenChoiceButton';
import { TextBlocks } from '@/library/EntryText';
import type { DerivedFeature, RemovedFeature } from '@/rules/derive';
import { anyTimeChoices } from '@/rules/swaps';
import { choiceStatusText, choiceText, featureGroups, invalidPickText, shownFeatures, unmetFeatureText } from './automationText';
import { Section } from './Section';
import styles from './FeaturesSection.module.scss';

export interface FeatureRules {
  removed: RemovedFeature[];
  onRemove: (key: string) => void;
  onRestore: (key: string) => void;
}

type RowRemoving = Pick<FeatureRules, 'onRemove' | 'onRestore'>;

interface FeaturesSectionProps {
  features: readonly DerivedFeature[];
  library: Library;
  // In Edit mode: open choices get a Pick button, complete ones that can be changed any time a Change button.
  picking: OpenChoicePicking | null;
  // In Edit mode: a feature an optional rule adds gets Remove, a struck one Restore.
  removing: FeatureRules | null;
}

export function FeaturesSection({ features, library, picking, removing }: FeaturesSectionProps) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const changed = useRef(false);
  const rowPicking: OpenChoicePicking | null =
    picking === null
      ? null
      : {
          ...picking,
          onPicks: (choice, picks) => {
            changed.current = true;
            picking.onPicks(choice, picks);
          },
        };
  const rowRemoving: RowRemoving | null =
    removing === null
      ? null
      : {
          onRemove: (key) => {
            changed.current = true;
            removing.onRemove(key);
          },
          onRestore: (key) => {
            changed.current = true;
            removing.onRestore(key);
          },
        };
  const changeable = picking === null ? new Set<string>() : anyTimeChoices(picking.sheet.swaps);
  const groups = featureGroups(shownFeatures(features, changeable), removing?.removed ?? []);

  // A choice picked in full loses its Pick button, and maybe its whole card, and Remove or Restore swaps the row, so
  // focus falls back to the heading.
  useEffect(() => {
    if (!changed.current) {
      return;
    }
    changed.current = false;
    if (document.activeElement === null || document.activeElement === document.body) {
      headingRef.current?.focus();
    }
  });

  return (
    <Section title={t('automation.features.title')} headingRef={headingRef}>
      {groups.length === 0 ? (
        <p className={styles.none}>{t('automation.features.empty')}</p>
      ) : (
        groups.map((group) => (
          <FeatureGroup key={group.source.id} name={group.source.name}>
            {group.features.map((feature, index) => (
              <FeatureRow
                key={`${feature.id}:${String(index)}`}
                feature={feature}
                library={library}
                picking={rowPicking}
                changeable={changeable}
                removing={rowRemoving}
              />
            ))}
            {group.removed.map((feature) => (
              <StruckRow key={feature.key} feature={feature} removing={rowRemoving} />
            ))}
          </FeatureGroup>
        ))
      )}
    </Section>
  );
}

function FeatureGroup({ name, children }: { name: string; children: React.ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.group}>
      <h3 id={headingId} className={styles.groupTitle}>
        {name}
      </h3>
      <ul className={styles.list}>{children}</ul>
    </section>
  );
}

interface FeatureRowProps {
  feature: DerivedFeature;
  library: Library;
  picking: OpenChoicePicking | null;
  changeable: ReadonlySet<string>;
  removing: RowRemoving | null;
}

function FeatureRow({ feature, library, picking, changeable, removing }: FeatureRowProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const textId = useId();
  const { removeKey } = feature;
  const details = [
    ...(feature.level === null ? [] : [t('automation.features.level', { level: feature.level })]),
    ...feature.notes.map((note) => t('automation.features.note', { label: note.label, value: note.value })),
  ];
  const unmet = unmetFeatureText(feature, library, t);

  return (
    <li className={styles.row}>
      {feature.text.length === 0 ? (
        <span className={styles.name}>{feature.name}</span>
      ) : (
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={textId}
          onClick={() => {
            setOpen((current) => !current);
          }}
        >
          <span className={styles.name}>{feature.name}</span>
          <span className={styles.arrow}>
            <DownArrowIcon />
          </span>
        </button>
      )}
      {details.length > 0 && <p className={styles.details}>{details.join(t('automation.separator'))}</p>}
      {unmet !== null && (
        <p className={styles.choice}>
          <span className={styles.status}>{unmet}</span>
        </p>
      )}
      {feature.choices.map((choice) => {
        const status = choiceStatusText(choice, t);
        const tags = [...(status === null ? [] : [status]), ...choice.invalid.map((invalid) => invalidPickText(choice, invalid, library, t))];
        const changing = status === null && changeable.has(choice.key);
        return (
          <div key={choice.key} className={styles.choiceRow}>
            <p className={styles.choice}>
              {choiceText(choice, library, t)}
              {tags.map((tag) => (
                <span key={tag} className={styles.status}>
                  {tag}
                </span>
              ))}
            </p>
            {(tags.length > 0 || changing) && picking !== null && <OpenChoiceButton choice={choice} picking={picking} changing={changing} />}
          </div>
        );
      })}
      {feature.text.length > 0 && (
        <div id={textId} className={styles.text} hidden={!open}>
          <TextBlocks blocks={feature.text} />
        </div>
      )}
      {removing !== null && removeKey !== null && (
        <button
          type="button"
          className={styles.action}
          aria-label={t('automation.features.removeLabel', { name: feature.name })}
          onClick={() => {
            removing.onRemove(removeKey);
          }}
        >
          {t('sheet.remove')}
        </button>
      )}
    </li>
  );
}

function StruckRow({ feature, removing }: { feature: RemovedFeature; removing: RowRemoving | null }) {
  const { t } = useTranslation();
  const details = [
    t('automation.features.removed'),
    ...(feature.level === null ? [] : [t('automation.features.level', { level: feature.level })]),
  ];

  return (
    <li className={styles.row}>
      <span className={styles.struck}>{feature.name}</span>
      <p className={styles.details}>{details.join(t('automation.separator'))}</p>
      {removing !== null && (
        <button
          type="button"
          className={styles.action}
          aria-label={t('automation.features.restoreLabel', { name: feature.name })}
          onClick={() => {
            removing.onRestore(feature.key);
          }}
        >
          {t('automation.features.restore')}
        </button>
      )}
    </li>
  );
}
