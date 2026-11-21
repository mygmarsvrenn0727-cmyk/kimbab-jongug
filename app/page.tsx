import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/back-end/auth';
import ReadingApp from '@/front-end/reading-app';

async function Login() {
  const session = await getSession();
  if (session?.user) redirect('/library');
  return <ReadingApp />;
}

export default function Home() {
  return <Suspense><Login /></Suspense>;
}
