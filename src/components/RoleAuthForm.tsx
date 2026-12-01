import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  FileImage,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Stethoscope,
  Store,
  Upload,
  User,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  PREMIUM_SUBSCRIPTION_PLANS,
  SehatiApiException,
  SehatiApiService,
  type AuthUserProfile,
  type PremiumPlanId,
} from '../services/sehatiApi';
import { MapLocationPicker } from './MapLocationPicker';
import { ForgotPasswordView } from './ForgotPasswordView';

export type EntryRole = 'patient' | 'doctor' | 'pharmacy';

interface RoleAuthFormProps {
  lang: Language;
  initialRole?: EntryRole;
  initialMode?: 'login' | 'register' | 'forgot';
  roleSelectionVersion?: number;
  onRoleChange?: (role: EntryRole) => void;
  onSelectLang: (lang: Language) => void;
  onAuthenticated: (token: string, user: AuthUserProfile) => void;
  onOwnerChipClick?: (hasEnvAdmin: boolean, adminClaimed: boolean) => void;
  showLanguageSwitcher?: boolean;
  showDemoBar?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ALLOWED_REGEX = /^[+\d][\d\s()-]{5,23}$/;

function isValidPhoneValue(raw: string): boolean {
  const trimmed = raw.trim();
  if (!PHONE_ALLOWED_REGEX.test(trimmed)) return false;
  const digits = trimmed.replace(/\D+/g, '');
  return digits.length >= 6 && digits.length <= 18;
}

function isValidCoordinates(c: { lat: number; lng: number }): boolean {
  return (
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lng >= -180 &&
    c.lng <= 180
  );
}

const SPECIALTY_OPTIONS = [
  'cardiology',
  'pediatrics',
  'dermatology',
  'internal',
  'ophthalmology',
  'orthopedics',
  'gynecology',
  'dentistry',
  'ent',
] as const;

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Invalid image file'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || 600) * scale));
        const height = Math.max(1, Math.round((img.height || 400) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function RoleAuthForm({
  lang,
  initialRole = 'patient',
  initialMode = 'login',
  roleSelectionVersion = 0,
  onRoleChange,
  onSelectLang,
  onAuthenticated,
  onOwnerChipClick,
  showLanguageSwitcher = true,
  showDemoBar = true,
}: RoleAuthFormProps) {
  const dict = t(lang);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [role, setRole] = useState<EntryRole>(initialRole);

  // Sync external initial role selection when user clicks a role card on FirstRunPortal
  useEffect(() => {
    setRole(initialRole);
    setErrorMsg(null);
    setFieldErrors({});
    if (roleSelectionVersion > 0) {
      setAuthMode((prev) => (prev === 'forgot' ? 'register' : prev));
    }
  }, [initialRole, roleSelectionVersion]);

  // Shared credentials (keep phone empty on initial register to prevent demo phone collision)
  const [phone, setPhone] = useState(
    initialMode === 'register'
      ? ''
      : initialRole === 'doctor'
        ? '07701111111'
        : initialRole === 'pharmacy'
          ? '07702222222'
          : '07700000000',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [obscurePassword, setObscurePassword] = useState(true);

  // Client (العميل) fields
  const [clientFullName, setClientFullName] = useState('');
  const [clientAge, setClientAge] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  // Doctor (طبيب) fields
  const [doctorFullName, setDoctorFullName] = useState('');
  const [doctorAge, setDoctorAge] = useState('');
  const [doctorSpecialty, setDoctorSpecialty] = useState<string>('cardiology');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [doctorLicenseImg, setDoctorLicenseImg] = useState('');
  const [doctorLicenseName, setDoctorLicenseName] = useState('');
  const [doctorCoords, setDoctorCoords] = useState<{ lat: number; lng: number }>({
    lat: 33.76,
    lng: 44.63,
  });

  // Pharmacy (صيدلية) fields
  const [pharmacyName, setPharmacyName] = useState('');
  const [pharmacyOwnerName, setPharmacyOwnerName] = useState('');
  const [pharmacyPhone, setPharmacyPhone] = useState('');
  const [pharmacyAddress, setPharmacyAddress] = useState('');
  const [pharmacyDistrict, setPharmacyDistrict] = useState('');
  const [pharmacy24h, setPharmacy24h] = useState(false);
  const [pharmacyLicenseImg, setPharmacyLicenseImg] = useState('');
  const [pharmacyLicenseName, setPharmacyLicenseName] = useState('');
  const [pharmacyCoords, setPharmacyCoords] = useState<{ lat: number; lng: number }>({
    lat: 33.76,
    lng: 44.63,
  });

  // Subscription tier for Doctor & Pharmacy
  const [entryTier, setEntryTier] = useState<'free' | PremiumPlanId>('free');
  const [cardNumber, setCardNumber] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<{
    admin_claimed: boolean;
    env_admin_configured: boolean;
  } | null>(null);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setErrorMsg(null);
  };

  useEffect(() => {
    new SehatiApiService()
      .getAuthStatus()
      .then(setAdminStatus)
      .catch(() => {});
  }, []);

  const switchAuthMode = (nextMode: 'login' | 'register') => {
    const demoPhones = new Set(['07700000000', '07701111111', '07702222222']);
    if (nextMode === 'register' && demoPhones.has(phone.trim())) {
      setPhone('');
    } else if (nextMode === 'login' && !phone.trim()) {
      setPhone(
        role === 'doctor'
          ? '07701111111'
          : role === 'pharmacy'
            ? '07702222222'
            : '07700000000',
      );
    }
    setAuthMode(nextMode);
    setErrorMsg(null);
    setFieldErrors({});
    setSuccessMsg(null);
  };

  const handleSelectRole = (nextRole: EntryRole) => {
    setRole(nextRole);
    onRoleChange?.(nextRole);
    setErrorMsg(null);
    setFieldErrors({});
    if (authMode === 'login') {
      setPhone(
        nextRole === 'doctor'
          ? '07701111111'
          : nextRole === 'pharmacy'
            ? '07702222222'
            : '07700000000',
      );
    }
  };

  const handleLicenseFileChange = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'doctor' | 'pharmacy',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const errKey = target === 'doctor' ? 'doctorLicense' : 'pharmacyLicense';
    clearFieldError(errKey);

    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setFieldErrors((prev) => ({ ...prev, [errKey]: dict.portal.licenseFileTypeError }));
      setErrorMsg(dict.portal.licenseFileTypeError);
      e.target.value = '';
      return;
    }

    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      if (target === 'doctor') {
        setDoctorLicenseImg(dataUrl);
        setDoctorLicenseName(file.name);
      } else {
        setPharmacyLicenseImg(dataUrl);
        setPharmacyLicenseName(file.name);
      }
    } catch {
      setFieldErrors((prev) => ({ ...prev, [errKey]: dict.portal.licenseFileTypeError }));
      setErrorMsg(dict.portal.licenseFileTypeError);
    } finally {
      e.target.value = '';
    }
  };

