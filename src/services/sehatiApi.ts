import type { Language } from '../types/sehati';

export class SehatiApiException extends Error {
  readonly statusCode: number;
  readonly detail: string;

  constructor(params: { statusCode: number; message: string }) {
    super(params.message);
    this.name = 'SehatiApiException';
    this.statusCode = params.statusCode;
    this.detail = params.message;
  }

  override toString(): string {
    return `SehatiApiException(${this.statusCode}): ${this.message}`;
  }
}

export interface AuthUserProfile {
  id: number;
  account_id: string;
  email?: string | null;
  phone: string;
  full_name: string;
  role: 'patient' | 'doctor' | 'pharmacy' | 'admin';
  preferred_language: Language;
  age?: number | null;
  address?: string | null;
  personal_phone?: string | null;
  clinic_phone?: string | null;
  pharmacy_phone?: string | null;
  specialty_id?: string | null;
  clinic_name?: string | null;
  pharmacy_name?: string | null;
  owner_name?: string | null;
  license_image_url?: string | null;
  lat?: number | null;
  lng?: number | null;
  doctor_id?: number | null;
  pharmacy_id?: number | null;
  is_premium?: boolean;
  premium_plan?: PremiumPlanId | null;
  premium_expires_at?: string | null;
}

export interface AuthSessionResponse {
  access_token: string;
  token_type: string;
  user: AuthUserProfile;
}

export interface SavedPaymentMethod {
  id: string;
  label: string;
  last4: string;
  expiry_month: number;
  expiry_year: number;
  expiry_label?: string;
  is_default: boolean;
}

export interface PharmacyProductItem {
  id: number;
  pharmacy_id: number;
  name: string;
  title_ar?: string;
  title_ku?: string;
  title_en?: string;
  category: string;
  price_iqd: number;
  discount_percent?: number;
  in_stock: boolean;
  requires_prescription: boolean;
}

export interface PharmacyChatMessage {
  id: string;
  pharmacyId: number;
  sender: 'patient' | 'pharmacy';
  messageType: 'text' | 'prescription' | 'prescription_ref' | 'image';
  content: string;
  attachmentUrl?: string;
  medicalRecordId?: number;
  createdAt: string;
}

export interface AdBannerItem {
  id: number;
  section: string;
  titleAr: string;
  sponsorName?: string;
  imageUrlAr: string;
  targetType?: 'doctor' | 'pharmacy';
  ownerUserId?: number;
  isActive: boolean;
  createdAt: string;
}

export type PremiumPlanId = '1_month' | '3_months' | '1_year';

export interface PremiumSubscriptionPlan {
  id: PremiumPlanId;
  durationMonths: number;
  amountIqd: number;
}

export const PREMIUM_SUBSCRIPTION_PLANS: readonly PremiumSubscriptionPlan[] = [
  { id: '1_month', durationMonths: 1, amountIqd: 25000 },
  { id: '3_months', durationMonths: 3, amountIqd: 70000 },
  { id: '1_year', durationMonths: 12, amountIqd: 250000 },
] as const;

export interface PremiumCheckoutResponse {
  subscription_id: string;
  subscriber_type: 'doctor' | 'pharmacy';
  target_id: number;
  plan_id: PremiumPlanId;
  duration_months: number;
  amount_iqd: number;
  expires_at?: string;
  card_last4?: string;
  status: string;
}

export interface AdminOverviewResponse {
  summary: {
    users_count: number;
    doctors_count: number;
    pharmacies_count: number;
    appointments_count: number;
    premium_count: number;
    pending_count?: number;
    revenue_iqd?: number;
  };
  premium_subscriptions_count?: number;
  premium_revenue_iqd?: number;
  accounts: {
    account_id: string;
    phone: string;
    full_name: string;
    role: string;
    is_approved: boolean;
    is_active: boolean;
  }[];
  doctors: {
    id: number;
    account_id?: string;
    name: string;
    subtitle?: string;
    is_premium: boolean;
    premium_plan?: PremiumPlanId;
    premium_amount_iqd?: number;
    is_approved?: boolean;
  }[];
  pharmacies: {
    id: number;
    account_id?: string;
    name: string;
    subtitle?: string;
    is_premium: boolean;
    premium_plan?: PremiumPlanId;
    premium_amount_iqd?: number;
    is_approved?: boolean;
    is_manual_pharmacy?: boolean;
  }[];
  ad_banners: AdBannerItem[];
}

