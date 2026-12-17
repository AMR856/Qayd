"use client";

import Link from "next/link";
import { useState } from "react";

import {
  ActivityIcon,
  AlertTriangleIcon,
  BotIcon,
  ListIcon,
  PlusIcon,
  WalletIcon,
} from "@/components/Icons";
import { ListenerCard } from "@/components/ListenerCard";
import { ListenerFormModal } from "@/components/ListenerFormModal";
import { PaymentDetailModal } from "@/components/details/PaymentDetailModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { errorMessage } from "@/lib/api";
import { formatNumber, formatRelativeTime, nonzeroTotals } from "@/lib/format";
import { useListeners, useRecentPayments } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { Payment } from "@/lib/types";

const statusDotClass: Record<"running" | "stopped" | "error", string> = {
  running: "bg-emerald-500",
  stopped: "bg-amber-500",
  error: "bg-rose-500",
};

export function Dashboard() {
  const { dict, lang } = useI18n();
  const { data, error, isLoading, refetch } = useListeners();
  const recentQuery = useRecentPayments(3);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  const listeners = data ?? [];
  const recentPayments = recentQuery.data?.items ?? [];
  const running = listeners.filter((listener) => listener.status === "running").length;
  const stopped = listeners.length - running;
  const paymentCount = listeners.reduce((sum, listener) => sum + listener.payment_count, 0);
  const paymentsToday = listeners.reduce((sum, listener) => sum + listener.payments_today, 0);
  const totals = listeners.reduce<Record<string, number>>((acc, listener) => {
    for (const [code, value] of Object.entries(listener.totals ?? {})) {
      acc[code] = (acc[code] ?? 0) + value;
    }
    return acc;
  }, {});
  const totalEntries = nonzeroTotals(totals);
  const lastPaymentAt = listeners.reduce<string | null>((latest, listener) => {
    if (!listener.last_payment_at) return latest;
    if (!latest) return listener.last_payment_at;
    return new Date(listener.last_payment_at) > new Date(latest)
      ? listener.last_payment_at
      : latest;
  }, null);

  const channelPreview = listeners.slice(0, 3);
  const moreChannels = Math.max(0, listeners.length - channelPreview.length);
  const channelNameByRef = new Map(
    listeners.map((listener, index) => [
      listener.ref,
      listener.label || `${dict.channel} ${index + 1}`,
    ]),
  );
  const valueChannelEntries = listeners
    .map((listener, index) => ({
      listener,
      index,
      totals: nonzeroTotals(listener.totals),
    }))
    .filter(({ totals: listenerTotals }) => listenerTotals.length > 0)
    .sort((a, b) => b.listener.payment_count - a.listener.payment_count);
  const valueChannels = valueChannelEntries.slice(0, 3);
  const moreValueChannels = Math.max(0, valueChannelEntries.length - valueChannels.length);

  const allRunning = listeners.length > 0 && stopped === 0;
  const statusTone = !listeners.length
    ? "bg-stone-300 dark:bg-stone-600"
    : allRunning
      ? "bg-emerald-500"
      : running > 0
        ? "bg-amber-500"
        : "bg-rose-500";
  const listenersContext = !listeners.length
    ? dict.noListeners
    : allRunning
      ? dict.allRunning
      : `${formatNumber(stopped, lang)} ${dict.stoppedListeners}`;

  const labelClass = "text-xs font-medium text-stone-500 dark:text-stone-400";
  const valueClass =
    "text-[28px] font-semibold leading-none tracking-tight text-stone-900 tabular-nums dark:text-stone-50";
  const contextClass = "mt-1 text-xs leading-5 text-stone-500 dark:text-stone-400";
  const iconClass =
    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400";
  const cardClass = "card flex min-h-[215px] flex-col p-4";
  const previewHeadingClass =
    "text-[11px] font-semibold uppercase tracking-wide text-stone-400 dark:text-stone-500";
  const previewDividerClass =
    "mt-3 flex flex-1 flex-col border-t border-stone-100 pt-3 dark:border-stone-800/70";
  const previewListClass = "mt-1.5 space-y-0.5";
  const previewRowClass =
    "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start transition hover:bg-stone-50 dark:hover:bg-stone-800/60";

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
            {dict.dashboard}
          </h1>
          <p className="mt-1.5 text-sm text-stone-500">{dict.dashboardSubtitle}</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCreate(true)}
        >
          <PlusIcon className="h-4 w-4" />
          {dict.addListener}
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr]">
        {isLoading ? (
          [0, 1, 2].map((index) => (
            <div
              key={index}
              className={`${cardClass} ${
                index === 2 ? "sm:col-span-2 lg:col-span-1" : ""
              }`}
            >
              <div className="skeleton h-3 w-20" />
              <div className="mt-3 skeleton h-7 w-28" />
              <div className="mt-2 skeleton h-3 w-32" />
              <div className="mt-auto space-y-2 border-t border-stone-100 pt-3 dark:border-stone-800/70">
                <div className="skeleton h-3 w-28" />
                <div className="skeleton h-3 w-full" />
                <div className="skeleton h-3 w-4/5" />
              </div>
            </div>
          ))
        ) : (
          <>
            <article className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>{dict.totalListeners}</p>
                <span className={iconClass}>
                  <ActivityIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2">
                <p className={valueClass}>
                  <span className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${statusTone}`} />
                    <span>{formatNumber(running, lang)}</span>
                    <span className="font-medium text-stone-400 dark:text-stone-500">
                      / {formatNumber(listeners.length, lang)}
                    </span>
                  </span>
                </p>
                <p className={contextClass}>{listenersContext}</p>
              </div>

              <div className={previewDividerClass}>
                <p className={previewHeadingClass}>{dict.channelSnapshot}</p>
                {channelPreview.length ? (
                  <ul className={previewListClass}>
                    {channelPreview.map((listener, index) => (
                      <li key={listener.ref}>
                        <Link
                          href={`/listeners/${listener.ref}`}
                          className={previewRowClass}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass[listener.status]}`}
                            />
                            <span className="truncate text-xs font-medium text-stone-700 dark:text-stone-200">
                              {listener.label || `${dict.channel} ${index + 1}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-stone-400">
                            {formatNumber(listener.payment_count, lang)} {dict.paymentsUnit}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-stone-400">{dict.noListeners}</p>
                )}
                {moreChannels > 0 ? (
                  <p className="mt-1 px-2 text-[11px] text-stone-400">
                    +{formatNumber(moreChannels, lang)} {dict.moreChannels}
                  </p>
                ) : null}
              </div>
            </article>

            <article className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>{dict.totalPayments}</p>
                <span className={iconClass}>
                  <ListIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2">
                <p className={valueClass}>{formatNumber(paymentCount, lang)}</p>
                <p
                  className={`mt-1 text-xs font-medium ${
                    paymentsToday > 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-stone-500 dark:text-stone-400"
                  }`}
                >
                  {paymentsToday > 0
                    ? `+${formatNumber(paymentsToday, lang)} ${dict.today}`
                    : dict.noPaymentsToday}
                </p>
              </div>

              <div className={previewDividerClass}>
                <p className={previewHeadingClass}>{dict.latestPayments}</p>
                {recentQuery.isLoading ? (
                  <div className="mt-2 space-y-1.5">
                    {[0, 1, 2].map((index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-3 px-2 py-1"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="skeleton h-3 w-24" />
                          <div className="skeleton h-2.5 w-32" />
                        </div>
                        <div className="skeleton h-3 w-14" />
                      </div>
                    ))}
                  </div>
                ) : recentQuery.isError ? (
                  <p className="mt-2 px-2 text-xs text-stone-400">
                    {dict.previewUnavailable}
                  </p>
                ) : recentPayments.length ? (
                  <ul className={previewListClass}>
                    {recentPayments.map((payment, index) => (
                      <li key={`${payment.received_at}-${payment.name}-${index}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedPayment(payment)}
                          className={previewRowClass}
                        >
                          <span className="min-w-0 text-start">
                            <span className="block truncate text-xs font-medium text-stone-700 dark:text-stone-200">
                              {payment.name}
                            </span>
                            <span className="block truncate text-[11px] text-stone-400">
                              {channelNameByRef.get(payment.listener_ref) ??
                                payment.listener_label ??
                                dict.channel}{" "}
                              · {formatRelativeTime(payment.received_at, lang)}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 text-xs font-semibold tabular-nums ${
                              payment.kind === "refund"
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-stone-900 dark:text-stone-100"
                            }`}
                          >
                            {formatNumber(payment.value, lang)}
                            <span className="ms-0.5 text-[10px] font-medium text-stone-400">
                              {payment.currency}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 px-2 text-xs text-stone-400">
                    {dict.noPaymentsYet}
                  </p>
                )}
              </div>
            </article>

            <article className={`${cardClass} sm:col-span-2 lg:col-span-1`}>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>{dict.totalValue}</p>
                <span className={iconClass}>
                  <WalletIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  {totalEntries.length ? (
                    totalEntries.map(([code, value], index) => (
                      <span key={code} className="inline-flex items-baseline gap-1">
                        {index > 0 ? (
                          <span aria-hidden="true" className="text-stone-300">
                            ·
                          </span>
                        ) : null}
                        <span className={valueClass}>
                          {formatNumber(value, lang)}
                        </span>
                        <span className="text-sm font-medium text-stone-500 dark:text-stone-400">
                          {code}
                        </span>
                      </span>
                    ))
                  ) : (
                    <span className={valueClass}>{formatNumber(0, lang)}</span>
                  )}
                </div>
                <p className={contextClass}>
                  {lastPaymentAt
                    ? `${dict.lastPayment} ${formatRelativeTime(lastPaymentAt, lang)}`
                    : dict.noPaymentsYet}
                </p>
              </div>

              <div className={previewDividerClass}>
                <p className={previewHeadingClass}>{dict.valueByChannel}</p>
                {valueChannels.length ? (
                  <ul className={previewListClass}>
                    {valueChannels.map(({ listener, index, totals: channelTotals }) => (
                      <li
                        key={listener.ref}
                        className="flex items-start justify-between gap-3 rounded-lg px-2 py-1.5 transition hover:bg-stone-50 dark:hover:bg-stone-800/60"
                      >
                        <Link
                          href={`/listeners/${listener.ref}`}
                          className="min-w-0 truncate text-xs font-medium text-stone-700 transition hover:text-emerald-700 dark:text-stone-200 dark:hover:text-emerald-400"
                        >
                          {listener.label || `${dict.channel} ${index + 1}`}
                        </Link>
                        <span className="min-w-0 break-words text-end text-[11px] font-semibold tabular-nums text-stone-500 dark:text-stone-400">
                          {channelTotals
                            .map(([code, value]) => `${formatNumber(value, lang)} ${code}`)
                            .join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 px-2 text-xs text-stone-400">
                    {dict.noPaymentsYet}
                  </p>
                )}
                {moreValueChannels > 0 ? (
                  <p className="mt-1 px-2 text-[11px] text-stone-400">
                    +{formatNumber(moreValueChannels, lang)} {dict.moreChannels}
                  </p>
                ) : null}
              </div>
            </article>
          </>
        )}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-stone-900">{dict.listeners}</h2>
        {listeners.length ? (
          <span className="badge bg-stone-100 text-stone-600">
            {formatNumber(listeners.length, lang)}
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {[0, 1].map((index) => (
            <div key={index} className="card p-5">
              <div className="skeleton h-5 w-2/5" />
              <div className="mt-3 skeleton h-3 w-3/5" />
              <div className="mt-6 skeleton h-20 w-full" />
              <div className="mt-4 skeleton h-9 w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="card mt-4 flex flex-col items-center p-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangleIcon className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-semibold text-stone-900">{dict.loadFailed}</h3>
          <p className="mt-1.5 text-sm text-stone-500">
            {errorMessage(error, dict.genericError)}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-5"
            onClick={() => void refetch()}
            disabled={isLoading}
          >
            {isLoading ? <Spinner className="h-4 w-4" /> : null}
            {dict.retry}
          </button>
        </div>
      ) : listeners.length === 0 ? (
        <div className="card mt-4">
          <EmptyState
            icon={<BotIcon className="h-7 w-7" />}
            title={dict.noListeners}
            description={dict.noListenersHint}
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowCreate(true)}
              >
                <PlusIcon className="h-4 w-4" />
                {dict.addFirstListener}
              </button>
            }
          />
        </div>
      ) : (
        <div
          className={`mt-4 grid gap-4 ${
            listeners.length > 1 ? "lg:grid-cols-2" : ""
          }`}
        >
          {listeners.map((listener) => (
            <ListenerCard key={listener.ref} listener={listener} />
          ))}
        </div>
      )}

      {showCreate ? (
        <ListenerFormModal mode="create" onClose={() => setShowCreate(false)} />
      ) : null}

      {selectedPayment ? (
        <PaymentDetailModal
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
        />
      ) : null}
    </div>
  );
}
