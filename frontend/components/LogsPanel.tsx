"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ActivityIcon,
  AlertTriangleIcon,
  BotIcon,
  CheckIcon,
  InfoIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  TrashIcon,
  XIcon,
} from "@/components/Icons";
import { LogDetailModal } from "@/components/details/LogDetailModal";
import { AnimatedTabs, TabTransition } from "@/components/ui/AnimatedTabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { HoldButton } from "@/components/ui/HoldButton";
import { Spinner } from "@/components/ui/Spinner";
import { Switch } from "@/components/ui/Switch";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDayHeading, formatNumber, formatTime } from "@/lib/format";
import { useBulkDeleteLogs, useClearLogs, useDeleteLog, useLogs } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { LogFilters, LogItem, LogKind, LogLevel } from "@/lib/types";

type KindFilter = "all" | LogKind;
type LevelFilter = "all" | LogLevel;

const NOTICE_STORAGE_KEY = "qayd.logs.telegramDeletionNotice.dismissed";

function logText(item: LogItem): string {
  if (item.kind !== "event") return item.text;
  if (item.text === "Listener started") return "Tracking started";
  if (item.text === "Listener stopped") return "Tracking stopped";
  if (item.text === "Listener created") return "Channel added";
  return item.text;
}

function LogIcon({ item }: { item: LogItem }) {
  const text = logText(item);
  let icon = <InfoIcon className="h-3.5 w-3.5" />;
  let tone = "bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400";

  if (item.level === "error") {
    icon = <AlertTriangleIcon className="h-3.5 w-3.5" />;
    tone = "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400";
  } else if (item.level === "warning") {
    icon = <AlertTriangleIcon className="h-3.5 w-3.5" />;
    tone = "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400";
  } else if (item.kind === "message") {
    icon = <BotIcon className="h-3.5 w-3.5" />;
    tone = "bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400";
  } else if (text === "Tracking started") {
    icon = <PlayIcon className="h-3.5 w-3.5" />;
    tone = "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400";
  } else if (text === "Tracking resumed") {
    icon = <RefreshIcon className="h-3.5 w-3.5" />;
    tone = "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400";
  } else if (text === "Tracking stopped") {
    icon = <StopIcon className="h-3.5 w-3.5" />;
    tone = "bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400";
  } else if (text.includes("deleted") || text.includes("removed")) {
    icon = <TrashIcon className="h-3.5 w-3.5" />;
    tone = "bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400";
  }

  return (
    <span
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
        tone,
      )}
    >
      {icon}
    </span>
  );
}

