// ============================================================================
// Gym Management System — MongoDB 8 Native $jsonSchema Validators & Indexes
// CSC371 Database Systems-I Lab Final (Part-II)
// Usage: mongosh "mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin" 01_init_validators.js
// ============================================================================

const targetDb = db.getSiblingDB('gym_nosql');

function ensureCollectionWithValidator(name, schema) {
  const existing = targetDb.getCollectionNames();
  if (existing.includes(name)) {
    targetDb.runCommand({
      collMod: name,
      validator: { $jsonSchema: schema },
      validationLevel: 'strict',
      validationAction: 'error',
    });
  } else {
    targetDb.createCollection(name, {
      validator: { $jsonSchema: schema },
      validationLevel: 'strict',
      validationAction: 'error',
    });
  }
}

// 1. persons (Superclass + Embedded Multi-Valued phones + Overlapping/Disjoint/MI profiles)
ensureCollectionWithValidator('persons', {
  bsonType: 'object',
  required: ['full_name', 'email', 'cnic', 'date_of_birth', 'phones', 'created_at'],
  properties: {
    full_name: { bsonType: 'string', minLength: 2, maxLength: 120 },
    email: { bsonType: 'string', maxLength: 150, pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
    cnic: { bsonType: 'string', maxLength: 15, pattern: '^\\d{5}-\\d{7}-\\d$' },
    date_of_birth: { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    phones: {
      bsonType: 'array',
      minItems: 1,
      items: { bsonType: 'string', minLength: 3, maxLength: 20 },
    },
    member_profile: {
      bsonType: ['object', 'null'],
      required: ['plan_id', 'join_date', 'membership_status'],
      properties: {
        plan_id: { bsonType: 'objectId' },
        join_date: { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        membership_status: { enum: ['ACTIVE', 'EXPIRED', 'FROZEN'] },
      },
    },
    staff_profile: {
      bsonType: ['object', 'null'],
      required: ['hire_date', 'base_salary', 'staff_role', 'subtype_details'],
      properties: {
        hire_date: { bsonType: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        base_salary: { bsonType: 'number', minimum: 1 },
        staff_role: { enum: ['TRAINER', 'RECEPTIONIST', 'FACILITY_MANAGER'] },
        subtype_details: {
          bsonType: 'object',
          properties: {
            specialization: { bsonType: 'string', maxLength: 80 },
            hourly_rate: { bsonType: 'number', minimum: 0 },
            shift_timing: { enum: ['MORNING', 'EVENING', 'NIGHT'] },
            desk_number: { bsonType: 'string', maxLength: 10 },
            managed_zone: { bsonType: 'string', maxLength: 60 },
            budget_limit: { bsonType: 'number', minimum: 0 },
          },
        },
        certifications: {
          bsonType: 'array',
          items: {
            bsonType: 'object',
            required: ['name', 'issued_year'],
            properties: {
              name: { bsonType: 'string', minLength: 1, maxLength: 100 },
              issued_year: { bsonType: 'number', minimum: 1990, maximum: 2030 },
            },
          },
        },
      },
    },
    staff_member_perk: {
      bsonType: ['object', 'null'],
      required: ['employee_discount_pct'],
      properties: {
        employee_discount_pct: { bsonType: 'number', minimum: 0, maximum: 100 },
        approved_by_manager_id: { bsonType: ['objectId', 'null'] },
      },
    },
    created_at: { bsonType: 'date' },
  },
});

targetDb.persons.createIndex({ email: 1 }, { unique: true });
targetDb.persons.createIndex({ cnic: 1 }, { unique: true });
targetDb.persons.createIndex({ 'member_profile.plan_id': 1 });
targetDb.persons.createIndex({ 'staff_profile.staff_role': 1 });

// 2. membership_plans
ensureCollectionWithValidator('membership_plans', {
  bsonType: 'object',
  required: ['plan_name', 'duration_months', 'monthly_fee', 'includes_classes'],
  properties: {
    plan_name: { bsonType: 'string', minLength: 1, maxLength: 80 },
    duration_months: { bsonType: 'number', minimum: 1 },
    monthly_fee: { bsonType: 'number', minimum: 0 },
    includes_classes: { bsonType: 'bool' },
    description: { bsonType: ['string', 'null'], maxLength: 500 },
  },
});
targetDb.membership_plans.createIndex({ plan_name: 1 }, { unique: true });

// 3. lockers (1:1 Partial Participation via partial unique index on assigned_member_id)
ensureCollectionWithValidator('lockers', {
  bsonType: 'object',
  required: ['locker_number', 'zone', 'monthly_rent', 'assigned_member_id'],
  properties: {
    locker_number: { bsonType: 'string', minLength: 1, maxLength: 15 },
    zone: { enum: ['MENS', 'WOMENS', 'VIP'] },
    monthly_rent: { bsonType: 'number', minimum: 0 },
    assigned_member_id: { bsonType: ['objectId', 'null'] },
  },
});
targetDb.lockers.createIndex({ locker_number: 1 }, { unique: true });
targetDb.lockers.createIndex(
  { assigned_member_id: 1 },
  {
    unique: true,
    partialFilterExpression: { assigned_member_id: { $type: 'objectId' } },
  }
);

// 4. attendance_logs
ensureCollectionWithValidator('attendance_logs', {
  bsonType: 'object',
  required: ['member_id', 'check_in_time', 'entry_method'],
  properties: {
    member_id: { bsonType: 'objectId' },
    check_in_time: { bsonType: 'date' },
    check_out_time: { bsonType: ['date', 'null'] },
    entry_method: { enum: ['RFID', 'BIOMETRIC', 'MANUAL'] },
  },
});
targetDb.attendance_logs.createIndex({ member_id: 1, check_in_time: -1 });

// 5. workout_classes
ensureCollectionWithValidator('workout_classes', {
  bsonType: 'object',
  required: ['class_name', 'category', 'trainer_id', 'schedule_day', 'start_time', 'max_capacity'],
  properties: {
    class_name: { bsonType: 'string', minLength: 1, maxLength: 100 },
    category: { enum: ['STRENGTH', 'CARDIO', 'HIIT', 'YOGA'] },
    trainer_id: { bsonType: 'objectId' },
    schedule_day: { bsonType: 'string', minLength: 1, maxLength: 15 },
    start_time: { bsonType: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$' },
    max_capacity: { bsonType: 'number', minimum: 1 },
  },
});
targetDb.workout_classes.createIndex({ trainer_id: 1 });

// 6. class_enrollments (M:N compound unique)
ensureCollectionWithValidator('class_enrollments', {
  bsonType: 'object',
  required: ['member_id', 'class_id', 'enrolled_at', 'status'],
  properties: {
    member_id: { bsonType: 'objectId' },
    class_id: { bsonType: 'objectId' },
    enrolled_at: { bsonType: 'date' },
    status: { enum: ['ENROLLED', 'COMPLETED', 'DROPPED'] },
  },
});
targetDb.class_enrollments.createIndex({ member_id: 1, class_id: 1 }, { unique: true });

// 7. corporate_sponsors
ensureCollectionWithValidator('corporate_sponsors', {
  bsonType: 'object',
  required: ['company_name', 'contact_email', 'contact_phone', 'tax_id'],
  properties: {
    company_name: { bsonType: 'string', minLength: 1, maxLength: 120 },
    contact_email: { bsonType: 'string', maxLength: 150 },
    contact_phone: { bsonType: 'string', maxLength: 20 },
    tax_id: { bsonType: 'string', minLength: 1, maxLength: 30 },
  },
});
targetDb.corporate_sponsors.createIndex({ company_name: 1 }, { unique: true });
targetDb.corporate_sponsors.createIndex({ tax_id: 1 }, { unique: true });

// 8. payments (Union U payer_type + payer_ref_id + unique monthly billing constraint)
ensureCollectionWithValidator('payments', {
  bsonType: 'object',
  required: ['payer_type', 'payer_ref_id', 'plan_id', 'billing_month', 'billing_year', 'amount', 'payment_date', 'status'],
  properties: {
    payer_type: { enum: ['MEMBER', 'CORPORATE_SPONSOR'] },
    payer_ref_id: { bsonType: 'objectId' },
    plan_id: { bsonType: 'objectId' },
    billing_month: { bsonType: 'number', minimum: 1, maximum: 12 },
    billing_year: { bsonType: 'number', minimum: 2000, maximum: 2100 },
    amount: { bsonType: 'number', minimum: 0, exclusiveMinimum: true },
    payment_date: { bsonType: 'date' },
    payment_method: { enum: ['CASH', 'CARD', 'BANK_TRANSFER', 'RAAST', null] },
    status: { enum: ['PAID', 'UNPAID'] },
  },
});
targetDb.payments.createIndex({ payer_ref_id: 1 });
targetDb.payments.createIndex({ plan_id: 1 });
targetDb.payments.createIndex({ status: 1 });
targetDb.payments.createIndex(
  { payer_type: 1, payer_ref_id: 1, billing_month: 1, billing_year: 1 },
  { unique: true }
);

// 9. user_accounts (1:1 Staff authentication)
ensureCollectionWithValidator('user_accounts', {
  bsonType: 'object',
  required: ['person_id', 'username', 'password_hash', 'role', 'is_active', 'created_at'],
  properties: {
    person_id: { bsonType: 'objectId' },
    username: { bsonType: 'string', minLength: 2, maxLength: 80 },
    password_hash: { bsonType: 'string', minLength: 10, maxLength: 255 },
    role: { enum: ['ADMIN', 'FACILITY_MANAGER', 'RECEPTIONIST', 'TRAINER'] },
    is_active: { bsonType: 'bool' },
    created_at: { bsonType: 'date' },
  },
});
targetDb.user_accounts.createIndex({ username: 1 }, { unique: true });
targetDb.user_accounts.createIndex({ person_id: 1 }, { unique: true });

print('MongoDB validators and indexes initialized successfully for gym_nosql.');
