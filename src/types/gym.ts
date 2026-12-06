export type DbEngine = 'sql' | 'mongo';

export interface ApiResponse<T = unknown> {
  success: boolean;
  engine: DbEngine;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    count?: number;
    executionMs?: number;
  };
}

export interface EngineHealthDTO {
  connected: boolean;
  engine: DbEngine;
  latencyMs: number;
}

export interface MembershipPlanDTO {
  id: string;
  planName: string;
  durationMonths: number;
  monthlyFee: number;
  includesClasses: boolean;
  description?: string;
}

export interface MemberDTO {
  id: string; // person_id
  fullName: string;
  email: string;
  cnic: string;
  dateOfBirth: string; // YYYY-MM-DD
  phones: string[]; // Multi-valued attribute
  planId: string;
  planName?: string;
  joinDate: string; // YYYY-MM-DD
  membershipStatus: 'ACTIVE' | 'EXPIRED' | 'FROZEN';
  lockerNumber?: string | null; // 1:1 relationship
  isAlsoStaff: boolean; // Overlapping (O) + Multiple Inheritance indicator
  employeeDiscountPct?: number | null; // Populated if StaffMember
}

export type StaffRole = 'TRAINER' | 'RECEPTIONIST' | 'FACILITY_MANAGER';

export interface StaffDTO {
  id: string; // person_id
  fullName: string;
  email: string;
  cnic: string;
  dateOfBirth: string;
  phones: string[];
  hireDate: string;
  baseSalary: number;
  staffRole: StaffRole; // Disjoint (d)
  // Subtype-specific optional fields
  specialization?: string | null; // Trainer only
  hourlyRate?: number | null; // Trainer only
  certifications?: Array<{ name: string; issuedYear: number }>; // Trainer multi-valued
  shiftTiming?: 'MORNING' | 'EVENING' | 'NIGHT' | null; // Receptionist only
  deskNumber?: string | null; // Receptionist only
  managedZone?: string | null; // FacilityManager only
  budgetLimit?: number | null; // FacilityManager only
  // Overlapping (O) / Multiple Inheritance
  isAlsoMember: boolean;
  employeeDiscountPct?: number | null;
}

export interface LockerDTO {
  id: string;
  lockerNumber: string;
  zone: 'MENS' | 'WOMENS' | 'VIP';
  monthlyRent: number;
  assignedMemberId: string | null;
  assignedMemberName?: string | null;
}

export interface AttendanceLogDTO {
  id: string;
  memberId: string;
  memberName?: string;
  checkInTime: string; // ISO 8601
  checkOutTime: string | null; // ISO 8601 or null if currently inside
  entryMethod: 'RFID' | 'BIOMETRIC' | 'MANUAL';
}

export interface WorkoutClassDTO {
  id: string;
  className: string;
  category: 'STRENGTH' | 'CARDIO' | 'HIIT' | 'YOGA';
  trainerId: string;
  trainerName?: string;
  scheduleDay: string;
  startTime: string; // HH:mm
  maxCapacity: number;
  enrolledCount?: number;
}

export interface ClassEnrollmentDTO {
  memberId: string;
  memberName?: string;
  classId: string;
  className?: string;
  enrolledAt: string;
  status: 'ENROLLED' | 'COMPLETED' | 'DROPPED';
}

export interface CorporateSponsorDTO {
  id: string;
  companyName: string;
  contactEmail: string;
  contactPhone: string;
  taxId: string;
}

export type PayerType = 'MEMBER' | 'CORPORATE_SPONSOR';

export interface PaymentDTO {
  id: string;
  payerId: string;
  payerType: PayerType; // Union (U)
  payerDisplayName?: string;
  memberId?: string | null;
  sponsorId?: string | null;
  planId: string;
  planName?: string;
  amount: number;
  paymentDate: string; // ISO 8601
  paymentMethod: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'RAAST';
  status: 'PAID' | 'PENDING' | 'REFUNDED';
}

export interface DashboardSummaryDTO {
  totalMembers: number;
  activeMembers: number;
  totalStaff: number;
  checkedInToday: number;
  occupiedLockers: number;
  totalLockers: number;
  totalRevenue: number;
  activeClasses: number;
}

export interface LabQueryResultDTO {
  queryKey: string;
  engine: DbEngine;
  title: string;
  englishPrompt: string;
  rawQuery: string; // Exact SQL or MQL displayed in UI & report
  rows: Record<string, unknown>[];
  executionMs: number;
}

export type AuthRole = 'ADMIN' | 'FACILITY_MANAGER' | 'RECEPTIONIST' | 'TRAINER';

export interface AuthUserDTO {
  accountId: string;
  personId: string;
  username: string;
  fullName: string;
  email: string;
  role: AuthRole;
}

export interface LoginRequestDTO {
  username: string;
  password: string;
  engine?: DbEngine;
}

export interface AuthSessionDTO {
  user: AuthUserDTO;
  token?: string;
}
