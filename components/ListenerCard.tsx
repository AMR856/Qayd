"use client";

import Link from "next/link";
import { useState } from "react";

import { PlayIcon, StopIcon } from "@/components/Icons";
import { Spinner } from "@/components/ui/Spinner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { errorMessage } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/format";
import { useStartListener, useStopListener } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { Listener } from "@/lib/types";

export function ListenerCard({ listener }: { listener: Listener }) {
  const { dict, lang } = useI18n();
  const [actionError, setActionError] = useState<string | null>(null);
  const start = useStartListener(listener.id);
  const stop = useStopListener(listener.id);
  const pending = start.isPending || stop.isPending;
  const isRunning = listener.status === "running";
  const isStopped = listener.status === "stopped";
  const title = listener.label || listener.chat_title || listener.channel_input;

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
        href={`/listeners/${listener.id}`}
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
            {formatNumber(listener.total_value, lang)}
            {listener.total_usd
              ? ` · $${formatNumber(listener.total_usd, lang)}`
              : ""}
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
            <button
              type="button"
              onClick={toggle}
              disabled={pending}
              className="btn btn-primary pointer-events-auto h-9 shrink-0 px-3 text-xs"
            >
              {pending ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <PlayIcon className="h-4 w-4" />
              )}
              {pending ? dict.starting : dict.startListening}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={toggle}
            disabled={pending}
            className={
              isRunning
                ? "btn btn-secondary pointer-events-auto h-9 w-full px-3 text-xs"
                : "btn btn-primary pointer-events-auto h-9 w-full px-3 text-xs"
            }
          >
            {pending ? (
              <Spinner className="h-4 w-4" />
            ) : isRunning ? (
              <StopIcon className="h-4 w-4" />
            ) : (
              <PlayIcon className="h-4 w-4" />
            )}
            {pending
              ? isRunning
                ? dict.stopping
                : dict.starting
              : isRunning
                ? dict.stopListening
                : dict.startListening}
          </button>
        )}
      </div>
    </article>
  );
}
