# HANDOFF — Gym Management System (Viva Guide)

Plain guide for you and your team to understand the app, both databases (PostgreSQL + MongoDB), CRUD commands/syntax, and likely viva questions.

---

## 1. What This App Is

A full-stack **Gym Management System** built with **Next.js 16 (App Router, TypeScript)**, **React 19**, and **Tailwind CSS v4** that runs against **two independent databases at the same time**:

- **SQL:** PostgreSQL 16 (`pg` driver, raw parameterized SQL — no ORM)
- **NoSQL:** MongoDB 8 (official `mongodb` Node.js driver — native MQL + aggregation pipelines)

A toggle in the dashboard topbar switches the active engine between `sql` and `mongo`.
Every page hits `/api/[db]/...` (either `/api/sql/...` or `/api/mongo/...`).
Both databases are strictly separate — adding a member in SQL does **not** add it in MongoDB.

### Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend + Backend | Next.js 16 (`src/app`), React 19, TypeScript |
| Validation | Zod (`src/lib/validators/*.schema.ts`) |
| Auth | JWT (`jose`, HS256) + `bcryptjs` password hashing |
| SQL DB | PostgreSQL 16 in Docker, connected via `pg` (`Pool`) |
| NoSQL DB | MongoDB 8 in Docker, connected via `mongodb` (`MongoClient`) |

### Seeded Login Accounts

- `admin` / `Admin@123` (role: `ADMIN`)
- `reception` / `Admin@123` (role: `RECEPTIONIST`)

---

## 2. How the App Works (Request Flow)

```text
Browser UI (Page)
   │  uses DbModeContext ('sql' | 'mongo')
   ▼
src/lib/api-client.ts
   │  calls /api/sql/<resource> OR /api/mongo/<resource>
   ▼
src/app/api/[db]/<resource>/route.ts
   │  1. parseEngineParam(db)   -> 'sql' or 'mongo' (400 if invalid)
   │  2. requireAuth(request)   -> verifies JWT cookie or Bearer token (401 if invalid)
   │  3. parseJsonBody(zod)     -> validates body (400 if invalid)
   │  4. getRepositories(db)    -> picks Sql*Repo or Mongo*Repo
   ▼
src/repos/sql/*.repo.ts  OR  src/repos/mongo/*.repo.ts
   │  both implement the same TypeScript interfaces (src/repos/types.ts)
   │  both return identical DTO shapes (src/types/gym.ts)
   ▼
PostgreSQL (gym_db)  OR  MongoDB (gym_nosql)
```

### Key Folders

- `docker-compose.yml` — runs `gym_postgres` (port `5432`) and `gym_mongo` (port `27017`).
- `database/sql/` — `01_schema_bcnf.sql` (18 BCNF tables), `02_seed_data.sql`, `03_lab_queries.sql`.
- `database/mongo/` — `01_init_validators.js` (`$jsonSchema` validators & indexes), `02_seed_data.json`, `seed.mjs`, `03_lab_queries.js`.
- `src/db/postgres.ts` — singleton `pg` connection pool, `queryPg()`, and `withPgTransaction()`.
- `src/db/mongo.ts` — singleton `MongoClient`, `getMongoDb()`, and `toObjectId()`.
- `src/repos/factory.ts` — switches between `sqlRepos` and `mongoRepos` based on `'sql' | 'mongo'`.
- `src/proxy.ts` — Next.js 16 route guard (replaces `middleware.ts`); redirects unauthenticated page visits to `/login`.
- `src/lib/auth.ts` — signs/verifies HS256 JWTs, stores in `HttpOnly` cookie `gym_auth_token` (also accepts `Authorization: Bearer <token>`).

### Pages

- `/login` — public sign-in page (with DB engine selector)
- `/` — dashboard KPIs & DB health
- `/members` — member CRUD (search, status filter, multi-phone, plan, locker; `FROZEN`/`EXPIRED` members are locked from profile edits — only `membershipStatus` can be changed)
- `/staff` — staff CRUD with disjoint role fields (Trainer / Receptionist / Facility Manager) and optional `isAlsoMember` perk
- `/attendance` — check-in (`RFID` / `BIOMETRIC` / `MANUAL`), active inside gym, check-out, history
- `/classes` — workout class CRUD + member enrollments drawer (M:N with capacity check)
- `/plans-lockers` — membership plans CRUD + visual 1:1 locker assignment grid
- `/payments` — payments ledger (`PAID` / `UNPAID`, `billing_month`, `billing_year`), monthly recurring fee generation (`POST /api/[db]/payments/generate`), and corporate sponsors CRUD

