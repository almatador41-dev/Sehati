import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { TopNav } from './components/TopNav';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { HomeView } from './components/HomeView';
import { AppointmentsView } from './components/AppointmentsView';
import { PharmaciesView } from './components/PharmaciesView';
import { HealthRecordsView } from './components/HealthRecordsView';
import { BookAppointmentModal } from './components/BookAppointmentModal';
import { CheckInPassModal } from './components/CheckInPassModal';
import { ReminderDrawer } from './components/ReminderDrawer';
import { AccountHubModal } from './components/AccountHubModal';
import { FirstRunPortal } from './components/FirstRunPortal';
import { PartnerWorkspacePanel } from './components/PartnerWorkspacePanel';
import { OfflineIndicator } from './components/OfflineIndicator';
import doctorTariqImg from './assets/images/doctor_tariq_cardiology_1795891085693.jpg';
import {
  CITY_PRESETS,
  DOCTORS,
  INITIAL_APPOINTMENTS,
  INITIAL_PATIENT,
  INITIAL_PRESCRIPTIONS,
  INITIAL_VITALS,
  LAB_RESULTS,
  PHARMACIES,
  VACCINES,
  doctorNumericId,
  pharmacyNumericId,
} from './data/seedData';
import { t } from './data/i18n';
import type {
  Appointment,
  Doctor,
  GeoCoordinates,
  Language,
  Pharmacy,
  Prescription,
  SpecialtyId,
  TabId,
  VisitType,
  VitalReading,
} from './types/sehati';
import { loadStored, saveStored } from './utils/storage';
import { extractPassCode, type CheckInScanResult } from './utils/qrPass';
import {
  SecureSessionStore,
  SehatiApiService,
  SehatiNotificationService,
} from './services/sehatiServices';
import type { AuthUserProfile, SavedPaymentMethod } from './services/sehatiApi';