  const handleLoginOrRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors: Record<string, string> = {};

    if (authMode === 'login') {
      if (!isValidPhoneValue(cleanPhone) && !EMAIL_REGEX.test(cleanPhone)) {
        nextErrors.phone = dict.portal.phoneError;
      }
      if (!password || password.length < 6) {
        nextErrors.password = dict.portal.passwordError;
      }
      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        setErrorMsg(nextErrors.phone ?? nextErrors.password ?? dict.portal.genericLoginError);
        return;
      }
    } else {
      if (role === 'patient') {
        const ageNum = Number(clientAge);
        if (clientFullName.trim().length < 3) {
          nextErrors.clientFullName = dict.portal.patientSignupError;
        }
        if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
          nextErrors.clientAge = dict.portal.patientSignupError;
        }
        if (clientAddress.trim().length < 3) {
          nextErrors.clientAddress = dict.portal.patientSignupError;
        }
      } else if (role === 'doctor') {
        const ageNum = Number(doctorAge);
        if (doctorFullName.trim().length < 3) {
          nextErrors.doctorFullName = dict.portal.doctorSignupError;
        }
        if (!Number.isInteger(ageNum) || ageNum < 22 || ageNum > 95) {
          nextErrors.doctorAge = dict.portal.doctorSignupError;
        }
        if (!SPECIALTY_OPTIONS.includes(doctorSpecialty as (typeof SPECIALTY_OPTIONS)[number])) {
          nextErrors.doctorSpecialty = dict.portal.doctorSignupError;
        }
        if (clinicName.trim().length < 2) {
          nextErrors.clinicName = dict.portal.clinicNameRequiredError;
        }
        if (!isValidPhoneValue(clinicPhone)) {
          nextErrors.clinicPhone = dict.portal.phoneError;
        }
        if (clinicAddress.trim().length < 3) {
          nextErrors.clinicAddress = dict.portal.doctorSignupError;
        }
        if (!doctorLicenseImg) {
          nextErrors.doctorLicense = dict.portal.licenseRequiredError;
        }
        if (!isValidCoordinates(doctorCoords)) {
          nextErrors.doctorCoords = dict.portal.coordinatesInvalidError;
        }
      } else {
        if (pharmacyName.trim().length < 2) {
          nextErrors.pharmacyName = dict.portal.pharmacySignupError;
        }
        if (pharmacyOwnerName.trim().length < 2) {
          nextErrors.pharmacyOwnerName = dict.portal.pharmacySignupError;
        }
        if (!isValidPhoneValue(pharmacyPhone)) {
          nextErrors.pharmacyPhone = dict.portal.phoneError;
        }
        if (pharmacyAddress.trim().length < 3) {
          nextErrors.pharmacyAddress = dict.portal.pharmacySignupError;
        }
        if (pharmacyDistrict.trim().length < 2) {
          nextErrors.pharmacyDistrict = dict.portal.districtRequiredError;
        }
        if (!pharmacyLicenseImg) {
          nextErrors.pharmacyLicense = dict.portal.licenseRequiredError;
        }
        if (!isValidCoordinates(pharmacyCoords)) {
          nextErrors.pharmacyCoords = dict.portal.coordinatesInvalidError;
        }
      }

      if ((role === 'doctor' || role === 'pharmacy') && entryTier !== 'free' && cardNumber.trim()) {
        const cardDigits = cardNumber.replace(/\D+/g, '');
        if (cardDigits.length < 13 || cardDigits.length > 19) {
          nextErrors.cardNumber = dict.portal.cardNumberInvalidError;
        }
      }

      if (!isValidPhoneValue(cleanPhone)) {
        nextErrors.phone = dict.portal.phoneError;
      }
      if (!EMAIL_REGEX.test(cleanEmail)) {
        nextErrors.email = dict.portal.emailError;
      }
      if (!password || password.length < 6) {
        nextErrors.password = dict.portal.passwordError;
      }

      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        const summaryFallback =
          role === 'doctor'
            ? (nextErrors.doctorLicense ??
                nextErrors.doctorCoords ??
                nextErrors.clinicName ??
                dict.portal.doctorSignupError)
            : role === 'pharmacy'
              ? (nextErrors.pharmacyLicense ??
                  nextErrors.pharmacyCoords ??
                  nextErrors.pharmacyDistrict ??
                  dict.portal.pharmacySignupError)
              : dict.portal.patientSignupError;
        setErrorMsg(
          nextErrors.phone ??
            nextErrors.email ??
            nextErrors.password ??
            nextErrors.cardNumber ??
            summaryFallback,
        );
        return;
      }
    }

    setBusy(true);
    setErrorMsg(null);
    setFieldErrors({});
    setSuccessMsg(null);
    const api = new SehatiApiService();

    try {
      if (authMode === 'login') {
        const res = await api.login({
          phone: cleanPhone,
          password,
          preferredLanguage: lang,
        });
        setPassword('');
        onAuthenticated(res.access_token, res.user);
        setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
        return;
      }

      if (role === 'patient') {
        const res = await api.register({
          role: 'patient',
          phone: cleanPhone,
          email: cleanEmail,
          password,
          fullName: clientFullName.trim(),
          address: clientAddress.trim(),
          age: Number(clientAge),
          preferredLanguage: lang,
        });
        setPassword('');
        onAuthenticated(res.access_token, res.user);
        setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
      } else if (role === 'doctor') {
        const res = await api.register({
          role: 'doctor',
          phone: cleanPhone,
          email: cleanEmail,
          personalPhone: cleanPhone,
          clinicPhone: clinicPhone.trim(),
          password,
          fullName: doctorFullName.trim(),
          age: Number(doctorAge),
          specialtyId: doctorSpecialty,
          clinicName: clinicName.trim(),
          address: clinicAddress.trim(),
          licenseImageUrl: doctorLicenseImg,
          lat: doctorCoords.lat,
          lng: doctorCoords.lng,
          subscriptionTier: entryTier,
          ...(cardNumber.trim() ? { cardNumber: cardNumber.replace(/\D+/g, '') } : {}),
          preferredLanguage: lang,
        });
        setPassword('');
        onAuthenticated(res.access_token, res.user);
        setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
      } else {
        const res = await api.register({
          role: 'pharmacy',
          phone: cleanPhone,
          email: cleanEmail,
          personalPhone: cleanPhone,
          pharmacyPhone: pharmacyPhone.trim(),
          pharmacyName: pharmacyName.trim(),
          ownerName: pharmacyOwnerName.trim(),
          fullName: pharmacyName.trim(),
          address: pharmacyAddress.trim(),
          districtArea: pharmacyDistrict.trim(),
          licenseImageUrl: pharmacyLicenseImg,
          lat: pharmacyCoords.lat,
          lng: pharmacyCoords.lng,
          is24Hours: pharmacy24h,
          subscriptionTier: entryTier,
          ...(cardNumber.trim() ? { cardNumber: cardNumber.replace(/\D+/g, '') } : {}),
          password,
          preferredLanguage: lang,
        });
        setPassword('');
        onAuthenticated(res.access_token, res.user);
        setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof SehatiApiException && err.message
          ? err.message
          : dict.portal.genericLoginError,
      );
    } finally {
      setBusy(false);
    }
  };

  const openForgotPasswordView = () => {
    const trimmed = phone.trim();
    if (!email.trim()) {
      if (EMAIL_REGEX.test(trimmed)) {
        setEmail(trimmed.toLowerCase());
      } else if (trimmed === '07701111111' || role === 'doctor') {
        setEmail('doctor@sehati.iq');
      } else if (trimmed === '07702222222' || role === 'pharmacy') {
        setEmail('pharmacy@sehati.iq');
      } else if (trimmed === '07700000000') {
        setEmail('client@sehati.iq');
      }
    }
    setAuthMode('forgot');
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleQuickDemoSession = async (demoRole: EntryRole) => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await new SehatiApiService().startDemoSession({
        role: demoRole,
        preferredLanguage: lang,
      });
      setPhone(res.user.phone);
      setPassword('');
      onAuthenticated(res.access_token, res.user);
      setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
    } catch (err) {
      setErrorMsg(
        err instanceof SehatiApiException && err.message
          ? err.message
          : dict.portal.genericLoginError,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await new SehatiApiService().firebaseLogin({
        idToken,
        role,
        preferredLanguage: lang,
      });
      setPassword('');
      onAuthenticated(res.access_token, res.user);
      setSuccessMsg(`${dict.portal.signedInAs} ${res.user.full_name}`);
    } catch (err) {
      setErrorMsg(
        err instanceof SehatiApiException && err.message
          ? err.message
          : dict.portal.genericLoginError,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0F766E] dark:bg-teal-950/60 dark:text-[#14B8A6]">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h2 className="mt-2.5 text-base font-bold text-[#0F172A] dark:text-white">
          {authMode === 'login'
            ? dict.portal.loginTitle
            : authMode === 'register'
              ? dict.portal.registerTitle
              : dict.portal.forgotPasswordTitle}
        </h2>
        <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
          {authMode === 'forgot'
            ? dict.portal.forgotPasswordSubtitle
            : dict.portal.loginSubtitle}
        </p>
      </div>

      {/* Language Selector */}
      {showLanguageSwitcher && (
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
          ).map((seg) => (
            <button
              key={seg.code}
              type="button"
              onClick={() => onSelectLang(seg.code)}
              className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                lang === seg.code
                  ? 'bg-[#0F766E] text-white'
                  : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
      )}

      {/* Sign In / Role Sign-Up Mode Switcher */}
      {authMode !== 'forgot' && (
        <div
          role="group"
          aria-label={dict.portal.accountRoleLabel}
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800"
        >
          <button
            type="button"
            onClick={() => switchAuthMode('login')}
            className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              authMode === 'login'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {dict.portal.authModeLoginTab}
          </button>
          <button
            type="button"
            onClick={() => switchAuthMode('register')}
            className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              authMode === 'register'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {dict.portal.authModeRegisterTab}
          </button>
        </div>
      )}

      {/* 3 Role Tabs (العميل / طبيب / صيدلية) */}
      {authMode !== 'forgot' && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#475569] dark:text-slate-300">
            {dict.portal.accountRoleLabel}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'patient', label: dict.portal.rolePatient, Icon: User },
                { id: 'doctor', label: dict.portal.roleDoctor, Icon: Stethoscope },
                { id: 'pharmacy', label: dict.portal.rolePharmacy, Icon: Store },
              ] as const
            ).map(({ id, label, Icon }) => {
              const selected = role === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectRole(id)}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-[#0F766E] bg-[#ECFDF5] text-[#0F766E] dark:border-[#14B8A6] dark:bg-teal-950/60 dark:text-[#14B8A6]'
                      : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#475569] hover:border-[#0F766E] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#14B8A6]/40 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#0F766E] dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* FORGOT PASSWORD VIEW */}
      {authMode === 'forgot' ? (
        <ForgotPasswordView
          lang={lang}
          initialEmail={email}
          initialPhone={phone}
          onBackToLogin={() => {
            setAuthMode('login');
            setErrorMsg(null);
          }}
          onResetSuccess={(identifier, message) => {
            if (identifier) {
              setPhone(identifier);
              if (EMAIL_REGEX.test(identifier)) {
                setEmail(identifier);
              }
            }
            setPassword('');
            setAuthMode('login');
            setErrorMsg(null);
            setSuccessMsg(message);
          }}
        />
      ) : (
        /* LOGIN OR ROLE REGISTRATION FORM */
        <form onSubmit={handleLoginOrRegisterSubmit} noValidate className="space-y-3.5">
          {authMode === 'register' && role === 'patient' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="border-b border-slate-200 pb-2.5 dark:border-slate-700">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  <User className="h-4 w-4 shrink-0" />
                  <span>{dict.portal.patientSignupTitle}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#475569] dark:text-slate-400">
                  {dict.portal.patientSignupSubtitle}
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.portal.clientTripleNameLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={clientFullName}
                  onChange={(e) => {
                    setClientFullName(e.target.value);
                    clearFieldError('clientFullName');
                  }}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                    fieldErrors.clientFullName
                      ? 'border-[#EF4444] focus:border-[#EF4444]'
                      : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                  }`}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.clientAgeLabel} *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={clientAge}
                    onChange={(e) => {
                      setClientAge(e.target.value);
                      clearFieldError('clientAge');
                    }}
                    className={`font-data min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.clientAge
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.clientAddressLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientAddress}
                    onChange={(e) => {
                      setClientAddress(e.target.value);
                      clearFieldError('clientAddress');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.clientAddress
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>
            </div>
          )}

          {authMode === 'register' && role === 'doctor' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="border-b border-slate-200 pb-2.5 dark:border-slate-700">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  <Stethoscope className="h-4 w-4 shrink-0" />
                  <span>{dict.portal.doctorSignupTitle}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#475569] dark:text-slate-400">
                  {dict.portal.doctorSignupSubtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.doctorFullNameLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorFullName}
                    onChange={(e) => {
                      setDoctorFullName(e.target.value);
                      clearFieldError('doctorFullName');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.doctorFullName
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.doctorAgeLabel} *
                  </label>
                  <input
                    type="number"
                    required
                    min={22}
                    max={95}
                    value={doctorAge}
                    onChange={(e) => {
                      setDoctorAge(e.target.value);
                      clearFieldError('doctorAge');
                    }}
                    className={`font-data min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.doctorAge
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.doctorSpecialtyLabel} *
                  </label>
                  <select
                    value={doctorSpecialty}
                    onChange={(e) => {
                      setDoctorSpecialty(e.target.value);
                      clearFieldError('doctorSpecialty');
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {SPECIALTY_OPTIONS.map((spec) => (
                      <option key={spec} value={spec}>
                        {dict.appointments.specialties[spec]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.clinicPhoneLabel} *
                  </label>
                  <input
                    type="tel"
                    required
                    value={clinicPhone}
                    onChange={(e) => {
                      setClinicPhone(e.target.value);
                      clearFieldError('clinicPhone');
                    }}
                    placeholder="07708881122"
                    className={`font-data min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.clinicPhone
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.clinicNameLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={clinicName}
                    onChange={(e) => {
                      setClinicName(e.target.value);
                      clearFieldError('clinicName');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.clinicName
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.clinicName && (
                    <p className="mt-1 text-[11px] font-semibold text-[#B91C1C] dark:text-rose-400">
                      {fieldErrors.clinicName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.clinicAddressLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={clinicAddress}
                    onChange={(e) => {
                      setClinicAddress(e.target.value);
                      clearFieldError('clinicAddress');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.clinicAddress
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>

              {/* Clinic Opening License Upload */}
              <div
                className={`space-y-2 rounded-xl border border-dashed p-3 ${
                  fieldErrors.doctorLicense
                    ? 'border-[#EF4444] bg-[#FEF2F2]/60 dark:border-rose-800 dark:bg-rose-950/20'
                    : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-white">
                    <FileImage className="h-4 w-4 text-[#0F766E]" />
                    <span>{dict.portal.clinicLicenseLabel} *</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-bold text-[#0F766E] hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {doctorLicenseImg ? dict.portal.changeImageBtn : dict.portal.uploadLicenseBtn}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleLicenseFileChange(e, 'doctor')}
                        className="sr-only"
                      />
                    </label>
                    {doctorLicenseImg && (
                      <button
                        type="button"
                        onClick={() => {
                          setDoctorLicenseImg('');
                          setDoctorLicenseName('');
                        }}
                        className="inline-flex min-h-[38px] items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        {dict.portal.removeImageBtn}
                      </button>
                    )}
                  </div>
                </div>
                {doctorLicenseImg && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={doctorLicenseImg}
                      alt={dict.portal.clinicLicenseLabel}
                      className="h-14 w-20 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <div className="text-[11px] font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                      <div>{dict.portal.licenseUploadedTag}</div>
                      <div className="truncate text-[#475569] dark:text-slate-400">
                        {doctorLicenseName}
                      </div>
                    </div>
                  </div>
                )}
                {fieldErrors.doctorLicense && (
                  <p className="text-[11px] font-semibold text-[#B91C1C] dark:text-rose-400">
                    {fieldErrors.doctorLicense}
                  </p>
                )}
              </div>

              <MapLocationPicker
                lang={lang}
                lat={doctorCoords.lat}
                lng={doctorCoords.lng}
                title={dict.portal.clinicMapTitle}
                hint={dict.portal.clinicMapHint}
                error={fieldErrors.doctorCoords}
                onChange={(next) => {
                  setDoctorCoords(next);
                  clearFieldError('doctorCoords');
                }}
              />
            </div>
          )}

          {authMode === 'register' && role === 'pharmacy' && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="border-b border-slate-200 pb-2.5 dark:border-slate-700">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  <Store className="h-4 w-4 shrink-0" />
                  <span>{dict.portal.pharmacySignupTitle}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#475569] dark:text-slate-400">
                  {dict.portal.pharmacySignupSubtitle}
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.pharmacyNameLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={pharmacyName}
                    onChange={(e) => {
                      setPharmacyName(e.target.value);
                      clearFieldError('pharmacyName');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.pharmacyName
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.pharmacyOwnerNameLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={pharmacyOwnerName}
                    onChange={(e) => {
                      setPharmacyOwnerName(e.target.value);
                      clearFieldError('pharmacyOwnerName');
                    }}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.pharmacyOwnerName
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.pharmacyPhoneLabel} *
                  </label>
                  <input
                    type="tel"
                    required
                    value={pharmacyPhone}
                    onChange={(e) => {
                      setPharmacyPhone(e.target.value);
                      clearFieldError('pharmacyPhone');
                    }}
                    placeholder="07714550099"
                    className={`font-data min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.pharmacyPhone
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                    {dict.portal.pharmacyDistrictLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    value={pharmacyDistrict}
                    onChange={(e) => {
                      setPharmacyDistrict(e.target.value);
                      clearFieldError('pharmacyDistrict');
                    }}
                    placeholder={dict.portal.pharmacyDistrictPlaceholder}
                    className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                      fieldErrors.pharmacyDistrict
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                  {fieldErrors.pharmacyDistrict && (
                    <p className="mt-1 text-[11px] font-semibold text-[#B91C1C] dark:text-rose-400">
                      {fieldErrors.pharmacyDistrict}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {dict.portal.pharmacyAddressLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={pharmacyAddress}
                  onChange={(e) => {
                    setPharmacyAddress(e.target.value);
                    clearFieldError('pharmacyAddress');
                  }}
                  className={`min-h-[44px] w-full rounded-xl border bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:outline-none dark:bg-slate-900 dark:text-white ${
                    fieldErrors.pharmacyAddress
                      ? 'border-[#EF4444] focus:border-[#EF4444]'
                      : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                  }`}
                />
              </div>

              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-[#0F172A] dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={pharmacy24h}
                  onChange={(e) => setPharmacy24h(e.target.checked)}
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>{dict.portal.is24hCheckbox}</span>
              </label>

              {/* Pharmacy Privilege Image Upload */}
              <div
                className={`space-y-2 rounded-xl border border-dashed p-3 ${
                  fieldErrors.pharmacyLicense
                    ? 'border-[#EF4444] bg-[#FEF2F2]/60 dark:border-rose-800 dark:bg-rose-950/20'
                    : 'border-[#CBD5E1] bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-white">
                    <FileImage className="h-4 w-4 text-[#0F766E]" />
                    <span>{dict.portal.pharmacyPrivilegeLabel} *</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#ECFDF5] px-3 py-1.5 text-[11px] font-bold text-[#0F766E] hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {pharmacyLicenseImg
                          ? dict.portal.changeImageBtn
                          : dict.portal.uploadLicenseBtn}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleLicenseFileChange(e, 'pharmacy')}
                        className="sr-only"
                      />
                    </label>
                    {pharmacyLicenseImg && (
                      <button
                        type="button"
                        onClick={() => {
                          setPharmacyLicenseImg('');
                          setPharmacyLicenseName('');
                        }}
                        className="inline-flex min-h-[38px] items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        {dict.portal.removeImageBtn}
                      </button>
                    )}
                  </div>
                </div>
                {pharmacyLicenseImg && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={pharmacyLicenseImg}
                      alt={dict.portal.pharmacyPrivilegeLabel}
                      className="h-14 w-20 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                    />
                    <div className="text-[11px] font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                      <div>{dict.portal.licenseUploadedTag}</div>
                      <div className="truncate text-[#475569] dark:text-slate-400">
                        {pharmacyLicenseName}
                      </div>
                    </div>
                  </div>
                )}
                {fieldErrors.pharmacyLicense && (
                  <p className="text-[11px] font-semibold text-[#B91C1C] dark:text-rose-400">
                    {fieldErrors.pharmacyLicense}
                  </p>
                )}
              </div>

              <MapLocationPicker
                lang={lang}
                lat={pharmacyCoords.lat}
                lng={pharmacyCoords.lng}
                title={dict.portal.pharmacyMapTitle}
                hint={dict.portal.pharmacyMapHint}
                error={fieldErrors.pharmacyCoords}
                onPresetSelected={(cityLabel) => {
                  if (!pharmacyDistrict.trim()) {
                    setPharmacyDistrict(cityLabel);
                    clearFieldError('pharmacyDistrict');
                  }
                }}
                onChange={(next) => {
                  setPharmacyCoords(next);
                  clearFieldError('pharmacyCoords');
                }}
              />
            </div>
          )}

          {/* Free vs. Premium Subscription Selection for Doctor & Pharmacy Registration */}
          {authMode === 'register' && (role === 'doctor' || role === 'pharmacy') && (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-[#FFFFFF] p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-white">
                <Crown className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>{dict.portal.entryPlanHeading}</span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setEntryTier('free')}
                  className={`rounded-xl border p-3 text-start transition-colors ${
                    entryTier === 'free'
                      ? 'border-[#0F766E] bg-[#ECFDF5]/60 dark:border-[#14B8A6] dark:bg-teal-950/30'
                      : 'border-slate-200 bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                    {dict.portal.freeEntryTitle}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#475569] dark:text-slate-400">
                    {role === 'doctor'
                      ? dict.portal.freeEntryDescDoctor
                      : dict.portal.freeEntryDescPharmacy}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (entryTier === 'free') setEntryTier('1_month');
                  }}
                  className={`rounded-xl border p-3 text-start transition-colors ${
                    entryTier !== 'free'
                      ? 'border-[#0284C7] bg-[#F0F9FF] dark:border-sky-600 dark:bg-sky-950/30'
                      : 'border-slate-200 bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#0284C7] dark:text-sky-400">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>{dict.portal.premiumEntryTitle}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#475569] dark:text-slate-400">
                    {role === 'doctor'
                      ? dict.portal.premiumEntryDescDoctor
                      : dict.portal.premiumEntryDescPharmacy}
                  </p>
                </button>
              </div>

              {entryTier !== 'free' && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-3 gap-2">
                    {PREMIUM_SUBSCRIPTION_PLANS.map((plan) => {
                      const active = entryTier === plan.id;
                      const copyPlan = dict.portal.premiumPlans[plan.id];
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setEntryTier(plan.id)}
                          className={`rounded-xl border p-2.5 text-start transition-colors ${
                            active
                              ? 'border-[#0F766E] bg-[#ECFDF5] dark:border-[#14B8A6] dark:bg-teal-950/40'
                              : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700 dark:bg-slate-800/50'
                          }`}
                        >
                          <div className="text-[11px] font-bold text-[#0F172A] dark:text-white">
                            {copyPlan.title}
                          </div>
                          <div className="font-data mt-1 text-xs font-bold tabular-nums text-[#0F766E] dark:text-[#14B8A6]">
                            {plan.amountIqd.toLocaleString()} {dict.portal.iqdLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => {
                      setCardNumber(e.target.value);
                      clearFieldError('cardNumber');
                    }}
                    placeholder={`${dict.portal.cardNumber} (${dict.portal.optionalCardSignupHint})`}
                    className={`font-data min-h-[42px] w-full rounded-xl border bg-[#FFFFFF] px-3 text-xs text-[#0F172A] focus:outline-none dark:bg-slate-800 dark:text-white ${
                      fieldErrors.cardNumber
                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                        : 'border-[#CBD5E1] focus:border-[#0F766E] dark:border-slate-700'
                    }`}
                  />
                </div>
              )}
            </div>
          )}

          {/* Phone or Email (Sign-In identifier for all roles) */}
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
              {authMode === 'login'
                ? dict.portal.phoneOrEmailLabel
                : role === 'doctor'
                  ? dict.portal.doctorPersonalPhoneLabel
                  : role === 'pharmacy'
                    ? dict.portal.pharmacyOwnerPhoneLabel
                    : dict.portal.phoneLabel}
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
              <input
                type={authMode === 'login' ? 'text' : 'tel'}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder={
                  authMode === 'login' ? `07700000000 / ${dict.portal.emailPlaceholder}` : '07700000000'
                }
                className={`font-data min-h-[46px] w-full rounded-xl border bg-[#FFFFFF] ps-10 pe-3.5 py-2.5 text-sm text-[#0F172A] focus:ring-1 focus:outline-none dark:bg-slate-800 dark:text-white ${
                  fieldErrors.phone
                    ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]'
                    : 'border-[#CBD5E1] focus:border-[#0F766E] focus:ring-[#0F766E] dark:border-slate-700'
                }`}
              />
            </div>
          </div>

          {/* Required Email for Registration across Client, Doctor & Pharmacy Owner */}
          {authMode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                {dict.portal.emailLabel}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder={dict.portal.emailPlaceholder}
                  className={`font-data min-h-[46px] w-full rounded-xl border bg-[#FFFFFF] ps-10 pe-3.5 py-2.5 text-sm text-[#0F172A] focus:ring-1 focus:outline-none dark:bg-slate-800 dark:text-white ${
                    fieldErrors.email
                      ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]'
                      : 'border-[#CBD5E1] focus:border-[#0F766E] focus:ring-[#0F766E] dark:border-slate-700'
                  }`}
                />
              </div>
            </div>
          )}

          {/* Password */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-[#475569] dark:text-slate-300">
                {dict.portal.passwordLabel}
              </label>
              {authMode === 'login' && (
                <button
                  type="button"
                  onClick={openForgotPasswordView}
                  className="text-[11px] font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
                >
                  {dict.portal.forgotPasswordLink}
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
              <input
                type={obscurePassword ? 'password' : 'text'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                className={`min-h-[46px] w-full rounded-xl border bg-[#FFFFFF] ps-10 pe-11 py-2.5 text-sm text-[#0F172A] focus:ring-1 focus:outline-none dark:bg-slate-800 dark:text-white ${
                  fieldErrors.password
                    ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]'
                    : 'border-[#CBD5E1] focus:border-[#0F766E] focus:ring-[#0F766E] dark:border-slate-700'
                }`}
              />
              <button
                type="button"
                onClick={() => setObscurePassword((v) => !v)}
                aria-label={dict.portal.passwordLabel}
                className="absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {obscurePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span>
                {authMode === 'login'
                  ? dict.portal.signInBtn
                  : role === 'doctor'
                    ? dict.portal.registerDoctorBtn
                    : role === 'pharmacy'
                      ? dict.portal.registerPharmacyBtn
                      : dict.portal.registerPatientBtn}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.02 21.17 7.18 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.33c0 1.45.37 2.88 1.01 4.16l4.01-3.13z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.18 0 3.02 2.83 1.01 6.84l4.01 3.13C6 6.94 8.75 4.75 12 4.75z"
              />
            </svg>
            <span>{dict.portal.googleSignInBtn}</span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => switchAuthMode(authMode === 'login' ? 'register' : 'login')}
              className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
            >
              {authMode === 'login'
                ? dict.portal.switchToRegister
                : dict.portal.switchToLogin}
            </button>

            {authMode === 'register' && (
              <button
                type="button"
                onClick={openForgotPasswordView}
                className="text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
              >
                {dict.portal.forgotPasswordLink}
              </button>
            )}
          </div>

          {/* Quick Demo Credentials */}
          {showDemoBar && (
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="text-xs font-semibold text-[#475569] dark:text-slate-400">
                {dict.portal.quickDemo}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickDemoSession('patient')}
                  className="min-h-[36px] rounded-xl bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]"
                >
                  {dict.portal.demoPatient}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickDemoSession('doctor')}
                  className="min-h-[36px] rounded-xl bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]"
                >
                  {dict.portal.demoDoctor}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickDemoSession('pharmacy')}
                  className="min-h-[36px] rounded-xl bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]"
                >
                  {dict.portal.demoPharmacy}
                </button>
                {onOwnerChipClick && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onOwnerChipClick(
                        Boolean(adminStatus?.env_admin_configured),
                        Boolean(adminStatus?.admin_claimed),
                      )
                    }
                    className="min-h-[36px] rounded-xl bg-[#ECFDF5] px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#D1FAE5] dark:bg-teal-950/60 dark:text-[#14B8A6]"
                  >
                    {dict.portal.demoAdmin}
                  </button>
                )}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
