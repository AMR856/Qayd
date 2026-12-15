"use client";

import { DetailsModal } from "@/components/ui/DetailsModal";
import type { DetailRow } from "@/components/ui/DetailsModal";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMonth, formatNumber } from "@/lib/format";
import type { Dictionary, Lang } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n-context";
import type { Payment } from "@/lib/types";

export function paymentDetailRows(
  payment: Payment,
  dict: Dictionary,
  lang: Lang,
): DetailRow[] {
  return [
    { label: dict.paymentId, value: payment.id, mono: true, ltr: true },
    {
      label: dict.typeLabel,
      value: payment.kind === "refund" ? dict.kindRefund : dict.kindPayment,
    },
    { label: dict.name, value: payment.name },
    {
      label: dict.value,
      value: `${formatNumber(payment.value, lang)} ${
        payment.currency === "USD" ? dict.usd : dict.syp
      }`,
    },
    { label: dict.currency, value: payment.currency },
    { label: dict.month, value: formatMonth(payment.month, lang) },
    { label: dict.source, value: payment.source || "—" },
    { label: dict.receivedAt, value: formatDateTime(payment.received_at, lang) },
    {
      label: dict.messageDate,
      value: formatDateTime(payment.message_date, lang),
    },
    {
      label: dict.messageId,
      value: payment.message_id ?? "—",
      mono: true,
      ltr: true,
    },
    {
      label: dict.updateId,
      value: payment.update_id ?? "—",
      mono: true,
      ltr: true,
    },
    {
      label: dict.itemIndex,
      value: payment.item_index,
      mono: true,
      ltr: true,
    },
    {
      label: dict.description,
      value: payment.description || "—",
      wide: true,
    },
  ];
}

export function PaymentDetailModal({
  payment,
  onClose,
}: {
  payment: Payment;
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();
  return (
    <DetailsModal
      title={dict.paymentDetails}
      rows={paymentDetailRows(payment, dict, lang)}
      onClose={onClose}
    />
  );
}

export function PaymentDetailCard({ payment }: { payment: Payment }) {
  const { dict, lang } = useI18n();
  const rows = paymentDetailRows(payment, dict, lang);

  return (
    <li className="rounded-xl border border-stone-200 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-stone-900">{payment.name}</span>
        <span
          className={cn(
            "text-sm font-semibold tabular-nums",
            payment.kind === "refund" ? "text-rose-600" : "text-stone-900",
          )}
        >
          {formatNumber(payment.value, lang)}{" "}
          <span className="text-[10px] font-medium text-stone-400">
            {payment.currency === "USD" ? dict.usd : dict.syp}
          </span>
        </span>
      </div>
      <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
        {rows.map((row, index) =>
          row.wide ? (
            <div key={`${row.label}-${index}`} className="sm:col-span-2">
              <dt className="text-stone-500">{row.label}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words rounded-lg bg-stone-50 px-2.5 py-1.5 text-stone-700">
                {row.value}
              </dd>
            </div>
          ) : (
            <div key={`${row.label}-${index}`} className="flex items-start justify-between gap-3">
              <dt className="text-stone-500">{row.label}</dt>
              <dd
                dir={row.ltr ? "ltr" : undefined}
                className={cn(
                  "min-w-0 break-all text-end font-medium text-stone-800",
                  row.mono && "font-mono",
                )}
              >
                {row.value}
              </dd>
            </div>
          ),
        )}
      </dl>
    </li>
  );
}
