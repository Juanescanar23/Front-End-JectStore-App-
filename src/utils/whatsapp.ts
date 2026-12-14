type ProductWhatsAppIntent = "inquiry" | "purchase";

type ProductWhatsAppButton = {
  label: string | null;
  message: string | null;
};

export type TenantWhatsAppConfig = {
  enabled: boolean;
  allowsCheckout: boolean;
  waBaseUrl: string | null;
  phoneE164: string | null;
  productButtons?: { storeName: string | null } & Record<ProductWhatsAppIntent, ProductWhatsAppButton>;
};

const normalizeUrlPath = (value: string) => {
  const trimmed = value.trim();
  if (trimmed === "") return "";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
};

export function buildProductWhatsAppUrl(
  config: TenantWhatsAppConfig | null | undefined,
  options: {
    productName?: string | null;
    productSku?: string | null;
    productPrice?: string | null;
    productPath?: string | null;
    origin?: string | null;
    intent?: ProductWhatsAppIntent;
  },
): string | null {
  if (!config?.enabled || !config.waBaseUrl) {
    return null;
  }

  const productName = options.productName?.trim() ?? "";
  const normalizedPath = normalizeUrlPath(options.productPath || "");
  const normalizedOrigin = (options.origin || "").trim().replace(/\/+$/, "");
  const fullProductUrl =
    normalizedOrigin && normalizedPath
      ? `${normalizedOrigin}${normalizedPath}`
      : normalizedPath;

  const template = config.productButtons?.[options.intent ?? "inquiry"].message;
  const fields = new Map([
    ["store_name", config.productButtons?.storeName ?? ""],
    ["product_name", productName],
    ["product_sku", options.productSku?.trim() ?? ""],
    ["product_price", options.productPrice ?? ""],
    ["product_url", fullProductUrl],
  ]);
  const configuredMessage = template
    ?.replace(/\{([^{}]+)\}/g, (_, key: string) => fields.get(key.toLowerCase()) ?? "")
    .replace(/^[^\S\n]*[-•]?[^\S\n]*[\p{L}0-9 .,_-]+:[^\S\n]*$/gmu, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const fallback = `Hola, estoy interesado en: ${productName || "Producto"}.`;
  const message = configuredMessage || (fullProductUrl ? `${fallback} Link: ${fullProductUrl}` : fallback);

  try {
    const waUrl = new URL(config.waBaseUrl);
    waUrl.searchParams.set("text", message);
    return waUrl.toString();
  } catch {
    return `${config.waBaseUrl}?text=${encodeURIComponent(message)}`;
  }
}
