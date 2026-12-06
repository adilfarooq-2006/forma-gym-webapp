import type { Document } from 'mongodb';
import { getMongoDb } from '@/db/mongo';
import { AppError } from '@/lib/errors';
import type { LabQueryResultDTO } from '@/types/gym';
import type { IQueriesRepo } from '@/repos/types';

interface MongoLabQueryDef {
  collection: string;
  title: string;
  englishPrompt: string;
  pipeline: Document[];
  rawQuery: string;
}

const MONGO_LAB_QUERIES: Record<string, MongoLabQueryDef> = {
  mongo_join_3_collections: {
    collection: 'class_enrollments',
    title: 'Class Enrollments with Member, Class & Trainer Details (Join >= 3 Collections)',
    englishPrompt:
      "Retrieve all class enrollments along with the enrolled member's full name, the workout class name and category, and the assigned trainer's name.",
    pipeline: [
      {
        $lookup: {
          from: 'persons',
          localField: 'member_id',
          foreignField: '_id',
          as: 'memberDoc',
        },
      },
      { $unwind: '$memberDoc' },
      {
        $lookup: {
          from: 'workout_classes',
          localField: 'class_id',
          foreignField: '_id',
          as: 'classDoc',
        },
      },
      { $unwind: '$classDoc' },
      {
        $lookup: {
          from: 'persons',
          localField: 'classDoc.trainer_id',
          foreignField: '_id',
          as: 'trainerDoc',
        },
      },
      { $unwind: '$trainerDoc' },
      {
        $project: {
          _id: 0,
          enrollment_status: '$status',
          enrolled_at: '$enrolled_at',
          member_name: '$memberDoc.full_name',
          class_name: '$classDoc.class_name',
          category: '$classDoc.category',
          schedule_day: '$classDoc.schedule_day',
          trainer_name: '$trainerDoc.full_name',
        },
      },
      { $sort: { member_name: 1, class_name: 1 } },
    ],
    rawQuery: `db.class_enrollments.aggregate([
  { $lookup: { from: "persons", localField: "member_id", foreignField: "_id", as: "memberDoc" } },
  { $unwind: "$memberDoc" },
  { $lookup: { from: "workout_classes", localField: "class_id", foreignField: "_id", as: "classDoc" } },
  { $unwind: "$classDoc" },
  { $lookup: { from: "persons", localField: "classDoc.trainer_id", foreignField: "_id", as: "trainerDoc" } },
  { $unwind: "$trainerDoc" },
  { $project: {
      _id: 0,
      enrollment_status: "$status",
      enrolled_at: "$enrolled_at",
      member_name: "$memberDoc.full_name",
      class_name: "$classDoc.class_name",
      category: "$classDoc.category",
      schedule_day: "$classDoc.schedule_day",
      trainer_name: "$trainerDoc.full_name"
  }},
  { $sort: { member_name: 1, class_name: 1 } }
])`,
  },
  mongo_multi_stage_agg: {
    collection: 'payments',
    title: 'Revenue Breakdown by Membership Plan & Payer Type (Multi-Stage Aggregation)',
    englishPrompt:
      'Compute total collected revenue, transaction count, and average ticket size grouped by Membership Plan and Payer Type (Member vs. Corporate Sponsor) for all PAID payments, sorted by revenue descending.',
    pipeline: [
      { $match: { status: 'PAID' } },
      {
        $lookup: {
          from: 'membership_plans',
          localField: 'plan_id',
          foreignField: '_id',
          as: 'planDoc',
        },
      },
      { $unwind: '$planDoc' },
      {
        $group: {
          _id: {
            planName: '$planDoc.plan_name',
            payerType: '$payer_type',
          },
          totalRevenue: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          avgTicketSize: { $avg: '$amount' },
        },
      },
      {
        $project: {
          _id: 0,
          plan_name: '$_id.planName',
          payer_type: '$_id.payerType',
          transaction_count: '$transactionCount',
          total_revenue: { $round: ['$totalRevenue', 2] },
          avg_ticket_size: { $round: ['$avgTicketSize', 2] },
        },
      },
      { $sort: { total_revenue: -1, plan_name: 1 } },
    ],
    rawQuery: `db.payments.aggregate([
  { $match: { status: "PAID" } },
  { $lookup: { from: "membership_plans", localField: "plan_id", foreignField: "_id", as: "planDoc" } },
  { $unwind: "$planDoc" },
  { $group: {
      _id: { planName: "$planDoc.plan_name", payerType: "$payer_type" },
      totalRevenue: { $sum: "$amount" },
      transactionCount: { $sum: 1 },
      avgTicketSize: { $avg: "$amount" }
  }},
  { $project: {
      _id: 0,
      plan_name: "$_id.planName",
      payer_type: "$_id.payerType",
      transaction_count: "$transactionCount",
      total_revenue: { $round: ["$totalRevenue", 2] },
      avg_ticket_size: { $round: ["$avgTicketSize", 2] }
  }},
  { $sort: { total_revenue: -1, plan_name: 1 } }
])`,
  },
};

export class MongoQueriesRepo implements IQueriesRepo {
  async runLabQuery(queryKey: string): Promise<LabQueryResultDTO> {
    const def = MONGO_LAB_QUERIES[queryKey];
    if (!def) {
      throw new AppError(
        404,
        'QUERY_NOT_FOUND',
        `Unknown MongoDB lab queryKey "${queryKey}". Valid keys: ${Object.keys(MONGO_LAB_QUERIES).join(', ')}.`
      );
    }

    const db = await getMongoDb();
    const start = performance.now();
    const rows = await db.collection(def.collection).aggregate(def.pipeline).toArray();
    const executionMs = Math.max(1, Math.round(performance.now() - start));

    return {
      queryKey,
      engine: 'mongo',
      title: def.title,
      englishPrompt: def.englishPrompt,
      rawQuery: def.rawQuery,
      rows: rows.map((row) => {
        const normalized: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          normalized[k] = v instanceof Date ? v.toISOString() : v;
        }
        return normalized;
      }),
      executionMs,
    };
  }
}