### API Routes

- Auth: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- Public health: `GET /api/[db]/health`
- Protected: `dashboard`, `members`, `members/[id]`, `staff`, `staff/[id]`, `plans`, `plans/[id]`, `lockers`, `lockers/[id]`, `attendance`, `attendance/[id]`, `classes`, `classes/[id]`, `enrollments`, `sponsors`, `sponsors/[id]`, `payments`, `payments/[id]`, `payments/generate`

---

## 3. SQL Database (PostgreSQL 16)

### Connection

- Database: `gym_db`, User: `gym_admin`, Pass: `gym_pass`, Host: `localhost:5432`
- Env var: `DATABASE_URL="postgresql://gym_admin:gym_pass@localhost:5432/gym_db"`
- Open shell:
  ```bash
  docker exec -it gym_postgres psql -U gym_admin -d gym_db
  ```

### Tables (18, all in BCNF)

| Table | Purpose / Constraint |
| :--- | :--- |
| `persons` | Superclass (`person_id`, `full_name`, `email` UNIQUE, `cnic` UNIQUE, `date_of_birth`) |
| `person_phones` | Multi-valued attribute (`PK: (person_id, phone_number)`) |
| `membership_plans` | Plan catalog (`plan_name` UNIQUE, `duration_months > 0`, `monthly_fee >= 0`) |
| `members` | Subclass of `persons` (Overlapping `O` with `staff`) |
| `staff` | Subclass of `persons`, has `UNIQUE(person_id, staff_role)` |
| `trainers`, `receptionists`, `facility_managers` | Disjoint (`d`) subtypes via composite FK `(person_id, staff_role)` locking role |
| `trainer_certifications` | Multi-valued attribute (`PK: (trainer_id, certification_name)`) |
| `staff_members` | Multiple inheritance — dual FKs to both `staff(person_id)` and `members(person_id)` |
| `lockers` | 1:1 partial with `members` (`assigned_member_id` is `UNIQUE` nullable FK) |
| `attendance_logs` | 1:M with `members`, `CHECK (check_out_time IS NULL OR check_out_time >= check_in_time)` |
| `workout_classes` | 1:M with `trainers` |
| `class_enrollments` | M:N junction (`PK: (member_id, class_id)`) |
| `corporate_sponsors` | Sponsor companies (`company_name` UNIQUE, `tax_id` UNIQUE) |
| `payers` | Union / Category (`U`): `MEMBER` or `CORPORATE_SPONSOR` via exclusive-arc `CHECK` |
| `payments` | Monthly invoices (`UNIQUE(payer_id, billing_month, billing_year)`, status `PAID`/`UNPAID`) |
| `user_accounts` | 1:1 with `staff` for JWT login (`username` UNIQUE, `person_id` UNIQUE) |

### Useful `psql` Commands

```sql
\dt                  -- list all tables
\d members           -- describe table columns, types, constraints, indexes
\di                  -- list all indexes
\q                   -- quit psql
```

### SQL CRUD Syntax & Examples (from this project)

Note: in `src/repos/sql/*.ts`, all user values are passed as `$1, $2, ...` parameterized placeholders to prevent SQL injection.

#### CREATE (`INSERT`)

```sql
-- Insert a person and get back the generated ID
INSERT INTO persons (full_name, email, cnic, date_of_birth)
VALUES ('Ali Khan', 'ali.khan@gmail.com', '35202-1234567-1', '2000-05-10')
RETURNING person_id;

-- Insert multi-valued phone
INSERT INTO person_phones (person_id, phone_number)
VALUES (13, '+92-300-1234567');

-- Insert member + union payer row
INSERT INTO members (person_id, plan_id, join_date, membership_status)
VALUES (13, 1, CURRENT_DATE, 'ACTIVE');

INSERT INTO payers (payer_type, member_id, sponsor_id)
VALUES ('MEMBER', 13, NULL);
```

In this app (`src/repos/sql/members.sql.repo.ts`), all 4 inserts + optional locker update run inside `withPgTransaction()` (`BEGIN` ... `COMMIT`, or `ROLLBACK` on any error).

#### READ (`SELECT`)

