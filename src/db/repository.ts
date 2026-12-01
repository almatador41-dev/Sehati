import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db, isSqlConfigured } from './index.ts';
import {
  adBanners,
  appointments,
  doctors,
  medicalRecords,
  medicationReminders,
  passwordResetTokens,
  paymentMethods,
  pharmacies,
  pharmacyMessages,
  users,
  type LocalizedTextRow,
} from './schema.ts';

export type LangCode = 'ar' | 'ku' | 'en';
export type UserRole = 'patient' | 'doctor' | 'pharmacy' | 'admin';
export type PremiumPlanId = '1_month' | '3_months' | '1_year';

export interface StoredUser {
  id: number;
  uid?: string;
  accountId: string;
  email?: string;
  phone: string;
  fullName: string;
  role: UserRole;
  preferredLanguage: LangCode;
  passwordHash: string;
  age?: number;
  address?: string;
  personalPhone?: string;
  clinicPhone?: string;
  pharmacyPhone?: string;
  specialtyId?: string;
  clinicName?: string;
  pharmacyName?: string;
  ownerName?: string;
  licenseImageUrl?: string;
  lat?: number;
  lng?: number;
  doctorId?: number;
  pharmacyId?: number;
  isApproved: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface StoredPaymentMethod {
  id: string;
  userId: number;
  label: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  isDefault: boolean;
  createdAt: string;
}

export interface ServerDoctor {
  id: number;
  slug: string;
  specialtyId: string;
  name: LocalizedTextRow;
  specialty: LocalizedTextRow;
  clinic: LocalizedTextRow;
  lat: number;
  lng: number;
  feeIqd: number;
  rating: number;
  isPremium: boolean;
  premiumPlan?: PremiumPlanId;
  premiumAmountIqd?: number;
  premiumExpiresAt?: string;
  approvalStatus?: 'approved' | 'pending';
  availableSlots: string[];
  age?: number;
  personalPhone?: string;
  clinicPhone?: string;
  licenseImageUrl?: string;
  createdByUserId?: number;
}

export interface ServerPharmacy {
  id: number;
  slug: string;
  name: LocalizedTextRow;
  address: LocalizedTextRow;
  districtArea: string;
  phone: string;
  ownerName?: string;
  ownerPhone?: string;
  licenseImageUrl?: string;
  lat: number;
  lng: number;
  is24Hours: boolean;
  hasDelivery: boolean;
  acceptsInsurance: boolean;
  isPremium: boolean;
  premiumPlan?: PremiumPlanId;
  premiumAmountIqd?: number;
  premiumExpiresAt?: string;
  approvalStatus?: 'approved' | 'pending';
  rating: number;
  createdByUserId?: number;
}

export interface ServerChatMessage {
  id: string;
  pharmacyId: number;
  userId: number;
  sender: 'patient' | 'pharmacy';
  messageType: 'text' | 'prescription' | 'prescription_ref' | 'image';
  content: string;
  attachmentUrl?: string;
  medicalRecordId?: number;
  createdAt: string;
}

export interface ServerAppointment {
  id: number;
  userId: number;
  doctorId: number;
  doctorName: LocalizedTextRow;
  appointmentDate: string;
  preferredWindow: string;
  confirmedTime: string;
  paymentMethod: 'mastercard_online' | 'pay_on_arrival' | 'cash' | 'card';
  paymentMethodId?: string;
  patientNotes?: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  passCode: string;
  createdAt: string;
}

export interface ServerMedicalRecord {
  id: number;
  userId: number;
  patientId: number;
  recordType: string;
  title: string;
  details: string;
  recordDate: string;
  createdAt: string;
}

export interface ServerMedicationReminder {
  id: number;
  userId: number;
  medicineName: string;
  dosageNote?: string;
  timesOfDay: string[];
  isEnabled: boolean;
  createdAt: string;
}

export interface ServerAdBanner {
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

export interface PasswordResetRecord {
  phone: string;
  codeHash: string;
  expiresAtMs: number;
  attempts: number;
}

function addMonthsIso(months: number): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + months);
  return dt.toISOString();
}

const SEED_BANNERS: Omit<ServerAdBanner, 'id' | 'createdAt'>[] = [
  {
    section: 'doctors_tab',
    titleAr: 'استشارات القلب والباطنية • مركز النخبة للقلب',
    sponsorName: 'د. طارق المنصور',
    imageUrlAr: '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg',
    targetType: 'doctor',
    isActive: true,
  },
  {
    section: 'pharmacies_tab',
    titleAr: 'توصيل مجاني للوصفات المزمنة وخصومات الفيتامينات في بعقوبة وديالى',
    sponsorName: 'صيدلية الشفاء المركزية',
    imageUrlAr: '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg',
    targetType: 'pharmacy',
    isActive: true,
  },
  {
    section: 'patient_home',
    titleAr: 'خصم 20% على فحص القلب الشامل وتخطيط الإيكو للمراجعين الجدد',
    sponsorName: 'د. طارق المنصور — مركز النخبة للقلب',
    imageUrlAr: '/src/assets/images/doctor_tariq_cardiology_1795891085693.jpg',
    targetType: 'doctor',
    isActive: true,
  },
  {
    section: 'patient_home',
    titleAr: 'توصيل مجاني لأدوية الأمراض المزمنة والفيتامينات خلال 45 دقيقة',
    sponsorName: 'صيدلية الشفاء المركزية',
    imageUrlAr: '/src/assets/images/sehati_pharmacy_counter_1795891087727.jpg',
    targetType: 'pharmacy',
    isActive: true,
  },
];

