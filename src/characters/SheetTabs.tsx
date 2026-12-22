import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { tabIndexForKey } from './tabKeys';
import styles from './SheetTabs.module.scss';

interface SheetTab {
  id: string;
  label: string;
  panel: ReactNode;
}

interface SheetTabsProps {
  label: string;
  tabs: readonly SheetTab[];
  selectedTabRef?: RefObject<HTMLButtonElement | null>;
}

// Tabs pattern with automatic activation: https://www.w3.org/WAI/ARIA/apg/patterns/tabs/. The selection follows the
// tab, not its place, since a tab can appear once its content has loaded.
export function SheetTabs({ label, tabs, selectedTabRef }: SheetTabsProps) {
  const baseId = useId();
  const [selectedId, setSelectedId] = useState(tabs[0]?.id ?? '');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = Math.max(0, tabs.findIndex((tab) => tab.id === selectedId));

  function select(index: number) {
    setSelectedId(tabs[index]?.id ?? '');
    tabRefs.current[index]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = tabIndexForKey(event.key, index, tabs.length);
    if (next !== null) {
      event.preventDefault();
      select(next);
      tabRefs.current[next]?.focus();
    }
  }

  return (
    <>
      <div role="tablist" aria-label={label} className={styles.list}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element;
              if (index === selected && selectedTabRef !== undefined) {
                selectedTabRef.current = element;
              }
            }}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={index === selected}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={index === selected ? 0 : -1}
            className={styles.tab}
            onClick={() => {
              select(index);
            }}
            onKeyDown={(event) => {
              onKeyDown(event, index);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          id={`${baseId}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          tabIndex={0}
          hidden={index !== selected}
          className={styles.panel}
        >
          {tab.panel}
        </div>
      ))}
    </>
  );
}
