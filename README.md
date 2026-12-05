# **Gym Management System — Architecture & Team Technical Specification**

CSC371 Database Systems-I Lab Final \| Next.js 16 (TypeScript) \+ PostgreSQL \+ MongoDB

# **1\. Project Overview & Grading Alignment**

This document is the single source of truth for building the Gym Management System for the CSC371 Database Systems-I Lab Final (50 Marks, Instructor: Sadia Maryam). It defines the shared data contracts, folder boundaries, database schemas, API routes, frontend pages, and Git workflow so all three team members — and any AI coding agents assisting them — can build independently on separate branches and merge cleanly with zero integration guesswork.

## **Team Ownership Matrix**

| Member | Primary Role | Branch Name | Owned Directories & Deliverables |
| :---- | :---- | :---- | :---- |
| Adil Farooq | Backend & Dual-DB Lead | feat/backend-dual-db | src/proxy.ts, src/app/api/\*\*, src/db/\*\*, src/repos/\*\*, src/lib/auth.ts, src/lib/validators/\*\*, database/sql/\*\*, database/mongo/\*\* (Part-I schema & CRUD API, Part-Ia, Part-Ib, Part-II, Part-IV, Part-V API, Part-VI, JWT auth API & route protection) |
| Ibrahim | Frontend & UI Lead | feat/frontend-ui | src/app/login/\*\*, src/app/(dashboard)/\*\*, src/components/\*\*, src/context/\*\* (AuthContext & DbModeContext), src/hooks/\*\*, src/lib/api-client.ts, src/mocks/\*\* (Login page, Topbar logout, unified GUI with SQL/MongoDB engine toggle, all CRUD screens, Lab Query Runner UI) |
| Shahzaib | ER/EER Modeling & Report Lead | docs/diagrams-report | docs/\*\* (System description, Base ER diagram, Full EER diagram, BCNF normalization proof, compiled query outputs, viva defense sheet, final submission doc) |

## **Core Architectural Principle: Dual-DB Single Backend**

Both Part-I (SQL CRUD GUI) and Part-V (MongoDB CRUD GUI) are satisfied by a single Next.js 16 full-stack application. Instead of maintaining two apps or disconnecting databases mid-flight, the Next.js backend maintains persistent connection pools to both PostgreSQL and MongoDB simultaneously. A persistent toggle in the dashboard topbar switches the active engine between "sql" and "mongo". Every frontend request targets /api/\[db\]/... (either /api/sql/... or /api/mongo/...). Both database repositories implement the exact same TypeScript interface and return identical DTO shapes, so the frontend remains completely agnostic to the underlying database engine. The two databases stay strictly independent — records inserted in SQL mode do not automatically appear in MongoDB mode, proving live dual-engine CRUD during the viva.

# **2\. Locked Tech Stack & Environment Standards**

All contributors and AI agents must adhere strictly to these versions and libraries. Do not introduce unapproved ORMs, alternate state managers, or conflicting drivers.

* Framework: Next.js 16 (App Router, React 19, TypeScript strict mode)  
* Important Next.js 16 Rule: Dynamic route params and searchParams are async Promises (e.g., const { db, id } \= await params;). Never access params synchronously.  
* Next.js 16 Proxy Rule: Route-level request interception uses `src/proxy.ts` (`export async function proxy(request: NextRequest)`) instead of the deprecated `middleware.ts`.  
* Authentication: JWT-based authentication using `jose` (Web Crypto compatible across `src/proxy.ts` and Route Handlers) \+ `bcryptjs` (`@types/bcryptjs`) for password hashing. Sessions are stored in an `HttpOnly`, `SameSite=Lax` cookie (`gym\_auth\_token`), with optional `Authorization: Bearer <token>` header support on API routes for curl/Postman testing.  
* Styling & UI: Tailwind CSS \+ shadcn/ui components \+ lucide-react icons  
* Validation: Zod (shared request validation schemas)  
* Relational Database (SQL): PostgreSQL 16 running in local Docker (docker-compose.yml), accessed via node-postgres (pg) with parameterized raw SQL queries. Why raw pg instead of an ORM: complete SQL transparency for BCNF constraints, EER checks, Part-Ib queries, and viva code inspection.  
* Non-Relational Database (NoSQL): MongoDB 8 running in local Docker (docker-compose.yml) \+ MongoDB Compass for import/inspection, accessed via the official mongodb Node.js driver with native MQL and aggregation pipelines.  
* Package Manager: pnpm (or npm — pick one on main and lock the lockfile before branching)

## **Required Environment Variables (.env.local)**

* DATABASE\_URL="postgresql://gym\_admin:gym\_pass@localhost:5432/gym\_db"  
* MONGODB\_URI="mongodb://gym\_admin:gym\_pass@localhost:27017/gym\_nosql?authSource=admin"  
* JWT\_SECRET="replace-with-a-32-char-random-secret"  
* JWT\_EXPIRES\_IN="7d"  
* NEXT\_PUBLIC\_USE\_MOCKS="false" (Ibrahim sets this to "true" while working independently before backend merge)

# **3\. Repository Structure & File Ownership Boundaries**

No branch may edit files outside its assigned ownership zone without coordinating a PR into main first.

