import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Crown,
  Loader2,
  LogOut,
  Megaphone,
  Shield,
  Stethoscope,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { Doctor, Language, Pharmacy } from '../types/sehati';
import { t } from '../data/i18n';
import {
  DOCTORS,
  PHARMACIES,
  doctorNumericId,
  pharmacyNumericId,
} from '../data/seedData';
import { RoleAuthForm } from './RoleAuthForm';
import {
  PREMIUM_SUBSCRIPTION_PLANS,
  SehatiApiException,
  SehatiApiService,
  type AdBannerItem,
  type AdminOverviewResponse,
  type AuthUserProfile,
  type PremiumPlanId,
  type SavedPaymentMethod,
} from '../services/sehatiApi';
import { PremiumBlueBadge } from './PremiumBlueBadge';

interface AccountHubModalProps {
  lang: Language;
  authToken: string | null;
  authUser: AuthUserProfile | null;
  paymentMethods: SavedPaymentMethod[];
  doctors?: Doctor[];
  pharmacies?: Pharmacy[];
  onSelectLang: (lang: Language) => void;
  onAuthenticated: (token: string, user: AuthUserProfile) => void;
  onSignOut: () => void;
  onRefreshPaymentMethods: () => Promise<void>;
  onBannerCreated: () => void;
  onPremiumChanged?: () => void;
  onOpenClinicConsole?: () => void;
  onClose: () => void;
  initialTab?: 'auth' | 'payments' | 'subscription' | 'ads' | 'admin';
  initialTargetType?: 'doctor' | 'pharmacy';
  initialTargetId?: number;
}

