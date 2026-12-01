import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  KeyRound,
  Loader2,
  Mail,
  MessageSquareText,
  Phone,
  RotateCcw,
} from 'lucide-react';
import type { Language } from '../types/sehati';
import { t } from '../data/i18n';
import { SehatiApiException, SehatiApiService } from '../services/sehatiApi';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ForgotPasswordViewProps {
  lang: Language;
  initialEmail?: string;
  initialPhone?: string;
  onBackToLogin: () => void;
  onResetSuccess: (identifier: string, message: string) => void;
}

export function ForgotPasswordView({
  lang,
  initialEmail = '',
  initialPhone = '',
  onBackToLogin,
  onResetSuccess,
}: ForgotPasswordViewProps) {
  const dict = t(lang);
  const [recoveryChannel, setRecoveryChannel] = useState<'email' | 'phone'>('email');
  const [step, setStep] = useState<'request' | 'verify'>('request');

  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState(initialPhone);
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [deliveryBanner, setDeliveryBanner] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRequestRecovery = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (recoveryChannel === 'email') {
      if (!EMAIL_REGEX.test(cleanEmail)) {
        setErrorMsg(dict.portal.emailError);
        return;
      }
    } else if (cleanPhone.length < 6) {
      setErrorMsg(dict.portal.phoneError);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await new SehatiApiService().requestPasswordReset({
        channel: recoveryChannel,
        ...(recoveryChannel === 'email' ? { email: cleanEmail } : { phone: cleanPhone }),
        preferredLanguage: lang,
      });
      setDeliveryBanner(res.email_preview || res.sms_preview);
      setStep('verify');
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

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setErrorMsg(dict.portal.passwordError);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg(dict.portal.passwordMismatchError);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPhone = phone.trim();
      const res = await new SehatiApiService().confirmPasswordReset({
        ...(recoveryChannel === 'email' ? { email: cleanEmail } : { phone: cleanPhone }),
        code: verificationCode.trim(),
        newPassword,
        preferredLanguage: lang,
      });

      const resolvedIdentifier =
        recoveryChannel === 'email'
          ? (res.email || cleanEmail)
          : (res.phone || cleanPhone);

      onResetSuccess(resolvedIdentifier, dict.portal.resetPasswordSuccessRelogin);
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
      {/* Recovery Channel Switcher (Email primary, Phone SMS optional) */}
      {step === 'request' && (
        <div
          role="group"
          aria-label={dict.portal.forgotPasswordTitle}
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-1 dark:border-slate-700 dark:bg-slate-800"
        >
          <button
            type="button"
            onClick={() => {
              setRecoveryChannel('email');
              setErrorMsg(null);
              setDeliveryBanner(null);
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              recoveryChannel === 'email'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Mail className="h-4 w-4 shrink-0" />
            <span>{dict.portal.recoveryChannelEmail}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRecoveryChannel('phone');
              setErrorMsg(null);
              setDeliveryBanner(null);
            }}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
              recoveryChannel === 'phone'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Phone className="h-4 w-4 shrink-0" />
            <span>{dict.portal.recoveryChannelPhone}</span>
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {deliveryBanner && (
        <div className="space-y-1.5 rounded-xl border border-[#0284C7]/35 bg-[#F0F9FF] p-3.5 text-xs dark:border-sky-800 dark:bg-sky-950/40">
          <div className="flex items-center gap-1.5 font-bold text-[#0369A1] dark:text-sky-300">
            {recoveryChannel === 'email' ? (
              <Mail className="h-4 w-4 shrink-0" />
            ) : (
              <MessageSquareText className="h-4 w-4 shrink-0" />
            )}
            <span>
              {recoveryChannel === 'email'
                ? dict.portal.emailArrivedLabel
                : dict.portal.smsArrivedLabel}
            </span>
          </div>
          <p className="font-data leading-relaxed text-[#0F172A] dark:text-slate-200">
            {deliveryBanner}
          </p>
        </div>
      )}

      {step === 'request' ? (
        <form onSubmit={handleRequestRecovery} noValidate className="space-y-3.5">
          {recoveryChannel === 'email' ? (
            <div>
              <label
                htmlFor="forgot-password-email"
                className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300"
              >
                {dict.portal.emailLabel}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
                <input
                  id="forgot-password-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder={dict.portal.emailPlaceholder}
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] ps-10 pe-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="forgot-password-phone"
                className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300"
              >
                {dict.portal.phoneLabel}
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
                <input
                  id="forgot-password-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="07700000000"
                  className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] ps-10 pe-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4 shrink-0" />
            )}
            <span>
              {recoveryChannel === 'email'
                ? dict.portal.resetActionLabel
                : dict.portal.sendSmsCodeBtn}
            </span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleConfirmReset} className="space-y-3">
          <div>
            <label
              htmlFor="forgot-password-code"
              className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300"
            >
              {dict.portal.smsCodeLabel}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F766E] dark:text-[#14B8A6]" />
              <input
                id="forgot-password-code"
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={verificationCode}
                onChange={(e) => {
                  setVerificationCode(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="123456"
                className="font-data min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] ps-10 pe-3.5 text-sm tracking-widest tabular-nums text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="forgot-password-new"
              className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300"
            >
              {dict.portal.newPasswordLabel}
            </label>
            <input
              id="forgot-password-new"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setErrorMsg(null);
              }}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label
              htmlFor="forgot-password-confirm"
              className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300"
            >
              {dict.portal.confirmNewPasswordLabel}
            </label>
            <input
              id="forgot-password-confirm"
              type="password"
              required
              minLength={6}
              value={confirmNewPassword}
              onChange={(e) => {
                setConfirmNewPassword(e.target.value);
                setErrorMsg(null);
              }}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-3.5 text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-1 focus:ring-[#0F766E] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{dict.portal.resetPasswordBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('request');
              setVerificationCode('');
              setErrorMsg(null);
            }}
            className="inline-flex min-h-[40px] items-center text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:underline dark:text-slate-300 dark:hover:text-white"
          >
            {dict.portal.changeRecoveryTargetBtn}
          </button>
        </form>
      )}

      <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
        >
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          <span>{dict.portal.backToLoginBtn}</span>
        </button>
      </div>
    </div>
  );
}
