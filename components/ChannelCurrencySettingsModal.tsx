"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { AlertTriangleIcon } from "@/components/Icons";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Modal } from "@/components/ui/Modal";
import { Spinner } from "@/components/ui/Spinner";
import { errorMessage } from "@/lib/api";
import { useCurrencies, useUpdateListener } from "@/lib/hooks";
import { useI18n } from "@/lib/i18n-context";
import type { Listener } from "@/lib/types";

export function ChannelCurrencySettingsModal({
  listener,
  onClose,
}: {
  listener: Listener;
  onClose: () => void;
}) {
  const { dict } = useI18n();
  const currencies = useCurrencies();
  const update = useUpdateListener(listener.ref);
  const [accepted, setAccepted] = useState<string[]>(
    listener.accepted_currencies,
  );
  const [defaultCurrency, setDefaultCurrency] = useState(
    listener.default_currency,
  );
  const data = currencies.data;
  const changed =
    defaultCurrency !== listener.default_currency ||
    accepted.length !== listener.accepted_currencies.length ||
    accepted.some((code) => !listener.accepted_currencies.includes(code));

  const changeAccepted = (next: string[]) => {
    if (next.length === 0) return;
    setAccepted(next);
    if (!next.includes(defaultCurrency)) {
      setDefaultCurrency(next[0]);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!changed || !accepted.length || !accepted.includes(defaultCurrency)) {
      return;
    }
    update.mutate(
      {
        default_currency: defaultCurrency,
        accepted_currencies: accepted,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Modal
      title={dict.currencySettingsTitle}
      description={dict.currencySettingsHint}
      onClose={onClose}
    >
      {currencies.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="skeleton h-16 w-full" />
          ))}
        </div>
      ) : currencies.isError ? (
        <div className="py-6 text-center">
          <AlertTriangleIcon className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm text-stone-600">
            {errorMessage(currencies.error, dict.loadFailed)}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4 h-9 text-xs"
            onClick={() => void currencies.refetch()}
          >
            {dict.retry}
          </button>
        </div>
      ) : data ? (
        <form onSubmit={submit}>
          <CurrencyPicker
            currencies={data.currencies}
            accepted={accepted}
            defaultCurrency={defaultCurrency}
            onAcceptedChange={changeAccepted}
            onDefaultChange={setDefaultCurrency}
            disabled={update.isPending}
          />

          {update.isError ? (
            <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {errorMessage(update.error, dict.genericError)}
            </p>
          ) : null}

          <div className="mt-5 flex justify-end gap-2 border-t border-stone-200 pt-4 dark:border-stone-800">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={update.isPending}
            >
              {dict.cancel}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                !changed ||
                !accepted.length ||
                !accepted.includes(defaultCurrency) ||
                update.isPending
              }
            >
              {update.isPending ? <Spinner className="h-4 w-4" /> : null}
              {update.isPending ? dict.saving : dict.save}
            </button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
