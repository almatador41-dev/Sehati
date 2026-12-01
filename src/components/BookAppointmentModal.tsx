import { useEffect, useState, type FormEvent } from 'react';
import {
  Banknote,
  Building2,
  Calendar,
  Check,
  CreditCard,
  Loader2,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import type { Appointment, Doctor, Language, VisitType } from '../types/sehati';
import type { SavedPaymentMethod } from '../services/sehatiApi';
import { t } from '../data/i18n';
import { PremiumBlueBadge } from './PremiumBlueBadge';

interface BookAppointmentModalProps {
  lang: Language;
  doctors: Doctor[];
  initialDoctor: Doctor;
  initialSlot?: string;
  editingAppointment?: Appointment | null;
  paymentMethods?: SavedPaymentMethod[];
  onOpenAddCard?: (doctor: Doctor) => void;
  onClose: () => void;
  onConfirm: (payload: {
    doctor: Doctor;
    date: string;
    time: string;
    visitType: VisitType;
    reason: string;
    reminderEnabled: boolean;
    paymentMethod: 'mastercard_online' | 'pay_on_arrival';
    paymentMethodId?: string;
    editingId?: string;
  }) => Promise<void> | void;
}

const PREFERRED_WINDOWS = ['09:00-12:00', '16:00-18:00', '18:00-20:30'] as const;

const UPCOMING_DATES = [
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
  '2026-12-07',
];

function doctorFeeIqd(doctor: Doctor): number {
  return doctor.feeIqd ?? doctor.feeSar * 100;
}

export function BookAppointmentModal({
  lang,
  doctors,
  initialDoctor,
  initialSlot,
  editingAppointment,
  paymentMethods = [],
  onOpenAddCard,
  onClose,
  onConfirm,
}: BookAppointmentModalProps) {
  const dict = t(lang);
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    editingAppointment?.doctorId ?? initialDoctor.id,
  );
  const doctor = doctors.find((d) => d.id === selectedDoctorId) ?? initialDoctor;

  const [date, setDate] = useState(editingAppointment?.date ?? UPCOMING_DATES[0]);
  const [preferredWindow, setPreferredWindow] = useState<string>(
    editingAppointment?.time ?? initialSlot ?? '16:00-18:00',
  );
  const [visitType, setVisitType] = useState<VisitType>(
    editingAppointment?.visitType ?? 'in_person',
  );
  const [notes, setNotes] = useState(editingAppointment?.reason ?? '');
  const [reminderEnabled, setReminderEnabled] = useState(
    editingAppointment?.reminderEnabled ?? true,
  );
  const [paymentMethod, setPaymentMethod] = useState<'mastercard_online' | 'pay_on_arrival'>(
    paymentMethods.length > 0 ? 'mastercard_online' : 'pay_on_arrival',
  );
  const [selectedCardId, setSelectedCardId] = useState<string>(
    paymentMethods.find((c) => c.is_default)?.id ?? paymentMethods[0]?.id ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (paymentMethods.length === 0) {
      setSelectedCardId('');
      return;
    }
    const stillExists = paymentMethods.some((c) => c.id === selectedCardId);
    if (!stillExists) {
      setSelectedCardId(
        paymentMethods.find((c) => c.is_default)?.id ?? paymentMethods[0].id,
      );
    }
  }, [paymentMethods, selectedCardId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!editingAppointment && paymentMethod === 'mastercard_online' && !selectedCardId) {
      setErrorMsg(dict.portal.cardPaymentRequiresCardError);
      return;
    }
    setSubmitting(true);
    try {
      await onConfirm({
        doctor,
        date,
        time: preferredWindow,
        visitType: doctor.supportsTelehealth ? visitType : 'in_person',
        reason: notes.trim(),
        reminderEnabled,
        paymentMethod,
        paymentMethodId:
          paymentMethod === 'mastercard_online' && selectedCardId
            ? selectedCardId
            : undefined,
        editingId: editingAppointment?.id,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : dict.portal.genericLoginError);
    } finally {
      setSubmitting(false);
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
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#F8FAFC] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-1.5 text-lg font-bold text-[#0F172A] dark:text-white">
              <span>{editingAppointment ? dict.actions.reschedule : doctor.name[lang]}</span>
              {!editingAppointment && doctor.isPremium && <PremiumBlueBadge lang={lang} />}
            </h2>
            <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
              {dict.appointments.modalTitle}
            </p>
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

        {/* Doctor Summary Card matching DoctorBookingScreen */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#FFFFFF] p-3.5 shadow-xs dark:border-slate-700 dark:bg-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-white">
                <span className="truncate">{doctor.name[lang]}</span>
                {doctor.isPremium && <PremiumBlueBadge lang={lang} sizeClass="h-4 w-4" />}
              </div>
              <div className="mt-0.5 truncate text-xs text-[#475569] dark:text-slate-300">
                {doctor.specialtyLabel[lang]} • {doctor.clinic[lang]}
              </div>
            </div>
          </div>
          <div className="font-data shrink-0 text-sm font-bold text-[#0F766E] dark:text-[#14B8A6]">
            {doctorFeeIqd(doctor).toLocaleString()} {dict.portal.iqdLabel}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Doctor Selector */}
          {!editingAppointment && (
            <div>
              <select
                value={selectedDoctorId}
                onChange={(e) => {
                  const nextDoc = doctors.find((d) => d.id === e.target.value);
                  setSelectedDoctorId(e.target.value);
                  if (nextDoc && !nextDoc.supportsTelehealth) {
                    setVisitType('in_person');
                  }
                }}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm font-semibold text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name[lang]} — {d.specialtyLabel[lang]}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Horizontal Date Scroller */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>{dict.appointments.dateLabel}</span>
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {UPCOMING_DATES.map((d) => {
                const active = date === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDate(d)}
                    className={`font-data min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#0F766E]'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preferred Time Windows (ChoiceChips from DoctorBookingScreen + doctor slots) */}
          <div>
            <label className="mb-2 block text-xs font-bold text-[#0F172A] dark:text-slate-200">
              {dict.portal.preferredWindowLabel}
            </label>
            <div className="flex flex-wrap gap-2">
              {PREFERRED_WINDOWS.map((w) => {
                const active = preferredWindow === w;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPreferredWindow(w)}
                    className={`font-data min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/50 dark:text-teal-200'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#ECFDF5]/60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {doctor.availableSlots.map((slot) => {
                const active = preferredWindow === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setPreferredWindow(slot)}
                    className={`font-data min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#0F766E]'
                        : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visit Type */}
          <div>
            <label className="mb-2 block text-xs font-bold text-[#0F172A] dark:text-slate-200">
              {dict.appointments.visitTypeLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVisitType('in_person')}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  visitType === 'in_person'
                    ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/40 dark:text-teal-200'
                    : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Building2 className="h-4 w-4" />
                <span>{dict.appointments.visitTypes.in_person}</span>
              </button>

              <button
                type="button"
                disabled={!doctor.supportsTelehealth}
                onClick={() => setVisitType('telehealth')}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
                  visitType === 'telehealth'
                    ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/40 dark:text-teal-200'
                    : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Video className="h-4 w-4" />
                <span>{dict.appointments.visitTypes.telehealth}</span>
              </button>
            </div>
          </div>

          {/* Payment Method matching DoctorBookingScreen RadioListTiles */}
          {!editingAppointment && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#0F172A] dark:text-slate-200">
                {dict.portal.paymentMethodLabel}
              </label>

              <div className="space-y-2">
                <label
                  className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    paymentMethod === 'mastercard_online'
                      ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] dark:border-[#14B8A6] dark:bg-teal-950/40 dark:text-white'
                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="booking-payment-method"
                    checked={paymentMethod === 'mastercard_online'}
                    onChange={() => setPaymentMethod('mastercard_online')}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <CreditCard className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>{dict.portal.mastercardOnlineOption}</span>
                </label>

                <label
                  className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    paymentMethod === 'pay_on_arrival'
                      ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] dark:border-[#14B8A6] dark:bg-teal-950/40 dark:text-white'
                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="booking-payment-method"
                    checked={paymentMethod === 'pay_on_arrival'}
                    onChange={() => setPaymentMethod('pay_on_arrival')}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <Banknote className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>{dict.portal.payOnArrivalOption}</span>
                </label>
              </div>

              {paymentMethod === 'mastercard_online' && (
                <div className="pt-1">
                  {paymentMethods.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpenAddCard?.(doctor)}
                      className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-[#FFFFFF] px-4 py-2.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#ECFDF5] dark:border-[#14B8A6] dark:bg-slate-800 dark:text-[#14B8A6] dark:hover:bg-teal-950/40"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>{dict.portal.addCardFirstBtn}</span>
                    </button>
                  ) : (
                    <div className="space-y-1.5">
                      {paymentMethods.map((c) => {
                        const isSelected = selectedCardId === c.id;
                        return (
                          <label
                            key={c.id}
                            className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                              isSelected
                                ? 'border-[#0F766E] bg-[#ECFDF5] dark:border-[#14B8A6] dark:bg-teal-950/40'
                                : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="radio"
                                name="booking-saved-card"
                                checked={isSelected}
                                onChange={() => setSelectedCardId(c.id)}
                                className="h-4 w-4 accent-[#0F766E]"
                              />
                              <span className="font-data font-semibold text-[#0F172A] dark:text-white">
                                {c.label} •••• {c.last4}
                              </span>
                            </div>
                            {c.expiry_label && (
                              <span className="font-data text-[11px] text-[#475569] dark:text-slate-400">
                                {c.expiry_label}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Notes field */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#0F172A] dark:text-slate-200">
              {dict.portal.bookingNotesLabel}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={dict.portal.bookingNotesPlaceholder}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#475569]/70 focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {/* Local Reminder Opt-in */}
          <button
            type="button"
            onClick={() => setReminderEnabled((v) => !v)}
            className="flex min-h-[44px] w-full items-center gap-3 text-start text-xs font-medium text-[#0F172A] dark:text-slate-200"
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                reminderEnabled
                  ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6]'
                  : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-slate-600 dark:bg-slate-900'
              }`}
            >
              {reminderEnabled && <Check className="h-3.5 w-3.5" />}
            </span>
            <span>{dict.appointments.reminderCheckbox}</span>
          </button>

          {errorMsg && (
            <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] disabled:opacity-60 dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {editingAppointment ? dict.actions.confirm : dict.portal.submitBookingBtn}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