const SEED_DOCTORS: Omit<ServerDoctor, 'id'>[] = [
  {
    slug: 'doc-tariq',
    specialtyId: 'cardiology',
    name: { ar: 'د. طارق المنصور', ku: 'د. تاریق مەنسوور', en: 'Dr. Tariq Al-Mansoor' },
    specialty: {
      ar: 'استشاري أمراض القلب',
      ku: 'پسپۆڕی نەخۆشییەکانی دڵ',
      en: 'Consultant Cardiologist',
    },
    clinic: {
      ar: 'مركز النخبة للقلب — البرج الطبي',
      ku: 'سەنتەری دڵی نوخبە — تاوەری پزیشکی',
      en: 'Elite Heart Center — Medical Tower',
    },
    lat: 33.775,
    lng: 44.652,
    feeIqd: 25000,
    rating: 4.9,
    isPremium: true,
    premiumPlan: '1_month',
    premiumAmountIqd: 25000,
    premiumExpiresAt: addMonthsIso(1),
    approvalStatus: 'approved',
    availableSlots: ['09:30', '11:00', '14:30', '17:00'],
  },
  {
    slug: 'doc-layla',
    specialtyId: 'pediatrics',
    name: { ar: 'د. ليلى الحربي', ku: 'د. لەیلا حەربی', en: 'Dr. Layla Al-Harbi' },
    specialty: {
      ar: 'أخصائية طب الأطفال',
      ku: 'پسپۆڕی پزیشکی منداڵان',
      en: 'Pediatric Specialist',
    },
    clinic: {
      ar: 'عيادات واحة الأسرة الطبية',
      ku: 'کلینیکەکانی واحەی خێزان',
      en: 'Family Oasis Medical Clinics',
    },
    lat: 33.771,
    lng: 44.614,
    feeIqd: 20000,
    rating: 4.9,
    isPremium: true,
    premiumPlan: '1_month',
    premiumAmountIqd: 25000,
    premiumExpiresAt: addMonthsIso(1),
    approvalStatus: 'approved',
    availableSlots: ['10:00', '12:15', '16:00', '18:30'],
  },
  {
    slug: 'doc-sara',
    specialtyId: 'dermatology',
    name: { ar: 'د. سارة الدوسري', ku: 'د. سارە دەوسەری', en: 'Dr. Sara Al-Dosari' },
    specialty: {
      ar: 'استشارية الأمراض الجلدية',
      ku: 'پسپۆڕی نەخۆشییەکانی پێست',
      en: 'Consultant Dermatologist',
    },
    clinic: {
      ar: 'عيادة الصفاء التخصصية',
      ku: 'کلینیکی تایبەتمەندی سەفا',
      en: 'Al-Safa Specialty Clinic',
    },
    lat: 33.782,
    lng: 44.645,
    feeIqd: 25000,
    rating: 4.8,
    isPremium: true,
    premiumPlan: '3_months',
    premiumAmountIqd: 70000,
    premiumExpiresAt: addMonthsIso(3),
    approvalStatus: 'approved',
    availableSlots: ['09:00', '13:00', '15:30', '19:00'],
  },
  {
    slug: 'doc-khalid',
    specialtyId: 'internal',
    name: { ar: 'د. خالد الغامدي', ku: 'د. خالید غامدی', en: 'Dr. Khalid Al-Ghamdi' },
    specialty: {
      ar: 'استشاري الباطنية والسكري',
      ku: 'پسپۆڕی هەناو و شەکرە',
      en: 'Internal Medicine & Diabetes',
    },
    clinic: {
      ar: 'المجمع التخصصي للرعاية الأولية',
      ku: 'کۆمەڵگەی پزیشکی چاودێری سەرەتایی',
      en: 'Primary Care Specialty Polyclinic',
    },
    lat: 33.758,
    lng: 44.633,
    feeIqd: 20000,
    rating: 4.8,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['08:45', '10:30', '13:45', '16:30'],
  },
  {
    slug: 'doc-noura',
    specialtyId: 'ophthalmology',
    name: { ar: 'د. نورة القحطاني', ku: 'د. نوورە قەحتانی', en: 'Dr. Noura Al-Qahtani' },
    specialty: {
      ar: 'أخصائية طب وجراحة العيون',
      ku: 'پسپۆڕی پزیشکی و نەشتەرگەری چاو',
      en: 'Ophthalmology Specialist',
    },
    clinic: {
      ar: 'مركز الرؤية الحديث للعيون',
      ku: 'سەنتەری مۆدێرنی بینینی چاو',
      en: 'Modern Vision Eye Center',
    },
    lat: 33.749,
    lng: 44.637,
    feeIqd: 30000,
    rating: 4.7,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['11:30', '14:00', '17:30'],
  },
  {
    slug: 'doc-adel',
    specialtyId: 'cardiology',
    name: { ar: 'د. عادل العبيدي', ku: 'د. عادل عوبێدی', en: 'Dr. Adel Al-Obaidi' },
    specialty: {
      ar: 'أخصائي أمراض القلب والشرايين',
      ku: 'پسپۆڕی دڵ و بۆرییەکانی خوێن',
      en: 'Cardiology Specialist',
    },
    clinic: {
      ar: 'عيادة الشفاء التخصصية للقلب',
      ku: 'کلینیکی شیفا بۆ نەخۆشییەکانی دڵ',
      en: 'Al-Shifa Heart Specialty Clinic',
    },
    lat: 33.762,
    lng: 44.632,
    feeIqd: 20000,
    rating: 4.7,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['10:00', '13:00', '16:00', '18:30'],
  },
  {
    slug: 'doc-huda',
    specialtyId: 'pediatrics',
    name: { ar: 'د. هدى الجبوري', ku: 'د. هودا جبووری', en: 'Dr. Huda Al-Jubouri' },
    specialty: {
      ar: 'استشارية طب الأطفال وحديثي الولادة',
      ku: 'پسپۆڕی منداڵان و تازەلەدایکبووان',
      en: 'Pediatrics & Neonatology',
    },
    clinic: {
      ar: 'مركز البسمة لطب الأطفال',
      ku: 'سەنتەری بەسمە بۆ منداڵان',
      en: 'Al-Basma Children Clinic',
    },
    lat: 33.761,
    lng: 44.628,
    feeIqd: 15000,
    rating: 4.7,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['09:15', '11:30', '15:00', '17:45'],
  },
  {
    slug: 'doc-omar',
    specialtyId: 'internal',
    name: { ar: 'د. عمر الدليمي', ku: 'د. عومەر دلێمی', en: 'Dr. Omar Al-Dulaimi' },
    specialty: {
      ar: 'استشاري الباطنية والجهاز الهضمي',
      ku: 'پسپۆڕی هەناو و کۆئەندامی هەرس',
      en: 'Internal Medicine Consultant',
    },
    clinic: {
      ar: 'مركز الرافدين الطبي التخصصي',
      ku: 'سەنتەری پزیشکی ڕافیدەین',
      en: 'Al-Rafidain Specialty Medical Center',
    },
    lat: 33.785,
    lng: 44.661,
    feeIqd: 25000,
    rating: 4.9,
    isPremium: true,
    premiumPlan: '1_month',
    premiumAmountIqd: 25000,
    premiumExpiresAt: addMonthsIso(1),
    approvalStatus: 'approved',
    availableSlots: ['09:00', '11:45', '15:00', '18:00'],
  },
  {
    slug: 'doc-zaid',
    specialtyId: 'orthopedics',
    name: { ar: 'د. زيد السعدي', ku: 'د. زەید سەعدی', en: 'Dr. Zaid Al-Saadi' },
    specialty: {
      ar: 'استشاري جراحة العظام والمفاصل',
      ku: 'پسپۆڕی نەشتەرگەری ئێسک و جومگە',
      en: 'Orthopedic & Joint Surgeon',
    },
    clinic: {
      ar: 'مركز الحركة التخصصي للعظام',
      ku: 'سەنتەری جووڵە بۆ ئێسک و جومگە',
      en: 'Al-Haraka Orthopedic Center',
    },
    lat: 33.776,
    lng: 44.647,
    feeIqd: 25000,
    rating: 4.9,
    isPremium: true,
    premiumPlan: '1_year',
    premiumAmountIqd: 250000,
    premiumExpiresAt: addMonthsIso(12),
    approvalStatus: 'approved',
    availableSlots: ['10:30', '13:30', '16:30', '19:00'],
  },
  {
    slug: 'doc-maryam',
    specialtyId: 'gynecology',
    name: { ar: 'د. مريم الكبيسي', ku: 'د. مریەم کوبەیسی', en: 'Dr. Maryam Al-Kubaisi' },
    specialty: {
      ar: 'استشارية النسائية والتوليد',
      ku: 'پسپۆڕی نەخۆشییەکانی ژنان و منداڵبوون',
      en: 'OB/GYN Consultant',
    },
    clinic: {
      ar: 'عيادة الأمومة التخصصية',
      ku: 'کلینیکی تایبەتمەندی دایکایەتی',
      en: 'Maternity Specialty Clinic',
    },
    lat: 33.767,
    lng: 44.622,
    feeIqd: 25000,
    rating: 4.9,
    isPremium: true,
    premiumPlan: '3_months',
    premiumAmountIqd: 70000,
    premiumExpiresAt: addMonthsIso(3),
    approvalStatus: 'approved',
    availableSlots: ['09:30', '12:00', '15:30', '18:00'],
  },
  {
    slug: 'doc-yousif',
    specialtyId: 'dentistry',
    name: { ar: 'د. يوسف الراوي', ku: 'د. یوسف ڕاوی', en: 'Dr. Yousif Al-Rawi' },
    specialty: {
      ar: 'أخصائي طب وتجميل الأسنان',
      ku: 'پسپۆڕی پزیشکی و جوانکاری ددان',
      en: 'Dental & Cosmetic Specialist',
    },
    clinic: {
      ar: 'عيادة اللؤلؤة لطب الأسنان',
      ku: 'کلینیکی مرواری بۆ پزیشکی ددان',
      en: 'Al-Louloua Dental Care',
    },
    lat: 33.764,
    lng: 44.635,
    feeIqd: 15000,
    rating: 4.8,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['11:00', '14:30', '17:00', '19:30'],
  },
  {
    slug: 'doc-hana',
    specialtyId: 'ent',
    name: { ar: 'د. هناء العزاوي', ku: 'د. هەنا عەزاوی', en: 'Dr. Hanaa Al-Azzawi' },
    specialty: {
      ar: 'أخصائية الأنف والأذن والحنجرة',
      ku: 'پسپۆڕی قوڕگ و لووت و گوێ',
      en: 'ENT Specialist',
    },
    clinic: {
      ar: 'عيادات الأمل التخصصية',
      ku: 'کلینیکەکانی ئەمەل',
      en: 'Al-Amal ENT Clinic',
    },
    lat: 33.754,
    lng: 44.642,
    feeIqd: 20000,
    rating: 4.7,
    isPremium: false,
    approvalStatus: 'approved',
    availableSlots: ['10:00', '13:15', '16:15', '18:45'],
  },
];

