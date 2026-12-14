"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

import type { Lang } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n-context";
import type { Theme } from "@/lib/theme";
import { ThemeProvider } from "@/lib/theme-context";

export function Providers({
  initialLang,
  initialTheme,
  children,
}: {
  initialLang: Lang;
  initialTheme: Theme;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLang={initialLang}>
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
