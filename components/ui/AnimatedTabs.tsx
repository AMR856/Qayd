"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

type Tab<T extends string> = { id: T; label: string };

export function AnimatedTabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = "underline",
  className,
}: {
  tabs: readonly Tab<T>[];
  value: T;
  onChange: (id: T) => void;
  variant?: "underline" | "pill";
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef(new Map<T, HTMLButtonElement>());
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(
    null,
  );
  const signature = tabs.map((tab) => tab.label).join("\u0000");
  const pill = variant === "pill";

  const measure = useCallback(() => {
    const button = buttonRefs.current.get(value);
    if (!button) return;
    const next = { left: button.offsetLeft, width: button.offsetWidth };
    setIndicator((previous) =>
      previous && previous.left === next.left && previous.width === next.width
        ? previous
        : next,
    );
  }, [value]);

  useEffect(() => {
    measure();
    const container = listRef.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    buttonRefs.current.forEach((button) => observer.observe(button));
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [measure, signature]);

  return (
    <div
      ref={listRef}
      className={cn(
        "relative",
        pill
          ? "inline-flex gap-1 rounded-lg bg-stone-100 p-1 dark:bg-stone-800"
          : "flex gap-6 border-b border-stone-200 dark:border-stone-800",
        className,
      )}
    >
      <span
        aria-hidden="true"
        style={{
          left: indicator?.left ?? 0,
          width: indicator?.width ?? 0,
          opacity: indicator ? 1 : 0,
        }}
        className={cn(
          "pointer-events-none absolute transition-[left,width,opacity] duration-200 ease-out motion-reduce:transition-none",
          pill
            ? "top-1 bottom-1 rounded-md bg-white shadow-sm dark:bg-stone-700"
            : "bottom-0 h-0.5 rounded-full bg-emerald-600 dark:bg-emerald-400",
        )}
      />
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(element) => {
              if (element) {
                buttonRefs.current.set(tab.id, element);
              } else {
                buttonRefs.current.delete(tab.id);
              }
            }}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative z-10 transition-colors",
              pill
                ? "rounded-md px-2.5 py-1.5 text-xs font-semibold"
                : "px-4 py-2.5 text-sm font-semibold",
              active
                ? pill
                  ? "text-stone-900 dark:text-stone-50"
                  : "text-emerald-700 dark:text-emerald-300"
                : pill
                  ? "text-stone-500 hover:text-stone-700 dark:hover:text-stone-200"
                  : "text-stone-500 hover:text-stone-800",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabTransition({
  tabKey,
  children,
  className,
}: {
  tabKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div key={tabKey} className={cn("tab-enter", className)}>
      {children}
    </div>
  );
}
