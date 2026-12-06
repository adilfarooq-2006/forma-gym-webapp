-- ============================================================================
-- Gym Management System — PostgreSQL Sample Seed Data (Part-Ia)
-- CSC371 Database Systems-I Lab Final
--
-- Default seeded login credentials (bcrypt cost 10):
--   username: admin      | password: Admin@123 | role: ADMIN
--   username: reception  | password: Admin@123 | role: RECEPTIONIST
-- ============================================================================

BEGIN;

-- 1. Membership Plans
INSERT INTO membership_plans (plan_id, plan_name, duration_months, monthly_fee, includes_classes, description)
VALUES
    (1, 'Basic Monthly', 1, 4500.00, FALSE, 'Full gym floor & locker room access'),
    (2, 'Pro Strength', 3, 7500.00, TRUE, 'Gym floor, strength coaching & group classes'),
    (3, 'Elite All-Access', 6, 12000.00, TRUE, 'All classes, sauna, nutrition consult & priority booking'),
    (4, 'Annual VIP', 12, 18500.00, TRUE, 'VIP lounge, dedicated trainer check-ins & complimentary locker')
ON CONFLICT (plan_id) DO NOTHING;

-- 2. Persons (1..12)
--   1: Facility Manager (Admin)
--   2: Trainer + Member (Overlapping O + Multiple Inheritance)
--   3: Pure Trainer
--   4: Receptionist + Member (Overlapping O + Multiple Inheritance)
--   5: Pure Receptionist
--   6..12: Pure Members (ACTIVE, ACTIVE, ACTIVE, ACTIVE, EXPIRED, FROZEN, ACTIVE)
INSERT INTO persons (person_id, full_name, email, cnic, date_of_birth)
VALUES
    (1,  'Adil Farooq',      'adil.farooq@formagym.pk',    '35202-1100001-1', '1995-04-12'),
    (2,  'Hamza Tariq',      'hamza.tariq@formagym.pk',    '35202-2200002-3', '1993-08-21'),
    (3,  'Sana Malik',       'sana.malik@formagym.pk',     '35202-3300003-2', '1996-11-05'),
    (4,  'Ayesha Siddiqui',  'ayesha.s@formagym.pk',       '35202-4400004-4', '1998-02-14'),
    (5,  'Bilal Qureshi',    'bilal.q@formagym.pk',        '35202-5500005-5', '1997-06-30'),
    (6,  'Zainab Raza',      'zainab.raza@gmail.com',      '35202-6600006-6', '1999-09-18'),
    (7,  'Usman Ghani',      'usman.ghani@gmail.com',      '35202-7700007-7', '1994-01-25'),
    (8,  'Hira Noor',        'hira.noor@gmail.com',        '35202-8800008-8', '2001-03-09'),
    (9,  'Daniyal Sheikh',   'daniyal.s@gmail.com',        '35202-9900009-9', '1992-12-03'),
    (10, 'Fatima Javed',     'fatima.javed@gmail.com',     '35201-1010010-2', '2000-07-19'),
    (11, 'Omer Farhan',      'omer.farhan@gmail.com',      '35201-2020011-3', '1991-05-27'),
    (12, 'Mariam Kamran',    'mariam.kamran@gmail.com',    '35201-3030012-4', '1998-10-11')
ON CONFLICT (person_id) DO NOTHING;

-- 3. Multi-Valued Person Phones
INSERT INTO person_phones (person_id, phone_number)
VALUES
    (1, '+92-300-1110001'),
    (1, '+92-321-1110002'),
    (2, '+92-301-2220001'),
    (2, '+92-333-2220002'),
    (3, '+92-302-3330001'),
    (4, '+92-303-4440001'),
    (5, '+92-304-5550001'),
    (6, '+92-305-6660001'),
    (6, '+92-345-6660002'),
    (7, '+92-306-7770001'),
    (8, '+92-307-8880001'),
    (9, '+92-308-9990001'),
    (10, '+92-309-1010001'),
    (11, '+92-310-1120001'),
    (12, '+92-311-1230001')
ON CONFLICT DO NOTHING;