```sql
-- Read all active members with plan, locker, and staff check
SELECT p.person_id, p.full_name, p.email, pl.plan_name, l.locker_number,
       (s.person_id IS NOT NULL) AS is_also_staff
FROM members m
JOIN persons p ON p.person_id = m.person_id
JOIN membership_plans pl ON pl.plan_id = m.plan_id
LEFT JOIN lockers l ON l.assigned_member_id = m.person_id
LEFT JOIN staff s ON s.person_id = m.person_id
WHERE m.membership_status = 'ACTIVE'
ORDER BY p.person_id DESC;

-- Filter with search
SELECT * FROM persons WHERE full_name ILIKE '%ali%';

-- Read single member
SELECT * FROM members WHERE person_id = 1;
```

#### UPDATE (`UPDATE`)

```sql
-- Update member status
UPDATE members
SET membership_status = 'FROZEN'
WHERE person_id = 6;

-- Assign locker (1:1 enforced by UNIQUE constraint on assigned_member_id)
UPDATE lockers
SET assigned_member_id = 6
WHERE locker_id = 3;

-- Release locker
UPDATE lockers
SET assigned_member_id = NULL
WHERE assigned_member_id = 6;
```

#### DELETE (`DELETE`)

```sql
-- Delete a pure member (cascades to person_phones, members, payers, attendance_logs, class_enrollments)
DELETE FROM persons WHERE person_id = 13;

-- Delete only the member role when person is also staff (Overlapping O)
UPDATE lockers SET assigned_member_id = NULL WHERE assigned_member_id = 2;
DELETE FROM payers WHERE member_id = 2;
DELETE FROM members WHERE person_id = 2;
```

### Lab Queries (`database/sql/03_lab_queries.sql`)

1. **Join >= 3 tables:** active members enrolled in workout classes with plan name, class, day, and trainer name.
2. **Join + `GROUP BY` + aggregation:** `COUNT`, `SUM`, `AVG` of `PAID` payments per membership plan, sorted by revenue descending.
3. **Subquery (`HAVING`):** active members whose total paid amount is greater than overall average paid amount.
4. **Set operator (`INTERSECT`):** persons who exist in **both** `members` and `staff` (proves Overlapping `O`).

### Transactions & Indexing in PostgreSQL

```sql
BEGIN;
-- multiple statements that must all succeed or all fail
COMMIT;
-- or ROLLBACK;

-- Example indexes in 01_schema_bcnf.sql:
CREATE INDEX IF NOT EXISTS idx_members_status ON members(membership_status);
CREATE INDEX IF NOT EXISTS idx_attendance_check_in ON attendance_logs(check_in_time DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
```

---

## 4. NoSQL Database (MongoDB 8)

### Connection

- Database: `gym_nosql`, User: `gym_admin`, Pass: `gym_pass`, Host: `localhost:27017`
- Env var: `MONGODB_URI="mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin"`
- Open shell:
  ```bash
  docker exec -it gym_mongo mongosh "mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin"
  ```

### Collections (9)

Instead of 18 normalized tables, MongoDB **embeds** 1-to-1 / multi-valued data inside `persons` and **references** shared/growing entities via `ObjectId`.

| Collection | Design Pattern |
| :--- | :--- |
| `persons` | Embeds `phones[]`, optional `member_profile`, optional `staff_profile` (with `subtype_details` & `certifications[]`), optional `staff_member_perk` |
| `membership_plans` | Referenced by `persons.member_profile.plan_id` and `payments.plan_id` |
| `lockers` | Partial unique index on `assigned_member_id` (only when type is `objectId`) to enforce 1:1 while allowing multiple `null` values |
| `attendance_logs` | References `member_id` (`ObjectId`); indexed on `{ member_id: 1, check_in_time: -1 }` |
| `workout_classes` | References `trainer_id` (`ObjectId`) |
| `class_enrollments` | M:N collection with compound unique index `{ member_id: 1, class_id: 1 }` |
| `corporate_sponsors` | Unique indexes on `company_name` and `tax_id` |
| `payments` | Stores `payer_type` (`MEMBER` / `CORPORATE_SPONSOR`) + `payer_ref_id`, unique index on `{ payer_type, payer_ref_id, billing_month, billing_year }` |
| `user_accounts` | 1:1 staff auth (`username` UNIQUE, `person_id` UNIQUE) |

