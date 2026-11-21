import 'server-only';

import { createHash } from 'node:crypto';
import { compare, hash, truncates } from 'bcryptjs';
import { MongoServerError } from 'mongodb';
import { getDatabase } from './mongodb';

type User = {
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
};

type LoginAttempt = {
  _id: string;
  count: number;
  expiresAt: Date;
};

let uniqueEmailIndex: Promise<string> | undefined;
let attemptExpiryIndex: Promise<string> | undefined;

const bcryptCost = 12;
const dummyHash = '$2b$12$bxELLmfPYtnf4DDG5re/qey6/heLnpbWPvAfOIi3aVYnVMwEBVILe';
const loginWindowMs = 15 * 60 * 1000;
const loginLimit = 10;

export function readCredentials(emailValue: unknown, password: unknown) {
  if (typeof emailValue !== 'string' || typeof password !== 'string') return null;

  const email = emailValue.trim().toLowerCase();
  if (
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ||
    password.length < 8 ||
    password.length > 72 ||
    truncates(password)
  ) return null;

  return { email, password };
}

export async function createAccount(name: string, email: string, password: string) {
  const users = (await getDatabase()).collection<User>('users');
  uniqueEmailIndex ??= users.createIndex({ email: 1 }, { unique: true }).catch((error: unknown) => {
    uniqueEmailIndex = undefined;
    throw error;
  });
  await uniqueEmailIndex;

  // The index also handles concurrent signups after this quick duplicate check.
  if (await users.findOne({ email }, { projection: { _id: 1 } })) return false;
  const passwordHash = await hash(password, bcryptCost);
  try {
    await users.insertOne({ name, email, passwordHash, createdAt: new Date() });
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return false;
    throw error;
  }
}

async function allowLogin(email: string) {
  const attempts = (await getDatabase()).collection<LoginAttempt>('login_attempts');
  attemptExpiryIndex ??= attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error: unknown) => {
    attemptExpiryIndex = undefined;
    throw error;
  });
  await attemptExpiryIndex;

  const window = Math.floor(Date.now() / loginWindowMs);
  const _id = createHash('sha256').update(`${window}:${email}`).digest('hex');
  const expiresAt = new Date((window + 1) * loginWindowMs);
  const attempt = await attempts.findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: 'after' },
  );
  return attempt !== null && attempt.count <= loginLimit;
}

export async function authenticateAccount(email: string, password: string) {
  if (!await allowLogin(email)) return { status: 'rate-limited' } as const;

  const users = (await getDatabase()).collection<User>('users');
  const user = await users.findOne({ email });
  // Do comparable bcrypt work even when the email has no account.
  const matches = await compare(password, user?.passwordHash ?? dummyHash);
  if (!user || !matches) return { status: 'invalid' } as const;

  return {
    status: 'authenticated',
    user: { id: user._id.toHexString(), name: user.name, email: user.email },
  } as const;
}
