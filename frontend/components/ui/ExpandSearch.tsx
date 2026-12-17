"use client";

import { useRef, useState } from "react";

import { SearchIcon } from "@/components/Icons";
import { cn } from "@/lib/cn";

export function ExpandSearch({
  id,
  value,
  onChange,
  placeholder,
  maxLength = 100,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  maxLength?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const expand = () => {
    setOpen(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
        open ? "w-full" : "w-11",
        className,
      )}
    >
      <span className="absolute inset-y-0 start-0 z-10 flex w-11 items-center justify-center">
        <button
          type="button"
          onClick={expand}
          tabIndex={open ? -1 : 0}
          aria-label={placeholder}
          title={placeholder}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25"
        >
          <SearchIcon className="h-5 w-5" />
        </button>
      </span>
      <input
        ref={inputRef}
        id={id}
        className={cn(
          "input h-10 ps-11 transition-all duration-200",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!value) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            if (value) onChange("");
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder={open ? placeholder : ""}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        autoComplete="off"
      />
    </div>
  );
}
