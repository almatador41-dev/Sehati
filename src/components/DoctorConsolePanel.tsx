import { useEffect, useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  Headset,
  QrCode,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import type { Doctor, Language } from '../types/sehati';
import { t } from '../data/i18n';
import { doctorNumericId } from '../data/seedData';
import { SehatiApiService, type AuthUserProfile } from '../services/sehatiApi';
import { PremiumBlueBadge } from './PremiumBlueBadge';

export type StaffRoleMode = 'doctor' | 'assistant';
export type BookingPayType = 'mastercardPaid' | 'payOnArrival';
export type BookingConfirmState = 'pending' | 'confirmed' | 'completed';

export interface ClinicAppointmentItem {
  numericId: number;
  patientId: number;
  id: string;
  patientName: string;
  patientPhone: string;
  appointmentDate: string;
  preferredWindow: string;
  payType: BookingPayType;
  notes?: string;
  confirmedTime?: string;
  state: BookingConfirmState;
  issuedPrescriptionTitle?: string;
  passCode?: string;
}

export interface CreatedClinicPrescription {
  appointmentId: string;
  patientName: string;
  doctorName: string;
  title: string;
  medications: string;
  advice: string;
}

interface DoctorConsolePanelProps {
  lang: Language;
  doctors: Doctor[];
  authToken: string | null;
  authUser?: AuthUserProfile | null;
  initialRole?: StaffRoleMode;
  clinicItems?: ClinicAppointmentItem[];
  onChangeClinicItems?: Dispatch<SetStateAction<ClinicAppointmentItem[]>>;
  onOpenQrScanner?: () => void;
  onShowToast: (msg: string) => void;
  onPrescriptionCreated?: (payload: CreatedClinicPrescription) => void;
}

export const INITIAL_CLINIC_APPOINTMENTS: ClinicAppointmentItem[] = [
  {
    numericId: 101,
    patientId: 1,
    id: 'apt_101',
    patientName: 'علي حسين',
    patientPhone: '07701234567',
    appointmentDate: '2026-12-01',
    preferredWindow: '11:00-12:00',
    payType: 'mastercardPaid',
    notes: 'متابعة ضغط الدم الدورية ومراجعة نتائج الدهون',
    confirmedTime: '11:00',
    state: 'confirmed',
    passCode: 'SH-8841-K9',
  },
  {
    numericId: 102,
    patientId: 2,
    id: 'apt_102',
    patientName: 'نور محمد',
    patientPhone: '07809876543',
    appointmentDate: '2026-12-06',
    preferredWindow: '16:00-18:00',
    payType: 'payOnArrival',
    notes: 'استشارة لمراجعة تحليل السكر التراكمي',
    state: 'pending',
    passCode: 'SH-2094-V2',
  },
  {
    numericId: 103,
    patientId: 3,
    id: 'apt_103',
    patientName: 'هەڵۆ کەریم',
    patientPhone: '07504443322',
    appointmentDate: '2026-12-08',
    preferredWindow: '18:00-20:30',
    payType: 'mastercardPaid',
    notes: 'ألم خفيف في المفاصل',
    state: 'pending',
    passCode: 'SH-7315-H3',
  },
];

export function DoctorConsolePanel({
  lang,
  doctors,
  authToken,
  authUser = null,
  initialRole = 'assistant',
  clinicItems,
  onChangeClinicItems,
  onOpenQrScanner,
  onShowToast,
  onPrescriptionCreated,
}: DoctorConsolePanelProps) {
  const dict = t(lang);
  const c = dict.clinicConsole;

  const matchedUserDoctorId = useMemo(() => {
    if (authUser?.role === 'doctor') {
      const byNumeric = authUser.doctor_id
        ? doctors.find((d) => doctorNumericId(d.id) === authUser.doctor_id)
        : undefined;
      if (byNumeric) return byNumeric.id;
      const byName = doctors.find(
        (d) =>
          d.name.ar.trim().toLowerCase() === authUser.full_name.trim().toLowerCase() ||
          d.name.en.trim().toLowerCase() === authUser.full_name.trim().toLowerCase(),
      );
      if (byName) return byName.id;
    }
    return doctors[0]?.id ?? 'doc-tariq';
  }, [authUser, doctors]);

  const [selectedDoctorId, setSelectedDoctorId] = useState(matchedUserDoctorId);
  const activeDoctor = doctors.find((d) => d.id === selectedDoctorId) ?? doctors[0];

  const [roleMode, setRoleMode] = useState<StaffRoleMode>(
    authUser?.role === 'doctor' ? 'doctor' : initialRole,
  );
  const [mastercardFirst, setMastercardFirst] = useState(true);
  const [internalItems, setInternalItems] = useState<ClinicAppointmentItem[]>(
    INITIAL_CLINIC_APPOINTMENTS,
  );
  const items = clinicItems ?? internalItems;
  const setItems = onChangeClinicItems ?? setInternalItems;

  useEffect(() => {
    setSelectedDoctorId(matchedUserDoctorId);
  }, [matchedUserDoctorId]);

  useEffect(() => {
    if (authUser?.role === 'doctor') {
      setRoleMode('doctor');
    } else {
      setRoleMode(initialRole);
    }
  }, [authUser?.role, initialRole]);

  useEffect(() => {
    if (!authToken || (authUser?.role !== 'doctor' && authUser?.role !== 'admin')) return;
    let cancelled = false;
    const doctorIdFilter = authUser?.role === 'doctor' ? doctorNumericId(selectedDoctorId) : undefined;
    new SehatiApiService({ authToken })
      .getAppointments({ lang, scope: 'clinic', doctorId: doctorIdFilter })
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const mapped: ClinicAppointmentItem[] = rows.map((r) => {
          const numId = typeof r.id === 'number' ? r.id : Number(r.id) || Date.now();
          const payRaw = String(r.payment_method ?? 'pay_on_arrival');
          const payType: BookingPayType =
            payRaw === 'mastercard_online' || payRaw === 'card'
              ? 'mastercardPaid'
              : 'payOnArrival';
          const statusRaw = String(r.status ?? 'pending');
          const state: BookingConfirmState =
            statusRaw === 'completed'
              ? 'completed'
              : statusRaw === 'confirmed'
                ? 'confirmed'
                : 'pending';
          return {
            numericId: numId,
            patientId: typeof r.user_id === 'number' ? r.user_id : 1,
            id: `apt_${numId}`,
            patientName:
              typeof r.patient_name === 'string' && r.patient_name.trim()
                ? r.patient_name
                : 'Patient',
            patientPhone:
              typeof r.patient_phone === 'string' && r.patient_phone.trim()
                ? r.patient_phone
                : '+964',
            appointmentDate: String(r.appointment_date ?? '2026-12-02'),
            preferredWindow: String(r.preferred_window ?? '16:00-18:00'),
            payType,
            notes: typeof r.patient_notes === 'string' ? r.patient_notes : undefined,
            confirmedTime:
              typeof r.confirmed_time === 'string' && r.confirmed_time
                ? r.confirmed_time
                : undefined,
            state,
            passCode: typeof r.pass_code === 'string' ? r.pass_code : undefined,
          };
        });
        setItems((prev) => {
          const seenNumeric = new Set(mapped.map((m) => m.numericId));
          const seedRemainder = prev.filter((item) => !seenNumeric.has(item.numericId));
          return [...mapped, ...seedRemainder];
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authToken, authUser?.role, selectedDoctorId, lang, setItems]);

  // Time picker modal
  const [timeTarget, setTimeTarget] = useState<ClinicAppointmentItem | null>(null);
  const [pickedTime, setPickedTime] = useState('16:30');
  const [savingTime, setSavingTime] = useState(false);

  // Prescription modal (doctor only)
  const [rxTarget, setRxTarget] = useState<ClinicAppointmentItem | null>(null);
  const [rxTitle, setRxTitle] = useState('');
  const [rxMeds, setRxMeds] = useState('');
  const [rxAdvice, setRxAdvice] = useState('');
  const [savingRx, setSavingRx] = useState(false);

  const sortedItems = useMemo(() => {
    const copy = [...items];
    if (mastercardFirst) {
      copy.sort((a, b) => {
        const aPaid = a.payType === 'mastercardPaid' ? 0 : 1;
        const bPaid = b.payType === 'mastercardPaid' ? 0 : 1;
        return aPaid - bPaid;
      });
    }
    return copy;
  }, [items, mastercardFirst]);

  const stateLabel = (st: BookingConfirmState) => {
    if (st === 'pending') return c.pending;
    if (st === 'confirmed') return c.confirmed;
    return c.completed;
  };

  const handleOpenTimePicker = (item: ClinicAppointmentItem) => {
    setTimeTarget(item);
    setPickedTime(item.confirmedTime ?? '16:30');
  };

  const handleConfirmTimeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!timeTarget || !pickedTime.trim()) return;
    setSavingTime(true);
    try {
      if (authToken) {
        await new SehatiApiService({ authToken })
          .confirmAppointmentTime({
            lang,
            appointmentId: timeTarget.numericId,
            confirmedTime: pickedTime,
            status: 'confirmed',
          })
          .catch(() => {});
      }
      setItems((prev) =>
        prev.map((row) =>
          row.id === timeTarget.id
            ? { ...row, confirmedTime: pickedTime, state: 'confirmed' }
            : row,
        ),
      );
      onShowToast(`${c.timeSaved} (${pickedTime})`);
      setTimeTarget(null);
    } finally {
      setSavingTime(false);
    }
  };

  const handleOpenRxDialog = (item: ClinicAppointmentItem) => {
    setRxTarget(item);
    setRxTitle('');
    setRxMeds('');
    setRxAdvice('');
  };

  const handleSavePrescription = async (e: FormEvent) => {
    e.preventDefault();
    if (!rxTarget) return;
    const cleanTitle = rxTitle.trim();
    if (!cleanTitle) return;

    setSavingRx(true);
    try {
      const combinedDetails = [rxMeds.trim(), rxAdvice.trim()]
        .filter((part) => part.length > 0)
        .join('\n');

      if (authToken) {
        await new SehatiApiService({ authToken })
          .createMedicalRecord({
            lang,
            patientId: rxTarget.patientId,
            recordType: 'prescription',
            title: cleanTitle,
            details: combinedDetails,
            recordDate: rxTarget.appointmentDate,
          })
          .catch(() => {});
      }

      setItems((prev) =>
        prev.map((row) =>
          row.id === rxTarget.id
            ? {
                ...row,
                issuedPrescriptionTitle: cleanTitle,
                state: 'completed',
              }
            : row,
        ),
      );

      onPrescriptionCreated?.({
        appointmentId: rxTarget.id,
        patientName: rxTarget.patientName,
        doctorName: activeDoctor.name[lang],
        title: cleanTitle,
        medications: rxMeds.trim(),
        advice: rxAdvice.trim(),
      });

      onShowToast(c.rxSaved);
      setRxTarget(null);
    } finally {
      setSavingRx(false);
    }
  };

  const isDoctor = roleMode === 'doctor';

  return (
    <div className="space-y-6">
      {/* Clinic Staff Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">{c.title}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              <span>{activeDoctor?.name[lang] ?? ''}</span>
              {activeDoctor?.isPremium && <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />}
              <span aria-hidden="true">•</span>
              <span>{activeDoctor?.specialtyLabel[lang] ?? ''}</span>
            </p>
          </div>

          <div className="w-full md:w-72">
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name[lang]} — {d.specialtyLabel[lang]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          {/* Segmented Doctor vs Assistant Toggle */}
          <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setRoleMode('doctor')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                roleMode === 'doctor'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Stethoscope className="h-4 w-4" />
              <span>{c.doctorMode}</span>
            </button>
            <button
              type="button"
              onClick={() => setRoleMode('assistant')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                roleMode === 'assistant'
                  ? 'bg-[#0F766E] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Headset className="h-4 w-4" />
              <span>{c.assistantMode}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Mastercard Priority Toggle Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={mastercardFirst}
              onClick={() => setMastercardFirst((v) => !v)}
              className="flex min-h-[40px] items-center gap-3 text-start text-xs font-semibold text-[#0F172A] dark:text-slate-200"
            >
              <span>{c.masterPriority}</span>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  mastercardFirst ? 'bg-[#14B8A6]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    mastercardFirst
                      ? 'ltr:translate-x-6 rtl:-translate-x-6'
                      : 'ltr:translate-x-1 rtl:-translate-x-1'
                  }`}
                />
              </span>
            </button>

            {onOpenQrScanner && (
              <button
                type="button"
                onClick={onOpenQrScanner}
                className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
              >
                <QrCode className="h-4 w-4" />
                <span>{c.scanQrBtn}</span>
              </button>
            )}
          </div>
        </div>

        {!isDoctor && (
          <div className="mt-3 rounded-xl border border-[#14B8A6]/30 bg-[#ECFDF5] px-3.5 py-2 text-xs font-semibold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
            {c.assistantScope}
          </div>
        )}
      </div>

      {/* Appointments Queue */}
      <div className="space-y-3">
        {sortedItems.map((apt) => {
          const isMasterPaid = apt.payType === 'mastercardPaid';
          return (
            <article
              key={apt.id}
              className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {apt.patientName}
                    </div>
                    <div className="font-data mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                      {apt.appointmentDate} • {apt.preferredWindow} • {apt.patientPhone}
                      {apt.passCode ? ` • ${apt.passCode}` : ''}
                    </div>
                  </div>
                </div>

                <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#0F766E] dark:bg-teal-950/50 dark:text-teal-200">
                  {stateLabel(apt.state)}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    isMasterPaid
                      ? 'border-[#14B8A6]/40 bg-[#ECFDF5] text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200'
                      : 'border-slate-200 bg-[#F8FAFC] text-[#475569] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {isMasterPaid ? c.paidMaster : c.payArrival}
                </span>

                {apt.confirmedTime && (
                  <span className="font-data inline-flex items-center gap-1 rounded-lg border border-[#14B8A6]/40 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                    <Clock className="h-3.5 w-3.5" />
                    {apt.confirmedTime}
                  </span>
                )}
              </div>

              {apt.notes && (
                <p className="mt-2.5 text-xs text-[#475569] dark:text-slate-300">{apt.notes}</p>
              )}

              {apt.issuedPrescriptionTitle && (
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{apt.issuedPrescriptionTitle}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleOpenTimePicker(apt)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                  <Clock className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>{c.setTime}</span>
                </button>

                {isDoctor && (
                  <button
                    type="button"
                    onClick={() => handleOpenRxDialog(apt)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    <span>{c.addRx}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Confirm Time Modal */}
      {timeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setTimeTarget(null)}
        >
          <form
            onSubmit={handleConfirmTimeSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                {c.pickTimeTitle} • {timeTarget.patientName}
              </h3>
              <button
                type="button"
                onClick={() => setTimeTarget(null)}
                aria-label={dict.actions.close}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">
              <input
                type="time"
                required
                value={pickedTime}
                onChange={(e) => setPickedTime(e.target.value)}
                className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-base font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTimeTarget(null)}
                className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:text-slate-200"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={savingTime}
                className="min-h-[42px] rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
              >
                {c.setTime}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Doctor Add Prescription Dialog */}
      {rxTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setRxTarget(null)}
        >
          <form
            onSubmit={handleSavePrescription}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                {c.rxDialogTitle} • {rxTarget.patientName}
              </h3>
              <button
                type="button"
                onClick={() => setRxTarget(null)}
                aria-label={dict.actions.close}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  {c.rxTitle}
                </label>
                <input
                  type="text"
                  required
                  value={rxTitle}
                  onChange={(e) => setRxTitle(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  {c.rxMeds}
                </label>
                <textarea
                  rows={3}
                  value={rxMeds}
                  onChange={(e) => setRxMeds(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                  {c.rxAdvice}
                </label>
                <textarea
                  rows={2}
                  value={rxAdvice}
                  onChange={(e) => setRxAdvice(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRxTarget(null)}
                className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:text-slate-200"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={savingRx}
                className="min-h-[42px] rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60"
              >
                {c.saveRx}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
