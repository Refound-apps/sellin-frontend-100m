'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { setAdminViewPreference } from '@/lib/admin-view';

interface AdminViewToggleProps {
  variant?: 'header' | 'sidebar' | 'compact';
  className?: string;
}

export default function AdminViewToggle({
  variant = 'header',
  className = '',
}: AdminViewToggleProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isAdminSection = pathname.startsWith('/admin');
  const currentMode: 'seller' | 'admin' = isAdminSection ? 'admin' : 'seller';

  const [optimisticMode, setOptimisticMode] = useState<'seller' | 'admin' | null>(null);
  const [prevPathname, setPrevPathname] = useState(pathname);

  // Při změně trasy (pathname) okamžitě resetujeme optimistický stav během renderu
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOptimisticMode(null);
  }

  const activeMode = optimisticMode ?? currentMode;

  // Vyčištění URL od `?view=` po navigaci
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('view=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('view');
      const cleanUrl =
        url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
      window.history.replaceState(window.history.state, '', cleanUrl);
    }
  }, [pathname]);

  const handleSwitch = (
    target: 'seller' | 'admin',
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
    // Povolit standardní chování prohlížeče při stisku modifikátorů jako CMD / CTRL
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }

    // Pokud uživatel kliká na aktuálně aktivní režim a je už na výchozí stránce, nic nedělat
    if (
      activeMode === target &&
      ((target === 'seller' && pathname === '/') ||
        (target === 'admin' && pathname === '/admin/offers'))
    ) {
      e.preventDefault();
      return;
    }

    e.preventDefault();

    // Okamžitá vizuální odezva přepínače (0 ms)
    setOptimisticMode(target);

    // Synchronní uložení volby do cookie a localStorage
    setAdminViewPreference(target);

    // Hladká a rychlá navigace s explicitním query parametrem pro middleware
    const targetUrl = target === 'seller' ? '/?view=seller' : '/admin/offers?view=admin';
    startTransition(() => {
      router.push(targetUrl);
      router.refresh();
    });
  };

  if (variant === 'sidebar') {
    return (
      <div
        className={`flex w-full items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium select-none ${className}`}
        role="group"
        aria-label="Režim zobrazení"
      >
        <Link
          href="/?view=seller"
          prefetch={true}
          onClick={(e) => handleSwitch('seller', e)}
          title="Přepnout do portálu prodejce"
          className={`flex-1 rounded-md px-2 py-1.5 text-center transition-all duration-150 ${
            activeMode === 'seller'
              ? 'bg-white text-slate-950 font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          } ${isPending && activeMode === 'seller' ? 'opacity-90' : ''}`}
        >
          Prodejce
        </Link>
        <Link
          href="/admin/offers?view=admin"
          prefetch={true}
          onClick={(e) => handleSwitch('admin', e)}
          title="Přepnout do administrace"
          className={`flex-1 rounded-md px-2 py-1.5 text-center transition-all duration-150 ${
            activeMode === 'admin'
              ? 'bg-white text-slate-950 font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          } ${isPending && activeMode === 'admin' ? 'opacity-90' : ''}`}
        >
          Admin
        </Link>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        className={`flex items-center rounded-lg border border-slate-200/90 bg-slate-100/90 p-0.5 text-[11px] font-medium select-none ${className}`}
        role="group"
        aria-label="Režim zobrazení"
      >
        <Link
          href="/?view=seller"
          prefetch={true}
          onClick={(e) => handleSwitch('seller', e)}
          title="Přepnout do portálu prodejce"
          className={`rounded-md px-2 py-1 text-center transition-all duration-150 ${
            activeMode === 'seller'
              ? 'bg-white text-slate-950 font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          Prodejce
        </Link>
        <Link
          href="/admin/offers?view=admin"
          prefetch={true}
          onClick={(e) => handleSwitch('admin', e)}
          title="Přepnout do administrace"
          className={`rounded-md px-2 py-1 text-center transition-all duration-150 ${
            activeMode === 'admin'
              ? 'bg-white text-slate-950 font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          Admin
        </Link>
      </div>
    );
  }

  // Výchozí varianta 'header' pro hlavní horní lištu
  return (
    <div
      className={`flex items-center rounded-lg border border-slate-200/80 bg-slate-100/90 p-0.5 text-[11px] font-medium select-none ${className}`}
      role="group"
      aria-label="Režim zobrazení"
    >
      <Link
        href="/?view=seller"
        prefetch={true}
        onClick={(e) => handleSwitch('seller', e)}
        title="Přepnout do portálu prodejce"
        className={`rounded-md px-2.5 py-1 font-medium transition-all duration-150 ${
          activeMode === 'seller'
            ? 'bg-white text-slate-950 font-semibold shadow-2xs'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        Prodejce
      </Link>
      <Link
        href="/admin/offers?view=admin"
        prefetch={true}
        onClick={(e) => handleSwitch('admin', e)}
        title="Přepnout do administrace"
        className={`rounded-md px-2.5 py-1 font-medium transition-all duration-150 ${
          activeMode === 'admin'
            ? 'bg-white text-slate-950 font-semibold shadow-2xs'
            : 'text-slate-500 hover:text-slate-900 font-medium'
        }`}
      >
        Admin
      </Link>
    </div>
  );
}
