'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { books, type Book } from '@/data/books';

type Account = { name: string; email: string; salt: string; hash: string };
async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 100000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}

export default function ReadingApp({ screen = 'login' }: { screen?: 'login' | 'library' }) {
  const router = useRouter();
  const [user, setUser] = useState<string | null>(null);
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [book, setBook] = useState<Book | null>(null);
  const [page, setPage] = useState(0);
  const [translation, setTranslation] = useState(false);
  const [size, setSize] = useState(24);
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('Бүгд');
  const [finished, setFinished] = useState<string[]>([]);

  useEffect(() => {
    if (screen !== 'library') return;
    try {
      const session = JSON.parse(sessionStorage.getItem('readbook-session') ?? 'null');
      if (typeof session?.name === 'string' && session.name.trim()) {
        setUser(session.name);
      } else {
        router.replace('/');
      }
    } catch {
      router.replace('/');
    }
  }, [screen, router]);

  function signIn(name: string) {
    sessionStorage.setItem('readbook-session', JSON.stringify({ name }));
    router.push('/library');
  }

  function signOut() {
    sessionStorage.removeItem('readbook-session');
    setUser(null);
    setBook(null);
    setFinished([]);
    router.replace('/');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim().toLowerCase();
    const password = String(data.get('password'));
    const name = String(data.get('name') ?? '').trim();
    try {
      const accounts: Account[] = JSON.parse(localStorage.getItem('readbook-accounts') ?? '[]');
      const existing = accounts.find(a => a.email === email);
      if (register) {
        if (!name) { setError('Нэрээ оруулна уу.'); return; }
        if (existing) { setError('Энэ имэйл бүртгэлтэй байна. Нэвтрэх хэсгийг сонгоно уу.'); return; }
        const salt = crypto.randomUUID();
        const account = { name, email, salt, hash: await passwordHash(password, salt) };
        localStorage.setItem('readbook-accounts', JSON.stringify([...accounts, account]));
        signIn(name);
      } else {
        if (!existing || await passwordHash(password, existing.salt) !== existing.hash) {
          setError('Имэйл эсвэл нууц үг буруу байна. Шинэ хэрэглэгч бол бүртгүүлнэ үү.'); return;
        }
        signIn(existing.name);
      }
    } catch { setError('Бүртгэлийг хадгалж чадсангүй. Browser-ийн local storage зөвшөөрлийг шалгана уу.'); }
    finally { setBusy(false); }
  }
  function openBook(selected: Book) { setBook(selected); setPage(0); setTranslation(false); window.scrollTo(0, 0); }

  if (screen === 'library' && !user) {
    return <main className="reader" role="status">Номын санг нээж байна…</main>;
  }

  return <div className="app-shell">
    <header className="header">
      <Link className="brand" href={user ? "/library" : "/"} aria-label="ReadBook нүүр"><span className="brand-icon">책</span> readbook<span className="brand-dot">.</span></Link>
      <span className="header-caption">Нэг үлгэр. Нэг шинэ ертөнц.</span>
      {user && <div className="user-menu"><span>Сайн уу, {user}</span><button className="text-button" onClick={signOut}>Гарах ↗</button></div>}
      {!user && <span className="language">한국어 · Монгол</span>}
    </header>
    {!user ? <main className="auth-layout">
      <section className="welcome">
        <span className="eyebrow">СОЛОНГОС ХЭЛИЙГ ҮЛГЭРЭЭР</span>
        <h1>Хуудас бүрээс<br />шинэ ертөнцийг<br /><em>нээцгээе.</em></h1>
        <p className="intro">Дуртай үлгэрээ уншиж, шинэ үгтэй танилцан,<br className="desktop-break" /> солонгос хэлээ өдөр бүр нэг алхмаар ахиулаарай.</p>
        <div className="book-scene" aria-hidden="true"><div className="scene-star star-one">✦</div><div className="scene-star star-two">✧</div><div className="decor-book back-book"><span>한국 전래동화</span><b>해와 달</b><span className="cover-art">🌙</span></div><div className="decor-book front-book"><span>작은 이야기, 큰 세상</span><b>토끼와<br />거북이</b><span className="cover-art">🐢</span><small>READBOOK COLLECTION · 01</small></div><div className="scene-label">오늘도 한 페이지 🌿<br /><small>Өнөөдөр ч бас нэг хуудас</small></div></div>
        <div className="welcome-bottom"><span>✧ Анхан шатнаас эхлээрэй</span><span>가나다 Солонгос эх + орчуулга</span></div>
      </section>
      <section className="auth-side"><div className="auth-card">
        <span className="eyebrow">ТАНЫ БЯЦХАН НОМЫН САН</span>
        <h2>{register ? 'Аяллаа эхлүүлье' : 'Тавтай морилно уу'}</h2>
        <p>{register ? 'Бүртгэлээ үүсгээд анхны үлгэрээ сонгоорой.' : 'Нэвтрээд үлгэрийн ертөнцөөр аялаарай.'}</p>
        <div className="auth-tabs"><button className={!register ? 'active' : ''} onClick={() => { setRegister(false); setError(''); }}>Нэвтрэх</button><button className={register ? 'active' : ''} onClick={() => { setRegister(true); setError(''); }}>Бүртгүүлэх</button></div>
        <form onSubmit={submit} key={String(register)}>
          {register && <label>Таны нэр<input name="name" placeholder="Нэрээ оруулна уу" autoComplete="name" maxLength={50} required /></label>}
          <label>Имэйл хаяг<input name="email" type="email" placeholder="hello@example.com" autoComplete="email" required /></label>
          <label>Нууц үг<input name="password" type="password" placeholder="Хамгийн багадаа 8 тэмдэгт" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} required /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary submit" disabled={busy}>{busy ? 'Түр хүлээнэ үү…' : register ? 'Бүртгүүлээд эхлэх →' : 'Нэвтрэх →'}</button>
        </form>
        <p className="switch-copy">{register ? 'Бүртгэлтэй юу?' : 'Анх удаа зочилж байна уу?'} <button className="text-button" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Нэвтрэх' : 'Бүртгүүлэх'}</button></p>
        <div className="demo-note">ⓘ Туршилтын хувилбар · Бүртгэл зөвхөн энэ browser-т хадгалагдана. Туршилтын нууц үг ашиглаарай.</div>
      </div></section>
    </main> : book ? <main className="reader">
      <button className="text-button" onClick={() => setBook(null)}>← Номын сан руу</button>
      <div className="reader-heading"><span className="eyebrow">{book.level} · СОЛОНГОС ҮЛГЭР</span><h1 lang="ko">{book.title}</h1><p>{book.name}</p></div>
      <div className="reader-tools"><button className={translation ? 'chip selected' : 'chip'} onClick={() => setTranslation(!translation)} aria-pressed={translation}>Монгол орчуулга {translation ? '✓' : '+'}</button><div><button className="chip" aria-label="Үсэг багасгах" disabled={size <= 18} onClick={() => setSize(size - 2)}>A−</button> <button className="chip" aria-label="Үсэг томруулах" disabled={size >= 34} onClick={() => setSize(size + 2)}>A+</button></div></div>
      <article className="reading-paper"><span className="reader-illustration" aria-hidden="true">{book.icon}</span><p className="korean-text" lang="ko" style={{ fontSize: size }}>{book.pages[page][0]}</p>{translation && <div className="translation"><span className="eyebrow">МОНГОЛ ОРЧУУЛГА</span><p>{book.pages[page][1]}</p></div>}</article>
      <progress value={page + 1} max={book.pages.length} aria-label="Уншиж буй хуудас" />
      <div className="pagination"><button className="chip" disabled={page === 0} onClick={() => setPage(page - 1)}>← Өмнөх</button><span>{page + 1} / {book.pages.length}</span>{page < book.pages.length - 1 ? <button className="primary" onClick={() => setPage(page + 1)}>Дараах →</button> : <button className="primary" onClick={() => { setFinished([...new Set([...finished, book.id])]); setBook(null); }}>Уншиж дууслаа ✓</button>}</div>
      <p className="reader-note">Суралцагчдад зориулсан хялбаршуулсан жишээ эх.</p>
    </main> : <main className="library">
      <section className="library-hero"><div><span className="eyebrow">ТАНЫ УНШИХ БЯЦХАН ЗАВСРАЛТ</span><h1>Өнөөдөр ямар үлгэр<br /><em>унших вэ?</em></h1><p>Номоо сонгоод, солонгос хэлний аяллаа үргэлжлүүлээрэй.</p></div><div className="hero-symbol" aria-hidden="true">책<span>✧</span></div></section>
      <div className="library-toolbar"><div><h2>Үлгэрийн номын сан</h2><p>{books.length} үлгэр · {finished.length} уншиж дууссан</p></div><label className="search"><span className="sr-only">Ном хайх</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Номын нэрээр хайх…" type="search" /></label></div>
      <div className="filters">{['Бүгд', 'Анхан', 'Дунд'].map(item => <button key={item} className={level === item ? 'chip selected' : 'chip'} aria-pressed={level === item} onClick={() => setLevel(item)}>{item}</button>)}</div>
      <div className="book-grid">{books.filter(b => (level === 'Бүгд' || b.level === level) && `${b.title} ${b.name}`.toLowerCase().includes(query.toLowerCase().trim())).map((b, index) => <button className="book-card" key={b.id} onClick={() => openBook(b)}><div className={`book-cover ${b.color}`}><span className="cover-top">READBOOK · 0{index + 1}</span><h3 lang="ko">{b.title}</h3><span className="book-emoji" aria-hidden="true">{b.icon}</span><span className="cover-bottom">한국어 이야기</span></div><div className="book-info"><span className="level">{b.level} · {b.pages.length} хуудас {finished.includes(b.id) && '· Уншсан ✓'}</span><h3>{b.name}</h3><p>{b.description}</p><span className="read-link">Уншиж эхлэх ↗</span></div></button>)}</div>
      {!books.some(b => (level === 'Бүгд' || b.level === level) && `${b.title} ${b.name}`.toLowerCase().includes(query.toLowerCase().trim())) && <p className="empty">Тохирох ном олдсонгүй. Өөр нэрээр хайгаарай.</p>}
    </main>}
    <footer><span>© 2026 ReadBook</span><span>Үлгэр уншъя. Хэл суръя. 꿈을 읽다.</span></footer>
  </div>;
}
