import type {
  AttendanceLogDTO,
  AuthUserDTO,
  ClassEnrollmentDTO,
  CorporateSponsorDTO,
  DashboardSummaryDTO,
  EngineHealthDTO,
  GenerateMonthlyFeesResultDTO,
  LockerDTO,
  MemberDTO,
  MembershipPlanDTO,
  PaymentDTO,
  StaffDTO,
  StaffRole,
  WorkoutClassDTO,
} from '@/types/gym';
import type { CreateAttendanceInput } from '@/lib/validators/attendance.schema';
import type {
  CreateClassInput,
  CreateEnrollmentInput,
  UpdateClassInput,
} from '@/lib/validators/class.schema';
import type { CreateLockerInput, UpdateLockerInput } from '@/lib/validators/locker.schema';
import type { CreateMemberInput, UpdateMemberInput } from '@/lib/validators/member.schema';
import type {
  CreatePaymentInput,
  CreateSponsorInput,
  GenerateMonthlyFeesInput,
  UpdatePaymentInput,
  UpdateSponsorInput,
} from '@/lib/validators/payment.schema';
import type { CreatePlanInput, UpdatePlanInput } from '@/lib/validators/plan.schema';
import type { CreateStaffInput, UpdateStaffInput } from '@/lib/validators/staff.schema';

export interface AuthAccountRecord {
  user: AuthUserDTO;
  passwordHash: string;
  isActive: boolean;
}

export interface IAuthRepo {
  findAccountByUsername(username: string): Promise<AuthAccountRecord | null>;
  findAccountById(accountId: string): Promise<AuthAccountRecord | null>;
  checkHealth(): Promise<EngineHealthDTO>;
  getDashboardSummary(): Promise<DashboardSummaryDTO>;
}

export interface IMembersRepo {
  list(filters?: { search?: string; status?: string }): Promise<MemberDTO[]>;
  getById(id: string): Promise<MemberDTO | null>;
  create(input: CreateMemberInput): Promise<MemberDTO>;
  update(id: string, input: UpdateMemberInput): Promise<MemberDTO>;
  delete(id: string): Promise<void>;
}

export interface IStaffRepo {
  list(filters?: { role?: StaffRole | string }): Promise<StaffDTO[]>;
  getById(id: string): Promise<StaffDTO | null>;
  create(input: CreateStaffInput): Promise<StaffDTO>;
  update(id: string, input: UpdateStaffInput): Promise<StaffDTO>;
  delete(id: string): Promise<void>;
}

export interface IPlansRepo {
  list(): Promise<MembershipPlanDTO[]>;
  getById(id: string): Promise<MembershipPlanDTO | null>;
  create(input: CreatePlanInput): Promise<MembershipPlanDTO>;
  update(id: string, input: UpdatePlanInput): Promise<MembershipPlanDTO>;
  delete(id: string): Promise<void>;
}

export interface ILockersRepo {
  list(): Promise<LockerDTO[]>;
  getById(id: string): Promise<LockerDTO | null>;
  create(input: CreateLockerInput): Promise<LockerDTO>;
  update(id: string, input: UpdateLockerInput): Promise<LockerDTO>;
  delete(id: string): Promise<void>;
}

export interface IAttendanceRepo {
  list(filters?: { date?: string; memberId?: string }): Promise<AttendanceLogDTO[]>;
  create(input: CreateAttendanceInput): Promise<AttendanceLogDTO>;
  checkOut(id: string): Promise<AttendanceLogDTO>;
  delete(id: string): Promise<void>;
}

export interface IClassesRepo {
  list(): Promise<WorkoutClassDTO[]>;
  getById(id: string): Promise<WorkoutClassDTO | null>;
  create(input: CreateClassInput): Promise<WorkoutClassDTO>;
  update(id: string, input: UpdateClassInput): Promise<WorkoutClassDTO>;
  delete(id: string): Promise<void>;
  listEnrollments(filters?: {
    classId?: string;
    memberId?: string;
  }): Promise<ClassEnrollmentDTO[]>;
  enrollMember(input: CreateEnrollmentInput): Promise<ClassEnrollmentDTO>;
  dropEnrollment(memberId: string, classId: string): Promise<void>;
}

export interface IPaymentsRepo {
  listSponsors(): Promise<CorporateSponsorDTO[]>;
  getSponsorById(id: string): Promise<CorporateSponsorDTO | null>;
  createSponsor(input: CreateSponsorInput): Promise<CorporateSponsorDTO>;
  updateSponsor(id: string, input: UpdateSponsorInput): Promise<CorporateSponsorDTO>;
  deleteSponsor(id: string): Promise<void>;
  listPayments(filters?: {
    month?: number;
    year?: number;
    status?: string;
  }): Promise<PaymentDTO[]>;
  getPaymentById(id: string): Promise<PaymentDTO | null>;
  createPayment(input: CreatePaymentInput): Promise<PaymentDTO>;
  generateMonthlyFees(input: GenerateMonthlyFeesInput): Promise<GenerateMonthlyFeesResultDTO>;
  updatePayment(id: string, input: UpdatePaymentInput): Promise<PaymentDTO>;
  deletePayment(id: string): Promise<void>;
}

export interface IGymRepositories {
  auth: IAuthRepo;
  members: IMembersRepo;
  staff: IStaffRepo;
  plans: IPlansRepo;
  lockers: ILockersRepo;
  attendance: IAttendanceRepo;
  classes: IClassesRepo;
  payments: IPaymentsRepo;
}
