"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";

import type { Dictionary, Lang } from "@/lib/i18n";
import { getDictionary, isLang } from "@/lib/i18n";

type I18nContextValue = {
  lang: Lang;
  dict: Dictionary;
  dir: "rtl" | "ltr";
  setLang: (lang: Lang) => void;
};

const I18nContext = createContext<I18nContextValue | null>(null);

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

export function I18nProvider({
  initialLang,
  children,
}: {
  initialLang: Lang;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    setLangState(initialLang);
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem("lang");
    } catch {
      // Storage can be unavailable in private or restricted contexts.
    }
    if (!isLang(stored) || stored === lang) return;
    document.documentElement.lang = stored;
    document.documentElement.dir = stored === "ar" ? "rtl" : "ltr";
    document.cookie = `lang=${stored}; path=/; max-age=31536000; samesite=lax`;
    setLangState(stored);
  }, [lang]);

  const setLang = useCallback(
    (next: Lang) => {
      const root = document.documentElement;
      const apply = () => {
        document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
        try {
          window.localStorage.setItem("lang", next);
        } catch {
          // Storage can be unavailable in private or restricted contexts.
        }
        root.lang = next;
        root.dir = next === "ar" ? "rtl" : "ltr";
        setLangState(next);
      };
      const doc = document as ViewTransitionDocument;
      if (!doc.startViewTransition) {
        apply();
        router.refresh();
        return;
      }
      root.dataset.langTransition = next === "ar" ? "rtl" : "ltr";
      const transition = doc.startViewTransition(() => {
        flushSync(apply);
      });
      transition.finished.finally(() => {
        delete root.dataset.langTransition;
        router.refresh();
      });
    },
    [router],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      dict: getDictionary(lang),
      dir: lang === "ar" ? "rtl" : "ltr",
      setLang,
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return context;
}
