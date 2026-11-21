import type { Metadata } from 'next';
import '@/front-end/globals.css';
export const metadata: Metadata = {
  title: 'ReadBook — Үлгэрээр солонгос хэл суръя',
  description: 'Солонгос үлгэрийн ном сонгон уншиж, монгол орчуулгатай танилцаарай.',
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="mn"><body>{children}</body></html>;
}
