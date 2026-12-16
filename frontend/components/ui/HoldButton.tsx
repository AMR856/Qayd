"use client";

import { useEffect, useRef, useState } from "react";

import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export function HoldButton({
  onConfirm,
  disabled = false,
  pending = false,
  duration = 800,
  className,
  title,
  ariaLabel,
  children,
}: {
  onConfirm: () => void;
  disabled?: boolean;
  pending?: boolean;
  duration?: number;
  className?: string;
  title?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const frameRef = useRef(0);
  const startedRef = useRef(0);

  const stop = () => {
    cancelAnimationFrame(frameRef.current);
    setHolding(false);
    setProgress(0);
  };

  useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  const tick = () => {
    const elapsed = performance.now() - startedRef.current;
    const ratio = Math.min(1, elapsed / duration);
    setProgress(ratio);
    if (ratio >= 1) {
      stop();
      onConfirm();
      return;
    }
    frameRef.current = requestAnimationFrame(tick);
  };

  const begin = () => {
    if (disabled || pending || holding) return;
    setHolding(true);
    startedRef.current = performance.now();
    frameRef.current = requestAnimationFrame(tick);
  };

  return (
    <button
      type="button"
      disabled={disabled || pending}
      title={title}
      aria-label={ariaLabel}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        begin();
      }}
      onPointerUp={(event) => {
        event.stopPropagation();
        stop();
      }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          event.stopPropagation();
          begin();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.stopPropagation();
          stop();
        }
      }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      className={cn("relative select-none overflow-hidden", className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "hold-fill absolute inset-0 bg-rose-500/30",
          !holding && "hold-fill-release",
        )}
        style={{ transform: `scaleX(${progress})` }}
      />
      <span className="relative flex items-center justify-center gap-2">
        {pending ? <Spinner className="h-4 w-4" /> : null}
        {children}
      </span>
    </button>
  );
}
