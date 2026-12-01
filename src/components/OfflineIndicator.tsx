import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface OfflineIndicatorProps {
  lang: Language;
}

export function OfflineIndicator({ lang }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();
  const dict = t(lang);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg md:bottom-4"
    >
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      <span>{dict.pwa.offlineNotice}</span>
    </div>
  );
}
