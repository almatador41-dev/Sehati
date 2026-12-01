import { useEffect, useState } from 'react';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Appointment, Language } from '../types/sehati';
import { t } from '../data/i18n';
import { formatPassQrPayload } from '../utils/qrPass';
import { PremiumBlueBadge } from './PremiumBlueBadge';

interface CheckInPassModalProps {
  lang: Language;
  appointment: Appointment;
  patientName: string;
  isDoctorPremium?: boolean;
  onClose: () => void;
}

export function CheckInPassModal({
  lang,
  appointment,
  patientName,
  isDoctorPremium = false,
  onClose,
}: CheckInPassModalProps) {
  const dict = t(lang);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const payload = formatPassQrPayload(appointment.passCode);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [payload]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(appointment.passCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 text-center shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
            <QrCode className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>{dict.appointments.passTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.actions.close}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mx-auto mt-5 flex h-52 w-52 items-center justify-center overflow-hidden rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] p-2 dark:border-slate-700">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${dict.appointments.passTitle} — ${appointment.passCode}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-xs text-[#475569]">
              <QrCode className="h-10 w-10 text-[#0F766E]" />
              <span className="font-data">{appointment.passCode}</span>
            </div>
          )}
        </div>

        <div className="font-data mt-4 text-lg font-bold tracking-wider text-[#0F766E] dark:text-[#14B8A6]">
          {appointment.passCode}
        </div>
        <div className="mt-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
          {patientName}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs text-[#475569] dark:text-slate-300">
          <span className="inline-flex items-center gap-1 font-medium">
            <span>{appointment.doctorName[lang]}</span>
            {isDoctorPremium && <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-data">
            {appointment.date} {appointment.time}
          </span>
        </div>
        <p className="mt-3 text-xs text-[#475569] dark:text-slate-400">
          {dict.appointments.passInstruction}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#475569] dark:text-slate-300" />
            )}
            <span>
              {copied ? dict.appointments.copiedPassCode : dict.appointments.copyPassCode}
            </span>
          </button>

          {qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`${appointment.passCode}.png`}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{dict.appointments.downloadQr}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
