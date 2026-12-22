import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CollapsedGroup } from '@/components/CollapsedGroup';
import { ConfirmButton } from '@/components/ConfirmButton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { isCorePackId, type InstalledPack, type PackFile, type PackHeader } from '@/domain/pack';
import { planImport } from '@/domain/packImport';
import { parsePack } from '@/domain/packSchema';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { openTextFile } from '@/platform/files/textFiles';
import { installPack, readInstalledPacks, removePack, type Library } from '@/platform/storage/packs';
import {
  entryCount,
  packMeta,
  packOutcomeText,
  sortPacks,
  staleInstallOutcome,
  type PackOutcome,
} from './packsView';
import styles from './PacksSection.module.scss';

interface PacksSectionProps {
  library: Library;
  onChange: () => Promise<void>;
}

export function PacksSection({ library, onChange }: PacksSectionProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const importRef = useRef<HTMLButtonElement>(null);
  const focusImport = useRef(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<PackOutcome | null>(null);
  const [replacing, setReplacing] = useState<{ pack: PackFile; from: number } | null>(null);
  const dialog = useBackToClose(() => {
    setReplacing(null);
    focusImport.current = true;
  });

  useEffect(() => {
    if (focusImport.current) {
      focusImport.current = false;
      importRef.current?.focus();
    }
  });

  async function pickAndImport() {
    setOutcome(null);
    let text: string | null;
    try {
      text = await openTextFile();
    } catch (error) {
      report(error);
      return;
    }
    if (text === null) {
      return;
    }
    let installed: InstalledPack[];
    try {
      installed = await readInstalledPacks();
    } catch (error) {
      report(error);
      return;
    }
    const plan = planImport(parsePack(text), installed);
    switch (plan.kind) {
      case 'refused':
        setOutcome({ kind: 'refused', reason: plan.reason });
        return;
      case 'install':
        await install(plan.pack, null, { kind: 'installed', name: plan.pack.name });
        return;
      case 'replace':
        setReplacing({ pack: plan.pack, from: plan.installedVersion });
        dialog.open();
        return;
    }
  }

  async function install(pack: PackFile, expectedVersion: number | null, done: PackOutcome) {
    setPending(true);
    try {
      const result = await installPack(pack, expectedVersion);
      const shown = result.ok ? done : staleInstallOutcome(pack, result.installedVersion);
      if (shown === null) {
        report(null, 'errors.packChanged');
      } else {
        setOutcome(shown);
      }
      await onChange();
    } catch (error) {
      report(error);
    } finally {
      focusImport.current = true;
      setPending(false);
    }
  }

  async function replace(pack: PackFile, from: number) {
    await dialog.close();
    setReplacing(null);
    await install(pack, from, { kind: 'updated', name: pack.name, version: pack.version });
  }

  async function remove(pack: PackHeader) {
    setPending(true);
    try {
      await removePack(pack.id);
      setOutcome({ kind: 'removed', name: pack.name });
      await onChange();
    } finally {
      setPending(false);
    }
    headingRef.current?.focus();
  }

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 ref={headingRef} id={headingId} tabIndex={-1} className={styles.heading}>
        {t('library.packs.heading')}
      </h2>
      <div>
        <button
          ref={importRef}
          type="button"
          className={styles.button}
          disabled={pending}
          onClick={() => {
            void pickAndImport();
          }}
        >
          {t('library.packs.import')}
        </button>
      </div>
      <p role="status" className={styles.status}>
        {outcome !== null && packOutcomeText(outcome, t)}
      </p>
      <ul className={styles.list}>
        {sortPacks(library.packs).map((pack) => (
          <li key={pack.id} className={styles.card}>
            <div className={styles.top}>
              <h3 className={styles.name}>{pack.name}</h3>
              {isCorePackId(pack.id) ? (
                <span className={styles.tag}>{t('library.packs.builtIn')}</span>
              ) : (
                <div className={styles.actions}>
                  <ConfirmButton
                    className={styles.button}
                    label={t('library.packs.removeLabel', { name: pack.name })}
                    disabled={pending}
                    title={t('library.packs.removeTitle', { name: pack.name })}
                    message={[t('library.packs.keepsCopies'), t('library.packs.keepsSwitches')]}
                    actions={[
                      {
                        label: t('library.packs.remove'),
                        kind: 'danger',
                        staysDisabled: true,
                        run: () => remove(pack),
                      },
                    ]}
                  >
                    {t('library.packs.remove')}
                  </ConfirmButton>
                </div>
              )}
            </div>
            <p className={styles.meta}>{packMeta(pack, entryCount(library.entries, pack.id), t)}</p>
            <p className={styles.attribution}>{pack.attribution}</p>
            {pack.notices.length > 0 && (
              <CollapsedGroup label={t('library.packs.notices', { amount: pack.notices.length })}>
                {pack.notices.map((notice, index) => (
                  <li key={index} className={styles.notice}>
                    {notice}
                  </li>
                ))}
              </CollapsedGroup>
            )}
          </li>
        ))}
      </ul>
      {dialog.isOpen && replacing !== null && (
        <ConfirmDialog
          title={t('library.packs.replaceTitle', {
            name: replacing.pack.name,
            from: replacing.from,
            to: replacing.pack.version,
          })}
          message={t('library.packs.keepsCopies')}
          cancelLabel={t('actions.cancel')}
          actions={[
            {
              label: t('library.packs.replace'),
              kind: 'main',
              onSelect: () => {
                void replace(replacing.pack, replacing.from);
              },
            },
          ]}
          onCancel={() => {
            void dialog.close();
            setReplacing(null);
            focusImport.current = true;
          }}
        />
      )}
    </section>
  );
}
