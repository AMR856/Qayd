"use client";

import { useEffect, type RefObject } from "react";

const MAX_STRETCH = 88;
const RESISTANCE = 0.32;
const SETTLE_DELAY = 160;

export function useRubberBand(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raw = 0;
    let settleTimer = 0;
    let releaseTimer = 0;

    const settle = (animate: boolean) => {
      window.clearTimeout(settleTimer);
      raw = 0;
      if (animate) {
        element.style.transition = "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)";
        element.style.transform = "translate3d(0, 0, 0)";
        window.clearTimeout(releaseTimer);
        releaseTimer = window.setTimeout(() => {
          element.style.transition = "";
          element.style.transform = "";
        }, 540);
      } else {
        element.style.transition = "";
        element.style.transform = "";
      }
    };

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      if (document.body.style.overflow === "hidden") return;

      const scale =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      const delta = event.deltaY * scale;

      const scrollY = window.scrollY;
      const atTop = scrollY <= 0;
      const atBottom =
        scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const pullingDown = atTop && delta < 0;
      const pullingUp = atBottom && delta > 0;

      if (!pullingDown && !pullingUp) {
        if (raw !== 0) settle(true);
        return;
      }

      event.preventDefault();
      window.clearTimeout(settleTimer);
      element.style.transition = "none";
      raw += -delta * RESISTANCE;
      const stretch = MAX_STRETCH * Math.tanh(raw / MAX_STRETCH);
      element.style.transform = `translate3d(0, ${stretch}px, 0)`;
      settleTimer = window.setTimeout(() => settle(true), SETTLE_DELAY);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.clearTimeout(settleTimer);
      window.clearTimeout(releaseTimer);
      element.style.transition = "";
      element.style.transform = "";
    };
  }, [ref]);
}
