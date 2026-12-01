import { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Check,
  Clock,
  FlaskConical,
  MapPin,
  QrCode,
  Search,
  Sparkles,
  Stethoscope,
  Video,
} from 'lucide-react';
import type {
  Appointment,
  Doctor,
  Language,
  Prescription,
  SpecialtyId,
  TabId,
  VitalReading,
} from '../types/sehati';
import { t } from '../data/i18n';
import { DOCTORS } from '../data/seedData';
import type { AuthUserProfile } from '../services/sehatiApi';
import { PatientDashboardAds } from './PatientDashboardAds';
import { PremiumBlueBadge } from './PremiumBlueBadge';

const QUICK_SPECIALTIES: SpecialtyId[] = [
  'cardiology',
  'pediatrics',
  'dermatology',
  'internal',
  'orthopedics',
  'gynecology',
  'dentistry',
  'ophthalmology',
  'ent',
];

interface HomeViewProps {
  lang: Language;
  doctors?: Doctor[];
  appointments: Appointment[];
  prescriptions: Prescription[];
  latestVital: VitalReading;
  authUser?: AuthUserProfile | null;
  bannersRefreshKey?: number;
  onNavigate: (tab: TabId) => void;
  onSearchDoctors: (query: string, specialty: SpecialtyId) => void;
  onQuickBook: () => void;
  onToggleTakenToday: (rxId: string) => void;
  onViewPass: (apt: Appointment) => void;
}

