"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { AuthPanel } from "@/components/AuthPanel";
import { AlertTriangleIcon, EyeIcon, EyeOffIcon } from "@/components/Icons";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, apiFetch, errorMessage } from "@/lib/api";
import { queryKeys, useMe } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { User } from "@/lib/types";

type LoginError =
  | { key: "invalidCredentials" | "accountInactive" | "fillRequired" | "invalidEmail" }
  | { text: string };

export default function LoginPage() {
  const { dict } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const me = useMe();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (me.data && !isLeaving) router.replace("/");
  }, [me.data, isLeaving, router]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<User>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      }),
    onSuccess: (user) => {
      queryClient.setQueryData(queryKeys.me, user);
      setIsLeaving(true);
      const root = document.documentElement;
      root.classList.add("route-exit");
      window.setTimeout(() => {
        router.replace("/");
        router.refresh();
        window.setTimeout(() => root.classList.remove("route-exit"), 80);
      }, 150);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 401) {
        setError({ key: "invalidCredentials" });
      } else if (err instanceof ApiError && err.status === 403) {
        setError({ key: "accountInactive" });
      } else {
        setError({ text: errorMessage(err, dict.authError) });
      }
    },
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError({ key: "fillRequired" });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError({ key: "invalidEmail" });
      return;
    }
    mutation.mutate();
  };

  const errorText = error
    ? "key" in error
      ? dict[error.key]
      : error.text
    : null;
  const busy = mutation.isPending || isLeaving;

  return (
    <AuthPanel title={dict.loginTitle} subtitle={dict.loginSubtitle}>
      <form onSubmit={submit} className="space-y-4" noValidate aria-busy={busy}>
        <div>
          <label className="label" htmlFor="email">
            {dict.email}
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            className="input h-12"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={dict.emailPlaceholder}
            disabled={busy}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            {dict.password}
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              className="input h-12 pe-12"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={dict.passwordPlaceholder}
              disabled={busy}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              disabled={busy}
              className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 disabled:cursor-not-allowed dark:hover:bg-stone-800 dark:hover:text-stone-300"
              title={showPassword ? dict.hidePassword : dict.showPassword}
              aria-label={showPassword ? dict.hidePassword : dict.showPassword}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeOffIcon className="h-4 w-4" />
              ) : (
                <EyeIcon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy}
        >
          {busy ? <Spinner className="h-4 w-4" /> : null}
          {busy ? dict.signingIn : dict.signIn}
        </button>
      </form>

      {errorText ? (
        <p
          role="alert"
          aria-live="polite"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-6 text-rose-700 dark:border-rose-900/60"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorText}</span>
        </p>
      ) : null}
    </AuthPanel>
  );
}
