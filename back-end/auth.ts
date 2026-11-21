import 'server-only';

import NextAuth, { AuthError, CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { connection } from 'next/server';
import { authenticateAccount, readCredentials } from '@/back-end/accounts';

class LoginRateLimited extends CredentialsSignin {
  code = 'rate_limited';
}

class LoginUnavailable extends CredentialsSignin {
  code = 'unavailable';
}

const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: '/' },
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
  logger: {
    error(error) {
      if (error instanceof CredentialsSignin) return;
      console.error('ReadBook authentication error', error instanceof AuthError ? error.type : 'UnknownError');
    },
  },
  providers: [
    Credentials({
      credentials: { email: {}, password: { type: 'password' } },
      async authorize(input) {
        const credentials = readCredentials(input.email, input.password);
        if (!credentials) return null;

        const result = await authenticateAccount(credentials.email, credentials.password).catch(() => {
          throw new LoginUnavailable();
        });
        if (result.status === 'rate-limited') throw new LoginRateLimited();
        return result.status === 'authenticated' ? result.user : null;
      },
    }),
  ],
});

export { handlers, signIn, signOut };

export async function getSession() {
  // Auth.js generates CSRF randomness, which must stay outside prerendering.
  await connection();
  return process.env.AUTH_SECRET?.trim() ? auth() : null;
}
