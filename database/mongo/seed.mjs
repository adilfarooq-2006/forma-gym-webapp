import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EJSON } from 'bson';
import { MongoClient } from 'mongodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.join(__dirname, '02_seed_data.json');

const uri =
  process.env.MONGODB_URI ||
  'mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin';

async function main() {
  const raw = fs.readFileSync(seedPath, 'utf8');
  const parsed = EJSON.parse(raw, { relaxed: false });
  const client = new MongoClient(uri);

  try {
    await client.connect();
    const db = client.db('gym_nosql');

    const collectionOrder = [
      'membership_plans',
      'persons',
      'lockers',
      'attendance_logs',
      'workout_classes',
      'class_enrollments',
      'corporate_sponsors',
      'payments',
      'user_accounts',
    ];

    for (const colName of collectionOrder) {
      const docs = parsed[colName] || [];
      const col = db.collection(colName);
      let upserted = 0;
      for (const doc of docs) {
        await col.replaceOne({ _id: doc._id }, doc, { upsert: true });
        upserted += 1;
      }
      console.log(`Seeded ${colName}: ${upserted} documents`);
    }

    console.log('MongoDB seed complete.');
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error('MongoDB seed failed:', err);
  process.exit(1);
});
