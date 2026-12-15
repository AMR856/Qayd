"use client";

import { PaymentDetailCard } from "@/components/details/PaymentDetailModal";
import { DetailsModal } from "@/components/ui/DetailsModal";
import type { DetailRow } from "@/components/ui/DetailsModal";
import { Spinner } from "@/components/ui/Spinner";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useLogDetail } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { LogItem } from "@/lib/types";

export function LogDetailModal({
  listenerId,
  item,
  onClose,
}: {
  listenerId: string;
  item: LogItem;
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();
  const detailQuery = useLogDetail(
    listenerId,
    item.id,
    item.kind === "message",
  );
  const log = detailQuery.data ?? item;
  const payments = detailQuery.data?.payments ?? [];

  const levelLabel =
    log.level === "error"
      ? dict.statusError
      : log.level === "warning"
        ? dict.warning
        : dict.info;

  const rows: DetailRow[] = [
    {
      label: dict.typeLabel,
      value: log.kind === "message" ? dict.kindMessage : dict.kindEvent,
    },
    { label: dict.levelLabel, value: levelLabel },
    { label: dict.logId, value: log.id, mono: true, ltr: true },
    {
      label: dict.updateId,
      value: log.update_id ?? "—",
      mono: true,
      ltr: true,
    },
    {
      label: dict.messageId,
      value: log.message_id ?? "—",
      mono: true,
      ltr: true,
    },
    { label: dict.parsedCount, value: log.parsed_count },
    {
      label: dict.editedAt,
      value: log.edited_at ? formatDateTime(log.edited_at, lang) : "—",
    },
    { label: dict.createdAt, value: formatDateTime(log.created_at, lang) },
    { label: dict.content, value: log.text, wide: true },
  ];

  return (
    <DetailsModal
      title={log.kind === "message" ? dict.messageDetails : dict.eventDetails}
      rows={rows}
      onClose={onClose}
    >
      {log.kind === "message" ? (
        <section className="border-t border-stone-200 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900">
              {dict.linkedPayments}
            </h3>
            {detailQuery.data ? (
              <span className="badge bg-stone-100 text-stone-600">
                {payments.length}
              </span>
            ) : null}
          </div>

          {detailQuery.isLoading ? (
            <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
              <Spinner className="h-4 w-4" />
              {dict.loading}
            </div>
          ) : detailQuery.isError ? (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {errorMessage(detailQuery.error, dict.loadFailed)}
            </p>
          ) : payments.length === 0 ? (
            <p className="mt-2 text-xs text-stone-500">
              {dict.noLinkedPayments}
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {payments.map((payment) => (
                <PaymentDetailCard key={payment.id} payment={payment} />
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </DetailsModal>
  );
}
