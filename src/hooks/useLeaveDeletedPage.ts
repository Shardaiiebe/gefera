import { useRouter } from 'next/navigation';
import { landingAfterDelete } from '@/navigation/landing';
import { previousEntryUrl } from '@/navigation/previousEntryUrl';

export function useLeaveDeletedPage(): (parentHref: string) => void {
  const router = useRouter();

  return (parentHref) => {
    if (landingAfterDelete(previousEntryUrl(), parentHref, window.location.href) === 'back') {
      router.back();
    } else {
      router.replace(parentHref);
    }
  };
}
