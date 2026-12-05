// ---------------------------------------------------------------------------
// LIVYA OPS — shared domain types, enums and business rules.
// Used by the API, the web console and the mobile app.
// ---------------------------------------------------------------------------

export const ROLES = [
  'SUPER_ADMIN',
  'CENTER_MANAGER',
  'COORDINATOR',
  'CONCIERGE_AGENT',
  'HOSPITAL_USER',
  'PATIENT',
] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES: Role[] = ['SUPER_ADMIN', 'CENTER_MANAGER', 'COORDINATOR', 'CONCIERGE_AGENT'];

export const CASE_STAGES = [
  'ENQUIRY',
  'ASSESSMENT',
  'QUOTATION',
  'ACCEPTED',
  'TRAVEL_PLANNED',
  'IN_TREATMENT',
  'DISCHARGED',
  'FOLLOW_UP',
  'CLOSED',
  'CANCELLED',
] as const;
export type CaseStage = (typeof CASE_STAGES)[number];

/** Stages shown as columns on the pipeline board (terminal stages are hidden). */
export const PIPELINE_STAGES: CaseStage[] = [
  'ENQUIRY',
  'ASSESSMENT',
  'QUOTATION',
  'ACCEPTED',
  'TRAVEL_PLANNED',
  'IN_TREATMENT',
  'DISCHARGED',
  'FOLLOW_UP',
];

export const CASE_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'CRITICAL'] as const;
export type CasePriority = (typeof CASE_PRIORITIES)[number];

export const CASE_SOURCES = [
  'WALK_IN',
  'DOCTOR_REFERRAL',
  'COORDINATOR_REFERRAL',
  'WEBSITE',
  'SOCIAL',
  'CORPORATE',
  'REPEAT',
] as const;
export type CaseSource = (typeof CASE_SOURCES)[number];

export const REFERRER_TYPES = ['DOCTOR', 'HEALTH_COACH', 'CLINIC', 'HOSPITAL', 'MEDICAL_TOURISM_COORDINATOR', 'CORPORATE', 'INSURER', 'PATIENT_REFERRAL', 'OTHER'] as const;
export type ReferrerType = (typeof REFERRER_TYPES)[number];

/** Stages that count as a converted (won) case for referral reporting. */
export const CONVERTED_STAGES: CaseStage[] = ['ACCEPTED', 'TRAVEL_PLANNED', 'IN_TREATMENT', 'DISCHARGED', 'FOLLOW_UP', 'CLOSED'];

export const DOCUMENT_CATEGORIES = [
  'MEDICAL_REPORT',
  'IMAGING',
  'PRESCRIPTION',
  'HOSPITAL_QUOTATION',
  'PATIENT_EDUCATION',
  'PRE_OP_INSTRUCTIONS',
  'POST_OP_CARE',
  'PASSPORT',
  'VISA',
  'FLIGHT_TICKET',
  'HOTEL_BOOKING',
  'INSURANCE',
  'DISCHARGE_SUMMARY',
  'INVOICE',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const QUOTATION_STATUSES = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const APPOINTMENT_TYPES = ['CONSULTATION', 'TELEMEDICINE', 'PROCEDURE', 'ADMISSION', 'FOLLOW_UP', 'HEALTH_CHECK'] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];
export const APPOINTMENT_STATUSES = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'MISSED', 'CANCELLED'] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const CONCIERGE_TYPES = [
  'FLIGHT',
  'HOTEL',
  'AIRPORT_TRANSFER',
  'LOCAL_TRANSPORT',
  'TRANSLATOR',
  'VISA_ASSIST',
  'SIM_CARD',
  'PHARMACY',
  'HEALTH_CHECK',
  'WELLNESS',
  'ATTENDANT_SUPPORT',
  'OTHER',
] as const;
export type ConciergeType = (typeof CONCIERGE_TYPES)[number];