Constraints are enforced natively inside MongoDB via `$jsonSchema` validators (`validationLevel: 'strict'`, `validationAction: 'error'`) in `database/mongo/01_init_validators.js`.

### Useful `mongosh` Commands

```javascript
show dbs                          // list databases
use gym_nosql                     // switch database
show collections                  // list collections
db.persons.getIndexes()           // inspect indexes
db.persons.countDocuments()       // count docs
exit                              // quit mongosh
```

### MongoDB CRUD Syntax & Examples (MQL)

#### CREATE (`insertOne` / `insertMany`)

```javascript
db.persons.insertOne({
  full_name: "Ali Khan",
  email: "ali.khan@gmail.com",
  cnic: "35202-1234567-1",
  date_of_birth: "2000-05-10",
  phones: ["+92-300-1234567"],
  member_profile: {
    plan_id: ObjectId("..."),
    join_date: "2026-12-21",
    membership_status: "ACTIVE"
  },
  created_at: new Date()
});

// Insert multiple
db.membership_plans.insertMany([
  { plan_name: "Trial", duration_months: 1, monthly_fee: 1000, includes_classes: false, description: null }
]);
```

#### READ (`find` / `findOne` / `aggregate`)

```javascript
// All active members
db.persons.find({ "member_profile.membership_status": "ACTIVE" });

// Single member by email
db.persons.findOne({ email: "ali.khan@gmail.com" });

// Projection (select specific fields only)
db.persons.find(
  { member_profile: { $ne: null } },
  { full_name: 1, email: 1, "member_profile.membership_status": 1 }
);

// Case-insensitive search + sort + limit
db.persons.find({ full_name: /ali/i }).sort({ _id: -1 }).limit(10);

// Join equivalent using $lookup (how the app joins members -> plans -> lockers)
db.persons.aggregate([
  { $match: { member_profile: { $exists: true, $ne: null } } },
  {
    $lookup: {
      from: "membership_plans",
      localField: "member_profile.plan_id",
      foreignField: "_id",
      as: "planDoc"
    }
  },
  { $addFields: { plan_name: { $arrayElemAt: ["$planDoc.plan_name", 0] } } },
  { $project: { planDoc: 0 } }
]);
```

#### UPDATE (`updateOne` / `updateMany`)

```javascript
// Update nested field using dot notation + $set
db.persons.updateOne(
  { email: "ali.khan@gmail.com" },
  { $set: { "member_profile.membership_status": "FROZEN" } }
);

// Add a phone to embedded array (no duplicate)
db.persons.updateOne(
  { email: "ali.khan@gmail.com" },
  { $addToSet: { phones: "+92-321-9876543" } }
);

// Remove embedded subdocuments (e.g., removing member role while keeping staff)
db.persons.updateOne(
  { _id: ObjectId("...") },
  { $unset: { member_profile: "", staff_member_perk: "" } }
);

// Update many (release any locker assigned to a member)
db.lockers.updateMany(
  { assigned_member_id: ObjectId("...") },
  { $set: { assigned_member_id: null } }
);
```

#### DELETE (`deleteOne` / `deleteMany`)

```javascript
// Delete one document
db.persons.deleteOne({ email: "ali.khan@gmail.com" });

// Delete many related documents (manual cascade in MongoDB!)
db.attendance_logs.deleteMany({ member_id: ObjectId("...") });
db.class_enrollments.deleteMany({ member_id: ObjectId("...") });
db.payments.deleteMany({ payer_type: "MEMBER", payer_ref_id: ObjectId("...") });
```

### Lab Pipelines (`database/mongo/03_lab_queries.js`)

1. **Join >= 3 collections:** `class_enrollments` -> `$lookup` `persons` (member) -> `$lookup` `workout_classes` -> `$lookup` `persons` (trainer) -> `$project` -> `$sort`.
2. **Multi-stage aggregation:** `$match` (`status: 'PAID'`) -> `$lookup` `membership_plans` -> `$unwind` -> `$group` (by `plan_name` & `payer_type`, with `$sum` and `$avg`) -> `$project` (`$round`) -> `$sort`.

### Common MongoDB Query Operators Cheat Sheet

- Comparison: `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`
- Logical: `$and`, `$or`, `$not`
- Element: `$exists`, `$type`
- Update: `$set`, `$unset`, `$inc`, `$push`, `$addToSet`, `$pull`
- Aggregation stages: `$match`, `$lookup`, `$unwind`, `$group`, `$project`, `$addFields`, `$sort`, `$limit`

