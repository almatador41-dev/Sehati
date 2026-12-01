import { ShieldCheck } from 'lucide-react';
import type { Language } from '../types/sehati';

interface PremiumBlueBadgeProps {
  lang: Language;
  sizeClass?: string;
}

const LABELS: Record<Language, string> = {
  ar: 'حساب بريميوم موثّق — أولوية الظهور في البحث',
  ku: 'هەژماری پریمیمی باوەڕپێکراو — پێشینەی دەرکەوتن لە گەڕاندا',
  en: 'Verified Premium Account — Priority Search Placement',
};

export function PremiumBlueBadge({
  lang,
  sizeClass = 'h-[18px] w-[18px]',
}: PremiumBlueBadgeProps) {
  const label = LABELS[lang];
  return (
    <span
      title={label}
      aria-label={label}
      data-verified-badge="true"
      className="inline-flex shrink-0 items-center justify-center"
    >
      <ShieldCheck
        className={`${sizeClass} fill-[#2563EB] text-white dark:fill-[#3B82F6]`}
        strokeWidth={2.2}
      />
    </span>
  );
}
