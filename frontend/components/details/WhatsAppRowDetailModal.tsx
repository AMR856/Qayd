"use client";

import { DetailsModal } from "@/components/ui/DetailsModal";
import type { DetailRow } from "@/components/ui/DetailsModal";
import { formatDateTime, formatMonth, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n-context";
import type { ExportColumn, WhatsAppRow } from "@/lib/types";

export function WhatsAppRowDetailModal({
  row,
  columns,
  onClose,
}: {
  row: WhatsAppRow;
  columns: ExportColumn[];
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();

  const rows: DetailRow[] = [
    { label: dict.date, value: formatDateTime(row.date, lang) },
    { label: dict.sender, value: row.sender || "—" },
    { label: dict.name, value: row.name || "—" },
    {
      label: dict.value,
      value:
        row.value === null
          ? "—"
          : `${formatNumber(row.value, lang)} ${
              row.currency === "USD" ? dict.usd : dict.syp
            }`,
    },
    { label: dict.currency, value: row.currency || "—" },
    {
      label: dict.typeLabel,
      value: row.kind === "refund" ? dict.kindRefund : dict.kindPayment,
    },
    {
      label: dict.month,
      value: row.month === null ? "—" : formatMonth(row.month, lang),
    },
    { label: dict.source, value: row.source || "—" },
    { label: dict.description, value: row.description || "—", wide: true },
    { label: dict.rawMessage, value: row.raw || "—", wide: true },
  ];

  return (
    <DetailsModal
      title={dict.paymentDetails}
      rows={rows}
      onClose={onClose}
    >
      {columns.length > 0 && row.cells.length > 0 ? (
        <section className="border-t border-stone-200 pt-4">
          <h3 className="text-sm font-semibold text-stone-900">
            {dict.columnsLabel}
          </h3>
          <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
            {columns.map((column, index) => (
              <div
                key={column.key}
                className="flex items-start justify-between gap-3"
              >
                <dt className="text-stone-500">{column.header}</dt>
                <dd className="min-w-0 break-all text-end font-medium text-stone-900">
                  {row.cells[index] || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </DetailsModal>
  );
}
