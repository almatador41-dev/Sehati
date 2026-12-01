import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlarmPlus,
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  FileText,
  FlaskConical,
  Lock,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  LabResult,
  Language,
  PatientProfile,
  Prescription,
  VaccineRecord,
  VitalReading,
} from '../types/sehati';
import { t } from '../data/i18n';
import { SehatiApiService } from '../services/sehatiApi';
import { SehatiNotificationService } from '../services/sehatiServices';

interface PersonalNoteItem {
  id: number | string;
  title: string;
  details: string;
  recordType: string;
}

interface MedAlarmItem {
  id: number;
  medicineName: string;
  dosageNote: string;
  times: string[];
  enabled: boolean;
}

interface HealthRecordsViewProps {
  lang: Language;
  patient: PatientProfile;
  vitals: VitalReading[];
  labs: LabResult[];
  prescriptions: Prescription[];
  vaccines: VaccineRecord[];
  vaultLocked: boolean;
  authToken?: string | null;
  patientUserId?: number | null;
  onLockVault: () => void;
  onUnlockVault: () => void;
  onAddVital: (reading: Omit<VitalReading, 'id' | 'recordedAt'>) => void;
  onToggleRxReminder: (rxId: string) => void;
  onSendRxToPharmacy: (rxId: string) => void;
  onShowToast?: (msg: string) => void;
}

type RecordSubTab = 'vitals' | 'labs' | 'prescriptions' | 'vaccines';

