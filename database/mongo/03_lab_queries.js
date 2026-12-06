// ============================================================================
// Gym Management System — Mandatory Part-VI MongoDB MQL Aggregation Pipelines
// CSC371 Database Systems-I Lab Final
// Usage: mongosh "mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin" 03_lab_queries.js
// ============================================================================

const targetDb = db.getSiblingDB('gym_nosql');

// ----------------------------------------------------------------------------
// Query 1 (mongo_join_3_collections): Join >= 3 Collections
// English: Retrieve all class enrollments along with the enrolled member's
// full name, the workout class name and category, and the assigned trainer's
// name.
// ----------------------------------------------------------------------------
print('=== Part-VI Query 1: mongo_join_3_collections ===');
const q1Result = targetDb.class_enrollments.aggregate([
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
]).toArray();
printjson(q1Result);

// ----------------------------------------------------------------------------
// Query 2 (mongo_multi_stage_agg): Multi-Stage Aggregation Across Collections
// English: Compute total collected revenue, transaction count, and average
// ticket size grouped by Membership Plan and Payer Type (Member vs. Corporate
// Sponsor) for all PAID payments, sorted by revenue descending.
// ----------------------------------------------------------------------------
print('=== Part-VI Query 2: mongo_multi_stage_agg ===');
const q2Result = targetDb.payments.aggregate([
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
]).toArray();
printjson(q2Result);