-- 4. Staff (persons 1..5)
INSERT INTO staff (person_id, hire_date, base_salary, staff_role)
VALUES
    (1, '2022-01-15', 165000.00, 'FACILITY_MANAGER'),
    (2, '2022-06-01', 95000.00,  'TRAINER'),
    (3, '2023-03-10', 90000.00,  'TRAINER'),
    (4, '2023-09-01', 55000.00,  'RECEPTIONIST'),
    (5, '2024-02-15', 52000.00,  'RECEPTIONIST')
ON CONFLICT (person_id) DO NOTHING;

-- 5. Disjoint Subtypes: Facility Managers, Trainers, Receptionists
INSERT INTO facility_managers (person_id, staff_role, managed_zone, budget_limit)
VALUES
    (1, 'FACILITY_MANAGER', 'Main Flagship & VIP Wing', 2500000.00)
ON CONFLICT (person_id) DO NOTHING;

INSERT INTO trainers (person_id, staff_role, specialization, hourly_rate)
VALUES
    (2, 'TRAINER', 'Powerlifting & Hypertrophy', 3500.00),
    (3, 'TRAINER', 'HIIT & Vinyasa Mobility',    3200.00)
ON CONFLICT (person_id) DO NOTHING;

INSERT INTO trainer_certifications (trainer_id, certification_name, issued_year)
VALUES
    (2, 'NSCA Certified Strength & Conditioning Specialist (CSCS)', 2020),
    (2, 'Precision Nutrition Level 1', 2022),
    (3, 'ACE Certified Personal Trainer', 2021),
    (3, 'RYT-200 Yoga Alliance Instructor', 2023)
ON CONFLICT DO NOTHING;

INSERT INTO receptionists (person_id, staff_role, shift_timing, desk_number)
VALUES
    (4, 'RECEPTIONIST', 'MORNING', 'DESK-01'),
    (5, 'RECEPTIONIST', 'EVENING', 'DESK-02')
ON CONFLICT (person_id) DO NOTHING;

-- 6. Members (persons 2, 4 for Overlapping O + Multiple Inheritance; plus 6..12)
INSERT INTO members (person_id, plan_id, join_date, membership_status)
VALUES
    (2,  3, '2024-01-10', 'ACTIVE'),
    (4,  2, '2024-03-05', 'ACTIVE'),
    (6,  4, '2024-05-12', 'ACTIVE'),
    (7,  3, '2024-06-20', 'ACTIVE'),
    (8,  2, '2024-08-01', 'ACTIVE'),
    (9,  4, '2024-09-14', 'ACTIVE'),
    (10, 1, '2024-11-01', 'EXPIRED'),
    (11, 2, '2025-01-15', 'FROZEN'),
    (12, 3, '2025-02-20', 'ACTIVE')
ON CONFLICT (person_id) DO NOTHING;

-- 7. Multiple Inheritance: staff_members (both Staff and Member)
INSERT INTO staff_members (person_id, employee_discount_pct, approved_by_manager_id)
VALUES
    (2, 50, 1),
    (4, 35, 1)
ON CONFLICT (person_id) DO NOTHING;

-- 8. Lockers (1:1 Partial Participation)
INSERT INTO lockers (locker_id, locker_number, zone, monthly_rent, assigned_member_id)
VALUES
    (1, 'M-101', 'MENS',   800.00,  7),
    (2, 'M-102', 'MENS',   800.00,  NULL),
    (3, 'W-201', 'WOMENS', 800.00,  6),
    (4, 'W-202', 'WOMENS', 800.00,  8),
    (5, 'V-001', 'VIP',    1500.00, 9),
    (6, 'V-002', 'VIP',    1500.00, 2),
    (7, 'V-003', 'VIP',    1500.00, NULL),
    (8, 'M-103', 'MENS',   800.00,  NULL)
ON CONFLICT (locker_id) DO NOTHING;

