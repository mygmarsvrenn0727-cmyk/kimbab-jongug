import 'server-only';

import { MongoClient } from 'mongodb';

const mongo = globalThis as typeof globalThis & {
  readbookMongoConnection?: Promise<MongoClient>;
};

export async function getDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Missing MONGODB_URI. Set it in .env.local.');

  mongo.readbookMongoConnection ??= new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
  }).connect().catch((error: unknown) => {
    delete mongo.readbookMongoConnection;
    throw error;
  });

  return (await mongo.readbookMongoConnection).db('readbook');
}
