"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";

import { AuthGate } from "@/components/AuthGate";
import { Navbar } from "@/components/Navbar";
import { useI18n } from "@/lib/i18n-context";
import { useRubberBand } from "@/lib/useRubberBand";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { dict } = useI18n();
  const pathname = usePathname();
  const shellRef = useRef<HTMLDivElement>(null);

  useRubberBand(shellRef);

  return (
    <AuthGate>
      <div ref={shellRef} className="flex min-h-screen flex-col bg-stone-50">
        <Navbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6 lg:px-8">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
        <footer className="border-t border-stone-200/80 py-6">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 text-sm text-stone-500 sm:flex-row sm:px-6 lg:px-8">
            <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center sm:justify-start sm:text-start">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {dict.appName}
              </span>
              <span aria-hidden="true" className="text-stone-300">
                ·
              </span>
              <span>{dict.footer}</span>
            </p>
            <p className="text-center">
              {dict.madeBy}{" "}
              <a
                href="https://github.com/AMR856"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-stone-900 transition-colors hover:text-emerald-700 dark:hover:text-emerald-400"
              >
                Amr Alnus
              </a>
            </p>
          </div>
        </footer>
      </div>
    </AuthGate>
  );
}
