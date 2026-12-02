/** Monetary values are never converted or rewritten by this display policy. */
export function normalizeCurrencyCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

export function formatStorefrontPrice(amount: string, currencyCode: string | null): string {
  if (!currencyCode) return "—";

  return new Intl.NumberFormat(currencyCode === "COP" ? "en-US" : undefined, {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: "narrowSymbol",
    ...(currencyCode === "COP" ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
  }).format(parseFloat(amount));
}

export interface StorefrontPrice {
  regular: string;
  final: string;
  currencyCode: string;
}

const priceAmount = (value: string | number | null | undefined): string | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const amount = String(value).trim();
  return /^\d+(?:\.\d+)?$/.test(amount) && Number.isFinite(Number(amount)) ? amount : null;
};

export function resolveProductPrice(
  quote: StorefrontPrice | null | undefined,
  baseAmount: string | number | null | undefined,
  baseCurrency?: string | null,
) {
  if (!quote) {
    const amount = priceAmount(baseAmount);
    return { amount: amount ?? "", currencyCode: amount === null ? null : baseCurrency, previousAmount: null };
  }

  const amount = priceAmount(quote.final);
  const regular = priceAmount(quote.regular);
  const currencyCode = normalizeCurrencyCode(quote.currencyCode);
  const discounted = amount !== null && regular !== null && Number(amount) < Number(regular);

  return {
    amount: amount ?? "",
    currencyCode: amount === null ? null : currencyCode,
    previousAmount: currencyCode && discounted ? regular : null,
  };
}
