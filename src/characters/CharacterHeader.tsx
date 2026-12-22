import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckIcon, DownArrowIcon } from '@/components/icons/icons';
import { PageHeader } from '@/components/PageHeader';
import type { Campaign } from '@/domain/campaign';
import { useBackToClose } from '@/hooks/useBackToClose';
import { useLiveValue } from '@/hooks/useLiveValue';
import { allyHref, campaignHref, characterHref, companionHref } from '@/navigation/hrefs';
import { watchCampaignWithCharacters } from '@/platform/storage/campaigns';
import { isSameOption, listedCompanion, switchOptions, type SwitchCurrent, type SwitchOption } from './characterGroups';
import { menuIndexForKey } from './tabKeys';
import styles from './CharacterHeader.module.scss';

interface CharacterHeaderProps {
  current: SwitchCurrent;
  campaign: Campaign;
  // A companion page goes up to its owner and names it under the title; other pages the campaign.
  up?: { href: string; label: string };
  subtitle?: string;
  actions: ReactNode;
}

type FocusTarget = 'first' | 'last';

// Menu button pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
export function CharacterHeader({ current, campaign, up, subtitle, actions }: CharacterHeaderProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const menuId = useId();
  const [source] = useState(() => watchCampaignWithCharacters(campaign.id));
  const live = useLiveValue(source);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusTarget = useRef<FocusTarget | null>(null);
  const returnFocus = useRef(false);
  const menu = useBackToClose(() => {
    returnFocus.current = true;
  });

  const listed = live.status === 'ready' ? live.value : undefined;
  const options = switchOptions(listed?.characters ?? [], listed?.allies ?? [], (listed?.companions ?? []).map(listedCompanion), current);

  useEffect(() => {
    if (menu.isOpen && focusTarget.current !== null) {
      itemRefs.current[focusTarget.current === 'first' ? 0 : options.length - 1]?.focus();
      focusTarget.current = null;
    }
    if (!menu.isOpen && returnFocus.current) {
      returnFocus.current = false;
      buttonRef.current?.focus();
    }
  });

  const { isOpen, close } = menu;
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && !buttonRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        void close();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, close]);

  function openMenu(target: FocusTarget) {
    focusTarget.current = target;
    menu.open();
  }

  function closeMenu() {
    returnFocus.current = true;
    void menu.close();
  }

  async function choose(option: SwitchOption) {
    if (isSameOption(option, current)) {
      closeMenu();
      return;
    }
    await menu.close();
    router.push(option.kind === 'ally' ? allyHref(option.id) : option.kind === 'companion' ? companionHref(option.id) : characterHref(option.id));
  }

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(event.key === 'ArrowDown' ? 'first' : 'last');
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key === 'Tab') {
      void menu.close();
      return;
    }
    const focusedIndex = itemRefs.current.findIndex((item) => item === document.activeElement);
    const next = menuIndexForKey(event.key, focusedIndex, options.length);
    if (next !== null) {
      event.preventDefault();
      itemRefs.current[next]?.focus();
    }
  }

  return (
    <PageHeader
      up={up ?? { href: campaignHref(campaign.id), label: t('character.backTo', { name: campaign.name }) }}
      title={
        <button
          ref={buttonRef}
          type="button"
          className={styles.button}
          aria-haspopup="menu"
          aria-expanded={menu.isOpen}
          aria-controls={menu.isOpen ? menuId : undefined}
          onClick={() => {
            if (menu.isOpen) {
              closeMenu();
            } else {
              openMenu('first');
            }
          }}
          onKeyDown={onButtonKeyDown}
        >
          <span className={styles.name}>{current.name}</span>
          <span className={styles.arrow}>
            <DownArrowIcon />
          </span>
        </button>
      }
      subtitle={subtitle ?? campaign.name}
      menu={
        menu.isOpen && (
          <ul
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={t('character.switch')}
            className={styles.menu}
            onKeyDown={onMenuKeyDown}
          >
            {options.map((option, index) => {
              const checked = isSameOption(option, current);
              return (
                <li key={`${option.kind}:${option.id}`} role="none">
                  <button
                    ref={(element) => {
                      itemRefs.current[index] = element;
                    }}
                    type="button"
                    role="menuitemradio"
                    aria-checked={checked}
                    tabIndex={-1}
                    className={option.kind === 'companion' ? [styles.item, styles.indented].join(' ') : styles.item}
                    onClick={() => {
                      void choose(option);
                    }}
                  >
                    <span className={styles.itemName}>{option.name}</span>
                    {option.kind === 'ally' && <span className={styles.tag}>{t('allies.tag')}</span>}
                    {option.role !== undefined && (
                      <span className={styles.tag}>{t(`companions.tags.${option.role}`)}</span>
                    )}
                    {checked && (
                      <span className={styles.check}>
                        <CheckIcon />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )
      }
      actions={actions}
      steady
    />
  );
}
