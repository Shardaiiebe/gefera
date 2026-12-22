import { NotFoundView } from '@/components/NotFoundView';
import { i18n } from '@/i18n/i18n';

export default function NotFound() {
  return <NotFoundView message={i18n.t('errors.notFound')} homeLabel={i18n.t('actions.home')} />;
}
