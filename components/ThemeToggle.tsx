"use client";

import { useEffect, useState } from "react";

import { MoonIcon, SunIcon } from "@/components/Icons";
import { useI18n } from "@/lib/i18n-context";
import { useTheme } from "@/lib/theme-context";

export function ThemeToggle({ className }: { className?: string }) {
  const { dict } = useI18n();
  const { theme, setTheme } = useTheme();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, [theme]);

  const toggleTheme = () => {
    setTheme(
      document.documentElement.classList.contains("dark") ? "light" : "dark",
    );
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={className}
      title={isDark ? dict.themeLight : dict.themeDark}
      aria-label={isDark ? dict.themeLight : dict.themeDark}
    >
      {isDark ? (
        <SunIcon className="h-4 w-4" />
      ) : (
        <MoonIcon className="h-4 w-4" />
      )}
    </button>
  );
}