```
gym-management-system/
├── docker-compose.yml                  [LOCKED - Main] Postgres 16 + MongoDB 8 containers
├── .env.example                        [LOCKED - Main]
├── package.json                        [LOCKED - Main]
├── tsconfig.json                       [LOCKED - Main]
├── database/
│   ├── sql/                            [ADIL - BE]
│   │   ├── 01_schema_bcnf.sql          # DDL tables, PK/FK, EER constraints, triggers
│   │   ├── 02_seed_data.sql            # Part-Ia meaningful sample tuples
│   │   └── 03_lab_queries.sql          # Part-Ib 4 required SQL queries
│   └── mongo/                          [ADIL - BE]
│       ├── gym_constraints_spec.json   # Part-II exact exam-format JSON with constraints
│       ├── 01_init_validators.js       # Native MongoDB $jsonSchema validators & indexes
│       ├── 02_seed_data.json           # Part-IV Compass-importable seed documents
│       └── 03_lab_queries.js           # Part-VI 2 required MQL pipelines
├── docs/                               [SHAHZAIB - DOCS]
│   ├── er-diagram.png                  # Base ER diagram
│   ├── eer-diagram.png                 # Complete EER diagram (U, O, d, MI, participation)
│   ├── bcnf-normalization-proof.md     # Functional dependencies & BCNF verification
│   └── final-lab-report.docx           # Compiled submission report
└── src/
    ├── proxy.ts                        [ADIL - BE] Next.js 16 route guard — redirects unauthenticated users to /login
    ├── types/
    │   └── gym.ts                      [LOCKED - Main] Shared DTOs & API response types
    ├── lib/
    │   ├── db-mode.ts                  [LOCKED - Main] DbEngine = 'sql' | 'mongo' helpers
    │   ├── auth.ts                     [ADIL - BE] jose JWT sign/verify, cookie helpers, requireAuth() guard
    │   ├── validators/                 [ADIL - BE] Zod schemas matching src/types/gym.ts
    │   │   ├── auth.schema.ts
    │   │   ├── member.schema.ts
    │   │   ├── staff.schema.ts
    │   │   ├── plan.schema.ts
    │   │   ├── attendance.schema.ts
    │   │   ├── class.schema.ts
    │   │   ├── locker.schema.ts
    │   │   └── payment.schema.ts
    │   └── api-client.ts               [IBRAHIM - FE] Typed fetch wrapper + mock switch
    ├── db/                             [ADIL - BE]
    │   ├── postgres.ts                 # Singleton pg Pool
    │   └── mongo.ts                    # Singleton MongoClient & Db getter
    ├── repos/                          [ADIL - BE]
    │   ├── types.ts                    # IGymRepository unified interface
    │   ├── factory.ts                  # getRepositories(engine: 'sql' | 'mongo')
    │   ├── sql/                        # PostgreSQL repository implementations
    │   │   ├── auth.sql.repo.ts
    │   │   ├── members.sql.repo.ts
    │   │   ├── staff.sql.repo.ts
    │   │   ├── plans.sql.repo.ts
    │   │   ├── attendance.sql.repo.ts
    │   │   ├── classes.sql.repo.ts
    │   │   ├── lockers.sql.repo.ts
    │   │   ├── payments.sql.repo.ts
    │   │   └── queries.sql.repo.ts
    │   └── mongo/                      # MongoDB repository implementations
    │       ├── auth.mongo.repo.ts
    │       ├── members.mongo.repo.ts
    │       ├── staff.mongo.repo.ts
    │       ├── plans.mongo.repo.ts
    │       ├── attendance.mongo.repo.ts
    │       ├── classes.mongo.repo.ts
    │       ├── lockers.mongo.repo.ts
    │       ├── payments.mongo.repo.ts
    │       └── queries.mongo.repo.ts
    ├── context/                        [IBRAHIM - FE]
    │   ├── AuthContext.tsx             # Global JWT session state, login/logout helpers
    │   └── DbModeContext.tsx           # Global SQL/Mongo toggle state + localStorage
    ├── hooks/                          [IBRAHIM - FE]
    │   └── useGymData.ts               # Re-fetches automatically when dbMode changes
    ├── mocks/                          [IBRAHIM - FE]
    │   └── mockApi.ts                  # Deterministic mock data for pre-merge FE dev
    ├── components/                     [IBRAHIM - FE]
    │   ├── layout/
    │   │   ├── Sidebar.tsx
    │   │   ├── Topbar.tsx
    │   │   └── DbEngineToggle.tsx      # Persistent SQL <-> MongoDB switcher + status pill
    │   ├── shared/
    │   │   ├── DataTable.tsx
    │   │   ├── ConfirmDeleteModal.tsx
    │   │   ├── StatusBadge.tsx
    │   │   └── FormModal.tsx
    │   └── modules/                    # Feature-specific forms & drawers
    │       ├── MemberForm.tsx
    │       ├── StaffForm.tsx
    │       ├── AttendanceCheckInBar.tsx
    │       ├── ClassEnrollmentDrawer.tsx
    │       ├── LockerGrid.tsx
    │       ├── PaymentForm.tsx
    │       └── QueryResultCard.tsx
    └── app/
        ├── layout.tsx                  [IBRAHIM - FE] Wraps app in AuthProvider & DbModeProvider
        ├── login/                      [IBRAHIM - FE]
        │   └── page.tsx                # Public JWT Login page (outside dashboard shell)
        ├── (dashboard)/                [IBRAHIM - FE]
        │   ├── layout.tsx              # Protected Sidebar + Topbar shell
        │   ├── page.tsx                # Dashboard KPIs & Overview
        │   ├── members/page.tsx
        │   ├── staff/page.tsx
        │   ├── attendance/page.tsx
        │   ├── classes/page.tsx
        │   ├── plans-lockers/page.tsx
        │   ├── payments/page.tsx
        │   └── lab-queries/page.tsx
        └── api/                        [ADIL - BE]
            ├── auth/                   # JWT authentication endpoints
            │   ├── login/route.ts      # POST: verify credentials, sign JWT, set HttpOnly cookie
            │   ├── logout/route.ts     # POST: clear gym_auth_token cookie
            │   └── me/route.ts         # GET: verify JWT & return current AuthUserDTO
            └── [db]/                   # Protected dynamic segment validated as 'sql' | 'mongo'
                ├── health/route.ts
                ├── dashboard/route.ts
                ├── members/route.ts
                ├── members/[id]/route.ts
                ├── staff/route.ts
                ├── staff/[id]/route.ts
                ├── plans/route.ts
                ├── plans/[id]/route.ts
                ├── attendance/route.ts
                ├── attendance/[id]/route.ts
                ├── classes/route.ts
                ├── classes/[id]/route.ts
                ├── enrollments/route.ts
                ├── lockers/route.ts
                ├── lockers/[id]/route.ts
                ├── sponsors/route.ts
                ├── sponsors/[id]/route.ts
                ├── payments/route.ts
                ├── payments/[id]/route.ts
                └── queries/[queryKey]/route.ts
```

# **4\. Domain Model & Complete EER Constraint Matrix (Source of Truth for All 3 Members)**

Every single EER requirement from Part-I of the CSC371 rubric is mapped cleanly below with zero logical contradictions (specifically ensuring Disjointness and Multiple Inheritance do not conflict in Elmasri & Navathe notation). Shahzaib must draw these exact entities and constraints; Adil must enforce them in PostgreSQL DDL and MongoDB validators; Ibrahim must expose them cleanly in UI forms.

