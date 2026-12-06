import { queryPg } from '@/db/postgres';
import { AppError } from '@/lib/errors';
import type { LabQueryResultDTO } from '@/types/gym';
import type { IQueriesRepo } from '@/repos/types';

interface SqlLabQueryDef {
  title: string;
  englishPrompt: string;
  rawQuery: string;
}

const SQL_LAB_QUERIES: Record<string, SqlLabQueryDef> = {
  sql_join_3_tables: {
    title: 'Active Members Enrolled in Workout Classes (Join >= 3 Tables)',
    englishPrompt:
      'Retrieve all active members currently enrolled in workout classes, displaying member full name, membership plan name, workout class name, schedule day, and assigned trainer name.',
    rawQuery: `SELECT
    mp_person.person_id AS member_id,
    mp_person.full_name AS member_name,
    pl.plan_name AS plan_name,
    wc.class_name AS class_name,
    wc.category AS category,
    wc.schedule_day AS schedule_day,
    TO_CHAR(wc.start_time, 'HH24:MI') AS start_time,
    tr_person.full_name AS trainer_name
FROM members m
JOIN persons mp_person ON mp_person.person_id = m.person_id
JOIN membership_plans pl ON pl.plan_id = m.plan_id
JOIN class_enrollments ce ON ce.member_id = m.person_id
JOIN workout_classes wc ON wc.class_id = ce.class_id
JOIN trainers t ON t.person_id = wc.trainer_id
JOIN persons tr_person ON tr_person.person_id = t.person_id
WHERE m.membership_status = 'ACTIVE'
  AND ce.status = 'ENROLLED'
ORDER BY mp_person.full_name, wc.schedule_day, wc.start_time;`,
  },
  sql_join_group_agg: {
    title: 'Revenue & Invoice Metrics per Membership Plan (Join + GROUP BY + Aggregation)',
    englishPrompt:
      'Calculate the total revenue collected, average payment amount, and number of paid invoices for each membership plan, sorted by highest total revenue.',
    rawQuery: `SELECT
    pl.plan_id AS plan_id,
    pl.plan_name AS plan_name,
    COUNT(pay.payment_id)::INT AS paid_invoices,
    ROUND(SUM(pay.amount), 2)::FLOAT AS total_revenue,
    ROUND(AVG(pay.amount), 2)::FLOAT AS avg_payment_amount
FROM membership_plans pl
JOIN payments pay ON pay.plan_id = pl.plan_id
WHERE pay.status = 'PAID'
GROUP BY pl.plan_id, pl.plan_name
ORDER BY total_revenue DESC;`,
  },
  sql_subquery: {
    title: 'High-Value Active Members Above Average Payment (Subquery)',
    englishPrompt:
      'Find all active members whose total paid amount is strictly greater than the average payment amount across all paid transactions.',
    rawQuery: `SELECT
    p.person_id AS member_id,
    p.full_name AS full_name,
    p.email AS email,
    pl.plan_name AS plan_name,
    ROUND(SUM(pay.amount), 2)::FLOAT AS total_paid_amount
FROM members m
JOIN persons p ON p.person_id = m.person_id
JOIN membership_plans pl ON pl.plan_id = m.plan_id
JOIN payers py ON py.member_id = m.person_id AND py.payer_type = 'MEMBER'
JOIN payments pay ON pay.payer_id = py.payer_id
WHERE m.membership_status = 'ACTIVE'
  AND pay.status = 'PAID'
GROUP BY p.person_id, p.full_name, p.email, pl.plan_name
HAVING SUM(pay.amount) > (
    SELECT AVG(amount)
    FROM payments
    WHERE status = 'PAID'
)
ORDER BY total_paid_amount DESC;`,
  },
  sql_set_operator: {
    title: 'Dual-Role Staff Members (Set Operator INTERSECT)',
    englishPrompt:
      'List the person_id, full_name, and email of all individuals who are BOTH Gym Staff and Gym Members (proving Overlapping O & Multiple Inheritance).',
    rawQuery: `SELECT p.person_id, p.full_name, p.email
FROM persons p
JOIN members m ON m.person_id = p.person_id
INTERSECT
SELECT p.person_id, p.full_name, p.email
FROM persons p
JOIN staff s ON s.person_id = p.person_id
ORDER BY person_id;`,
  },
};

export class SqlQueriesRepo implements IQueriesRepo {
  async runLabQuery(queryKey: string): Promise<LabQueryResultDTO> {
    const def = SQL_LAB_QUERIES[queryKey];
    if (!def) {
      throw new AppError(
        404,
        'QUERY_NOT_FOUND',
        `Unknown SQL lab queryKey "${queryKey}". Valid keys: ${Object.keys(SQL_LAB_QUERIES).join(', ')}.`
      );
    }

    const start = performance.now();
    const res = await queryPg<Record<string, unknown>>(def.rawQuery);
    const executionMs = Math.max(1, Math.round(performance.now() - start));

    return {
      queryKey,
      engine: 'sql',
      title: def.title,
      englishPrompt: def.englishPrompt,
      rawQuery: def.rawQuery,
      rows: res.rows,
      executionMs,
    };
  }
}