const SEED_PHARMACIES: Omit<ServerPharmacy, 'id'>[] = [
  {
    slug: 'ph-1',
    name: {
      ar: 'صيدلية الشفاء المركزية',
      ku: 'دەرمانخانەی ناوەندی شیفا',
      en: 'Al-Shifa Central Pharmacy',
    },
    address: {
      ar: 'شارع بعقوبة المركزي، مبنى 42',
      ku: 'شەقامی ناوەندی بەعقوبە، باڵەخانەی ٤٢',
      en: 'Baqubah Central St, Building 42',
    },
    districtArea: 'Baqubah Center',
    phone: '+964 770 452 8810',
    lat: 33.768,
    lng: 44.624,
    is24Hours: true,
    hasDelivery: true,
    acceptsInsurance: true,
    isPremium: true,
    premiumPlan: '1_month',
    premiumAmountIqd: 25000,
    premiumExpiresAt: addMonthsIso(1),
    approvalStatus: 'approved',
    rating: 4.9,
  },
  {
    slug: 'ph-2',
    name: {
      ar: 'صيدلية الرعاية الحديثة',
      ku: 'دەرمانخانەی چاودێری مۆدێرن',
      en: 'Modern Care Pharmacy',
    },
    address: {
      ar: 'المفرق، بجوار المجمع الطبي',
      ku: 'مەفرەق، تەنیشت کۆمەڵگەی پزیشکی',
      en: 'Al-Mafraq, Next to Medical Complex',
    },
    districtArea: 'Al-Mafraq',
    phone: '+964 771 490 2219',
    lat: 33.749,
    lng: 44.639,
    is24Hours: false,
    hasDelivery: true,
    acceptsInsurance: true,
    isPremium: false,
    approvalStatus: 'approved',
    rating: 4.7,
  },
  {
    slug: 'ph-3',
    name: {
      ar: 'صيدلية النخبة المناوبة',
      ku: 'دەرمانخانەی ئێشکگری نوخبە',
      en: 'Elite On-Duty Apothecary',
    },
    address: {
      ar: 'حي التحرير، تقاطع ديالى',
      ku: 'گەڕەکی تەحریر، یەکتربڕی دیالە',
      en: 'Al-Tahrir District, Diyala Cross',
    },
    districtArea: 'Al-Tahrir',
    phone: '+964 780 418 7704',
    lat: 33.776,
    lng: 44.644,
    is24Hours: true,
    hasDelivery: false,
    acceptsInsurance: true,
    isPremium: true,
    premiumPlan: '1_month',
    premiumAmountIqd: 25000,
    premiumExpiresAt: addMonthsIso(1),
    approvalStatus: 'approved',
    rating: 4.8,
  },
  {
    slug: 'ph-4',
    name: {
      ar: 'صيدلية الواحة الطبية',
      ku: 'دەرمانخانەی پزیشکی واحە',
      en: 'Al-Waha Medical Dispensary',
    },
    address: {
      ar: 'بعقوبة الجديدة، البوابة 3',
      ku: 'بەعقوبەی نوێ، دەرگای ٣',
      en: 'New Baqubah, Gate 3',
    },
    districtArea: 'New Baqubah',
    phone: '+964 772 463 9055',
    lat: 33.742,
    lng: 44.615,
    is24Hours: false,
    hasDelivery: true,
    acceptsInsurance: false,
    isPremium: false,
    approvalStatus: 'approved',
    rating: 4.6,
  },
];

// Fallback in-memory stores ONLY when SQL_HOST/DB env vars are absent
const memUsers: StoredUser[] = [];
const memResetTokens = new Map<string, PasswordResetRecord>();
const memCards: StoredPaymentMethod[] = [];
const memChatMessages: ServerChatMessage[] = [];
const memAppointments: ServerAppointment[] = [];
const memRecords: ServerMedicalRecord[] = [];
const memReminders: ServerMedicationReminder[] = [];
const memDoctors: ServerDoctor[] = SEED_DOCTORS.map((d, i) => ({ id: i + 1, ...d }));
const memPharmacies: ServerPharmacy[] = SEED_PHARMACIES.map((p, i) => ({ id: i + 1, ...p }));
const memBanners: ServerAdBanner[] = SEED_BANNERS.map((b, i) => ({
  id: i + 1,
  ...b,
  createdAt: '2026-11-29T08:00:00Z',
}));
let memUserSeq = 1;
let memDocSeq = memDoctors.length + 1;
let memPhSeq = memPharmacies.length + 1;
let memAptSeq = 1001;
let memRecordSeq = 5001;
let memReminderSeq = 6001;
let memBannerSeq = memBanners.length + 1;

function wrapDbError(context: string, error: unknown): never {
  console.error(`PostgreSQL error (${context}):`, error);
  throw new Error('Database query failed. Please try again later.', { cause: error });
}

function mapUserRow(row: typeof users.$inferSelect): StoredUser {
  return {
    id: row.id,
    uid: row.uid ?? undefined,
    accountId: row.accountId,
    email: row.email ?? undefined,
    phone: row.phone,
    fullName: row.fullName,
    role: (row.role as UserRole) || 'patient',
    preferredLanguage: (row.preferredLanguage as LangCode) || 'ar',
    passwordHash: row.passwordHash,
    age: row.age ?? undefined,
    address: row.address ?? undefined,
    personalPhone: row.personalPhone ?? undefined,
    clinicPhone: row.clinicPhone ?? undefined,
    pharmacyPhone: row.pharmacyPhone ?? undefined,
    specialtyId: row.specialtyId ?? undefined,
    clinicName: row.clinicName ?? undefined,
    pharmacyName: row.pharmacyName ?? undefined,
    ownerName: row.ownerName ?? undefined,
    licenseImageUrl: row.licenseImageUrl ?? undefined,
    lat: row.lat ?? undefined,
    lng: row.lng ?? undefined,
    doctorId: row.doctorId ?? undefined,
    pharmacyId: row.pharmacyId ?? undefined,
    isApproved: row.isApproved,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapDoctorRow(row: typeof doctors.$inferSelect): ServerDoctor {
  return {
    id: row.id,
    slug: row.slug,
    specialtyId: row.specialtyId,
    name: row.nameJson,
    specialty: row.specialtyJson,
    clinic: row.clinicJson,
    lat: row.lat,
    lng: row.lng,
    feeIqd: row.feeIqd,
    rating: row.rating,
    isPremium: row.isPremium,
    premiumPlan: (row.premiumPlan as PremiumPlanId | null) ?? undefined,
    premiumAmountIqd: row.premiumAmountIqd ?? undefined,
    premiumExpiresAt: row.premiumExpiresAt ?? undefined,
    approvalStatus: (row.approvalStatus as 'approved' | 'pending') || 'approved',
    availableSlots: row.availableSlots,
    age: row.age ?? undefined,
    personalPhone: row.personalPhone ?? undefined,
    clinicPhone: row.clinicPhone ?? undefined,
    licenseImageUrl: row.licenseImageUrl ?? undefined,
    createdByUserId: row.createdByUserId ?? undefined,
  };
}

function mapPharmacyRow(row: typeof pharmacies.$inferSelect): ServerPharmacy {
  return {
    id: row.id,
    slug: row.slug,
    name: row.nameJson,
    address: row.addressJson,
    districtArea: row.districtArea,
    phone: row.phone,
    ownerName: row.ownerName ?? undefined,
    ownerPhone: row.ownerPhone ?? undefined,
    licenseImageUrl: row.licenseImageUrl ?? undefined,
    lat: row.lat,
    lng: row.lng,
    is24Hours: row.is24Hours,
    hasDelivery: row.hasDelivery,
    acceptsInsurance: row.acceptsInsurance,
    isPremium: row.isPremium,
    premiumPlan: (row.premiumPlan as PremiumPlanId | null) ?? undefined,
    premiumAmountIqd: row.premiumAmountIqd ?? undefined,
    premiumExpiresAt: row.premiumExpiresAt ?? undefined,
    approvalStatus: (row.approvalStatus as 'approved' | 'pending') || 'approved',
    rating: row.rating,
    createdByUserId: row.createdByUserId ?? undefined,
  };
}

function mapBannerRow(row: typeof adBanners.$inferSelect): ServerAdBanner {
  return {
    id: row.id,
    section: row.section,
    titleAr: row.titleAr,
    sponsorName: row.sponsorName ?? undefined,
    imageUrlAr: row.imageUrlAr,
    targetType: (row.targetType as 'doctor' | 'pharmacy' | null) ?? undefined,
    ownerUserId: row.ownerUserId ?? undefined,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

let seedPromise: Promise<void> | null = null;

export async function ensureDbSeeded(): Promise<void> {
  if (!isSqlConfigured()) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const [existingDoc] = await db.select({ id: doctors.id }).from(doctors).limit(1);
        if (!existingDoc) {
          await db
            .insert(doctors)
            .values(
              SEED_DOCTORS.map((d) => ({
                slug: d.slug,
                specialtyId: d.specialtyId,
                nameJson: d.name,
                specialtyJson: d.specialty,
                clinicJson: d.clinic,
                lat: d.lat,
                lng: d.lng,
                feeIqd: d.feeIqd,
                rating: d.rating,
                isPremium: d.isPremium,
                premiumPlan: d.premiumPlan ?? null,
                premiumAmountIqd: d.premiumAmountIqd ?? null,
                premiumExpiresAt: d.premiumExpiresAt ?? null,
                approvalStatus: d.approvalStatus ?? 'approved',
                availableSlots: d.availableSlots,
              })),
            )
            .onConflictDoNothing({ target: doctors.slug });
        }

        const [existingPh] = await db.select({ id: pharmacies.id }).from(pharmacies).limit(1);
        if (!existingPh) {
          await db
            .insert(pharmacies)
            .values(
              SEED_PHARMACIES.map((p) => ({
                slug: p.slug,
                nameJson: p.name,
                addressJson: p.address,
                districtArea: p.districtArea,
                phone: p.phone,
                lat: p.lat,
                lng: p.lng,
                is24Hours: p.is24Hours,
                hasDelivery: p.hasDelivery,
                acceptsInsurance: p.acceptsInsurance,
                isPremium: p.isPremium,
                premiumPlan: p.premiumPlan ?? null,
                premiumAmountIqd: p.premiumAmountIqd ?? null,
                premiumExpiresAt: p.premiumExpiresAt ?? null,
                approvalStatus: p.approvalStatus ?? 'approved',
                rating: p.rating,
              })),
            )
            .onConflictDoNothing({ target: pharmacies.slug });
        }

        const [existingBanner] = await db.select({ id: adBanners.id }).from(adBanners).limit(1);
        if (!existingBanner) {
          await db.insert(adBanners).values(
            SEED_BANNERS.map((b) => ({
              section: b.section,
              titleAr: b.titleAr,
              sponsorName: b.sponsorName ?? null,
              imageUrlAr: b.imageUrlAr,
              targetType: b.targetType ?? null,
              ownerUserId: b.ownerUserId ?? null,
              isActive: b.isActive,
            })),
          );
        }
      } catch (err) {
        seedPromise = null;
        wrapDbError('ensureDbSeeded', err);
      }
    })();
  }
  return seedPromise;
}