| Rubric Constraint | Gym Entity Mapping | Exact Enforcement Logic (SQL & Viva Justification) |
| :---- | :---- | :---- |
| Superclass / Subclass | Person \-\> Member, Staff | Shared base attributes (full\_name, email, cnic, date\_of\_birth) live in persons to eliminate duplication. |
| Overlapping (O) | Person \-\> {Member, Staff} (Total Participation) | A staff employee can also hold a gym membership. Both members and staff reference persons(person\_id) as their PK/FK. |
| Disjoint (d) | Staff \-\> {Trainer, Receptionist, FacilityManager} (Total Participation) | Every staff member holds exactly one payroll role. Enforced via staff.staff\_role ENUM ('TRAINER', 'RECEPTIONIST', 'FACILITY\_MANAGER') \+ composite FK (person\_id, staff\_role) or CHECK/trigger so a staff member cannot appear in two subtype tables. |
| Multiple Inheritance | StaffMember inherits from BOTH Staff and Member | Because Person \-\> {Member, Staff} is Overlapping (O), a person can legally be both. staff\_members has PK person\_id with TWO foreign keys: FK \-\> staff(person\_id) AND FK \-\> members(person\_id), storing employee wellness perk fields (employee\_discount\_pct, approved\_by\_manager\_id). |
| Union / Category (U) | Payer \= Union of Member and CorporateSponsor | A gym invoice can be paid by an individual Member OR a CorporateSponsor funding employee memberships. Enforced via payers table with payer\_type ('MEMBER' \| 'CORPORATE\_SPONSOR'), nullable member\_id FK, nullable sponsor\_id FK, and CHECK ((member\_id IS NOT NULL AND sponsor\_id IS NULL AND payer\_type='MEMBER') OR (sponsor\_id IS NOT NULL AND member\_id IS NULL AND payer\_type='CORPORATE\_SPONSOR')). |
| 1-to-1 (1:1) | Member \<-\> Locker; Staff \<-\> UserAccount | lockers.assigned\_member\_id has a UNIQUE foreign key to members(person\_id) (one member gets at most one locker). user\_accounts.person\_id has a UNIQUE NOT NULL FK to staff(person\_id) so staff login credentials remain cleanly normalized in BCNF without cluttering persons. |
| 1-to-Many (1:M) | MembershipPlan \-\> Member; Member \-\> AttendanceLog; Payer \-\> Payment; Trainer \-\> WorkoutClass | Standard foreign key on the Many side referencing the One side PK. |
| Many-to-Many (M:N) | Member \<-\> WorkoutClass (via ClassEnrollment) | Junction table class\_enrollments with composite PK (member\_id, class\_id) plus enrolled\_at and status. |
| Total Participation | AttendanceLog in Logs (with Member); Payment in Pays (with Payer); Member in SubscribesTo (with MembershipPlan) | Enforced via NOT NULL foreign keys on the participating entity (e.g., attendance\_logs.member\_id NOT NULL, members.plan\_id NOT NULL, payments.payer\_id NOT NULL). |
| Partial Participation | Member in AssignedTo (Locker); MembershipPlan in SubscribesTo (Member); CorporateSponsor in Pays | Nullable FK or optional referencing rows (a member does not have to rent a locker; a newly created plan can temporarily have 0 members). |
| Multi-Valued Attributes | Person.phone\_numbers; Trainer.certifications | Decomposed into separate 1NF/BCNF tables: person\_phones(person\_id, phone\_number) and trainer\_certifications(trainer\_id, certification\_name, issued\_year). |

# **5\. Shared Data Contracts (LOCKED on main Before Branching)**

Before Ibrahim or Adil starts coding on their branch, commit src/types/gym.ts to main. Every API response and every frontend form must obey these exact field names and types. All IDs crossing the HTTP boundary are normalized to string (PostgreSQL integer/UUID IDs are stringified; MongoDB ObjectId is converted to hex string \_id.toString() and renamed to id).s  
// src/types/gym.ts

export type DbEngine \= 'sql' \| 'mongo';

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

export interface MembershipPlanDTO {  
id: string;  
planName: string;  
durationMonths: number;  
monthlyFee: number;  
includesClasses: boolean;  
description?: string;  
}

export interface MemberDTO {  
id: string; // person\_id  
fullName: string;  
email: string;  
cnic: string;  
dateOfBirth: string; // YYYY-MM-DD  
phones: string\[\]; // Multi-valued attribute  
planId: string;  
planName?: string;  
joinDate: string; // YYYY-MM-DD  
membershipStatus: 'ACTIVE' \| 'EXPIRED' \| 'FROZEN';  
lockerNumber?: string \| null; // 1:1 relationship  
isAlsoStaff: boolean; // Overlapping (O) \+ Multiple Inheritance indicator  
employeeDiscountPct?: number \| null; // Populated if StaffMember  
}

export type StaffRole \= 'TRAINER' \| 'RECEPTIONIST' \| 'FACILITY\_MANAGER';

export interface StaffDTO {  
id: string; // person\_id  
fullName: string;  
email: string;  
cnic: string;  
dateOfBirth: string;  
phones: string\[\];  
hireDate: string;  
baseSalary: number;  
staffRole: StaffRole; // Disjoint (d)  
// Subtype-specific optional fields  
specialization?: string \| null; // Trainer only  
hourlyRate?: number \| null; // Trainer only  
certifications?: Array\<{ name: string; issuedYear: number }\>; // Trainer multi-valued  
shiftTiming?: 'MORNING' \| 'EVENING' \| 'NIGHT' \| null; // Receptionist only  
deskNumber?: string \| null; // Receptionist only  
managedZone?: string \| null; // FacilityManager only  
budgetLimit?: number \| null; // FacilityManager only  
// Overlapping (O) / Multiple Inheritance  
isAlsoMember: boolean;  
employeeDiscountPct?: number \| null;  
}

export interface LockerDTO {  
id: string;  
lockerNumber: string;  
zone: 'MENS' \| 'WOMENS' \| 'VIP';  
monthlyRent: number;  
assignedMemberId: string \| null;  
assignedMemberName?: string \| null;  
}

export interface AttendanceLogDTO {  
id: string;  
memberId: string;  
memberName?: string;  
checkInTime: string; // ISO 8601  
checkOutTime: string \| null; // ISO 8601 or null if currently inside  
entryMethod: 'RFID' \| 'BIOMETRIC' \| 'MANUAL';  
}

