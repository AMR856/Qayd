import type { Lang } from "@/lib/i18n";
import { localeFor } from "@/lib/i18n";

export function formatDateTime(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeFor(lang), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatTime(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeFor(lang), {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDayHeading(
  value: string | null | undefined,
  lang: Lang,
  labels: { today: string; yesterday: string },
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, now)) return labels.today;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(date, yesterday)) return labels.yesterday;
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: "medium" }).format(date);
}

export function formatDate(value: string | null | undefined, lang: Lang): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: "medium" }).format(date);
}

export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(localeFor(lang), {
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatMoney(value: number, currency: string, lang: Lang): string {
  return `${formatNumber(value, lang)} ${currency}`;
}

export function nonzeroTotals(
  totals: Record<string, number> | null | undefined,
): [string, number][] {
  return Object.entries(totals ?? {}).filter(
    ([, value]) => Math.abs(value) > 1e-9,
  );
}

export function formatChannelName(value: string): string {
  return value
    .replace(/[\s_-]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((word) => {
      const [first = "", ...rest] = Array.from(word);
      return first.toUpperCase() + rest.join("").toLowerCase();
    })
    .join(" ");
}

export function formatMonth(month: number, lang: Lang): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) return "—";
  return new Intl.DateTimeFormat(localeFor(lang), { month: "long" }).format(
    new Date(2024, month - 1, 1),
  );
}

export function formatRelativeTime(
  value: string | null | undefined,
  lang: Lang,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const seconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absolute = Math.abs(seconds);
  const formatter = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: "auto" });
  if (absolute < 60) return formatter.format(seconds, "second");
  if (absolute < 3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (absolute < 86400) return formatter.format(Math.round(seconds / 3600), "hour");
  if (absolute < 2592000) return formatter.format(Math.round(seconds / 86400), "day");
  if (absolute < 31536000) return formatter.format(Math.round(seconds / 2592000), "month");
  return formatter.format(Math.round(seconds / 31536000), "year");
}
