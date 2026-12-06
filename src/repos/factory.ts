import type { DbEngine } from '@/types/gym';
import type { IGymRepositories } from '@/repos/types';
import { SqlAuthRepo } from '@/repos/sql/auth.sql.repo';
import { SqlMembersRepo } from '@/repos/sql/members.sql.repo';
import { SqlStaffRepo } from '@/repos/sql/staff.sql.repo';
import { SqlPlansRepo } from '@/repos/sql/plans.sql.repo';
import { SqlLockersRepo } from '@/repos/sql/lockers.sql.repo';
import { SqlAttendanceRepo } from '@/repos/sql/attendance.sql.repo';
import { SqlClassesRepo } from '@/repos/sql/classes.sql.repo';
import { SqlPaymentsRepo } from '@/repos/sql/payments.sql.repo';
import { SqlQueriesRepo } from '@/repos/sql/queries.sql.repo';
import { MongoAuthRepo } from '@/repos/mongo/auth.mongo.repo';
import { MongoMembersRepo } from '@/repos/mongo/members.mongo.repo';
import { MongoStaffRepo } from '@/repos/mongo/staff.mongo.repo';
import { MongoPlansRepo } from '@/repos/mongo/plans.mongo.repo';
import { MongoLockersRepo } from '@/repos/mongo/lockers.mongo.repo';
import { MongoAttendanceRepo } from '@/repos/mongo/attendance.mongo.repo';
import { MongoClassesRepo } from '@/repos/mongo/classes.mongo.repo';
import { MongoPaymentsRepo } from '@/repos/mongo/payments.mongo.repo';
import { MongoQueriesRepo } from '@/repos/mongo/queries.mongo.repo';

const sqlRepos: IGymRepositories = {
  auth: new SqlAuthRepo(),
  members: new SqlMembersRepo(),
  staff: new SqlStaffRepo(),
  plans: new SqlPlansRepo(),
  lockers: new SqlLockersRepo(),
  attendance: new SqlAttendanceRepo(),
  classes: new SqlClassesRepo(),
  payments: new SqlPaymentsRepo(),
  queries: new SqlQueriesRepo(),
};

const mongoRepos: IGymRepositories = {
  auth: new MongoAuthRepo(),
  members: new MongoMembersRepo(),
  staff: new MongoStaffRepo(),
  plans: new MongoPlansRepo(),
  lockers: new MongoLockersRepo(),
  attendance: new MongoAttendanceRepo(),
  classes: new MongoClassesRepo(),
  payments: new MongoPaymentsRepo(),
  queries: new MongoQueriesRepo(),
};

export function getRepositories(engine: DbEngine): IGymRepositories {
  return engine === 'sql' ? sqlRepos : mongoRepos;
}
