"use client";

import { useI18n } from "@/lib/i18n-context";
import { cn } from "@/lib/cn";
import type { CurrencyInfo } from "@/lib/types";

export function CurrencyPicker({
  currencies,
  accepted,
  defaultCurrency,
  onAcceptedChange,
  onDefaultChange,
  disabled = false,
}: {
  currencies: CurrencyInfo[];
  accepted: string[];
  defaultCurrency: string;
  onAcceptedChange: (codes: string[]) => void;
  onDefaultChange: (code: string) => void;
  disabled?: boolean;
}) {
  const { dict, lang } = useI18n();
  const acceptedCurrencies = currencies.filter((currency) =>
    accepted.includes(currency.code),
  );

  const toggleAccepted = (code: string, checked: boolean) => {
    if (checked) {
      onAcceptedChange([...accepted, code]);
    } else {
      if (accepted.length <= 1) return;
      onAcceptedChange(accepted.filter((item) => item !== code));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="label">{dict.acceptedCurrencies}</p>
        <p className="mb-2.5 text-xs text-stone-400">
          {dict.acceptedCurrenciesHint}
        </p>
        <div className="space-y-2">
          {currencies.map((currency) => {
            const checked = accepted.includes(currency.code);
            const isLastAccepted = checked && accepted.length === 1;
            return (
              <label
                key={currency.code}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3.5 py-3 transition",
                  disabled || isLastAccepted ? "cursor-default" : "cursor-pointer",
                  checked
                    ? "border-emerald-500 bg-emerald-50/60 ring-4 ring-emerald-500/10 dark:border-emerald-500"
                    : "border-stone-200 hover:border-stone-300 hover:bg-stone-50 dark:border-stone-700 dark:hover:border-stone-600 dark:hover:bg-stone-800/50",
                )}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-emerald-600"
                  checked={checked}
                  disabled={disabled || isLastAccepted}
                  onChange={(event) =>
                    toggleAccepted(currency.code, event.target.checked)
                  }
                />
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-sm font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                  <bdi>{currency.symbol}</bdi>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {lang === "ar" ? currency.name_ar : currency.name_en}
                  </span>
                  <span
                    dir="ltr"
                    className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400"
                  >
                    {currency.code} · {currency.symbol}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <p className="label">{dict.defaultCurrency}</p>
        <p className="mb-2.5 text-xs text-stone-400">{dict.defaultCurrencyHint}</p>
        <div
          role="radiogroup"
          aria-label={dict.defaultCurrency}
          className="flex flex-wrap gap-2"
        >
          {acceptedCurrencies.map((currency) => {
            const checked = defaultCurrency === currency.code;
            return (
              <button
                key={currency.code}
                type="button"
                role="radio"
                aria-checked={checked}
                disabled={disabled}
                onClick={() => onDefaultChange(currency.code)}
                title={lang === "ar" ? currency.name_ar : currency.name_en}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition",
                  checked
                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-4 ring-emerald-500/10 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-stone-200 text-stone-600 hover:border-stone-300 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-300 dark:hover:border-stone-600 dark:hover:bg-stone-800/50",
                )}
              >
                <bdi>{currency.symbol}</bdi>
                <span>{currency.code}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
