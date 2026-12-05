
import 'server-only';

import { MongoClient } from 'mongodb';

const globalForMongo = globalThis as typeof globalThis & {
  readbookMongoConnection?: Promise<MongoClient>;
};

export async function getDatabase() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    throw new Error('Missing MONGODB_URI in .env.local');
  }

  if (!globalForMongo.readbookMongoConnection) {
    globalForMongo.readbookMongoConnection = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    })
      .connect()
      .catch((error: unknown) => {
        delete globalForMongo.readbookMongoConnection;
        throw error;
      });
  }

  const client = await globalForMongo.readbookMongoConnection;

  return client.db('readbook');
}