export default function App() {
  const [lang, setLang] = useState<Language>(() =>
    loadStored<Language>(
      'sehati_preferred_language',
      loadStored<Language>('sehati_lang', 'ar'),
    ),
  );
  const [darkMode, setDarkMode] = useState<boolean>(() =>
    loadStored<boolean>('sehati_dark', false),
  );
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [appointmentsViewMode, setAppointmentsViewMode] = useState<'patient' | 'staff'>('patient');
  const [maskIds, setMaskIds] = useState<boolean>(() =>
    loadStored<boolean>('sehati_mask_ids', true),
  );
  const [vaultLocked, setVaultLocked] = useState<boolean>(false);

  // In-memory authenticated session (token held strictly in JS memory)
  const [authToken, setAuthToken] = useState<string | null>(() =>
    SecureSessionStore.readToken(),
  );
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<SavedPaymentMethod[]>([]);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountModalConfig, setAccountModalConfig] = useState<{
    tab: 'auth' | 'payments' | 'subscription' | 'ads' | 'admin';
    targetType: 'doctor' | 'pharmacy';
    targetId: number;
  }>({ tab: 'auth', targetType: 'pharmacy', targetId: 1 });

  const [appointments, setAppointments] = useState<Appointment[]>(() =>
    loadStored<Appointment[]>('sehati_appointments', INITIAL_APPOINTMENTS),
  );
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>(PHARMACIES);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>(() =>
    loadStored<Prescription[]>('sehati_prescriptions', INITIAL_PRESCRIPTIONS),
  );
  const [vitals, setVitals] = useState<VitalReading[]>(() =>
    loadStored<VitalReading[]>('sehati_vitals', INITIAL_VITALS),
  );
  const [coords, setCoords] = useState<GeoCoordinates>(() =>
    loadStored<GeoCoordinates>('sehati_coords', CITY_PRESETS[0]),
  );

  // Modals & transient feedback
  const [bookingContext, setBookingContext] = useState<{
    doctor: Doctor;
    slot?: string;
    editing?: Appointment | null;
  } | null>(null);
  const [passAppointment, setPassAppointment] = useState<Appointment | null>(null);
  const [showReminders, setShowReminders] = useState(false);
  const [preselectedRxId, setPreselectedRxId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [doctorSearchIntent, setDoctorSearchIntent] = useState<{
    query: string;
    specialty: SpecialtyId;
    key: number;
  }>({ query: '', specialty: 'all', key: 0 });
  const [liveDoctors, setLiveDoctors] = useState<Doctor[]>(DOCTORS);
  const [doctorsRefreshKey, setDoctorsRefreshKey] = useState(0);
  const [bannersRefreshKey, setBannersRefreshKey] = useState(0);
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() =>
    Boolean(SecureSessionStore.readToken()),
  );
  const [forceRolePortal, setForceRolePortal] = useState<boolean>(false);

  const dict = t(lang);

  // Sync live doctor & pharmacy registrations, premium status & distance from backend
  useEffect(() => {
    let cancelled = false;
    const api = new SehatiApiService();
    api
      .searchDoctors({
        lang,
        lat: coords.lat,
        lng: coords.lng,
        radiusKm: 1000,
        prioritizePremium: true,
      })
      .then((serverRows) => {
        if (cancelled || serverRows.length === 0) return;
        const bySlug = new Map(serverRows.map((row) => [String(row.slug ?? ''), row]));
        const asLocalized = (raw: unknown, fallback: string) => {
          if (raw && typeof raw === 'object') {
            const obj = raw as Record<string, unknown>;
            const ar = typeof obj.ar === 'string' ? obj.ar : fallback;
            const ku = typeof obj.ku === 'string' ? obj.ku : ar;
            const en = typeof obj.en === 'string' ? obj.en : ar;
            return { ar, ku, en };
          }
          return { ar: fallback, ku: fallback, en: fallback };
        };

        const seedSlugs = new Set(DOCTORS.map((d) => d.id));

        const updatedSeedDocs: Doctor[] = DOCTORS.map((doc) => {
          const srv = bySlug.get(doc.id);
          if (!srv) return doc;
          return {
            ...doc,
            isPremium: typeof srv.is_premium === 'boolean' ? srv.is_premium : doc.isPremium,
            premiumPlan:
              srv.premium_plan === '1_month' ||
              srv.premium_plan === '3_months' ||
              srv.premium_plan === '1_year'
                ? srv.premium_plan
                : srv.is_premium
                  ? (doc.premiumPlan ?? '1_month')
                  : null,
            premiumExpiresAt:
              typeof srv.premium_expires_at === 'string' ? srv.premium_expires_at : null,
            distanceKm: typeof srv.distance_km === 'number' ? srv.distance_km : doc.distanceKm,
          };
        });

        const customDocs: Doctor[] = serverRows
          .filter((srv) => typeof srv.slug === 'string' && srv.slug && !seedSlugs.has(srv.slug))
          .map((srv) => {
            const rawSpec = typeof srv.specialty_id === 'string' ? srv.specialty_id : 'internal';
            const specId = (rawSpec === 'all' ? 'internal' : rawSpec) as Exclude<SpecialtyId, 'all'>;
            const fallbackSpec =
              dict.appointments.specialties[specId] ??
              (typeof srv.specialty === 'string' ? srv.specialty : 'General');
            const docNameStr = typeof srv.name === 'string' ? srv.name : 'Doctor';
            const clinicStr = typeof srv.clinic === 'string' ? srv.clinic : '';
            const ageVal = typeof srv.age === 'number' ? srv.age : 34;
            const feeIqdVal = typeof srv.fee_iqd === 'number' ? srv.fee_iqd : 25000;
            const slots = Array.isArray(srv.available_slots)
              ? srv.available_slots.filter((s): s is string => typeof s === 'string')
              : [];
            const monogram =
              docNameStr
                .replace(/^د\.\s*|^Dr\.\s*/i, '')
                .trim()
                .slice(0, 2) || 'DR';
            return {
              id: typeof srv.slug === 'string' && srv.slug ? srv.slug : `doc-${String(srv.id)}`,
              name: asLocalized(srv.name_i18n, docNameStr),
              specialty: specId,
              specialtyLabel: asLocalized(srv.specialty_i18n, fallbackSpec),
              clinic: asLocalized(srv.clinic_i18n, clinicStr),
              rating: typeof srv.rating === 'number' ? srv.rating : 4.8,
              reviewCount: 1,
              experienceYears: Math.max(1, ageVal - 26),
              distanceKm: typeof srv.distance_km === 'number' ? srv.distance_km : 1.0,
              feeSar: Math.round(feeIqdVal / 100),
              feeIqd: feeIqdVal,
              monogram,
              languages: { ar: 'العربية', ku: 'کوردی', en: 'Arabic / English' },
              supportsTelehealth: true,
              availableSlots: slots.length ? slots : ['04:00 PM', '05:30 PM', '07:00 PM'],
              imageUrl: doctorTariqImg,
              isPremium: Boolean(srv.is_premium),
              premiumPlan:
                srv.premium_plan === '1_month' ||
                srv.premium_plan === '3_months' ||
                srv.premium_plan === '1_year'
                  ? srv.premium_plan
                  : srv.is_premium
                    ? '1_month'
                    : null,
              premiumExpiresAt:
                typeof srv.premium_expires_at === 'string' ? srv.premium_expires_at : null,
              age: typeof srv.age === 'number' ? srv.age : undefined,
              personalPhone: typeof srv.personal_phone === 'string' ? srv.personal_phone : undefined,
              clinicPhone: typeof srv.clinic_phone === 'string' ? srv.clinic_phone : undefined,
              licenseImageUrl:
                typeof srv.license_image_url === 'string' ? srv.license_image_url : undefined,
              lat: typeof srv.lat === 'number' ? srv.lat : coords.lat,
              lng: typeof srv.lng === 'number' ? srv.lng : coords.lng,
            };
          });

        const merged = [...customDocs, ...updatedSeedDocs].sort((a, b) => {
          if (Boolean(a.isPremium) !== Boolean(b.isPremium)) {
            return a.isPremium ? -1 : 1;
          }
          return (a.distanceKm ?? 99) - (b.distanceKm ?? 99);
        });
        setLiveDoctors(merged);
      })
      .catch(() => {});

    api
      .searchPharmacies({
        lang,
        lat: coords.lat,
        lng: coords.lng,
        radiusKm: 1000,
        prioritizePremium: true,
      })
      .then((serverRows) => {
        if (cancelled || serverRows.length === 0) return;
        const asLocalized = (raw: unknown, fallback: string) => {
          if (raw && typeof raw === 'object') {
            const obj = raw as Record<string, unknown>;
            const ar = typeof obj.ar === 'string' ? obj.ar : fallback;
            const ku = typeof obj.ku === 'string' ? obj.ku : ar;
            const en = typeof obj.en === 'string' ? obj.en : ar;
            return { ar, ku, en };
          }
          return { ar: fallback, ku: fallback, en: fallback };
        };
        const bySlug = new Map(serverRows.map((row) => [String(row.slug ?? ''), row]));
        const seedSlugs = new Set(PHARMACIES.map((p) => p.id));

        const updatedSeedPharmacies: Pharmacy[] = PHARMACIES.map((ph) => {
          const srv = bySlug.get(ph.id);
          if (!srv) return ph;
          const isPrem = Boolean(srv.is_premium ?? srv.active_premium);
          return {
            ...ph,
            isFeatured: isPrem,
            isPremium: isPrem,
            premiumPlan:
              srv.premium_plan === '1_month' ||
              srv.premium_plan === '3_months' ||
              srv.premium_plan === '1_year'
                ? srv.premium_plan
                : isPrem
                  ? (ph.premiumPlan ?? '1_month')
                  : null,
            premiumExpiresAt:
              typeof srv.premium_expires_at === 'string' ? srv.premium_expires_at : null,
            lat: typeof srv.latitude === 'number' ? srv.latitude : ph.lat,
            lng: typeof srv.longitude === 'number' ? srv.longitude : ph.lng,
            distanceKm: typeof srv.distance_km === 'number' ? srv.distance_km : ph.distanceKm,
            ownerName: typeof srv.owner_name === 'string' ? srv.owner_name : ph.ownerName,
            ownerPhone: typeof srv.owner_phone === 'string' ? srv.owner_phone : ph.ownerPhone,
            licenseImageUrl:
              typeof srv.license_image_url === 'string'
                ? srv.license_image_url
                : ph.licenseImageUrl,
          };
        });

        const customPharmacies: Pharmacy[] = serverRows
          .filter((srv) => typeof srv.slug === 'string' && srv.slug && !seedSlugs.has(srv.slug))
          .map((srv) => {
            const isPrem = Boolean(srv.is_premium ?? srv.active_premium);
            const open24 = Boolean(srv.is_24_hours);
            const phName = typeof srv.name === 'string' ? srv.name : 'Pharmacy';
            const phAddress = typeof srv.address === 'string' ? srv.address : '';
            return {
              id: typeof srv.slug === 'string' && srv.slug ? srv.slug : `ph-${String(srv.id)}`,
              name: asLocalized(srv.name_i18n, phName),
              address: asLocalized(srv.address_i18n, phAddress),
              districtArea: typeof srv.district_area === 'string' ? srv.district_area : undefined,
              phone: typeof srv.phone === 'string' && srv.phone ? srv.phone : '+964 770 000 0000',
              open24Hours: open24,
              hoursLabel: open24
                ? { ar: 'مفتوحة 24 ساعة', ku: 'کراوەیە ٢٤ کاتژمێر', en: 'Open 24 Hours' }
                : { ar: '09:00 ص – 11:00 م', ku: '٠٩:٠٠ – ٢٣:٠٠', en: '09:00 AM – 11:00 PM' },
              hasDelivery: typeof srv.has_delivery === 'boolean' ? srv.has_delivery : true,
              acceptsInsurance:
                typeof srv.accepts_insurance === 'boolean' ? srv.accepts_insurance : false,
              isFeatured: isPrem,
              isPremium: isPrem,
              premiumPlan:
                srv.premium_plan === '1_month' ||
                srv.premium_plan === '3_months' ||
                srv.premium_plan === '1_year'
                  ? srv.premium_plan
                  : isPrem
                    ? '1_month'
                    : null,
              premiumExpiresAt:
                typeof srv.premium_expires_at === 'string' ? srv.premium_expires_at : null,
              ownerName: typeof srv.owner_name === 'string' ? srv.owner_name : undefined,
              ownerPhone: typeof srv.owner_phone === 'string' ? srv.owner_phone : undefined,
              licenseImageUrl:
                typeof srv.license_image_url === 'string' ? srv.license_image_url : undefined,
              lat: typeof srv.latitude === 'number' ? srv.latitude : coords.lat,
              lng: typeof srv.longitude === 'number' ? srv.longitude : coords.lng,
              latOffset:
                typeof srv.latitude === 'number' ? srv.latitude - coords.lat : 0.005,
              lngOffset:
                typeof srv.longitude === 'number' ? srv.longitude - coords.lng : 0.005,
              distanceKm: typeof srv.distance_km === 'number' ? srv.distance_km : 0.8,
              inStockCount: 3,
              rating: typeof srv.rating === 'number' ? srv.rating : 4.9,
            };
          });

        setPharmacies((prev) => {
          const serverSlugs = new Set(serverRows.map((r) => String(r.slug ?? '')));
          const localOnly = prev.filter(
            (p) => !seedSlugs.has(p.id) && !serverSlugs.has(p.id),
          );
          return [...customPharmacies, ...localOnly, ...updatedSeedPharmacies];
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [lang, coords.lat, coords.lng, doctorsRefreshKey, dict.appointments.specialties]);

  // Sync document dir, lang, title, and server preferred language
  useEffect(() => {
    const isRtl = lang === 'ar' || lang === 'ku';
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.title =
      lang === 'ar'
        ? 'صحتي • Sehati'
        : lang === 'ku'
          ? 'تەندروستیم • Sehati'
          : 'Sehati • صحتي';
    saveStored('sehati_lang', lang);
    saveStored('sehati_preferred_language', lang);
    if (authToken) {
      void new SehatiApiService({ authToken })
        .updatePreferredLanguage({ preferredLanguage: lang })
        .catch(() => {});
    }
  }, [lang, authToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    saveStored('sehati_dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    saveStored('sehati_mask_ids', maskIds);
  }, [maskIds]);

  useEffect(() => {
    saveStored('sehati_appointments', appointments);
  }, [appointments]);

  useEffect(() => {
    saveStored('sehati_prescriptions', prescriptions);
  }, [prescriptions]);

  useEffect(() => {
    saveStored('sehati_vitals', vitals);
  }, [vitals]);

  useEffect(() => {
    saveStored('sehati_coords', coords);
  }, [coords]);

  const refreshPaymentMethods = async (tokenOverride?: string | null) => {
    const activeTok = tokenOverride ?? authToken;
    if (!activeTok) {
      setPaymentMethods([]);
      return;
    }
    try {
      const cards = await new SehatiApiService({ authToken: activeTok }).getPaymentMethods({ lang });
      setPaymentMethods(cards);
    } catch {
      setPaymentMethods([]);
    }
  };

  // Hydrate /users/me, payment methods, and server appointments when session token exists
  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    const api = new SehatiApiService({ authToken });

    if (!authUser) {
      api
        .getMe(lang)
        .then((u) => {
          if (cancelled) return;
          setAuthUser(u);
          void refreshPaymentMethods(authToken);
        })
        .catch(() => {
          if (cancelled) return;
          SecureSessionStore.clearToken();
          setAuthToken(null);
          setAuthUser(null);
          setOnboardingDone(false);
        });
    }

    api
      .getAppointments({ lang, scope: 'mine' })
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const asLoc = (raw: unknown, fallback: string) => {
          if (raw && typeof raw === 'object') {
            const o = raw as Record<string, unknown>;
            const ar = typeof o.ar === 'string' ? o.ar : fallback;
            return {
              ar,
              ku: typeof o.ku === 'string' ? o.ku : ar,
              en: typeof o.en === 'string' ? o.en : ar,
            };
          }
          return { ar: fallback, ku: fallback, en: fallback };
        };
        const mapped: Appointment[] = rows.map((r) => {
          const idNum = typeof r.id === 'number' ? r.id : Number(r.id);
          const rawStatus = typeof r.status === 'string' ? r.status : 'confirmed';
          const status: Appointment['status'] =
            rawStatus === 'completed'
              ? 'completed'
              : rawStatus === 'cancelled'
                ? 'cancelled'
                : 'upcoming';
          return {
            id: `apt-${Number.isFinite(idNum) ? idNum : Date.now()}`,
            doctorId: typeof r.doctor_slug === 'string' ? r.doctor_slug : `doc-${String(r.doctor_id ?? 1)}`,
            doctorName: asLoc(r.doctor_name_i18n, 'Doctor'),
            specialtyLabel: asLoc(r.specialty_i18n, dict.appointments.specialties.internal),
            clinic: asLoc(r.clinic_i18n, ''),
            date: typeof r.appointment_date === 'string' ? r.appointment_date : '2026-12-02',
            time:
              typeof r.confirmed_time === 'string' && r.confirmed_time
                ? r.confirmed_time
                : String(r.preferred_window ?? '16:00-18:00'),
            visitType: 'in_person',
            status,
            reason: typeof r.patient_notes === 'string' ? r.patient_notes : '',
            reminderEnabled: true,
            passCode: typeof r.pass_code === 'string' ? r.pass_code : `SH-${idNum}`,
          };
        });
        setAppointments((prev) => {
          const existingCodes = new Set(mapped.map((m) => m.passCode.toUpperCase()));
          const existingIds = new Set(mapped.map((m) => m.id));
          const remaining = prev.filter(
            (p) => !existingIds.has(p.id) && !existingCodes.has(p.passCode.toUpperCase()),
          );
          return [...mapped, ...remaining];
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authToken]);

  // Escape key closes open dialogs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBookingContext(null);
        setPassAppointment(null);
        setShowReminders(false);
        setShowAccountModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const handleSessionAuthenticated = (token: string, user: AuthUserProfile) => {
    SecureSessionStore.saveToken(token);
    setAuthToken(token);
    setAuthUser(user);
    setOnboardingDone(true);
    setForceRolePortal(false);
    void refreshPaymentMethods(token);
    setDoctorsRefreshKey((n) => n + 1);

    if (user.role === 'doctor') {
      setActiveTab('appointments');
      setAppointmentsViewMode('staff');
    } else if (user.role === 'pharmacy') {
      setActiveTab('pharmacies');
      setAppointmentsViewMode('patient');
    } else {
      setActiveTab('home');
      setAppointmentsViewMode('patient');
    }
  };

  const handleConfirmBooking = async (payload: {
    doctor: Doctor;
    date: string;
    time: string;
    visitType: VisitType;
    reason: string;
    reminderEnabled: boolean;
    paymentMethod: 'mastercard_online' | 'pay_on_arrival';
    paymentMethodId?: string;
    editingId?: string;
  }) => {
    if (payload.editingId) {
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === payload.editingId
            ? {
                ...a,
                date: payload.date,
                time: payload.time,
                visitType: payload.visitType,
                reason: payload.reason,
                reminderEnabled: payload.reminderEnabled,
              }
            : a,
        ),
      );
      if (authToken) {
        const numericId = Number(payload.editingId.replace(/\D+/g, '')) || 1001;
        await new SehatiApiService({ authToken })
          .confirmAppointmentTime({
            lang,
            appointmentId: numericId,
            confirmedTime: payload.time,
            status: 'confirmed',
          })
          .catch(() => {});
      }
      showToast(dict.appointments.rescheduleSuccess);
    } else {
      const codeSuffix = Math.random().toString(36).slice(2, 4).toUpperCase();
      const numSuffix = Math.floor(1000 + Math.random() * 8999);
      let finalId = `apt-${Date.now()}`;
      let finalPassCode = `SH-${numSuffix}-${codeSuffix}`;

      if (authToken) {
        const srv = await new SehatiApiService({ authToken }).createAppointment({
          lang,
          doctorId: doctorNumericId(payload.doctor.id),
          appointmentDate: payload.date,
          preferredWindow: payload.time,
          paymentMethod: payload.paymentMethod,
          paymentMethodId: payload.paymentMethodId,
          patientNotes: payload.reason || undefined,
        });
        if (typeof srv.id === 'number') {
          finalId = `apt-${srv.id}`;
        }
        if (typeof srv.pass_code === 'string' && srv.pass_code.trim()) {
          finalPassCode = srv.pass_code.trim();
        }
      }

      const created: Appointment = {
        id: finalId,
        doctorId: payload.doctor.id,
        doctorName: payload.doctor.name,
        specialtyLabel: payload.doctor.specialtyLabel,
        clinic: payload.doctor.clinic,
        date: payload.date,
        time: payload.time,
        visitType: payload.visitType,
        status: 'upcoming',
        reason: payload.reason,
        reminderEnabled: payload.reminderEnabled,
        passCode: finalPassCode,
      };
      setAppointments((prev) => [created, ...prev]);
      showToast(dict.portal.bookingSuccessMsg);
    }
    setBookingContext(null);
  };

  const handleCancelAppointment = (aptId: string) => {
    const target = appointments.find((a) => a.id === aptId);
    setAppointments((prev) =>
      prev.map((a) => (a.id === aptId ? { ...a, status: 'cancelled' } : a)),
    );
    if (authToken && target) {
      const numericId = Number(aptId.replace(/\D+/g, ''));
      if (Number.isInteger(numericId) && numericId > 0) {
        void new SehatiApiService({ authToken })
          .confirmAppointmentTime({
            lang,
            appointmentId: numericId,
            confirmedTime: target.time,
            status: 'cancelled',
          })
          .catch(() => {});
      }
    }
    showToast(dict.appointments.cancelledSuccess);
  };

  const handleCheckInPassCode = (rawCode: string): CheckInScanResult => {
    const cleanCode = extractPassCode(rawCode);
    if (!cleanCode) {
      return { outcome: 'not_found', passCode: '' };
    }

    const matched = appointments.find(
      (a) =>
        a.passCode.toUpperCase() === cleanCode ||
        a.id.toUpperCase() === cleanCode,
    );

    if (!matched) {
      return { outcome: 'not_found', passCode: cleanCode };
    }

    const activePatientName =
      authUser?.role === 'patient' ? authUser.full_name : INITIAL_PATIENT.fullName[lang];

    if (matched.status === 'cancelled') {
      return {
        outcome: 'cancelled',
        passCode: matched.passCode,
        patientName: activePatientName,
        doctorName: matched.doctorName[lang],
        clinicName: matched.clinic[lang],
        date: matched.date,
        time: matched.time,
      };
    }

    if (matched.status === 'completed') {
      return {
        outcome: 'already_completed',
        passCode: matched.passCode,
        patientName: activePatientName,
        doctorName: matched.doctorName[lang],
        clinicName: matched.clinic[lang],
        date: matched.date,
        time: matched.time,
      };
    }

    setAppointments((prev) =>
      prev.map((a) => (a.id === matched.id ? { ...a, status: 'completed' } : a)),
    );

    if (authToken) {
      void new SehatiApiService({ authToken })
        .checkInByPassCode({ lang, passCode: matched.passCode })
        .catch(() => {});
    }

    showToast(`${dict.clinicConsole.scannerStatusCompletedNow} (${matched.passCode})`);

    return {
      outcome: 'completed_now',
      passCode: matched.passCode,
      patientName: activePatientName,
      doctorName: matched.doctorName[lang],
      clinicName: matched.clinic[lang],
      date: matched.date,
      time: matched.time,
    };
  };

  const handleToggleAptReminder = (aptId: string) => {
    setAppointments((prev) =>
      prev.map((a, idx) => {
        if (a.id !== aptId) return a;
        const nextEnabled = !a.reminderEnabled;
        if (nextEnabled) {
          void SehatiNotificationService.showImmediateReminder({
            id: 200 + idx,
            title: a.doctorName[lang],
            body: `${a.date} · ${a.time}`,
          });
        } else {
          SehatiNotificationService.cancelReminder(200 + idx);
        }
        return { ...a, reminderEnabled: nextEnabled };
      }),
    );
  };

  const handleToggleTakenToday = (rxId: string) => {
    setPrescriptions((prev) =>
      prev.map((p) => (p.id === rxId ? { ...p, takenToday: !p.takenToday } : p)),
    );
  };

  const handleToggleRxReminder = (rxId: string) => {
    setPrescriptions((prev) =>
      prev.map((p, idx) => {
        if (p.id !== rxId) return p;
        const nextEnabled = !p.reminderEnabled;
        if (nextEnabled) {
          void SehatiNotificationService.showImmediateReminder({
            id: 500 + idx,
            title: p.medicationName[lang],
            body: `${p.scheduleTime} — ${p.frequency[lang]}`,
          });
          if (authToken) {
            void new SehatiApiService({ authToken })
              .createMedicationReminder({
                lang,
                medicineName: p.medicationName[lang],
                dosageNote: p.frequency[lang],
                timesOfDay: [p.scheduleTime],
              })
              .catch(() => {});
          }
        } else {
          SehatiNotificationService.cancelReminder(500 + idx);
        }
        return { ...p, reminderEnabled: nextEnabled };
      }),
    );
  };

  const handleAddVital = (reading: Omit<VitalReading, 'id' | 'recordedAt'>) => {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0',
    )}-${String(now.getDate()).padStart(2, '0')} ${String(
      now.getHours(),
    ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const next: VitalReading = {
      id: `vit-${Date.now()}`,
      recordedAt: stamp,
      ...reading,
    };
    setVitals((prev) => [next, ...prev]);

    if (authToken && authUser) {
      void new SehatiApiService({ authToken })
        .createMedicalRecord({
          lang,
          patientId: authUser.id,
          recordType: 'vitals',
          title: `${reading.systolic}/${reading.diastolic} mmHg · ${reading.glucoseMgDl} mg/dL`,
          details: `HR ${reading.heartRate} bpm · ${reading.weightKg} kg`,
          recordDate: stamp.slice(0, 10),
        })
        .catch(() => {});
    }
  };

  const handleOrderRefill = (
    pharmacy: Pharmacy,
    rxId: string,
    _mode: 'delivery' | 'pickup',
  ) => {
    setPrescriptions((prev) =>
      prev.map((p) =>
        p.id === rxId
          ? {
              ...p,
              refillsRemaining: Math.max(0, p.refillsRemaining - 1),
              lastOrderedPharmacy: pharmacy.name,
            }
          : p,
      ),
    );
  };

  const handleAddManualPharmacy = async (payload: {
    name: string;
    address: string;
    districtArea: string;
    latitude: number;
    longitude: number;
    is24Hours: boolean;
  }) => {
    let createdId = `ph-${Date.now()}`;
    if (authToken) {
      const apiRes = await new SehatiApiService({ authToken }).addManualPharmacy({
        lang,
        ...payload,
      });
      if (typeof apiRes.id === 'number') {
        createdId = `ph-${apiRes.id}`;
      }
    }
    const newPh: Pharmacy = {
      id: createdId,
      name: { ar: payload.name, ku: payload.name, en: payload.name },
      address: { ar: payload.address, ku: payload.address, en: payload.address },
      districtArea: payload.districtArea,
      isPendingApproval: true,
      phone: '+964 770 000 0000',
      open24Hours: payload.is24Hours,
      hoursLabel: payload.is24Hours
        ? { ar: 'مفتوحة 24 ساعة', ku: 'کراوەیە ٢٤ کاتژمێر', en: 'Open 24 Hours' }
        : { ar: '09:00 ص – 11:00 م', ku: '٠٩:٠٠ – ٢٣:٠٠', en: '09:00 AM – 11:00 PM' },
      hasDelivery: true,
      acceptsInsurance: false,
      lat: payload.latitude,
      lng: payload.longitude,
      latOffset: payload.latitude - coords.lat,
      lngOffset: payload.longitude - coords.lng,
      inStockCount: 3,
      rating: 4.8,
    };
    setPharmacies((prev) => [newPh, ...prev]);
    showToast(dict.portal.manualAddedMsg);
  };

  const activeReminderCount =
    appointments.filter((a) => a.status === 'upcoming' && a.reminderEnabled).length +
    prescriptions.filter((p) => p.reminderEnabled).length;

  const matchedPartnerDoctor =
    authUser?.role === 'doctor'
      ? liveDoctors.find(
          (d) =>
            (authUser.doctor_id && doctorNumericId(d.id) === authUser.doctor_id) ||
            d.name.ar.trim().toLowerCase() === authUser.full_name.trim().toLowerCase() ||
            d.name.en.trim().toLowerCase() === authUser.full_name.trim().toLowerCase(),
        )
      : undefined;

  const matchedPartnerPharmacy =
    authUser?.role === 'pharmacy'
      ? pharmacies.find(
          (p) =>
            (authUser.pharmacy_id && pharmacyNumericId(p.id) === authUser.pharmacy_id) ||
            p.name.ar.trim().toLowerCase() === authUser.full_name.trim().toLowerCase() ||
            p.name.en.trim().toLowerCase() === authUser.full_name.trim().toLowerCase(),
        )
      : undefined;

  const partnerIsPremium = Boolean(
    authUser?.is_premium ||
      matchedPartnerDoctor?.isPremium ||
      matchedPartnerPharmacy?.isPremium ||
      matchedPartnerPharmacy?.isFeatured,
  );

  const showFirstRunPortal = (!authUser && !onboardingDone) || forceRolePortal;

  if (showFirstRunPortal) {
    return (
      <FirstRunPortal
        lang={lang}
        darkMode={darkMode}
        onSelectLang={setLang}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onAuthenticated={handleSessionAuthenticated}
        onContinueAsGuest={() => {
          setOnboardingDone(true);
          setForceRolePortal(false);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 text-[#0F172A] md:pb-12 dark:bg-slate-950 dark:text-slate-100">
      <TopNav
        lang={lang}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickBook={() =>
          setBookingContext({
            doctor: liveDoctors[0],
            slot: liveDoctors[0].availableSlots[0],
          })
        }
      />

      <WorkspaceToolbar
        lang={lang}
        patient={INITIAL_PATIENT}
        coords={coords}
        maskIds={maskIds}
        darkMode={darkMode}
        activeReminderCount={activeReminderCount}
        authUser={authUser}
        onToggleMaskIds={() => setMaskIds((v) => !v)}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onSelectLang={setLang}
        onOpenNotifications={() => setShowReminders(true)}
        onOpenRolePortal={() => setForceRolePortal(true)}
        onOpenAccount={() => {
          setAccountModalConfig({
            tab: 'auth',
            targetType: authUser?.role === 'pharmacy' ? 'pharmacy' : 'doctor',
            targetId:
              authUser?.role === 'pharmacy'
                ? (authUser.pharmacy_id ?? 1)
                : (authUser?.doctor_id ?? 1),
          });
          setShowAccountModal(true);
        }}
      />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {toastMsg && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5] px-4 py-3 text-xs font-semibold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/50 dark:text-teal-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>{toastMsg}</span>
          </div>
        )}

        {authUser && (authUser.role === 'doctor' || authUser.role === 'pharmacy') && (
          <PartnerWorkspacePanel
            lang={lang}
            authUser={authUser}
            isPremium={partnerIsPremium}
            onOpenSubscription={() => {
              setAccountModalConfig({
                tab: 'subscription',
                targetType: authUser.role === 'pharmacy' ? 'pharmacy' : 'doctor',
                targetId:
                  authUser.role === 'pharmacy'
                    ? (authUser.pharmacy_id ?? 1)
                    : (authUser.doctor_id ?? 1),
              });
              setShowAccountModal(true);
            }}
            onOpenAds={() => {
              setAccountModalConfig({
                tab: 'ads',
                targetType: authUser.role === 'pharmacy' ? 'pharmacy' : 'doctor',
                targetId:
                  authUser.role === 'pharmacy'
                    ? (authUser.pharmacy_id ?? 1)
                    : (authUser.doctor_id ?? 1),
              });
              setShowAccountModal(true);
            }}
            onOpenClinicConsole={
              authUser.role === 'doctor'
                ? () => {
                    setActiveTab('appointments');
                    setAppointmentsViewMode('staff');
                  }
                : undefined
            }
          />
        )}

        {activeTab === 'home' && (
          <HomeView
            lang={lang}
            doctors={liveDoctors}
            appointments={appointments}
            prescriptions={prescriptions}
            latestVital={vitals[0]}
            authUser={authUser}
            bannersRefreshKey={bannersRefreshKey}
            onNavigate={setActiveTab}
            onSearchDoctors={(query, specialty) => {
              setDoctorSearchIntent((prev) => ({
                query,
                specialty,
                key: prev.key + 1,
              }));
              setAppointmentsViewMode('patient');
              setActiveTab('appointments');
            }}
            onQuickBook={() =>
              setBookingContext({
                doctor: liveDoctors[0],
                slot: liveDoctors[0].availableSlots[0],
              })
            }
            onToggleTakenToday={handleToggleTakenToday}
            onViewPass={setPassAppointment}
          />
        )}

        {activeTab === 'appointments' && (
          <AppointmentsView
            lang={lang}
            doctors={liveDoctors}
            appointments={appointments}
            coords={coords}
            initialSearchQuery={doctorSearchIntent.query}
            initialSpecialty={doctorSearchIntent.specialty}
            searchIntentKey={doctorSearchIntent.key}
            doctorsRefreshKey={doctorsRefreshKey}
            bannersRefreshKey={bannersRefreshKey}
            authToken={authToken}
            authUser={authUser}
            mode={appointmentsViewMode}
            onChangeMode={setAppointmentsViewMode}
            onOpenBookModal={(doctor, slot, editing) =>
              setBookingContext({ doctor, slot, editing })
            }
            onCancelAppointment={handleCancelAppointment}
            onToggleReminder={handleToggleAptReminder}
            onViewPass={setPassAppointment}
            onCheckInPassCode={handleCheckInPassCode}
            onShowToast={showToast}
            onPrescriptionCreated={(rx) => {
              const nextRx: Prescription = {
                id: `rx-clinic-${Date.now()}`,
                medicationName: { ar: rx.title, ku: rx.title, en: rx.title },
                genericName: rx.medications || rx.title,
                dosage: rx.advice || '1x daily',
                scheduleTime: '20:00',
                frequency: {
                  ar: rx.medications || rx.title,
                  ku: rx.medications || rx.title,
                  en: rx.medications || rx.title,
                },
                prescribedBy: {
                  ar: rx.doctorName,
                  ku: rx.doctorName,
                  en: rx.doctorName,
                },
                refillsRemaining: 2,
                reminderEnabled: false,
                takenToday: false,
              };
              setPrescriptions((prev) => [nextRx, ...prev]);
            }}
          />
        )}

        {activeTab === 'pharmacies' && (
          <PharmaciesView
            lang={lang}
            pharmacies={pharmacies}
            prescriptions={prescriptions}
            coords={coords}
            authToken={authToken}
            bannersRefreshKey={bannersRefreshKey}
            onUpdateCoords={setCoords}
            onOrderRefill={handleOrderRefill}
            onAddManualPharmacy={handleAddManualPharmacy}
            onRequireAuth={() => {
              setAccountModalConfig({ tab: 'auth', targetType: 'pharmacy', targetId: 1 });
              setShowAccountModal(true);
            }}
            preselectedRxId={preselectedRxId}
          />
        )}

        {activeTab === 'records' && (
          <HealthRecordsView
            lang={lang}
            patient={INITIAL_PATIENT}
            vitals={vitals}
            labs={LAB_RESULTS}
            prescriptions={prescriptions}
            vaccines={VACCINES}
            vaultLocked={vaultLocked}
            authToken={authToken}
            patientUserId={authUser?.id ?? null}
            onShowToast={showToast}
            onLockVault={() => {
              setVaultLocked(true);
            }}
            onUnlockVault={() => {
              setVaultLocked(false);
            }}
            onAddVital={handleAddVital}
            onToggleRxReminder={handleToggleRxReminder}
            onSendRxToPharmacy={(rxId) => {
              setPreselectedRxId(rxId);
              setActiveTab('pharmacies');
            }}
          />
        )}
      </main>

      {bookingContext && (
        <BookAppointmentModal
          lang={lang}
          doctors={liveDoctors}
          initialDoctor={
            liveDoctors.find((d) => d.id === bookingContext.doctor.id) ?? bookingContext.doctor
          }
          initialSlot={bookingContext.slot}
          editingAppointment={bookingContext.editing}
          paymentMethods={paymentMethods}
          onOpenAddCard={(doc) => {
            setAccountModalConfig({
              tab: authToken ? 'payments' : 'auth',
              targetType: 'doctor',
              targetId: doctorNumericId(doc.id),
            });
            setShowAccountModal(true);
          }}
          onClose={() => setBookingContext(null)}
          onConfirm={handleConfirmBooking}
        />
      )}

      {passAppointment && (
        <CheckInPassModal
          lang={lang}
          appointment={passAppointment}
          patientName={
            authUser?.role === 'patient' ? authUser.full_name : INITIAL_PATIENT.fullName[lang]
          }
          isDoctorPremium={Boolean(
            liveDoctors.find((d) => d.id === passAppointment.doctorId)?.isPremium,
          )}
          onClose={() => setPassAppointment(null)}
        />
      )}

      {showReminders && (
        <ReminderDrawer
          lang={lang}
          appointments={appointments}
          prescriptions={prescriptions}
          onClose={() => setShowReminders(false)}
        />
      )}

      {showAccountModal && (
        <AccountHubModal
          lang={lang}
          authToken={authToken}
          authUser={authUser}
          paymentMethods={paymentMethods}
          doctors={liveDoctors}
          pharmacies={pharmacies}
          initialTab={accountModalConfig.tab}
          initialTargetType={accountModalConfig.targetType}
          initialTargetId={accountModalConfig.targetId}
          onSelectLang={setLang}
          onAuthenticated={handleSessionAuthenticated}
          onSignOut={() => {
            SecureSessionStore.clearToken();
            setAuthToken(null);
            setAuthUser(null);
            setPaymentMethods([]);
            setAppointmentsViewMode('patient');
            setOnboardingDone(false);
            setForceRolePortal(false);
            setShowAccountModal(false);
            setActiveTab('home');
          }}
          onRefreshPaymentMethods={() => refreshPaymentMethods()}
          onBannerCreated={() => {
            setBannersRefreshKey((n) => n + 1);
            showToast(dict.portal.adPublishedMsg);
          }}
          onPremiumChanged={() => {
            setDoctorsRefreshKey((n) => n + 1);
          }}
          onOpenClinicConsole={() => {
            setShowAccountModal(false);
            setActiveTab('appointments');
            setAppointmentsViewMode('staff');
          }}
          onClose={() => {
            setShowAccountModal(false);
            setDoctorsRefreshKey((n) => n + 1);
            if (authToken) {
              void refreshPaymentMethods();
            }
          }}
        />
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
}