export async function findUserById(id: number): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) return memUsers.find((u) => u.id === id);
  try {
    const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findUserById', err);
  }
}

export async function findUserByUid(uid: string): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) return memUsers.find((u) => u.uid === uid);
  try {
    const [row] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findUserByUid', err);
  }
}

export async function findUserByPhone(phone: string): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) return memUsers.find((u) => u.phone === phone);
  try {
    const [row] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findUserByPhone', err);
  }
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return undefined;
  if (!isSqlConfigured()) {
    return memUsers.find((u) => (u.email ?? '').trim().toLowerCase() === normalized);
  }
  try {
    const [row] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findUserByEmail', err);
  }
}

export async function findUserByAccountId(accountId: string): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) return memUsers.find((u) => u.accountId === accountId);
  try {
    const [row] = await db.select().from(users).where(eq(users.accountId, accountId)).limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findUserByAccountId', err);
  }
}

export async function findAdminUserByPhone(phone: string): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) return memUsers.find((u) => u.phone === phone && u.role === 'admin');
  try {
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.phone, phone), eq(users.role, 'admin')))
      .limit(1);
    return row ? mapUserRow(row) : undefined;
  } catch (err) {
    wrapDbError('findAdminUserByPhone', err);
  }
}

export async function hasClaimedAdminDb(): Promise<boolean> {
  if (!isSqlConfigured()) return memUsers.some((u) => u.role === 'admin');
  try {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1);
    return Boolean(row);
  } catch (err) {
    wrapDbError('hasClaimedAdminDb', err);
  }
}

export async function listUsersDb(): Promise<StoredUser[]> {
  if (!isSqlConfigured()) return [...memUsers];
  try {
    const rows = await db.select().from(users).orderBy(desc(users.id));
    return rows.map(mapUserRow);
  } catch (err) {
    wrapDbError('listUsersDb', err);
  }
}

export async function createUserDb(
  input: Omit<StoredUser, 'id' | 'createdAt'>,
): Promise<StoredUser> {
  if (!isSqlConfigured()) {
    const created: StoredUser = {
      id: memUserSeq++,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memUsers.push(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(users)
      .values({
        uid: input.uid ?? null,
        accountId: input.accountId,
        email: input.email ?? null,
        phone: input.phone,
        fullName: input.fullName,
        role: input.role,
        preferredLanguage: input.preferredLanguage,
        passwordHash: input.passwordHash,
        age: input.age ?? null,
        address: input.address ?? null,
        personalPhone: input.personalPhone ?? null,
        clinicPhone: input.clinicPhone ?? null,
        pharmacyPhone: input.pharmacyPhone ?? null,
        specialtyId: input.specialtyId ?? null,
        clinicName: input.clinicName ?? null,
        pharmacyName: input.pharmacyName ?? null,
        ownerName: input.ownerName ?? null,
        licenseImageUrl: input.licenseImageUrl ?? null,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        doctorId: input.doctorId ?? null,
        pharmacyId: input.pharmacyId ?? null,
        isApproved: input.isApproved,
        isActive: input.isActive,
      })
      .returning();
    return mapUserRow(inserted);
  } catch (err) {
    wrapDbError('createUserDb', err);
  }
}

export async function linkUserDoctorOrPharmacyDb(
  userId: number,
  patch: { doctorId?: number; pharmacyId?: number },
): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) {
    const u = memUsers.find((item) => item.id === userId);
    if (!u) return undefined;
    if (patch.doctorId !== undefined) u.doctorId = patch.doctorId;
    if (patch.pharmacyId !== undefined) u.pharmacyId = patch.pharmacyId;
    return u;
  }
  try {
    const [updated] = await db
      .update(users)
      .set({
        ...(patch.doctorId !== undefined ? { doctorId: patch.doctorId } : {}),
        ...(patch.pharmacyId !== undefined ? { pharmacyId: patch.pharmacyId } : {}),
      })
      .where(eq(users.id, userId))
      .returning();
    return updated ? mapUserRow(updated) : undefined;
  } catch (err) {
    wrapDbError('linkUserDoctorOrPharmacyDb', err);
  }
}

export async function upsertFirebaseUserDb(params: {
  uid: string;
  email?: string;
  displayName?: string;
  role: 'patient' | 'doctor' | 'pharmacy';
  preferredLanguage: LangCode;
  fallbackPasswordHash: string;
}): Promise<{ user: StoredUser; isNew: boolean }> {
  const safeName =
    params.displayName?.trim().slice(0, 100) ||
    (params.role === 'doctor'
      ? 'د. عضو صحتي'
      : params.role === 'pharmacy'
        ? 'صيدلية شريكة'
        : 'عميل صحتي');

  if (!isSqlConfigured()) {
    const existing = memUsers.find((u) => u.uid === params.uid);
    if (existing) {
      existing.preferredLanguage = params.preferredLanguage;
      if (params.email) existing.email = params.email;
      return { user: existing, isNew: false };
    }
    const created = await createUserDb({
      uid: params.uid,
      accountId: `fb-${crypto.randomBytes(4).toString('hex')}`,
      email: params.email,
      phone: `g-${params.uid.slice(0, 16)}`,
      fullName: safeName,
      role: params.role,
      preferredLanguage: params.preferredLanguage,
      passwordHash: params.fallbackPasswordHash,
      isApproved: true,
      isActive: true,
    });
    return { user: created, isNew: true };
  }

  try {
    const existing = await findUserByUid(params.uid);
    const placeholderPhone = `g-${params.uid.slice(0, 18)}`;
    const [row] = await db
      .insert(users)
      .values({
        uid: params.uid,
        accountId: `fb-${crypto.randomBytes(4).toString('hex')}`,
        email: params.email ?? null,
        phone: placeholderPhone,
        fullName: safeName,
        role: params.role,
        preferredLanguage: params.preferredLanguage,
        passwordHash: params.fallbackPasswordHash,
        isApproved: true,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email ?? null,
          preferredLanguage: params.preferredLanguage,
        },
      })
      .returning();
    return { user: mapUserRow(row), isNew: !existing };
  } catch (err) {
    wrapDbError('upsertFirebaseUserDb', err);
  }
}

