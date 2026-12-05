
'use server';

import { CredentialsSignin } from 'next-auth';
import { signIn, signOut } from '@/back-end/auth';
import { createAccount, readCredentials } from '@/back-end/accounts';

const unavailable = 'Үйлчилгээ түр боломжгүй байна. Дараа дахин оролдоно уу.';
const invalidLogin = 'Имэйл эсвэл нууц үг буруу байна.';
const registeredMessage = 'Бүртгэл үүслээ. Нэвтрэх хэсгээс дахин оролдоно уу.';
const missingSecret = 'Серверийн тохиргоо дутуу байна. .env.local файлд AUTH_SECRET тохируулна уу.';
const missingMongoUri = 'Серверийн тохиргоо дутуу байна. .env.local файлд MONGODB_URI тохируулна уу.';

export async function submitCredentials(register: boolean, data: FormData) {
  if (typeof register !== 'boolean' || !(data instanceof FormData)) {
    return invalidLogin;
  }

  const credentials = readCredentials(
    data.get('email'),
    data.get('password')
  );

  if (!credentials) {
    return register
      ? 'Зөв имэйл, 8-аас доошгүй тэмдэгттэй, 72 байтаас хэтрэхгүй нууц үг оруулна уу.'
      : invalidLogin;
  }

  if (!process.env.AUTH_SECRET?.trim()) {
    return missingSecret;
  }

  if (!process.env.MONGODB_URI?.trim()) {
    return missingMongoUri;
  }

  const { email, password } = credentials;
  let registered = false;

  try {
    if (register) {
      const nameValue = data.get('name');

      const name = typeof nameValue === 'string'
        ? nameValue.trim()
        : '';

      if (
        !name ||
        name.length > 50 ||
        /[\u0000-\u001f\u007f]/u.test(name)
      ) {
        return 'Нэрээ 1–50 тэмдэгтээр оруулна уу.';
      }

      registered = await createAccount(name, email, password);

      if (!registered) {
        return 'Энэ имэйл бүртгэлтэй байна. Нэвтрэх хэсгийг сонгоно уу.';
      }
    }

    const destination = await signIn('credentials', {
      email,
      password,
      redirect: false,
      redirectTo: '/library'
    });

    if (new URL(destination).pathname === '/library') {
      return null;
    }

    return registered ? registeredMessage : unavailable;

  } catch (error) {
    if (registered) {
      return registeredMessage;
    }

    if (error instanceof CredentialsSignin) {
      if (error.code === 'rate_limited') {
        return 'Хэт олон удаа оролдлоо. 15 минутын дараа дахин оролдоно уу.';
      }

      if (error.code === 'credentials') {
        return invalidLogin;
      }
    }

    return unavailable;
  }
}

export async function endSession() {
  if (!process.env.AUTH_SECRET?.trim()) {
    return missingSecret;
  }

  const failure = 'Системээс гарч чадсангүй. Дахин оролдоно уу.';

  try {
    const result: unknown = await signOut({
      redirect: false,
      redirectTo: '/'
    });

    if (
      !result ||
      typeof result !== 'object' ||
      !('redirect' in result) ||
      typeof result.redirect !== 'string'
    ) {
      return failure;
    }

    return new URL(result.redirect).pathname === '/'
      ? null
      : failure;

  } catch {
    return failure;
  }
}