export function HomeView({
  lang,
  doctors = DOCTORS,
  appointments,
  prescriptions,
  latestVital,
  authUser = null,
  bannersRefreshKey = 0,
  onNavigate,
  onSearchDoctors,
  onQuickBook,
  onToggleTakenToday,
  onViewPass,
}: HomeViewProps) {
  const dict = t(lang);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [doctorQuery, setDoctorQuery] = useState('');
  const [doctorSpecialty, setDoctorSpecialty] = useState<SpecialtyId>('all');

  const upcomingAppointments = appointments
    .filter((a) => a.status === 'upcoming')
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const nextAppointment = upcomingAppointments[0];

  const takenCount = prescriptions.filter((p) => p.takenToday).length;
  const totalMeds = prescriptions.length;
  const progressPct = totalMeds > 0 ? Math.round((takenCount / totalMeds) * 100) : 0;
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (progressPct / 100) * ringCircumference;

  const DirArrow = lang === 'ar' || lang === 'ku' ? ArrowLeft : ArrowRight;

  const bpNormal = latestVital.systolic < 130 && latestVital.diastolic < 85;
  const glucoseNormal = latestVital.glucoseMgDl < 126;

  const isPatientRole = !authUser || authUser.role === 'patient';

  return (
    <div className="space-y-8">
      {isPatientRole && (
        <PatientDashboardAds
          lang={lang}
          authUser={authUser}
          bannersRefreshKey={bannersRefreshKey}
          onNavigate={onNavigate}
        />
      )}

      {/* Split Hero: Editorial Welcome + Single Dominant Focal Appointment Card + Architectural Clinic Photo */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-wide text-[#0F766E] dark:text-[#14B8A6]">
              {dict.home.heroKicker}
            </p>
            <h1 className="max-w-2xl text-2xl font-bold leading-snug text-[#0F172A] sm:text-3xl dark:text-white">
              {dict.home.heroTitle}
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#475569] sm:text-base dark:text-slate-300">
              {dict.home.heroSubtitle}
            </p>
          </div>

          {/* Dominant Focal Anchor: Next Upcoming Appointment */}
          <div className="mt-7 border-t border-slate-100 pt-6 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#475569] dark:text-slate-400">
                {dict.home.nextAppointmentTitle}
              </h2>
              {nextAppointment && (
                <span className="font-data text-xs font-medium text-[#0F766E] dark:text-[#14B8A6]">
                  {nextAppointment.date} · {nextAppointment.time}
                </span>
              )}
            </div>

            {nextAppointment ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-lg font-bold text-[#0F172A] dark:text-white">
                    <span>{nextAppointment.doctorName[lang]}</span>
                    {doctors.find((d) => d.id === nextAppointment.doctorId)?.isPremium && (
                      <PremiumBlueBadge lang={lang} />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475569] dark:text-slate-300">
                    <span>{nextAppointment.specialtyLabel[lang]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      {nextAppointment.visitType === 'telehealth' ? (
                        <Video className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                      )}
                      {dict.appointments.visitTypes[nextAppointment.visitType]}
                    </span>
                  </div>
                  <div className="text-xs text-[#475569] dark:text-slate-400">
                    {nextAppointment.clinic[lang]}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onViewPass(nextAppointment)}
                    className="inline-flex min-h-[46px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>{dict.actions.viewPass}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('appointments')}
                    className="inline-flex min-h-[46px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>{dict.nav.appointments}</span>
                    <DirArrow className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-base font-semibold text-[#0F172A] dark:text-white">
                    {dict.home.noUpcomingTitle}
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-400">
                    {dict.home.noUpcomingBody}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onQuickBook}
                  className="inline-flex min-h-[46px] items-center justify-center whitespace-nowrap rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
                >
                  {dict.home.bookNow}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hero Visual Slot */}
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/sehati_clinic_hero_1795891085248.jpg"
              alt={
                lang === 'ar'
                  ? 'استقبال مركز صحتي الطبي الحديث'
                  : lang === 'ku'
                    ? 'پێشوازی ناوەندی پزیشکی تەندروستیم'
                    : 'Modern sunlit Sehati medical clinic reception'
              }
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-60 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-60 w-full flex-col items-center justify-center gap-3 bg-[#ECFDF5] p-6 text-center lg:h-full dark:from-teal-950/40 dark:to-slate-900">
              <Stethoscope className="h-10 w-10 text-[#0F766E] dark:text-[#14B8A6]" />
              <span className="text-sm font-semibold text-[#0F172A] dark:text-slate-200">
                {dict.brand}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 4-Column Quick Action Strip */}
      <section aria-label="Quick Actions" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={onQuickBook}
          className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-4 text-start transition-colors hover:border-[#14B8A6] hover:bg-[#ECFDF5]/60 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800 dark:hover:bg-teal-950/20"
        >
          <CalendarCheck className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
          <div className="mt-3">
            <div className="text-sm font-bold text-[#0F172A] dark:text-white">
              {dict.home.quickActions.book}
            </div>
            <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
              {dict.home.quickActions.bookDesc}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('pharmacies')}
          className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-4 text-start transition-colors hover:border-[#14B8A6] hover:bg-[#ECFDF5]/60 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800 dark:hover:bg-teal-950/20"
        >
          <MapPin className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
          <div className="mt-3">
            <div className="text-sm font-bold text-[#0F172A] dark:text-white">
              {dict.home.quickActions.pharmacy}
            </div>
            <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
              {dict.home.quickActions.pharmacyDesc}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('records')}
          className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-4 text-start transition-colors hover:border-[#14B8A6] hover:bg-[#ECFDF5]/60 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800 dark:hover:bg-teal-950/20"
        >
          <Activity className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
          <div className="mt-3">
            <div className="text-sm font-bold text-[#0F172A] dark:text-white">
              {dict.home.quickActions.vitals}
            </div>
            <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
              {dict.home.quickActions.vitalsDesc}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('records')}
          className="group flex min-h-[88px] flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-4 text-start transition-colors hover:border-[#14B8A6] hover:bg-[#ECFDF5]/60 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800 dark:hover:bg-teal-950/20"
        >
          <FlaskConical className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
          <div className="mt-3">
            <div className="text-sm font-bold text-[#0F172A] dark:text-white">
              {dict.home.quickActions.labs}
            </div>
            <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
              {dict.home.quickActions.labsDesc}
            </div>
          </div>
        </button>
      </section>

      {/* Search Doctor by Medical Specialty */}
      <section className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A] sm:text-lg dark:text-white">
              {dict.appointments.homeSearchTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-300">
              {dict.appointments.homeSearchSubtitle}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>{dict.appointments.premiumFirstHint}</span>
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchDoctors(doctorQuery.trim(), doctorSpecialty);
          }}
          className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-12"
        >
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
            <input
              type="search"
              value={doctorQuery}
              onChange={(e) => setDoctorQuery(e.target.value)}
              placeholder={dict.appointments.searchPlaceholder}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] ps-10 pe-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#475569]/70 focus:border-[#0F766E] focus:bg-[#FFFFFF] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label={dict.appointments.specialtySelectLabel}
              value={doctorSpecialty}
              onChange={(e) => setDoctorSpecialty(e.target.value as SpecialtyId)}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-sm font-medium text-[#0F172A] focus:border-[#0F766E] focus:bg-[#FFFFFF] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="all">{dict.appointments.specialties.all}</option>
              {QUICK_SPECIALTIES.map((spec) => (
                <option key={spec} value={spec}>
                  {dict.appointments.specialties[spec]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] md:col-span-2"
          >
            <Search className="h-4 w-4" />
            <span>{dict.appointments.searchBtn}</span>
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {QUICK_SPECIALTIES.map((spec) => (
            <button
              key={spec}
              type="button"
              onClick={() => onSearchDoctors(doctorQuery.trim(), spec)}
              className="min-h-[38px] whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0F766E] hover:bg-[#ECFDF5] hover:text-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-[#14B8A6] dark:hover:bg-teal-950/40"
            >
              {dict.appointments.specialties[spec]}
            </button>
          ))}
        </div>
      </section>

      {/* 2-Column Care Overview: Today's Medication Schedule + Recent Vital Signs */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Daily Medication Checklist */}
        <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4 pb-5">
            <div>
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
                {dict.home.todayMedsTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                <span className="font-data font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                  {takenCount}/{totalMeds}
                </span>{' '}
                {dict.home.todayMedsProgress}
              </p>
            </div>

            {/* SVG Micro Progress Ring */}
            <div className="relative flex h-14 w-14 items-center justify-center shrink-0">
              <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="text-[#0F766E] transition-all duration-300 dark:text-[#14B8A6]"
                />
              </svg>
              <span className="font-data absolute text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                {progressPct}%
              </span>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {prescriptions.map((rx) => (
              <button
                key={rx.id}
                type="button"
                onClick={() => onToggleTakenToday(rx.id)}
                className="flex min-h-[64px] w-full items-center justify-between gap-4 py-3.5 text-start transition-colors hover:bg-[#ECFDF5]/40 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:hover:bg-slate-800/40"
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      rx.takenToday
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6]'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-slate-600 dark:bg-slate-900'
                    }`}
                  >
                    {rx.takenToday && <Check className="h-4 w-4" strokeWidth={2.5} />}
                  </span>
                  <div>
                    <div
                      className={`text-sm font-semibold ${
                        rx.takenToday
                          ? 'text-[#475569] line-through dark:text-slate-400'
                          : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {rx.medicationName[lang]}
                    </div>
                    <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                      {rx.frequency[lang]}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end shrink-0">
                  <span className="font-data inline-flex items-center gap-1 text-xs font-medium text-[#0F172A] dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-[#475569]" />
                    {rx.scheduleTime}
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] font-semibold ${
                      rx.takenToday
                        ? 'text-[#0F766E] dark:text-[#14B8A6]'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {rx.takenToday ? dict.home.takenLabel : dict.home.pendingLabel}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Latest Vitals Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-center justify-between gap-2 pb-5">
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
                {dict.home.recentVitalsTitle}
              </h2>
              <span className="font-data text-xs text-[#475569] dark:text-slate-400">
                {latestVital.recordedAt}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="text-xs text-[#475569] dark:text-slate-400">
                  {dict.home.bpLabel}
                </div>
                <div className="font-data mt-1 text-2xl font-bold text-[#0F172A] dark:text-white">
                  {latestVital.systolic}/{latestVital.diastolic}
                </div>
                <div
                  className={`mt-1 text-xs font-medium ${
                    bpNormal
                      ? 'text-[#0F766E] dark:text-[#14B8A6]'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {bpNormal ? dict.home.normalStatus : dict.home.attentionStatus}
                </div>
              </div>

              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="text-xs text-[#475569] dark:text-slate-400">
                  {dict.home.glucoseLabel}
                </div>
                <div className="font-data mt-1 text-2xl font-bold text-[#0F172A] dark:text-white">
                  {latestVital.glucoseMgDl}{' '}
                  <span className="text-xs font-normal text-[#475569]">mg/dL</span>
                </div>
                <div
                  className={`mt-1 text-xs font-medium ${
                    glucoseNormal
                      ? 'text-[#0F766E] dark:text-[#14B8A6]'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {glucoseNormal ? dict.home.normalStatus : dict.home.attentionStatus}
                </div>
              </div>

              <div className="pt-1">
                <div className="text-xs text-[#475569] dark:text-slate-400">
                  {dict.home.hrLabel}
                </div>
                <div className="font-data mt-1 text-2xl font-bold text-[#0F172A] dark:text-white">
                  {latestVital.heartRate}{' '}
                  <span className="text-xs font-normal text-[#475569]">bpm</span>
                </div>
              </div>

              <div className="pt-1">
                <div className="text-xs text-[#475569] dark:text-slate-400">
                  {dict.home.bmiLabel}
                </div>
                <div className="font-data mt-1 text-2xl font-bold text-[#0F172A] dark:text-white">
                  {latestVital.weightKg}{' '}
                  <span className="text-xs font-normal text-[#475569]">kg</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('records')}
            className="mt-6 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <span>{dict.home.viewAllRecords}</span>
            <DirArrow className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