export function HealthRecordsView({
  lang,
  patient,
  vitals,
  labs,
  prescriptions,
  vaccines,
  vaultLocked,
  authToken = null,
  patientUserId = null,
  onLockVault,
  onUnlockVault,
  onAddVital,
  onToggleRxReminder,
  onSendRxToPharmacy,
  onShowToast,
}: HealthRecordsViewProps) {
  const dict = t(lang);
  const [subTab, setSubTab] = useState<RecordSubTab>('vitals');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // Vitals form state
  const [systolic, setSystolic] = useState('120');
  const [diastolic, setDiastolic] = useState('78');
  const [heartRate, setHeartRate] = useState('70');
  const [glucose, setGlucose] = useState('98');
  const [weight, setWeight] = useState('76.2');
  const [savedNotice, setSavedNotice] = useState(false);
  const [vitalError, setVitalError] = useState(false);

  // Personal notes & daily medication alarms (MainShellScreen parity)
  const [personalNotes, setPersonalNotes] = useState<PersonalNoteItem[]>([
    {
      id: 1,
      title: 'روشتة التهاب الجيوب الأنفية (2026-11-20)',
      details: 'بخاخ أنفي + مسكن عند اللزوم لمدة 5 أيام',
      recordType: 'prescription',
    },
  ]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDetails, setNoteDetails] = useState('');
  const [medAlarms, setMedAlarms] = useState<MedAlarmItem[]>([
    {
      id: 10,
      medicineName: 'أموكسيسيلين 500 ملغ',
      dosageNote: 'كبسولة كل 12 ساعة (08:00 - 20:00)',
      times: ['08:00', '20:00'],
      enabled: true,
    },
  ]);
  const [showAlarmForm, setShowAlarmForm] = useState(false);
  const [alarmMedName, setAlarmMedName] = useState('');
  const [alarmTimes, setAlarmTimes] = useState('08:00, 20:00');

  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    const api = new SehatiApiService({ authToken });
    api
      .getMedicalRecords({ lang, scope: 'all' })
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const parsed: PersonalNoteItem[] = rows
          .map((r) => ({
            id: (r.id as number | string) ?? Math.random(),
            title: String(r.title ?? ''),
            details: String(r.details ?? ''),
            recordType: String(r.record_type ?? r.recordType ?? 'personal_note'),
          }))
          .filter((r) => r.title.length > 0);
        if (parsed.length > 0) setPersonalNotes(parsed);
      })
      .catch(() => {});

    api
      .getMedicationReminders({ lang })
      .then((rows) => {
        if (cancelled || rows.length === 0) return;
        const mapped: MedAlarmItem[] = rows.map((r) => {
          const timesArr = Array.isArray(r.timesOfDay)
            ? r.timesOfDay.filter((t): t is string => typeof t === 'string')
            : Array.isArray(r.times_of_day)
              ? r.times_of_day.filter((t): t is string => typeof t === 'string')
              : ['08:00'];
          const noteStr =
            typeof r.dosageNote === 'string' && r.dosageNote
              ? r.dosageNote
              : typeof r.dosage_note === 'string' && r.dosage_note
                ? r.dosage_note
                : timesArr.join(' - ');
          return {
            id: typeof r.id === 'number' ? r.id : Number(r.id) || Date.now(),
            medicineName: String(r.medicineName ?? r.medicine_name ?? ''),
            dosageNote: noteStr,
            times: timesArr,
            enabled: Boolean(r.isEnabled ?? r.is_enabled ?? true),
          };
        });
        const valid = mapped.filter((m) => m.medicineName.length > 0);
        if (valid.length > 0) {
          setMedAlarms(valid);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authToken, lang]);

  const handleAddPersonalNote = async (e: FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    if (!title) return;
    const details = noteDetails.trim();
    if (authToken) {
      await new SehatiApiService({ authToken })
        .createMedicalRecord({
          lang,
          patientId: patientUserId ?? 1,
          recordType: 'personal_note',
          title,
          details: details || undefined,
        })
        .catch(() => {});
    }
    setPersonalNotes((prev) => [
      { id: Date.now(), title, details, recordType: 'personal_note' },
      ...prev,
    ]);
    setNoteTitle('');
    setNoteDetails('');
    onShowToast?.(dict.records.noteSaved);
  };

  const handleAddMedAlarm = async (e: FormEvent) => {
    e.preventDefault();
    const med = alarmMedName.trim();
    if (!med) return;
    const parsedTimes = alarmTimes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const finalTimes = parsedTimes.length > 0 ? parsedTimes : ['08:00'];
    let remId = Date.now() % 100000;
    if (authToken) {
      try {
        const created = await new SehatiApiService({ authToken }).createMedicationReminder({
          lang,
          medicineName: med,
          timesOfDay: finalTimes,
        });
        if (typeof created.id === 'number') {
          remId = created.id;
        }
      } catch {
        // fallback to local id
      }
    }
    await SehatiNotificationService.showImmediateReminder({
      id: remId,
      title: med,
      body: finalTimes.join(' - '),
    });
    setMedAlarms((prev) => [
      ...prev,
      {
        id: remId,
        medicineName: med,
        dosageNote: finalTimes.join(' - '),
        times: finalTimes,
        enabled: true,
      },
    ]);
    setAlarmMedName('');
    setAlarmTimes('08:00, 20:00');
    setShowAlarmForm(false);
    onShowToast?.(dict.records.alarmSaved);
  };

  const handleUnlockSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === '1234') {
      setPinError(false);
      setPinInput('');
      onUnlockVault();
    } else {
      setPinError(true);
    }
  };

  const handleSaveVital = (e: FormEvent) => {
    e.preventDefault();
    setVitalError(false);
    const sys = Number(systolic);
    const dia = Number(diastolic);
    const hr = Number(heartRate);
    const glu = Number(glucose);
    const wt = Number(weight);
    if (
      !Number.isFinite(sys) ||
      !Number.isFinite(dia) ||
      !Number.isFinite(hr) ||
      !Number.isFinite(glu) ||
      !Number.isFinite(wt) ||
      sys <= 0 ||
      dia <= 0 ||
      hr <= 0 ||
      glu <= 0 ||
      wt <= 0
    ) {
      setVitalError(true);
      return;
    }
    onAddVital({
      systolic: sys,
      diastolic: dia,
      heartRate: hr,
      glucoseMgDl: glu,
      weightKg: wt,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3500);
  };

  if (vaultLocked) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#0F172A] dark:text-white">
          {dict.records.vaultLockedHeading}
        </h1>
        <p className="mt-2 text-sm text-[#475569] dark:text-slate-300">
          {dict.records.vaultLockedBody}
        </p>

        <form onSubmit={handleUnlockSubmit} className="mt-6 space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              setPinError(false);
            }}
            placeholder={dict.records.pinPlaceholder}
            className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-center text-base tracking-widest text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {pinError && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {dict.records.wrongPin}
            </p>
          )}
          <button
            type="submit"
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
          >
            <Unlock className="h-4 w-4" />
            <span>{dict.records.unlockBtn}</span>
          </button>
        </form>
      </div>
    );
  }

  const subTabs: { id: RecordSubTab; label: string; icon: typeof Activity }[] = [
    { id: 'vitals', label: dict.records.tabs.vitals, icon: Activity },
    { id: 'labs', label: dict.records.tabs.labs, icon: FlaskConical },
    { id: 'prescriptions', label: dict.records.tabs.prescriptions, icon: Pill },
    { id: 'vaccines', label: dict.records.tabs.vaccines, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-8">
      {/* Header + Vault Lock Button */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl dark:text-white">
            {dict.records.title}
          </h1>
          <p className="max-w-2xl text-sm text-[#475569] dark:text-slate-300">
            {dict.records.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onLockVault}
          className="inline-flex min-h-[42px] items-center gap-2 self-start whitespace-nowrap rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Lock className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
          <span>{dict.records.vaultLock}</span>
        </button>
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-800">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#0F766E] text-white dark:bg-[#0F766E]'
                  : 'border border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A] hover:bg-[#ECFDF5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Vitals Logging & History */}
      {subTab === 'vitals' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveVital}
            className="space-y-4 rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
              {dict.records.logVitalsTitle}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.records.systolic}
                </label>
                <input
                  type="number"
                  min={60}
                  max={250}
                  value={systolic}
                  onChange={(e) => setSystolic(e.target.value)}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.records.diastolic}
                </label>
                <input
                  type="number"
                  min={40}
                  max={160}
                  value={diastolic}
                  onChange={(e) => setDiastolic(e.target.value)}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.records.heartRate}
                </label>
                <input
                  type="number"
                  min={35}
                  max={210}
                  value={heartRate}
                  onChange={(e) => setHeartRate(e.target.value)}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.records.glucose}
                </label>
                <input
                  type="number"
                  min={40}
                  max={500}
                  value={glucose}
                  onChange={(e) => setGlucose(e.target.value)}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.records.weight}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={20}
                  max={300}
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {vitalError && (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B91C1C] dark:text-rose-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{dict.records.vitalsInvalidError}</span>
              </div>
            )}

            {savedNotice && (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                <CheckCircle2 className="h-4 w-4" />
                <span>{dict.records.vitalsSaved}</span>
              </div>
            )}

            <button
              type="submit"
              className="min-h-[46px] w-full rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
            >
              {dict.records.saveVitals}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-base font-bold text-[#0F172A] dark:text-white">
              {dict.records.vitalsHistory}
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#475569] dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-3 text-start font-semibold">{dict.appointments.dateLabel}</th>
                    <th className="pb-3 text-start font-semibold">{dict.home.bpLabel}</th>
                    <th className="pb-3 text-start font-semibold">{dict.home.hrLabel}</th>
                    <th className="pb-3 text-start font-semibold">{dict.home.glucoseLabel}</th>
                    <th className="pb-3 text-start font-semibold">{dict.home.bmiLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {vitals.map((v) => (
                    <tr key={v.id}>
                      <td className="font-data py-3.5 text-[#475569] dark:text-slate-300">
                        {v.recordedAt}
                      </td>
                      <td className="font-data py-3.5 font-semibold text-[#0F172A] dark:text-white">
                        {v.systolic}/{v.diastolic}
                      </td>
                      <td className="font-data py-3.5 text-[#0F172A] dark:text-slate-200">
                        {v.heartRate} bpm
                      </td>
                      <td className="font-data py-3.5 text-[#0F172A] dark:text-slate-200">
                        {v.glucoseMgDl} mg/dL
                      </td>
                      <td className="font-data py-3.5 text-[#0F172A] dark:text-slate-200">
                        {v.weightKg} kg
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Lab Results */}
      {subTab === 'labs' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {labs.map((lab) => {
            const isNormal = lab.status === 'normal';
            return (
              <article
                key={lab.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#475569] dark:text-slate-400">
                        {lab.category[lang]} · <span className="font-data">{lab.date}</span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-[#0F172A] dark:text-white">
                        {lab.testName[lang]}
                      </h3>
                    </div>

                    <div className="text-end shrink-0">
                      <div className="font-data text-2xl font-bold text-[#0F172A] dark:text-white">
                        {lab.value}{' '}
                        <span className="text-xs font-normal text-[#475569]">{lab.unit}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        isNormal
                          ? 'text-[#0F766E] dark:text-[#14B8A6]'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isNormal ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" />
                      )}
                      {isNormal ? dict.home.normalStatus : dict.home.attentionStatus}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-[#475569] dark:text-slate-300">
                      {dict.records.refRange}:{' '}
                      <span className="font-data">{lab.referenceRange}</span>
                    </span>
                  </div>

                  <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-[#475569] dark:border-slate-800 dark:text-slate-300">
                    {lab.notes[lang]}
                  </p>
                </div>

                <div className="mt-3 text-xs text-[#475569] dark:text-slate-400">
                  {dict.records.orderedBy}: {lab.orderedBy[lang]}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Tab 3: Prescriptions, Personal Notes & Daily Alarms */}
      {subTab === 'prescriptions' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {prescriptions.map((rx) => (
              <article
                key={rx.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                        {rx.medicationName[lang]}
                      </h3>
                      <div className="font-data mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                        {rx.genericName} · {rx.scheduleTime}
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-[#475569] dark:text-slate-300">
                    {rx.frequency[lang]}
                  </p>

                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-[#475569] dark:border-slate-800 dark:text-slate-400">
                    <div>
                      {dict.records.orderedBy}: {rx.prescribedBy[lang]}
                    </div>
                    <div className="font-data font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                      {rx.refillsRemaining} {dict.records.refillsLeft}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onSendRxToPharmacy(rx.id)}
                    className="min-h-[46px] flex-1 whitespace-nowrap rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] dark:bg-[#0F766E] dark:hover:bg-[#14B8A6]"
                  >
                    {dict.records.sendToPharmacy}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleRxReminder(rx.id)}
                    aria-label={dict.notifications.title}
                    className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[#0F172A] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {rx.reminderEnabled ? (
                      <Bell className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    ) : (
                      <BellOff className="h-4 w-4 text-[#475569]" />
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Personal Medical Records & Notes */}
            <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                {dict.records.personalNotesTitle}
              </h2>

              <form onSubmit={handleAddPersonalNote} className="space-y-3">
                <input
                  type="text"
                  required
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder={dict.records.recordTitleHint}
                  className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="text"
                  value={noteDetails}
                  onChange={(e) => setNoteDetails(e.target.value)}
                  placeholder={dict.records.recordDetailsHint}
                  className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{dict.records.addRecordBtn}</span>
                  </button>
                </div>
              </form>

              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-800 dark:border-slate-800">
                {personalNotes.map((rec) => (
                  <div key={rec.id} className="flex items-start gap-3 py-3">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                        {rec.title}
                      </div>
                      {rec.details && (
                        <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                          {rec.details}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Daily Medication Reminders & Alarms */}
            <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  {dict.records.alarmsTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAlarmForm((v) => !v)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:border-teal-900 dark:bg-teal-950/60 dark:text-[#14B8A6]"
                >
                  <AlarmPlus className="h-4 w-4" />
                  <span>{dict.records.addAlarmBtn}</span>
                </button>
              </div>

              {showAlarmForm && (
                <form
                  onSubmit={handleAddMedAlarm}
                  className="space-y-3 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5]/60 p-4 dark:border-teal-900 dark:bg-teal-950/20"
                >
                  <input
                    type="text"
                    required
                    value={alarmMedName}
                    onChange={(e) => setAlarmMedName(e.target.value)}
                    placeholder={dict.records.medNameHint}
                    className="min-h-[42px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <input
                    type="text"
                    value={alarmTimes}
                    onChange={(e) => setAlarmTimes(e.target.value)}
                    placeholder={dict.records.medTimesHint}
                    className="font-data min-h-[42px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAlarmForm(false)}
                      className="min-h-[38px] rounded-xl px-3 text-xs font-semibold text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {dict.actions.cancel}
                    </button>
                    <button
                      type="submit"
                      className="min-h-[38px] rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#0D655E]"
                    >
                      {dict.records.saveAlarmBtn}
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {medAlarms.map((rem) => (
                  <div
                    key={rem.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                        {rem.medicineName}
                      </div>
                      <div className="font-data mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                        {rem.dosageNote}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.enabled}
                      aria-label={rem.medicineName}
                      onClick={() => {
                        const next = !rem.enabled;
                        setMedAlarms((prev) =>
                          prev.map((item) =>
                            item.id === rem.id ? { ...item, enabled: next } : item,
                          ),
                        );
                        if (!next) {
                          SehatiNotificationService.cancelReminder(rem.id);
                        }
                        if (authToken) {
                          void new SehatiApiService({ authToken })
                            .toggleMedicationReminder({
                              lang,
                              reminderId: rem.id,
                              isEnabled: next,
                            })
                            .catch(() => {});
                        }
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        rem.enabled ? 'bg-[#14B8A6]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          rem.enabled
                            ? 'ltr:translate-x-6 rtl:-translate-x-6'
                            : 'ltr:translate-x-1 rtl:-translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Tab 4: Immunizations & Allergies */}
      {subTab === 'vaccines' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 pb-4">
              <ShieldAlert className="h-5 w-5 text-amber-700 dark:text-amber-400" />
              <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                {dict.records.allergiesHeading}
              </h2>
            </div>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {patient.allergies.map((allergy, idx) => (
                <li
                  key={idx}
                  className="py-3 text-sm font-medium text-[#0F172A] dark:text-slate-200"
                >
                  {allergy[lang]}
                </li>
              ))}
            </ul>

            <div className="mt-4 border-t border-slate-100 pt-4 text-xs text-[#475569] dark:border-slate-800 dark:text-slate-400">
              {patient.insuranceProvider[lang]}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-[#FFFFFF] p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="pb-4 text-base font-bold text-[#0F172A] dark:text-white">
              {dict.records.vaccinesHeading}
            </h2>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {vaccines.map((vac) => (
                <div
                  key={vac.id}
                  className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {vac.name[lang]}
                    </div>
                    <div className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                      {vac.dose[lang]} · {vac.facility[lang]}
                    </div>
                  </div>
                  <div className="text-start sm:text-end shrink-0">
                    <div className="font-data text-xs font-semibold text-[#0F172A] dark:text-slate-200">
                      {vac.date}
                    </div>
                    <div className="font-data text-[11px] text-[#475569] dark:text-slate-400">
                      {dict.records.lotLabel}: {vac.lotNumber}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
