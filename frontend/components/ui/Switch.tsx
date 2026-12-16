"use client";

import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export function Switch({
  checked,
  onChange,
  disabled = false,
  pending = false,
  ariaLabel,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  pending?: boolean;
  ariaLabel: string;
  className?: string;
}) {
  const inactive = disabled || pending;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-busy={pending || undefined}
      disabled={inactive}
      onClick={() => onChange(!checked)}
      className={cn(
        "switch relative inline-flex h-6 w-11 shrink-0 items-center justify-start rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25",
        checked ? "bg-emerald-600" : "bg-stone-300 dark:bg-stone-600",
        inactive ? "cursor-wait opacity-70" : "cursor-pointer",
        className,
      )}
    >
      {pending ? (
        <span className="flex w-full items-center justify-center">
          <Spinner className="h-3.5 w-3.5 text-white" />
        </span>
      ) : (
        <span
          className="switch-thumb pointer-events-none absolute top-0.5 block h-5 w-5 rounded-full bg-white shadow-sm"
          style={{
            insetInlineStart: checked ? "calc(100% - 1.375rem)" : "0.125rem",
          }}
        />
      )}
    </button>
  );
}
