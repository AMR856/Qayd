"use client";

import type { ReactNode } from "react";

import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";

export type DetailRow = {
  label: string;
  value: ReactNode;
  mono?: boolean;
  ltr?: boolean;
  wide?: boolean;
};

export function DetailsModal({
  title,
  description,
  rows,
  onClose,
  size = "lg",
  children,
}: {
  title: string;
  description?: string;
  rows: DetailRow[];
  onClose: () => void;
  size?: "md" | "lg";
  children?: ReactNode;
}) {
  return (
    <Modal title={title} description={description} onClose={onClose} size={size}>
      <div className="space-y-5">
        <dl className="space-y-3 text-sm">
          {rows.map((row, index) =>
            row.wide ? (
              <div key={`${row.label}-${index}`}>
                <dt className="text-xs font-medium text-stone-500">{row.label}</dt>
                <dd
                  dir={row.ltr ? "ltr" : undefined}
                  className={cn(
                    "mt-1 whitespace-pre-wrap break-words rounded-xl bg-stone-50 px-3 py-2.5 text-stone-800",
                    row.mono && "font-mono text-xs",
                  )}
                >
                  {row.value}
                </dd>
              </div>
            ) : (
              <div
                key={`${row.label}-${index}`}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"
              >
                <dt className="text-stone-500">{row.label}</dt>
                <dd
                  dir={row.ltr ? "ltr" : undefined}
                  className={cn(
                    "min-w-0 break-all text-end font-medium text-stone-900",
                    row.mono && "font-mono",
                  )}
                >
                  {row.value}
                </dd>
              </div>
            ),
          )}
        </dl>
        {children}
      </div>
    </Modal>
  );
}