export async function updateUserLanguageDb(userId: number, lang: LangCode): Promise<void> {
  if (!isSqlConfigured()) {
    const u = memUsers.find((item) => item.id === userId);
    if (u) u.preferredLanguage = lang;
    return;
  }
  try {
    await db.update(users).set({ preferredLanguage: lang }).where(eq(users.id, userId));
  } catch (err) {
    wrapDbError('updateUserLanguageDb', err);
  }
}

export async function updateUserPasswordDb(userId: number, passwordHash: string): Promise<void> {
  if (!isSqlConfigured()) {
    const u = memUsers.find((item) => item.id === userId);
    if (u) u.passwordHash = passwordHash;
    return;
  }
  try {
    await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
  } catch (err) {
    wrapDbError('updateUserPasswordDb', err);
  }
}

export async function updateUserApprovalDb(
  accountId: string,
  isApproved: boolean,
  isActive: boolean,
): Promise<StoredUser | undefined> {
  if (!isSqlConfigured()) {
    const u = memUsers.find((item) => item.accountId === accountId);
    if (!u) return undefined;
    u.isApproved = isApproved;
    u.isActive = isActive;
    return u;
  }
  try {
    const [updated] = await db
      .update(users)
      .set({ isApproved, isActive })
      .where(eq(users.accountId, accountId))
      .returning();
    return updated ? mapUserRow(updated) : undefined;
  } catch (err) {
    wrapDbError('updateUserApprovalDb', err);
  }
}

export async function upsertResetTokenDb(record: PasswordResetRecord): Promise<void> {
  if (!isSqlConfigured()) {
    memResetTokens.set(record.phone, record);
    return;
  }
  try {
    await db
      .insert(passwordResetTokens)
      .values({
        phone: record.phone,
        codeHash: record.codeHash,
        expiresAtMs: String(record.expiresAtMs),
        attempts: record.attempts,
      })
      .onConflictDoUpdate({
        target: passwordResetTokens.phone,
        set: {
          codeHash: record.codeHash,
          expiresAtMs: String(record.expiresAtMs),
          attempts: record.attempts,
        },
      });
  } catch (err) {
    wrapDbError('upsertResetTokenDb', err);
  }
}

export async function getResetTokenDb(phone: string): Promise<PasswordResetRecord | undefined> {
  if (!isSqlConfigured()) return memResetTokens.get(phone);
  try {
    const [row] = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.phone, phone))
      .limit(1);
    if (!row) return undefined;
    return {
      phone: row.phone,
      codeHash: row.codeHash,
      expiresAtMs: Number(row.expiresAtMs),
      attempts: row.attempts,
    };
  } catch (err) {
    wrapDbError('getResetTokenDb', err);
  }
}

export async function incrementResetAttemptsDb(phone: string, nextAttempts: number): Promise<void> {
  if (!isSqlConfigured()) {
    const r = memResetTokens.get(phone);
    if (r) r.attempts = nextAttempts;
    return;
  }
  try {
    await db
      .update(passwordResetTokens)
      .set({ attempts: nextAttempts })
      .where(eq(passwordResetTokens.phone, phone));
  } catch (err) {
    wrapDbError('incrementResetAttemptsDb', err);
  }
}

export async function deleteResetTokenDb(phone: string): Promise<void> {
  if (!isSqlConfigured()) {
    memResetTokens.delete(phone);
    return;
  }
  try {
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.phone, phone));
  } catch (err) {
    wrapDbError('deleteResetTokenDb', err);
  }
}

export async function listUserCardsDb(userId: number): Promise<StoredPaymentMethod[]> {
  if (!isSqlConfigured()) return memCards.filter((c) => c.userId === userId);
  try {
    const rows = await db
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.userId, userId))
      .orderBy(desc(paymentMethods.createdAt));
    return rows.map((c) => ({
      id: c.id,
      userId: c.userId,
      label: c.label,
      last4: c.last4,
      expiryMonth: c.expiryMonth,
      expiryYear: c.expiryYear,
      isDefault: c.isDefault,
      createdAt: c.createdAt.toISOString(),
    }));
  } catch (err) {
    wrapDbError('listUserCardsDb', err);
  }
}

export async function findOwnedCardDb(
  cardId: string,
  userId: number,
): Promise<StoredPaymentMethod | undefined> {
  if (!isSqlConfigured()) return memCards.find((c) => c.id === cardId && c.userId === userId);
  try {
    const [c] = await db
      .select()
      .from(paymentMethods)
      .where(and(eq(paymentMethods.id, cardId), eq(paymentMethods.userId, userId)))
      .limit(1);
    if (!c) return undefined;
    return {
      id: c.id,
      userId: c.userId,
      label: c.label,
      last4: c.last4,
      expiryMonth: c.expiryMonth,
      expiryYear: c.expiryYear,
      isDefault: c.isDefault,
      createdAt: c.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('findOwnedCardDb', err);
  }
}

export async function createPaymentCardDb(params: {
  id: string;
  userId: number;
  label: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  setAsDefault: boolean;
}): Promise<StoredPaymentMethod> {
  if (!isSqlConfigured()) {
    if (params.setAsDefault) {
      for (const c of memCards) {
        if (c.userId === params.userId) c.isDefault = false;
      }
    }
    const created: StoredPaymentMethod = {
      id: params.id,
      userId: params.userId,
      label: params.label,
      last4: params.last4,
      expiryMonth: params.expiryMonth,
      expiryYear: params.expiryYear,
      isDefault: params.setAsDefault || !memCards.some((c) => c.userId === params.userId),
      createdAt: new Date().toISOString(),
    };
    memCards.push(created);
    return created;
  }

  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: paymentMethods.id })
        .from(paymentMethods)
        .where(eq(paymentMethods.userId, params.userId))
        .limit(1);
      const isDefault = params.setAsDefault || existing.length === 0;
      if (params.setAsDefault) {
        await tx
          .update(paymentMethods)
          .set({ isDefault: false })
          .where(eq(paymentMethods.userId, params.userId));
      }
      const [inserted] = await tx
        .insert(paymentMethods)
        .values({
          id: params.id,
          userId: params.userId,
          label: params.label,
          last4: params.last4,
          expiryMonth: params.expiryMonth,
          expiryYear: params.expiryYear,
          isDefault,
        })
        .returning();
      return {
        id: inserted.id,
        userId: inserted.userId,
        label: inserted.label,
        last4: inserted.last4,
        expiryMonth: inserted.expiryMonth,
        expiryYear: inserted.expiryYear,
        isDefault: inserted.isDefault,
        createdAt: inserted.createdAt.toISOString(),
      };
    });
  } catch (err) {
    wrapDbError('createPaymentCardDb', err);
  }
}

export async function deleteOwnedCardDb(cardId: string, userId: number): Promise<boolean> {
  if (!isSqlConfigured()) {
    const idx = memCards.findIndex((c) => c.id === cardId && c.userId === userId);
    if (idx === -1) return false;
    memCards.splice(idx, 1);
    return true;
  }
  try {
    const deleted = await db
      .delete(paymentMethods)
      .where(and(eq(paymentMethods.id, cardId), eq(paymentMethods.userId, userId)))
      .returning({ id: paymentMethods.id });
    return deleted.length > 0;
  } catch (err) {
    wrapDbError('deleteOwnedCardDb', err);
  }
}

export async function listDoctorsDb(): Promise<ServerDoctor[]> {
  if (!isSqlConfigured()) return [...memDoctors];
  await ensureDbSeeded();
  try {
    const rows = await db.select().from(doctors).orderBy(desc(doctors.id));
    return rows.map(mapDoctorRow);
  } catch (err) {
    wrapDbError('listDoctorsDb', err);
  }
}

export async function findDoctorByIdDb(id: number): Promise<ServerDoctor | undefined> {
  if (!isSqlConfigured()) return memDoctors.find((d) => d.id === id);
  await ensureDbSeeded();
  try {
    const [row] = await db.select().from(doctors).where(eq(doctors.id, id)).limit(1);
    return row ? mapDoctorRow(row) : undefined;
  } catch (err) {
    wrapDbError('findDoctorByIdDb', err);
  }
}

