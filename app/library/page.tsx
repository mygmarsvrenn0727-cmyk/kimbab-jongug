import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/back-end/auth';
import ReadingApp from '@/front-end/reading-app';

async function Library() {
  const session = await getSession();
  if (!session?.user) redirect('/');
  return <ReadingApp user={session.user.name ?? 'Уншигч'} />;
}

export default function LibraryPage() {
  return (
    <Suspense fallback={<main className="reader" role="status">Номын санг нээж байна…</main>}>
      <Library />
    </Suspense>
  );
}
