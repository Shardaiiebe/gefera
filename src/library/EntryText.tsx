import { useTranslation } from 'react-i18next';
import type { LibraryEntry, TextBlock } from '@/domain/pack';
import { CreatureBlock } from './CreatureBlock';
import { entryFacts, type NameLookup } from './libraryView';
import styles from './EntryText.module.scss';

// Pack text is rendered as plain text nodes only.
export function EntryText({ entry, nameOf }: { entry: LibraryEntry; nameOf: NameLookup }) {
  const { t } = useTranslation();
  const facts = entryFacts(entry, t, nameOf);

  return (
    <div className={styles.text}>
      {entry.type === 'creature' && <CreatureBlock creature={entry.entry} />}
      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map((fact, index) => (
            <div key={index} className={styles.fact}>
              <dt className={styles.label}>{fact.label}</dt>
              <dd className={styles.value}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <TextBlocks blocks={entry.entry.text} />
    </div>
  );
}

export function TextBlocks({ blocks }: { blocks: readonly TextBlock[] }) {
  return blocks.map((block, index) => <Block key={index} block={block} />);
}

function Block({ block }: { block: TextBlock }) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p className={styles.paragraph}>
          {block.lead !== null && <strong>{block.lead} </strong>}
          {block.text}
        </p>
      );
    case 'list':
      return (
        <ul className={styles.list}>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            {block.caption !== null && <caption className={styles.caption}>{block.caption}</caption>}
            <thead>
              <tr>
                {block.header.map((cell, index) => (
                  <th key={index} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => (
                    <td key={index}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}