---

## 5. SQL vs NoSQL in This Project (Side-by-Side)

| Concept | PostgreSQL (SQL) | MongoDB (NoSQL) |
| :--- | :--- | :--- |
| Container unit | Table (18 tables) | Collection (9 collections) |
| Row / Entry | Row (tuple) | Document (BSON/JSON) |
| Primary key | `SERIAL` integer (`person_id`) | `ObjectId` (`_id`) |
| Schema enforcement | Strict DDL (`CREATE TABLE`, `CHECK`, `FK`) | Native `$jsonSchema` validators + indexes |
| Multi-valued (`phones`, `certifications`) | Separate tables (`person_phones`, `trainer_certifications`) | Embedded arrays inside `persons` |
| Joins | `JOIN ... ON ...` | `$lookup` in `aggregate()` |
| Union (`payers`) | Dedicated `payers` table + exclusive-arc `CHECK` | `payer_type` + `payer_ref_id` on `payments` |
| 1:1 locker constraint | `UNIQUE` nullable FK (`assigned_member_id`) | Partial unique index (`{ $type: 'objectId' }`) |
| Cascading delete | Automatic via `ON DELETE CASCADE` / `SET NULL` | Done in app code (`Promise.all` with `deleteMany` / `updateMany` in `members.mongo.repo.ts`) |
| Create | `INSERT INTO ... VALUES ...` | `insertOne()` / `insertMany()` |
| Read | `SELECT ... FROM ... WHERE ...` | `find()` / `findOne()` / `aggregate()` |
| Update | `UPDATE ... SET ... WHERE ...` | `updateOne()` / `updateMany()` with `$set` |
| Delete | `DELETE FROM ... WHERE ...` | `deleteOne()` / `deleteMany()` |

---

## 6. How to Run & Demo Tomorrow

```bash
# 1. Start both databases in Docker
docker compose up -d

# 2. (Only if fresh/reset) Initialize & seed SQL and MongoDB
npm run db:sql:init
npm run db:mongo:init
npm run db:mongo:seed

# 3. Run the app
npm run dev
# Open http://localhost:3000
```

Quick viva demo flow:
1. Log in with `admin` / `Admin@123`.
2. Show Dashboard in **SQL** mode (`Engine: PostgreSQL (SQL)`).
3. Add a member in `/members` (with 2 phone numbers).
4. Toggle to **MongoDB** mode in the topbar — point out the new member does **not** appear there, proving two independent databases.
5. Add a member in **MongoDB** mode and show it in Compass or `mongosh`.
6. Show a `FROZEN`/`EXPIRED` member can only change status (edit lock returns `409`).
7. Show 1:1 locker assignment in `/plans-lockers` and monthly billing generation in `/payments`.
8. Optionally run `database/sql/03_lab_queries.sql` in `psql` and `database/mongo/03_lab_queries.js` in `mongosh` to prove the required lab queries live.

---

## 7. Likely Viva Questions & Short Answers

### App Architecture & Security

1. **Why do you only have one backend for both SQL and NoSQL?**
   Using the Repository Pattern (`src/repos/factory.ts`). Both `Sql*Repo` and `Mongo*Repo` implement the same TypeScript interfaces and return the same DTO shapes, so the frontend just calls `/api/sql/...` or `/api/mongo/...` with zero UI duplication.

2. **Why raw `pg` instead of Prisma/Sequelize?**
   To keep full transparency and control over raw SQL, BCNF schema constraints, composite FKs, `CHECK` constraints, transactions, and lab queries.

3. **How do you prevent SQL injection?**
   Parameterized queries (`$1, $2, ...`) everywhere in `pg`. User input is never concatenated into SQL strings.

4. **How does authentication work?**
   Passwords are hashed with `bcryptjs` (salt rounds: 10). On login, `jose` signs an HS256 JWT stored in an `HttpOnly`, `SameSite=Lax` cookie (`gym_auth_token`). `src/proxy.ts` guards dashboard pages, and `requireAuth()` guards every `/api/[db]/*` route (except `/health`).

5. **Why does toggling SQL/Mongo not log you out?**
   Because JWT authentication is stateless; the signed token lives in the cookie and is valid for both engines since both DBs share the same seeded accounts and `JWT_SECRET`.

### Relational / SQL / EER / Normalization

