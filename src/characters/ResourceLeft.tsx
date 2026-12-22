import { useTranslation } from 'react-i18next';
import { dotRows, showsDots } from './resourceDots';
import styles from './ResourceLeft.module.scss';

interface ResourceLeftProps {
  left: number;
  max: number;
  // Set where the line shows more than one resource, so each says whose dots they are.
  name: string | null;
}

export function ResourceLeft({ left, max, name }: ResourceLeftProps) {
  const { t } = useTranslation();
  const text = name === null ? t('resources.left', { left, max }) : t('actionsTab.costLeft', { name, left, max });

  if (!showsDots(max)) {
    return <span className={styles.text}>{text}</span>;
  }

  return (
    <span className={styles.resource}>
      {name !== null && (
        <span aria-hidden="true" className={styles.text}>
          {name}
        </span>
      )}
      <span aria-hidden="true" className={styles.dots}>
        {dotRows(left, max).map((row, rowIndex) => (
          <span key={rowIndex} className={styles.dotRow}>
            {row.map((isLeft, index) => (
              <span key={index} className={isLeft ? styles.dot : styles.spent} />
            ))}
          </span>
        ))}
      </span>
      <span className={styles.hidden}>{text}</span>
    </span>
  );
}
