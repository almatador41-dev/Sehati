import { useState } from 'react';
import { Bell, Calendar, Pill, X } from 'lucide-react';
import type { Appointment, Language, Prescription } from '../types/sehati';
import { t } from '../data/i18n';
import { SehatiNotificationService } from '../services/sehatiServices';

interface ReminderDrawerProps {
  lang: Language;
  appointments: Appointment[];
  prescriptions: Prescription[];
  onClose: () => void;
}

export function ReminderDrawer({
  lang,
  appointments,
  prescriptions,
  onClose,
}: ReminderDrawerProps) {
  const dict = t(lang);
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default',
  );
  const [testBanner, setTestBanner] = useState<string | null>(null);

  const activeAppointments = appointments.filter(
    (a) => a.status === 'upcoming' && a.reminderEnabled,
  );
  const activeMeds = prescriptions.filter((p) => p.reminderEnabled);

  const handleRequestPermission = async () => {
    const result = await SehatiNotificationService.init();
    if (result !== 'unsupported') {
      setPermission(result);
    }
  };

  const handleSendTest = async () => {
    const sentNative = await SehatiNotificationService.showImmediateReminder({
      id: 901,
      title: dict.notifications.testSentTitle,
      body: dict.notifications.testSentBody,
    });
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
    setTestBanner(
      sentNative
        ? dict.notifications.testSentBody
        : `${dict.notifications.testSentTitle}: ${dict.notifications.testSentBody}`,
    );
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
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-[#FFFFFF] p-6 shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 text-base font-bold text-[#0F172A] dark:text-white">
            <Bell className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>{dict.notifications.title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.actions.close}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-xs text-[#475569] dark:text-slate-300">
            {permission === 'granted'
              ? dict.notifications.permissionGranted
              : dict.notifications.permissionPrompt}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {permission !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestPermission}
                className="min-h-[42px] rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D655E] dark:bg-[#0F766E]"
              >
                {dict.actions.enableNotifications}
              </button>
            )}
            <button
              type="button"
              onClick={handleSendTest}
              className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {dict.actions.testReminder}
            </button>
          </div>
          {testBanner && (
            <div className="mt-3 rounded-xl bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#0F766E] dark:bg-teal-950/60 dark:text-teal-200">
              {testBanner}
            </div>
          )}
        </div>

        <div className="mt-5">
          <h3 className="text-xs font-semibold text-[#475569] dark:text-slate-400">
            {dict.notifications.upcomingReminders}
          </h3>
          <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {activeAppointments.map((apt) => (
              <div key={apt.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                  <div>
                    <div className="font-semibold text-[#0F172A] dark:text-white">
                      {apt.doctorName[lang]}
                    </div>
                    <div className="text-[#475569] dark:text-slate-400">
                      {apt.clinic[lang]}
                    </div>
                  </div>
                </div>
                <span className="font-data shrink-0 text-[#0F172A] dark:text-slate-300">
                  {apt.date} · {apt.time}
                </span>
              </div>
            ))}

            {activeMeds.map((rx) => (
              <div key={rx.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Pill className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                  <div>
                    <div className="font-semibold text-[#0F172A] dark:text-white">
                      {rx.medicationName[lang]}
                    </div>
                    <div className="text-[#475569] dark:text-slate-400">
                      {rx.frequency[lang]}
                    </div>
                  </div>
                </div>
                <span className="font-data shrink-0 text-[#0F172A] dark:text-slate-300">
                  {rx.scheduleTime}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
