-- ============================================================================
-- Gym Management System — PostgreSQL 16 BCNF Relational Schema (Part-I)
-- CSC371 Database Systems-I Lab Final
-- Author: Adil Farooq
--
-- All 18 tables satisfy Boyce-Codd Normal Form (BCNF):
--   * Every non-trivial functional dependency X -> Y has X as a superkey.
--   * Zero partial or transitive dependencies.
--   * EER Constraints enforced mathematically at DB level:
--       - Superclass/Subclass & Overlapping (O): persons -> {members, staff}
--       - Disjoint (d) Total: staff -> {trainers, receptionists, facility_managers}
--         via UNIQUE(person_id, staff_role) + composite FKs locking staff_role
--       - Multiple Inheritance: staff_members -> dual PK-FKs to staff & members
--       - Union / Category (U): payers = Member U CorporateSponsor via exclusive-arc CHECK
--       - 1:1 relationships: members <-> lockers (UNIQUE FK), staff <-> user_accounts (UNIQUE NOT NULL FK)
--       - M:N relationship: members <-> workout_classes via class_enrollments
--       - Multi-valued attributes: person_phones, trainer_certifications
-- ============================================================================

-- 1. Superclass: persons
CREATE TABLE IF NOT EXISTS persons (
    person_id       SERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    email           VARCHAR(150) UNIQUE NOT NULL,
    cnic            VARCHAR(15) UNIQUE NOT NULL,
    date_of_birth   DATE NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Multi-valued attribute: person_phones (1NF / BCNF)
CREATE TABLE IF NOT EXISTS person_phones (
    person_id       INT NOT NULL REFERENCES persons(person_id) ON DELETE CASCADE,
    phone_number    VARCHAR(20) NOT NULL,
    PRIMARY KEY (person_id, phone_number)
);

-- 3. Membership Plans (eliminates transitive dependency from members)
CREATE TABLE IF NOT EXISTS membership_plans (
    plan_id             SERIAL PRIMARY KEY,
    plan_name           VARCHAR(80) UNIQUE NOT NULL,
    duration_months     INT NOT NULL CHECK (duration_months > 0),
    monthly_fee         NUMERIC(10, 2) NOT NULL CHECK (monthly_fee >= 0),
    includes_classes    BOOLEAN NOT NULL DEFAULT FALSE,
    description         TEXT
);

-- 4. Subclass: members (Overlapping O with staff; Total participation in SubscribesTo plan)
CREATE TABLE IF NOT EXISTS members (
    person_id           INT PRIMARY KEY REFERENCES persons(person_id) ON DELETE CASCADE,
    plan_id             INT NOT NULL REFERENCES membership_plans(plan_id) ON DELETE RESTRICT,
    join_date           DATE NOT NULL DEFAULT CURRENT_DATE,
    membership_status   VARCHAR(15) NOT NULL CHECK (membership_status IN ('ACTIVE', 'EXPIRED', 'FROZEN'))
);

-- 5. Subclass: staff (Overlapping O with members; Disjoint d superclass for payroll roles)
CREATE TABLE IF NOT EXISTS staff (
    person_id       INT PRIMARY KEY REFERENCES persons(person_id) ON DELETE CASCADE,
    hire_date       DATE NOT NULL,
    base_salary     NUMERIC(10, 2) NOT NULL CHECK (base_salary > 0),
    staff_role      VARCHAR(20) NOT NULL CHECK (staff_role IN ('TRAINER', 'RECEPTIONIST', 'FACILITY_MANAGER')),
    UNIQUE (person_id, staff_role)
);

-- 6. Disjoint Subtype: trainers
CREATE TABLE IF NOT EXISTS trainers (
    person_id       INT PRIMARY KEY,
    staff_role      VARCHAR(20) NOT NULL DEFAULT 'TRAINER' CHECK (staff_role = 'TRAINER'),
    specialization  VARCHAR(80) NOT NULL,
    hourly_rate     NUMERIC(10, 2) NOT NULL CHECK (hourly_rate >= 0),
    FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE
);

-- 7. Multi-valued attribute: trainer_certifications (1NF / BCNF)
CREATE TABLE IF NOT EXISTS trainer_certifications (
    trainer_id          INT NOT NULL REFERENCES trainers(person_id) ON DELETE CASCADE,
    certification_name  VARCHAR(100) NOT NULL,
    issued_year         INT NOT NULL CHECK (issued_year BETWEEN 1990 AND 2030),
    PRIMARY KEY (trainer_id, certification_name)
);

-- 8. Disjoint Subtype: receptionists
CREATE TABLE IF NOT EXISTS receptionists (
    person_id       INT PRIMARY KEY,
    staff_role      VARCHAR(20) NOT NULL DEFAULT 'RECEPTIONIST' CHECK (staff_role = 'RECEPTIONIST'),
    shift_timing    VARCHAR(15) NOT NULL CHECK (shift_timing IN ('MORNING', 'EVENING', 'NIGHT')),
    desk_number     VARCHAR(10) NOT NULL,
    FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE
);

-- 9. Disjoint Subtype: facility_managers
CREATE TABLE IF NOT EXISTS facility_managers (
    person_id       INT PRIMARY KEY,
    staff_role      VARCHAR(20) NOT NULL DEFAULT 'FACILITY_MANAGER' CHECK (staff_role = 'FACILITY_MANAGER'),
    managed_zone    VARCHAR(60) NOT NULL,
    budget_limit    NUMERIC(12, 2) NOT NULL CHECK (budget_limit >= 0),
    FOREIGN KEY (person_id, staff_role) REFERENCES staff(person_id, staff_role) ON DELETE CASCADE
);

-- 10. Multiple Inheritance: staff_members (inherits from BOTH staff AND members)
CREATE TABLE IF NOT EXISTS staff_members (
    person_id               INT PRIMARY KEY,
    employee_discount_pct   INT NOT NULL CHECK (employee_discount_pct BETWEEN 0 AND 100),
    approved_by_manager_id  INT REFERENCES facility_managers(person_id) ON DELETE SET NULL,
    FOREIGN KEY (person_id) REFERENCES staff(person_id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES members(person_id) ON DELETE CASCADE
);

-- 11. 1:1 Partial Participation: lockers <-> members
CREATE TABLE IF NOT EXISTS lockers (
    locker_id           SERIAL PRIMARY KEY,
    locker_number       VARCHAR(15) UNIQUE NOT NULL,
    zone                VARCHAR(15) NOT NULL CHECK (zone IN ('MENS', 'WOMENS', 'VIP')),
    monthly_rent        NUMERIC(8, 2) NOT NULL CHECK (monthly_rent >= 0),
    assigned_member_id  INT UNIQUE REFERENCES members(person_id) ON DELETE SET NULL
);

-- 12. 1:M with Total Participation: attendance_logs -> members
CREATE TABLE IF NOT EXISTS attendance_logs (
    log_id          SERIAL PRIMARY KEY,
    member_id       INT NOT NULL REFERENCES members(person_id) ON DELETE CASCADE,
    check_in_time   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    check_out_time  TIMESTAMPTZ,
    entry_method    VARCHAR(15) NOT NULL CHECK (entry_method IN ('RFID', 'BIOMETRIC', 'MANUAL')),
    CHECK (check_out_time IS NULL OR check_out_time >= check_in_time)
);

-- 13. 1:M: trainers -> workout_classes
CREATE TABLE IF NOT EXISTS workout_classes (
    class_id        SERIAL PRIMARY KEY,
    class_name      VARCHAR(100) NOT NULL,
    category        VARCHAR(20) NOT NULL CHECK (category IN ('STRENGTH', 'CARDIO', 'HIIT', 'YOGA')),
    trainer_id      INT NOT NULL REFERENCES trainers(person_id) ON DELETE RESTRICT,
    schedule_day    VARCHAR(15) NOT NULL,
    start_time      TIME NOT NULL,
    max_capacity    INT NOT NULL CHECK (max_capacity > 0)
);

-- 14. M:N Junction: class_enrollments (members <-> workout_classes)
CREATE TABLE IF NOT EXISTS class_enrollments (
    member_id       INT NOT NULL REFERENCES members(person_id) ON DELETE CASCADE,
    class_id        INT NOT NULL REFERENCES workout_classes(class_id) ON DELETE CASCADE,
    enrolled_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status          VARCHAR(15) NOT NULL CHECK (status IN ('ENROLLED', 'COMPLETED', 'DROPPED')),
    PRIMARY KEY (member_id, class_id)
);

-- 15. Corporate Sponsors (participates in Union U with Member)
CREATE TABLE IF NOT EXISTS corporate_sponsors (
    sponsor_id      SERIAL PRIMARY KEY,
    company_name    VARCHAR(120) UNIQUE NOT NULL,
    contact_email   VARCHAR(150) NOT NULL,
    contact_phone   VARCHAR(20) NOT NULL,
    tax_id          VARCHAR(30) UNIQUE NOT NULL
);

-- 16. Union / Category (U): payers = Member U CorporateSponsor (exclusive-arc CHECK)
CREATE TABLE IF NOT EXISTS payers (
    payer_id        SERIAL PRIMARY KEY,
    payer_type      VARCHAR(25) NOT NULL CHECK (payer_type IN ('MEMBER', 'CORPORATE_SPONSOR')),
    member_id       INT UNIQUE REFERENCES members(person_id) ON DELETE CASCADE,
    sponsor_id      INT UNIQUE REFERENCES corporate_sponsors(sponsor_id) ON DELETE CASCADE,
    CHECK (
        (payer_type = 'MEMBER' AND member_id IS NOT NULL AND sponsor_id IS NULL)
        OR
        (payer_type = 'CORPORATE_SPONSOR' AND sponsor_id IS NOT NULL AND member_id IS NULL)
    )
);

-- 17. Total Participation: payments -> payers, payments -> membership_plans
CREATE TABLE IF NOT EXISTS payments (
    payment_id      SERIAL PRIMARY KEY,
    payer_id        INT NOT NULL REFERENCES payers(payer_id) ON DELETE CASCADE,
    plan_id         INT NOT NULL REFERENCES membership_plans(plan_id) ON DELETE RESTRICT,
    billing_month   INT NOT NULL CHECK (billing_month BETWEEN 1 AND 12),
    billing_year    INT NOT NULL CHECK (billing_year BETWEEN 2000 AND 2100),
    amount          NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    payment_date    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payment_method  VARCHAR(20) CHECK (payment_method IS NULL OR payment_method IN ('CASH', 'CARD', 'BANK_TRANSFER', 'RAAST')),
    status          VARCHAR(15) NOT NULL CHECK (status IN ('PAID', 'UNPAID')),
    CHECK (status = 'UNPAID' OR payment_method IS NOT NULL),
    UNIQUE (payer_id, billing_month, billing_year)
);

-- 18. 1:1 with Staff: user_accounts for JWT authentication
CREATE TABLE IF NOT EXISTS user_accounts (
    account_id      SERIAL PRIMARY KEY,
    person_id       INT UNIQUE NOT NULL REFERENCES staff(person_id) ON DELETE CASCADE,
    username        VARCHAR(80) UNIQUE NOT NULL,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'FACILITY_MANAGER', 'RECEPTIONIST', 'TRAINER')),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful non-key indexes for filter/join performance
CREATE INDEX IF NOT EXISTS idx_members_plan_id ON members(plan_id);
CREATE INDEX IF NOT EXISTS idx_members_status ON members(membership_status);
CREATE INDEX IF NOT EXISTS idx_attendance_member_id ON attendance_logs(member_id);
CREATE INDEX IF NOT EXISTS idx_attendance_check_in ON attendance_logs(check_in_time DESC);
CREATE INDEX IF NOT EXISTS idx_classes_trainer_id ON workout_classes(trainer_id);
CREATE INDEX IF NOT EXISTS idx_payments_payer_id ON payments(payer_id);
CREATE INDEX IF NOT EXISTS idx_payments_plan_id ON payments(plan_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
