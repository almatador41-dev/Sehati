import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface LocalizedTextRow {
  ar: string;
  ku: string;
  en: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  accountId: text('account_id').notNull().unique(),
  email: text('email'),
  phone: text('phone').notNull().unique(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('patient'),
  preferredLanguage: text('preferred_language').notNull().default('ar'),
  passwordHash: text('password_hash').notNull(),
  age: integer('age'),
  address: text('address'),
  personalPhone: text('personal_phone'),
  clinicPhone: text('clinic_phone'),
  pharmacyPhone: text('pharmacy_phone'),
  specialtyId: text('specialty_id'),
  clinicName: text('clinic_name'),
  pharmacyName: text('pharmacy_name'),
  ownerName: text('owner_name'),
  licenseImageUrl: text('license_image_url'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  doctorId: integer('doctor_id'),
  pharmacyId: integer('pharmacy_id'),
  isApproved: boolean('is_approved').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const doctors = pgTable('doctors', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  specialtyId: text('specialty_id').notNull(),
  nameJson: jsonb('name_json').$type<LocalizedTextRow>().notNull(),
  specialtyJson: jsonb('specialty_json').$type<LocalizedTextRow>().notNull(),
  clinicJson: jsonb('clinic_json').$type<LocalizedTextRow>().notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  feeIqd: integer('fee_iqd').notNull().default(25000),
  rating: doublePrecision('rating').notNull().default(4.8),
  isPremium: boolean('is_premium').notNull().default(false),
  premiumPlan: text('premium_plan'),
  premiumAmountIqd: integer('premium_amount_iqd'),
  premiumExpiresAt: text('premium_expires_at'),
  approvalStatus: text('approval_status').notNull().default('approved'),
  availableSlots: jsonb('available_slots').$type<string[]>().notNull(),
  age: integer('age'),
  personalPhone: text('personal_phone'),
  clinicPhone: text('clinic_phone'),
  licenseImageUrl: text('license_image_url'),
  createdByUserId: integer('created_by_user_id'),
});

export const pharmacies = pgTable('pharmacies', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  nameJson: jsonb('name_json').$type<LocalizedTextRow>().notNull(),
  addressJson: jsonb('address_json').$type<LocalizedTextRow>().notNull(),
  districtArea: text('district_area').notNull(),
  phone: text('phone').notNull(),
  ownerName: text('owner_name'),
  ownerPhone: text('owner_phone'),
  licenseImageUrl: text('license_image_url'),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  is24Hours: boolean('is_24_hours').notNull().default(false),
  hasDelivery: boolean('has_delivery').notNull().default(true),
  acceptsInsurance: boolean('accepts_insurance').notNull().default(false),
  isPremium: boolean('is_premium').notNull().default(false),
  premiumPlan: text('premium_plan'),
  premiumAmountIqd: integer('premium_amount_iqd'),
  premiumExpiresAt: text('premium_expires_at'),
  approvalStatus: text('approval_status').notNull().default('approved'),
  rating: doublePrecision('rating').notNull().default(4.8),
  createdByUserId: integer('created_by_user_id'),
});

export const paymentMethods = pgTable('payment_methods', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  last4: text('last4').notNull(),
  expiryMonth: integer('expiry_month').notNull(),
  expiryYear: integer('expiry_year').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  doctorId: integer('doctor_id').notNull(),
  doctorNameJson: jsonb('doctor_name_json').$type<LocalizedTextRow>().notNull(),
  appointmentDate: text('appointment_date').notNull(),
  preferredWindow: text('preferred_window').notNull(),
  confirmedTime: text('confirmed_time').notNull(),
  paymentMethod: text('payment_method').notNull(),
  paymentMethodId: text('payment_method_id'),
  patientNotes: text('patient_notes'),
  status: text('status').notNull().default('pending'),
  passCode: text('pass_code').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const medicalRecords = pgTable('medical_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  patientId: integer('patient_id').notNull(),
  recordType: text('record_type').notNull(),
  title: text('title').notNull(),
  details: text('details').notNull(),
  recordDate: text('record_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const medicationReminders = pgTable('medication_reminders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  medicineName: text('medicine_name').notNull(),
  dosageNote: text('dosage_note'),
  timesOfDay: jsonb('times_of_day').$type<string[]>().notNull(),
  isEnabled: boolean('is_enabled').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pharmacyMessages = pgTable('pharmacy_messages', {
  id: text('id').primaryKey(),
  pharmacyId: integer('pharmacy_id').notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sender: text('sender').notNull(),
  messageType: text('message_type').notNull(),
  content: text('content').notNull(),
  attachmentUrl: text('attachment_url'),
  medicalRecordId: integer('medical_record_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adBanners = pgTable('ad_banners', {
  id: serial('id').primaryKey(),
  section: text('section').notNull(),
  titleAr: text('title_ar').notNull(),
  sponsorName: text('sponsor_name'),
  imageUrlAr: text('image_url_ar').notNull(),
  targetType: text('target_type'),
  ownerUserId: integer('owner_user_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  phone: text('phone').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAtMs: text('expires_at_ms').notNull(),
  attempts: integer('attempts').notNull().default(0),
});

export const usersRelations = relations(users, ({ many }) => ({
  paymentMethods: many(paymentMethods),
  appointments: many(appointments),
  medicalRecords: many(medicalRecords),
  medicationReminders: many(medicationReminders),
  pharmacyMessages: many(pharmacyMessages),
}));

export const paymentMethodsRelations = relations(paymentMethods, ({ one }) => ({
  user: one(users, {
    fields: [paymentMethods.userId],
    references: [users.id],
  }),
}));

export const appointmentsRelations = relations(appointments, ({ one }) => ({
  user: one(users, {
    fields: [appointments.userId],
    references: [users.id],
  }),
}));

export const medicalRecordsRelations = relations(medicalRecords, ({ one }) => ({
  user: one(users, {
    fields: [medicalRecords.userId],
    references: [users.id],
  }),
}));

export const medicationRemindersRelations = relations(medicationReminders, ({ one }) => ({
  user: one(users, {
    fields: [medicationReminders.userId],
    references: [users.id],
  }),
}));

export const pharmacyMessagesRelations = relations(pharmacyMessages, ({ one }) => ({
  user: one(users, {
    fields: [pharmacyMessages.userId],
    references: [users.id],
  }),
}));
