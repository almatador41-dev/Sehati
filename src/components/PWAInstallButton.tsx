import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const dict = t(lang);
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    if (!showGuide || !appUrl) return;
    let cancelled = false;
    QRCode.toDataURL(appUrl, { width: 220, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showGuide, appUrl]);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const handleCopy = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard is unavailable
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleTrigger()}
        className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0F766E]/30 bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-teal-800 dark:bg-teal-950/60 dark:text-[#14B8A6] dark:hover:bg-teal-900/60"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{dict.pwa.installApp}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="pwa-install-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    {dict.pwa.phoneModalTitle}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={dict.pwa.close}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {dict.pwa.phoneModalSubtitle}
            </p>

            {qrDataUrl && (
              <div className="mt-4 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <img
                  src={qrDataUrl}
                  alt={dict.pwa.scanOnPhoneHint}
                  className="h-44 w-44 rounded-lg bg-white p-2"
                />
                <span className="mt-2 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
                  {dict.pwa.scanOnPhoneHint}
                </span>
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {(!isIOS || isAndroid) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {dict.pwa.androidTitle}
                  </p>
                  <p className="mt-1">{dict.pwa.androidStep1}</p>
                  <p className="mt-1">{dict.pwa.androidStep2}</p>
                </div>
              )}

              {(isIOS || !isAndroid) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {dict.pwa.iosTitle}
                  </p>
                  <p className="mt-1">{dict.pwa.iosStep1}</p>
                  <p className="mt-1">{dict.pwa.iosStep2}</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                >
                  <Download className="h-4 w-4" />
                  <span>{dict.pwa.installNowBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-900 dark:text-[#14B8A6] dark:hover:bg-slate-800"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? dict.pwa.linkCopied : dict.pwa.copyLinkBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {dict.pwa.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