export const CONCIERGE_STATUSES = [
  'REQUESTED',
  'QUOTED',
  'CONFIRMED',
  'IN_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;
export type ConciergeStatus = (typeof CONCIERGE_STATUSES)[number];

export const INVOICE_TYPES = ['HOSPITAL_COMMISSION', 'CONCIERGE', 'ANCILLARY'] as const;
export type InvoiceType = (typeof INVOICE_TYPES)[number];
export const INVOICE_STATUSES = ['DRAFT', 'DUE', 'PARTIAL', 'PAID', 'VOID'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const TASK_STATUSES = ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const LOCALES = ['en', 'ar'] as const;
export type Locale = (typeof LOCALES)[number];

// ---------------------------------------------------------------------------
// Entities (as returned by the API)
// ---------------------------------------------------------------------------

export interface Center {
  id: number;
  code: string;
  name: string;
  city: string;
  country: string;
  currency: string;
  phone?: string | null;
  address?: string | null;
  stage: number; // rollout stage 1..3
  active: number;
}

export interface Hospital {
  id: number;
  name: string;
  city: string;
  country: string;
  specialties: string; // comma separated
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  exclusivityRegion?: string | null;
  mouStatus: 'NONE' | 'PRELIMINARY' | 'DEFINITIVE';
  mouEffectiveDate?: string | null;
  active: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  centerId?: number | null;
  hospitalId?: number | null;
  patientId?: number | null;
  phone?: string | null;
  locale: Locale;
  active: number;
}

export interface Patient {
  id: number;
  name: string;
  nationality?: string | null;
  residenceCountry?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  dob?: string | null;
  gender?: string | null;
  preferredLanguage: Locale;
  centerId: number;
  emergencyContact?: string | null;
  createdAt: string;
}

export interface Referrer {
  id: number;
  name: string;
  type: ReferrerType;
  organization?: string | null;
  specialty?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  email?: string | null;
  centerId?: number | null;
  centerName?: string;
  notes?: string | null;
  active: number;
  createdAt: string;
  // aggregates (list endpoint)
  totalPatients?: number;
  convertedPatients?: number;
  convertedValue?: number;
}

export interface ReferralReportRow {
  referrerId: number;
  referrerName: string;
  referrerType: ReferrerType;
  organization?: string | null;
  period: string; // 'YYYY-MM' (monthly) or 'YYYY' (yearly)
  patients: number;
  converted: number;
  conversionPct: number;
  convertedValue: number; // sum of accepted quotation / estimated value on converted cases
  commission: number; // LIVYA commission invoiced on those cases
  concierge: number; // concierge + ancillary billed on those cases
  totalBusiness: number; // convertedValue + concierge
}

export interface Case {
  id: number;
  caseNo: string;
  patientId: number;
  centerId: number;
  hospitalId?: number | null;
  coordinatorId?: number | null;
  referrerId?: number | null;
  referrerName?: string;
  specialty: string;
  procedure?: string | null;
  stage: CaseStage;
  priority: CasePriority;
  source: CaseSource;
  estimatedValue?: number | null;
  currency: string;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  // joined
  patientName?: string;
  hospitalName?: string;
  coordinatorName?: string;
  centerName?: string;
}

export interface CaseEvent {
  id: number;
  caseId: number;
  actorId?: number | null;
  actorName?: string;
  type: string;
  message: string;
  createdAt: string;
}

export interface CaseDocument {
  id: number;
  caseId: number;
  category: DocumentCategory;
  fileName: string;
  mimeType?: string | null;
  size?: number | null;
  storagePath: string;
  uploadedBy: number;
  uploadedByName?: string;
  visibleToPatient: number;
  visibleToHospital: number;
  createdAt: string;
}

export interface QuotationLine {
  description: string;
  amount: number;
}

export interface Quotation {
  id: number;
  caseId: number;
  hospitalId: number;
  hospitalName?: string;
  reference?: string | null;
  amount: number;
  currency: string;
  lineItems: QuotationLine[];
  validUntil?: string | null;
  status: QuotationStatus;
  notes?: string | null;
  /** Attached PDF/JPG of the hospital's formal quotation (a HOSPITAL_QUOTATION document). */
  documentId?: number | null;
  documentName?: string | null;
  documentType?: string | null;
  createdBy: number;
  createdAt: string;
}

export interface Appointment {
  id: number;
  caseId: number;
  type: AppointmentType;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  doctor?: string | null;
  status: AppointmentStatus;
  notes?: string | null;
}

export interface Itinerary {
  id: number;
  caseId: number;
  departureCity?: string | null;
  arrivalCity?: string | null;
  departureDate?: string | null;
  returnDate?: string | null;
  outboundFlight?: string | null;
  returnFlight?: string | null;
  hotelName?: string | null;
  hotelCheckIn?: string | null;
  hotelCheckOut?: string | null;
  visaStatus: 'NOT_REQUIRED' | 'PENDING' | 'APPLIED' | 'APPROVED' | 'REJECTED';
  attendants: number;
  notes?: string | null;
  updatedAt: string;
}

export interface ConciergeRequest {
  id: number;
  caseId: number;
  caseNo?: string;
  patientName?: string;
  type: ConciergeType;
  title: string;
  details?: string | null;
  status: ConciergeStatus;
  assignedAgentId?: number | null;
  assignedAgentName?: string;
  vendorId?: number | null;
  vendorName?: string;
  cost?: number | null; // what LIVYA pays the vendor
  price?: number | null; // what the patient is billed
  currency: string;
  scheduledAt?: string | null;
  deliveredAt?: string | null;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface Vendor {
  id: number;
  name: string;
  category: ConciergeType;
  city: string;
  country: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  rating?: number | null;
  active: number;
}

export interface Invoice {
  id: number;
  invoiceNo: string;
  caseId: number;
  caseNo?: string;
  type: InvoiceType;
  hospitalId?: number | null;
  hospitalName?: string;
  patientId?: number | null;
  patientName?: string;
  grossAmount: number;
  ratePct?: number | null;
  amount: number;
  paidAmount: number;
  currency: string;
  status: InvoiceStatus;
  dueDate?: string | null;
  paidAt?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface Message {
  id: number;
  caseId: number;
  senderId: number;
  senderName?: string;
  senderRole?: Role;
  body: string;
  createdAt: string;
}

export interface OpsTask {
  id: number;
  caseId?: number | null;
  caseNo?: string;
  title: string;
  details?: string | null;
  assigneeId?: number | null;
  assigneeName?: string;
  dueAt?: string | null;
  status: TaskStatus;
  createdBy: number;
  createdAt: string;
}

export interface DashboardStats {
  activeCases: number;
  newEnquiries30d: number;
  inTreatment: number;
  arrivalsNext7d: number;
  conciergeOpen: number;
  commissionDue: number;
  commissionCollected: number;
  conciergeRevenue: number;
  pipeline: { stage: CaseStage; count: number }[];
  byCenter: { centerId: number; centerName: string; cases: number; revenue: number }[];
  byHospital: { hospitalId: number; hospitalName: string; cases: number; gross: number }[];
}

// ---------------------------------------------------------------------------
// Business rules
// ---------------------------------------------------------------------------

/**
 * Hospital coordination fee slab. Tiered on the number of patients referred to
 * the hospital in the current QUARTER (per the Dr. Agarwal's MOU):
 *   1–5 patients → 25%, 6–10 → 30%, 11+ → 35%.
 * Hospitals without exclusivity commitment fall back to a flat 25%.
 */
export function commissionRateForVolume(quarterVolume: number, exclusivity = true): number {
  if (!exclusivity) return 25;
  if (quarterVolume >= 11) return 35;
  if (quarterVolume >= 6) return 30;
  return 25;
}

/** Portion of the commission paid within 7 working days of hospital receiving payment; balance quarterly. */
export const COMMISSION_ADVANCE_PCT = 25;

/** Concierge services are billed to the patient; vendor cost is ~70% of price (≈30% net margin). */
export const DEFAULT_CONCIERGE_COST_RATIO = 0.7;

export function conciergeMargin(price: number, cost: number): { margin: number; marginPct: number } {
  const margin = price - cost;
  return { margin, marginPct: price > 0 ? Math.round((margin / price) * 1000) / 10 : 0 };
}

export function nextStages(stage: CaseStage): CaseStage[] {
  const map: Record<CaseStage, CaseStage[]> = {
    ENQUIRY: ['ASSESSMENT', 'CANCELLED'],
    ASSESSMENT: ['QUOTATION', 'CANCELLED'],
    QUOTATION: ['ACCEPTED', 'ASSESSMENT', 'CANCELLED'],
    ACCEPTED: ['TRAVEL_PLANNED', 'CANCELLED'],
    TRAVEL_PLANNED: ['IN_TREATMENT', 'CANCELLED'],
    IN_TREATMENT: ['DISCHARGED'],
    DISCHARGED: ['FOLLOW_UP', 'CLOSED'],
    FOLLOW_UP: ['CLOSED'],
    CLOSED: [],
    CANCELLED: ['ENQUIRY'],
  };
  return map[stage];
}

export function fmtMoney(amount: number | null | undefined, currency = 'AED'): string {
  if (amount == null) return '—';
  return `${currency} ${Math.round(amount).toLocaleString('en-US')}`;
}