export async function createDoctorDb(input: Omit<ServerDoctor, 'id' | 'slug'>): Promise<ServerDoctor> {
  if (!isSqlConfigured()) {
    const id = memDocSeq++;
    const created: ServerDoctor = { id, slug: `doc-${id}`, ...input };
    memDoctors.unshift(created);
    return created;
  }
  await ensureDbSeeded();
  try {
    const tempSlug = `doc-${crypto.randomBytes(5).toString('hex')}`;
    const [inserted] = await db
      .insert(doctors)
      .values({
        slug: tempSlug,
        specialtyId: input.specialtyId,
        nameJson: input.name,
        specialtyJson: input.specialty,
        clinicJson: input.clinic,
        lat: input.lat,
        lng: input.lng,
        feeIqd: input.feeIqd,
        rating: input.rating,
        isPremium: input.isPremium,
        premiumPlan: input.premiumPlan ?? null,
        premiumAmountIqd: input.premiumAmountIqd ?? null,
        premiumExpiresAt: input.premiumExpiresAt ?? null,
        approvalStatus: input.approvalStatus ?? 'approved',
        availableSlots: input.availableSlots,
        age: input.age ?? null,
        personalPhone: input.personalPhone ?? null,
        clinicPhone: input.clinicPhone ?? null,
        licenseImageUrl: input.licenseImageUrl ?? null,
        createdByUserId: input.createdByUserId ?? null,
      })
      .returning();
    const finalSlug = `doc-${inserted.id}`;
    const [updated] = await db
      .update(doctors)
      .set({ slug: finalSlug })
      .where(eq(doctors.id, inserted.id))
      .returning();
    return mapDoctorRow(updated ?? inserted);
  } catch (err) {
    wrapDbError('createDoctorDb', err);
  }
}

export async function updateDoctorPremiumDb(
  doctorId: number,
  patch: {
    isPremium: boolean;
    premiumPlan?: PremiumPlanId;
    premiumAmountIqd?: number;
    premiumExpiresAt?: string;
  },
): Promise<ServerDoctor | undefined> {
  if (!isSqlConfigured()) {
    const doc = memDoctors.find((d) => d.id === doctorId);
    if (!doc) return undefined;
    doc.isPremium = patch.isPremium;
    doc.premiumPlan = patch.premiumPlan;
    doc.premiumAmountIqd = patch.premiumAmountIqd;
    doc.premiumExpiresAt = patch.premiumExpiresAt;
    return doc;
  }
  await ensureDbSeeded();
  try {
    const [updated] = await db
      .update(doctors)
      .set({
        isPremium: patch.isPremium,
        premiumPlan: patch.premiumPlan ?? null,
        premiumAmountIqd: patch.premiumAmountIqd ?? null,
        premiumExpiresAt: patch.premiumExpiresAt ?? null,
      })
      .where(eq(doctors.id, doctorId))
      .returning();
    return updated ? mapDoctorRow(updated) : undefined;
  } catch (err) {
    wrapDbError('updateDoctorPremiumDb', err);
  }
}

export async function updateDoctorApprovalDb(
  doctorId: number,
  approvalStatus: 'approved' | 'pending',
): Promise<ServerDoctor | undefined> {
  if (!isSqlConfigured()) {
    const doc = memDoctors.find((d) => d.id === doctorId);
    if (!doc) return undefined;
    doc.approvalStatus = approvalStatus;
    return doc;
  }
  await ensureDbSeeded();
  try {
    const [updated] = await db
      .update(doctors)
      .set({ approvalStatus })
      .where(eq(doctors.id, doctorId))
      .returning();
    return updated ? mapDoctorRow(updated) : undefined;
  } catch (err) {
    wrapDbError('updateDoctorApprovalDb', err);
  }
}

export async function listPharmaciesDb(): Promise<ServerPharmacy[]> {
  if (!isSqlConfigured()) return [...memPharmacies];
  await ensureDbSeeded();
  try {
    const rows = await db.select().from(pharmacies).orderBy(desc(pharmacies.id));
    return rows.map(mapPharmacyRow);
  } catch (err) {
    wrapDbError('listPharmaciesDb', err);
  }
}

export async function findPharmacyByIdDb(id: number): Promise<ServerPharmacy | undefined> {
  if (!isSqlConfigured()) return memPharmacies.find((p) => p.id === id);
  await ensureDbSeeded();
  try {
    const [row] = await db.select().from(pharmacies).where(eq(pharmacies.id, id)).limit(1);
    return row ? mapPharmacyRow(row) : undefined;
  } catch (err) {
    wrapDbError('findPharmacyByIdDb', err);
  }
}

export async function createPharmacyDb(
  input: Omit<ServerPharmacy, 'id' | 'slug'>,
  slugPrefix = 'ph',
): Promise<ServerPharmacy> {
  if (!isSqlConfigured()) {
    const id = memPhSeq++;
    const created: ServerPharmacy = { id, slug: `${slugPrefix}-${id}`, ...input };
    memPharmacies.unshift(created);
    return created;
  }
  await ensureDbSeeded();
  try {
    const tempSlug = `${slugPrefix}-${crypto.randomBytes(5).toString('hex')}`;
    const [inserted] = await db
      .insert(pharmacies)
      .values({
        slug: tempSlug,
        nameJson: input.name,
        addressJson: input.address,
        districtArea: input.districtArea,
        phone: input.phone,
        ownerName: input.ownerName ?? null,
        ownerPhone: input.ownerPhone ?? null,
        licenseImageUrl: input.licenseImageUrl ?? null,
        lat: input.lat,
        lng: input.lng,
        is24Hours: input.is24Hours,
        hasDelivery: input.hasDelivery,
        acceptsInsurance: input.acceptsInsurance,
        isPremium: input.isPremium,
        premiumPlan: input.premiumPlan ?? null,
        premiumAmountIqd: input.premiumAmountIqd ?? null,
        premiumExpiresAt: input.premiumExpiresAt ?? null,
        approvalStatus: input.approvalStatus ?? 'approved',
        rating: input.rating,
        createdByUserId: input.createdByUserId ?? null,
      })
      .returning();
    const finalSlug = `${slugPrefix}-${inserted.id}`;
    const [updated] = await db
      .update(pharmacies)
      .set({ slug: finalSlug })
      .where(eq(pharmacies.id, inserted.id))
      .returning();
    return mapPharmacyRow(updated ?? inserted);
  } catch (err) {
    wrapDbError('createPharmacyDb', err);
  }
}

export async function updatePharmacyPremiumDb(
  pharmacyId: number,
  patch: {
    isPremium: boolean;
    premiumPlan?: PremiumPlanId;
    premiumAmountIqd?: number;
    premiumExpiresAt?: string;
  },
): Promise<ServerPharmacy | undefined> {
  if (!isSqlConfigured()) {
    const ph = memPharmacies.find((p) => p.id === pharmacyId);
    if (!ph) return undefined;
    ph.isPremium = patch.isPremium;
    ph.premiumPlan = patch.premiumPlan;
    ph.premiumAmountIqd = patch.premiumAmountIqd;
    ph.premiumExpiresAt = patch.premiumExpiresAt;
    return ph;
  }
  await ensureDbSeeded();
  try {
    const [updated] = await db
      .update(pharmacies)
      .set({
        isPremium: patch.isPremium,
        premiumPlan: patch.premiumPlan ?? null,
        premiumAmountIqd: patch.premiumAmountIqd ?? null,
        premiumExpiresAt: patch.premiumExpiresAt ?? null,
      })
      .where(eq(pharmacies.id, pharmacyId))
      .returning();
    return updated ? mapPharmacyRow(updated) : undefined;
  } catch (err) {
    wrapDbError('updatePharmacyPremiumDb', err);
  }
}

export async function updatePharmacyApprovalDb(
  pharmacyId: number,
  approvalStatus: 'approved' | 'pending',
): Promise<ServerPharmacy | undefined> {
  if (!isSqlConfigured()) {
    const ph = memPharmacies.find((p) => p.id === pharmacyId);
    if (!ph) return undefined;
    ph.approvalStatus = approvalStatus;
    return ph;
  }
  await ensureDbSeeded();
  try {
    const [updated] = await db
      .update(pharmacies)
      .set({ approvalStatus })
      .where(eq(pharmacies.id, pharmacyId))
      .returning();
    return updated ? mapPharmacyRow(updated) : undefined;
  } catch (err) {
    wrapDbError('updatePharmacyApprovalDb', err);
  }
}