export class SehatiApiService {
  readonly baseUrl: string;
  readonly authToken?: string | null;

  constructor(options?: { baseUrl?: string; authToken?: string | null }) {
    const envBase =
      typeof import.meta !== 'undefined' &&
      import.meta.env &&
      typeof import.meta.env.VITE_API_BASE_URL === 'string' &&
      import.meta.env.VITE_API_BASE_URL.trim().length > 0
        ? import.meta.env.VITE_API_BASE_URL.trim()
        : undefined;
    this.baseUrl = options?.baseUrl ?? envBase ?? '/api/v1';
    this.authToken = options?.authToken;
  }

  private headers(lang: Language = 'ar'): Record<string, string> {
    const map: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept-Language': lang,
    };
    if (this.authToken && this.authToken.trim().length > 0) {
      map['Authorization'] = `Bearer ${this.authToken.trim()}`;
    }
    return map;
  }

  private buildUrl(path: string, query?: Record<string, string>): string {
    const cleanBase = this.baseUrl.endsWith('/')
      ? this.baseUrl.slice(0, -1)
      : this.baseUrl;
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const rawUrl = `${cleanBase}${cleanPath}`;
    if (!query || Object.keys(query).length === 0) return rawUrl;
    const params = new URLSearchParams(query);
    return `${rawUrl}?${params.toString()}`;
  }

  private async decodeResponse(res: Response): Promise<unknown> {
    const bodyText = await res.text();
    let decoded: unknown = {};
    if (bodyText.length > 0) {
      try {
        decoded = JSON.parse(bodyText);
      } catch {
        decoded = bodyText;
      }
    }

    if (res.status < 200 || res.status >= 300) {
      const errMsg =
        decoded && typeof decoded === 'object'
          ? String(
              (decoded as Record<string, unknown>).detail ??
                (decoded as Record<string, unknown>).message ??
                'Request failed',
            )
          : `Request failed (${res.status})`;
      throw new SehatiApiException({ statusCode: res.status, message: errMsg });
    }
    return decoded ?? {};
  }

  async getAuthStatus(): Promise<{ admin_claimed: boolean; env_admin_configured: boolean }> {
    const res = await fetch(this.buildUrl('/auth/status'), {
      headers: this.headers('ar'),
    });
    return (await this.decodeResponse(res)) as {
      admin_claimed: boolean;
      env_admin_configured: boolean;
    };
  }

  async register(params: {
    phone: string;
    email?: string;
    password: string;
    fullName?: string;
    role?: 'patient' | 'doctor' | 'pharmacy';
    preferredLanguage?: Language;
    age?: number;
    address?: string;
    personalPhone?: string;
    clinicPhone?: string;
    pharmacyPhone?: string;
    specialtyId?: string;
    clinicName?: string;
    pharmacyName?: string;
    ownerName?: string;
    districtArea?: string;
    licenseImageUrl?: string;
    lat?: number;
    lng?: number;
    is24Hours?: boolean;
    subscriptionTier?: 'free' | PremiumPlanId;
    cardNumber?: string;
    expiryMonth?: number;
    expiryYear?: number;
  }): Promise<AuthSessionResponse> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/register'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        phone: params.phone,
        ...(params.email ? { email: params.email } : {}),
        password: params.password,
        full_name: params.fullName,
        role: params.role ?? 'patient',
        preferred_language: preferredLanguage,
        ...(params.age !== undefined ? { age: params.age } : {}),
        ...(params.address ? { address: params.address } : {}),
        ...(params.personalPhone ? { personal_phone: params.personalPhone } : {}),
        ...(params.clinicPhone ? { clinic_phone: params.clinicPhone } : {}),
        ...(params.pharmacyPhone ? { pharmacy_phone: params.pharmacyPhone } : {}),
        ...(params.specialtyId ? { specialty_id: params.specialtyId } : {}),
        ...(params.clinicName ? { clinic_name: params.clinicName } : {}),
        ...(params.pharmacyName ? { pharmacy_name: params.pharmacyName } : {}),
        ...(params.ownerName ? { owner_name: params.ownerName } : {}),
        ...(params.districtArea ? { district_area: params.districtArea } : {}),
        ...(params.licenseImageUrl ? { license_image_url: params.licenseImageUrl } : {}),
        ...(params.lat !== undefined ? { lat: params.lat } : {}),
        ...(params.lng !== undefined ? { lng: params.lng } : {}),
        ...(params.is24Hours !== undefined ? { is_24_hours: params.is24Hours } : {}),
        ...(params.subscriptionTier ? { subscription_tier: params.subscriptionTier } : {}),
        ...(params.cardNumber ? { card_number: params.cardNumber } : {}),
        ...(params.expiryMonth !== undefined ? { expiry_month: params.expiryMonth } : {}),
        ...(params.expiryYear !== undefined ? { expiry_year: params.expiryYear } : {}),
      }),
    });
    return (await this.decodeResponse(res)) as AuthSessionResponse;
  }

  async bootstrapAdmin(params: {
    phone: string;
    password: string;
    preferredLanguage?: Language;
  }): Promise<AuthSessionResponse> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/admin/bootstrap'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        phone: params.phone,
        password: params.password,
        preferred_language: preferredLanguage,
      }),
    });
    return (await this.decodeResponse(res)) as AuthSessionResponse;
  }

  async startDemoSession(params: {
    role: 'patient' | 'doctor' | 'pharmacy';
    preferredLanguage?: Language;
  }): Promise<AuthSessionResponse> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/demo-session'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        role: params.role,
        preferred_language: preferredLanguage,
      }),
    });
    return (await this.decodeResponse(res)) as AuthSessionResponse;
  }

  async login(params: {
    phone: string;
    password: string;
    preferredLanguage?: Language;
  }): Promise<AuthSessionResponse> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/login'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        phone: params.phone,
        password: params.password,
        preferred_language: preferredLanguage,
      }),
    });
    return (await this.decodeResponse(res)) as AuthSessionResponse;
  }

  async firebaseLogin(params: {
    idToken: string;
    role?: 'patient' | 'doctor' | 'pharmacy';
    preferredLanguage?: Language;
  }): Promise<AuthSessionResponse> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/firebase'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        id_token: params.idToken,
        ...(params.role ? { role: params.role } : {}),
        preferred_language: preferredLanguage,
      }),
    });
    return (await this.decodeResponse(res)) as AuthSessionResponse;
  }

  async requestPasswordReset(params: {
    channel?: 'email' | 'phone';
    email?: string;
    phone?: string;
    preferredLanguage?: Language;
  }): Promise<{
    sent: boolean;
    channel?: 'email' | 'phone';
    email?: string;
    phone: string;
    expires_in_seconds: number;
    delivered_live?: boolean;
    sms_preview: string;
    email_preview?: string;
    verification_code_demo?: string;
  }> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/forgot-password'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        channel: params.channel ?? (params.email ? 'email' : 'phone'),
        ...(params.email ? { email: params.email } : {}),
        ...(params.phone ? { phone: params.phone } : {}),
        preferred_language: preferredLanguage,
      }),
    });
    return (await this.decodeResponse(res)) as {
      sent: boolean;
      channel?: 'email' | 'phone';
      email?: string;
      phone: string;
      expires_in_seconds: number;
      delivered_live?: boolean;
      sms_preview: string;
      email_preview?: string;
      verification_code_demo?: string;
    };
  }

  async requestPasswordResetSms(params: {
    phone: string;
    preferredLanguage?: Language;
  }): Promise<{
    sent: boolean;
    phone: string;
    expires_in_seconds: number;
    sms_preview: string;
    verification_code_demo?: string;
  }> {
    return this.requestPasswordReset({
      channel: 'phone',
      phone: params.phone,
      preferredLanguage: params.preferredLanguage,
    });
  }

  async confirmPasswordReset(params: {
    email?: string;
    phone?: string;
    code: string;
    newPassword: string;
    preferredLanguage?: Language;
  }): Promise<{
    reset: boolean;
    channel?: 'email' | 'phone';
    phone: string;
    email?: string | null;
    require_relogin: boolean;
  }> {
    const preferredLanguage = params.preferredLanguage ?? 'ar';
    const res = await fetch(this.buildUrl('/auth/reset-password'), {
      method: 'POST',
      headers: this.headers(preferredLanguage),
      body: JSON.stringify({
        ...(params.email ? { email: params.email } : {}),
        ...(params.phone ? { phone: params.phone } : {}),
        code: params.code,
        new_password: params.newPassword,
      }),
    });
    return (await this.decodeResponse(res)) as {
      reset: boolean;
      channel?: 'email' | 'phone';
      phone: string;
      email?: string | null;
      require_relogin: boolean;
    };
  }

  async getMe(lang: Language = 'ar'): Promise<AuthUserProfile> {
    const res = await fetch(this.buildUrl('/users/me'), {
      headers: this.headers(lang),
    });
    const data = (await this.decodeResponse(res)) as { user: AuthUserProfile };
    return data.user;
  }

  async updatePreferredLanguage(params: { preferredLanguage: Language }): Promise<void> {
    const res = await fetch(this.buildUrl('/users/me/language'), {
      method: 'PATCH',
      headers: this.headers(params.preferredLanguage),
      body: JSON.stringify({ preferred_language: params.preferredLanguage }),
    });
    await this.decodeResponse(res);
  }

  async getPaymentMethods(params?: { lang?: Language }): Promise<SavedPaymentMethod[]> {
    const lang = params?.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/me/payment-methods'), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as SavedPaymentMethod[];
    if (data && typeof data === 'object' && Array.isArray((data as { cards?: unknown[] }).cards)) {
      return (data as { cards: SavedPaymentMethod[] }).cards;
    }
    return [];
  }

  async addPaymentMethod(params: {
    lang?: Language;
    label?: string;
    cardNumber: string;
    expiryMonth: number;
    expiryYear: number;
    cvv: string;
    setAsDefault?: boolean;
  }): Promise<SavedPaymentMethod> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/me/payment-methods'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        label: params.label ?? 'Mastercard',
        card_number: params.cardNumber,
        expiry_month: params.expiryMonth,
        expiry_year: params.expiryYear,
        cvv: params.cvv,
        set_as_default: params.setAsDefault ?? true,
      }),
    });
    return (await this.decodeResponse(res)) as SavedPaymentMethod;
  }

  async deletePaymentMethod(params: { lang?: Language; cardId: string }): Promise<void> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl(`/me/payment-methods/${encodeURIComponent(params.cardId)}`), {
      method: 'DELETE',
      headers: this.headers(lang),
    });
    await this.decodeResponse(res);
  }

  async searchDoctors(params: {
    lang?: Language;
    lat: number;
    lng: number;
    radiusKm: number;
    query?: string;
    specialty?: string;
    prioritizePremium?: boolean;
  }): Promise<Record<string, unknown>[]> {
    const lang = params.lang ?? 'ar';
    const qParams: Record<string, string> = {
      lang,
      lat: String(params.lat),
      lng: String(params.lng),
      radius_km: String(params.radiusKm),
      prioritize_premium: String(params.prioritizePremium ?? true),
    };
    if (params.query) qParams.q = params.query;
    if (params.specialty && params.specialty !== 'all') {
      qParams.specialty = params.specialty;
    }

    const res = await fetch(this.buildUrl('/doctors', qParams), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { doctors?: unknown[] }).doctors)
    ) {
      return (data as { doctors: Record<string, unknown>[] }).doctors;
    }
    return [];
  }

  async getAppointments(params?: {
    lang?: Language;
    scope?: 'mine' | 'clinic';
    doctorId?: number;
  }): Promise<Record<string, unknown>[]> {
    const lang = params?.lang ?? 'ar';
    const q: Record<string, string> = {};
    if (params?.scope) q.scope = params.scope;
    if (params?.doctorId !== undefined) q.doctor_id = String(params.doctorId);
    const res = await fetch(this.buildUrl('/appointments', q), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { appointments?: unknown[] }).appointments)
    ) {
      return (data as { appointments: Record<string, unknown>[] }).appointments;
    }
    return [];
  }

  async createAppointment(params: {
    lang?: Language;
    doctorId: number;
    appointmentDate: string;
    preferredWindow: string;
    paymentMethod: 'mastercard_online' | 'pay_on_arrival' | 'cash' | 'card';
    paymentMethodId?: string;
    patientNotes?: string;
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/appointments'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        doctor_id: params.doctorId,
        appointment_date: params.appointmentDate,
        preferred_window: params.preferredWindow,
        payment_method: params.paymentMethod,
        ...(params.paymentMethodId ? { payment_method_id: params.paymentMethodId } : {}),
        ...(params.patientNotes ? { patient_notes: params.patientNotes } : {}),
      }),
    });
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async confirmAppointmentTime(params: {
    lang?: Language;
    appointmentId: number;
    confirmedTime: string;
    status?: string;
  }): Promise<void> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/appointments/${params.appointmentId}/confirm-time`),
      {
        method: 'PATCH',
        headers: this.headers(lang),
        body: JSON.stringify({
          confirmed_time: params.confirmedTime,
          status: params.status ?? 'confirmed',
        }),
      },
    );
    await this.decodeResponse(res);
  }

  async checkInByPassCode(params: {
    lang?: Language;
    passCode: string;
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/appointments/check-in'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({ pass_code: params.passCode }),
    });
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async searchPharmacies(params: {
    lang?: Language;
    lat: number;
    lng: number;
    radiusKm: number;
    query?: string;
    only24Hours?: boolean;
    prioritizePremium?: boolean;
  }): Promise<Record<string, unknown>[]> {
    const lang = params.lang ?? 'ar';
    const qParams: Record<string, string> = {
      lang,
      lat: String(params.lat),
      lng: String(params.lng),
      radius_km: String(params.radiusKm),
      only_24h: String(params.only24Hours ?? false),
      prioritize_premium: String(params.prioritizePremium ?? true),
    };
    if (params.query) qParams.q = params.query;

    const res = await fetch(this.buildUrl('/pharmacies', qParams), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { pharmacies?: unknown[] }).pharmacies)
    ) {
      return (data as { pharmacies: Record<string, unknown>[] }).pharmacies;
    }
    return [];
  }

  async addManualPharmacy(params: {
    lang?: Language;
    name: string;
    address: string;
    districtArea?: string;
    latitude: number;
    longitude: number;
    is24Hours?: boolean;
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/pharmacies/manual'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        name: params.name,
        address: params.address,
        ...(params.districtArea ? { district_area: params.districtArea } : {}),
        latitude: params.latitude,
        longitude: params.longitude,
        is_24_hours: params.is24Hours ?? false,
      }),
    });
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async getPharmacyProducts(params: {
    lang?: Language;
    pharmacyId: number;
  }): Promise<PharmacyProductItem[]> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/pharmacies/${params.pharmacyId}/products`, { lang }),
      { headers: this.headers(lang) },
    );
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as PharmacyProductItem[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { products?: unknown[] }).products)
    ) {
      return (data as { products: PharmacyProductItem[] }).products;
    }
    return [];
  }

  async getPharmacyChatMessages(params: {
    lang?: Language;
    pharmacyId: number;
  }): Promise<PharmacyChatMessage[]> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl(`/pharmacies/${params.pharmacyId}/chat/messages`), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { messages?: unknown[] }).messages)
    ) {
      return (data as { messages: PharmacyChatMessage[] }).messages;
    }
    return [];
  }

  async sendPharmacyChatMessage(params: {
    lang?: Language;
    pharmacyId: number;
    messageType?: 'text' | 'prescription' | 'prescription_ref' | 'image';
    content?: string;
    attachmentUrl?: string;
    medicalRecordId?: number;
  }): Promise<{ message?: PharmacyChatMessage; reply?: PharmacyChatMessage }> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl(`/pharmacies/${params.pharmacyId}/chat/messages`), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        message_type: params.messageType ?? 'text',
        ...(params.content ? { content: params.content } : {}),
        ...(params.attachmentUrl ? { attachment_url: params.attachmentUrl } : {}),
        ...(params.medicalRecordId !== undefined
          ? { medical_record_id: params.medicalRecordId }
          : {}),
      }),
    });
    return (await this.decodeResponse(res)) as {
      message?: PharmacyChatMessage;
      reply?: PharmacyChatMessage;
    };
  }

  async checkoutPremiumSubscription(params: {
    lang?: Language;
    subscriberType: 'doctor' | 'pharmacy';
    targetId: number;
    paymentMethodId: string;
    planId?: PremiumPlanId;
    durationMonths?: number;
    amountIqd?: number;
  }): Promise<PremiumCheckoutResponse> {
    const lang = params.lang ?? 'ar';
    const plan =
      PREMIUM_SUBSCRIPTION_PLANS.find((p) => p.id === params.planId) ??
      PREMIUM_SUBSCRIPTION_PLANS[0];
    const res = await fetch(this.buildUrl('/subscriptions/premium/checkout'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        subscriber_type: params.subscriberType,
        target_id: params.targetId,
        payment_method_id: params.paymentMethodId,
        plan_id: plan.id,
        duration_months: params.durationMonths ?? plan.durationMonths,
        amount_iqd: params.amountIqd ?? plan.amountIqd,
      }),
    });
    const data = await this.decodeResponse(res);
    return (data && typeof data === 'object' ? data : {}) as PremiumCheckoutResponse;
  }

  async getMedicalRecords(params?: {
    lang?: Language;
    scope?: string;
  }): Promise<Record<string, unknown>[]> {
    const lang = params?.lang ?? 'ar';
    const scope = params?.scope ?? 'all';
    const res = await fetch(this.buildUrl('/medical-records', { scope }), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { records?: unknown[] }).records)
    ) {
      return (data as { records: Record<string, unknown>[] }).records;
    }
    return [];
  }

  async createMedicalRecord(params: {
    lang?: Language;
    patientId: number;
    recordType: string;
    title: string;
    details?: string;
    recordDate?: string;
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/medical-records'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        patient_id: params.patientId,
        record_type: params.recordType,
        title: params.title,
        ...(params.details ? { details: params.details } : {}),
        ...(params.recordDate ? { record_date: params.recordDate } : {}),
      }),
    });
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async getMedicationReminders(params?: {
    lang?: Language;
  }): Promise<Record<string, unknown>[]> {
    const lang = params?.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/medication-reminders'), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (Array.isArray(data)) return data as Record<string, unknown>[];
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { reminders?: unknown[] }).reminders)
    ) {
      return (data as { reminders: Record<string, unknown>[] }).reminders;
    }
    return [];
  }

  async createMedicationReminder(params: {
    lang?: Language;
    medicineName: string;
    dosageNote?: string;
    timesOfDay: string[];
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/medication-reminders'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        medicine_name: params.medicineName,
        ...(params.dosageNote ? { dosage_note: params.dosageNote } : {}),
        times_of_day: params.timesOfDay,
        is_enabled: true,
      }),
    });
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async toggleMedicationReminder(params: {
    lang?: Language;
    reminderId: number;
    isEnabled: boolean;
  }): Promise<Record<string, unknown>> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/medication-reminders/${encodeURIComponent(String(params.reminderId))}`),
      {
        method: 'PATCH',
        headers: this.headers(lang),
        body: JSON.stringify({ is_enabled: params.isEnabled }),
      },
    );
    const data = await this.decodeResponse(res);
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  }

  async getAdBanners(lang: Language = 'ar'): Promise<AdBannerItem[]> {
    const res = await fetch(this.buildUrl('/ad-banners'), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { banners?: unknown[] }).banners)
    ) {
      return (data as { banners: AdBannerItem[] }).banners;
    }
    return [];
  }

  async getPartnerAdBanners(lang: Language = 'ar'): Promise<AdBannerItem[]> {
    const res = await fetch(this.buildUrl('/partner/ad-banners'), {
      headers: this.headers(lang),
    });
    const data = await this.decodeResponse(res);
    if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { banners?: unknown[] }).banners)
    ) {
      return (data as { banners: AdBannerItem[] }).banners;
    }
    return [];
  }

  async createPartnerAdBanner(params: {
    lang?: Language;
    section: string;
    titleAr: string;
    sponsorName?: string;
    imageUrlAr?: string;
    targetType?: 'doctor' | 'pharmacy';
  }): Promise<AdBannerItem> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/partner/ad-banners'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        section: params.section,
        title_ar: params.titleAr,
        ...(params.sponsorName ? { sponsor_name: params.sponsorName } : {}),
        ...(params.imageUrlAr ? { image_url_ar: params.imageUrlAr } : {}),
        ...(params.targetType ? { target_type: params.targetType } : {}),
      }),
    });
    return (await this.decodeResponse(res)) as AdBannerItem;
  }

  async togglePartnerAdBannerActive(params: {
    lang?: Language;
    bannerId: number;
    isActive: boolean;
  }): Promise<AdBannerItem> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/partner/ad-banners/${encodeURIComponent(String(params.bannerId))}`),
      {
        method: 'PATCH',
        headers: this.headers(lang),
        body: JSON.stringify({ is_active: params.isActive }),
      },
    );
    return (await this.decodeResponse(res)) as AdBannerItem;
  }

  async getAdminOverview(params?: { lang?: Language }): Promise<AdminOverviewResponse> {
    const lang = params?.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/admin/overview', { lang }), {
      headers: this.headers(lang),
    });
    return (await this.decodeResponse(res)) as AdminOverviewResponse;
  }

  async setAccountApproval(params: {
    lang?: Language;
    accountId: string;
    isApproved: boolean;
    isActive?: boolean;
  }): Promise<void> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/admin/accounts/${encodeURIComponent(params.accountId)}/approval`),
      {
        method: 'PATCH',
        headers: this.headers(lang),
        body: JSON.stringify({
          is_approved: params.isApproved,
          is_active: params.isActive ?? true,
        }),
      },
    );
    await this.decodeResponse(res);
  }

  async setAdminPremiumSubscription(params: {
    lang?: Language;
    subscriberType: 'doctor' | 'pharmacy';
    targetId: number;
    isPremium: boolean;
  }): Promise<void> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/admin/subscriptions/premium'), {
      method: 'PATCH',
      headers: this.headers(lang),
      body: JSON.stringify({
        subscriber_type: params.subscriberType,
        target_id: params.targetId,
        is_premium: params.isPremium,
      }),
    });
    await this.decodeResponse(res);
  }

  async createAdBanner(params: {
    lang?: Language;
    section: string;
    titleAr: string;
    sponsorName?: string;
    imageUrlAr: string;
  }): Promise<AdBannerItem> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(this.buildUrl('/admin/ad-banners'), {
      method: 'POST',
      headers: this.headers(lang),
      body: JSON.stringify({
        section: params.section,
        title_ar: params.titleAr,
        ...(params.sponsorName ? { sponsor_name: params.sponsorName } : {}),
        image_url_ar: params.imageUrlAr,
      }),
    });
    return (await this.decodeResponse(res)) as AdBannerItem;
  }

  async toggleAdBannerActive(params: {
    lang?: Language;
    bannerId: number;
    isActive: boolean;
  }): Promise<AdBannerItem> {
    const lang = params.lang ?? 'ar';
    const res = await fetch(
      this.buildUrl(`/admin/ad-banners/${encodeURIComponent(String(params.bannerId))}`),
      {
        method: 'PATCH',
        headers: this.headers(lang),
        body: JSON.stringify({ is_active: params.isActive }),
      },
    );
    return (await this.decodeResponse(res)) as AdBannerItem;
  }
}
