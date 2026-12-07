'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import AdminWebTrafficStats from '@/components/admin/AdminWebTrafficStats';
import AdminViewToggle from '@/components/AdminViewToggle';
import { setAdminViewPreference } from '@/lib/admin-view';

export default function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const [user, setUser] = useState<{ email?: string; id?: string } | null>(null);
  const [role, setRole] = useState<'admin' | 'seller' | null>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/admin')) {
        return 'admin';
      }
      try {
        const cached = localStorage.getItem('prodejomat_user_role');
        if (cached === 'admin' || cached === 'seller') return cached;
      } catch {}
    }
    return null;
  });
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [guestMenuOpen, setGuestMenuOpen] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
    setGuestMenuOpen(false);
  }

  useEffect(() => {
    async function fetchUserRole(authUser: { id: string; email?: string | null }) {
      try {
        const cleanEmail = (authUser.email || '').toLowerCase().trim();
        const { data: credential } = await supabase
          .from('credential_pg')
          .select('role')
          .or(`user_id.eq.${authUser.id},email.ilike.${cleanEmail}`)
          .limit(1)
          .maybeSingle();

        const resolvedRole = (credential?.role as 'admin' | 'seller') ?? 'seller';
        setRole(resolvedRole);
        try {
          localStorage.setItem('prodejomat_user_role', resolvedRole);
        } catch {}
      } catch (err) {
        console.error('Error fetching user role:', err);
        setRole('seller');
      }
    }

    async function getUserAndRole() {
      try {
        setLoading(true);
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();

        if (authUser) {
          setUser({ email: authUser.email, id: authUser.id });
          await fetchUserRole(authUser);
        } else {
          setUser(null);
          setRole(null);
        }
      } catch (err) {
        console.error('Error fetching user session:', err);
      } finally {
        setLoading(false);
      }
    }

    getUserAndRole();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        setUser({ email: session.user.email, id: session.user.id });
        await fetchUserRole(session.user);
      } else {
        setUser(null);
        setRole(null);
        try {
          localStorage.removeItem('prodejomat_user_role');
        } catch {}
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  // Synchronizovat preferenci režimu se sekcí, ve které se uživatel právě nachází
  useEffect(() => {
    if (role !== 'admin') return;
    if (pathname.startsWith('/admin')) {
      setAdminViewPreference('admin');
      return;
    }
    if (pathname.startsWith('/login') || pathname.startsWith('/shop')) {
      return;
    }
    const sellerPaths = ['/', '/create', '/accounts', '/rezervace', '/eshop'];
    if (sellerPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      setAdminViewPreference('seller');
    }
  }, [role, pathname]);

  const handleLogout = async () => {
    setAdminViewPreference('admin');
    try {
      localStorage.removeItem('prodejomat_user_role');
    } catch {}
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  if (pathname.startsWith('/shop')) {
    return null;
  }

  // Client-side guard: hide app navigation on custom tenant domains and shop previews
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    const isSystemHost =
      host === 'sellin.cz' ||
      host === 'www.sellin.cz' ||
      host === 'app.sellin.cz' ||
      host === 'bazar.sellin.cz' ||
      host === 'stage.sellin.cz' ||
      host === 'dev.sellin.cz' ||
      host === 'prodejomat.cz' ||
      host === 'www.prodejomat.cz' ||
      host === 'app.prodejomat.cz' ||
      host === 'bazar.prodejomat.cz' ||
      host === 'stage.prodejomat.cz' ||
      host === 'dev.prodejomat.cz' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.vercel.app');

    if (!isSystemHost || host.includes('.localhost') || window.location.search.includes('custom_domain=')) {
      return null;
    }
  }

  if (pathname === '/login' || pathname === '/reset-password') {
    return (
      <header className="sticky top-0 z-40 border-b border-[hsl(214_24%_88%)] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-sm font-black text-white shadow-xs group-hover:scale-105 transition-transform">
              P
            </div>
            <div className="flex items-baseline">
              <span className="text-lg font-black tracking-tight text-slate-950">
                Prodej<span className="bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-500 bg-clip-text text-transparent">omat</span>
              </span>
              <span className="text-[11px] font-bold text-slate-400 ml-0.5">.cz</span>
            </div>
          </Link>
          <span className="text-xs font-semibold text-slate-400">
            Centrála & Sklad
          </span>
        </div>
      </header>
    );
  }

  const isAdminSection = pathname.startsWith('/admin');

  const sellerNavItems = [
    { href: '/', label: 'Moje nabídka', exact: true },
    { href: '/quick-create', label: 'AI Foťák', exact: false },
    { href: '/create', label: 'Vytvořit inzerát', exact: false },
    { href: '/rezervace', label: 'Rezervace', exact: false },
    { href: '/accounts', label: 'Napojení účtů', exact: false },
  ];

  // Navigační položky pro administrátorské rozhraní (pouze čisté admin sekce)
  const adminNavItems = [
    { href: '/admin/offers', label: 'Nabídka', exact: false },
    { href: '/admin/transactions', label: 'Transakce', exact: false },
    { href: '/admin/crm', label: 'Sales CRM', exact: false },
    { href: '/admin/automations', label: 'Automatizace & Cron', exact: false },
    { href: '/admin/errors', label: 'Chyby & Logy', exact: false },
    { href: '/admin/force-renew', label: 'Force renew', exact: false },
    { href: '/admin/recreate', label: 'Recreate', exact: false },
    { href: '/admin/proxies', label: 'Proxy IP', exact: false },
    { href: '/admin/users', label: 'Uživatelé', exact: false },
    { href: '/admin/eshop', label: 'E-shopy', exact: false },
    { href: '/admin/email', label: 'E-maily', exact: false },
  ];

  if (isAdminSection) {
    const isActive = (href: string, exact?: boolean) =>
      exact ? pathname === href : pathname === href || pathname.startsWith(href + '/');

    const renderSidebar = () => (
      <aside className="flex h-full w-60 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-5">
          <Link href="/admin/offers" className="group flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-sm font-black text-white shadow-xs transition-transform group-hover:scale-105">
              P
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline">
                <span className="text-base font-black tracking-tight text-slate-950">
                  Prodej
                  <span className="bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-500 bg-clip-text text-transparent">
                    omat
                  </span>
                </span>
                <span className="ml-0.5 text-[11px] font-bold text-slate-400">.cz</span>
              </div>
              <span className="mt-0.5 inline-flex rounded bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Admin
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {adminNavItems.map((item) => {
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-100 px-3 py-4">
          <AdminWebTrafficStats compact />

          {role === 'admin' && (
            <AdminViewToggle variant="sidebar" />
          )}

          {user ? (
            <div className="space-y-2 px-1">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-800">{user.email}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                  Administrátor
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Odhlásit
              </button>
            </div>
          ) : !loading ? (
            <Link
              href="/login"
              className="block rounded-lg bg-slate-950 px-3 py-2 text-center text-xs font-medium text-white"
            >
              Přihlásit
            </Link>
          ) : null}
        </div>
      </aside>
    );

    return (
      <>
        <div className="fixed inset-y-0 left-0 z-40 hidden lg:block">{renderSidebar()}</div>

        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700"
              aria-label="Otevřít menu"
            >
              Menu
            </button>
            <span className="text-sm font-bold text-slate-950">Administrace</span>
          </div>
          {role === 'admin' && <AdminViewToggle variant="compact" />}
        </header>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-slate-950/40"
              aria-label="Zavřít menu"
              onClick={() => setMobileOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 shadow-xl">{renderSidebar()}</div>
          </div>
        )}
      </>
    );
  }

  const currentNavItems = sellerNavItems;

  return (
    <>
      <nav className="sticky top-0 z-40 border-b border-[hsl(214_24%_88%)] bg-white/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4 sm:gap-6">
          {/* Logo & Hlavní navigace */}
          <div className="flex items-center gap-6 lg:gap-8">
            <Link
              href="/"
              className="flex items-center gap-2.5 shrink-0 group"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950 text-sm font-black text-white shadow-xs group-hover:scale-105 transition-transform">
                P
              </div>
              <div className="flex items-baseline">
                <span className="text-lg font-black tracking-tight text-slate-950">
                  Prodej<span className="bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-500 bg-clip-text text-transparent">omat</span>
                </span>
                <span className="text-[11px] font-bold text-slate-400 ml-0.5">.cz</span>
              </div>
            </Link>

            {/* Desktopové položky menu */}
            {user ? (
              <div className="hidden items-center gap-1 md:flex">
                {currentNavItems.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(item.href + '/');

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[hsl(222_47%_11%)] text-white'
                          : 'text-[hsl(222_20%_38%)] hover:bg-[hsl(210_30%_94%)] hover:text-[hsl(222_47%_11%)]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="hidden items-center gap-1 md:flex">
                <Link
                  href="/#funkce"
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors"
                >
                  Funkce
                </Link>
                <Link
                  href="/#ukazka"
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors"
                >
                  Ukázka
                </Link>
                <Link
                  href="/#cenik"
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors"
                >
                  Ceník
                </Link>
                <Link
                  href="/#kontakt"
                  className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950 transition-colors"
                >
                  Kontakt
                </Link>
                <Link
                  href="/login?mode=register&trial=1"
                  className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  Zkušební 7 dní
                </Link>
              </div>
            )}
          </div>

          {/* Pravá část lišty: Subtilní Admin přepínač + Uživatel */}
          <div className="flex items-center gap-3">
            {/* Decentní, subtilní přepínač výhradně pro administrátory */}
            {role === 'admin' && (
              <AdminViewToggle variant="header" />
            )}

            {user ? (
              <div className="flex items-center gap-3">
                <div className="hidden flex-col items-end sm:flex">
                  <span className="text-xs font-medium text-slate-800">{user.email}</span>
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                      role === 'admin'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {role === 'admin' ? 'Administrátor' : 'Prodejce'}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  title="Odhlásit se"
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 active:scale-95"
                >
                  Odhlásit
                </button>
              </div>
            ) : !loading ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="hidden rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 transition-colors sm:inline-flex"
                >
                  Přihlásit se
                </Link>
                <Link
                  href="/login"
                  className="group inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-900 active:scale-95"
                >
                  <span className="hidden sm:inline">Vstoupit do aplikace</span>
                  <span className="sm:hidden">Vstoupit</span>
                  <span className="text-emerald-400 transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setGuestMenuOpen(!guestMenuOpen)}
                  className="rounded-full border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 md:hidden active:scale-95 transition"
                  aria-label="Otevřít navigaci"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    {guestMenuOpen ? (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                    )}
                  </svg>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Mobilní rozbalovací menu pro návštěvníky (nepřihlášený stav) */}
        {guestMenuOpen && !user && (
          <div className="border-t border-slate-100 py-3 md:hidden space-y-1 animate-in fade-in slide-in-from-top-2 duration-150">
            <Link
              href="/#funkce"
              onClick={() => setGuestMenuOpen(false)}
              className="block rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
            >
              Funkce
            </Link>
            <Link
              href="/#ukazka"
              onClick={() => setGuestMenuOpen(false)}
              className="block rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
            >
              Ukázka
            </Link>
            <Link
              href="/#cenik"
              onClick={() => setGuestMenuOpen(false)}
              className="block rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
            >
              Ceník
            </Link>
            <Link
              href="/#kontakt"
              onClick={() => setGuestMenuOpen(false)}
              className="block rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition-colors"
            >
              Kontakt
            </Link>
            <div className="pt-2 border-t border-slate-100">
              <Link
                href="/login?mode=register&trial=1"
                onClick={() => setGuestMenuOpen(false)}
                className="block rounded-xl bg-emerald-500 px-3.5 py-2 text-center text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                Vyzkoušet na 7 dní zdarma
              </Link>
            </div>
          </div>
        )}
      </div>
    </nav>

    {/* MOBILNÍ SPODNÍ NAVIGAČNÍ LIŠTA (PWA Bottom Bar - skutečně fixovaná u spodního okraje obrazovky) */}
    {user && !isAdminSection && pathname !== '/create' && pathname !== '/quick-create' && (
      <aside
        aria-label="Mobilní navigace aplikace"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-6px_25px_rgba(15,23,42,0.12)] pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1.5 px-2"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-0.5">
          {/* 1. Moje nabídka */}
          {(() => {
            const isActive = pathname === '/';
            return (
              <Link
                href="/"
                className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all touch-manipulation min-h-[48px] active:scale-95 ${
                  isActive
                    ? 'text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-700 font-medium'
                }`}
              >
                <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={isActive ? 2.3 : 1.8}
                    d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                  />
                </svg>
                <span className="text-[10px] mt-1 tracking-tight">Nabídka</span>
                <span className={`h-1 w-1 rounded-full mt-0.5 transition-colors ${isActive ? 'bg-emerald-500' : 'bg-transparent'}`} />
              </Link>
            );
          })()}

          {/* 2. Vytvořit inzerát */}
          {(() => {
            const isActive = pathname === '/create';
            return (
              <Link
                href="/create"
                className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all touch-manipulation min-h-[48px] active:scale-95 ${
                  isActive
                    ? 'text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-700 font-medium'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={isActive ? 2.3 : 1.8}
                      d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <span className="text-[10px] mt-1 tracking-tight">Inzerát</span>
                <span className={`h-1 w-1 rounded-full mt-0.5 transition-colors ${isActive ? 'bg-emerald-500' : 'bg-transparent'}`} />
              </Link>
            );
          })()}

          {/* 3. AI Foťák (Středová rychlá akce) */}
          <Link
            href="/quick-create?start=camera"
            className="flex flex-col items-center justify-center py-0.5 px-1 rounded-xl transition-all touch-manipulation min-h-[48px] active:scale-95"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-emerald-400 shadow-md shadow-slate-950/20">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.1}
                  d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.1}
                  d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </div>
            <span className="text-[10px] mt-0.5 font-extrabold tracking-tight text-slate-950">AI Foťák</span>
          </Link>

          {/* 4. Rezervace */}
          {(() => {
            const isActive = pathname === '/rezervace' || pathname.startsWith('/rezervace/');
            return (
              <Link
                href="/rezervace"
                className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all touch-manipulation min-h-[48px] active:scale-95 ${
                  isActive
                    ? 'text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-700 font-medium'
                }`}
              >
                <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={isActive ? 2.3 : 1.8}
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
                <span className="text-[10px] mt-1 tracking-tight">Rezervace</span>
                <span className={`h-1 w-1 rounded-full mt-0.5 transition-colors ${isActive ? 'bg-emerald-500' : 'bg-transparent'}`} />
              </Link>
            );
          })()}

          {/* 5. Napojení účtů & kanály */}
          {(() => {
            const isActive = pathname === '/accounts' || pathname.startsWith('/accounts/');
            return (
              <Link
                href="/accounts"
                className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all touch-manipulation min-h-[48px] active:scale-95 ${
                  isActive
                    ? 'text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-slate-700 font-medium'
                }`}
              >
                <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={isActive ? 2.3 : 1.8}
                    d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                  />
                </svg>
                <span className="text-[10px] mt-1 tracking-tight">Účty</span>
                <span className={`h-1 w-1 rounded-full mt-0.5 transition-colors ${isActive ? 'bg-emerald-500' : 'bg-transparent'}`} />
              </Link>
            );
          })()}
        </div>
      </aside>
    )}
  </>
);
}