-- 9. Attendance Logs (including 2 active today with check_out_time IS NULL)
INSERT INTO attendance_logs (log_id, member_id, check_in_time, check_out_time, entry_method)
VALUES
    (1, 6, NOW() - INTERVAL '2 days 4 hours', NOW() - INTERVAL '2 days 2 hours', 'BIOMETRIC'),
    (2, 7, NOW() - INTERVAL '1 day 6 hours',  NOW() - INTERVAL '1 day 4 hours',  'RFID'),
    (3, 9, NOW() - INTERVAL '1 day 3 hours',  NOW() - INTERVAL '1 day 1 hour',   'BIOMETRIC'),
    (4, 6, NOW() - INTERVAL '3 hours',        NULL,                               'BIOMETRIC'),
    (5, 7, NOW() - INTERVAL '2 hours',        NULL,                               'RFID'),
    (6, 2, NOW() - INTERVAL '5 hours',        NOW() - INTERVAL '3 hours',         'MANUAL'),
    (7, 8, NOW() - INTERVAL '1 hour',         NULL,                               'RFID')
ON CONFLICT (log_id) DO NOTHING;

-- 10. Workout Classes
INSERT INTO workout_classes (class_id, class_name, category, trainer_id, schedule_day, start_time, max_capacity)
VALUES
    (1, 'Barbell Foundations', 'STRENGTH', 2, 'Monday',    '18:00', 16),
    (2, 'Hypertrophy Lab',     'STRENGTH', 2, 'Wednesday', '19:30', 14),
    (3, 'Metcon Burn 45',      'HIIT',     3, 'Tuesday',   '07:30', 20),
    (4, 'Sunrise Vinyasa',     'YOGA',     3, 'Saturday',  '09:00', 18)
ON CONFLICT (class_id) DO NOTHING;

-- 11. Class Enrollments (M:N)
INSERT INTO class_enrollments (member_id, class_id, enrolled_at, status)
VALUES
    (6,  1, NOW() - INTERVAL '20 days', 'ENROLLED'),
    (6,  4, NOW() - INTERVAL '15 days', 'ENROLLED'),
    (7,  1, NOW() - INTERVAL '18 days', 'ENROLLED'),
    (7,  2, NOW() - INTERVAL '10 days', 'ENROLLED'),
    (8,  3, NOW() - INTERVAL '12 days', 'ENROLLED'),
    (9,  2, NOW() - INTERVAL '8 days',  'ENROLLED'),
    (12, 3, NOW() - INTERVAL '5 days',  'ENROLLED'),
    (2,  1, NOW() - INTERVAL '25 days', 'COMPLETED')
ON CONFLICT DO NOTHING;

-- 12. Corporate Sponsors
INSERT INTO corporate_sponsors (sponsor_id, company_name, contact_email, contact_phone, tax_id)
VALUES
    (1, 'Systems Pulse Tech Ltd', 'hr@systemspulse.pk',  '+92-42-35761200', 'NTN-7748201-4'),
    (2, 'Crescent FinTech Pvt',   'wellness@crescent.pk', '+92-42-35892310', 'NTN-8829104-9'),
    (3, 'Atlas Logistics Corp',   'benefits@atlaslog.pk', '+92-42-35114400', 'NTN-9931042-1')
ON CONFLICT (sponsor_id) DO NOTHING;

-- 13. Payers (Union U: 9 Member payers + 3 CorporateSponsor payers)
INSERT INTO payers (payer_id, payer_type, member_id, sponsor_id)
VALUES
    (1,  'MEMBER',            2,  NULL),
    (2,  'MEMBER',            4,  NULL),
    (3,  'MEMBER',            6,  NULL),
    (4,  'MEMBER',            7,  NULL),
    (5,  'MEMBER',            8,  NULL),
    (6,  'MEMBER',            9,  NULL),
    (7,  'MEMBER',            10, NULL),
    (8,  'MEMBER',            11, NULL),
    (9,  'MEMBER',            12, NULL),
    (10, 'CORPORATE_SPONSOR', NULL, 1),
    (11, 'CORPORATE_SPONSOR', NULL, 2),
    (12, 'CORPORATE_SPONSOR', NULL, 3)
ON CONFLICT (payer_id) DO NOTHING;

