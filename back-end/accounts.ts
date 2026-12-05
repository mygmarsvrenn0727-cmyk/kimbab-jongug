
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

const BCRYPT_COST = 12;
const LOGIN_LIMIT = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

const DUMMY_HASH =
  '$2b$12$bxELLmfPYtnf4DDG5re/qey6/heLnpbWPvAfOIi3aVYnVMwEBVILe';

let emailIndex: Promise<string> | undefined;
let attemptIndex: Promise<string> | undefined;

export function readCredentials(
  emailValue: unknown,
  passwordValue: unknown,
) {
  if (
    typeof emailValue !== 'string' ||
    typeof passwordValue !== 'string'
  ) {
    return null;
  }

  const email = emailValue.trim().toLowerCase();
  const password = passwordValue;

  const emailPattern =
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

  const validEmail =
    email.length <= 254 && emailPattern.test(email);

  const validPassword =
    password.length >= 8 &&
    password.length <= 72 &&
    !truncates(password);

  if (!validEmail || !validPassword) {
    return null;
  }

  return { email, password };
}

export async function createAccount(
  name: string,
  email: string,
  password: string,
) {
  const database = await getDatabase();
  const users = database.collection<User>('users');

  if (!emailIndex) {
    emailIndex = users
      .createIndex({ email: 1 }, { unique: true })
      .catch((error: unknown) => {
        emailIndex = undefined;
        throw error;
      });
  }

  await emailIndex;

  const existingUser = await users.findOne(
    { email },
    { projection: { _id: 1 } },
  );

  if (existingUser) {
    return false;
  }

  const passwordHash = await hash(password, BCRYPT_COST);

  try {
    await users.insertOne({
      name,
      email,
      passwordHash,
      createdAt: new Date(),
    });

    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return false;
    }

    throw error;
  }
}

async function allowLogin(email: string) {
  const database = await getDatabase();
  const attempts = database.collection<LoginAttempt>('login_attempts');

  if (!attemptIndex) {
    attemptIndex = attempts
      .createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      )
      .catch((error: unknown) => {
        attemptIndex = undefined;
        throw error;
      });
  }

  await attemptIndex;

  const window = Math.floor(Date.now() / LOGIN_WINDOW_MS);

  const id = createHash('sha256')
    .update(`${window}:${email}`)
    .digest('hex');

  const expiresAt = new Date((window + 1) * LOGIN_WINDOW_MS);

  const attempt = await attempts.findOneAndUpdate(
    { _id: id },
    {
      $inc: { count: 1 },
      $setOnInsert: { expiresAt },
    },
    {
      upsert: true,
      returnDocument: 'after',
    },
  );

  return attempt !== null && attempt.count <= LOGIN_LIMIT;
}

export async function authenticateAccount(
  email: string,
  password: string,
) {
  const allowed = await allowLogin(email);

  if (!allowed) {
    return { status: 'rate-limited' } as const;
  }

  const database = await getDatabase();
  const users = database.collection<User>('users');

  const user = await users.findOne({ email });

  const passwordMatches = await compare(
    password,
    user?.passwordHash ?? DUMMY_HASH,
  );

  if (!user || !passwordMatches) {
    return { status: 'invalid' } as const;
  }

  return {
    status: 'authenticated',
    user: {
      id: user._id.toHexString(),
      name: user.name,
      email: user.email,
    },
  } as const;
}
