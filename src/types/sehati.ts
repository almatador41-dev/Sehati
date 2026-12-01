export type Language = 'ar' | 'ku' | 'en';
export type TabId = 'home' | 'appointments' | 'pharmacies' | 'records';

export interface LocalizedText {
  ar: string;
  ku: string;
  en: string;
}

export type SpecialtyId =
  | 'all'
  | 'cardiology'
  | 'pediatrics'
  | 'dermatology'
  | 'internal'
  | 'ophthalmology'
  | 'orthopedics'
  | 'gynecology'
  | 'dentistry'
  | 'ent';

export type VisitType = 'in_person' | 'telehealth';
export type AppointmentStatus = 'upcoming' | 'completed' | 'cancelled';

export interface Doctor {
  id: string;
  name: LocalizedText;
  specialty: Exclude<SpecialtyId, 'all'>;
  specialtyLabel: LocalizedText;
  clinic: LocalizedText;
  area?: LocalizedText;
  rating: number;
  reviewCount: number;
  experienceYears: number;
  feeSar: number;
  feeIqd?: number;
  distanceKm?: number;
  isPremium?: boolean;
  premiumPlan?: '1_month' | '3_months' | '1_year' | null;
  premiumExpiresAt?: string | null;
  age?: number | null;
  personalPhone?: string | null;
  clinicPhone?: string | null;
  licenseImageUrl?: string | null;
  lat?: number;
  lng?: number;
  imageUrl?: string;
  monogram: string;
  languages: LocalizedText;
  availableSlots: string[];
  supportsTelehealth: boolean;
}

export interface Appointment {
  id: string;
  doctorId: string;
  doctorName: LocalizedText;
  specialtyLabel: LocalizedText;
  clinic: LocalizedText;
  date: string; // YYYY-MM-DD
  time: string; // e.g., "10:30"
  visitType: VisitType;
  status: AppointmentStatus;
  reason: string;
  reminderEnabled: boolean;
  passCode: string;
}

export interface Pharmacy {
  id: string;
  name: LocalizedText;
  address: LocalizedText;
  phone: string;
  open24Hours: boolean;
  hoursLabel: LocalizedText;
  hasDelivery: boolean;
  acceptsInsurance: boolean;
  isFeatured?: boolean;
  isPremium?: boolean;
  premiumPlan?: '1_month' | '3_months' | '1_year' | null;
  premiumExpiresAt?: string | null;
  ownerName?: string | null;
  ownerPhone?: string | null;
  licenseImageUrl?: string | null;
  isPendingApproval?: boolean;
  districtArea?: string;
  imageUrl?: string;
  latOffset: number;
  lngOffset: number;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  inStockCount: number;
  rating: number;
}

export interface Prescription {
  id: string;
  medicationName: LocalizedText;
  genericName: string;
  dosage: string;
  scheduleTime: string;
  frequency: LocalizedText;
  prescribedBy: LocalizedText;
  refillsRemaining: number;
  reminderEnabled: boolean;
  takenToday: boolean;
  lastOrderedPharmacy?: LocalizedText;
}

export interface VitalReading {
  id: string;
  recordedAt: string;
  systolic: number;
  diastolic: number;
  heartRate: number;
  glucoseMgDl: number;
  weightKg: number;
}

export interface LabResult {
  id: string;
  testName: LocalizedText;
  category: LocalizedText;
  date: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: 'normal' | 'attention';
  orderedBy: LocalizedText;
  notes: LocalizedText;
}

export interface VaccineRecord {
  id: string;
  name: LocalizedText;
  date: string;
  dose: LocalizedText;
  facility: LocalizedText;
  lotNumber: string;
}

export interface GeoCoordinates {
  lat: number;
  lng: number;
  cityLabel: LocalizedText;
  source: 'gps' | 'preset';
}

export interface PatientProfile {
  fullName: LocalizedText;
  healthId: string;
  bloodType: string;
  dateOfBirth: string;
  allergies: LocalizedText[];
  insuranceProvider: LocalizedText;
}