function dayKey(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function LogsPanel({
  listenerId,
  running,
}: {
  listenerId: string;
  running: boolean;
}) {
  const { dict, lang } = useI18n();
  const [kind, setKind] = useState<KindFilter>("all");
  const [level, setLevel] = useState<LevelFilter>("all");
  const [autoRefresh, setAutoRefresh] = useState(running);
  const [noticeDismissed, setNoticeDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(NOTICE_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [selectedItem, setSelectedItem] = useState<LogItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [clearError, setClearError] = useState<string | null>(null);
  const deleteLog = useDeleteLog(listenerId);
  const bulkDeleteLogs = useBulkDeleteLogs(listenerId);
  const clearLogs = useClearLogs(listenerId);

  useEffect(() => {
    setAutoRefresh(running);
  }, [running]);

  useEffect(() => {
    setSelectionMode(false);
    setSelected(new Set());
  }, [kind, level]);

  const filters = useMemo<LogFilters>(
    () => ({
      kind: kind === "all" ? undefined : kind,
      level: level === "all" ? undefined : level,
    }),
    [kind, level],
  );

  const query = useLogs(listenerId, filters, autoRefresh);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const groups = useMemo(() => {
    const grouped = new Map<string, { label: string; items: LogItem[] }>();
    for (const item of items) {
      const key = dayKey(item.created_at);
      const group = grouped.get(key);
      if (group) {
        group.items.push(item);
      } else {
        grouped.set(key, {
          label: formatDayHeading(item.created_at, lang, {
            today: dict.todayHeading,
            yesterday: dict.yesterdayHeading,
          }),
          items: [item],
        });
      }
    }
    return [...grouped.entries()].map(([key, group]) => ({ key, ...group }));
  }, [items, lang, dict]);

  const selectedIds = useMemo(
    () => items.filter((item) => selected.has(item.id)).map((item) => item.id),
    [items, selected],
  );
  const selectedCount = selectedIds.length;
  const allSelected = items.length > 0 && selectedCount === items.length;

  const startSelection = () => {
    setSelectionMode(true);
    setSelected(new Set());
  };

  const cancelSelection = () => {
    setSelectionMode(false);
    setSelected(new Set());
  };

  const toggleSelected = (id: number) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)));
  };

  const clearLabel =
    kind === "event" ? dict.clearEvents : kind === "message" ? dict.clearMessages : dict.clearLogs;

  const dismissNotice = () => {
    setNoticeDismissed(true);
    try {
      window.localStorage.setItem(NOTICE_STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures; the note stays dismissed for this visit.
    }
  };

  const levelOptions: { value: LevelFilter; label: string }[] = [
    { value: "all", label: dict.allLevels },
    { value: "error", label: dict.errors },
    { value: "warning", label: dict.warning },
    { value: "info", label: dict.info },
  ];

  const kindOptions: { id: KindFilter; label: string }[] = [
    { id: "all", label: dict.all },
    { id: "message", label: dict.messages },
    { id: "event", label: dict.events },
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
        <AnimatedTabs
          variant="pill"
          value={kind}
          onChange={setKind}
          tabs={kindOptions}
        />

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <span>{dict.levelLabel}</span>
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value as LevelFilter)}
              className="h-9 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium text-stone-600 outline-none focus:border-emerald-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
            >
              {levelOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label
            className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400"
            title={dict.autoRefresh}
          >
            <Switch
              checked={autoRefresh}
              onChange={setAutoRefresh}
              ariaLabel={dict.autoRefresh}
            />
            <span className="flex items-center gap-1.5">
              <RefreshIcon
                className={cn("h-3.5 w-3.5", autoRefresh && "animate-spin")}
              />
              {dict.autoRefresh}
            </span>
          </label>

          {!selectionMode && items.length > 0 ? (
            <>
              <button
                type="button"
                onClick={startSelection}
                className="btn btn-secondary h-9 px-2.5 text-xs"
                title={dict.select}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                {dict.select}
              </button>
              <HoldButton
                onConfirm={() => {
                  setClearError(null);
                  setDeleteError(null);
                  setBulkError(null);
                  clearLogs.mutate(kind === "all" ? undefined : kind, {
                    onSuccess: () => {
                      setClearError(null);
                      cancelSelection();
                    },
                    onError: (error) =>
                      setClearError(errorMessage(error, dict.genericError)),
                  });
                }}
                pending={clearLogs.isPending}
                className="btn btn-secondary h-9 px-2.5 text-xs text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                title={clearLabel}
                ariaLabel={clearLabel}
              >
                <TrashIcon className="h-3.5 w-3.5" />
                {clearLabel}
              </HoldButton>
            </>
          ) : null}
        </div>
      </div>

      {deleteError || bulkError || clearError ? (
        <div className="flex items-start gap-2 border-b border-stone-200 bg-rose-50 px-4 py-2 text-xs leading-5 text-rose-700 dark:border-stone-800">
          <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="min-w-0 flex-1">{deleteError ?? bulkError ?? clearError}</p>
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setBulkError(null);
              setClearError(null);
            }}
            className="-m-1 rounded p-1 text-rose-400 transition hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60"
            title={dict.close}
            aria-label={dict.close}
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <TabTransition tabKey={kind}>
        {selectionMode ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-emerald-50/60 px-4 py-2 dark:border-stone-800 dark:bg-emerald-950/20">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-600 dark:text-stone-300">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-stone-300 text-emerald-600 focus:ring-emerald-500 dark:border-stone-600 dark:bg-stone-800"
                checked={allSelected}
                onChange={toggleAll}
              />
              {dict.selectAll}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                {formatNumber(selectedCount, lang)} {dict.selected}
              </span>
              <HoldButton
                onConfirm={() => {
                  if (selectedIds.length === 0) return;
                  setBulkError(null);
                  bulkDeleteLogs.mutate(selectedIds, {
                    onSuccess: () => {
                      setBulkError(null);
                      cancelSelection();
                    },
                    onError: (error) =>
                      setBulkError(errorMessage(error, dict.genericError)),
                  });
                }}
                pending={bulkDeleteLogs.isPending}
                disabled={selectedCount === 0}
                className="btn btn-danger h-8 px-3 text-xs"
                title={dict.holdToDelete}
                ariaLabel={dict.deleteSelected}
              >
                <TrashIcon className="h-3.5 w-3.5" />
                {dict.deleteSelected}
              </HoldButton>
              <button
                type="button"
                onClick={cancelSelection}
                className="btn btn-secondary h-8 px-3 text-xs"
              >
                {dict.cancel}
              </button>
            </div>
          </div>
        ) : null}

        {!noticeDismissed && items.some((item) => item.kind === "message") ? (
          <div className="flex items-start gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2 text-[11px] leading-5 text-stone-500 dark:border-stone-800 dark:bg-stone-900/40 dark:text-stone-400">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p className="min-w-0 flex-1">{dict.telegramDeletionNotice}</p>
            <button
              type="button"
              onClick={dismissNotice}
              className="-m-1 rounded p-1 text-stone-400 transition hover:bg-stone-200/60 hover:text-stone-600 dark:hover:bg-stone-800 dark:hover:text-stone-300"
              title={dict.close}
              aria-label={dict.close}
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

      {query.isLoading ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3, 4].map((index) => (
            <div key={index} className="flex items-center gap-2.5">
              <div className="skeleton h-6 w-6 shrink-0 rounded-full" />
              <div className="skeleton h-3 flex-1" />
              <div className="skeleton h-3 w-10 shrink-0" />
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <div className="px-4 py-10 text-center">
          <AlertTriangleIcon className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm text-stone-600">
            {errorMessage(query.error, dict.loadFailed)}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4 h-9 text-xs"
            onClick={() => void query.refetch()}
          >
            {dict.retry}
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon className="h-7 w-7" />}
          title={dict.noLogs}
          description={dict.noLogsHint}
        />
      ) : (
        <>
          <div className="divide-y divide-stone-100 dark:divide-stone-800/60">
            {groups.map((group) => (
              <section key={group.key}>
                <h3 className="bg-stone-50 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:bg-stone-900/50 dark:text-stone-400">
                  {group.label}
                </h3>
                <ul className="divide-y divide-stone-100 dark:divide-stone-800/60">
                  {group.items.map((item) => {
                    const text = logText(item);
                    const refId = item.message_id ?? item.update_id;

                    return (
                      <li
                        key={item.id}
                        role={selectionMode ? undefined : "button"}
                        tabIndex={selectionMode ? undefined : 0}
                        onClick={
                          selectionMode ? undefined : () => setSelectedItem(item)
                        }
                        onKeyDown={
                          selectionMode
                            ? undefined
                            : (event) => {
                                if (event.target !== event.currentTarget) return;
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setSelectedItem(item);
                                }
                              }
                        }
                        className={cn(
                          "group flex items-center gap-2.5 px-4 py-2",
                          !selectionMode &&
                            "cursor-pointer transition hover:bg-stone-50/70 dark:hover:bg-stone-800/50",
                          selectionMode &&
                            selected.has(item.id) &&
                            "bg-emerald-50/60 dark:bg-emerald-950/20",
                        )}
                      >
                        {selectionMode ? (
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 cursor-pointer rounded border-stone-300 text-emerald-600 focus:ring-emerald-500 dark:border-stone-600 dark:bg-stone-800"
                            checked={selected.has(item.id)}
                            onChange={() => toggleSelected(item.id)}
                            aria-label={text}
                          />
                        ) : null}
                        <LogIcon item={item} />

                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <p
                            className={cn(
                              "truncate text-[13px] leading-5",
                              item.level === "error"
                                ? "text-rose-700 dark:text-rose-300"
                                : "text-stone-700 dark:text-stone-300",
                            )}
                            title={refId ? `${text} · #${refId}` : text}
                          >
                            {text}
                          </p>
                          {item.parsed_count > 0 ? (
                            <span
                              className="shrink-0 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                              title={dict.parsed}
                            >
                              {item.parsed_count} {dict.parsed}
                            </span>
                          ) : null}
                          {item.edited_at ? (
                            <span className="shrink-0 text-[10px] font-semibold text-violet-600 dark:text-violet-400">
                              {dict.edited}
                            </span>
                          ) : null}
                        </div>

                        <time
                          className="shrink-0 text-[11px] tabular-nums text-stone-400"
                          dateTime={item.created_at}
                        >
                          {formatTime(item.created_at, lang)}
                        </time>

                        {!selectionMode && item.kind === "message" ? (
                          <HoldButton
                            onConfirm={() => {
                              setDeleteError(null);
                              deleteLog.mutate(item.id, {
                                onError: (error) =>
                                  setDeleteError(
                                    errorMessage(error, dict.genericError),
                                  ),
                              });
                            }}
                            pending={deleteLog.isPending}
                            className="shrink-0 rounded-md p-1 text-stone-300 transition-colors hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                            title={dict.holdToDelete}
                            ariaLabel={dict.deleteMessage}
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                          </HoldButton>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>

          {query.hasNextPage ? (
            <div className="border-t border-stone-200 p-3 dark:border-stone-800">
              <button
                type="button"
                className="btn btn-secondary h-9 w-full text-xs"
                onClick={() => void query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
              >
                {query.isFetchingNextPage ? <Spinner className="h-4 w-4" /> : null}
                {dict.loadOlder}
              </button>
            </div>
          ) : null}
        </>
      )}
      </TabTransition>

      {selectedItem ? (
        <LogDetailModal
          listenerId={listenerId}
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
        />
      ) : null}
    </div>
  );
}
