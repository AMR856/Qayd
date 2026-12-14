"use client";

import {
  BotIcon,
  DownloadIcon,
  ListIcon,
  WalletIcon,
} from "@/components/Icons";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/cn";
import { useI18n } from "@/lib/i18n-context";

export function AuthPanel({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { dict, lang, setLang } = useI18n();

  const features = [
    {
      icon: <BotIcon className="h-4 w-4" />,
      title: dict.featureCollectTitle,
      text: dict.featureCollectText,
    },
    {
      icon: <ListIcon className="h-4 w-4" />,
      title: dict.featureLogsTitle,
      text: dict.featureLogsText,
    },
    {
      icon: <DownloadIcon className="h-4 w-4" />,
      title: dict.featureExportTitle,
      text: dict.featureExportText,
    },
  ];

  const samplePayments = [
    { name: "Mohamed A.", amount: "150" },
    { name: "Sara K.", amount: "75" },
    { name: "Omar H.", amount: "300" },
  ];

  return (
    <main className="page-enter min-h-screen bg-stone-50 lg:grid lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 p-12 text-white lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 15%, rgba(52,211,153,.55), transparent 28%), radial-gradient(circle at 85% 80%, rgba(20,184,166,.45), transparent 30%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.7) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.7) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur">
            <WalletIcon className="h-6 w-6" />
          </span>
          <span className="text-lg font-semibold tracking-tight">{dict.appName}</span>
        </div>

        <div className="relative flex flex-1 flex-col justify-center py-10">
          <div className="max-w-lg">
            <h1 className="text-4xl font-semibold leading-tight tracking-tight">
              {dict.appTagline}
            </h1>
            <ul className="mt-10 space-y-6">
              {features.map((feature) => (
                <li key={feature.title} className="flex gap-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-200 ring-1 ring-inset ring-emerald-300/25">
                    {feature.icon}
                  </span>
                  <div>
                    <p className="text-base font-semibold text-white">{feature.title}</p>
                    <p className="mt-1 text-base leading-7 text-emerald-50/90">
                      {feature.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-10 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.07] shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-100/80">
                  <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,.8)]" />
                  {dict.payments}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-emerald-50">
                  {dict.today}
                </span>
              </div>
              <div className="space-y-2 p-3">
                {samplePayments.map((payment) => (
                  <div
                    key={payment.name}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-emerald-950/35 px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-200 ring-1 ring-inset ring-emerald-300/20">
                        <WalletIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {payment.name}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-emerald-200">
                      <bdi>
                        +{payment.amount} {dict.syp}
                      </bdi>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative flex min-h-screen items-center justify-center px-4 py-12 sm:px-8">
        <div className="absolute end-6 top-6 z-20 flex items-center gap-2">
          <ThemeToggle className="flex h-8 w-8 items-center justify-center rounded-full border border-stone-200/80 bg-white/90 text-stone-500 shadow-sm backdrop-blur transition-colors hover:text-stone-800 dark:border-stone-700 dark:bg-stone-900/90 dark:text-stone-400 dark:hover:text-stone-100" />

          <div
            role="group"
            aria-label={dict.language}
            className="flex items-center gap-1 rounded-full border border-stone-200/80 bg-white/90 px-2.5 py-1 text-xs shadow-sm backdrop-blur dark:border-stone-700 dark:bg-stone-900/90"
          >
            <button
              type="button"
              onClick={() => setLang("ar")}
              aria-pressed={lang === "ar"}
              className={cn(
                "rounded-full px-1.5 py-0.5 transition-colors",
                lang === "ar"
                  ? "font-semibold text-emerald-700 dark:text-emerald-400"
                  : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200",
              )}
            >
              العربية
            </button>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-600">
              |
            </span>
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={cn(
                "rounded-full px-1.5 py-0.5 transition-colors",
                lang === "en"
                  ? "font-semibold text-emerald-700 dark:text-emerald-400"
                  : "text-stone-500 hover:text-stone-800 dark:hover:text-stone-200",
              )}
            >
              English
            </button>
          </div>
        </div>

        <div className="w-full max-w-[480px]">
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-sm">
              <WalletIcon className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">{dict.appName}</span>
          </div>

          <div className="card p-6 shadow-soft sm:p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-stone-900">
              {title}
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-stone-500">{subtitle}</p>
            <div className="mt-7">{children}</div>
          </div>

          {footer ? (
            <div className="mt-6 text-center text-sm text-stone-500">{footer}</div>
          ) : null}

          <p className="mt-8 text-center text-xs text-stone-400">
            {dict.madeBy}{" "}
            <a
              href="https://github.com/AMR856"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-stone-500 transition-colors hover:text-emerald-700 dark:text-stone-400 dark:hover:text-emerald-400"
            >
              Amr Alnus
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
