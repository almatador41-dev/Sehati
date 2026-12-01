import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  completeAppointmentDb,
  countAppointmentsDb,
  createAdBannerDb,
  createAppointmentDb,
  createDoctorDb,
  createMedicalRecordDb,
  createMedicationReminderDb,
  createPaymentCardDb,
  createPharmacyDb,
  createPharmacyMessagesPairDb,
  createUserDb,
  deleteOwnedCardDb,
  deleteResetTokenDb,
  findAdBannerByIdDb,
  findAdminUserByPhone,
  findAppointmentByIdDb,
  findAppointmentByPassCodeDb,
  findDoctorByIdDb,
  findOwnedCardDb,
  findPharmacyByIdDb,
  findUserByEmail,
  findUserById,
  findUserByPhone,
  getResetTokenDb,
  hasClaimedAdminDb,
  incrementResetAttemptsDb,
  linkUserDoctorOrPharmacyDb,
  listAdBannersDb,
  listAppointmentsForClinicDb,
  listAppointmentsForUserDb,
  listDoctorsDb,
  listMedicalRecordsDb,
  listMedicationRemindersDb,
  listPharmaciesDb,
  listPharmacyMessagesDb,
  listUserCardsDb,
  listUsersDb,
  toggleAdBannerDb,
  toggleMedicationReminderDb,
  updateAppointmentTimeStatusDb,
  updateDoctorApprovalDb,
  updateDoctorPremiumDb,
  updatePharmacyApprovalDb,
  updatePharmacyPremiumDb,
  updateUserApprovalDb,
  updateUserLanguageDb,
  updateUserPasswordDb,
  upsertFirebaseUserDb,
  upsertResetTokenDb,
  type LangCode,
  type PremiumPlanId,
  type ServerAppointment,
  type ServerChatMessage,
  type StoredUser,
  type UserRole,
} from './src/db/repository.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface LocalizedString {
  ar: string;
  ku: string;
  en: string;
}

const PREMIUM_PLANS: Record<
  PremiumPlanId,
  { id: PremiumPlanId; durationMonths: number; amountIqd: number }
> = {
  '1_month': { id: '1_month', durationMonths: 1, amountIqd: 25000 },
  '3_months': { id: '3_months', durationMonths: 3, amountIqd: 70000 },
  '1_year': { id: '1_year', durationMonths: 12, amountIqd: 250000 },
};

function resolvePremiumPlan(
  planIdRaw: unknown,
  durationMonthsRaw: unknown,
  amountIqdRaw: unknown,
): { id: PremiumPlanId; durationMonths: number; amountIqd: number } | null {
  if (typeof planIdRaw === 'string' && planIdRaw in PREMIUM_PLANS) {
    const plan = PREMIUM_PLANS[planIdRaw as PremiumPlanId];
    if (amountIqdRaw !== undefined && Number(amountIqdRaw) !== plan.amountIqd) {
      return null;
    }
    return plan;
  }
  const months = Number(durationMonthsRaw);
  const amount = Number(amountIqdRaw);
  if (months === 1 || (!planIdRaw && amount === 25000)) return PREMIUM_PLANS['1_month'];
  if (months === 3 || (!planIdRaw && amount === 70000)) return PREMIUM_PLANS['3_months'];
  if (months === 12 || (!planIdRaw && amount === 250000)) return PREMIUM_PLANS['1_year'];
  if (planIdRaw === undefined && durationMonthsRaw === undefined && amountIqdRaw === undefined) {
    return PREMIUM_PLANS['1_month'];
  }
  return null;
}

function addMonthsIso(months: number): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + months);
  return dt.toISOString();
}

interface ServerProduct {
  id: number;
  pharmacyId: number;
  name: LocalizedString;
  category: LocalizedString;
  priceIqd: number;
  discountPercent?: number;
  inStock: boolean;
  requiresPrescription: boolean;
}

interface AuthSessionPayload {
  sub: number;
  accountId: string;
  phone: string;
  role: UserRole;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: AuthSessionPayload;
}

const SESSION_SECRET =
  process.env.SEHATI_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

function signToken(payload: AuthSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as AuthSessionPayload;
    if (!decoded || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function normalizeLang(input: unknown): LangCode {
  if (input === 'ku' || input === 'en' || input === 'ar') return input;
  if (typeof input === 'string') {
    const lower = input.toLowerCase();
    if (lower.startsWith('ku')) return 'ku';
    if (lower.startsWith('en')) return 'en';
  }
  return 'ar';
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function isSafeHttpOrRelativeUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeImageOrUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{16,}$/i.test(trimmed)) {
    return trimmed.length <= 2_500_000;
  }
  return isSafeHttpOrRelativeUrl(trimmed);
}

function sanitizeCardLast4(cardNumberRaw: string): string | null {
  const digits = cardNumberRaw.replace(/[\s-]+/g, '');
  if (!/^\d{13,19}$/.test(digits)) return null;
  return digits.slice(-4);
}

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 160) : '';
}

function isValidEmail(email: string): boolean {
  return email.length >= 5 && email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendPasswordResetEmailIfConfigured(
  toEmail: string,
  otp: string,
  lang: LangCode,
): Promise<{ deliveredLive: boolean }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.SEHATI_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) {
    return { deliveredLive: false };
  }

  const subject =
    lang === 'en'
      ? 'Sehati — Password Recovery Verification Code'
      : lang === 'ku'
        ? 'تەندروستیم — کۆدی گەڕاندنەوەی وشەی نهێنی'
        : 'صحتي — رمز استعادة كلمة المرور';
  const textBody =
    lang === 'en'
      ? `Your Sehati password recovery verification code is: ${otp}. It expires in 10 minutes.`
      : lang === 'ku'
        ? `کۆدی دڵنیاکردنەوەی تەندروستیم بریتییە لە: ${otp}. بۆ ماوەی ١٠ خولەک کارایە.`
        : `رمز التحقق لاستعادة كلمة مرور حسابك في صحتي هو: ${otp}. صالح لمدة 10 دقائق.`;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        text: textBody,
      }),
    });
    return { deliveredLive: response.ok };
  } catch (err) {
    console.error('Failed to dispatch recovery email:', err);
    return { deliveredLive: false };
  }
}

const SPECIALTY_LABELS: Record<string, LocalizedString> = {
  cardiology: { ar: 'القلب والأوعية', ku: 'دڵ و بۆری خوێن', en: 'Cardiology' },
  pediatrics: { ar: 'طب الأطفال', ku: 'پزیشکی منداڵان', en: 'Pediatrics' },
  dermatology: { ar: 'الجلدية', ku: 'پێست', en: 'Dermatology' },
  internal: { ar: 'الباطنية', ku: 'هەناو', en: 'Internal Medicine' },
  ophthalmology: { ar: 'العيون', ku: 'چاو', en: 'Ophthalmology' },
  orthopedics: { ar: 'العظام والمفاصل', ku: 'ئێسک و جومگە', en: 'Orthopedics' },
  gynecology: { ar: 'النسائية والتوليد', ku: 'ژنان و منداڵبوون', en: 'OB/GYN' },
  dentistry: { ar: 'طب الأسنان', ku: 'پزیشکی ددان', en: 'Dentistry' },
  ent: { ar: 'الأنف والأذن والحنجرة', ku: 'قوڕگ و لووت و گوێ', en: 'ENT' },
};

const pharmacyProducts: ServerProduct[] = [
  {
    id: 101,
    pharmacyId: 1,
    name: { ar: 'ميتفورمين 500 ملغ', ku: 'مێتفرۆمین ٥٠٠ ملگم', en: 'Metformin 500 mg' },
    category: { ar: 'السكري المزمن', ku: 'شەکرەی درێژخایەن', en: 'Diabetes Care' },
    priceIqd: 6500,
    inStock: true,
    requiresPrescription: true,
  },
  {
    id: 102,
    pharmacyId: 1,
    name: { ar: 'فيتامين د3 5000 وحدة', ku: 'ڤیتامین D3 ٥٠٠٠ یەکە', en: 'Vitamin D3 5000 IU' },
    category: { ar: 'المكملات الغذائية', ku: 'تەواوکەری خۆراکی', en: 'Supplements' },
    priceIqd: 18000,
    discountPercent: 15,
    inStock: true,
    requiresPrescription: false,
  },
  {
    id: 103,
    pharmacyId: 1,
    name: { ar: 'أتورفاستاتين 20 ملغ', ku: 'ئاتۆرڤاستاتین ٢٠ ملگم', en: 'Atorvastatin 20 mg' },
    category: { ar: 'أمراض القلب والدهون', ku: 'نەخۆشییەکانی دڵ', en: 'Cardiovascular' },
    priceIqd: 9500,
    inStock: true,
    requiresPrescription: true,
  },
  {
    id: 201,
    pharmacyId: 2,
    name: { ar: 'باراسيتامول 500 ملغ', ku: 'پاراسیتامۆڵ ٥٠٠ ملگم', en: 'Paracetamol 500 mg' },
    category: { ar: 'مسكنات الألم', ku: 'ئازارشکێن', en: 'Pain Relief' },
    priceIqd: 2500,
    inStock: true,
    requiresPrescription: false,
  },
  {
    id: 202,
    pharmacyId: 2,
    name: { ar: 'جهاز قياس ضغط الدم الرقمي', ku: 'ئامێری پێوانی فشاری خوێن', en: 'Digital BP Monitor' },
    category: { ar: 'أجهزة منزلية', ku: 'ئامێری ماڵەوە', en: 'Home Diagnostics' },
    priceIqd: 45000,
    inStock: true,
    requiresPrescription: false,
  },
];

async function serializeUserProfile(user: StoredUser) {
  const linkedDoc = user.doctorId ? await findDoctorByIdDb(user.doctorId) : undefined;
  const linkedPh = user.pharmacyId ? await findPharmacyByIdDb(user.pharmacyId) : undefined;
  return {
    id: user.id,
    account_id: user.accountId,
    email: user.email ?? null,
    phone: user.phone,
    full_name: user.fullName,
    role: user.role,
    preferred_language: user.preferredLanguage,
    age: user.age ?? null,
    address: user.address ?? null,
    personal_phone: user.personalPhone ?? null,
    clinic_phone: user.clinicPhone ?? null,
    pharmacy_phone: user.pharmacyPhone ?? null,
    specialty_id: user.specialtyId ?? null,
    clinic_name: user.clinicName ?? null,
    pharmacy_name: user.pharmacyName ?? null,
    owner_name: user.ownerName ?? null,
    license_image_url: user.licenseImageUrl ?? null,
    lat: user.lat ?? null,
    lng: user.lng ?? null,
    doctor_id: user.doctorId ?? null,
    pharmacy_id: user.pharmacyId ?? null,
    is_premium: linkedDoc?.isPremium ?? linkedPh?.isPremium ?? false,
    premium_plan: linkedDoc?.premiumPlan ?? linkedPh?.premiumPlan ?? null,
    premium_expires_at: linkedDoc?.premiumExpiresAt ?? linkedPh?.premiumExpiresAt ?? null,
  };
}

