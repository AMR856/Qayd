import type { Metadata } from "next";
import { cookies } from "next/headers";

import "@/app/globals.css";
import { Providers } from "@/components/Providers";
import type { Lang } from "@/lib/i18n";
import { getDictionary, isLang } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";
import { isTheme, THEME_COOKIE } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Qayd",
  description: "Track Telegram and WhatsApp payments and export them to Excel.",
};

const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )theme=([^;]*)/);var t=m?decodeURIComponent(m[1]):"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const cookieLang = cookieStore.get("lang")?.value;
  const lang: Lang = isLang(cookieLang) ? cookieLang : "ar";
  const cookieTheme = cookieStore.get(THEME_COOKIE)?.value;
  const theme: Theme = isTheme(cookieTheme) ? cookieTheme : "system";
  const dict = getDictionary(lang);

  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={theme === "dark" ? "dark" : undefined}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Providers initialLang={lang} initialTheme={theme}>
          <span className="sr-only">{dict.appName}</span>
          {children}
        </Providers>
      </body>
    </html>
  );
}
