"use client";

import { createContext, useContext, type ReactNode } from "react";
import { normalizeCurrencyCode } from "@/utils/storefront-money";

const StorefrontCurrencyContext = createContext<{ currencyCode: string | null; moneyLocale?: string }>({ currencyCode: null });

/** Request-scoped channel metadata supplied by the server; no browser storage. */
export function StorefrontCurrencyProvider({ currencyCode, moneyLocale, children }: { currencyCode: string | null; moneyLocale?: string; children: ReactNode }) {
  return (
    <StorefrontCurrencyContext.Provider value={{ currencyCode: normalizeCurrencyCode(currencyCode), moneyLocale }}>
      {children}
    </StorefrontCurrencyContext.Provider>
  );
}

export const useStorefrontCurrency = () => useContext(StorefrontCurrencyContext).currencyCode;
export const useStorefrontMoneyLocale = () => useContext(StorefrontCurrencyContext).moneyLocale;
