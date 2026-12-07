"use client";

import { useCheckoutStoreCountry } from "@/components/checkout/CheckoutLocationsProvider";
import { useStorefrontCurrency } from "@/providers/StorefrontCurrencyProvider";
import { formatStorefrontPrice, normalizeCurrencyCode } from "@/utils/storefront-money";

export const Price = ({
  amount,
  className,
  currencyCode,
  ...rest
}: {
  amount: string;
  className?: string;
  /** Omitted: channel currency. Null: explicitly unknown (e.g. a legacy order). */
  currencyCode?: string | null;
} & React.ComponentProps<"p">) => {
  const channelCurrency = useStorefrontCurrency();
  const checkoutCountry = useCheckoutStoreCountry();
  const resolvedCurrency = normalizeCurrencyCode(currencyCode === undefined ? channelCurrency : currencyCode);

  const moneyLocale = checkoutCountry
    ? `${checkoutCountry === "US" || checkoutCountry === "CA" ? "en" : "es"}-${checkoutCountry}`
    : checkoutCountry === null && resolvedCurrency === "COP" ? "es-CO" : undefined;

  return (
    <p className={className} suppressHydrationWarning={true} data-currency={resolvedCurrency ?? undefined} {...rest}>
      {formatStorefrontPrice(amount, resolvedCurrency, moneyLocale)}
    </p>
  );
};
