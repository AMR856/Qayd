"use client";

import { DetailsModal } from "@/components/ui/DetailsModal";
import type { DetailRow } from "@/components/ui/DetailsModal";
import { useI18n } from "@/lib/i18n-context";
import type { ResolvedSale } from "@/lib/packages/analytics";
import {
  formatPackageDate,
  formatPackageName,
  formatPackageTime,
  formatPackagesMoney,
} from "@/lib/packages/format";
import { resolveDate } from "@/lib/packages/parser";
import type { ChatMessage, Contact, DateOrder } from "@/lib/packages/types";

export function SaleDetailModal({
  sale,
  onClose,
}: {
  sale: ResolvedSale;
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();
  const rows: DetailRow[] = [
    { label: dict.packagesCustomer, value: sale.customer },
    { label: dict.packagesPhone, value: sale.phone || "—", ltr: true },
    {
      label: dict.packagesPackage,
      value: formatPackageName(sale.packageGb, lang, dict.packagesGb),
    },
    {
      label: dict.value,
      value: formatPackagesMoney(sale.price, lang, dict.packagesCurrency),
    },
    { label: dict.date, value: formatPackageDate(sale.date, lang) },
    { label: dict.packagesTime, value: formatPackageTime(sale.date, lang) },
    { label: dict.sender, value: sale.sender || "—" },
    { label: dict.rawMessage, value: sale.raw || "—", wide: true },
  ];

  return (
    <DetailsModal
      title={dict.saleDetails}
      rows={rows}
      onClose={onClose}
    />
  );
}

export function ChatMessageDetailModal({
  message,
  dateOrder,
  onClose,
}: {
  message: ChatMessage;
  dateOrder: DateOrder;
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();
  const messageDate = resolveDate(message.date, dateOrder);
  const rows: DetailRow[] = [
    { label: dict.sender, value: message.sender || "—" },
    { label: dict.date, value: formatPackageDate(messageDate, lang) },
    { label: dict.packagesTime, value: formatPackageTime(messageDate, lang) },
    { label: dict.content, value: message.body || "—", wide: true },
  ];

  return (
    <DetailsModal
      title={dict.messageDetails}
      rows={rows}
      onClose={onClose}
    />
  );
}

export function ContactDetailModal({
  contact,
  dateOrder,
  onClose,
}: {
  contact: Contact;
  dateOrder: DateOrder;
  onClose: () => void;
}) {
  const { dict, lang } = useI18n();
  const contactDate = resolveDate(contact.date, dateOrder);
  const rows: DetailRow[] = [
    { label: dict.packagesPhone, value: contact.phone, ltr: true },
    { label: dict.date, value: formatPackageDate(contactDate, lang) },
    { label: dict.packagesTime, value: formatPackageTime(contactDate, lang) },
    { label: dict.sender, value: contact.sender || "—" },
    { label: dict.rawMessage, value: contact.raw || "—", wide: true },
  ];

  return (
    <DetailsModal
      title={dict.contactDetails}
      rows={rows}
      onClose={onClose}
    />
  );
}