function getEnvAdminPasscode(): string {
  return process.env.SEHATI_ADMIN_PASSCODE?.trim() ?? '';
}

function asyncHandler(
  fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void> | void,
) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();

  const payload = verifyToken(token);
  if (payload) {
    try {
      const existing = await findUserById(payload.sub);
      if (existing && !existing.isActive) {
        res.status(403).json({ detail: 'Account is suspended' });
        return;
      }
      req.authUser = payload;
      next();
      return;
    } catch (err) {
      next(err);
      return;
    }
  }

  // Fallback: accept a Firebase Auth ID token directly in Bearer authorization
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const { user } = await upsertFirebaseUserDb({
      uid: decoded.uid,
      email: decoded.email,
      displayName: typeof decoded.name === 'string' ? decoded.name : undefined,
      role: 'patient',
      preferredLanguage: 'ar',
      fallbackPasswordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
    });
    if (!user.isActive) {
      res.status(403).json({ detail: 'Account is suspended' });
      return;
    }
    req.authUser = {
      sub: user.id,
      accountId: user.accountId,
      phone: user.phone,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60,
    };
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired session token' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ detail: 'Admin privileges required' });
    return;
  }
  next();
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.use('/api/v1', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Accept-Language, X-Requested-With',
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const pkg = (process.env.ANDROID_PACKAGE_NAME || 'iq.sehati.app').trim();
    const rawPrints = (process.env.ANDROID_SHA256_FINGERPRINT || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload =
      rawPrints.length > 0
        ? [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: pkg,
                sha256_cert_fingerprints: rawPrints,
              },
            },
          ]
        : [];
    res.setHeader('Content-Type', 'application/json');
    res.json(payload);
  });

  const api = express.Router();

  // Auth status for first-run admin bootstrap check
  api.get(
    '/auth/status',
    asyncHandler(async (_req, res) => {
      const envPasscode = getEnvAdminPasscode();
      const claimed = await hasClaimedAdminDb();
      res.json({
        admin_claimed: claimed,
        env_admin_configured: envPasscode.length > 0,
      });
    }),
  );

  // Firebase Auth ID token exchange -> upserts PostgreSQL user by uid
  api.post(
    '/auth/firebase',
    asyncHandler(async (req, res) => {
      const idToken = typeof req.body?.id_token === 'string' ? req.body.id_token.trim() : '';
      if (!idToken) {
        res.status(400).json({ detail: 'Firebase id_token is required' });
        return;
      }

      let decoded;
      try {
        decoded = await adminAuth.verifyIdToken(idToken);
      } catch {
        res.status(401).json({ detail: 'Invalid or expired Firebase token' });
        return;
      }

      const preferredLanguage = normalizeLang(req.body?.preferred_language);
      const requestedRole: 'patient' | 'doctor' | 'pharmacy' =
        req.body?.role === 'doctor'
          ? 'doctor'
          : req.body?.role === 'pharmacy'
            ? 'pharmacy'
            : 'patient';

      const { user: initialUser, isNew } = await upsertFirebaseUserDb({
        uid: decoded.uid,
        email: decoded.email,
        displayName: typeof decoded.name === 'string' ? decoded.name : undefined,
        role: requestedRole,
        preferredLanguage,
        fallbackPasswordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      });

      let user = initialUser;
      if (!user.isActive) {
        res.status(403).json({ detail: 'Account is suspended' });
        return;
      }

      if (isNew && user.role === 'doctor' && !user.doctorId) {
        const specLabel = SPECIALTY_LABELS.internal;
        const createdDoc = await createDoctorDb({
          specialtyId: 'internal',
          name: { ar: user.fullName, ku: user.fullName, en: user.fullName },
          specialty: specLabel,
          clinic: { ar: 'عيادة طبية شريكة', ku: 'کلینیکی پزیشکی', en: 'Partner Clinic' },
          lat: 33.76,
          lng: 44.63,
          feeIqd: 25000,
          rating: 4.9,
          isPremium: false,
          approvalStatus: 'approved',
          availableSlots: ['09:30', '11:00', '14:30', '17:30'],
          createdByUserId: user.id,
        });
        user = (await linkUserDoctorOrPharmacyDb(user.id, { doctorId: createdDoc.id })) ?? user;
      } else if (isNew && user.role === 'pharmacy' && !user.pharmacyId) {
        const createdPh = await createPharmacyDb({
          name: { ar: user.fullName, ku: user.fullName, en: user.fullName },
          address: { ar: 'بعقوبة', ku: 'بەعقوبە', en: 'Baqubah' },
          districtArea: 'Baqubah',
          phone: user.phone,
          ownerName: user.fullName,
          ownerPhone: user.phone,
          lat: 33.76,
          lng: 44.63,
          is24Hours: false,
          hasDelivery: true,
          acceptsInsurance: true,
          isPremium: false,
          approvalStatus: 'approved',
          rating: 4.8,
          createdByUserId: user.id,
        });
        user = (await linkUserDoctorOrPharmacyDb(user.id, { pharmacyId: createdPh.id })) ?? user;
      } else if (isNew && user.role === 'patient') {
        await createMedicalRecordDb({
          userId: user.id,
          patientId: user.id,
          recordType: 'lab',
          title:
            preferredLanguage === 'en' ? 'Baseline HbA1c Panel' : 'تحليل السكر التراكمي الأساسي',
          details: 'HbA1c 5.5% — Within target reference interval',
          recordDate: '2026-11-18',
        });
      }

      const token = signToken({
        sub: user.id,
        accountId: user.accountId,
        phone: user.phone,
        role: user.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.json({
        access_token: token,
        token_type: 'bearer',
        user: await serializeUserProfile(user),
      });
    }),
  );

  // Role-specific registration (Client/Patient, Doctor, Pharmacy Owner — hashed via scrypt)
  api.post(
    '/auth/register',
    asyncHandler(async (req, res) => {
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const email = normalizeEmail(req.body?.email);
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const fullNameRaw =
        typeof req.body?.full_name === 'string' ? req.body.full_name.trim().slice(0, 100) : '';
      const preferredLanguage = normalizeLang(req.body?.preferred_language);

      const role: UserRole =
        req.body?.role === 'doctor'
          ? 'doctor'
          : req.body?.role === 'pharmacy'
            ? 'pharmacy'
            : 'patient';

      if (phone.length < 6 || phone.length > 24) {
        res.status(400).json({ detail: 'Valid phone number is required (6-24 chars)' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ detail: 'Valid email address is required for password recovery' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ detail: 'Password must be at least 6 characters' });
        return;
      }
      if (await findUserByPhone(phone)) {
        res.status(409).json({ detail: 'Phone number is already registered' });
        return;
      }
      if (await findUserByEmail(email)) {
        res.status(409).json({ detail: 'Email address is already registered' });
        return;
      }

      const tierRaw =
        typeof req.body?.subscription_tier === 'string'
          ? req.body.subscription_tier.trim()
          : 'free';
      const selectedPlan =
        tierRaw !== 'free' ? resolvePremiumPlan(tierRaw, undefined, undefined) : null;
      if (tierRaw !== 'free' && !selectedPlan) {
        res.status(400).json({ detail: 'Invalid subscription tier selected' });
        return;
      }

      const hasLat = req.body?.lat !== undefined && req.body?.lat !== null && req.body?.lat !== '';
      const hasLng = req.body?.lng !== undefined && req.body?.lng !== null && req.body?.lng !== '';
      const latRaw = hasLat ? Number(req.body.lat) : 33.76;
      const lngRaw = hasLng ? Number(req.body.lng) : 44.63;
      if (!Number.isFinite(latRaw) || latRaw < -90 || latRaw > 90 || !Number.isFinite(lngRaw) || lngRaw < -180 || lngRaw > 180) {
        res.status(400).json({ detail: 'Valid map latitude (-90..90) and longitude (-180..180) coordinates are required' });
        return;
      }
      const lat = latRaw;
      const lng = lngRaw;

      let displayFullName = fullNameRaw || 'عميل صحتي';
      let age: number | undefined;
      let address: string | undefined;
      let personalPhone: string | undefined;
      let clinicPhone: string | undefined;
      let pharmacyPhone: string | undefined;
      let specialtyId: string | undefined;
      let clinicName: string | undefined;
      let pharmacyName: string | undefined;
      let ownerName: string | undefined;
      let licenseImageUrl: string | undefined;

      if (role === 'patient') {
        const parsedAge = Number(req.body?.age);
        address =
          typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
        if (fullNameRaw.length < 3) {
          res.status(400).json({ detail: 'Client full name is required' });
          return;
        }
        if (!address || address.length < 3) {
          res.status(400).json({ detail: 'Client address is required' });
          return;
        }
        if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
          res.status(400).json({ detail: 'Valid client age (1-120) is required' });
          return;
        }
        age = parsedAge;
        displayFullName = fullNameRaw;
      } else if (role === 'doctor') {
        const parsedAge = Number(req.body?.age);
        specialtyId =
          typeof req.body?.specialty_id === 'string'
            ? req.body.specialty_id.trim().toLowerCase()
            : '';
        address =
          typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
        clinicName =
          typeof req.body?.clinic_name === 'string' && req.body.clinic_name.trim()
            ? req.body.clinic_name.trim().slice(0, 120)
            : address;
        personalPhone =
          typeof req.body?.personal_phone === 'string' && req.body.personal_phone.trim()
            ? req.body.personal_phone.trim().slice(0, 24)
            : phone;
        clinicPhone =
          typeof req.body?.clinic_phone === 'string' ? req.body.clinic_phone.trim().slice(0, 24) : '';
        const rawLicense = req.body?.license_image_url;

        if (fullNameRaw.length < 3) {
          res.status(400).json({ detail: 'Doctor full name is required' });
          return;
        }
        if (!Number.isInteger(parsedAge) || parsedAge < 22 || parsedAge > 95) {
          res.status(400).json({ detail: 'Valid doctor age (22-95) is required' });
          return;
        }
        if (!specialtyId || !(specialtyId in SPECIALTY_LABELS)) {
          res.status(400).json({ detail: 'Valid medical specialty is required' });
          return;
        }
        if (!isSafeImageOrUrl(rawLicense)) {
          res.status(400).json({ detail: 'Valid clinic opening license image is required' });
          return;
        }
        if (!address || address.length < 3) {
          res.status(400).json({ detail: 'Clinic address and map location are required' });
          return;
        }
        if (!clinicPhone || clinicPhone.length < 6) {
          res.status(400).json({ detail: 'Valid clinic phone number is required' });
          return;
        }
        age = parsedAge;
        licenseImageUrl = rawLicense.trim();
        displayFullName = fullNameRaw;
      } else if (role === 'pharmacy') {
        pharmacyName =
          typeof req.body?.pharmacy_name === 'string'
            ? req.body.pharmacy_name.trim().slice(0, 120)
            : fullNameRaw;
        ownerName =
          typeof req.body?.owner_name === 'string' ? req.body.owner_name.trim().slice(0, 100) : '';
        pharmacyPhone =
          typeof req.body?.pharmacy_phone === 'string'
            ? req.body.pharmacy_phone.trim().slice(0, 24)
            : '';
        personalPhone =
          typeof req.body?.personal_phone === 'string' && req.body.personal_phone.trim()
            ? req.body.personal_phone.trim().slice(0, 24)
            : phone;
        address =
          typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
        const rawLicense = req.body?.license_image_url;

        if (!pharmacyName || pharmacyName.length < 2) {
          res.status(400).json({ detail: 'Pharmacy name is required' });
          return;
        }
        if (!ownerName || ownerName.length < 2) {
          res.status(400).json({ detail: 'Pharmacy owner name is required' });
          return;
        }
        if (!pharmacyPhone || pharmacyPhone.length < 6) {
          res.status(400).json({ detail: 'Valid pharmacy contact phone is required' });
          return;
        }
        if (!address || address.length < 3) {
          res.status(400).json({ detail: 'Pharmacy address and map location are required' });
          return;
        }
        if (!isSafeImageOrUrl(rawLicense)) {
          res.status(400).json({ detail: 'Valid pharmacy privilege image is required' });
          return;
        }
        licenseImageUrl = rawLicense.trim();
        displayFullName = pharmacyName;
      }

      let user = await createUserDb({
        accountId: `acc-${crypto.randomBytes(4).toString('hex')}`,
        email,
        phone,
        fullName: displayFullName,
        role,
        preferredLanguage,
        passwordHash: hashPassword(password),
        age,
        address,
        personalPhone,
        clinicPhone,
        pharmacyPhone,
        specialtyId,
        clinicName,
        pharmacyName,
        ownerName,
        licenseImageUrl,
        lat,
        lng,
        isApproved: true,
        isActive: true,
      });

      const premiumActive = Boolean(selectedPlan);
      const expiresAt = selectedPlan ? addMonthsIso(selectedPlan.durationMonths) : undefined;

      if (role === 'doctor' && specialtyId) {
        const specLabel = SPECIALTY_LABELS[specialtyId] ?? SPECIALTY_LABELS.internal;
        const clinicLabelText = clinicName || address || 'عيادة طبية';
        const createdDoc = await createDoctorDb({
          specialtyId,
          name: { ar: displayFullName, ku: displayFullName, en: displayFullName },
          specialty: specLabel,
          clinic: { ar: clinicLabelText, ku: clinicLabelText, en: clinicLabelText },
          lat,
          lng,
          feeIqd: 25000,
          rating: 4.9,
          isPremium: premiumActive,
          premiumPlan: selectedPlan?.id,
          premiumAmountIqd: selectedPlan?.amountIqd,
          premiumExpiresAt: expiresAt,
          approvalStatus: 'approved',
          availableSlots: ['09:30', '11:00', '14:30', '17:30'],
          age,
          personalPhone,
          clinicPhone,
          licenseImageUrl,
          createdByUserId: user.id,
        });
        user = (await linkUserDoctorOrPharmacyDb(user.id, { doctorId: createdDoc.id })) ?? user;
      }

      if (role === 'pharmacy') {
        const phNameText = pharmacyName || displayFullName;
        const addrText = address || 'بعقوبة';
        const districtArea =
          typeof req.body?.district_area === 'string' && req.body.district_area.trim()
            ? req.body.district_area.trim().slice(0, 80)
            : addrText.split(/[،,-]/)[0]?.trim() || 'بعقوبة';
        const createdPh = await createPharmacyDb({
          name: { ar: phNameText, ku: phNameText, en: phNameText },
          address: { ar: addrText, ku: addrText, en: addrText },
          districtArea,
          phone: pharmacyPhone || phone,
          ownerName,
          ownerPhone: phone,
          licenseImageUrl,
          lat,
          lng,
          is24Hours: Boolean(req.body?.is_24_hours ?? false),
          hasDelivery: true,
          acceptsInsurance: true,
          isPremium: premiumActive,
          premiumPlan: selectedPlan?.id,
          premiumAmountIqd: selectedPlan?.amountIqd,
          premiumExpiresAt: expiresAt,
          approvalStatus: 'approved',
          rating: 4.9,
          createdByUserId: user.id,
        });
        user = (await linkUserDoctorOrPharmacyDb(user.id, { pharmacyId: createdPh.id })) ?? user;
      }

      const rawCardNum = typeof req.body?.card_number === 'string' ? req.body.card_number : '';
      const last4 = rawCardNum ? sanitizeCardLast4(rawCardNum) : null;
      if (last4) {
        await createPaymentCardDb({
          id: `pm_${crypto.randomBytes(6).toString('hex')}`,
          userId: user.id,
          label: 'Mastercard',
          last4,
          expiryMonth: Number(req.body?.expiry_month) || 8,
          expiryYear: Number(req.body?.expiry_year) || 2028,
          setAsDefault: true,
        });
      }

      if (role === 'patient') {
        await createMedicalRecordDb({
          userId: user.id,
          patientId: user.id,
          recordType: 'lab',
          title:
            preferredLanguage === 'en' ? 'Baseline HbA1c Panel' : 'تحليل السكر التراكمي الأساسي',
          details: 'HbA1c 5.5% — Within target reference interval',
          recordDate: '2026-11-18',
        });
      }

      const token = signToken({
        sub: user.id,
        accountId: user.accountId,
        phone: user.phone,
        role: user.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.status(201).json({
        access_token: token,
        token_type: 'bearer',
        user: await serializeUserProfile(user),
      });
    }),
  );

  // One-time atomic first-run admin setup when SEHATI_ADMIN_PASSCODE is unset
  api.post(
    '/admin/bootstrap',
    asyncHandler(async (req, res) => {
      const envPasscode = getEnvAdminPasscode();
      if (envPasscode.length > 0 || (await hasClaimedAdminDb())) {
        res.status(403).json({ detail: 'Admin setup is already configured or claimed' });
        return;
      }

      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const preferredLanguage = normalizeLang(req.body?.preferred_language);

      if (phone.length < 4 || phone.length > 24) {
        res.status(400).json({ detail: 'Admin identifier/phone must be 4-24 characters' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ detail: 'Admin password must be at least 8 characters' });
        return;
      }

      const existing = await findUserByPhone(phone);
      if (existing) {
        res.status(409).json({ detail: 'Phone already registered as standard user' });
        return;
      }

      const adminUser = await createUserDb({
        accountId: `adm-${crypto.randomBytes(4).toString('hex')}`,
        phone,
        fullName: 'Sehati Administrator',
        role: 'admin',
        preferredLanguage,
        passwordHash: hashPassword(password),
        isApproved: true,
        isActive: true,
      });

      const token = signToken({
        sub: adminUser.id,
        accountId: adminUser.accountId,
        phone: adminUser.phone,
        role: 'admin',
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.status(201).json({
        access_token: token,
        token_type: 'bearer',
        user: {
          id: adminUser.id,
          account_id: adminUser.accountId,
          phone: adminUser.phone,
          full_name: adminUser.fullName,
          role: adminUser.role,
          preferred_language: adminUser.preferredLanguage,
        },
      });
    }),
  );

  // Non-privileged preview demo session (patient, doctor, or pharmacy only, never admin)
  api.post(
    '/auth/demo-session',
    asyncHandler(async (req, res) => {
      const role: 'patient' | 'doctor' | 'pharmacy' =
        req.body?.role === 'doctor'
          ? 'doctor'
          : req.body?.role === 'pharmacy'
            ? 'pharmacy'
            : 'patient';
      const preferredLanguage = normalizeLang(req.body?.preferred_language);
      const phone =
        role === 'doctor'
          ? '07701111111'
          : role === 'pharmacy'
            ? '07702222222'
            : '07700000000';
      const fullName =
        role === 'doctor'
          ? preferredLanguage === 'en'
            ? 'Dr. Tariq Al-Mansoor'
            : preferredLanguage === 'ku'
              ? 'د. تاریق مەنسوور'
              : 'د. طارق المنصور'
          : role === 'pharmacy'
            ? preferredLanguage === 'en'
              ? 'Al-Shifa Central Pharmacy'
              : preferredLanguage === 'ku'
                ? 'دەرمانخانەی ناوەندی شیفا'
                : 'صيدلية الشفاء المركزية'
            : preferredLanguage === 'en'
              ? 'Faisal Al-Otaibi'
              : preferredLanguage === 'ku'
                ? 'فەیسەڵ عوتەیبی'
                : 'فيصل العتيبي';

      const demoEmail =
        role === 'doctor'
          ? 'doctor@sehati.iq'
          : role === 'pharmacy'
            ? 'pharmacy@sehati.iq'
            : 'client@sehati.iq';
      let user = await findUserByPhone(phone);
      if (!user) {
        user = await createUserDb({
          accountId: `demo-${role}-${crypto.randomBytes(3).toString('hex')}`,
          email: demoEmail,
          phone,
          fullName,
          role,
          preferredLanguage,
          passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
          age: role === 'patient' ? 32 : role === 'doctor' ? 41 : undefined,
          address:
            role === 'patient'
              ? 'بعقوبة المركز — حي المعلمين'
              : role === 'doctor'
                ? 'مركز النخبة للقلب — البرج الطبي'
                : 'شارع بعقوبة المركزي، مبنى 42',
          personalPhone: phone,
          clinicPhone: role === 'doctor' ? '07708881122' : undefined,
          pharmacyPhone: role === 'pharmacy' ? '+964 770 452 8810' : undefined,
          specialtyId: role === 'doctor' ? 'cardiology' : undefined,
          clinicName: role === 'doctor' ? 'مركز النخبة للقلب — البرج الطبي' : undefined,
          pharmacyName: role === 'pharmacy' ? 'صيدلية الشفاء المركزية' : undefined,
          ownerName: role === 'pharmacy' ? 'د. سرمد العبيدي' : undefined,
          doctorId: role === 'doctor' ? 1 : undefined,
          pharmacyId: role === 'pharmacy' ? 1 : undefined,
          lat: 33.768,
          lng: 44.624,
          isApproved: true,
          isActive: true,
        });
      } else {
        await updateUserLanguageDb(user.id, preferredLanguage);
        user.preferredLanguage = preferredLanguage;
      }

      const token = signToken({
        sub: user.id,
        accountId: user.accountId,
        phone: user.phone,
        role: user.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.json({
        access_token: token,
        token_type: 'bearer',
        user: await serializeUserProfile(user),
      });
    }),
  );

  // Login endpoint matching SehatiApiService.login
  api.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const rawIdentifier =
        typeof req.body?.phone === 'string' && req.body.phone.trim()
          ? req.body.phone
          : typeof req.body?.email === 'string' && req.body.email.trim()
            ? req.body.email
            : typeof req.body?.phone_or_email === 'string'
              ? req.body.phone_or_email
              : '';
      const phone = rawIdentifier.trim();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const preferredLanguage = normalizeLang(req.body?.preferred_language);

      if (!phone || !password) {
        res.status(400).json({ detail: 'Phone and password are required' });
        return;
      }

      // Environment-configured admin passcode always overrides claimed fallback
      const envPasscode = getEnvAdminPasscode();
      if (envPasscode.length > 0 && (phone === 'admin' || phone === '07709999999')) {
        const expected = Buffer.from(envPasscode, 'utf8');
        const actual = Buffer.from(password, 'utf8');
        if (expected.length === actual.length && crypto.timingSafeEqual(expected, actual)) {
          let envAdmin =
            (await findAdminUserByPhone(phone)) ?? (await findAdminUserByPhone('admin'));
          if (!envAdmin) {
            envAdmin = await createUserDb({
              accountId: 'adm-env-root',
              phone: 'admin',
              fullName: 'Sehati Administrator',
              role: 'admin',
              preferredLanguage,
              passwordHash: hashPassword(envPasscode),
              isApproved: true,
              isActive: true,
            });
          }
          const token = signToken({
            sub: envAdmin.id,
            accountId: envAdmin.accountId,
            phone: envAdmin.phone,
            role: 'admin',
            exp: Date.now() + 1000 * 60 * 60 * 12,
          });
          res.json({
            access_token: token,
            token_type: 'bearer',
            user: {
              id: envAdmin.id,
              account_id: envAdmin.accountId,
              phone: envAdmin.phone,
              full_name: envAdmin.fullName,
              role: envAdmin.role,
              preferred_language: preferredLanguage,
            },
          });
          return;
        }
      }

      const user = isValidEmail(phone)
        ? await findUserByEmail(phone)
        : await findUserByPhone(phone);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ detail: 'Invalid phone/email or password' });
        return;
      }
      if (!user.isActive) {
        res.status(403).json({ detail: 'Account is suspended' });
        return;
      }

      await updateUserLanguageDb(user.id, preferredLanguage);
      user.preferredLanguage = preferredLanguage;
      const token = signToken({
        sub: user.id,
        accountId: user.accountId,
        phone: user.phone,
        role: user.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.json({
        access_token: token,
        token_type: 'bearer',
        user: await serializeUserProfile(user),
      });
    }),
  );

  // Email or SMS Forgot-Password: sends 6-digit verification code to registered email or phone
  api.post(
    '/auth/forgot-password',
    asyncHandler(async (req, res) => {
      const email = normalizeEmail(req.body?.email);
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const lang = normalizeLang(req.body?.preferred_language ?? req.headers['accept-language']);
      const useEmail =
        req.body?.channel === 'email' || (email.length > 0 && req.body?.channel !== 'phone');

      if (useEmail) {
        if (!isValidEmail(email)) {
          res.status(400).json({ detail: 'Valid email address is required' });
          return;
        }

        let user = await findUserByEmail(email);
        if (
          !user &&
          (email === 'client@sehati.iq' ||
            email === 'doctor@sehati.iq' ||
            email === 'pharmacy@sehati.iq')
        ) {
          const demoRole: UserRole =
            email === 'doctor@sehati.iq'
              ? 'doctor'
              : email === 'pharmacy@sehati.iq'
                ? 'pharmacy'
                : 'patient';
          const demoPhone =
            demoRole === 'doctor'
              ? '07701111111'
              : demoRole === 'pharmacy'
                ? '07702222222'
                : '07700000000';
          user =
            (await findUserByPhone(demoPhone)) ??
            (await createUserDb({
              accountId: `demo-${demoRole}-${crypto.randomBytes(3).toString('hex')}`,
              email,
              phone: demoPhone,
              fullName:
                demoRole === 'doctor'
                  ? 'د. طارق المنصور'
                  : demoRole === 'pharmacy'
                    ? 'صيدلية الشفاء المركزية'
                    : 'فيصل العتيبي',
              role: demoRole,
              preferredLanguage: lang,
              passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
              doctorId: demoRole === 'doctor' ? 1 : undefined,
              pharmacyId: demoRole === 'pharmacy' ? 1 : undefined,
              isApproved: true,
              isActive: true,
            }));
        }

        if (!user) {
          res.status(404).json({ detail: 'Email address is not registered' });
          return;
        }

        const otp = String(crypto.randomInt(100000, 999999));
        await upsertResetTokenDb({
          phone: `email:${email}`,
          codeHash: hashPassword(otp),
          expiresAtMs: Date.now() + 1000 * 60 * 10,
          attempts: 0,
        });

        const { deliveredLive } = await sendPasswordResetEmailIfConfigured(email, otp, lang);

        const emailPreview = deliveredLive
          ? lang === 'en'
            ? `Verification email sent to ${email}. Check your inbox and enter the 6-digit code.`
            : lang === 'ku'
              ? `ئیمەیڵی دڵنیاکردنەوە نێردرا بۆ ${email}. کۆدی ٦ ژمارەیی بنووسە.`
              : `تم إرسال رمز التحقق إلى بريدك الإلكتروني ${email}. يرجى التحقق من صندوق الوارد.`
          : lang === 'en'
            ? `Sehati Email (${email}): Your password recovery code is ${otp}. Enter it to set a new password and sign in again.`
            : lang === 'ku'
              ? `ئیمەیڵی تەندروستیم (${email}): کۆدی گەڕاندنەوەی وشەی نهێنیت بریتییە لە ${otp}.`
              : `بريد صحتي (${email}): رمز استعادة كلمة السر الخاص بك هو ${otp}. استخدمه لتعيين كلمة مرور جديدة وتأكيد الدخول مرة أخرى.`;

        res.json({
          sent: true,
          channel: 'email',
          email,
          phone: user.phone,
          expires_in_seconds: 600,
          delivered_live: deliveredLive,
          sms_preview: emailPreview,
          email_preview: emailPreview,
          ...(deliveredLive ? {} : { verification_code_demo: otp }),
        });
        return;
      }

      if (phone.length < 6 || phone.length > 24) {
        res.status(400).json({ detail: 'Valid phone number is required' });
        return;
      }

      let user = await findUserByPhone(phone);
      if (
        !user &&
        (phone === '07700000000' || phone === '07701111111' || phone === '07702222222')
      ) {
        const demoRole: UserRole =
          phone === '07701111111' ? 'doctor' : phone === '07702222222' ? 'pharmacy' : 'patient';
        const demoEmail =
          demoRole === 'doctor'
            ? 'doctor@sehati.iq'
            : demoRole === 'pharmacy'
              ? 'pharmacy@sehati.iq'
              : 'client@sehati.iq';
        user = await createUserDb({
          accountId: `demo-${demoRole}-${crypto.randomBytes(3).toString('hex')}`,
          email: demoEmail,
          phone,
          fullName:
            demoRole === 'doctor'
              ? 'د. طارق المنصور'
              : demoRole === 'pharmacy'
                ? 'صيدلية الشفاء المركزية'
                : 'فيصل العتيبي',
          role: demoRole,
          preferredLanguage: lang,
          passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
          doctorId: demoRole === 'doctor' ? 1 : undefined,
          pharmacyId: demoRole === 'pharmacy' ? 1 : undefined,
          isApproved: true,
          isActive: true,
        });
      }

      if (!user) {
        res.status(404).json({ detail: 'Phone number is not registered' });
        return;
      }

      const otp = String(crypto.randomInt(100000, 999999));
      await upsertResetTokenDb({
        phone,
        codeHash: hashPassword(otp),
        expiresAtMs: Date.now() + 1000 * 60 * 10,
        attempts: 0,
      });

      const smsPreview =
        lang === 'en'
          ? `Sehati SMS: Your verification code is ${otp}. Enter it to set a new password and sign in again.`
          : lang === 'ku'
            ? `پەیامی SMS ی تەندروستیم: کۆدی دڵنیاکردنەوەت بریتییە لە ${otp} بۆ گۆڕینی وشەی نهێنی.`
            : `رسالة SMS من صحتي: رمز التحقق الخاص بك هو ${otp}. استخدمه لتعيين كلمة مرور جديدة وتأكيد الدخول مرة أخرى.`;

      res.json({
        sent: true,
        channel: 'phone',
        phone,
        expires_in_seconds: 600,
        delivered_live: false,
        sms_preview: smsPreview,
        verification_code_demo: otp,
      });
    }),
  );

  // Confirm email or SMS verification code, reset password, and require re-login confirmation
  api.post(
    '/auth/reset-password',
    asyncHandler(async (req, res) => {
      const email = normalizeEmail(req.body?.email);
      const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';
      const useEmail = email.length > 0;
      const resetKey = useEmail ? `email:${email}` : phone;

      if ((!email && !phone) || !code) {
        res.status(400).json({ detail: 'Email or phone and verification code are required' });
        return;
      }
      if (useEmail && !isValidEmail(email)) {
        res.status(400).json({ detail: 'Valid email address is required' });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ detail: 'New password must be at least 6 characters' });
        return;
      }

      const record = await getResetTokenDb(resetKey);
      if (!record || Date.now() > record.expiresAtMs) {
        await deleteResetTokenDb(resetKey);
        res.status(400).json({ detail: 'Verification code is invalid or expired' });
        return;
      }
      if (record.attempts >= 5) {
        await deleteResetTokenDb(resetKey);
        res.status(429).json({ detail: 'Too many failed verification attempts. Request a new code.' });
        return;
      }

      if (!verifyPassword(code, record.codeHash)) {
        await incrementResetAttemptsDb(resetKey, record.attempts + 1);
        res.status(400).json({ detail: 'Incorrect verification code' });
        return;
      }

      const user = useEmail ? await findUserByEmail(email) : await findUserByPhone(phone);
      if (!user) {
        res.status(404).json({ detail: 'Account not found' });
        return;
      }

      await updateUserPasswordDb(user.id, hashPassword(newPassword));
      await deleteResetTokenDb(resetKey);

      res.json({
        reset: true,
        channel: useEmail ? 'email' : 'phone',
        phone: user.phone,
        email: user.email ?? null,
        require_relogin: true,
      });
    }),
  );

  // Current user profile
  api.get(
    '/users/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await findUserById(req.authUser!.sub);
      if (!user) {
        res.status(404).json({ detail: 'User not found' });
        return;
      }
      res.json({ user: await serializeUserProfile(user) });
    }),
  );

  // Update preferred language
  api.patch(
    '/users/me/language',
    requireAuth,
    asyncHandler(async (req, res) => {
      const preferredLanguage = normalizeLang(req.body?.preferred_language);
      await updateUserLanguageDb(req.authUser!.sub, preferredLanguage);
      res.json({ preferred_language: preferredLanguage, updated: true });
    }),
  );

  // Payment methods (never store or return PAN / CVV)
  api.get(
    '/me/payment-methods',
    requireAuth,
    asyncHandler(async (req, res) => {
      const cards = await listUserCardsDb(req.authUser!.sub);
      const userCards = cards.map((c) => ({
        id: c.id,
        label: c.label,
        last4: c.last4,
        expiry_month: c.expiryMonth,
        expiry_year: c.expiryYear,
        expiry_label: `${String(c.expiryMonth).padStart(2, '0')}/${String(c.expiryYear).slice(-2)}`,
        is_default: c.isDefault,
      }));
      res.json({ cards: userCards });
    }),
  );

  api.post(
    '/me/payment-methods',
    requireAuth,
    asyncHandler(async (req, res) => {
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim()
          ? req.body.label.trim().slice(0, 32)
          : 'Mastercard';
      const rawNumber = typeof req.body?.card_number === 'string' ? req.body.card_number : '';
      const last4 = sanitizeCardLast4(rawNumber);
      const expiryMonth = Number(req.body?.expiry_month);
      const expiryYear = Number(req.body?.expiry_year);
      const cvv = typeof req.body?.cvv === 'string' ? req.body.cvv.trim() : '';
      const setAsDefault = Boolean(req.body?.set_as_default ?? true);

      if (!last4) {
        res.status(400).json({ detail: 'Invalid card number (13-19 digits required)' });
        return;
      }
      if (!Number.isInteger(expiryMonth) || expiryMonth < 1 || expiryMonth > 12) {
        res.status(400).json({ detail: 'Invalid expiry month (1-12)' });
        return;
      }
      if (!Number.isInteger(expiryYear) || expiryYear < 2025 || expiryYear > 2050) {
        res.status(400).json({ detail: 'Invalid expiry year' });
        return;
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        res.status(400).json({ detail: 'Invalid CVV (3-4 digits)' });
        return;
      }

      const created = await createPaymentCardDb({
        id: `pm_${crypto.randomBytes(6).toString('hex')}`,
        userId: req.authUser!.sub,
        label,
        last4,
        expiryMonth,
        expiryYear,
        setAsDefault,
      });

      res.status(201).json({
        id: created.id,
        label: created.label,
        last4: created.last4,
        expiry_month: created.expiryMonth,
        expiry_year: created.expiryYear,
        expiry_label: `${String(created.expiryMonth).padStart(2, '0')}/${String(created.expiryYear).slice(-2)}`,
        is_default: created.isDefault,
      });
    }),
  );

  api.delete(
    '/me/payment-methods/:cardId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const cardId = String(req.params.cardId || '');
      const deleted = await deleteOwnedCardDb(cardId, req.authUser!.sub);
      if (!deleted) {
        res.status(404).json({ detail: 'Payment method not found' });
        return;
      }
      res.json({ deleted: true, id: cardId });
    }),
  );

  // Search Doctors by medical specialty & query (Premium first)
  api.get(
    '/doctors',
    asyncHandler(async (req, res) => {
      const lang = normalizeLang(req.query.lang ?? req.headers['accept-language']);
      const lat = Number(req.query.lat ?? 33.76);
      const lng = Number(req.query.lng ?? 44.63);
      const radiusKm = Number(req.query.radius_km ?? 50);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const specialtyFilter =
        typeof req.query.specialty === 'string'
          ? req.query.specialty.trim().toLowerCase()
          : 'all';
      const prioritizePremium = String(req.query.prioritize_premium ?? 'true') !== 'false';

      const doctorsList = await listDoctorsDb();
      const list = doctorsList
        .map((d) => ({
          id: d.id,
          slug: d.slug,
          specialty_id: d.specialtyId,
          name: d.name[lang],
          name_i18n: d.name,
          specialty: d.specialty[lang],
          specialty_i18n: d.specialty,
          clinic: d.clinic[lang],
          clinic_i18n: d.clinic,
          fee_iqd: d.feeIqd,
          rating: d.rating,
          is_premium: d.isPremium,
          premium_plan: d.isPremium ? (d.premiumPlan ?? '1_month') : null,
          premium_expires_at: d.isPremium ? (d.premiumExpiresAt ?? null) : null,
          available_slots: d.availableSlots,
          lat: d.lat,
          lng: d.lng,
          age: d.age ?? null,
          personal_phone: d.personalPhone ?? null,
          clinic_phone: d.clinicPhone ?? null,
          license_image_url: d.licenseImageUrl ?? null,
          distance_km: haversineKm(lat, lng, d.lat, d.lng),
        }))
        .filter((d) => {
          if (specialtyFilter && specialtyFilter !== 'all' && d.specialty_id !== specialtyFilter) {
            return false;
          }
          if (Number.isFinite(radiusKm) && d.distance_km > radiusKm) return false;
          if (!q) return true;
          return (
            d.name_i18n.ar.toLowerCase().includes(q) ||
            d.name_i18n.ku.toLowerCase().includes(q) ||
            d.name_i18n.en.toLowerCase().includes(q) ||
            d.specialty_i18n.ar.toLowerCase().includes(q) ||
            d.specialty_i18n.ku.toLowerCase().includes(q) ||
            d.specialty_i18n.en.toLowerCase().includes(q) ||
            d.specialty_id.toLowerCase().includes(q) ||
            d.clinic_i18n.ar.toLowerCase().includes(q) ||
            d.clinic_i18n.ku.toLowerCase().includes(q) ||
            d.clinic_i18n.en.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => {
          if (prioritizePremium && a.is_premium !== b.is_premium) {
            return a.is_premium ? -1 : 1;
          }
          return a.distance_km - b.distance_km;
        });

      res.json({ doctors: list });
    }),
  );

  // Appointments
  api.get(
    '/appointments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : 'mine';
      const role = req.authUser?.role;
      let rows: ServerAppointment[];

      if (scope === 'clinic' && (role === 'doctor' || role === 'admin')) {
        const requestedDocId = req.query.doctor_id ? Number(req.query.doctor_id) : undefined;
        let filterDocId =
          requestedDocId && Number.isInteger(requestedDocId) && requestedDocId > 0
            ? requestedDocId
            : undefined;
        if (role === 'doctor' && filterDocId === undefined) {
          const me = await findUserById(req.authUser!.sub);
          if (me?.doctorId) filterDocId = me.doctorId;
        }
        rows = await listAppointmentsForClinicDb(filterDocId);
      } else {
        rows = await listAppointmentsForUserDb(req.authUser!.sub);
      }

      const [allDoctors, allUsers] = await Promise.all([listDoctorsDb(), listUsersDb()]);
      const docsById = new Map(allDoctors.map((d) => [d.id, d]));
      const usersById = new Map(allUsers.map((u) => [u.id, u]));

      const enriched = rows.map((a) => {
        const doc = docsById.get(a.doctorId);
        const patient = usersById.get(a.userId);
        return {
          id: a.id,
          user_id: a.userId,
          patient_name: patient?.fullName ?? null,
          patient_phone: patient?.phone ?? null,
          doctor_id: a.doctorId,
          doctor_slug: doc?.slug ?? `doc-${a.doctorId}`,
          doctor_name_i18n: a.doctorName,
          specialty_id: doc?.specialtyId ?? 'internal',
          specialty_i18n: doc?.specialty ?? null,
          clinic_i18n: doc?.clinic ?? null,
          appointment_date: a.appointmentDate,
          preferred_window: a.preferredWindow,
          confirmed_time: a.confirmedTime,
          payment_method: a.paymentMethod,
          patient_notes: a.patientNotes ?? null,
          status: a.status,
          pass_code: a.passCode,
          created_at: a.createdAt,
        };
      });

      res.json({ appointments: enriched });
    }),
  );

  api.post(
    '/appointments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const doctorId = Number(req.body?.doctor_id);
      const appointmentDate =
        typeof req.body?.appointment_date === 'string' ? req.body.appointment_date.trim() : '';
      const preferredWindow =
        typeof req.body?.preferred_window === 'string' ? req.body.preferred_window.trim() : '';
      const rawMethod =
        typeof req.body?.payment_method === 'string' ? req.body.payment_method.trim() : '';
      const paymentMethod: ServerAppointment['paymentMethod'] =
        rawMethod === 'mastercard_online' || rawMethod === 'card'
          ? rawMethod
          : rawMethod === 'pay_on_arrival'
            ? 'pay_on_arrival'
            : 'cash';
      const isCardPayment = paymentMethod === 'mastercard_online' || paymentMethod === 'card';
      const paymentMethodId =
        typeof req.body?.payment_method_id === 'string'
          ? req.body.payment_method_id.trim()
          : undefined;
      const patientNotes =
        typeof req.body?.patient_notes === 'string'
          ? req.body.patient_notes.trim().slice(0, 300)
          : undefined;

      const doc = await findDoctorByIdDb(doctorId);
      if (!doc) {
        res.status(404).json({ detail: 'Doctor not found' });
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
        res.status(400).json({ detail: 'Invalid appointment_date (YYYY-MM-DD)' });
        return;
      }
      if (!preferredWindow) {
        res.status(400).json({ detail: 'preferred_window is required' });
        return;
      }
      if (isCardPayment) {
        if (!paymentMethodId) {
          res.status(400).json({ detail: 'payment_method_id required for card payment' });
          return;
        }
        const owned = await findOwnedCardDb(paymentMethodId, req.authUser!.sub);
        if (!owned) {
          res.status(404).json({ detail: 'Saved card not found for user' });
          return;
        }
      }

      const created = await createAppointmentDb({
        userId: req.authUser!.sub,
        doctorId: doc.id,
        doctorName: doc.name,
        appointmentDate,
        preferredWindow,
        confirmedTime: preferredWindow,
        paymentMethod,
        paymentMethodId,
        patientNotes,
        status: 'confirmed',
        passCode: `SH-${Math.floor(1000 + Math.random() * 8999)}`,
      });

      res.status(201).json({
        id: created.id,
        doctor_id: created.doctorId,
        doctor_slug: doc.slug,
        doctor_name_i18n: doc.name,
        specialty_i18n: doc.specialty,
        clinic_i18n: doc.clinic,
        appointment_date: created.appointmentDate,
        preferred_window: created.preferredWindow,
        confirmed_time: created.confirmedTime,
        payment_method: created.paymentMethod,
        status: created.status,
        pass_code: created.passCode,
      });
    }),
  );

  api.patch(
    '/appointments/:appointmentId/confirm-time',
    requireAuth,
    asyncHandler(async (req, res) => {
      const appointmentId = Number(req.params.appointmentId);
      const apt = await findAppointmentByIdDb(appointmentId);
      if (!apt) {
        res.status(404).json({ detail: 'Appointment not found' });
        return;
      }
      if (
        apt.userId !== req.authUser?.sub &&
        req.authUser?.role !== 'admin' &&
        req.authUser?.role !== 'doctor'
      ) {
        res.status(403).json({ detail: 'Not authorized to modify this appointment' });
        return;
      }

      const confirmedTime =
        typeof req.body?.confirmed_time === 'string' ? req.body.confirmed_time.trim() : '';
      const statusRaw =
        typeof req.body?.status === 'string' ? req.body.status.trim() : 'confirmed';
      if (!confirmedTime) {
        res.status(400).json({ detail: 'confirmed_time is required' });
        return;
      }
      if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(statusRaw)) {
        res.status(400).json({ detail: 'Invalid appointment status' });
        return;
      }

      await updateAppointmentTimeStatusDb(
        apt.id,
        confirmedTime,
        statusRaw as ServerAppointment['status'],
      );
      res.json({
        id: apt.id,
        confirmed_time: confirmedTime,
        status: statusRaw,
      });
    }),
  );

  api.post(
    '/appointments/check-in',
    requireAuth,
    asyncHandler(async (req, res) => {
      const rawCode =
        typeof req.body?.pass_code === 'string' ? req.body.pass_code.trim().slice(0, 64) : '';
      if (!rawCode || !/^[A-Za-z0-9_-]{3,64}$/.test(rawCode)) {
        res.status(400).json({ detail: 'Valid pass_code is required' });
        return;
      }

      const normalized = rawCode.toUpperCase();
      const apt = await findAppointmentByPassCodeDb(normalized);
      if (!apt) {
        res.status(404).json({ detail: 'Appointment pass not found' });
        return;
      }
      if (
        apt.userId !== req.authUser?.sub &&
        req.authUser?.role !== 'admin' &&
        req.authUser?.role !== 'doctor'
      ) {
        res.status(403).json({ detail: 'Not authorized to check in this appointment' });
        return;
      }
      if (apt.status === 'cancelled') {
        res.status(409).json({ detail: 'Appointment is cancelled', status: apt.status });
        return;
      }

      const alreadyCompleted = apt.status === 'completed';
      if (!alreadyCompleted) {
        await completeAppointmentDb(apt.id);
      }
      res.json({
        id: apt.id,
        pass_code: apt.passCode,
        status: 'completed',
        already_completed: alreadyCompleted,
        appointment_date: apt.appointmentDate,
        confirmed_time: apt.confirmedTime,
      });
    }),
  );

  // Pharmacies, manual pharmacy, products, chat
  api.get(
    '/pharmacies',
    asyncHandler(async (req, res) => {
      const lang = normalizeLang(req.query.lang ?? req.headers['accept-language']);
      const lat = Number(req.query.lat ?? 33.76);
      const lng = Number(req.query.lng ?? 44.63);
      const radiusKm = Number(req.query.radius_km ?? 100);
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const only24h = String(req.query.only_24h ?? 'false') === 'true';
      const prioritizePremium = String(req.query.prioritize_premium ?? 'true') === 'true';

      const pharmaciesList = await listPharmaciesDb();
      const list = pharmaciesList
        .map((ph) => ({
          id: ph.id,
          slug: ph.slug,
          name: ph.name[lang],
          name_i18n: ph.name,
          address: ph.address[lang],
          address_i18n: ph.address,
          district_area: ph.districtArea,
          phone: ph.phone,
          latitude: ph.lat,
          longitude: ph.lng,
          is_24_hours: ph.is24Hours,
          has_delivery: ph.hasDelivery,
          accepts_insurance: ph.acceptsInsurance,
          is_premium: ph.isPremium,
          active_premium: ph.isPremium,
          premium_plan: ph.isPremium ? (ph.premiumPlan ?? '1_month') : null,
          premium_expires_at: ph.isPremium ? (ph.premiumExpiresAt ?? null) : null,
          owner_name: ph.ownerName ?? null,
          owner_phone: ph.ownerPhone ?? null,
          license_image_url: ph.licenseImageUrl ?? null,
          approval_status: ph.approvalStatus ?? 'approved',
          rating: ph.rating,
          distance_km: haversineKm(lat, lng, ph.lat, ph.lng),
        }))
        .filter((ph) => {
          if (only24h && !ph.is_24_hours) return false;
          if (Number.isFinite(radiusKm) && ph.distance_km > radiusKm) return false;
          if (!q) return true;
          return (
            ph.name_i18n.ar.toLowerCase().includes(q) ||
            ph.name_i18n.ku.toLowerCase().includes(q) ||
            ph.name_i18n.en.toLowerCase().includes(q) ||
            ph.address_i18n.ar.toLowerCase().includes(q) ||
            ph.address_i18n.ku.toLowerCase().includes(q) ||
            ph.address_i18n.en.toLowerCase().includes(q) ||
            ph.district_area.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => {
          if (prioritizePremium && a.is_premium !== b.is_premium) {
            return a.is_premium ? -1 : 1;
          }
          return a.distance_km - b.distance_km;
        });

      res.json({ pharmacies: list });
    }),
  );

  api.post(
    '/pharmacies/manual',
    requireAuth,
    asyncHandler(async (req, res) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
      const address =
        typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
      const districtArea =
        typeof req.body?.district_area === 'string'
          ? req.body.district_area.trim().slice(0, 80)
          : 'Baqubah';
      const latitude = Number(req.body?.latitude);
      const longitude = Number(req.body?.longitude);
      const is24Hours = Boolean(req.body?.is_24_hours ?? false);

      if (name.length < 2 || address.length < 3) {
        res.status(400).json({ detail: 'Pharmacy name and address are required' });
        return;
      }
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        res.status(400).json({ detail: 'Valid latitude and longitude coordinates are required' });
        return;
      }

      const created = await createPharmacyDb(
        {
          name: { ar: name, ku: name, en: name },
          address: { ar: address, ku: address, en: address },
          districtArea,
          phone: '+964 770 000 0000',
          lat: latitude,
          lng: longitude,
          is24Hours,
          hasDelivery: true,
          acceptsInsurance: false,
          isPremium: false,
          approvalStatus: 'pending',
          rating: 4.8,
          createdByUserId: req.authUser!.sub,
        },
        'ph-manual',
      );

      res.status(201).json({
        id: created.id,
        slug: created.slug,
        name,
        address,
        district_area: districtArea,
        latitude,
        longitude,
        is_24_hours: is24Hours,
        approval_status: 'pending',
      });
    }),
  );

  api.get(
    '/pharmacies/:pharmacyId/products',
    asyncHandler(async (req, res) => {
      const pharmacyId = Number(req.params.pharmacyId);
      const lang = normalizeLang(req.query.lang ?? req.headers['accept-language']);
      const ph = await findPharmacyByIdDb(pharmacyId);
      if (!ph) {
        res.status(404).json({ detail: 'Pharmacy not found' });
        return;
      }
      const items = pharmacyProducts
        .filter((p) => p.pharmacyId === pharmacyId || pharmacyId > 2)
        .slice(0, 6)
        .map((p) => ({
          id: p.id,
          pharmacy_id: pharmacyId,
          name: p.name[lang],
          title_ar: p.name.ar,
          title_ku: p.name.ku,
          title_en: p.name.en,
          category: p.category[lang],
          price_iqd: p.priceIqd,
          discount_percent: p.discountPercent ?? 0,
          in_stock: p.inStock,
          requires_prescription: p.requiresPrescription,
        }));
      res.json({ products: items });
    }),
  );

  api.get(
    '/pharmacies/:pharmacyId/chat/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const pharmacyId = Number(req.params.pharmacyId);
      const msgs = await listPharmacyMessagesDb(pharmacyId, req.authUser!.sub);
      res.json({ messages: msgs });
    }),
  );

  api.post(
    '/pharmacies/:pharmacyId/chat/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const pharmacyId = Number(req.params.pharmacyId);
      const ph = await findPharmacyByIdDb(pharmacyId);
      if (!ph) {
        res.status(404).json({ detail: 'Pharmacy not found' });
        return;
      }

      const messageType = req.body?.message_type ?? 'text';
      if (!['text', 'prescription', 'prescription_ref', 'image'].includes(messageType)) {
        res.status(400).json({ detail: 'Invalid message_type' });
        return;
      }

      const content =
        typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 800) : '';
      const attachmentUrl = req.body?.attachment_url;
      const medicalRecordId =
        req.body?.medical_record_id !== undefined
          ? Number(req.body.medical_record_id)
          : undefined;

      if (attachmentUrl !== undefined && !isSafeHttpOrRelativeUrl(attachmentUrl)) {
        res.status(400).json({ detail: 'Invalid attachment_url scheme' });
        return;
      }
      if (!content && !attachmentUrl && !medicalRecordId) {
        res.status(400).json({ detail: 'Message content or attachment is required' });
        return;
      }

      const lang = normalizeLang(req.headers['accept-language']);
      const patientMsg: Omit<ServerChatMessage, 'createdAt'> = {
        id: `msg-${crypto.randomBytes(4).toString('hex')}`,
        pharmacyId,
        userId: req.authUser!.sub,
        sender: 'patient',
        messageType,
        content,
        attachmentUrl: typeof attachmentUrl === 'string' ? attachmentUrl.trim() : undefined,
        medicalRecordId: Number.isFinite(medicalRecordId) ? medicalRecordId : undefined,
      };

      const replyText =
        lang === 'en'
          ? `Received by ${ph.name.en}. Pharmacist is reviewing your request.`
          : lang === 'ku'
            ? `لەلایەن ${ph.name.ku} وەرگیرا. دەرمانساز پێداچوونەوە بۆ داواکارییەکەت دەکات.`
            : `تم استلام رسالتك في ${ph.name.ar}. يقوم الصيدلي المناوب بمراجعة الطلب الآن.`;

      const pharmacyReply: Omit<ServerChatMessage, 'createdAt'> = {
        id: `msg-${crypto.randomBytes(4).toString('hex')}`,
        pharmacyId,
        userId: req.authUser!.sub,
        sender: 'pharmacy',
        messageType: 'text',
        content: replyText,
      };

      const saved = await createPharmacyMessagesPairDb(patientMsg, pharmacyReply);
      res.status(201).json(saved);
    }),
  );

  // Premium Subscription Checkout (1m: 25,000 | 3m: 70,000 | 1y: 250,000 IQD)
  api.post(
    '/subscriptions/premium/checkout',
    requireAuth,
    asyncHandler(async (req, res) => {
      const role = req.authUser?.role;
      if (role !== 'doctor' && role !== 'pharmacy' && role !== 'admin') {
        res
          .status(403)
          .json({ detail: 'Doctor, pharmacy owner, or admin role required for subscription management' });
        return;
      }
      const subscriberType = req.body?.subscriber_type;
      const targetId = Number(req.body?.target_id);
      const paymentMethodId =
        typeof req.body?.payment_method_id === 'string' ? req.body.payment_method_id.trim() : '';
      const plan = resolvePremiumPlan(
        req.body?.plan_id,
        req.body?.duration_months,
        req.body?.amount_iqd,
      );

      if (subscriberType !== 'doctor' && subscriberType !== 'pharmacy') {
        res.status(400).json({ detail: 'subscriber_type must be doctor or pharmacy' });
        return;
      }
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ detail: 'Valid target_id is required' });
        return;
      }
      if (!plan) {
        res.status(400).json({
          detail: 'Invalid premium plan. Choose 1_month (25000), 3_months (70000), or 1_year (250000).',
        });
        return;
      }

      if (role !== 'admin') {
        const currentUser = await findUserById(req.authUser!.sub);
        if (role === 'doctor' && (subscriberType !== 'doctor' || currentUser?.doctorId !== targetId)) {
          res.status(403).json({ detail: 'Not authorized to manage this doctor subscription' });
          return;
        }
        if (
          role === 'pharmacy' &&
          (subscriberType !== 'pharmacy' || currentUser?.pharmacyId !== targetId)
        ) {
          res.status(403).json({ detail: 'Not authorized to manage this pharmacy subscription' });
          return;
        }
      }

      const card = await findOwnedCardDb(paymentMethodId, req.authUser!.sub);
      if (!card) {
        res.status(404).json({ detail: 'Saved payment method not found' });
        return;
      }

      const expiresAt = addMonthsIso(plan.durationMonths);

      if (subscriberType === 'doctor') {
        const updated = await updateDoctorPremiumDb(targetId, {
          isPremium: true,
          premiumPlan: plan.id,
          premiumAmountIqd: plan.amountIqd,
          premiumExpiresAt: expiresAt,
        });
        if (!updated) {
          res.status(404).json({ detail: 'Doctor not found' });
          return;
        }
      } else {
        const updated = await updatePharmacyPremiumDb(targetId, {
          isPremium: true,
          premiumPlan: plan.id,
          premiumAmountIqd: plan.amountIqd,
          premiumExpiresAt: expiresAt,
        });
        if (!updated) {
          res.status(404).json({ detail: 'Pharmacy not found' });
          return;
        }
      }

      res.status(201).json({
        subscription_id: `sub_${crypto.randomBytes(5).toString('hex')}`,
        subscriber_type: subscriberType,
        target_id: targetId,
        plan_id: plan.id,
        duration_months: plan.durationMonths,
        amount_iqd: plan.amountIqd,
        expires_at: expiresAt,
        card_last4: card.last4,
        status: 'active',
      });
    }),
  );

  // Medical Records & Medication Reminders
  api.get(
    '/medical-records',
    requireAuth,
    asyncHandler(async (req, res) => {
      const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : 'all';
      const records = await listMedicalRecordsDb(
        req.authUser!.sub,
        req.authUser?.role === 'admin',
        scope,
      );
      res.json({ records });
    }),
  );

  api.post(
    '/medical-records',
    requireAuth,
    asyncHandler(async (req, res) => {
      const requestedPatientId = Number(req.body?.patient_id ?? req.authUser!.sub);
      const canWriteOtherPatient =
        req.authUser?.role === 'doctor' || req.authUser?.role === 'admin';
      const patientId =
        canWriteOtherPatient && Number.isInteger(requestedPatientId) && requestedPatientId > 0
          ? requestedPatientId
          : req.authUser!.sub;
      const recordType =
        typeof req.body?.record_type === 'string' ? req.body.record_type.trim().slice(0, 40) : '';
      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const details =
        typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 500) : '';
      const recordDate =
        typeof req.body?.record_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.record_date)
          ? req.body.record_date
          : new Date().toISOString().slice(0, 10);

      if (!recordType || !title) {
        res.status(400).json({ detail: 'record_type and title are required' });
        return;
      }

      const created = await createMedicalRecordDb({
        userId: req.authUser!.sub,
        patientId,
        recordType,
        title,
        details,
        recordDate,
      });

      res.status(201).json(created);
    }),
  );

  api.get(
    '/medication-reminders',
    requireAuth,
    asyncHandler(async (req, res) => {
      const reminders = await listMedicationRemindersDb(req.authUser!.sub);
      res.json({ reminders });
    }),
  );

  api.post(
    '/medication-reminders',
    requireAuth,
    asyncHandler(async (req, res) => {
      const medicineName =
        typeof req.body?.medicine_name === 'string'
          ? req.body.medicine_name.trim().slice(0, 120)
          : '';
      const dosageNote =
        typeof req.body?.dosage_note === 'string'
          ? req.body.dosage_note.trim().slice(0, 200)
          : undefined;
      const timesRaw: unknown[] = Array.isArray(req.body?.times_of_day)
        ? req.body.times_of_day
        : [];
      const timesOfDay = timesRaw
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 8);

      if (!medicineName || timesOfDay.length === 0) {
        res.status(400).json({ detail: 'medicine_name and times_of_day are required' });
        return;
      }

      const created = await createMedicationReminderDb({
        userId: req.authUser!.sub,
        medicineName,
        dosageNote,
        timesOfDay,
        isEnabled: Boolean(req.body?.is_enabled ?? true),
      });

      res.status(201).json(created);
    }),
  );

  api.patch(
    '/medication-reminders/:reminderId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const reminderId = Number(req.params.reminderId);
      if (!Number.isInteger(reminderId) || reminderId <= 0) {
        res.status(400).json({ detail: 'Invalid reminderId' });
        return;
      }
      const isEnabled = Boolean(req.body?.is_enabled);
      const updated = await toggleMedicationReminderDb(reminderId, req.authUser!.sub, isEnabled);
      if (!updated) {
        res.status(404).json({ detail: 'Medication reminder not found' });
        return;
      }
      res.json(updated);
    }),
  );

  // Public Ad Banners
  api.get(
    '/ad-banners',
    asyncHandler(async (_req, res) => {
      const banners = await listAdBannersDb({ onlyActive: true });
      res.json({ banners });
    }),
  );

  // Admin Overview & Management
  api.get(
    '/admin/overview',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const lang = normalizeLang(req.query.lang ?? req.headers['accept-language']);
      const [allUsers, allDoctors, allPharmacies, aptCount, allBanners] = await Promise.all([
        listUsersDb(),
        listDoctorsDb(),
        listPharmaciesDb(),
        countAppointmentsDb(),
        listAdBannersDb(),
      ]);

      const premiumDoctors = allDoctors.filter((d) => d.isPremium);
      const premiumPharmacies = allPharmacies.filter((p) => p.isPremium);
      const premiumCount = premiumDoctors.length + premiumPharmacies.length;
      const premiumRevenueIqd =
        premiumDoctors.reduce((sum, d) => sum + (d.premiumAmountIqd ?? 25000), 0) +
        premiumPharmacies.reduce((sum, p) => sum + (p.premiumAmountIqd ?? 25000), 0);
      const pendingCount =
        allUsers.filter((u) => !u.isApproved).length +
        allDoctors.filter((d) => d.approvalStatus === 'pending').length +
        allPharmacies.filter((p) => p.approvalStatus === 'pending').length;

      res.json({
        summary: {
          users_count: allUsers.length,
          doctors_count: allDoctors.length,
          pharmacies_count: allPharmacies.length,
          appointments_count: aptCount,
          premium_count: premiumCount,
          pending_count: pendingCount,
          revenue_iqd: premiumRevenueIqd,
        },
        premium_subscriptions_count: premiumCount,
        premium_revenue_iqd: premiumRevenueIqd,
        accounts: allUsers.map((u) => ({
          account_id: u.accountId,
          phone: u.phone,
          full_name: u.fullName,
          role: u.role,
          is_approved: u.isApproved,
          is_active: u.isActive,
        })),
        doctors: allDoctors.map((d) => ({
          id: d.id,
          account_id: `doc-${d.id}`,
          name: d.name[lang],
          subtitle: `${d.specialty[lang]} • ${d.clinic[lang]}`,
          is_premium: d.isPremium,
          premium_plan: d.isPremium ? (d.premiumPlan ?? '1_month') : undefined,
          premium_amount_iqd: d.isPremium ? (d.premiumAmountIqd ?? 25000) : undefined,
          is_approved: d.approvalStatus !== 'pending',
        })),
        pharmacies: allPharmacies.map((p) => ({
          id: p.id,
          account_id: `ph-${p.id}`,
          name: p.name[lang],
          subtitle: `${p.districtArea} • ${p.is24Hours ? '24h' : p.address[lang]}`,
          is_premium: p.isPremium,
          premium_plan: p.isPremium ? (p.premiumPlan ?? '1_month') : undefined,
          premium_amount_iqd: p.isPremium ? (p.premiumAmountIqd ?? 25000) : undefined,
          is_approved: p.approvalStatus !== 'pending',
          is_manual_pharmacy: Boolean(p.createdByUserId),
        })),
        ad_banners: allBanners,
      });
    }),
  );

  api.patch(
    '/admin/accounts/:accountId/approval',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const accountId = String(req.params.accountId || '');
      const isApproved = Boolean(req.body?.is_approved);
      const isActive = Boolean(req.body?.is_active ?? true);

      if (accountId.startsWith('doc-')) {
        const idNum = Number(accountId.slice(4));
        const doc = await updateDoctorApprovalDb(idNum, isApproved ? 'approved' : 'pending');
        if (!doc) {
          res.status(404).json({ detail: 'Doctor not found' });
          return;
        }
        res.json({ account_id: accountId, is_approved: isApproved, is_active: true });
        return;
      }

      if (accountId.startsWith('ph-')) {
        const idNum = Number(accountId.slice(3));
        const ph = await updatePharmacyApprovalDb(idNum, isApproved ? 'approved' : 'pending');
        if (!ph) {
          res.status(404).json({ detail: 'Pharmacy not found' });
          return;
        }
        res.json({ account_id: accountId, is_approved: isApproved, is_active: true });
        return;
      }

      const target = await updateUserApprovalDb(accountId, isApproved, isActive);
      if (!target) {
        res.status(404).json({ detail: 'Account not found' });
        return;
      }
      res.json({
        account_id: target.accountId,
        is_approved: target.isApproved,
        is_active: target.isActive,
      });
    }),
  );

  api.patch(
    '/admin/subscriptions/premium',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const subscriberType = req.body?.subscriber_type;
      const targetId = Number(req.body?.target_id);
      const isPremium = Boolean(req.body?.is_premium);

      if (subscriberType === 'doctor') {
        const existing = await findDoctorByIdDb(targetId);
        if (!existing) {
          res.status(404).json({ detail: 'Doctor not found' });
          return;
        }
        const plan = isPremium
          ? resolvePremiumPlan(req.body?.plan_id, req.body?.duration_months, undefined) ??
            PREMIUM_PLANS['1_month']
          : undefined;
        const doc = await updateDoctorPremiumDb(targetId, {
          isPremium,
          premiumPlan: isPremium ? (existing.premiumPlan ?? plan?.id) : undefined,
          premiumAmountIqd: isPremium ? (existing.premiumAmountIqd ?? plan?.amountIqd) : undefined,
          premiumExpiresAt: isPremium
            ? (existing.premiumExpiresAt ?? addMonthsIso(plan?.durationMonths ?? 1))
            : undefined,
        });
        res.json({
          subscriber_type: 'doctor',
          target_id: targetId,
          is_premium: isPremium,
          premium_plan: doc?.premiumPlan ?? null,
          premium_amount_iqd: doc?.premiumAmountIqd ?? null,
          premium_expires_at: doc?.premiumExpiresAt ?? null,
        });
        return;
      }
      if (subscriberType === 'pharmacy') {
        const existing = await findPharmacyByIdDb(targetId);
        if (!existing) {
          res.status(404).json({ detail: 'Pharmacy not found' });
          return;
        }
        const plan = isPremium
          ? resolvePremiumPlan(req.body?.plan_id, req.body?.duration_months, undefined) ??
            PREMIUM_PLANS['1_month']
          : undefined;
        const ph = await updatePharmacyPremiumDb(targetId, {
          isPremium,
          premiumPlan: isPremium ? (existing.premiumPlan ?? plan?.id) : undefined,
          premiumAmountIqd: isPremium ? (existing.premiumAmountIqd ?? plan?.amountIqd) : undefined,
          premiumExpiresAt: isPremium
            ? (existing.premiumExpiresAt ?? addMonthsIso(plan?.durationMonths ?? 1))
            : undefined,
        });
        res.json({
          subscriber_type: 'pharmacy',
          target_id: targetId,
          is_premium: isPremium,
          premium_plan: ph?.premiumPlan ?? null,
          premium_amount_iqd: ph?.premiumAmountIqd ?? null,
          premium_expires_at: ph?.premiumExpiresAt ?? null,
        });
        return;
      }
      res.status(400).json({ detail: 'subscriber_type must be doctor or pharmacy' });
    }),
  );

  // Partner Ad Banners (Doctors & Pharmacy Owners publishing ads)
  api.get(
    '/partner/ad-banners',
    requireAuth,
    asyncHandler(async (req, res) => {
      const role = req.authUser?.role;
      if (role !== 'doctor' && role !== 'pharmacy' && role !== 'admin') {
        res.status(403).json({ detail: 'Doctor or pharmacy owner privileges required' });
        return;
      }
      const items =
        role === 'admin'
          ? await listAdBannersDb()
          : await listAdBannersDb({ ownerUserId: req.authUser!.sub });
      res.json({ banners: items });
    }),
  );

  api.post(
    '/partner/ad-banners',
    requireAuth,
    asyncHandler(async (req, res) => {
      const role = req.authUser?.role;
      if (role !== 'doctor' && role !== 'pharmacy' && role !== 'admin') {
        res.status(403).json({ detail: 'Doctor or pharmacy owner privileges required' });
        return;
      }

      const rawSection =
        typeof req.body?.section === 'string'
          ? req.body.section.trim().slice(0, 40)
          : 'patient_home';
      const allowedSections = new Set(['patient_home', 'doctors_tab', 'pharmacies_tab']);
      const section = allowedSections.has(rawSection) ? rawSection : 'patient_home';

      const titleAr =
        typeof req.body?.title_ar === 'string' ? req.body.title_ar.trim().slice(0, 140) : '';
      const userRecord = await findUserById(req.authUser!.sub);
      const sponsorName =
        typeof req.body?.sponsor_name === 'string' && req.body.sponsor_name.trim()
          ? req.body.sponsor_name.trim().slice(0, 80)
          : userRecord?.fullName || (role === 'pharmacy' ? 'صيدلية شريكة' : 'عيادة شريكة');

      const targetType: 'doctor' | 'pharmacy' =
        req.body?.target_type === 'pharmacy' || role === 'pharmacy' ? 'pharmacy' : 'doctor';

      const defaultImg =
        targetType === 'pharmacy'
          ? '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg'
          : '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg';
      const imageUrlAr =
        typeof req.body?.image_url_ar === 'string' && req.body.image_url_ar.trim()
          ? req.body.image_url_ar
          : defaultImg;

      if (!titleAr) {
        res.status(400).json({ detail: 'title_ar is required' });
        return;
      }
      if (!isSafeHttpOrRelativeUrl(imageUrlAr)) {
        res.status(400).json({ detail: 'Invalid image_url_ar scheme' });
        return;
      }

      const created = await createAdBannerDb({
        section,
        titleAr,
        sponsorName,
        imageUrlAr: imageUrlAr.trim(),
        targetType,
        ownerUserId: req.authUser!.sub,
        isActive: true,
      });
      res.status(201).json(created);
    }),
  );

  api.patch(
    '/partner/ad-banners/:bannerId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const role = req.authUser?.role;
      if (role !== 'doctor' && role !== 'pharmacy' && role !== 'admin') {
        res.status(403).json({ detail: 'Doctor or pharmacy owner privileges required' });
        return;
      }
      const bannerId = Number(req.params.bannerId);
      const banner = await findAdBannerByIdDb(bannerId);
      if (!banner) {
        res.status(404).json({ detail: 'Banner not found' });
        return;
      }
      if (role !== 'admin' && banner.ownerUserId !== req.authUser?.sub) {
        res.status(403).json({ detail: 'Not authorized to modify this ad' });
        return;
      }
      const updated = await toggleAdBannerDb(bannerId, Boolean(req.body?.is_active));
      res.json(updated);
    }),
  );

  api.post(
    '/admin/ad-banners',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const section =
        typeof req.body?.section === 'string' ? req.body.section.trim().slice(0, 40) : '';
      const titleAr =
        typeof req.body?.title_ar === 'string' ? req.body.title_ar.trim().slice(0, 140) : '';
      const sponsorName =
        typeof req.body?.sponsor_name === 'string' && req.body.sponsor_name.trim()
          ? req.body.sponsor_name.trim().slice(0, 80)
          : 'صحتي';
      const imageUrlAr = req.body?.image_url_ar;
      const targetType: 'doctor' | 'pharmacy' =
        req.body?.target_type === 'pharmacy' || section === 'pharmacies_tab'
          ? 'pharmacy'
          : 'doctor';

      if (!section || !titleAr) {
        res.status(400).json({ detail: 'section and title_ar are required' });
        return;
      }
      if (!isSafeHttpOrRelativeUrl(imageUrlAr)) {
        res.status(400).json({ detail: 'Invalid image_url_ar scheme' });
        return;
      }

      const created = await createAdBannerDb({
        section,
        titleAr,
        sponsorName,
        imageUrlAr: imageUrlAr.trim(),
        targetType,
        ownerUserId: req.authUser!.sub,
        isActive: true,
      });
      res.status(201).json(created);
    }),
  );

  api.patch(
    '/admin/ad-banners/:bannerId',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const bannerId = Number(req.params.bannerId);
      const updated = await toggleAdBannerDb(bannerId, Boolean(req.body?.is_active));
      if (!updated) {
        res.status(404).json({ detail: 'Banner not found' });
        return;
      }
      res.json(updated);
    }),
  );

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API route error:', err);
    if (!res.headersSent) {
      res.status(500).json({ detail: 'Internal server error' });
    }
  });

  app.use('/api/v1', api);

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    if (process.env.ENABLE_HMR !== 'true' && process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    if (!enableHmr) {
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return { data: {}, accept: noop, dispose: noop, prune: noop, invalidate: noop, on: noop, off: noop, send: noop };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        ws: enableHmr ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Sehati server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Sehati server:', err);
  process.exit(1);
});
