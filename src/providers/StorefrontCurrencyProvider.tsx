"use client";

import { createContext, useContext, type ReactNode } from "react";
import { normalizeCurrencyCode } from "@/utils/storefront-money";

const StorefrontCurrencyContext = createContext<{ currencyCode: string | null; country: string | null }>({
  currencyCode: null,
  country: null,
});

/** Request-scoped channel metadata supplied by the server; no browser storage. */
export function StorefrontCurrencyProvider({ currencyCode, country = null, children }: { currencyCode: string | null; country?: string | null; children: ReactNode }) {
  return (
    <StorefrontCurrencyContext.Provider value={{ currencyCode: normalizeCurrencyCode(currencyCode), country }}>
      {children}
    </StorefrontCurrencyContext.Provider>
  );
}

export const useStorefrontCurrency = () => useContext(StorefrontCurrencyContext).currencyCode;
export const useStorefrontCountry = () => useContext(StorefrontCurrencyContext).country;
