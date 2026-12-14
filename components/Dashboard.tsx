"use client";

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
import { EmptyState } from "@/components/ui/EmptyState";
import { Spinner } from "@/components/ui/Spinner";
import { errorMessage } from "@/lib/api";
import { formatNumber, formatRelativeTime } from "@/lib/format";
import { useListeners } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";

export function Dashboard() {
  const { dict, lang } = useI18n();
  const { data, error, isLoading, refetch } = useListeners();
  const [showCreate, setShowCreate] = useState(false);

  const listeners = data ?? [];
  const running = listeners.filter((listener) => listener.status === "running").length;
  const stopped = listeners.length - running;
  const paymentCount = listeners.reduce((sum, listener) => sum + listener.payment_count, 0);
  const paymentsToday = listeners.reduce((sum, listener) => sum + listener.payments_today, 0);
  const totalValue = listeners.reduce((sum, listener) => sum + listener.total_value, 0);
  const totalUsd = listeners.reduce((sum, listener) => sum + listener.total_usd, 0);
  const lastPaymentAt = listeners.reduce<string | null>((latest, listener) => {
    if (!listener.last_payment_at) return latest;
    if (!latest) return listener.last_payment_at;
    return new Date(listener.last_payment_at) > new Date(latest)
      ? listener.last_payment_at
      : latest;
  }, null);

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
  const cardClass = "card flex min-h-[110px] flex-col p-3.5";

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
            <div key={index} className={cardClass}>
              <div className="skeleton h-3 w-20" />
              <div className="mt-auto space-y-2">
                <div className="skeleton h-7 w-28" />
                <div className="skeleton h-3 w-32" />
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
              <div className="mt-auto">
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
            </article>

            <article className={cardClass}>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>{dict.totalPayments}</p>
                <span className={iconClass}>
                  <ListIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-auto">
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
            </article>

            <article className={`${cardClass} sm:col-span-2 lg:col-span-1`}>
              <div className="flex items-center justify-between gap-2">
                <p className={labelClass}>{dict.totalValue}</p>
                <span className={iconClass}>
                  <WalletIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-auto">
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className={valueClass}>{formatNumber(totalValue, lang)}</span>
                  <span className="text-sm font-medium text-stone-500 dark:text-stone-400">
                    {dict.syp}
                  </span>
                  {totalUsd > 0 ? (
                    <span className="text-xs font-medium text-stone-600 tabular-nums dark:text-stone-300">
                      <bdi>+ ${formatNumber(totalUsd, lang)}</bdi>
                    </span>
                  ) : null}
                </div>
                <p className={contextClass}>
                  {lastPaymentAt
                    ? `${dict.lastPayment} ${formatRelativeTime(lastPaymentAt, lang)}`
                    : dict.noPaymentsYet}
                </p>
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
            <ListenerCard key={listener.id} listener={listener} />
          ))}
        </div>
      )}

      {showCreate ? (
        <ListenerFormModal mode="create" onClose={() => setShowCreate(false)} />
      ) : null}
    </div>
  );
}
