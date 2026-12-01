import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Stethoscope,
  Store,
} from 'lucide-react';
import type { Language, TabId } from '../types/sehati';
import { t } from '../data/i18n';
import { SehatiApiService, type AdBannerItem, type AuthUserProfile } from '../services/sehatiApi';
import doctorTariqImg from '../assets/images/doctor_tariq_cardiology_1795891085693.jpg';
import doctorLaylaImg from '../assets/images/doctor_layla_pediatrics_1795891086424.jpg';
import doctorSaraImg from '../assets/images/doctor_sara_dermatology_1795891086560.jpg';
import clinicHeroImg from '../assets/images/sehati_clinic_hero_1795891085248.jpg';
import pharmacyCounterImg from '../assets/images/sehati_pharmacy_counter_1795891087727.jpg';

const BUNDLED_BANNER_ASSETS: Record<string, string> = {
  '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg': doctorTariqImg,
  '/src/assets/images/doctor_layla_pediatrics_1795891086424.jpg': doctorLaylaImg,
  '/src/assets/images/doctor_sara_dermatology_1795891086560.jpg': doctorSaraImg,
  '/src/assets/images/sehati_clinic_hero_1795891085248.jpg': clinicHeroImg,
  '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg': pharmacyCounterImg,
};

function resolveBannerImageUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  return BUNDLED_BANNER_ASSETS[trimmed] ?? trimmed;
}

interface PatientDashboardAdsProps {
  lang: Language;
  authUser?: AuthUserProfile | null;
  bannersRefreshKey?: number;
  onNavigate: (tab: TabId) => void;
}

export function PatientDashboardAds({
  lang,
  authUser = null,
  bannersRefreshKey = 0,
  onNavigate,
}: PatientDashboardAdsProps) {
  const dict = t(lang);
  const [ads, setAds] = useState<AdBannerItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenImgIds, setBrokenImgIds] = useState<Record<number, boolean>>({});

  // Strictly visible to patient-role users (and unauthenticated guest patients); hidden from doctors, pharmacy owners/staff, and admins.
  const isPatientUser = !authUser || authUser.role === 'patient';

  useEffect(() => {
    if (!isPatientUser) {
      setAds([]);
      return;
    }

    let cancelled = false;
    new SehatiApiService()
      .getAdBanners(lang)
      .then((list) => {
        if (cancelled) return;
        const patientHomeBanners = list.filter(
          (banner) =>
            banner.isActive &&
            banner.section === 'patient_home' &&
            (!banner.targetType ||
              banner.targetType === 'doctor' ||
              banner.targetType === 'pharmacy'),
        );
        const fallbackClinicPharmacyBanners =
          patientHomeBanners.length > 0
            ? patientHomeBanners
            : list.filter(
                (banner) =>
                  banner.isActive &&
                  (banner.targetType === 'doctor' || banner.targetType === 'pharmacy'),
              );
        setAds(fallbackClinicPharmacyBanners);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!cancelled) setAds([]);
      });

    return () => {
      cancelled = true;
    };
  }, [lang, bannersRefreshKey, isPatientUser]);

  if (!isPatientUser || ads.length === 0) {
    return null;
  }

  const activeAd = ads[activeIndex % ads.length];
  const resolvedImg = resolveBannerImageUrl(activeAd.imageUrlAr);
  const isPharmacyAd = Boolean(
    activeAd.targetType === 'pharmacy' ||
      activeAd.sponsorName?.includes('صيدلية') ||
      activeAd.sponsorName?.includes('دەرمانخانە') ||
      activeAd.sponsorName?.toLowerCase().includes('pharmacy'),
  );
  const isRtl = lang === 'ar' || lang === 'ku';
  const DirArrow = isRtl ? ArrowLeft : ArrowRight;

  return (
    <section
      aria-label={dict.home.patientAdKicker}
      data-patient-ad-space="true"
      className="overflow-hidden rounded-2xl border border-[#14B8A6]/35 bg-[#FFFFFF] dark:border-teal-900 dark:bg-slate-900"
    >
      <div className="flex flex-col sm:flex-row sm:items-stretch">
        <div className="relative h-40 w-full shrink-0 bg-[#ECFDF5] sm:h-auto sm:w-52 dark:bg-teal-950/30">
          {!brokenImgIds[activeAd.id] && resolvedImg ? (
            <img
              src={resolvedImg}
              alt={activeAd.sponsorName || activeAd.titleAr}
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenImgIds((prev) => ({ ...prev, [activeAd.id]: true }))
              }
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#0F766E] dark:text-[#14B8A6]">
              {isPharmacyAd ? (
                <Store className="h-10 w-10" />
              ) : (
                <Stethoscope className="h-10 w-10" />
              )}
            </div>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-4 p-5 sm:p-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              <Megaphone className="h-3.5 w-3.5 shrink-0" />
              <span>{dict.home.patientAdKicker}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isPharmacyAd ? dict.portal.pharmacyTag : dict.portal.doctorTag}
              </span>
            </div>
            <h2 className="text-base font-bold leading-snug text-[#0F172A] sm:text-lg dark:text-white">
              {activeAd.titleAr}
            </h2>
            <p className="text-xs font-medium text-[#475569] dark:text-slate-300">
              {activeAd.sponsorName || dict.brand}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate(isPharmacyAd ? 'pharmacies' : 'appointments')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#0D655E] focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:hover:bg-[#14B8A6]"
            >
              <span>
                {isPharmacyAd
                  ? dict.home.patientAdCtaPharmacy
                  : dict.home.patientAdCtaDoctor}
              </span>
              <DirArrow className="h-3.5 w-3.5 shrink-0" />
            </button>

            {ads.length > 1 && (
              <div className="flex items-center gap-2">
                <span className="font-data text-xs font-medium tabular-nums text-[#475569] dark:text-slate-400">
                  {(activeIndex % ads.length) + 1}/{ads.length}
                </span>
                <button
                  type="button"
                  aria-label={dict.home.patientAdPrev}
                  onClick={() =>
                    setActiveIndex((idx) => (idx - 1 + ads.length) % ads.length)
                  }
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {isRtl ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronLeft className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={dict.home.patientAdNext}
                  onClick={() => setActiveIndex((idx) => (idx + 1) % ads.length)}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {isRtl ? (
                    <ChevronLeft className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