export async function createAppointmentDb(
  input: Omit<ServerAppointment, 'id' | 'createdAt'>,
): Promise<ServerAppointment> {
  if (!isSqlConfigured()) {
    const created: ServerAppointment = {
      id: memAptSeq++,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memAppointments.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(appointments)
      .values({
        userId: input.userId,
        doctorId: input.doctorId,
        doctorNameJson: input.doctorName,
        appointmentDate: input.appointmentDate,
        preferredWindow: input.preferredWindow,
        confirmedTime: input.confirmedTime,
        paymentMethod: input.paymentMethod,
        paymentMethodId: input.paymentMethodId ?? null,
        patientNotes: input.patientNotes ?? null,
        status: input.status,
        passCode: input.passCode,
      })
      .returning();
    return {
      id: inserted.id,
      userId: inserted.userId,
      doctorId: inserted.doctorId,
      doctorName: inserted.doctorNameJson,
      appointmentDate: inserted.appointmentDate,
      preferredWindow: inserted.preferredWindow,
      confirmedTime: inserted.confirmedTime,
      paymentMethod: inserted.paymentMethod as ServerAppointment['paymentMethod'],
      paymentMethodId: inserted.paymentMethodId ?? undefined,
      patientNotes: inserted.patientNotes ?? undefined,
      status: inserted.status as ServerAppointment['status'],
      passCode: inserted.passCode,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('createAppointmentDb', err);
  }
}

export async function findAppointmentByIdDb(id: number): Promise<ServerAppointment | undefined> {
  if (!isSqlConfigured()) return memAppointments.find((a) => a.id === id);
  try {
    const [row] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
    if (!row) return undefined;
    return {
      id: row.id,
      userId: row.userId,
      doctorId: row.doctorId,
      doctorName: row.doctorNameJson,
      appointmentDate: row.appointmentDate,
      preferredWindow: row.preferredWindow,
      confirmedTime: row.confirmedTime,
      paymentMethod: row.paymentMethod as ServerAppointment['paymentMethod'],
      paymentMethodId: row.paymentMethodId ?? undefined,
      patientNotes: row.patientNotes ?? undefined,
      status: row.status as ServerAppointment['status'],
      passCode: row.passCode,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('findAppointmentByIdDb', err);
  }
}

export async function findAppointmentByPassCodeDb(
  normalizedCode: string,
): Promise<ServerAppointment | undefined> {
  if (!isSqlConfigured()) {
    return memAppointments.find((a) => a.passCode.toUpperCase() === normalizedCode);
  }
  try {
    const [row] = await db
      .select()
      .from(appointments)
      .where(eq(appointments.passCode, normalizedCode))
      .limit(1);
    if (!row) return undefined;
    return {
      id: row.id,
      userId: row.userId,
      doctorId: row.doctorId,
      doctorName: row.doctorNameJson,
      appointmentDate: row.appointmentDate,
      preferredWindow: row.preferredWindow,
      confirmedTime: row.confirmedTime,
      paymentMethod: row.paymentMethod as ServerAppointment['paymentMethod'],
      paymentMethodId: row.paymentMethodId ?? undefined,
      patientNotes: row.patientNotes ?? undefined,
      status: row.status as ServerAppointment['status'],
      passCode: row.passCode,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('findAppointmentByPassCodeDb', err);
  }
}

export async function updateAppointmentTimeStatusDb(
  id: number,
  confirmedTime: string,
  status: ServerAppointment['status'],
): Promise<void> {
  if (!isSqlConfigured()) {
    const apt = memAppointments.find((a) => a.id === id);
    if (apt) {
      apt.confirmedTime = confirmedTime;
      apt.status = status;
    }
    return;
  }
  try {
    await db
      .update(appointments)
      .set({ confirmedTime, status })
      .where(eq(appointments.id, id));
  } catch (err) {
    wrapDbError('updateAppointmentTimeStatusDb', err);
  }
}

export async function completeAppointmentDb(id: number): Promise<void> {
  if (!isSqlConfigured()) {
    const apt = memAppointments.find((a) => a.id === id);
    if (apt) apt.status = 'completed';
    return;
  }
  try {
    await db.update(appointments).set({ status: 'completed' }).where(eq(appointments.id, id));
  } catch (err) {
    wrapDbError('completeAppointmentDb', err);
  }
}

export async function countAppointmentsDb(): Promise<number> {
  if (!isSqlConfigured()) return memAppointments.length;
  try {
    const rows = await db.select({ id: appointments.id }).from(appointments);
    return rows.length;
  } catch (err) {
    wrapDbError('countAppointmentsDb', err);
  }
}

export async function listAppointmentsForUserDb(userId: number): Promise<ServerAppointment[]> {
  if (!isSqlConfigured()) {
    return memAppointments.filter((a) => a.userId === userId);
  }
  try {
    const rows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.userId, userId))
      .orderBy(desc(appointments.id));
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      doctorId: row.doctorId,
      doctorName: row.doctorNameJson,
      appointmentDate: row.appointmentDate,
      preferredWindow: row.preferredWindow,
      confirmedTime: row.confirmedTime,
      paymentMethod: row.paymentMethod as ServerAppointment['paymentMethod'],
      paymentMethodId: row.paymentMethodId ?? undefined,
      patientNotes: row.patientNotes ?? undefined,
      status: row.status as ServerAppointment['status'],
      passCode: row.passCode,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (err) {
    wrapDbError('listAppointmentsForUserDb', err);
  }
}

export async function listAppointmentsForClinicDb(
  doctorId?: number,
): Promise<ServerAppointment[]> {
  if (!isSqlConfigured()) {
    return doctorId !== undefined
      ? memAppointments.filter((a) => a.doctorId === doctorId)
      : [...memAppointments];
  }
  try {
    const rows =
      doctorId !== undefined
        ? await db
            .select()
            .from(appointments)
            .where(eq(appointments.doctorId, doctorId))
            .orderBy(desc(appointments.id))
        : await db.select().from(appointments).orderBy(desc(appointments.id));
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      doctorId: row.doctorId,
      doctorName: row.doctorNameJson,
      appointmentDate: row.appointmentDate,
      preferredWindow: row.preferredWindow,
      confirmedTime: row.confirmedTime,
      paymentMethod: row.paymentMethod as ServerAppointment['paymentMethod'],
      paymentMethodId: row.paymentMethodId ?? undefined,
      patientNotes: row.patientNotes ?? undefined,
      status: row.status as ServerAppointment['status'],
      passCode: row.passCode,
      createdAt: row.createdAt.toISOString(),
    }));
  } catch (err) {
    wrapDbError('listAppointmentsForClinicDb', err);
  }
}

export async function listPharmacyMessagesDb(
  pharmacyId: number,
  userId: number,
): Promise<ServerChatMessage[]> {
  if (!isSqlConfigured()) {
    return memChatMessages.filter((m) => m.pharmacyId === pharmacyId && m.userId === userId);
  }
  try {
    const rows = await db
      .select()
      .from(pharmacyMessages)
      .where(
        and(eq(pharmacyMessages.pharmacyId, pharmacyId), eq(pharmacyMessages.userId, userId)),
      );
    return rows.map((m) => ({
      id: m.id,
      pharmacyId: m.pharmacyId,
      userId: m.userId,
      sender: m.sender as 'patient' | 'pharmacy',
      messageType: m.messageType as ServerChatMessage['messageType'],
      content: m.content,
      attachmentUrl: m.attachmentUrl ?? undefined,
      medicalRecordId: m.medicalRecordId ?? undefined,
      createdAt: m.createdAt.toISOString(),
    }));
  } catch (err) {
    wrapDbError('listPharmacyMessagesDb', err);
  }
}

export async function createPharmacyMessagesPairDb(
  patientMsg: Omit<ServerChatMessage, 'createdAt'>,
  pharmacyReply: Omit<ServerChatMessage, 'createdAt'>,
): Promise<{ message: ServerChatMessage; reply: ServerChatMessage }> {
  if (!isSqlConfigured()) {
    const now = new Date().toISOString();
    const m1: ServerChatMessage = { ...patientMsg, createdAt: now };
    const m2: ServerChatMessage = { ...pharmacyReply, createdAt: now };
    memChatMessages.push(m1, m2);
    return { message: m1, reply: m2 };
  }
  try {
    const [m1, m2] = await db
      .insert(pharmacyMessages)
      .values([
        {
          id: patientMsg.id,
          pharmacyId: patientMsg.pharmacyId,
          userId: patientMsg.userId,
          sender: patientMsg.sender,
          messageType: patientMsg.messageType,
          content: patientMsg.content,
          attachmentUrl: patientMsg.attachmentUrl ?? null,
          medicalRecordId: patientMsg.medicalRecordId ?? null,
        },
        {
          id: pharmacyReply.id,
          pharmacyId: pharmacyReply.pharmacyId,
          userId: pharmacyReply.userId,
          sender: pharmacyReply.sender,
          messageType: pharmacyReply.messageType,
          content: pharmacyReply.content,
          attachmentUrl: null,
          medicalRecordId: null,
        },
      ])
      .returning();
    return {
      message: {
        id: m1.id,
        pharmacyId: m1.pharmacyId,
        userId: m1.userId,
        sender: m1.sender as 'patient' | 'pharmacy',
        messageType: m1.messageType as ServerChatMessage['messageType'],
        content: m1.content,
        attachmentUrl: m1.attachmentUrl ?? undefined,
        medicalRecordId: m1.medicalRecordId ?? undefined,
        createdAt: m1.createdAt.toISOString(),
      },
      reply: {
        id: m2.id,
        pharmacyId: m2.pharmacyId,
        userId: m2.userId,
        sender: m2.sender as 'patient' | 'pharmacy',
        messageType: m2.messageType as ServerChatMessage['messageType'],
        content: m2.content,
        attachmentUrl: m2.attachmentUrl ?? undefined,
        medicalRecordId: m2.medicalRecordId ?? undefined,
        createdAt: m2.createdAt.toISOString(),
      },
    };
  } catch (err) {
    wrapDbError('createPharmacyMessagesPairDb', err);
  }
}

