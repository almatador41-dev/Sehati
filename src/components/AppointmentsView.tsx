import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  Tag,
  Video,
  X,
} from 'lucide-react';
import {
  SehatiApiService,
  type AdBannerItem,
  type AuthUserProfile,
} from '../services/sehatiApi';
import type {
  Appointment,
  AppointmentStatus,
  Doctor,
  GeoCoordinates,
  Language,
  SpecialtyId,
} from '../types/sehati';
import { t } from '../data/i18n';
import {
  DoctorConsolePanel,
  INITIAL_CLINIC_APPOINTMENTS,
  type ClinicAppointmentItem,
  type CreatedClinicPrescription,
} from './DoctorConsolePanel';
import { QrCheckInScannerModal, type QuickPassCandidate } from './QrCheckInScannerModal';
import { PremiumBlueBadge } from './PremiumBlueBadge';
import { extractPassCode, type CheckInScanResult } from '../utils/qrPass';

interface AppointmentsViewProps {
  lang: Language;
  doctors: Doctor[];
  appointments: Appointment[];
  coords?: GeoCoordinates;
  initialSearchQuery?: string;
  initialSpecialty?: SpecialtyId;
  searchIntentKey?: number;
  doctorsRefreshKey?: number;
  bannersRefreshKey?: number;
  authToken?: string | null;
  authUser?: AuthUserProfile | null;
  mode?: 'patient' | 'staff';
  onChangeMode?: (mode: 'patient' | 'staff') => void;
  onOpenBookModal: (doctor: Doctor, slot?: string, existingApt?: Appointment) => void;
  onCancelAppointment: (aptId: string) => void;
  onToggleReminder: (aptId: string) => void;
  onViewPass: (apt: Appointment) => void;
  onCheckInPassCode: (rawCode: string) => CheckInScanResult;
  onShowToast?: (msg: string) => void;
  onPrescriptionCreated?: (payload: CreatedClinicPrescription) => void;
}