-- 14. Payments (from BOTH Member and CorporateSponsor payers; months 10 & 11 of 2026)
INSERT INTO payments (payment_id, payer_id, plan_id, billing_month, billing_year, amount, payment_date, payment_method, status)
VALUES
    (1,  3,  4, 10, 2026, 18500.00, NOW() - INTERVAL '38 days', 'CARD',          'PAID'),
    (2,  3,  4, 11, 2026, 18500.00, NOW() - INTERVAL '8 days',  'RAAST',         'PAID'),
    (3,  4,  3, 10, 2026, 12000.00, NOW() - INTERVAL '32 days', 'BANK_TRANSFER', 'PAID'),
    (4,  5,  2, 11, 2026, 7500.00,  NOW() - INTERVAL '19 days', 'CASH',          'PAID'),
    (5,  6,  4, 11, 2026, 18500.00, NOW() - INTERVAL '14 days', 'CARD',          'PAID'),
    (6,  7,  1, 10, 2026, 4500.00,  NOW() - INTERVAL '45 days', 'CASH',          'PAID'),
    (7,  9,  3, 11, 2026, 12000.00, NOW() - INTERVAL '7 days',  'RAAST',         'PAID'),
    (8,  10, 3, 11, 2026, 72000.00, NOW() - INTERVAL '10 days', 'BANK_TRANSFER', 'PAID'),
    (9,  11, 2, 11, 2026, 45000.00, NOW() - INTERVAL '5 days',  'BANK_TRANSFER', 'PAID'),
    (10, 1,  3, 11, 2026, 6000.00,  NOW() - INTERVAL '3 days',  NULL,            'UNPAID'),
    (11, 8,  2, 10, 2026, 7500.00,  NOW() - INTERVAL '30 days', NULL,            'UNPAID'),
    (12, 4,  3, 11, 2026, 12000.00, NOW() - INTERVAL '4 days',  'CARD',          'PAID')
ON CONFLICT (payment_id) DO NOTHING;

-- 15. User Accounts (1:1 with Staff; password = 'Admin@123')
INSERT INTO user_accounts (account_id, person_id, username, password_hash, role, is_active)
VALUES
    (1, 1, 'admin',     '$2b$10$bSf5QhF1MbQylw1DOSQseOj7LhhnNaDuSFrT81.3nO9cZlnQl88Q2', 'ADMIN',        TRUE),
    (2, 4, 'reception', '$2b$10$bSf5QhF1MbQylw1DOSQseOj7LhhnNaDuSFrT81.3nO9cZlnQl88Q2', 'RECEPTIONIST', TRUE)
ON CONFLICT (account_id) DO NOTHING;

-- Reset SERIAL sequences so future inserts never collide with explicit seed IDs
SELECT setval(pg_get_serial_sequence('persons', 'person_id'),               COALESCE((SELECT MAX(person_id) FROM persons), 1));
SELECT setval(pg_get_serial_sequence('membership_plans', 'plan_id'),      COALESCE((SELECT MAX(plan_id) FROM membership_plans), 1));
SELECT setval(pg_get_serial_sequence('lockers', 'locker_id'),             COALESCE((SELECT MAX(locker_id) FROM lockers), 1));
SELECT setval(pg_get_serial_sequence('attendance_logs', 'log_id'),        COALESCE((SELECT MAX(log_id) FROM attendance_logs), 1));
SELECT setval(pg_get_serial_sequence('workout_classes', 'class_id'),      COALESCE((SELECT MAX(class_id) FROM workout_classes), 1));
SELECT setval(pg_get_serial_sequence('corporate_sponsors', 'sponsor_id'), COALESCE((SELECT MAX(sponsor_id) FROM corporate_sponsors), 1));
SELECT setval(pg_get_serial_sequence('payers', 'payer_id'),               COALESCE((SELECT MAX(payer_id) FROM payers), 1));
SELECT setval(pg_get_serial_sequence('payments', 'payment_id'),           COALESCE((SELECT MAX(payment_id) FROM payments), 1));
SELECT setval(pg_get_serial_sequence('user_accounts', 'account_id'),      COALESCE((SELECT MAX(account_id) FROM user_accounts), 1));

COMMIT;