export function AccountHubModal({
  lang,
  authToken,
  authUser,
  paymentMethods,
  doctors = DOCTORS,
  pharmacies = PHARMACIES,
  onSelectLang,
  onAuthenticated,
  onSignOut,
  onRefreshPaymentMethods,
  onBannerCreated,
  onPremiumChanged,
  onOpenClinicConsole,
  onClose,
  initialTab = 'auth',
  initialTargetType = 'doctor',
  initialTargetId = 1,
}: AccountHubModalProps) {
  const dict = t(lang);
  const canManageSubscription = Boolean(
    authToken &&
      (authUser?.role === 'doctor' ||
        authUser?.role === 'pharmacy' ||
        authUser?.role === 'admin'),
  );
  const canPublishAds = Boolean(
    authToken && (authUser?.role === 'doctor' || authUser?.role === 'pharmacy'),
  );
  const [tab, setTab] = useState<'auth' | 'payments' | 'subscription' | 'ads' | 'admin'>(
    initialTab === 'subscription' && !canManageSubscription
      ? 'auth'
      : initialTab === 'ads' && !canPublishAds
        ? 'auth'
        : initialTab,
  );
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Payment card form
  const [cardLabel, setCardLabel] = useState('Mastercard');
  const [cardNumber, setCardNumber] = useState('');
  const [expiryMonth, setExpiryMonth] = useState('08');
  const [expiryYear, setExpiryYear] = useState('2028');
  const [cvv, setCvv] = useState('');

  // Subscription management (3 tiers: 1_month, 3_months, 1_year) for doctors & pharmacies
  const resolveDefaultDoctorId = (): number => {
    if (authUser?.role === 'doctor' && authUser.doctor_id) {
      return authUser.doctor_id;
    }
    if (initialTargetType === 'doctor' && initialTargetId > 0) {
      const hasExact = doctors.some((d) => doctorNumericId(d.id) === initialTargetId);
      if (hasExact) return initialTargetId;
    }
    if (authUser?.role === 'doctor') {
      const normalizedUser = authUser.full_name.trim().toLowerCase();
      const matched = doctors.find(
        (d) =>
          d.name.ar.trim().toLowerCase() === normalizedUser ||
          d.name.ku.trim().toLowerCase() === normalizedUser ||
          d.name.en.trim().toLowerCase() === normalizedUser,
      );
      if (matched) return doctorNumericId(matched.id);
    }
    return doctorNumericId(doctors[0]?.id ?? 'doc-tariq');
  };

  const resolveDefaultPharmacyId = (): number => {
    if (authUser?.role === 'pharmacy' && authUser.pharmacy_id) {
      return authUser.pharmacy_id;
    }
    if (initialTargetType === 'pharmacy' && initialTargetId > 0) {
      const hasExact = pharmacies.some((p) => pharmacyNumericId(p.id) === initialTargetId);
      if (hasExact) return initialTargetId;
    }
    if (authUser?.role === 'pharmacy') {
      const normalizedUser = authUser.full_name.trim().toLowerCase();
      const matched = pharmacies.find(
        (p) =>
          p.name.ar.trim().toLowerCase() === normalizedUser ||
          p.name.ku.trim().toLowerCase() === normalizedUser ||
          p.name.en.trim().toLowerCase() === normalizedUser,
      );
      if (matched) return pharmacyNumericId(matched.id);
    }
    return pharmacyNumericId(pharmacies[0]?.id ?? 'ph-1');
  };

  const [subTargetType, setSubTargetType] = useState<'doctor' | 'pharmacy'>(() =>
    authUser?.role === 'pharmacy'
      ? 'pharmacy'
      : authUser?.role === 'doctor'
        ? 'doctor'
        : initialTargetType === 'pharmacy'
          ? 'pharmacy'
          : 'doctor',
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState<number>(resolveDefaultDoctorId);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<number>(resolveDefaultPharmacyId);
  const [selectedPlanId, setSelectedPlanId] = useState<PremiumPlanId>('1_month');
  const [pendingCheckoutPlanId, setPendingCheckoutPlanId] = useState<PremiumPlanId | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string>(paymentMethods[0]?.id ?? '');
  const [subOverrides, setSubOverrides] = useState<
    Record<string, { isPremium: boolean; planId: PremiumPlanId; expiresAt: string | null }>
  >({});

  // Partner Ads state (Doctors & Pharmacy Owners)
  const [partnerAds, setPartnerAds] = useState<AdBannerItem[]>([]);
  const [partnerSection, setPartnerSection] = useState<
    'patient_home' | 'doctors_tab' | 'pharmacies_tab'
  >('patient_home');
  const [partnerTitle, setPartnerTitle] = useState('');
  const [partnerSponsor, setPartnerSponsor] = useState('');
  const [partnerImage, setPartnerImage] = useState('');

  // Admin state
  const [adminStatus, setAdminStatus] = useState<{
    admin_claimed: boolean;
    env_admin_configured: boolean;
  } | null>(null);
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);
  const [adminSubTab, setAdminSubTab] = useState<'accounts' | 'ads'>('accounts');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSponsor, setBannerSponsor] = useState('');
  const [bannerSection, setBannerSection] = useState('patient_home');
  const [bannerImage, setBannerImage] = useState('');

  useEffect(() => {
    if (tab === 'subscription' && !canManageSubscription) {
      setTab('auth');
    } else if (tab === 'ads' && !canPublishAds) {
      setTab('auth');
    }
  }, [tab, canManageSubscription, canPublishAds]);

  useEffect(() => {
    if (canPublishAds && authUser) {
      setPartnerSponsor((prev) => (prev.trim() ? prev : authUser.full_name));
    }
  }, [canPublishAds, authUser]);

  useEffect(() => {
    if (tab === 'ads' && authToken && canPublishAds) {
      new SehatiApiService({ authToken })
        .getPartnerAdBanners(lang)
        .then(setPartnerAds)
        .catch(() => {});
    }
  }, [tab, authToken, canPublishAds, lang]);

  useEffect(() => {
    if (authUser?.role === 'doctor') {
      setSubTargetType('doctor');
      if (authUser.doctor_id) {
        setSelectedDoctorId(authUser.doctor_id);
        return;
      }
      const normalizedUser = authUser.full_name.trim().toLowerCase();
      const matched = doctors.find(
        (d) =>
          d.name.ar.trim().toLowerCase() === normalizedUser ||
          d.name.ku.trim().toLowerCase() === normalizedUser ||
          d.name.en.trim().toLowerCase() === normalizedUser,
      );
      if (matched) {
        setSelectedDoctorId(doctorNumericId(matched.id));
      }
    } else if (authUser?.role === 'pharmacy') {
      setSubTargetType('pharmacy');
      if (authUser.pharmacy_id) {
        setSelectedPharmacyId(authUser.pharmacy_id);
        return;
      }
      const normalizedUser = authUser.full_name.trim().toLowerCase();
      const matched = pharmacies.find(
        (p) =>
          p.name.ar.trim().toLowerCase() === normalizedUser ||
          p.name.ku.trim().toLowerCase() === normalizedUser ||
          p.name.en.trim().toLowerCase() === normalizedUser,
      );
      if (matched) {
        setSelectedPharmacyId(pharmacyNumericId(matched.id));
      }
    }
  }, [authUser, doctors, pharmacies]);

  useEffect(() => {
    if (paymentMethods.length > 0 && !paymentMethods.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(paymentMethods[0].id);
    }
  }, [paymentMethods, selectedCardId]);

  useEffect(() => {
    const api = new SehatiApiService({ authToken });
    api
      .getAuthStatus()
      .then(setAdminStatus)
      .catch(() => {});
  }, [authToken]);

  useEffect(() => {
    if (tab === 'admin' && authToken && authUser?.role === 'admin') {
      const api = new SehatiApiService({ authToken });
      api
        .getAdminOverview({ lang })
        .then(setAdminOverview)
        .catch((err) => {
          if (err instanceof SehatiApiException) setErrorMsg(err.message);
        });
    }
  }, [tab, authToken, authUser, lang]);

  // Auth handlers now delegated to <RoleAuthForm />

  const handleAddCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    const digits = cardNumber.replace(/\D+/g, '');
    if (digits.length < 13 || cvv.trim().length < 3) {
      setErrorMsg(dict.portal.cardNumber);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const api = new SehatiApiService({ authToken });
    try {
      const created = await api.addPaymentMethod({
        lang,
        label: cardLabel.trim() || 'Mastercard',
        cardNumber: digits,
        expiryMonth: Number(expiryMonth) || 8,
        expiryYear: Number(expiryYear) || 2028,
        cvv: cvv.trim(),
        setAsDefault: true,
      });
      setCardNumber('');
      setCvv('');
      setSelectedCardId(created.id);
      await onRefreshPaymentMethods();
      setSuccessMsg(dict.portal.cardAddedMsg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save card');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    const api = new SehatiApiService({ authToken });
    try {
      await api.deletePaymentMethod({ lang, cardId });
      await onRefreshPaymentMethods();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete card');
    } finally {
      setBusy(false);
    }
  };

  const activeTargetType: 'doctor' | 'pharmacy' =
    authUser?.role === 'doctor'
      ? 'doctor'
      : authUser?.role === 'pharmacy'
        ? 'pharmacy'
        : subTargetType;

  const activeDoctor =
    doctors.find((d) => doctorNumericId(d.id) === selectedDoctorId) ?? doctors[0];
  const activePharmacy =
    pharmacies.find((p) => pharmacyNumericId(p.id) === selectedPharmacyId) ?? pharmacies[0];
  const activeDoctorNumericId = activeDoctor ? doctorNumericId(activeDoctor.id) : 1;
  const activePharmacyNumericId = activePharmacy ? pharmacyNumericId(activePharmacy.id) : 1;

  const activeTargetNumericId =
    activeTargetType === 'doctor' ? activeDoctorNumericId : activePharmacyNumericId;
  const activeTargetExists = Boolean(
    activeTargetType === 'doctor' ? activeDoctor : activePharmacy,
  );
  const activeOverride = subOverrides[`${activeTargetType}-${activeTargetNumericId}`];

  const activeTargetName =
    activeTargetType === 'doctor'
      ? activeDoctor?.name[lang] ?? authUser?.full_name ?? ''
      : activePharmacy?.name[lang] ?? authUser?.full_name ?? '';
  const activeTargetSubtitle =
    activeTargetType === 'doctor'
      ? activeDoctor
        ? `${activeDoctor.specialtyLabel[lang]} · ${activeDoctor.clinic[lang]}`
        : ''
      : activePharmacy
        ? `${activePharmacy.address[lang]} · ${activePharmacy.phone}`
        : '';

  const seedIsPremium =
    activeTargetType === 'doctor'
      ? Boolean(activeDoctor?.isPremium)
      : Boolean(activePharmacy?.isPremium || activePharmacy?.isFeatured);
  const seedPlan =
    activeTargetType === 'doctor'
      ? activeDoctor?.premiumPlan
      : activePharmacy?.premiumPlan;
  const seedExpiresAt =
    activeTargetType === 'doctor'
      ? activeDoctor?.premiumExpiresAt
      : activePharmacy?.premiumExpiresAt;

  const activeTargetIsPremium = activeOverride ? activeOverride.isPremium : seedIsPremium;
  const activeTargetPlan: PremiumPlanId | null = activeOverride
    ? activeOverride.planId
    : activeTargetIsPremium
      ? (seedPlan ?? '1_month')
      : null;
  const activeTargetExpiresAt: string | null = activeOverride
    ? activeOverride.expiresAt
    : activeTargetIsPremium
      ? (seedExpiresAt ?? null)
      : null;

  const formatExpiryDate = (isoDate: string | null): string => {
    if (!isoDate) return dict.portal.subscriptionNoExpiry;
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) return dict.portal.subscriptionNoExpiry;
    try {
      const localeTag = lang === 'ar' ? 'ar-IQ' : lang === 'ku' ? 'ckb-IQ' : 'en-GB';
      return new Intl.DateTimeFormat(localeTag, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(parsed);
    } catch {
      return parsed.toISOString().slice(0, 10);
    }
  };

  const selectedPlan =
    PREMIUM_SUBSCRIPTION_PLANS.find((p) => p.id === (pendingCheckoutPlanId ?? selectedPlanId)) ??
    PREMIUM_SUBSCRIPTION_PLANS[0];

  const handleCheckoutPremium = async (planOverride?: (typeof PREMIUM_SUBSCRIPTION_PLANS)[number]) => {
    const planToPay = planOverride ?? selectedPlan;
    if (!authToken || !selectedCardId || !canManageSubscription || !activeTargetExists) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const api = new SehatiApiService({ authToken });
    try {
      const res = await api.checkoutPremiumSubscription({
        lang,
        subscriberType: activeTargetType,
        targetId: activeTargetNumericId,
        paymentMethodId: selectedCardId,
        planId: planToPay.id,
        durationMonths: planToPay.durationMonths,
        amountIqd: planToPay.amountIqd,
      });
      setSubOverrides((prev) => ({
        ...prev,
        [`${activeTargetType}-${activeTargetNumericId}`]: {
          isPremium: true,
          planId: res.plan_id ?? planToPay.id,
          expiresAt: res.expires_at ?? null,
        },
      }));
      setPendingCheckoutPlanId(null);
      const usedCard = paymentMethods.find((c) => c.id === selectedCardId);
      const cardTag = usedCard ? ` · •••• ${usedCard.last4}` : '';
      const planText = `${dict.portal.premiumPlans[planToPay.id].title} · ${planToPay.amountIqd.toLocaleString()} ${dict.portal.iqdLabel}${cardTag}`;
      setSuccessMsg(`${dict.portal.premiumSuccess} (${planText})`);
      onPremiumChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrapAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const api = new SehatiApiService();
    try {
      const res = await api.bootstrapAdmin({
        phone: adminPhone,
        password: adminPassword,
        preferredLanguage: lang,
      });
      onAuthenticated(res.access_token, res.user);
      setAdminPassword('');
      setAdminStatus({ admin_claimed: true, env_admin_configured: false });
      const overview = await new SehatiApiService({ authToken: res.access_token }).getAdminOverview({
        lang,
      });
      setAdminOverview(overview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Admin setup failed');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAccountApproval = async (
    accountId: string,
    isApproved: boolean,
    isActive: boolean,
  ) => {
    if (!authToken) return;
    const api = new SehatiApiService({ authToken });
    try {
      await api.setAccountApproval({ lang, accountId, isApproved, isActive });
      const overview = await api.getAdminOverview({ lang });
      setAdminOverview(overview);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleToggleAdminPremium = async (
    subscriberType: 'doctor' | 'pharmacy',
    id: number,
    isPremium: boolean,
  ) => {
    if (!authToken) return;
    const api = new SehatiApiService({ authToken });
    try {
      await api.setAdminPremiumSubscription({
        lang,
        subscriberType,
        targetId: id,
        isPremium,
      });
      const overview = await api.getAdminOverview({ lang });
      setAdminOverview(overview);
      setSubOverrides((prev) => {
        const next = { ...prev };
        delete next[`${subscriberType}-${id}`];
        return next;
      });
      onPremiumChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleCreateBanner = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setBusy(true);
    setErrorMsg(null);
    const api = new SehatiApiService({ authToken });
    const safeImage =
      bannerImage.trim() || '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg';
    try {
      await api.createAdBanner({
        lang,
        section: bannerSection,
        titleAr: bannerTitle,
        sponsorName: bannerSponsor.trim() || undefined,
        imageUrlAr: safeImage,
      });
      setBannerTitle('');
      setBannerSponsor('');
      setBannerImage('');
      const overview = await api.getAdminOverview({ lang });
      setAdminOverview(overview);
      onBannerCreated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create banner');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBannerActive = async (bannerId: number, isActive: boolean) => {
    if (!authToken) return;
    setErrorMsg(null);
    const api = new SehatiApiService({ authToken });
    try {
      await api.toggleAdBannerActive({ lang, bannerId, isActive });
      const overview = await api.getAdminOverview({ lang });
      setAdminOverview(overview);
      onBannerCreated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update banner');
    }
  };

  const handleCreatePartnerBanner = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !canPublishAds) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const api = new SehatiApiService({ authToken });
    const isPharmacyPartner = authUser?.role === 'pharmacy';
    const defaultImg = isPharmacyPartner
      ? '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg'
      : '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg';
    try {
      await api.createPartnerAdBanner({
        lang,
        section: partnerSection,
        titleAr: partnerTitle,
        sponsorName: partnerSponsor.trim() || authUser?.full_name || undefined,
        imageUrlAr: partnerImage.trim() || defaultImg,
        targetType: isPharmacyPartner ? 'pharmacy' : 'doctor',
      });
      setPartnerTitle('');
      setPartnerImage('');
      const updated = await api.getPartnerAdBanners(lang);
      setPartnerAds(updated);
      setSuccessMsg(dict.portal.adPublishedMsg);
      onBannerCreated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish ad');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePartnerBannerActive = async (bannerId: number, isActive: boolean) => {
    if (!authToken || !canPublishAds) return;
    setErrorMsg(null);
    const api = new SehatiApiService({ authToken });
    try {
      await api.togglePartnerAdBannerActive({ lang, bannerId, isActive });
      const updated = await api.getPartnerAdBanners(lang);
      setPartnerAds(updated);
      onBannerCreated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update ad');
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
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />

        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                'auth',
                'payments',
                ...(canManageSubscription ? (['subscription'] as const) : []),
                ...(canPublishAds ? (['ads'] as const) : []),
                'admin',
              ] as const
            ).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  tab === key
                    ? 'bg-[#0F766E] text-white'
                    : 'border border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {dict.portal.tabs[key]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={dict.actions.close}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* TAB 1: AUTH (LoginScreen parity) */}
        {tab === 'auth' && (
          <div className="mt-5 space-y-5">
            {authToken && authUser ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-slate-800 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950 dark:text-[#14B8A6]">
                        <UserCheck className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                          {authUser.full_name}
                        </div>
                        <div className="font-data text-xs text-[#475569] dark:text-slate-400">
                          {authUser.phone} · {authUser.role}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmingLogout(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{dict.portal.signOut}</span>
                    </button>
                  </div>

                  {confirmingLogout && (
                    <div className="mt-4 space-y-3 rounded-xl border border-rose-200 bg-[#FFFFFF] p-4 dark:border-rose-900 dark:bg-slate-900">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                        {dict.portal.logoutConfirmTitle}
                      </div>
                      <p className="text-xs text-[#475569] dark:text-slate-300">
                        {dict.portal.logoutConfirmMsg}
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmingLogout(false)}
                          className="min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {dict.actions.cancel}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmingLogout(false);
                            onSignOut();
                          }}
                          className="min-h-[38px] rounded-xl bg-[#B91C1C] px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                        >
                          {dict.portal.confirmLogoutBtn}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Language Selector */}
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.langLabel}
                  </div>
                  <div
                    role="group"
                    aria-label={dict.portal.langLabel}
                    className="grid grid-cols-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800"
                  >
                    {(
                      [
                        { code: 'ar', label: 'العربية' },
                        { code: 'ku', label: 'کوردی' },
                        { code: 'en', label: 'English' },
                      ] as const
                    ).map((seg) => {
                      const selected = lang === seg.code;
                      return (
                        <button
                          key={seg.code}
                          type="button"
                          onClick={() => onSelectLang(seg.code)}
                          className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                            selected
                              ? 'bg-[#0F766E] text-white'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {seg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Hub Shortcuts matching MainShellScreen */}
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-[#FFFFFF] dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5]/60 dark:text-white dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2.5">
                      <CreditCard className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>{dict.portal.cardsPremiumTile}</span>
                    </span>
                  </button>
                  {canManageSubscription && (
                    <button
                      type="button"
                      onClick={() => setTab('subscription')}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5]/60 dark:text-white dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2.5">
                        <Crown className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                        <span>{dict.portal.subscriptionTile}</span>
                      </span>
                    </button>
                  )}
                  {canPublishAds && (
                    <button
                      type="button"
                      onClick={() => setTab('ads')}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5]/60 dark:text-white dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2.5">
                        <Megaphone className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                        <span>{dict.portal.adsTile}</span>
                      </span>
                    </button>
                  )}
                  {onOpenClinicConsole && (
                    <button
                      type="button"
                      onClick={onOpenClinicConsole}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5]/60 dark:text-white dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2.5">
                        <Stethoscope className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                        <span>{dict.portal.clinicConsoleTile}</span>
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab('admin')}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-start text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5]/60 dark:text-white dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2.5">
                      <Shield className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>{dict.portal.ownerConsoleTile}</span>
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <RoleAuthForm
                lang={lang}
                initialMode="login"
                onSelectLang={onSelectLang}
                onAuthenticated={(token, user) => {
                  onAuthenticated(token, user);
                  setSuccessMsg(`${dict.portal.signedInAs} ${user.full_name}`);
                }}
                onOwnerChipClick={(hasEnvAdmin, adminClaimed) => {
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  if (!adminClaimed && !hasEnvAdmin) {
                    setAdminPhone('07709999999');
                    setTab('admin');
                  }
                }}
              />
            )}
          </div>
        )}

        {/* TAB 2: SAVED CARDS (ENCRYPTED MASTERCARD VAULT) */}
        {tab === 'payments' && (
          <div className="mt-5 space-y-6">
            {!authToken ? (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 text-center text-xs text-[#475569] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {dict.portal.authRequiredHint}
              </div>
            ) : (
              <>
                {canManageSubscription && pendingCheckoutPlanId ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F766E]/40 bg-[#ECFDF5] px-4 py-3 dark:border-teal-800 dark:bg-teal-950/40">
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                      <Crown className="h-4 w-4 shrink-0" />
                      <span>
                        {dict.portal.subscriptionPendingCardBanner}{' '}
                        <strong className="font-bold">
                          {dict.portal.premiumPlans[pendingCheckoutPlanId].title} ·{' '}
                          {(
                            PREMIUM_SUBSCRIPTION_PLANS.find((p) => p.id === pendingCheckoutPlanId)
                              ?.amountIqd ?? 25000
                          ).toLocaleString()}{' '}
                          {dict.portal.iqdLabel}
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('subscription');
                        setErrorMsg(null);
                        setSuccessMsg(null);
                      }}
                      className="min-h-[38px] rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                    >
                      {dict.portal.subscriptionReturnToPayBtn}
                    </button>
                  </div>
                ) : (
                  canManageSubscription && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14B8A6]/35 bg-[#ECFDF5]/70 px-4 py-3 dark:border-teal-900 dark:bg-teal-950/30">
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                        <Crown className="h-4 w-4 shrink-0" />
                        <span>{dict.portal.subscriptionTile}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('subscription');
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="min-h-[38px] rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                      >
                        {dict.portal.tabs.subscription}
                      </button>
                    </div>
                  )
                )}

                {/* Saved Cards Radio List */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.cardsTitle}
                  </h3>
                  {paymentMethods.length === 0 ? (
                    <p className="text-xs text-[#475569] dark:text-slate-400">
                      {dict.portal.noCards}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {paymentMethods.map((card) => {
                        const selected = selectedCardId === card.id;
                        const expiryText =
                          card.expiry_label ??
                          `${String(card.expiry_month).padStart(2, '0')}/${String(
                            card.expiry_year,
                          ).slice(-2)}`;
                        return (
                          <div
                            key={card.id}
                            onClick={() => setSelectedCardId(card.id)}
                            className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 text-xs transition-colors ${
                              selected
                                ? 'border-[#0F766E] bg-[#ECFDF5]/60 dark:border-[#14B8A6] dark:bg-teal-950/20'
                                : 'border-slate-200 bg-[#F8FAFC] dark:border-slate-800 dark:bg-slate-800/50'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="selected_card"
                                checked={selected}
                                onChange={() => setSelectedCardId(card.id)}
                                className="h-4 w-4 accent-[#0F766E]"
                              />
                              <CreditCard className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                              <div>
                                <div className="font-bold text-[#0F172A] dark:text-white">
                                  {card.label} •••• {card.last4}
                                </div>
                                <div className="font-data text-[#475569] dark:text-slate-400">
                                  {expiryText}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteCard(card.id);
                              }}
                              aria-label={dict.actions.cancel}
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add Encrypted Mastercard Form */}
                <form
                  onSubmit={handleAddCard}
                  className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                >
                  <h4 className="text-xs font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.addCardTitle}
                  </h4>
                  <input
                    type="text"
                    value={cardLabel}
                    onChange={(e) => setCardLabel(e.target.value)}
                    placeholder={dict.portal.cardBrand}
                    className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-xs text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder={dict.portal.cardNumber}
                    className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-xs text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={12}
                      required
                      value={expiryMonth}
                      onChange={(e) => setExpiryMonth(e.target.value)}
                      placeholder={dict.portal.expiryMonth}
                      className="font-data min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="number"
                      min={2025}
                      max={2045}
                      required
                      value={expiryYear}
                      onChange={(e) => setExpiryYear(e.target.value)}
                      placeholder={dict.portal.expiryYear}
                      className="font-data min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      placeholder={dict.portal.cvv}
                      className="font-data min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[46px] w-full rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]"
                  >
                    {dict.portal.saveCardBtn}
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* TAB 3: DOCTOR, PHARMACY & ADMIN SUBSCRIPTION MANAGEMENT */}
        {tab === 'subscription' && (
          <div className="mt-5 space-y-5">
            {!canManageSubscription || !activeTargetExists ? (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 text-center text-xs text-[#475569] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {dict.portal.subscriptionRoleOnlyHint}
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E] dark:text-[#14B8A6]">
                    <Crown className="h-4 w-4 shrink-0" />
                    <span>{dict.portal.subscriptionTabTitle}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] dark:text-slate-300">
                    {dict.portal.subscriptionTabSubtitle}
                  </p>
                </div>

                {/* Current Subscription Status & Expiry Summary Card */}
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                        {activeTargetType === 'doctor'
                          ? dict.portal.subscriptionDoctorProfile
                          : dict.portal.subscriptionPharmacyProfile}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
                        <span className="truncate">{activeTargetName}</span>
                        {activeTargetIsPremium && (
                          <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                        {activeTargetSubtitle}
                      </div>
                    </div>

                    <div
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold ${
                        activeTargetIsPremium
                          ? 'border border-[#14B8A6]/40 bg-[#ECFDF5] text-[#0F766E] dark:border-teal-800 dark:bg-teal-950/60 dark:text-[#14B8A6]'
                          : 'border border-slate-200 bg-[#FFFFFF] text-[#475569] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {activeTargetIsPremium
                        ? dict.portal.subscriptionActiveStatus
                        : dict.portal.subscriptionInactiveStatus}
                    </div>
                  </div>

                  {/* Admin Target Doctor / Pharmacy Switcher */}
                  {authUser?.role === 'admin' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] p-1 dark:border-slate-700 dark:bg-slate-900">
                        <button
                          type="button"
                          onClick={() => setSubTargetType('doctor')}
                          className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                            subTargetType === 'doctor'
                              ? 'bg-[#0F766E] text-white'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300'
                          }`}
                        >
                          {dict.portal.doctorTag}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubTargetType('pharmacy')}
                          className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                            subTargetType === 'pharmacy'
                              ? 'bg-[#0F766E] text-white'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300'
                          }`}
                        >
                          {dict.portal.pharmacyTag}
                        </button>
                      </div>

                      {subTargetType === 'doctor' ? (
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                            {dict.portal.doctorOption}
                          </label>
                          <select
                            aria-label={dict.portal.doctorOption}
                            value={String(activeDoctorNumericId)}
                            onChange={(e) => setSelectedDoctorId(Number(e.target.value) || 1)}
                            className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            {doctors.map((doc) => {
                              const numId = doctorNumericId(doc.id);
                              return (
                                <option key={doc.id} value={String(numId)}>
                                  {doc.name[lang]} · {doc.specialtyLabel[lang]}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                            {dict.portal.pharmacyOption}
                          </label>
                          <select
                            aria-label={dict.portal.pharmacyOption}
                            value={String(activePharmacyNumericId)}
                            onChange={(e) => setSelectedPharmacyId(Number(e.target.value) || 1)}
                            className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            {pharmacies.map((ph) => {
                              const numId = pharmacyNumericId(ph.id);
                              return (
                                <option key={ph.id} value={String(numId)}>
                                  {ph.name[lang]} · {ph.districtArea || ph.address[lang]}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Status / Active Tier / Expiry Details */}
                  <div className="grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-3 dark:border-slate-700/70">
                    <div>
                      <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400">
                        {dict.portal.subscriptionStatusLabel}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-[#0F172A] dark:text-white">
                        {activeTargetIsPremium
                          ? dict.portal.subscriptionActiveStatus
                          : dict.portal.subscriptionInactiveStatus}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400">
                        {dict.portal.subscriptionPlanLabel}
                      </div>
                      <div className="mt-0.5 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                        {activeTargetPlan
                          ? dict.portal.premiumPlans[activeTargetPlan].title
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400">
                        {dict.portal.subscriptionExpiryLabel}
                      </div>
                      <div className="font-data mt-0.5 text-xs font-bold tabular-nums text-[#0F172A] dark:text-white">
                        {activeTargetIsPremium
                          ? formatExpiryDate(activeTargetExpiresAt)
                          : dict.portal.subscriptionNoExpiry}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3 Subscription Tiers with Direct Upgrade Buttons */}
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.premiumSelectPlan}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {PREMIUM_SUBSCRIPTION_PLANS.map((plan) => {
                      const isInCheckout = pendingCheckoutPlanId === plan.id;
                      const isSelected = (pendingCheckoutPlanId ?? selectedPlanId) === plan.id;
                      const isCurrentPlan =
                        activeTargetIsPremium && activeTargetPlan === plan.id;
                      const copyPlan = dict.portal.premiumPlans[plan.id];
                      return (
                        <div
                          key={plan.id}
                          className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${
                            isSelected
                              ? 'border-[#0F766E] bg-[#ECFDF5]/50 ring-2 ring-[#0F766E]/20 dark:border-[#14B8A6] dark:bg-teal-950/30 dark:ring-[#14B8A6]/25'
                              : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0F172A] dark:text-white">
                                {copyPlan.title}
                              </span>
                              {isCurrentPlan && (
                                <span className="text-[11px] font-bold text-[#0F766E] dark:text-[#14B8A6]">
                                  {dict.portal.subscriptionCurrentTierTag}
                                </span>
                              )}
                            </div>
                            <div className="font-data mt-2 text-base font-bold tabular-nums text-[#0F766E] dark:text-[#14B8A6]">
                              {plan.amountIqd.toLocaleString()} {dict.portal.iqdLabel}
                            </div>
                            <div className="mt-1 text-[11px] font-medium text-[#475569] dark:text-slate-400">
                              {copyPlan.note}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPlanId(plan.id);
                              setPendingCheckoutPlanId(plan.id);
                              setErrorMsg(null);
                              setSuccessMsg(null);
                            }}
                            aria-pressed={isInCheckout}
                            className={`mt-3.5 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                              isInCheckout
                                ? 'bg-[#0F766E] text-white'
                                : 'border border-[#0F766E] bg-[#FFFFFF] text-[#0F766E] hover:bg-[#ECFDF5] dark:border-[#14B8A6] dark:bg-slate-900 dark:text-[#14B8A6] dark:hover:bg-teal-950/40'
                            }`}
                          >
                            {isInCheckout && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                            <span>
                              {activeTargetIsPremium
                                ? dict.portal.subscriptionTierExtendBtn
                                : dict.portal.subscriptionTierUpgradeBtn}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Flow Initiated by Plan Upgrade Button (Saved Cards from Cards Tab) */}
                {pendingCheckoutPlanId && (() => {
                  const checkoutPlan =
                    PREMIUM_SUBSCRIPTION_PLANS.find((p) => p.id === pendingCheckoutPlanId) ??
                    selectedPlan;
                  return (
                    <div className="space-y-4 rounded-2xl border border-[#0F766E]/40 bg-[#F8FAFC] p-4 sm:p-5 dark:border-teal-800 dark:bg-slate-800/60">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
                        <div>
                          <div className="text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                            {dict.portal.subscriptionCheckoutStepTitle}
                          </div>
                          <div className="font-data mt-0.5 text-xs font-semibold tabular-nums text-[#0F172A] dark:text-white">
                            {dict.portal.premiumPlans[checkoutPlan.id].title} ·{' '}
                            {checkoutPlan.amountIqd.toLocaleString()} {dict.portal.iqdLabel} ·{' '}
                            {activeTargetName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPendingCheckoutPlanId(null)}
                          className="min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#475569] hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          {dict.portal.subscriptionChangePlanBtn}
                        </button>
                      </div>

                      {paymentMethods.length === 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-700 dark:bg-slate-900">
                          <div className="flex items-center gap-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                            <CreditCard className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                            <span>{dict.portal.subscriptionNoCardTitle}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setTab('payments');
                              setErrorMsg(null);
                              setSuccessMsg(null);
                            }}
                            className="min-h-[42px] rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                          >
                            {dict.portal.subscriptionGoToCardsBtn}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                              {dict.portal.subscriptionPaymentCardLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setTab('payments');
                                setErrorMsg(null);
                                setSuccessMsg(null);
                              }}
                              className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
                            >
                              {dict.portal.subscriptionManageCardsLink}
                            </button>
                          </div>

                          <div className="space-y-2">
                            {paymentMethods.map((card) => {
                              const selected = selectedCardId === card.id;
                              const expiryText =
                                card.expiry_label ??
                                `${String(card.expiry_month).padStart(2, '0')}/${String(
                                  card.expiry_year,
                                ).slice(-2)}`;
                              return (
                                <label
                                  key={card.id}
                                  className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
                                    selected
                                      ? 'border-[#0F766E] bg-[#ECFDF5]/70 dark:border-[#14B8A6] dark:bg-teal-950/30'
                                      : 'border-slate-200 bg-[#FFFFFF] hover:border-[#14B8A6] dark:border-slate-700 dark:bg-slate-900'
                                  }`}
                                >
                                  <span className="flex items-center gap-3">
                                    <input
                                      type="radio"
                                      name="subscription_payment_card"
                                      checked={selected}
                                      onChange={() => setSelectedCardId(card.id)}
                                      className="h-4 w-4 accent-[#0F766E]"
                                    />
                                    <CreditCard className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                                    <span className="font-bold text-[#0F172A] dark:text-white">
                                      {card.label} •••• {card.last4}
                                    </span>
                                  </span>
                                  <span className="font-data text-[11px] font-medium tabular-nums text-[#475569] dark:text-slate-400">
                                    {expiryText}
                                    {card.is_default
                                      ? ` · ${dict.portal.subscriptionDefaultCardTag}`
                                      : ''}
                                  </span>
                                </label>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            disabled={busy || !selectedCardId}
                            onClick={() => void handleCheckoutPremium(checkoutPlan)}
                            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-50"
                          >
                            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                            <span>
                              {dict.portal.subscriptionConfirmPayBtn} (
                              {checkoutPlan.amountIqd.toLocaleString()} {dict.portal.iqdLabel})
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* TAB 3B: DOCTOR & PHARMACY OWNER ADVERTISING */}
        {tab === 'ads' && (
          <div className="mt-5 space-y-5">
            {!canPublishAds ? (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 text-center text-xs text-[#475569] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {dict.portal.partnerAdsRoleOnlyHint}
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E] dark:text-[#14B8A6]">
                    <Megaphone className="h-4 w-4 shrink-0" />
                    <span>{dict.portal.partnerAdsTitle}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] dark:text-slate-300">
                    {dict.portal.partnerAdsSubtitle}
                  </p>
                </div>

                <form
                  onSubmit={handleCreatePartnerBanner}
                  className="space-y-3.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                        {dict.portal.bannerSectionLabel}
                      </label>
                      <select
                        value={partnerSection}
                        onChange={(e) =>
                          setPartnerSection(
                            e.target.value as 'patient_home' | 'doctors_tab' | 'pharmacies_tab',
                          )
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs font-medium text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="patient_home">{dict.portal.sectionPatientHome}</option>
                        <option value="doctors_tab">{dict.portal.sectionDoctors}</option>
                        <option value="pharmacies_tab">{dict.portal.sectionPharmacies}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                        {dict.portal.sponsorNameLabel}
                      </label>
                      <input
                        type="text"
                        value={partnerSponsor}
                        onChange={(e) => setPartnerSponsor(e.target.value)}
                        placeholder={authUser?.full_name || dict.portal.sponsorNameLabel}
                        className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                      {dict.portal.bannerTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={partnerTitle}
                      onChange={(e) => setPartnerTitle(e.target.value)}
                      placeholder={dict.portal.bannerTitleLabel}
                      className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                      {dict.portal.adPresetImageLabel}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(
                        [
                          {
                            label: dict.portal.adPresetDoctor,
                            url: '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg',
                          },
                          {
                            label: dict.portal.adPresetPharmacy,
                            url: '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg',
                          },
                          {
                            label: dict.portal.adPresetClinic,
                            url: '/src/assets/images/sehati_clinic_hero_1795891085248.jpg',
                          },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setPartnerImage(preset.url)}
                          className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                            partnerImage === preset.url
                              ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/60 dark:text-[#14B8A6]'
                              : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={partnerImage}
                      onChange={(e) => setPartnerImage(e.target.value)}
                      placeholder={dict.portal.bannerImageLabel}
                      className="font-data min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Megaphone className="h-4 w-4" />
                    )}
                    <span>{dict.portal.createBannerBtn}</span>
                  </button>
                </form>

                {/* Partner's Published Ads List */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.partnerAdsListTitle}
                  </h4>
                  {partnerAds.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-xs text-[#475569] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                      {dict.portal.partnerAdsEmpty}
                    </div>
                  ) : (
                    partnerAds.map((ad) => {
                      const sectionLabel =
                        ad.section === 'patient_home'
                          ? dict.portal.sectionPatientHome
                          : ad.section === 'pharmacies_tab' || ad.section === 'pharmacies'
                            ? dict.portal.sectionPharmacies
                            : dict.portal.sectionDoctors;
                      return (
                        <div
                          key={ad.id}
                          className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                              <span className="text-[#0F766E] dark:text-[#14B8A6]">
                                {sectionLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  ad.isActive
                                    ? 'text-[#0F766E] dark:text-[#14B8A6]'
                                    : 'text-[#475569] dark:text-slate-400'
                                }
                              >
                                {ad.isActive
                                  ? dict.portal.adStatusActive
                                  : dict.portal.adStatusPaused}
                              </span>
                            </div>
                            <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                              {ad.titleAr}
                            </div>
                            <div className="text-xs text-[#475569] dark:text-slate-400">
                              {ad.sponsorName || authUser?.full_name}
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={ad.isActive}
                            aria-label={ad.titleAr}
                            onClick={() =>
                              void handleTogglePartnerBannerActive(ad.id, !ad.isActive)
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              ad.isActive
                                ? 'bg-[#14B8A6]'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                ad.isActive
                                  ? 'ltr:translate-x-6 rtl:-translate-x-6'
                                  : 'ltr:translate-x-1 rtl:-translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: ADMIN CONSOLE */}
        {tab === 'admin' && (
          <div className="mt-5 space-y-5">
            {authUser?.role === 'admin' && adminOverview ? (
              (() => {
                const managedEntities = [
                  ...adminOverview.doctors.map((d) => ({
                    key: `doc-${d.id}`,
                    kind: 'doctor' as const,
                    targetId: d.id,
                    accountId: d.account_id ?? `doc-${d.id}`,
                    name: d.name,
                    subtitle: d.subtitle ?? dict.portal.doctorTag,
                    isApproved: d.is_approved ?? true,
                    isPremium: d.is_premium,
                    isManualPharmacy: false,
                  })),
                  ...adminOverview.pharmacies.map((p) => ({
                    key: `ph-${p.id}`,
                    kind: 'pharmacy' as const,
                    targetId: p.id,
                    accountId: p.account_id ?? `ph-${p.id}`,
                    name: p.name,
                    subtitle: p.subtitle ?? dict.portal.pharmacyTag,
                    isApproved: p.is_approved ?? true,
                    isPremium: p.is_premium,
                    isManualPharmacy: Boolean(p.is_manual_pharmacy),
                  })),
                ];

                const premiumCount =
                  adminOverview.premium_subscriptions_count ?? adminOverview.summary.premium_count;
                const pendingCount =
                  adminOverview.summary.pending_count ??
                  managedEntities.filter((e) => !e.isApproved).length +
                    adminOverview.accounts.filter((a) => !a.is_approved).length;
                const totalRevenue =
                  adminOverview.premium_revenue_iqd ??
                  adminOverview.summary.revenue_iqd ??
                  premiumCount * 25000;

                return (
                  <div className="space-y-5">
                    {/* Owner Console Header & 2-Tab Bar */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                        {dict.portal.ownerTitle}
                      </h3>
                      <div className="grid grid-cols-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setAdminSubTab('accounts')}
                          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            adminSubTab === 'accounts'
                              ? 'bg-[#FFFFFF] text-[#0F766E] shadow-xs dark:bg-slate-900 dark:text-[#14B8A6]'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300'
                          }`}
                        >
                          {dict.portal.tabAccounts}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminSubTab('ads')}
                          className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            adminSubTab === 'ads'
                              ? 'bg-[#FFFFFF] text-[#0F766E] shadow-xs dark:bg-slate-900 dark:text-[#14B8A6]'
                              : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300'
                          }`}
                        >
                          {dict.portal.tabAds}
                        </button>
                      </div>
                    </div>

                    {adminSubTab === 'accounts' ? (
                      <div className="space-y-5">
                        {/* 3 Soft-Green KPI Cards */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <div className="rounded-xl bg-[#ECFDF5] p-3.5 dark:border dark:border-teal-900 dark:bg-teal-950/30">
                            <div className="text-[11px] font-medium text-[#0F766E] dark:text-teal-300">
                              {dict.portal.premiumSubsStat}
                            </div>
                            <div className="font-data mt-1.5 text-lg font-bold text-[#0F766E] dark:text-[#14B8A6]">
                              {premiumCount}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#ECFDF5] p-3.5 dark:border dark:border-teal-900 dark:bg-teal-950/30">
                            <div className="text-[11px] font-medium text-[#0F766E] dark:text-teal-300">
                              {dict.portal.pendingApprovalsStat}
                            </div>
                            <div className="font-data mt-1.5 text-lg font-bold text-[#0F766E] dark:text-[#14B8A6]">
                              {pendingCount}
                            </div>
                          </div>
                          <div className="rounded-xl bg-[#ECFDF5] p-3.5 dark:border dark:border-teal-900 dark:bg-teal-950/30">
                            <div className="text-[11px] font-medium text-[#0F766E] dark:text-teal-300">
                              {dict.portal.estRevenueStat}
                            </div>
                            <div className="font-data mt-1.5 text-lg font-bold text-[#0F766E] dark:text-[#14B8A6]">
                              {totalRevenue.toLocaleString()} {dict.portal.iqdLabel}
                            </div>
                          </div>
                        </div>

                        {/* Managed Doctors, Pharmacies & Manual Pins */}
                        <div className="space-y-3">
                          {managedEntities.map((item) => (
                            <div
                              key={item.key}
                              className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-slate-900"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                                    {item.kind === 'doctor' ? (
                                      <Stethoscope className="h-5 w-5" />
                                    ) : (
                                      <Store className="h-5 w-5" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
                                      <span className="truncate">{item.name}</span>
                                      {(item.kind === 'doctor' || item.kind === 'pharmacy') &&
                                        item.isPremium && (
                                          <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />
                                        )}
                                    </div>
                                    <div className="truncate text-xs text-[#475569] dark:text-slate-400">
                                      {item.subtitle}
                                    </div>
                                  </div>
                                </div>
                                <span className="shrink-0 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                                  {item.isManualPharmacy
                                    ? dict.portal.manualTag
                                    : item.kind === 'doctor'
                                      ? dict.portal.doctorTag
                                      : dict.portal.pharmacyTag}
                                </span>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                                {item.isApproved ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span>{dict.portal.approvedBadge}</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleToggleAccountApproval(item.accountId, true, true)
                                    }
                                    className="min-h-[38px] rounded-xl bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                                  >
                                    {dict.portal.approveBtn}
                                  </button>
                                )}

                                <div className="flex items-center gap-2.5">
                                  <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                                    {dict.portal.premium25kToggle}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={item.isPremium}
                                    aria-label={`${dict.portal.premium25kToggle} - ${item.name}`}
                                    onClick={() =>
                                      void handleToggleAdminPremium(
                                        item.kind,
                                        item.targetId,
                                        !item.isPremium,
                                      )
                                    }
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                      item.isPremium
                                        ? 'bg-[#14B8A6]'
                                        : 'bg-slate-300 dark:bg-slate-700'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                        item.isPremium
                                          ? 'ltr:translate-x-6 rtl:-translate-x-6'
                                          : 'ltr:translate-x-1 rtl:-translate-x-1'
                                      }`}
                                    />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Registered User Accounts Management */}
                        {adminOverview.accounts.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-bold text-[#0F172A] dark:text-white">
                              {dict.portal.accountsHeading}
                            </h4>
                            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                              {adminOverview.accounts.map((acc) => (
                                <div
                                  key={acc.account_id}
                                  className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                                >
                                  <div>
                                    <div className="font-semibold text-[#0F172A] dark:text-white">
                                      {acc.full_name} ({acc.role})
                                    </div>
                                    <div className="font-data text-[#475569] dark:text-slate-400">
                                      {acc.phone}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleToggleAccountApproval(
                                        acc.account_id,
                                        !acc.is_approved,
                                        acc.is_active,
                                      )
                                    }
                                    className={`min-h-[34px] rounded-lg px-3 py-1 font-semibold ${
                                      acc.is_approved
                                        ? 'bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950 dark:text-[#14B8A6]'
                                        : 'bg-slate-100 text-[#475569] dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {acc.is_approved
                                      ? dict.portal.approveToggle
                                      : dict.portal.suspendToggle}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {/* Add Top-Quarter Ad Banner Form */}
                        <form
                          onSubmit={handleCreateBanner}
                          className="space-y-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                            <Megaphone className="h-4 w-4 shrink-0" />
                            <span>{dict.portal.addBannerBtn}</span>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            <select
                              value={bannerSection}
                              onChange={(e) => setBannerSection(e.target.value)}
                              className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                              <option value="patient_home">{dict.portal.sectionPatientHome}</option>
                              <option value="doctors_tab">{dict.portal.sectionDoctors}</option>
                              <option value="pharmacies_tab">{dict.portal.sectionPharmacies}</option>
                            </select>
                            <input
                              type="text"
                              value={bannerSponsor}
                              onChange={(e) => setBannerSponsor(e.target.value)}
                              placeholder={dict.portal.sponsorNameLabel}
                              className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                          </div>
                          <input
                            type="text"
                            required
                            value={bannerTitle}
                            onChange={(e) => setBannerTitle(e.target.value)}
                            placeholder={dict.portal.bannerTitleLabel}
                            className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                          <div className="space-y-2">
                            <div className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                              {dict.portal.adPresetImageLabel}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {(
                                [
                                  {
                                    label: dict.portal.adPresetDoctor,
                                    url: '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg',
                                  },
                                  {
                                    label: dict.portal.adPresetPharmacy,
                                    url: '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg',
                                  },
                                  {
                                    label: dict.portal.adPresetClinic,
                                    url: '/src/assets/images/sehati_clinic_hero_1795891085248.jpg',
                                  },
                                ] as const
                              ).map((preset) => (
                                <button
                                  key={preset.url}
                                  type="button"
                                  onClick={() => setBannerImage(preset.url)}
                                  className={`min-h-[34px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                                    bannerImage === preset.url
                                      ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/60 dark:text-[#14B8A6]'
                                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              value={bannerImage}
                              onChange={(e) => setBannerImage(e.target.value)}
                              placeholder={dict.portal.bannerImageLabel}
                              className="font-data min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={busy}
                            className="min-h-[46px] w-full rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
                          >
                            {dict.portal.createBannerBtn}
                          </button>
                        </form>

                        {/* Managed Top Ad Banners List */}
                        <div className="space-y-3">
                          {adminOverview.ad_banners.map((ad) => {
                            const isPharmacySection =
                              ad.section === 'pharmacies_tab' || ad.section === 'pharmacies';
                            const isPatientHomeSection = ad.section === 'patient_home';
                            return (
                              <div
                                key={ad.id}
                                className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-800 dark:bg-slate-900"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                                    {isPatientHomeSection
                                      ? dict.portal.sectionPatientHome
                                      : isPharmacySection
                                        ? dict.portal.sectionPharmacies
                                        : dict.portal.sectionDoctors}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={ad.isActive}
                                    aria-label={ad.titleAr}
                                    onClick={() =>
                                      void handleToggleBannerActive(ad.id, !ad.isActive)
                                    }
                                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                      ad.isActive
                                        ? 'bg-[#14B8A6]'
                                        : 'bg-slate-300 dark:bg-slate-700'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                        ad.isActive
                                          ? 'ltr:translate-x-6 rtl:-translate-x-6'
                                          : 'ltr:translate-x-1 rtl:-translate-x-1'
                                      }`}
                                    />
                                  </button>
                                </div>
                                <div className="mt-2.5 text-sm font-bold text-[#0F172A] dark:text-white">
                                  {ad.titleAr}
                                </div>
                                <div className="mt-1 text-xs text-[#475569] dark:text-slate-400">
                                  {ad.sponsorName || dict.brand}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : adminStatus && !adminStatus.admin_claimed && !adminStatus.env_admin_configured ? (
              <form
                onSubmit={handleBootstrapAdmin}
                className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white">
                  <Shield className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>{dict.portal.adminSetupTitle}</span>
                </div>
                <p className="text-xs text-[#475569] dark:text-slate-400">
                  {dict.portal.adminSetupDesc}
                </p>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  placeholder={dict.portal.phoneLabel}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder={dict.portal.passwordLabel}
                  className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0D655E]"
                >
                  {dict.portal.claimAdminBtn}
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 text-center text-xs text-[#475569] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
                {dict.portal.adminLoginHint}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
