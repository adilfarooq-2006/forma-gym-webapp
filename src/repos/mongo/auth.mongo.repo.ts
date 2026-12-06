import { getMongoDb, toObjectId } from '@/db/mongo';
import type { AuthRole, DashboardSummaryDTO, EngineHealthDTO } from '@/types/gym';
import type { AuthAccountRecord, IAuthRepo } from '@/repos/types';
import type { ObjectId } from 'mongodb';

interface UserAccountDoc {
  _id: ObjectId;
  person_id: ObjectId;
  username: string;
  password_hash: string;
  role: AuthRole;
  is_active: boolean;
}

interface PersonBasicDoc {
  _id: ObjectId;
  full_name: string;
  email: string;
}

export class MongoAuthRepo implements IAuthRepo {
  private async hydrateAccount(doc: UserAccountDoc | null): Promise<AuthAccountRecord | null> {
    if (!doc) return null;
    const db = await getMongoDb();
    const person = await db.collection<PersonBasicDoc>('persons').findOne(
      { _id: doc.person_id, staff_profile: { $exists: true, $ne: null } },
      { projection: { full_name: 1, email: 1 } }
    );
    if (!person) return null;

    return {
      passwordHash: doc.password_hash,
      isActive: doc.is_active,
      user: {
        accountId: doc._id.toHexString(),
        personId: doc.person_id.toHexString(),
        username: doc.username,
        fullName: person.full_name,
        email: person.email,
        role: doc.role,
      },
    };
  }

  async findAccountByUsername(username: string): Promise<AuthAccountRecord | null> {
    const db = await getMongoDb();
    const doc = await db
      .collection<UserAccountDoc>('user_accounts')
      .findOne({ username });
    return this.hydrateAccount(doc);
  }

  async findAccountById(accountId: string): Promise<AuthAccountRecord | null> {
    const db = await getMongoDb();
    const doc = await db
      .collection<UserAccountDoc>('user_accounts')
      .findOne({ _id: toObjectId(accountId, 'accountId') });
    return this.hydrateAccount(doc);
  }

  async checkHealth(): Promise<EngineHealthDTO> {
    const start = performance.now();
    try {
      const db = await getMongoDb();
      await db.command({ ping: 1 });
      return {
        connected: true,
        engine: 'mongo',
        latencyMs: Math.max(1, Math.round(performance.now() - start)),
      };
    } catch {
      return {
        connected: false,
        engine: 'mongo',
        latencyMs: Math.round(performance.now() - start),
      };
    }
  }

  async getDashboardSummary(): Promise<DashboardSummaryDTO> {
    const db = await getMongoDb();
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [
      totalMembers,
      activeMembers,
      totalStaff,
      checkedInToday,
      occupiedLockers,
      totalLockers,
      revenueAgg,
      activeClasses,
    ] = await Promise.all([
      db.collection('persons').countDocuments({ member_profile: { $exists: true, $ne: null } }),
      db.collection('persons').countDocuments({ 'member_profile.membership_status': 'ACTIVE' }),
      db.collection('persons').countDocuments({ staff_profile: { $exists: true, $ne: null } }),
      db.collection('attendance_logs').countDocuments({ check_in_time: { $gte: startOfToday } }),
      db.collection('lockers').countDocuments({ assigned_member_id: { $ne: null } }),
      db.collection('lockers').countDocuments(),
      db
        .collection('payments')
        .aggregate<{ total: number }>([
          { $match: { status: 'PAID' } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ])
        .toArray(),
      db.collection('workout_classes').countDocuments(),
    ]);

    return {
      totalMembers,
      activeMembers,
      totalStaff,
      checkedInToday,
      occupiedLockers,
      totalLockers,
      totalRevenue: revenueAgg[0]?.total ?? 0,
      activeClasses,
    };
  }
}
