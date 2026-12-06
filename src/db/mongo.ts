import { MongoClient, ObjectId, type Db } from 'mongodb';
import { AppError } from '@/lib/errors';

const globalForMongo = globalThis as unknown as {
  __gymMongoClientPromise?: Promise<MongoClient>;
};

function createMongoClientPromise(): Promise<MongoClient> {
  const uri =
    process.env.MONGODB_URI ||
    'mongodb://gym_admin:gym_pass@localhost:27017/gym_nosql?authSource=admin';

  const client = new MongoClient(uri, {
    maxPoolSize: 15,
    serverSelectionTimeoutMS: 5_000,
  });

  return client.connect();
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!globalForMongo.__gymMongoClientPromise) {
    globalForMongo.__gymMongoClientPromise = createMongoClientPromise().catch((err) => {
      globalForMongo.__gymMongoClientPromise = undefined;
      throw err;
    });
  }
  return globalForMongo.__gymMongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db('gym_nosql');
}

export function toObjectId(id: string, fieldName = 'id'): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new AppError(400, 'INVALID_ID', `Invalid MongoDB ObjectId for ${fieldName}: "${id}".`);
  }
  return new ObjectId(id);
}
