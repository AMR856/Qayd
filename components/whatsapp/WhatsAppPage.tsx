"use client";

import { useMemo, useRef, useState } from "react";

import {
  AlertTriangleIcon,
  DownloadIcon,
  FileIcon,
  SearchIcon,
  UploadIcon,
  XIcon,
} from "@/components/Icons";
import { WhatsAppRowDetailModal } from "@/components/details/WhatsAppRowDetailModal";
import { Spinner } from "@/components/ui/Spinner";
import { apiFetchBlob, errorMessage } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatMonth, formatNumber } from "@/lib/format";
import { useListeners, useParseWhatsapp } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { DateOrder, WhatsAppParseResponse, WhatsAppRow } from "@/lib/types";

const MAX_BYTES = 40 * 1024 * 1024;
const TOTAL_TONES = [
  "bg-emerald-50 text-emerald-600",
  "bg-violet-50 text-violet-600",
  "bg-amber-50 text-amber-600",
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WhatsAppPage() {
  const { dict, lang } = useI18n();
  const parseExport = useParseWhatsapp();
  const listenersQuery = useListeners();
  const listeners = useMemo(
    () => listenersQuery.data ?? [],
    [listenersQuery.data],
  );

  const [file, setFile] = useState<File | null>(null);
  const [dateOrder, setDateOrder] = useState<DateOrder | "">("");
  const [selectedListenerId, setSelectedListenerId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<WhatsAppParseResponse | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [senderFilter, setSenderFilter] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<WhatsAppRow | null>(null);

  const months = useMemo(() => {
    const values = new Set<number>();
    for (const row of result?.rows ?? []) {
      if (row.month) values.add(row.month);
    }
    return [...values].sort((a, b) => a - b);
  }, [result]);

  const filteredRows = useMemo(() => {
    if (!result) return [];
    const needle = search.trim().toLowerCase();
    return result.rows.filter((row) => {
      if (monthFilter && String(row.month ?? "") !== monthFilter) return false;
      if (senderFilter && row.sender !== senderFilter) return false;
      if (!needle) return true;
      const haystack = [
        row.raw,
        row.name,
        row.description,
        row.sender,
        row.source,
        ...row.cells,
      ]
        .join("\n")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [result, search, monthFilter, senderFilter]);

  const hasFilters = Boolean(search || monthFilter || senderFilter);
  const listenerId =
    selectedListenerId && listeners.some((item) => item.ref === selectedListenerId)
      ? selectedListenerId
      : listeners[0]?.ref ?? "";

  const chooseFile = (next: File) => {
    setParseError(null);
    setExportError(null);
    if (!next.name.toLowerCase().endsWith(".txt")) {
      setParseError(dict.whatsappInvalidFile);
      return;
    }
    if (next.size > MAX_BYTES) {
      setParseError(dict.whatsappFileTooLarge);
      return;
    }
    setFile(next);
    setResult(null);
    setSelectedRow(null);
    setSearch("");
    setMonthFilter("");
    setSenderFilter("");
  };

  const parse = async () => {
    if (!file) return;
    setParseError(null);
    setExportError(null);
    try {
      const data = await parseExport.mutateAsync({
        file,
        dateOrder: dateOrder || null,
        listenerId: listenerId || null,
      });
      setResult(data);
      setSelectedRow(null);
      setSearch("");
      setMonthFilter("");
      setSenderFilter("");
    } catch (error) {
      setResult(null);
      setParseError(errorMessage(error, dict.genericError));
    }
  };

  const exportRows = async () => {
    if (filteredRows.length === 0) return;
    setExporting(true);
    setExportError(null);
    try {
      const { blob, filename } = await apiFetchBlob("/api/whatsapp/export.xlsx", {
        method: "POST",
        body: JSON.stringify({ rows: filteredRows }),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename ?? "whatsapp-payments.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(errorMessage(error, dict.genericError));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">
          {dict.whatsappTitle}
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-stone-500">
          {dict.whatsappSubtitle}
        </p>
      </div>

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-stone-900">
              {dict.whatsappUploadTitle}
            </h2>
            <p className="mt-1 text-xs text-stone-400">{dict.whatsappUploadHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {listeners.length > 0 ? (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="whatsapp-listener"
                  className="text-xs font-medium text-stone-500"
                >
                  {dict.whatsappCurrencyChannel}
                </label>
                <select
                  id="whatsapp-listener"
                  className="input h-9 max-w-[200px] py-1 text-xs"
                  value={listenerId}
                  disabled={parseExport.isPending}
                  onChange={(event) => setSelectedListenerId(event.target.value)}
                >
                  {listeners.map((listener, index) => (
                    <option key={listener.ref} value={listener.ref}>
                      {listener.label || `${dict.channel} ${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex items-center gap-2">
              <label
                htmlFor="whatsapp-date-order"
                className="text-xs font-medium text-stone-500"
              >
                {dict.whatsappDateOrder}
              </label>
              <select
                id="whatsapp-date-order"
                className="input h-9 w-auto py-1 text-xs"
                value={dateOrder}
                onChange={(event) =>
                  setDateOrder(event.target.value as DateOrder | "")
                }
              >
                <option value="">{dict.whatsappDateAuto}</option>
                <option value="dmy">{dict.whatsappDmy}</option>
                <option value="mdy">{dict.whatsappMdy}</option>
              </select>
            </div>
          </div>
        </div>

        <input
          ref={fileInput}
          type="file"
          accept=".txt,text/plain"
          className="hidden"
          onChange={(event) => {
            const next = event.target.files?.[0];
            if (next) chooseFile(next);
            event.target.value = "";
          }}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInput.current?.click()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              fileInput.current?.click();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const next = event.dataTransfer.files?.[0];
            if (next) chooseFile(next);
          }}
          className={cn(
            "mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition",
            dragging
              ? "border-emerald-500 bg-emerald-50/60"
              : "border-stone-300 hover:border-emerald-400 hover:bg-stone-50",
          )}
        >
          {file ? (
            <>
              <FileIcon className="h-7 w-7 text-emerald-600" />
              <p
                className="mt-2 max-w-full truncate text-sm font-medium text-stone-800"
                dir="auto"
              >
                {file.name}
              </p>
              <p className="mt-0.5 text-xs text-stone-400">
                {formatBytes(file.size)} · {dict.whatsappChooseFile}
              </p>
            </>
          ) : (
            <>
              <UploadIcon className="h-7 w-7 text-stone-400" />
              <p className="mt-2 text-sm font-medium text-stone-700">
                {dict.whatsappDrop}
              </p>
              <p className="mt-0.5 text-xs text-stone-400">
                {dict.whatsappChooseFile}
              </p>
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-stone-400">{dict.whatsappPrivacy}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void parse()}
            disabled={!file || parseExport.isPending}
          >
            {parseExport.isPending ? (
              <Spinner className="h-4 w-4" />
            ) : (
              <UploadIcon className="h-4 w-4" />
            )}
            {parseExport.isPending
              ? dict.whatsappParsing
              : result
                ? dict.whatsappReparse
                : dict.whatsappParse}
          </button>
        </div>

        {parseError ? (
          <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {parseError}
          </p>
        ) : null}
      </div>

      {result ? (
        <>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
            {[
              {
                label: dict.whatsappMessages,
                value: result.message_count,
                tone: "bg-sky-50 text-sky-600",
              },
              {
                label: dict.whatsappRows,
                value: result.row_count,
                tone: "bg-emerald-50 text-emerald-600",
              },
              {
                label: dict.whatsappUnmatched,
                value: result.unmatched_messages,
                tone: "bg-amber-50 text-amber-600",
              },
              ...Object.entries(result.totals ?? {}).map(([code, value], index) => ({
                label: `${dict.totalValue} (${code})`,
                value,
                tone: TOTAL_TONES[index % TOTAL_TONES.length],
              })),
            ].map((stat) => (
              <div key={stat.label} className="card p-4">
                <p className="truncate text-xs font-medium text-stone-400">
                  {stat.label}
                </p>
                <p
                  className={`mt-2 inline-flex rounded-lg px-2 py-1 text-lg font-semibold ${stat.tone}`}
                >
                  {formatNumber(stat.value, lang)}
                </p>
              </div>
            ))}
          </div>

          {result.date_order_ambiguous ? (
            <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{dict.whatsappAmbiguous}</p>
            </div>
          ) : null}

          {result.errors.length > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <p className="font-semibold">{dict.whatsappErrors}</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs">
                {result.errors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-stone-900">
                  {dict.whatsappSearch}
                </h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  {formatNumber(filteredRows.length, lang)} /{" "}
                  {formatNumber(result.rows.length, lang)}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void exportRows()}
                disabled={exporting || filteredRows.length === 0}
              >
                {exporting ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <DownloadIcon className="h-4 w-4" />
                )}
                {exporting ? dict.whatsappExporting : dict.whatsappExport}
              </button>
            </div>

            <div className="grid gap-2 border-b border-stone-200 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_150px_180px_auto]">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  className="input h-9 ps-9 text-xs"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={dict.whatsappSearch}
                  dir="auto"
                />
              </div>
              <select
                className="input h-9 py-1 text-xs"
                value={monthFilter}
                onChange={(event) => setMonthFilter(event.target.value)}
              >
                <option value="">{dict.allMonths}</option>
                {months.map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month, lang)}
                  </option>
                ))}
              </select>
              <select
                className="input h-9 py-1 text-xs"
                value={senderFilter}
                onChange={(event) => setSenderFilter(event.target.value)}
              >
                <option value="">{dict.whatsappSender}</option>
                {result.senders.map((sender) => (
                  <option key={sender} value={sender}>
                    {sender}
                  </option>
                ))}
              </select>
              {hasFilters ? (
                <button
                  type="button"
                  className="btn btn-ghost h-9 px-2 text-xs"
                  onClick={() => {
                    setSearch("");
                    setMonthFilter("");
                    setSenderFilter("");
                  }}
                >
                  <XIcon className="h-4 w-4" />
                  {dict.resetFilters}
                </button>
              ) : null}
            </div>

            {exportError ? (
              <p className="border-b border-rose-100 bg-rose-50 px-5 py-2 text-sm text-rose-700">
                {exportError}
              </p>
            ) : null}

            <div className="overflow-x-auto">
              {filteredRows.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-stone-700">
                    {dict.whatsappNoRows}
                  </p>
                  <p className="mt-1 text-xs text-stone-400">
                    {dict.whatsappNoRowsHint}
                  </p>
                </div>
              ) : (
                <table className="w-full min-w-[760px] text-start text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-[11px] uppercase tracking-wide text-stone-400">
                      {result.columns.map((column) => (
                        <th
                          key={column.key}
                          className="whitespace-nowrap px-4 py-2.5 text-start font-semibold"
                        >
                          {column.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredRows.map((row: WhatsAppRow, index) => (
                      <tr
                        key={index}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedRow(row)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedRow(row);
                          }
                        }}
                        className="cursor-pointer hover:bg-stone-50/60 focus-visible:bg-stone-50/60 focus-visible:outline-none"
                      >
                        {row.cells.map((cell, cellIndex) => (
                          <td
                            key={cellIndex}
                            className="max-w-[320px] truncate whitespace-nowrap px-4 py-2.5 text-stone-600"
                            title={cell}
                          >
                            {cell || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      ) : null}

      {selectedRow ? (
        <WhatsAppRowDetailModal
          row={selectedRow}
          columns={result?.columns ?? []}
          onClose={() => setSelectedRow(null)}
        />
      ) : null}
    </div>
  );
}