export function AppointmentsView({
  lang,
  doctors,
  appointments,
  coords,
  initialSearchQuery = '',
  initialSpecialty = 'all',
  searchIntentKey = 0,
  doctorsRefreshKey = 0,
  bannersRefreshKey = 0,
  authToken = null,
  authUser = null,
  mode,
  onChangeMode,
  onOpenBookModal,
  onCancelAppointment,
  onToggleReminder,
  onViewPass,
  onCheckInPassCode,
  onShowToast,
  onPrescriptionCreated,
}: AppointmentsViewProps) {
  const dict = t(lang);
  const [internalMode, setInternalMode] = useState<'patient' | 'staff'>('patient');
  const viewMode = mode ?? internalMode;
  const setViewMode = (next: 'patient' | 'staff') => {
    setInternalMode(next);
    onChangeMode?.(next);
  };
  const [search, setSearch] = useState(initialSearchQuery);
  const [specialty, setSpecialty] = useState<SpecialtyId>(initialSpecialty);
  const [radiusKm, setRadiusKm] = useState(15);
  const [prioritizePremium, setPrioritizePremium] = useState(true);
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus>('upcoming');
  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});
  const [doctorBanner, setDoctorBanner] = useState<AdBannerItem | null>(null);
  const [clinicItems, setClinicItems] = useState<ClinicAppointmentItem[]>(
    INITIAL_CLINIC_APPOINTMENTS,
  );
  const [showQrScanner, setShowQrScanner] = useState(false);

  // Sync search & specialty when launched from HomeView
  useEffect(() => {
    if (searchIntentKey > 0) {
      setSearch(initialSearchQuery);
      setSpecialty(initialSpecialty);
    }
  }, [searchIntentKey, initialSearchQuery, initialSpecialty]);

  const handleVerifyPassCode = (rawCode: string): CheckInScanResult => {
    const cleanCode = extractPassCode(rawCode);
    const appResult = onCheckInPassCode(cleanCode);

    // Keep clinic staff queue synchronized for matching passCode
    const matchedClinicItem = clinicItems.find(
      (item) => item.passCode && item.passCode.toUpperCase() === cleanCode.toUpperCase(),
    );
    if (matchedClinicItem && appResult.outcome !== 'cancelled') {
      setClinicItems((prev) =>
        prev.map((item) =>
          item.id === matchedClinicItem.id ? { ...item, state: 'completed' } : item,
        ),
      );
    }

    if (appResult.outcome !== 'not_found') {
      return appResult;
    }

    // Fallback check against clinic-only staff queue items
    if (matchedClinicItem) {
      if (matchedClinicItem.state === 'completed') {
        return {
          outcome: 'already_completed',
          passCode: matchedClinicItem.passCode ?? cleanCode,
          patientName: matchedClinicItem.patientName,
          date: matchedClinicItem.appointmentDate,
          time: matchedClinicItem.confirmedTime ?? matchedClinicItem.preferredWindow,
        };
      }
      setClinicItems((prev) =>
        prev.map((item) =>
          item.id === matchedClinicItem.id ? { ...item, state: 'completed' } : item,
        ),
      );
      onShowToast?.(
        `${dict.clinicConsole.scannerStatusCompletedNow} (${matchedClinicItem.passCode ?? cleanCode})`,
      );
      return {
        outcome: 'completed_now',
        passCode: matchedClinicItem.passCode ?? cleanCode,
        patientName: matchedClinicItem.patientName,
        date: matchedClinicItem.appointmentDate,
        time: matchedClinicItem.confirmedTime ?? matchedClinicItem.preferredWindow,
      };
    }

    return appResult;
  };

  const extraScannerCandidates: QuickPassCandidate[] = clinicItems
    .filter((item) => item.passCode && item.state !== 'completed')
    .map((item) => ({
      passCode: item.passCode!,
      label: item.patientName,
      sublabel: `${item.appointmentDate} · ${item.confirmedTime ?? item.preferredWindow}`,
    }));

  useEffect(() => {
    let cancelled = false;
    new SehatiApiService()
      .getAdBanners(lang)
      .then((list) => {
        if (cancelled) return;
        const match = list.find(
          (b) =>
            b.isActive &&
            (b.section === 'doctors_tab' ||
              b.section === 'doctors' ||
              b.section === 'appointments'),
        );
        setDoctorBanner(match ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang, bannersRefreshKey]);

  const specialties: SpecialtyId[] = [
    'all',
    'cardiology',
    'pediatrics',
    'dermatology',
    'internal',
    'ophthalmology',
    'orthopedics',
    'gynecology',
    'dentistry',
    'ent',
  ];

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors
      .filter((doc) => {
        const matchesSpec = specialty === 'all' || doc.specialty === specialty;
        const dist = doc.distanceKm ?? 2.0;
        const matchesRadius = dist <= radiusKm;
        const specAr = dict.appointments.specialties[doc.specialty]?.toLowerCase() ?? '';
        const matchesQuery =
          !q ||
          doc.name.ar.toLowerCase().includes(q) ||
          doc.name.ku.toLowerCase().includes(q) ||
          doc.name.en.toLowerCase().includes(q) ||
          doc.clinic.ar.toLowerCase().includes(q) ||
          doc.clinic.ku.toLowerCase().includes(q) ||
          doc.clinic.en.toLowerCase().includes(q) ||
          (doc.area?.ar.toLowerCase().includes(q) ?? false) ||
          (doc.area?.ku.toLowerCase().includes(q) ?? false) ||
          (doc.area?.en.toLowerCase().includes(q) ?? false) ||
          doc.specialtyLabel.ar.toLowerCase().includes(q) ||
          doc.specialtyLabel.ku.toLowerCase().includes(q) ||
          doc.specialtyLabel.en.toLowerCase().includes(q) ||
          doc.specialty.toLowerCase().includes(q) ||
          specAr.includes(q);
        return matchesSpec && matchesRadius && matchesQuery;
      })
      .sort((a, b) => {
        if (prioritizePremium && Boolean(a.isPremium) !== Boolean(b.isPremium)) {
          return a.isPremium ? -1 : 1;
        }
        return (a.distanceKm ?? 2.0) - (b.distanceKm ?? 2.0);
      });
  }, [doctors, search, specialty, radiusKm, prioritizePremium, dict.appointments.specialties]);

  const filteredAppointments = useMemo(() => {
    return appointments
      .filter((a) => a.status === statusFilter)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [appointments, statusFilter]);

  return (
    <div className="space-y-10">
      {/* Header & Search */}
      <section className="space-y-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl dark:text-white">
              {dict.appointments.title}
            </h1>
            <p className="max-w-2xl text-sm text-[#475569] dark:text-slate-300">
              {dict.appointments.subtitle}
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row md:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={dict.appointments.searchPlaceholder}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] ps-10 pe-4 py-3 text-sm text-[#0F172A] placeholder:text-[#475569]/70 focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {viewMode === 'patient' && (
              <select
                aria-label={dict.appointments.specialtySelectLabel}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value as SpecialtyId)}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none sm:w-52 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {specialties.map((spec) => (
                  <option key={spec} value={spec}>
                    {dict.appointments.specialties[spec]}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('patient')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'patient'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Calendar className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>{dict.clinicConsole.tabPatient}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('staff')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'staff'
                  ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>{dict.clinicConsole.tabStaff}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowQrScanner(true)}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-[#0F766E]/35 bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E] hover:text-white dark:border-teal-800 dark:bg-teal-950/50 dark:text-[#14B8A6] dark:hover:bg-[#0F766E] dark:hover:text-white"
          >
            <QrCode className="h-4 w-4" />
            <span>{dict.clinicConsole.scanQrBtn}</span>
          </button>
        </div>

        {/* Specialty Filter Tabs & Radius/Premium Controls */}
        {viewMode === 'patient' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {specialties.map((spec) => {
                const active = specialty === spec;
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => setSpecialty(spec)}
                    className={`min-h-[40px] whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E] ${
                      active
                        ? 'bg-[#0F766E] text-white dark:bg-[#0F766E]'
                        : 'border border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {dict.appointments.specialties[spec]}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-[#FFFFFF] px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-1 items-center gap-3">
                <label
                  htmlFor="doctors-radius-slider"
                  className="font-data whitespace-nowrap text-xs font-semibold text-[#0F172A] tabular-nums dark:text-slate-200"
                >
                  {dict.appointments.radiusLabel}: {radiusKm} {dict.appointments.kmUnit}
                </label>
                <input
                  id="doctors-radius-slider"
                  type="range"
                  min={2}
                  max={50}
                  step={1}
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="h-1.5 w-full max-w-xs cursor-pointer accent-[#0F766E]"
                />
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  {dict.appointments.premiumPriorityLabel}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prioritizePremium}
                  aria-label={dict.appointments.premiumPriorityLabel}
                  onClick={() => setPrioritizePremium((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    prioritizePremium ? 'bg-[#14B8A6]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      prioritizePremium
                        ? 'ltr:translate-x-6 rtl:-translate-x-6'
                        : 'ltr:translate-x-1 rtl:-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {viewMode === 'staff' ? (
        <DoctorConsolePanel
          lang={lang}
          doctors={doctors}
          authToken={authToken}
          authUser={authUser}
          clinicItems={clinicItems}
          onChangeClinicItems={setClinicItems}
          onOpenQrScanner={() => setShowQrScanner(true)}
          onShowToast={(msg) => onShowToast?.(msg)}
          onPrescriptionCreated={onPrescriptionCreated}
        />
      ) : (
        <>
          <section className="rounded-2xl border border-[#14B8A6]/45 bg-[#ECFDF5] px-5 py-4 text-center dark:border-teal-900 dark:bg-teal-950/40">
            <div className="flex flex-col items-center justify-center gap-2 sm:flex-row">
              <Tag className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
              <p className="text-xs font-bold text-[#0F766E] sm:text-sm dark:text-teal-200">
                {doctorBanner
                  ? `${doctorBanner.titleAr}${doctorBanner.sponsorName ? ` · ${doctorBanner.sponsorName}` : ''}`
                  : dict.appointments.adDoctorsDefault}
              </p>
            </div>
          </section>

      {/* Doctors Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
              {dict.appointments.doctorsHeading}
            </h2>
            <span className="font-data text-xs font-semibold text-[#475569] dark:text-slate-400">
              ({filteredDoctors.length} {dict.appointments.resultsCountLabel})
            </span>
          </div>

          {prioritizePremium && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{dict.appointments.premiumFirstHint}</span>
            </span>
          )}
        </div>

        {filteredDoctors.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-[#475569] dark:text-slate-400">
              {dict.appointments.emptyDoctors}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSpecialty('all');
                setRadiusKm(50);
              }}
              className="inline-flex min-h-[42px] items-center rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E]"
            >
              {dict.appointments.resetFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredDoctors.map((doc) => {
              const showImg = Boolean(doc.imageUrl) && !brokenImgIds[doc.id];
              const feeDisplay = (doc.feeIqd ?? doc.feeSar * 100).toLocaleString();
              const distKm = (doc.distanceKm ?? 2.0).toFixed(1);
              return (
                <article
                  key={doc.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 ${
                    doc.isPremium
                      ? 'border-[#14B8A6]/60 bg-[#ECFDF5]/35 dark:border-teal-800/80 dark:bg-teal-950/20'
                      : 'border-slate-200/90 bg-[#FFFFFF] dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                <div>
                  <div className="flex items-start gap-4">
                    {showImg ? (
                      <img
                        src={doc.imageUrl}
                        alt={doc.name[lang]}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImgIds((prev) => ({ ...prev, [doc.id]: true }))
                        }
                        className="h-16 w-16 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-base font-bold text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                        {doc.monogram}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="flex min-w-0 items-center gap-1.5 text-base font-bold text-[#0F172A] dark:text-white">
                        <span className="truncate">{doc.name[lang]}</span>
                        {doc.isPremium && <PremiumBlueBadge lang={lang} />}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-[#0F766E] dark:text-[#14B8A6]">
                        {doc.specialtyLabel[lang]}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#475569] dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-data font-medium text-[#0F172A] dark:text-slate-300">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {doc.rating}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-data tabular-nums">
                          {distKm} {dict.appointments.kmUnit}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-data font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                          {feeDisplay} {dict.portal.iqdLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-1 border-t border-slate-100 pt-3.5 text-xs text-[#475569] dark:border-slate-800 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                      <span className="truncate">
                        {doc.area ? `${doc.area[lang]} · ` : ''}
                        {doc.clinic[lang]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Video className="h-3.5 w-3.5 shrink-0 text-[#475569]" />
                      <span>
                        {doc.supportsTelehealth
                          ? dict.appointments.telehealthAvailable
                          : dict.appointments.inClinicOnly}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Slot Selection */}
                <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="mb-2 text-xs font-medium text-[#475569] dark:text-slate-400">
                    {dict.appointments.selectSlot}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {doc.availableSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => onOpenBookModal(doc, slot)}
                        className="font-data min-h-[40px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#0F766E] hover:text-white focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-[#14B8A6] dark:hover:bg-[#0F766E]"
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>

      {/* My Appointments History & Management */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
            {dict.appointments.myAppointmentsHeading}
          </h2>

          <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
            {(['upcoming', 'completed', 'cancelled'] as AppointmentStatus[]).map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[38px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#FFFFFF] text-[#0F172A] shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {dict.appointments.statusTabs[st]}
                </button>
              );
            })}
          </div>
        </div>

        {filteredAppointments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-8 text-center text-sm text-[#475569] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {dict.appointments.emptyAppointments}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-[#FFFFFF] dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {filteredAppointments.map((apt) => {
              const matchedDoc = doctors.find((d) => d.id === apt.doctorId);
              const doc = matchedDoc ?? doctors[0];
              const isDoctorPremium = Boolean(matchedDoc?.isPremium);
              return (
                <div
                  key={apt.id}
                  className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#0F172A] dark:text-white">
                        <span>{apt.doctorName[lang]}</span>
                        {isDoctorPremium && <PremiumBlueBadge lang={lang} />}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="text-xs font-medium text-[#0F766E] dark:text-[#14B8A6]">
                        {apt.specialtyLabel[lang]}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          apt.status === 'upcoming'
                            ? 'text-[#0F766E] dark:text-[#14B8A6]'
                            : apt.status === 'completed'
                              ? 'text-[#475569] dark:text-slate-300'
                              : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {dict.appointments.statusLabels[apt.status]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569] dark:text-slate-300">
                      <span className="font-data inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#475569]" />
                        {apt.date}
                      </span>
                      <span className="font-data inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#475569]" />
                        {apt.time}
                      </span>
                      <span>{dict.appointments.visitTypes[apt.visitType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{apt.clinic[lang]}</span>
                    </div>

                    {apt.reason && (
                      <p className="text-xs text-[#475569] dark:text-slate-400">{apt.reason}</p>
                    )}
                  </div>

                  {apt.status === 'upcoming' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(apt.id)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {apt.reminderEnabled ? (
                          <Bell className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5 text-[#475569]" />
                        )}
                        <span>
                          {apt.reminderEnabled
                            ? dict.appointments.reminderActive
                            : dict.appointments.reminderOff}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onViewPass(apt)}
                        className="inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>{dict.actions.viewPass}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenBookModal(doc, apt.time, apt)}
                        className="inline-flex min-h-[42px] items-center whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {dict.actions.reschedule}
                      </button>

                      <button
                        type="button"
                        onClick={() => onCancelAppointment(apt.id)}
                        aria-label={dict.actions.cancel}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/60"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}

      {showQrScanner && (
        <QrCheckInScannerModal
          lang={lang}
          appointments={appointments}
          extraCandidates={extraScannerCandidates}
          onVerifyPassCode={handleVerifyPassCode}
          onClose={() => setShowQrScanner(false)}
        />
      )}
    </div>
  );
}