export async function listMedicalRecordsDb(
  requesterId: number,
  isAdmin: boolean,
  scope: string,
): Promise<ServerMedicalRecord[]> {
  if (!isSqlConfigured()) {
    return memRecords.filter((r) => {
      if (r.userId !== requesterId && !isAdmin) return false;
      if (scope === 'all') return true;
      return r.recordType === scope;
    });
  }
  try {
    const rows = isAdmin
      ? await db.select().from(medicalRecords).orderBy(desc(medicalRecords.id))
      : await db
          .select()
          .from(medicalRecords)
          .where(eq(medicalRecords.userId, requesterId))
          .orderBy(desc(medicalRecords.id));
    return rows
      .filter((r) => scope === 'all' || r.recordType === scope)
      .map((r) => ({
        id: r.id,
        userId: r.userId,
        patientId: r.patientId,
        recordType: r.recordType,
        title: r.title,
        details: r.details,
        recordDate: r.recordDate,
        createdAt: r.createdAt.toISOString(),
      }));
  } catch (err) {
    wrapDbError('listMedicalRecordsDb', err);
  }
}

export async function createMedicalRecordDb(
  input: Omit<ServerMedicalRecord, 'id' | 'createdAt'>,
): Promise<ServerMedicalRecord> {
  if (!isSqlConfigured()) {
    const created: ServerMedicalRecord = {
      id: memRecordSeq++,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memRecords.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(medicalRecords)
      .values({
        userId: input.userId,
        patientId: input.patientId,
        recordType: input.recordType,
        title: input.title,
        details: input.details,
        recordDate: input.recordDate,
      })
      .returning();
    return {
      id: inserted.id,
      userId: inserted.userId,
      patientId: inserted.patientId,
      recordType: inserted.recordType,
      title: inserted.title,
      details: inserted.details,
      recordDate: inserted.recordDate,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('createMedicalRecordDb', err);
  }
}

export async function listMedicationRemindersDb(
  userId: number,
): Promise<ServerMedicationReminder[]> {
  if (!isSqlConfigured()) {
    return memReminders.filter((r) => r.userId === userId);
  }
  try {
    const rows = await db
      .select()
      .from(medicationReminders)
      .where(eq(medicationReminders.userId, userId))
      .orderBy(desc(medicationReminders.id));
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      medicineName: r.medicineName,
      dosageNote: r.dosageNote ?? undefined,
      timesOfDay: r.timesOfDay,
      isEnabled: r.isEnabled,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    wrapDbError('listMedicationRemindersDb', err);
  }
}

export async function createMedicationReminderDb(
  input: Omit<ServerMedicationReminder, 'id' | 'createdAt'>,
): Promise<ServerMedicationReminder> {
  if (!isSqlConfigured()) {
    const created: ServerMedicationReminder = {
      id: memReminderSeq++,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memReminders.unshift(created);
    return created;
  }
  try {
    const [inserted] = await db
      .insert(medicationReminders)
      .values({
        userId: input.userId,
        medicineName: input.medicineName,
        dosageNote: input.dosageNote ?? null,
        timesOfDay: input.timesOfDay,
        isEnabled: input.isEnabled,
      })
      .returning();
    return {
      id: inserted.id,
      userId: inserted.userId,
      medicineName: inserted.medicineName,
      dosageNote: inserted.dosageNote ?? undefined,
      timesOfDay: inserted.timesOfDay,
      isEnabled: inserted.isEnabled,
      createdAt: inserted.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('createMedicationReminderDb', err);
  }
}

export async function toggleMedicationReminderDb(
  id: number,
  userId: number,
  isEnabled: boolean,
): Promise<ServerMedicationReminder | undefined> {
  if (!isSqlConfigured()) {
    const rem = memReminders.find((r) => r.id === id && r.userId === userId);
    if (!rem) return undefined;
    rem.isEnabled = isEnabled;
    return rem;
  }
  try {
    const [updated] = await db
      .update(medicationReminders)
      .set({ isEnabled })
      .where(and(eq(medicationReminders.id, id), eq(medicationReminders.userId, userId)))
      .returning();
    if (!updated) return undefined;
    return {
      id: updated.id,
      userId: updated.userId,
      medicineName: updated.medicineName,
      dosageNote: updated.dosageNote ?? undefined,
      timesOfDay: updated.timesOfDay,
      isEnabled: updated.isEnabled,
      createdAt: updated.createdAt.toISOString(),
    };
  } catch (err) {
    wrapDbError('toggleMedicationReminderDb', err);
  }
}

export async function listAdBannersDb(options?: {
  onlyActive?: boolean;
  ownerUserId?: number;
}): Promise<ServerAdBanner[]> {
  if (!isSqlConfigured()) {
    return memBanners.filter((b) => {
      if (options?.onlyActive && !b.isActive) return false;
      if (options?.ownerUserId !== undefined && b.ownerUserId !== options.ownerUserId) return false;
      return true;
    });
  }
  await ensureDbSeeded();
  try {
    const rows =
      options?.ownerUserId !== undefined
        ? await db
            .select()
            .from(adBanners)
            .where(eq(adBanners.ownerUserId, options.ownerUserId))
            .orderBy(desc(adBanners.id))
        : await db.select().from(adBanners).orderBy(desc(adBanners.id));
    return rows
      .filter((r) => !options?.onlyActive || r.isActive)
      .map(mapBannerRow);
  } catch (err) {
    wrapDbError('listAdBannersDb', err);
  }
}

export async function findAdBannerByIdDb(id: number): Promise<ServerAdBanner | undefined> {
  if (!isSqlConfigured()) return memBanners.find((b) => b.id === id);
  await ensureDbSeeded();
  try {
    const [row] = await db.select().from(adBanners).where(eq(adBanners.id, id)).limit(1);
    return row ? mapBannerRow(row) : undefined;
  } catch (err) {
    wrapDbError('findAdBannerByIdDb', err);
  }
}

export async function createAdBannerDb(
  input: Omit<ServerAdBanner, 'id' | 'createdAt'>,
): Promise<ServerAdBanner> {
  if (!isSqlConfigured()) {
    const created: ServerAdBanner = {
      id: memBannerSeq++,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memBanners.unshift(created);
    return created;
  }
  await ensureDbSeeded();
  try {
    const [inserted] = await db
      .insert(adBanners)
      .values({
        section: input.section,
        titleAr: input.titleAr,
        sponsorName: input.sponsorName ?? null,
        imageUrlAr: input.imageUrlAr,
        targetType: input.targetType ?? null,
        ownerUserId: input.ownerUserId ?? null,
        isActive: input.isActive,
      })
      .returning();
    return mapBannerRow(inserted);
  } catch (err) {
    wrapDbError('createAdBannerDb', err);
  }
}

export async function toggleAdBannerDb(
  id: number,
  isActive: boolean,
): Promise<ServerAdBanner | undefined> {
  if (!isSqlConfigured()) {
    const b = memBanners.find((item) => item.id === id);
    if (!b) return undefined;
    b.isActive = isActive;
    return b;
  }
  await ensureDbSeeded();
  try {
    const [updated] = await db
      .update(adBanners)
      .set({ isActive })
      .where(eq(adBanners.id, id))
      .returning();
    return updated ? mapBannerRow(updated) : undefined;
  } catch (err) {
    wrapDbError('toggleAdBannerDb', err);
  }
}