6. **How did you prove your schema is in BCNF?**
   Every non-trivial functional dependency `X -> Y` has `X` as a superkey. Multi-valued attributes (`phones`, `certifications`) were split out for 1NF; plan details (`monthly_fee`, `duration_months`) live in `membership_plans` to remove transitive dependencies.

7. **How is Disjoint (`d`) specialization enforced in PostgreSQL without triggers?**
   `staff` has `UNIQUE(person_id, staff_role)`. Each subtype table (`trainers`, `receptionists`, `facility_managers`) has a `CHECK` locking `staff_role` to its own constant (e.g. `'TRAINER'`) and a composite `FOREIGN KEY (person_id, staff_role)` referencing `staff`. A person can never exist in two subtype tables at once.

8. **How is Overlapping (`O`) + Multiple Inheritance enforced?**
   Both `members` and `staff` reference `persons(person_id)` as their PK/FK, so a person can be both. `staff_members` has `person_id` as its PK with **two** foreign keys: one to `staff(person_id)` and one to `members(person_id)`.

9. **How is the Union / Category (`U`) `Payer` enforced?**
   The `payers` table has nullable `member_id` and `sponsor_id` FKs plus an exclusive-arc `CHECK` constraint guaranteeing exactly one is `NOT NULL` matching `payer_type`.

10. **What happens if creating a member fails on the 3rd insert (e.g., locker already occupied)?**
    Because `SqlMembersRepo.create()` runs inside `withPgTransaction()`, PostgreSQL executes `ROLLBACK`, so no partial/orphan row is left in `persons`, `person_phones`, `members`, or `payers`.

11. **What is the difference between `WHERE` and `HAVING`?**
    `WHERE` filters rows **before** `GROUP BY`; `HAVING` filters grouped results **after** aggregation (e.g., `HAVING SUM(pay.amount) > (SELECT AVG(amount) ...)` in Query 3).

12. **What is the difference between `INNER JOIN` and `LEFT JOIN`?**
    `INNER JOIN` returns only matching rows from both tables. `LEFT JOIN` keeps all rows from the left table and fills `NULL` when there is no match (used for optional `lockers` and optional `staff` status on members).

13. **What is the difference between `ON DELETE CASCADE`, `RESTRICT`, and `SET NULL`?**
    - `CASCADE`: deleting parent deletes child rows (e.g. `persons` -> `person_phones`).
    - `RESTRICT`: blocks deleting parent if children exist (e.g. `membership_plans` -> `members`).
    - `SET NULL`: sets child FK to `NULL` (e.g. deleting a member frees `lockers.assigned_member_id`).

14. **Why did you use `INTERSECT` in Query 4?**
    To find `person_id`s appearing in both `members` and `staff`, directly proving Overlapping (`O`) specialization.

### MongoDB / NoSQL

15. **When did you embed vs reference in MongoDB?**
    - **Embed** data that belongs strictly to one document and is always read with it (`phones[]`, `member_profile`, `staff_profile`, `certifications[]`).
    - **Reference** (`ObjectId`) shared or unbounded data (`membership_plans`, `attendance_logs`, `workout_classes`, `class_enrollments`, `payments`).

16. **If MongoDB is schemaless, how do you enforce constraints?**
    With native `$jsonSchema` validators on collections (`validationLevel: 'strict'`, `validationAction: 'error'`) plus unique/partial/compound indexes in `database/mongo/01_init_validators.js`.

17. **Why did `lockers.assigned_member_id` need a *partial* unique index instead of a normal unique index?**
    A normal unique index only allows **one** document with `null`. Using `partialFilterExpression: { assigned_member_id: { $type: 'objectId' } }` allows many unassigned (`null`) lockers while still preventing two lockers from pointing to the same member.

18. **How does MongoDB do joins?**
    Using the `$lookup` stage inside `aggregate()` (equivalent to a SQL `LEFT OUTER JOIN`), usually followed by `$unwind` or `$arrayElemAt`.

19. **Does MongoDB automatically cascade deletes like SQL?**
    No. In `MongoMembersRepo.delete()`, we manually clean up `lockers`, `attendance_logs`, `class_enrollments`, and `payments` using `Promise.all(...)` before deleting or unsetting the member profile.

20. **Why did you use `$unset` instead of `deleteOne` when deleting a member who is also staff?**
    To preserve the person's `staff_profile` (Overlapping `O` role). `$unset` removes only `member_profile` and `staff_member_perk` from the document.
