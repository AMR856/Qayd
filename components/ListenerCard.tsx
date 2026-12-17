"use client";

import Link from "next/link";
import { useState } from "react";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { errorMessage } from "@/lib/api";
import { formatDate, formatNumber, nonzeroTotals } from "@/lib/format";
import { useStartListener, useStopListener } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { Listener } from "@/lib/types";

export function ListenerCard({ listener }: { listener: Listener }) {
  const { dict, lang } = useI18n();
  const [actionError, setActionError] = useState<string | null>(null);
  const start = useStartListener(listener.ref);
  const stop = useStopListener(listener.ref);
  const pending = start.isPending || stop.isPending;
  const isRunning = listener.status === "running";
  const isStopped = listener.status === "stopped";
  const title = listener.label || dict.channel;
  const totals = nonzeroTotals(listener.totals);

  const toggle = () => {
    setActionError(null);
    const mutation = isRunning ? stop : start;
    mutation.mutate(undefined, {
      onError: (error) => setActionError(errorMessage(error, dict.genericError)),
    });
  };

  return (
    <article className="card group relative flex flex-col p-5 transition-shadow hover:shadow-md">
      <Link
        href={`/listeners/${listener.ref}`}
        aria-label={title}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20"
      />

      <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-base font-semibold text-stone-900 transition-colors group-hover:text-emerald-700 dark:text-stone-100 dark:group-hover:text-emerald-400">
          {title}
        </h3>
        <StatusBadge status={listener.status} />
      </div>

      <dl className="pointer-events-none relative z-10 mt-5 grid grid-cols-3 gap-2 rounded-xl bg-stone-50 p-3 dark:bg-stone-950/40">
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
            {dict.totalPayments}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-stone-900">
            {formatNumber(listener.payment_count, lang)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
            {dict.totalValue}
          </dt>
          <dd className="mt-1 truncate text-sm font-semibold text-stone-900">
            {totals.length
              ? totals
                  .map(([code, value]) => `${formatNumber(value, lang)} ${code}`)
                  .join(" · ")
              : formatNumber(0, lang)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
            {dict.lastPayment}
          </dt>
          <dd className="mt-1 truncate text-sm font-semibold text-stone-900">
            {listener.last_payment_at ? formatDate(listener.last_payment_at, lang) : dict.never}
          </dd>
        </div>
      </dl>

      {listener.status === "error" && listener.last_error ? (
        <p className="pointer-events-none relative z-10 mt-3 line-clamp-2 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
          {listener.last_error}
        </p>
      ) : null}

      {actionError ? (
        <p className="pointer-events-none relative z-10 mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
          {actionError}
        </p>
      ) : null}

      <div className="pointer-events-none relative z-10 mt-4">
        {isStopped ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 dark:border-amber-900/60">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                {dict.listenerStoppedBanner}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-amber-800">
                {dict.listenerStoppedHint}
              </p>
            </div>
            <label className="pointer-events-auto flex shrink-0 cursor-pointer items-center gap-2">
              <Switch
                checked={false}
                pending={pending}
                onChange={toggle}
                ariaLabel={dict.startListening}
              />
              <span className="text-xs font-semibold text-amber-900">
                {pending ? dict.starting : dict.startListening}
              </span>
            </label>
          </div>
        ) : (
          <label className="pointer-events-auto flex cursor-pointer items-center gap-2.5">
            <Switch
              checked={isRunning}
              pending={pending}
              onChange={toggle}
              ariaLabel={isRunning ? dict.stopListening : dict.startListening}
            />
            <span className="text-sm font-semibold text-stone-700 dark:text-stone-300">
              {pending ? (isRunning ? dict.stopping : dict.starting) : dict.tracking}
            </span>
          </label>
        )}
      </div>
    </article>
  );
}
