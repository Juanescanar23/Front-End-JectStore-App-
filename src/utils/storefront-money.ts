/** Monetary values are never converted or rewritten by this display policy. */
export function normalizeCurrencyCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

const DOLLAR_REGIONS = new Set(["US", "EC", "PA", "SV", "GT", "PR"]);

export function storefrontMoneyLocale(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^[a-z]{2,3}(?:-[a-z]{2,8}){0,2}$/i.test(value)) return undefined;
  try {
    return Intl.getCanonicalLocales(value)[0];
  } catch {
    return undefined;
  }
}

export function formatStorefrontPrice(amount: string, currencyCode: string | null, moneyLocale?: string): string {
  if (!currencyCode) return "—";

  const locale = moneyLocale ?? (currencyCode === "COP" ? "es-CO" : undefined);
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    currencyDisplay: moneyLocale ? "symbol" : "narrowSymbol",
    ...(currencyCode === "COP" ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    ...(locale ? { useGrouping: "always" } : {}),
  });
  const value = parseFloat(amount);
  if (currencyCode !== "USD" || !DOLLAR_REGIONS.has(locale?.split("-").at(-1) ?? "")) {
    return formatter.format(value);
  }

  const parts = formatter.formatToParts(value);
  const currency = parts.find((part) => part.type === "currency")?.value;
  return parts
    .filter((part, index) => !(part.type === "literal" && /^\s+$/.test(part.value)
      && /[A-Za-z]/.test(currency ?? "")
      && (parts[index - 1]?.type === "currency" || parts[index + 1]?.type === "currency")))
    .map((part) => part.type === "currency" ? "$" : part.value).join("");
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
