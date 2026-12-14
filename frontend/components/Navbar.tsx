"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ChatIcon, GlobeIcon, LogoutIcon, WalletIcon } from "@/components/Icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/cn";
import { useLogout, useMe } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";

export function Navbar() {
  const { lang, dict, setLang } = useI18n();
  const { data: user } = useMe();
  const logout = useLogout();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const onWhatsapp = pathname.startsWith("/whatsapp");

  useEffect(() => {
    setAccountOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const handleLogout = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await logout.mutateAsync();
    } catch {
      // Clear local state and send the user back to the login screen regardless.
    }
    const root = document.documentElement;
    root.classList.add("route-exit");
    window.setTimeout(() => {
      queryClient.clear();
      router.replace("/login");
      router.refresh();
      window.setTimeout(() => root.classList.remove("route-exit"), 80);
    }, 150);
  };

  const nextLanguageLabel = lang === "ar" ? dict.english : "العربية";
  const accountInitial = user?.email?.trim().charAt(0).toUpperCase() || "?";

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-stone-50/85 backdrop-blur dark:border-stone-800 dark:bg-stone-950/85">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex min-w-0 shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-sm">
            <WalletIcon className="h-5 w-5" />
          </span>
          <span className="hidden truncate text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100 md:block">
            {dict.appName}
          </span>
        </Link>

        <nav className="relative grid shrink-0 grid-cols-2 items-center rounded-xl bg-stone-100 p-0.5 dark:bg-stone-900">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0.5 top-0.5 w-[calc(50%_-_0.25rem)] rounded-lg bg-white shadow-sm transition-[inset-inline-start] duration-300 ease-out dark:bg-stone-800"
            style={{
              insetInlineStart: onWhatsapp
                ? "calc(50% + 0.125rem)"
                : "0.125rem",
            }}
          />
          <Link
            href="/"
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
              onWhatsapp
                ? "text-stone-700 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-50"
                : "text-stone-900 dark:text-stone-100",
            )}
          >
            {dict.navDashboard}
          </Link>
          <Link
            href="/whatsapp"
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
              onWhatsapp
                ? "text-stone-900 dark:text-stone-100"
                : "text-stone-700 hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-50",
            )}
          >
            <ChatIcon className="h-3.5 w-3.5" />
            {dict.navWhatsapp}
          </Link>
        </nav>

        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle className="btn btn-ghost h-9 px-2.5 sm:px-3" />

          <button
            type="button"
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            className="btn btn-ghost h-9 px-2.5 text-xs font-semibold sm:px-3"
            title={dict.language}
            aria-label={dict.language}
          >
            <GlobeIcon className="h-4 w-4" />
            <span>{nextLanguageLabel}</span>
          </button>

          {user ? (
            <div ref={accountRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={accountOpen}
                aria-label={dict.accountMenu}
                title={dict.accountMenu}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25"
              >
                {accountInitial}
              </button>

              {accountOpen ? (
                <div
                  role="menu"
                  className="absolute end-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-stone-200 bg-white p-1.5 shadow-lg dark:border-stone-800 dark:bg-stone-900"
                >
                  <div className="px-3 py-2.5">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
                      {dict.signedInAs}
                    </p>
                    <p
                      className="mt-1 truncate text-sm font-medium text-stone-900 dark:text-stone-100"
                      title={user.email}
                    >
                      {user.email}
                    </p>
                  </div>
                  <div className="my-1 h-px bg-stone-100 dark:bg-stone-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleLogout()}
                    disabled={logout.isPending || isSigningOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-60 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-50"
                  >
                    <LogoutIcon className="h-4 w-4" />
                    {dict.logout}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
