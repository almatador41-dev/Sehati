import { Crown, MapPin, Megaphone, Phone, Stethoscope, Store } from 'lucide-react';
import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import type { AuthUserProfile } from '../services/sehatiApi';
import { PremiumBlueBadge } from './PremiumBlueBadge';

interface PartnerWorkspacePanelProps {
  lang: Language;
  authUser: AuthUserProfile;
  isPremium: boolean;
  onOpenSubscription: () => void;
  onOpenAds: () => void;
  onOpenClinicConsole?: () => void;
}

export function PartnerWorkspacePanel({
  lang,
  authUser,
  isPremium,
  onOpenSubscription,
  onOpenAds,
  onOpenClinicConsole,
}: PartnerWorkspacePanelProps) {
  if (authUser.role !== 'doctor' && authUser.role !== 'pharmacy') {
    return null;
  }

  const dict = t(lang);
  const isDoctor = authUser.role === 'doctor';
  const contactPhone = isDoctor
    ? authUser.clinic_phone || authUser.phone
    : authUser.pharmacy_phone || authUser.phone;

  return (
    <section className="mb-6 rounded-2xl border border-[#14B8A6]/40 bg-[#FFFFFF] p-5 dark:border-teal-900 dark:bg-slate-900">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
            {isDoctor ? <Stethoscope className="h-6 w-6" /> : <Store className="h-6 w-6" />}
          </div>
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-[#0F766E] dark:text-[#14B8A6]">
              {isDoctor
                ? dict.portal.partnerWorkspaceTitleDoctor
                : dict.portal.partnerWorkspaceTitlePharmacy}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-base font-extrabold text-[#0F172A] dark:text-white">
              <span>{authUser.full_name}</span>
              {isPremium && <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] dark:text-slate-300">
              <span>
                {dict.portal.partnerWorkspaceManagedBy}{' '}
                <strong className="font-semibold text-[#0F172A] dark:text-white">
                  {isDoctor ? authUser.full_name : authUser.owner_name || authUser.full_name}
                </strong>
              </span>
              {authUser.address && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {authUser.address}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-data inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 shrink-0" />
                {contactPhone}
              </span>
            </div>
            {!isPremium && (
              <p className="pt-1 text-xs font-medium text-[#475569] dark:text-slate-400">
                {dict.portal.partnerFreePlanHint}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {authUser.license_image_url && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
              <img
                src={authUser.license_image_url}
                alt={dict.portal.partnerViewLicenseLabel}
                className="h-9 w-12 rounded-md object-cover"
              />
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                {dict.portal.partnerViewLicenseLabel}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSubscription}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
          >
            <Crown className="h-4 w-4 shrink-0" />
            <span>{dict.portal.partnerManageSubBtn}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAds}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Megaphone className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>{dict.portal.partnerPublishAdBtn}</span>
          </button>

          {isDoctor && onOpenClinicConsole && (
            <button
              type="button"
              onClick={onOpenClinicConsole}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800 dark:text-[#14B8A6]"
            >
              <Stethoscope className="h-4 w-4 shrink-0" />
              <span>{dict.clinicConsole.tabStaff}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
