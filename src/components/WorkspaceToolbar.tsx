import { Bell, CreditCard, Eye, EyeOff, Globe, Moon, Sun } from 'lucide-react';
import type { GeoCoordinates, Language, PatientProfile } from '../types/sehati';
import type { AuthUserProfile } from '../services/sehatiApi';
import { t } from '../data/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface WorkspaceToolbarProps {
  lang: Language;
  patient: PatientProfile;
  coords: GeoCoordinates;
  maskIds: boolean;
  darkMode: boolean;
  activeReminderCount: number;
  authUser?: AuthUserProfile | null;
  onToggleMaskIds: () => void;
  onToggleDarkMode: () => void;
  onSelectLang: (lang: Language) => void;
  onOpenNotifications: () => void;
  onOpenAccount: () => void;
  onOpenRolePortal?: () => void;
}

const LOCALE_OPTIONS: { code: Language; label: string }[] = [
  { code: 'ar', label: 'العربية' },
  { code: 'ku', label: 'کوردی' },
  { code: 'en', label: 'EN' },
];

export function WorkspaceToolbar({
  lang,
  patient,
  coords,
  maskIds,
  darkMode,
  activeReminderCount,
  authUser,
  onToggleMaskIds,
  onToggleDarkMode,
  onSelectLang,
  onOpenNotifications,
  onOpenAccount,
  onOpenRolePortal,
}: WorkspaceToolbarProps) {
  const dict = t(lang);
  const displayHealthId = maskIds
    ? `SH-••••-${patient.healthId.slice(-4)}`
    : patient.healthId;

  const roleBadgeText =
    authUser?.role === 'doctor'
      ? dict.portal.roleDoctor
      : authUser?.role === 'pharmacy'
        ? dict.portal.rolePharmacy
        : authUser?.role === 'admin'
          ? dict.portal.demoAdmin
          : dict.portal.rolePatient;

  return (
    <div className="border-b border-slate-200/70 bg-[#F8FAFC] dark:border-slate-800/80 dark:bg-slate-900/40">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Clean Unboxed Client / Partner Metadata */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] dark:text-slate-300">
          <span className="font-semibold text-[#0F172A] dark:text-white">
            {dict.toolbar.welcomeBack} {authUser ? authUser.full_name : patient.fullName[lang]}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="font-semibold text-[#0F766E] dark:text-[#14B8A6]">
            {roleBadgeText}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span>
            {dict.toolbar.healthIdLabel}:{' '}
            <span className="font-data font-medium text-[#0F172A] dark:text-slate-200">
              {displayHealthId}
            </span>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span>
            {dict.toolbar.bloodTypeLabel}:{' '}
            <span className="font-data font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              {patient.bloodType}
            </span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="hidden sm:inline">
            {dict.toolbar.cityPrefix}: {coords.cityLabel[lang]}
          </span>
        </div>

        {/* Workspace Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <PWAInstallButton lang={lang} />
          {!authUser && onOpenRolePortal && (
            <button
              type="button"
              onClick={onOpenRolePortal}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
            >
              <span>{dict.portal.openRoleEntryBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5] focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-[#14B8A6] dark:hover:bg-slate-800"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>{authUser ? authUser.full_name : dict.portal.accountBtn}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMaskIds}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {maskIds ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{maskIds ? dict.actions.revealIds : dict.actions.hideIds}</span>
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={dict.notifications.title}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Bell className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
            <span className="font-data tabular-nums">{activeReminderCount}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? dict.actions.lightMode : dict.actions.darkMode}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-2 text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* 3-Locale Selector matching AppLocalizations.supportedLocales */}
          <div
            role="group"
            aria-label="Language"
            className="inline-flex min-h-[40px] items-center rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <Globe className="mx-1.5 h-3.5 w-3.5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            {LOCALE_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onSelectLang(opt.code)}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                    active
                      ? 'bg-[#0F766E] text-white dark:bg-[#0F766E]'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
