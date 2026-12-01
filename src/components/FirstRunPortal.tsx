import { useState } from 'react';
import { Globe, Moon, ShieldCheck, Stethoscope, Store, Sun, User } from 'lucide-react';
import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import type { AuthUserProfile } from '../services/sehatiApi';
import { RoleAuthForm, type EntryRole } from './RoleAuthForm';
import { PWAInstallButton } from './PWAInstallButton';

interface FirstRunPortalProps {
  lang: Language;
  darkMode: boolean;
  onSelectLang: (lang: Language) => void;
  onToggleDarkMode: () => void;
  onAuthenticated: (token: string, user: AuthUserProfile) => void;
  onContinueAsGuest: () => void;
}

export function FirstRunPortal({
  lang,
  darkMode,
  onSelectLang,
  onToggleDarkMode,
  onAuthenticated,
  onContinueAsGuest,
}: FirstRunPortalProps) {
  const dict = t(lang);
  const [selectedRole, setSelectedRole] = useState<EntryRole>('patient');
  const [roleClickTick, setRoleClickTick] = useState(0);

  const roleCards: {
    id: EntryRole;
    title: string;
    desc: string;
    reqs: string;
    Icon: typeof User;
  }[] = [
    {
      id: 'patient',
      title: dict.portal.roleCards.patientTitle,
      desc: dict.portal.roleCards.patientDesc,
      reqs: dict.portal.roleSummaryPatient,
      Icon: User,
    },
    {
      id: 'doctor',
      title: dict.portal.roleCards.doctorTitle,
      desc: dict.portal.roleCards.doctorDesc,
      reqs: dict.portal.roleSummaryDoctor,
      Icon: Stethoscope,
    },
    {
      id: 'pharmacy',
      title: dict.portal.roleCards.pharmacyTitle,
      desc: dict.portal.roleCards.pharmacyDesc,
      reqs: dict.portal.roleSummaryPharmacy,
      Icon: Store,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 text-[#0F172A] sm:px-6 lg:px-8 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Utility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-[#0F172A] dark:text-white">
              {dict.brand}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton lang={lang} />
            <div
              role="group"
              aria-label={dict.portal.langLabel}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <Globe className="mx-1.5 h-3.5 w-3.5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
              {(
                [
                  { code: 'ar', label: 'العربية' },
                  { code: 'ku', label: 'کوردی' },
                  { code: 'en', label: 'EN' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onSelectLang(opt.code)}
                  className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    lang === opt.code
                      ? 'bg-[#0F766E] text-white'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? dict.actions.lightMode : dict.actions.darkMode}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-2 text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Heading + 3 Role Cards */}
        <div className="space-y-4">
          <div className="text-center">
            <h1 className="text-2xl font-extrabold text-[#0F172A] sm:text-3xl dark:text-white">
              {dict.portal.onboardingTitle}
            </h1>
            <p className="mx-auto mt-1.5 max-w-2xl text-sm text-[#475569] dark:text-slate-300">
              {dict.portal.onboardingSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {roleCards.map(({ id, title, desc, reqs, Icon }) => {
              const selected = selectedRole === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedRole(id);
                    setRoleClickTick((n) => n + 1);
                  }}
                  className={`flex flex-col items-start justify-between gap-3 rounded-2xl border p-5 text-start transition-colors ${
                    selected
                      ? 'border-[#0F766E] bg-[#ECFDF5] ring-2 ring-[#0F766E]/20 dark:border-[#14B8A6] dark:bg-teal-950/40 dark:ring-[#14B8A6]/20'
                      : 'border-slate-200 bg-[#FFFFFF] hover:border-[#0F766E]/60 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        selected
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-base font-bold text-[#0F172A] dark:text-white">
                        {title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-slate-300">
                        {desc}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`w-full border-t pt-2.5 text-[11px] font-semibold ${
                      selected
                        ? 'border-[#14B8A6]/40 text-[#0F766E] dark:border-teal-800 dark:text-[#14B8A6]'
                        : 'border-slate-100 text-[#475569] dark:border-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {reqs}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Auth Form Card + Guest Browse Link */}
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <RoleAuthForm
            lang={lang}
            initialRole={selectedRole}
            initialMode="register"
            roleSelectionVersion={roleClickTick}
            onRoleChange={setSelectedRole}
            onSelectLang={onSelectLang}
            onAuthenticated={onAuthenticated}
            showLanguageSwitcher={false}
          />

          <div className="mt-4 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold text-[#475569] transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {dict.portal.continueAsGuest}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