export interface WorkoutClassDTO {  
id: string;  
className: string;  
category: 'STRENGTH' \| 'CARDIO' \| 'HIIT' \| 'YOGA';  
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
status: 'ENROLLED' \| 'COMPLETED' \| 'DROPPED';  
}

export interface CorporateSponsorDTO {  
id: string;  
companyName: string;  
contactEmail: string;  
contactPhone: string;  
taxId: string;  
}

export type PayerType \= 'MEMBER' \| 'CORPORATE\_SPONSOR';

export interface PaymentDTO {  
id: string;  
payerId: string;  
payerType: PayerType; // Union (U)  
payerDisplayName?: string;  
memberId?: string \| null;  
sponsorId?: string \| null;  
planId: string;  
planName?: string;  
amount: number;  
paymentDate: string; // ISO 8601  
paymentMethod: 'CASH' \| 'CARD' \| 'BANK\_TRANSFER' \| 'RAAST';  
status: 'PAID' \| 'PENDING' \| 'REFUNDED';  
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
rows: Record\<string, unknown\>\[\];  
executionMs: number;  
}

export type AuthRole \= 'ADMIN' \| 'FACILITY\_MANAGER' \| 'RECEPTIONIST' \| 'TRAINER';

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

```

## 6. Backend & Dual-DB Specification (Adil Farooq — Branch: feat/backend-dual-db)

### 6.1 PostgreSQL Relational Schema (BCNF — database/sql/01_schema_bcnf.sql)

All 18 tables below satisfy BCNF (every non-trivial functional dependency X -> Y has X as a superkey; zero partial or transitive dependencies):

1. persons (person_id SERIAL PK, full_name VARCHAR(120) NOT NULL, email VARCHAR(150) UNIQUE NOT NULL, cnic VARCHAR(15) UNIQUE NOT NULL, date_of_birth DATE NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW())
2. person_phones (person_id INT FK -> persons ON DELETE CASCADE, phone_number VARCHAR(20), PRIMARY KEY (person_id, phone_number)) — Multi-valued attribute
3. membership_plans (plan_id SERIAL PK, plan_name VARCHAR(80) UNIQUE NOT NULL, duration_months INT CHECK (duration_months > 0), monthly_fee NUMERIC(10,2) CHECK (monthly_fee >= 0), includes_classes BOOLEAN NOT NULL DEFAULT FALSE, description TEXT)
4. members (person_id INT PK FK -> persons ON DELETE CASCADE, plan_id INT NOT NULL FK -> membership_plans, join_date DATE NOT NULL DEFAULT CURRENT_DATE, membership_status VARCHAR(15) NOT NULL CHECK (membership_status IN ('ACTIVE','EXPIRED','FROZEN')))
5. staff (person_id INT PK FK -> persons ON DELETE CASCADE, hire_date DATE NOT NULL, base_salary NUMERIC(10,2) NOT NULL CHECK (base_salary > 0), staff_role VARCHAR(20) NOT NULL CHECK (staff_role IN ('TRAINER','RECEPTIONIST','FACILITY_MANAGER')), UNIQUE (person_id, staff_role))
6. trainers (person_id INT PK, staff_role VARCHAR(20) NOT NULL DEFAULT 'TRAINER' CHECK (staff_role = 'TRAINER'), specialization VARCHAR(80) NOT NULL, hourly_rate NUMERIC(10,2) CHECK (hourly_rate >= 0), FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE) — Disjoint (d) mathematically enforced at DB level via composite FK!
7. trainer_certifications (trainer_id INT FK -> trainers(person_id) ON DELETE CASCADE, certification_name VARCHAR(100) NOT NULL, issued_year INT CHECK (issued_year BETWEEN 1990 AND 2030), PRIMARY KEY (trainer_id, certification_name)) — Multi-valued attribute
8. receptionists (person_id INT PK, staff_role VARCHAR(20) NOT NULL DEFAULT 'RECEPTIONIST' CHECK (staff_role = 'RECEPTIONIST'), shift_timing VARCHAR(15) NOT NULL CHECK (shift_timing IN ('MORNING','EVENING','NIGHT')), desk_number VARCHAR(10) NOT NULL, FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE) — Disjoint (d) enforced!
9. facility_managers (person_id INT PK, staff_role VARCHAR(20) NOT NULL DEFAULT 'FACILITY_MANAGER' CHECK (staff_role = 'FACILITY_MANAGER'), managed_zone VARCHAR(60) NOT NULL, budget_limit NUMERIC(12,2) CHECK (budget_limit >= 0), FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE) — Disjoint (d) enforced!
10. staff_members (person_id INT PK, employee_discount_pct INT NOT NULL CHECK (employee_discount_pct BETWEEN 0 AND 100), approved_by_manager_id INT FK -> facility_managers(person_id) ON DELETE SET NULL, FOREIGN KEY (person_id) REFERENCES staff(person_id) ON DELETE CASCADE, FOREIGN KEY (person_id) REFERENCES members(person_id) ON DELETE CASCADE) — Multiple Inheritance enforced via dual PK-FKs!
11. lockers (locker_id SERIAL PK, locker_number VARCHAR(15) UNIQUE NOT NULL, zone VARCHAR(15) NOT NULL CHECK (zone IN ('MENS','WOMENS','VIP')), monthly_rent NUMERIC(8,2) CHECK (monthly_rent >= 0), assigned_member_id INT UNIQUE FK -> members(person_id) ON DELETE SET NULL) — 1:1 with Partial participation on both sides!
12. attendance_logs (log_id SERIAL PK, member_id INT NOT NULL FK -> members(person_id) ON DELETE CASCADE, check_in_time TIMESTAMPTZ NOT NULL DEFAULT NOW(), check_out_time TIMESTAMPTZ, entry_method VARCHAR(15) NOT NULL CHECK (entry_method IN ('RFID','BIOMETRIC','MANUAL')), CHECK (check_out_time IS NULL OR check_out_time >= check_in_time))
13. workout_classes (class_id SERIAL PK, class_name VARCHAR(100) NOT NULL, category VARCHAR(20) NOT NULL CHECK (category IN ('STRENGTH','CARDIO','HIIT','YOGA')), trainer_id INT NOT NULL FK -> trainers(person_id), schedule_day VARCHAR(15) NOT NULL, start_time TIME NOT NULL, max_capacity INT NOT NULL CHECK (max_capacity > 0))
14. class_enrollments (member_id INT FK -> members(person_id) ON DELETE CASCADE, class_id INT FK -> workout_classes(class_id) ON DELETE CASCADE, enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), status VARCHAR(15) NOT NULL CHECK (status IN ('ENROLLED','COMPLETED','DROPPED')), PRIMARY KEY (member_id, class_id)) — M:N relationship
15. corporate_sponsors (sponsor_id SERIAL PK, company_name VARCHAR(120) UNIQUE NOT NULL, contact_email VARCHAR(150) NOT NULL, contact_phone VARCHAR(20) NOT NULL, tax_id VARCHAR(30) UNIQUE NOT NULL)
16. payers (payer_id SERIAL PK, payer_type VARCHAR(25) NOT NULL CHECK (payer_type IN ('MEMBER','CORPORATE_SPONSOR')), member_id INT UNIQUE FK -> members(person_id) ON DELETE CASCADE, sponsor_id INT UNIQUE FK -> corporate_sponsors(sponsor_id) ON DELETE CASCADE, CHECK ((payer_type = 'MEMBER' AND member_id IS NOT NULL AND sponsor_id IS NULL) OR (payer_type = 'CORPORATE_SPONSOR' AND sponsor_id IS NOT NULL AND member_id IS NULL))) — Union (U) enforced with exclusive-arc CHECK constraint!
17. payments (payment_id SERIAL PK, payer_id INT NOT NULL FK -> payers(payer_id), plan_id INT NOT NULL FK -> membership_plans(plan_id), amount NUMERIC(10,2) NOT NULL CHECK (amount > 0), payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(), payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('CASH','CARD','BANK_TRANSFER','RAAST')), status VARCHAR(15) NOT NULL CHECK (status IN ('PAID','PENDING','REFUNDED')))
18. user_accounts (account_id SERIAL PK, person_id INT UNIQUE NOT NULL FK -> staff(person_id) ON DELETE CASCADE, username VARCHAR(80) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL, role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN','FACILITY_MANAGER','RECEPTIONIST','TRAINER')), is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT NOW()) — 1:1 with Staff for JWT authentication

Why the composite FK pattern on trainers/receptionists/facility_managers is a viva highlight: Because staff has UNIQUE(person_id, staff_role) and trainers locks staff_role = 'TRAINER', PostgreSQL physically makes it impossible for the same staff member to exist in both trainers and receptionists without writing complex triggers.

### 6.2 MongoDB Non-Relational Schema (Part-II, IV, V, VI)

Relational tables are converted into 9 clean collections that combine NoSQL embedding (phones, certifications, subtype fields) with cross-collection referencing (plans, enrollments, classes, payments) so Part-VI multi-collection joins and aggregation pipelines work naturally:

* persons: Stores shared person attributes, embedded phones[], optional member_profile { plan_id, join_date, membership_status }, optional staff_profile { hire_date, base_salary, staff_role, subtype_details, certifications[] }, and optional staff_member_perk { employee_discount_pct, approved_by_manager_id }. Unique indexes on email and cnic.
* membership_plans: Plan definitions referenced by persons.member_profile.plan_id and payments.plan_id.
* lockers: Locker inventory with sparse unique index on assigned_member_id (enforces 1:1).
* attendance_logs: Check-in/check-out records referencing member_id (ObjectId of persons doc).
* workout_classes: Classes referencing trainer_id (ObjectId of persons doc).
* class_enrollments: M:N documents referencing member_id and class_id with compound unique index on { member_id: 1, class_id: 1 }.
* corporate_sponsors: Sponsor organizations with unique index on tax_id.
* payments: Payment documents storing payer_type ('MEMBER' | 'CORPORATE_SPONSOR'), payer_ref_id (ObjectId referencing either persons or corporate_sponsors), plan_id, amount, payment_date, payment_method, status.
* user_accounts: Staff login documents referencing person_id (ObjectId of persons doc) with unique indexes on username and person_id, storing password_hash, role, and is_active (validated via $jsonSchema in 01_init_validators.js and documented in gym_constraints_spec.json).

Part-II Constraint Deliverables:

1. database/mongo/gym_constraints_spec.json: Structured strictly in the exam paper's example format showing each collection and field with { "type": "...", "constraints": { "required": true, "unique": true, "minValue": ..., "maxLength": ..., "enum": [...] } } for the written report and Compass JSON demo.
2. database/mongo/01_init_validators.js: Native MongoDB db.createCollection(..., { validator: { $jsonSchema: ... } }) script enforcing BSON types, required fields, minimum/maximum ranges, string maxLength, and enum values directly inside MongoDB Compass.

### 6.3 Complete REST API Contract (/api/auth/* & /api/[db]/...)

All `/api/[db]/*` endpoints (except `/api/[db]/health`) must call `requireAuth(request)` from `src/lib/auth.ts` to verify the JWT from the `gym_auth_token` cookie or `Authorization: Bearer <token>` header, returning `401 Unauthorized` if missing or invalid. Every `/api/[db]/*` route validates `params.db` against `('sql' | 'mongo')`, returns `400` if invalid, calls `getRepositories(db)`, validates request bodies with Zod, and wraps output in `ApiResponse<T>`.

| Endpoint | Methods | Purpose | Request / Query Contract |
| :--- | :--- | :--- | :--- |
| /api/auth/login | POST | Verify staff credentials, sign HS256 JWT, set `gym_auth_token` HttpOnly cookie | POST: `{ username, password, engine? }` -> returns `AuthSessionDTO` |
| /api/auth/logout | POST | Clear `gym_auth_token` HttpOnly cookie | No body -> returns `{ loggedOut: true }` |
| /api/auth/me | GET | Verify current JWT & return authenticated user profile | Requires `gym_auth_token` cookie or `Bearer` token -> returns `AuthUserDTO` |
| /api/[db]/health | GET | Check DB ping & engine status (public) | Returns { connected: boolean, engine, latencyMs } |
| /api/[db]/dashboard | GET | Aggregate KPI cards | Returns DashboardSummaryDTO |
| /api/[db]/members | GET, POST | List all members (?search=&status=); Create member (creates person + phones + member + payer atomically in SQL transaction) | POST body: fullName, email, cnic, dateOfBirth, phones[], planId, membershipStatus, lockerId? |
| /api/[db]/members/[id] | GET, PATCH, DELETE | Fetch single member; Update profile/plan/status/phones; Delete member (cascades cleanly) | PATCH accepts partial Member payload |
| /api/[db]/staff | GET, POST | List staff (?role=); Create staff (creates person + phones + staff + disjoint subtype row + optional staff_member perk if isAlsoMember=true) | POST body includes staffRole + role-specific fields + certifications[] |
| /api/[db]/staff/[id] | GET, PATCH, DELETE | Fetch, update, or delete staff member | Disallows invalid cross-role mutation without clean subtype switch |
| /api/[db]/plans | GET, POST | List or create membership plans | POST: planName, durationMonths, monthlyFee, includesClasses |
| /api/[db]/plans/[id] | PATCH, DELETE | Edit or remove plan (blocks delete with 409 if active members reference it) | Returns clean 409 conflict error message |
| /api/[db]/lockers | GET, POST | List all lockers with assigned member name; Create locker | POST: lockerNumber, zone, monthlyRent |
| /api/[db]/lockers/[id] | PATCH, DELETE | Assign/unassign member (enforces 1:1 unique check, returns 409 if member already owns a locker) or delete locker | PATCH: { assignedMemberId: string \| null } |
| /api/[db]/attendance | GET, POST | List check-in logs (?date=&memberId=); Record new check-in | POST: { memberId, entryMethod } |
| /api/[db]/attendance/[id] | PATCH, DELETE | Stamp check_out_time on active session; Delete log | PATCH: { action: 'CHECK_OUT' } |
| /api/[db]/classes | GET, POST | List classes with trainer name & enrolled count; Create class | POST: className, category, trainerId, scheduleDay, startTime, maxCapacity |
| /api/[db]/classes/[id] | PATCH, DELETE | Update class capacity/schedule; Delete class | Standard partial update |
| /api/[db]/enrollments | GET, POST, DELETE | List enrollments (?classId=&memberId=); Enroll member (checks maxCapacity & duplicate); Drop enrollment | POST: { memberId, classId }; DELETE: ?memberId=...&classId=... |
| /api/[db]/sponsors | GET, POST | List or create corporate sponsors (also creates matching Union payers row in SQL) | POST: companyName, contactEmail, contactPhone, taxId |
| /api/[db]/sponsors/[id] | PATCH, DELETE | Update or delete sponsor | Standard CRUD |
| /api/[db]/payments | GET, POST | List payments with resolved payer display name; Record payment from Member OR CorporateSponsor | POST: { payerType, payerEntityId, planId, amount, paymentMethod, status } |
| /api/[db]/payments/[id] | PATCH, DELETE | Update payment status (PAID/REFUNDED) or delete record | Standard CRUD |
| /api/[db]/queries/[queryKey] | GET | Run live required Lab Final queries (Part-Ib for SQL, Part-VI for Mongo) | Returns LabQueryResultDTO (English prompt + exact SQL/MQL + live rows) |

### 6.4 Mandatory Lab Queries (Part-Ib SQL & Part-VI MQL)

Adil implements these exact 6 query keys inside queries.sql.repo.ts and queries.mongo.repo.ts, plus saves them in database/sql/03_lab_queries.sql and database/mongo/03_lab_queries.js for Shahzaib's report:

#### SQL Queries (Part-Ib — active when engine = 'sql')

1. sql_join_3_tables (Join >= 3 tables): "Retrieve all active members currently enrolled in workout classes, displaying member full name, membership plan name, workout class name, schedule day, and assigned trainer name." (Joins persons -> members -> membership_plans -> class_enrollments -> workout_classes -> trainers -> persons).
2. sql_join_group_agg (Join + GROUP BY + Aggregation): "Calculate the total revenue collected, average payment amount, and number of paid invoices for each membership plan, sorted by highest total revenue." (Joins membership_plans -> payments, filters status = 'PAID', groups by plan_name, aggregates SUM, AVG, COUNT).
3. sql_subquery (Subquery): "Find all active members whose total paid amount is strictly greater than the average payment amount across all paid transactions." (Correlated or scalar subquery inside HAVING/WHERE).
4. sql_set_operator (Set Operator): "List the person_id, full_name, and email of all individuals who are BOTH Gym Staff and Gym Members (proving Overlapping O & Multiple Inheritance)." Uses INTERSECT between members and staff (or UNION listing all Payers from members and corporate_sponsors).

#### MongoDB MQL Queries (Part-VI — active when engine = 'mongo')

1. mongo_join_3_collections (Join >= 3 collections): "Retrieve all class enrollments along with the enrolled member's full name, the workout class name and category, and the assigned trainer's name." Uses aggregate() with chained $lookup stages across class_enrollments -> persons (member) -> workout_classes -> persons (trainer) + $unwind + $project.
2. mongo_multi_stage_agg (Multi-stage aggregation pipeline across collections): "Compute total collected revenue, transaction count, and average ticket size grouped by Membership Plan and Payer Type (Member vs. Corporate Sponsor) for all PAID payments, sorted by revenue descending." Pipeline stages: $match (status: 'PAID') -> $lookup (membership_plans) -> $unwind -> $group (by planName & payerType with $sum, $avg) -> $project (round amounts) -> $sort.

### 6.5 JWT Authentication & Route Protection (`src/lib/auth.ts` & `src/proxy.ts`)

* **Token Signing & Hashing**: `src/lib/auth.ts` signs HS256 JWTs using `jose` and `process.env.JWT_SECRET` (payload claims: `sub` = `accountId`, `personId`, `username`, `fullName`, `email`, `role`) with expiry `JWT_EXPIRES_IN` (default `"7d"`). Passwords are verified against `password_hash` via `bcryptjs`.
* **Cookie & Bearer Transport**: `/api/auth/login` sets an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie named `gym_auth_token` (`Secure` in production) and also returns `{ user, token }` so Swagger/curl/Postman clients can pass `Authorization: Bearer <token>`.
* **Next.js 16 Route Guard (`src/proxy.ts`)**: Runs an optimistic JWT signature/expiry check using `jose` (`jwtVerify`). Unauthenticated visitors hitting any protected dashboard route (`/`, `/members`, `/staff`, `/attendance`, `/classes`, `/plans-lockers`, `/payments`, `/lab-queries`) are redirected to `/login`; already-authenticated visitors hitting `/login` are redirected to `/`. Public paths (`/login`, `/api/auth/*`, `/api/*/health`, static assets) pass through. Full verification still runs inside every protected Route Handler via `requireAuth(request)`.
* **Dual-DB Seeded Login**: Both `database/sql/02_seed_data.sql` and `database/mongo/02_seed_data.json` seed a default admin staff account (`admin` / `Admin@123`, bcrypt-hashed) so login works out of the box against either engine. Because the JWT is stateless, toggling between PostgreSQL and MongoDB in the dashboard topbar preserves the active session without re-logging in.

## 7. Frontend Specification (Ibrahim — Branch: feat/frontend-ui)

### 7.1 Global Database Engine Toggle (Core UX Feature)

* Create src/context/DbModeContext.tsx exposing { dbMode: 'sql' | 'mongo', setDbMode, toggleDbMode, engineHealth }.
* Persist dbMode in localStorage under key "gym_db_engine" (default: "sql").
* Render DbEngineToggle.tsx permanently inside Topbar.tsx so it is visible on every single page.
* Visual clarity for viva demo:
  * SQL Mode displays an unmistakable blue badge: "Engine: PostgreSQL (SQL)".
  * MongoDB Mode displays a green badge: "Engine: MongoDB (NoSQL)".
* Whenever dbMode changes, useGymData automatically triggers a fresh fetch against the newly selected engine (/api/sql/... or /api/mongo/...) and shows a subtle toast notification ("Switched active database to MongoDB").

### 7.2 Page Hierarchy & Functional Requirements

Ibrahim builds 1 public Login page (`src/app/login/page.tsx`) + 8 protected dashboard pages inside `src/app/(dashboard)/`. `Topbar.tsx` displays the authenticated user's name/role badge and a **Logout** button next to `DbEngineToggle.tsx`:

| Route | Page Title | Key UI Components & User Actions |
| :--- | :--- | :--- |
| /login | Staff Sign In | Public JWT Login page (outside `(dashboard)` layout). Username & password form with active DB engine selector (`sql` / `mongo`), validation errors, and redirect to `/` on success. |
| / | Dashboard Overview | 4 KPI Stat Cards (Active Members, Today's Check-Ins, Occupied Lockers, Collected Revenue), Active DB Health Card (shows engine + query latency), Quick Action buttons (New Member, Quick Check-In, Record Payment). |
| /members | Members Directory | Search bar, Status filter (ACTIVE/EXPIRED/FROZEN), DataTable showing Name, Email, Phones, Plan, Locker, Status, and an "Employee Perk" badge when isAlsoStaff=true. "Add Member" modal (dynamic multi-phone input list, plan dropdown, optional locker selector), Edit modal, Delete confirmation. |
| /staff | Staff & Trainers | Role filter tabs (All, Trainers, Receptionists, Facility Managers). DataTable showing Name, Role badge, Salary, Subtype info (Certifications/Shift/Zone), and "Also Member" badge. "Add Staff" modal dynamically switches extra fields based on chosen Disjoint role (Trainer -> specialization, hourly rate, multi-input certifications; Receptionist -> shift, desk; Manager -> zone, budget) plus optional checkbox "Enroll as StaffMember (Multiple Inheritance)" with discount % input. |
| /attendance | Attendance & Check-In | Top Quick Check-In Bar (select Member + Entry Method: RFID/Biometric/Manual -> "Check In" button). Active Inside Gym table with one-click "Check Out" button. Full Check-In History table with date filter and delete option. |
| /classes | Workout Classes & Enrollments | Cards or table of Workout Classes (Name, Category, Trainer, Day/Time, Capacity progress bar e.g. 12/20). Create/Edit/Delete Class modal. "Manage Enrollments" slide-over drawer allowing Ibrahim's UI to enroll/drop members (M:N) with live capacity check. |
| /plans-lockers | Membership Plans & Lockers | Split two-tab view: Tab 1 (Plans CRUD table + Add/Edit/Delete modal). Tab 2 (Visual 1:1 Locker Grid color-coded Occupied vs. Available; clicking any locker opens a quick modal to assign an unassigned member or release the locker). |
| /payments | Payments & Corporate Sponsors | Split two-tab view: Tab 1 (Payments Ledger with Union Payer badge: Member vs. Corporate Sponsor + "Record Payment" modal with radio toggle switching Payer dropdown between Members and Corporate Sponsors). Tab 2 (Corporate Sponsors CRUD table). |
| /lab-queries | Lab Final Query Console | Automatically displays the 4 Part-Ib SQL queries when in SQL mode, or the 2 Part-VI MQL pipelines when in MongoDB mode. Each card shows: English Problem Statement, collapsible syntax-highlighted SQL/MQL code, "Execute Live" button, execution time badge, and a dynamic Result Table ready for viva demonstration and report screenshots. |

### 7.3 Independent Frontend Development (Mock Adapter)

To avoid blocking Ibrahim while Adil builds the databases and routes:

* `src/context/AuthContext.tsx` bootstraps session state via `GET /api/auth/me` and exposes `login()`, `logout()`, and `user`, sending `credentials: 'include'` through `src/lib/api-client.ts` and redirecting to `/login` whenever an API call returns `401`.
* `src/lib/api-client.ts` checks `process.env.NEXT_PUBLIC_USE_MOCKS === 'true'`.
* When true, requests (including `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`) resolve against `src/mocks/mockApi.ts` (in-memory arrays seeded separately for `'sql'` and `'mongo'` keys so Ibrahim can even test the toggle switching between two separate datasets!).
* Every mock response must wrap data in the exact `ApiResponse<T>` envelope and conform strictly to `src/types/gym.ts`.
* Never hardcode `fetch('/api/sql/...')` inside any page or component; always route through `apiClient(dbMode, '/members', options)`.

## 8. ER/EER Diagrams & Final Report Specification (Shahzaib — Branch: docs/diagrams-report)

Shahzaib owns the visual modeling and final Word/PDF submission document. Every entity name and constraint must match Sections 4 and 6 word-for-word so there is zero mismatch between diagrams and live code during the viva.

1. Base ER Diagram (docs/er-diagram.png):
   * Show core entities (Person, MembershipPlan, Locker, AttendanceLog, WorkoutClass, CorporateSponsor, Payment, UserAccount), primary keys underlined, multi-valued attributes in double ovals (phone_numbers, certifications), cardinalities (1:1 including Staff <-> UserAccount, 1:M, M:N), and single vs. double participation lines (Partial vs. Total).
2. Complete EER Diagram (docs/eer-diagram.png):
   * Extend the ER diagram using standard Elmasri & Navathe EER notation:
     * Person -> Member, Staff with circle "o" (Overlapping) and double line from Person (Total participation).
     * Staff -> Trainer, Receptionist, FacilityManager with circle "d" (Disjoint) and double line from Staff (Total participation).
     * StaffMember subclass with subset lines coming from BOTH Staff and Member (Multiple Inheritance).
     * Payer category with circle "U" (Union) connecting Member and CorporateSponsor, with Payment in Total participation (double line) with Payer.
     * Staff <-> UserAccount (1:1 authentication account linked to Staff).
3. BCNF Normalization Proof (docs/bcnf-normalization-proof.md):
   * Document functional dependencies for each table (including `user_accounts`), show why multi-valued attributes were split into 1NF tables, show why Plan attributes are separated from Members (eliminating transitive dependencies for 3NF/BCNF), and verify every determinant is a candidate key.
4. Final Report Compilation Checklist (50 Marks):
   * System Description & Scope
   * ER Diagram & EER Diagram
   * JWT Login Page & Auth Flow Screenshot
   * Part-I: BCNF Tables DDL + EER Constraint Explanations + SQL GUI CRUD Screenshots
   * Part-Ia: Inserted SQL Tuples Screenshots
   * Part-Ib: 4 English Queries + SQL Code + Output Screenshots
   * Part-II: MongoDB Conversion Explanation + gym_constraints_spec.json + Compass Import Screenshots
   * Part-IV: Inserted MongoDB Documents Screenshots
   * Part-V: MongoDB GUI CRUD Screenshots (showing topbar toggle switched to MongoDB)
   * Part-VI: 2 English Queries + MQL Pipelines + Output Screenshots

## 9. Strict Guardrails for AI Coding Agents

If any team member delegates code generation to an AI agent (Cursor, Antigravity, Claude, Gemini, etc.), feed this specification first and enforce these non-negotiable rules:

1. Never edit files outside your branch's ownership boundaries (Section 3). If a shared type in src/types/gym.ts needs a new field, stop and update it via a coordinated PR on main first.
2. Never install Prisma, Drizzle, or Mongoose. Use raw pg for PostgreSQL and the official mongodb driver for MongoDB so every SQL/MQL query remains transparent for lab grading.
3. Always await dynamic route params in Next.js 16 route handlers (const { db, id } = await params;).
4. Never leak database-specific IDs or snake_case columns across the API boundary. SQL repositories map snake_case columns to camelCase DTOs; Mongo repositories convert ObjectId _id to string id and strip _id.
5. Never skip database-level constraints in favor of frontend-only validation. All CHECK constraints, composite FKs, unique indexes, and MongoDB $jsonSchema validators must exist in the database itself.
6. Never use mock data inside src/app/api/**. Mocks belong strictly in src/mocks/mockApi.ts and activate only when NEXT_PUBLIC_USE_MOCKS=true.
7. Every mutation endpoint must validate input with Zod and return clean HTTP status codes (201 Created, 400 Validation Error, 401 Unauthorized, 404 Not Found, 409 Conflict for unique/1:1/FK violations, 500 Internal Error).
8. Never store JWTs in `localStorage` (always use the `HttpOnly` `gym_auth_token` cookie), never create deprecated `middleware.ts` (use Next.js 16 `src/proxy.ts`), and always verify JWTs inside protected API Route Handlers via `requireAuth()` rather than relying solely on `proxy.ts`.

## 10. Git Workflow & Integration Playbook

### Phase 1: Foundation Setup (Day 1 — Adil & Ibrahim together on main)

1. Initialize Next.js 16 TypeScript project + Tailwind + shadcn/ui + pg + mongodb + zod + lucide-react + jose + bcryptjs + @types/bcryptjs.
2. Add docker-compose.yml (Postgres 16 + MongoDB 8), .env.example, src/types/gym.ts, and src/lib/db-mode.ts.
3. Commit and push to main. Tag commit as v0.1-contracts-locked.
4. Cut three branches from main:
   * git checkout -b feat/backend-dual-db (Adil)
   * git checkout -b feat/frontend-ui (Ibrahim)
   * git checkout -b docs/diagrams-report (Shahzaib)

### Phase 2: Parallel Build (Zero Merge Conflicts)

* Adil spins up Docker containers, runs 01_schema_bcnf.sql and 01_init_validators.js, seeds both DBs, implements all SQL + Mongo repositories and /api/[db]/* routes, and tests every endpoint with curl/Postman/Thunder Client.
* Ibrahim sets NEXT_PUBLIC_USE_MOCKS=true, builds the dashboard layout, DbEngineToggle, all 8 pages, modals, and Lab Query Console against src/types/gym.ts.
* Shahzaib draws the ER/EER diagrams matching Section 4 and drafts the System Description and BCNF proof.

### Phase 3: Integration & Smoke Testing

1. Merge feat/backend-dual-db into main first. Verify docker-compose up and /api/sql/health + /api/mongo/health both return 200 OK.
2. Rebase or merge main into feat/frontend-ui, set NEXT_PUBLIC_USE_MOCKS=false, and verify every page live.
3. Run the Viva Smoke Test Checklist:
   * Visit `/` unauthenticated -> verify `src/proxy.ts` redirects to `/login` -> sign in with seeded credentials -> verify JWT session persists across SQL ↔ MongoDB toggle and Logout clears `gym_auth_token` and redirects back to `/login`.
   * Create a Member in SQL mode -> verify it appears in SQL table -> flip toggle to MongoDB -> verify it does NOT appear in MongoDB (proves real database separation).
   * Create a Staff Trainer with 2 certifications + enable "Also Member" (Multiple Inheritance) -> verify DB records in both modes.
   * Assign a Locker (1:1) -> try assigning a second locker to the same member -> confirm 409 error toast.
   * Record 1 Payment from a Member and 1 Payment from a Corporate Sponsor (Union U) -> verify both render cleanly.
   * Open /lab-queries -> run all 4 SQL queries in SQL mode -> flip toggle to MongoDB -> run both MQL pipelines in MongoDB mode.
4. Merge feat/frontend-ui into main, capture clean screenshots for Shahzaib, and merge docs/diagrams-report to finalize submission.
```

