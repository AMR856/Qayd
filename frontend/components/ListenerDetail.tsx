"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  InfoIcon,
  PencilIcon,
  PlayIcon,
  StopIcon,
  TrashIcon,
} from "@/components/Icons";
import { ListenerFormModal } from "@/components/ListenerFormModal";
import { LogsPanel } from "@/components/LogsPanel";
import { PaymentsPanel } from "@/components/PaymentsPanel";
import { AnimatedTabs, TabTransition } from "@/components/ui/AnimatedTabs";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { errorMessage } from "@/lib/api";
import { formatDateTime, formatNumber, formatRelativeTime } from "@/lib/format";
import {
  useDeleteListener,
  useListener,
  useStartListener,
  useStopListener,
} from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";

type Tab = "logs" | "payments";

export function ListenerDetail({ id }: { id: string }) {
  const { dict, lang } = useI18n();
  const router = useRouter();
  const listenerQuery = useListener(id);
  const start = useStartListener(id);
  const stop = useStopListener(id);
  const remove = useDeleteListener(id);

  const [tab, setTab] = useState<Tab>("payments");
  const [showEdit, setShowEdit] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [copiedInfoKey, setCopiedInfoKey] = useState<string | null>(null);

  const listener = listenerQuery.data;
  const pending = start.isPending || stop.isPending;
  const isRunning = listener?.status === "running";

  if (listenerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-4 w-32" />
        <div className="skeleton h-9 w-64" />
        <div className="skeleton h-4 w-80" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="skeleton h-24 w-full" />
          ))}
        </div>
        <div className="skeleton h-64 w-full" />
      </div>
    );
  }

  if (listenerQuery.isError || !listener) {
    return (
      <div className="card mx-auto max-w-md p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <AlertTriangleIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold">{dict.listenerNotFound}</h1>
        <p className="mt-1.5 text-sm text-stone-500">{dict.listenerNotFoundHint}</p>
        <Link href="/" className="btn btn-secondary mt-6">
          <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" />
          {dict.back}
        </Link>
      </div>
    );
  }

  const toggle = () => {
    setActionError(null);
    const mutation = isRunning ? stop : start;
    mutation.mutate(undefined, {
      onError: (error) => setActionError(errorMessage(error, dict.genericError)),
    });
  };

  const title = listener.label || listener.chat_title || listener.channel_input;

  const stats = [
    {
      label: dict.totalPayments,
      value: formatNumber(listener.payment_count, lang),
      sub: null,
    },
    {
      label: `${dict.totalValue} (${dict.syp})`,
      value: formatNumber(listener.total_value, lang),
      sub: null,
    },
    {
      label: dict.totalValueUsd,
      value: `$${formatNumber(listener.total_usd, lang)}`,
      sub: null,
    },
    {
      label: dict.lastPayment,
      value: listener.last_payment_at
        ? formatRelativeTime(listener.last_payment_at, lang)
        : dict.noneYet,
      sub: listener.last_payment_at
        ? formatDateTime(listener.last_payment_at, lang)
        : null,
    },
  ];

  const channelIdValue = String(listener.resolved_chat_id ?? listener.channel_input);
  const infoRows: { label: string; value: string; ltr: boolean; copyValue?: string }[] = [
    {
      label: dict.username,
      value: listener.bot_username ? `@${listener.bot_username}` : "—",
      ltr: true,
    },
    {
      label: dict.channelId,
      value: channelIdValue,
      ltr: true,
      copyValue: channelIdValue,
    },
    { label: dict.token, value: listener.token_hint, ltr: true },
    { label: dict.created, value: formatDateTime(listener.created_at, lang), ltr: false },
  ];

  const copyInfoValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedInfoKey(key);
      window.setTimeout(() => setCopiedInfoKey(null), 1600);
    } catch {
      setCopiedInfoKey(null);
    }
  };

  return (
    <div>
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-500 transition hover:text-stone-800"
      >
        <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" />
        {dict.back}
      </Link>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-stone-900">
              {title}
            </h1>
            <StatusBadge status={listener.status} />
          </div>

        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            disabled={pending}
            className={isRunning ? "btn btn-secondary" : "btn btn-primary"}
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
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            className="btn btn-secondary"
          >
            <InfoIcon className="h-4 w-4" />
            {dict.botInfo}
          </button>
          <button
            type="button"
            onClick={() => setShowEdit(true)}
            disabled={isRunning}
            title={isRunning ? dict.editRequiresStop : dict.edit}
            className="btn btn-secondary"
          >
            <PencilIcon className="h-4 w-4" />
            {dict.edit}
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setShowDelete(true);
            }}
            className="btn btn-ghost text-rose-600 hover:bg-rose-50"
            title={dict.delete}
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {listener.last_error ? (
        <div className="mt-5 flex gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">{dict.lastError}</p>
            <p className="mt-0.5 leading-6">{listener.last_error}</p>
          </div>
        </div>
      ) : null}

      {actionError ? (
        <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </p>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="text-xs font-medium text-stone-500">{stat.label}</p>
            <p className="mt-2 break-words text-[28px] font-semibold leading-none tracking-tight tabular-nums text-stone-900 dark:text-stone-50">
              <bdi>{stat.value}</bdi>
            </p>
            {stat.sub ? (
              <p className="mt-1.5 text-xs text-stone-500">{stat.sub}</p>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-8">
        <AnimatedTabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "payments", label: dict.payments },
            { id: "logs", label: dict.logs },
          ]}
        />
      </div>

      <TabTransition tabKey={tab} className="mt-4">
        {tab === "logs" ? (
          <LogsPanel listenerId={listener.id} running={isRunning} />
        ) : (
          <PaymentsPanel listenerId={listener.id} running={isRunning} />
        )}
      </TabTransition>

      {showInfo ? (
        <Modal title={dict.botInformation} onClose={() => setShowInfo(false)}>
          <dl className="space-y-4 text-sm">
            {infoRows.map((row) => {
              const copyValue = row.copyValue;
              return (
                <div
                  key={row.label}
                  className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"
                >
                  <dt className="text-stone-500">{row.label}</dt>
                  <dd
                    dir={row.ltr ? "ltr" : undefined}
                    className="flex min-w-0 items-center gap-1.5 text-end font-mono text-stone-900"
                  >
                    <span className="min-w-0 break-all">{row.value}</span>
                    {copyValue ? (
                      <button
                        type="button"
                        className="rounded p-0.5 text-stone-400 transition hover:text-stone-700 dark:hover:text-stone-200"
                        onClick={() => void copyInfoValue(row.label, copyValue)}
                        aria-label={dict.copyChannelId}
                        title={dict.copyChannelId}
                      >
                        {copiedInfoKey === row.label ? (
                          <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <CopyIcon className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ) : null}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Modal>
      ) : null}

      {showEdit ? (
        <ListenerFormModal
          mode="edit"
          listener={listener}
          onClose={() => setShowEdit(false)}
        />
      ) : null}

      {showDelete ? (
        <ConfirmDialog
          title={dict.confirmDeleteTitle}
          text={dict.confirmDeleteText}
          confirmLabel={dict.deleteListener}
          pendingLabel={dict.deleting}
          pending={remove.isPending}
          error={deleteError}
          onClose={() => setShowDelete(false)}
          onConfirm={() =>
            remove.mutate(undefined, {
              onSuccess: () => {
                router.replace("/");
                router.refresh();
              },
              onError: (error) =>
                setDeleteError(errorMessage(error, dict.genericError)),
            })
          }
        />
      ) : null}
    </div>
  );
}
