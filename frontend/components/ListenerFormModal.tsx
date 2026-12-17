"use client";

import { useEffect, useState } from "react";

import { CurrencyPicker } from "@/components/CurrencyPicker";
import {
  AlertTriangleIcon,
  BotIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  SearchIcon,
} from "@/components/Icons";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError, errorMessage } from "@/lib/api";
import { formatChannelName } from "@/lib/format";
import {
  useCheckChannel,
  useCreateListener,
  useCurrencies,
  useFindChannel,
  useUpdateListener,
  useValidateBotToken,
} from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type {
  BotTokenInfo,
  ChannelCheck,
  Listener,
  ListenerPayload,
} from "@/lib/types";

export function ListenerFormModal({
  mode,
  listener,
  onClose,
}: {
  mode: "create" | "edit";
  listener?: Listener;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const [label, setLabel] = useState(listener?.label ?? "");
  const [channel, setChannel] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tokenInfo, setTokenInfo] = useState<BotTokenInfo | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [tokenBlocked, setTokenBlocked] = useState(false);
  const [channelInfo, setChannelInfo] = useState<ChannelCheck | null>(null);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [channelCandidates, setChannelCandidates] = useState<ChannelCheck[] | null>(null);
  const [findError, setFindError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [acceptedCurrencies, setAcceptedCurrencies] = useState<string[] | null>(
    listener?.accepted_currencies ?? null,
  );
  const [defaultCurrency, setDefaultCurrency] = useState<string | null>(
    listener?.default_currency ?? null,
  );

  const currenciesQuery = useCurrencies();
  const createMutation = useCreateListener();
  const updateMutation = useUpdateListener(listener?.ref ?? "");
  const validateTokenMutation = useValidateBotToken();
  const checkChannelMutation = useCheckChannel();
  const findChannelMutation = useFindChannel();
  const mutation = mode === "create" ? createMutation : updateMutation;
  const pending = mutation.isPending;

  useEffect(() => {
    const data = currenciesQuery.data;
    if (!data) return;
    setAcceptedCurrencies(
      (previous) => previous ?? data.currencies.map((currency) => currency.code),
    );
    setDefaultCurrency(
      (previous) => previous ?? data.default_currency ?? data.currencies[0]?.code ?? null,
    );
  }, [currenciesQuery.data]);

  const availableCurrencies = currenciesQuery.data?.currencies ?? [];
  const accepted = acceptedCurrencies ?? [];
  const activeDefault =
    defaultCurrency && accepted.includes(defaultCurrency)
      ? defaultCurrency
      : accepted[0] ?? "";

  const changeAcceptedCurrencies = (next: string[]) => {
    if (next.length === 0) return;
    setAcceptedCurrencies(next);
    if (!next.includes(activeDefault)) {
      setDefaultCurrency(next[0]);
    }
  };

  const resetChannelCheck = () => {
    setChannelInfo(null);
    setChannelError(null);
  };

  const resetChannelDiscovery = () => {
    setChannelCandidates(null);
    setFindError(null);
  };

  const onChannelChange = (value: string) => {
    setChannel(value);
    resetChannelDiscovery();
    resetChannelCheck();
  };

  const onTokenChange = (value: string) => {
    setToken(value);
    setTokenInfo(null);
    setTokenError(null);
    setTokenBlocked(false);
    resetChannelDiscovery();
    resetChannelCheck();
  };

  const copyChannelId = async (chatId: number) => {
    try {
      await navigator.clipboard.writeText(String(chatId));
      setCopiedId(chatId);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const validateToken = () => {
    const value = token.trim();
    if (!value || validateTokenMutation.isPending) return;
    setTokenError(null);
    setTokenBlocked(false);
    resetChannelCheck();
    validateTokenMutation.mutate(value, {
      onSuccess: (info) => {
        setTokenInfo(info);
      },
      onError: (err) => {
        setTokenInfo(null);
        setTokenError(errorMessage(err, dict.genericError));
        if (err instanceof ApiError && (err.status === 400 || err.status === 422)) {
          setTokenBlocked(true);
        }
      },
    });
  };

  const checkChannel = () => {
    const botToken = token.trim();
    const channelInput = channel.trim();
    if (!botToken || !channelInput || checkChannelMutation.isPending) return;
    setChannelError(null);
    resetChannelDiscovery();
    checkChannelMutation.mutate(
      { botToken, channelInput },
      {
        onSuccess: (info) => {
          setChannelInfo(info);
        },
        onError: (err) => {
          setChannelInfo(null);
          setChannelError(errorMessage(err, dict.genericError));
        },
      },
    );
  };

  const applyCandidate = (candidate: ChannelCheck) => {
    const suggestedName = candidate.title ? formatChannelName(candidate.title) : "";
    if (!label.trim() && suggestedName) {
      setLabel(suggestedName.slice(0, 100));
    }
    setChannel(String(candidate.chat_id));
    setChannelInfo(candidate);
    setChannelError(null);
    setChannelCandidates(null);
    setFindError(null);
  };

  const findChannel = () => {
    const botToken = token.trim();
    if (!botToken || findChannelMutation.isPending) return;
    resetChannelDiscovery();
    resetChannelCheck();
    findChannelMutation.mutate(botToken, {
      onSuccess: ({ chats }) => {
        if (chats.length === 1) {
          applyCandidate(chats[0]);
        } else {
          setChannelCandidates(chats);
        }
      },
      onError: (err) => {
        setChannelCandidates(null);
        setFindError(errorMessage(err, dict.genericError));
      },
    });
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (mode === "create" && (!channel.trim() || !token.trim())) {
      setError(dict.fillRequired);
      return;
    }
    if (tokenBlocked) {
      setError(tokenError ?? dict.genericError);
      return;
    }

    const payload: ListenerPayload = {
      label: label.trim() ? label.trim() : null,
    };
    if (channel.trim()) payload.channel_input = channel.trim();
    if (token.trim()) payload.bot_token = token.trim();
    if (acceptedCurrencies?.length && activeDefault) {
      payload.default_currency = activeDefault;
      payload.accepted_currencies = acceptedCurrencies;
    }

    mutation.mutate(payload, {
      onSuccess: () => onClose(),
      onError: (err) => {
        if (err instanceof ApiError && err.status === 409) {
          setError(dict.duplicateToken);
        } else {
          setError(errorMessage(err, dict.genericError));
        }
      },
    });
  };

  return (
    <Modal
      title={mode === "create" ? dict.createListener : dict.editListener}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "create" ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-xs leading-5 text-stone-600 dark:border-stone-800 dark:bg-stone-900/60 dark:text-stone-300">
            <p className="flex items-center gap-2 font-semibold text-stone-700 dark:text-stone-200">
              <BotIcon className="h-4 w-4 shrink-0" />
              {dict.botGuideTitle}
            </p>
            <ol className="mt-2 list-decimal space-y-1 ps-5">
              <li>{dict.botGuideStep1}</li>
              <li>{dict.botGuideStep2}</li>
              <li>{dict.botGuideStep3}</li>
              <li>{dict.botGuideStep4}</li>
            </ol>
            <a
              href="https://t.me/BotFather"
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary mt-3 px-3 py-1.5 text-xs"
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" />
              {dict.openBotFather}
            </a>
          </div>
        ) : null}

        <div>
          <label className="label" htmlFor="listener-label">
            {dict.label} <span className="font-normal text-stone-400">({dict.optional})</span>
          </label>
          <input
            id="listener-label"
            className="input"
            value={label}
            maxLength={100}
            onChange={(event) => setLabel(event.target.value)}
            placeholder={dict.labelPlaceholder}
            disabled={pending}
          />
        </div>

        <div>
          <label className="label" htmlFor="listener-channel">
            {dict.channel}
          </label>
          <input
            id="listener-channel"
            className="input"
            value={channel}
            maxLength={255}
            onChange={(event) => onChannelChange(event.target.value)}
            placeholder={dict.channelPlaceholder}
            disabled={pending}
            required
            dir="ltr"
          />
          <p className="mt-1.5 text-xs text-stone-400">{dict.channelHint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary px-3 py-1.5 text-xs"
              onClick={checkChannel}
              disabled={
                !token.trim() ||
                !channel.trim() ||
                checkChannelMutation.isPending ||
                findChannelMutation.isPending ||
                pending
              }
            >
              {checkChannelMutation.isPending ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <CheckIcon className="h-3.5 w-3.5" />
              )}
              {checkChannelMutation.isPending ? dict.checkingChannel : dict.checkChannel}
            </button>
            <button
              type="button"
              className="btn btn-secondary px-3 py-1.5 text-xs"
              onClick={findChannel}
              disabled={
                !token.trim() ||
                findChannelMutation.isPending ||
                checkChannelMutation.isPending ||
                validateTokenMutation.isPending ||
                pending
              }
            >
              {findChannelMutation.isPending ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <SearchIcon className="h-3.5 w-3.5" />
              )}
              {findChannelMutation.isPending ? dict.findingChannel : dict.findChannelId}
            </button>
          </div>
          {findChannelMutation.isPending ? (
            <p className="mt-2 flex items-start gap-2 rounded-xl bg-stone-50 px-3.5 py-2.5 text-xs text-stone-600 dark:bg-stone-900/60 dark:text-stone-300">
              <Spinner className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{dict.findChannelWaiting}</span>
            </p>
          ) : null}
          {channelCandidates ? (
            channelCandidates.length > 0 ? (
              <div className="mt-2 space-y-2">
                <p className="text-xs font-medium text-stone-500">{dict.channelsFound}</p>
                {channelCandidates.map((candidate) => (
                  <div
                    key={candidate.chat_id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs dark:border-stone-800 dark:bg-stone-900"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-stone-800 dark:text-stone-100">
                        {candidate.title ?? `#${candidate.chat_id}`}
                        {candidate.username ? (
                          <span dir="ltr" className="ms-1 font-normal text-stone-400">
                            @{candidate.username}
                          </span>
                        ) : null}
                      </p>
                      <p
                        dir="ltr"
                        className="mt-0.5 font-mono text-stone-500 dark:text-stone-400"
                      >
                        {candidate.chat_id}
                      </p>
                      <p
                        className={
                          candidate.can_read
                            ? "mt-0.5 text-emerald-700 dark:text-emerald-300"
                            : "mt-0.5 text-amber-800 dark:text-amber-300"
                        }
                      >
                        {candidate.message}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        className="rounded p-1 text-stone-400 transition hover:text-stone-700 dark:hover:text-stone-200"
                        onClick={() => void copyChannelId(candidate.chat_id)}
                        aria-label={dict.copyChannelId}
                        title={dict.copyChannelId}
                      >
                        {copiedId === candidate.chat_id ? (
                          <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <CopyIcon className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary px-2.5 py-1 text-xs"
                        onClick={() => applyCandidate(candidate)}
                      >
                        {dict.useChannel}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                {dict.noChannelsFound}
              </p>
            )
          ) : null}
          {findError ? (
            <p className="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {findError}
            </p>
          ) : null}
          {channelInfo ? (
            <div
              className={
                channelInfo.can_read
                  ? "mt-2 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              }
            >
              {channelInfo.can_read ? (
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold">
                  {channelInfo.can_read ? dict.channelReady : dict.channelNotReady}
                </p>
                <p className="mt-0.5">{channelInfo.message}</p>
                {channelInfo.title ? (
                  <p className="mt-0.5 break-words font-medium">
                    {channelInfo.title}
                    {channelInfo.username ? (
                      <span dir="ltr" className="ms-1 font-normal opacity-75">
                        @{channelInfo.username}
                      </span>
                    ) : null}
                  </p>
                ) : null}
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="text-[11px] uppercase tracking-wide opacity-70">
                    {dict.channelId}
                  </span>
                  <span dir="ltr" className="font-mono font-semibold tabular-nums">
                    {channelInfo.chat_id}
                  </span>
                  <button
                    type="button"
                    className="rounded p-0.5 opacity-70 transition hover:opacity-100"
                    onClick={() => void copyChannelId(channelInfo.chat_id)}
                    aria-label={dict.copyChannelId}
                    title={dict.copyChannelId}
                  >
                    {copiedId === channelInfo.chat_id ? (
                      <CheckIcon className="h-3.5 w-3.5" />
                    ) : (
                      <CopyIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : null}
          {channelError ? (
            <p className="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {channelError}
            </p>
          ) : null}
        </div>

        <div>
          <label className="label" htmlFor="listener-token">
            {dict.botToken}
          </label>
          <input
            id="listener-token"
            type="password"
            className="input"
            value={token}
            maxLength={255}
            onChange={(event) => onTokenChange(event.target.value)}
            placeholder={
              mode === "edit" ? dict.tokenKeepPlaceholder : dict.botTokenPlaceholder
            }
            autoComplete="off"
            disabled={pending}
            required={mode === "create"}
            dir="ltr"
          />
          <div className="mt-2">
            <button
              type="button"
              className="btn btn-secondary px-3 py-1.5 text-xs"
              onClick={validateToken}
              disabled={!token.trim() || validateTokenMutation.isPending || pending}
            >
              {validateTokenMutation.isPending ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <BotIcon className="h-3.5 w-3.5" />
              )}
              {validateTokenMutation.isPending ? dict.validatingToken : dict.validateToken}
            </button>
          </div>
          {tokenInfo ? (
            <div className="mt-2 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold">{dict.tokenValid}</p>
                <p dir="ltr" className="mt-0.5 break-all font-medium">
                  {tokenInfo.username
                    ? `@${tokenInfo.username}`
                    : tokenInfo.first_name ?? `#${tokenInfo.id}`}
                </p>
                {tokenInfo.webhook_url ? (
                  <p className="mt-1 flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                    <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {dict.tokenWebhookWarning}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
          {tokenError ? (
            <p className="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {tokenError}
            </p>
          ) : null}
        </div>

        {availableCurrencies.length ? (
          <div className="rounded-xl border border-stone-200 px-3.5 py-3.5 dark:border-stone-800">
            <CurrencyPicker
              currencies={availableCurrencies}
              accepted={accepted}
              defaultCurrency={activeDefault}
              onAcceptedChange={changeAcceptedCurrencies}
              onDefaultChange={setDefaultCurrency}
              disabled={pending}
            />
          </div>
        ) : null}

        {error ? (
          <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={pending}>
            {dict.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? <Spinner className="h-4 w-4" /> : null}
            {pending
              ? mode === "create"
                ? dict.creating
                : dict.saving
              : mode === "create"
                ? dict.createListener
                : dict.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
