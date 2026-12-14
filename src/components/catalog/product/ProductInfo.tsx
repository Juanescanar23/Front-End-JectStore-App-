import { ProductData, ProductReviewNode } from "../type";
import { ProductDescription } from "./ProductDescription";
import { getProductWithSwatchAndReview } from "@/utils/hooks/getProductSwatchAndReview";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
import { buildProductWhatsAppUrl } from "@/utils/whatsapp";
import { getStorefrontMoneyLocale } from "@/utils/server/storefront-currency";
import { formatStorefrontPrice, normalizeCurrencyCode, resolveProductPrice } from "@/utils/storefront-money";
import { safeCurrencyCode } from "@utils/helper";

export default async function ProductInfo({
  product,
  slug,
  reviews,
  showReviews,
  totalReview,
  liveReviews,
  draftPreview = false,
  panelPreview = false,
}: {
  product: ProductData;
  slug: string;
  reviews: ProductReviewNode[];
  showReviews: boolean;
  totalReview: number;
  liveReviews?: Promise<ProductReviewNode[] | null>;
  draftPreview?: boolean;
  panelPreview?: boolean;
}) {
  const [productSwatchReview, tenantWhatsApp, localeCode, origin, live] = await Promise.all([
    draftPreview ? null : getProductWithSwatchAndReview(slug),
    draftPreview ? null : getTenantWhatsAppConfig(),
    getStorefrontLocaleCode(),
    getRequestBaseUrl(),
    liveReviews,
  ]);
  const allowsCheckout = tenantWhatsApp?.allowsCheckout !== false;
  const intent = allowsCheckout ? "inquiry" : "purchase";
  const productButtons = tenantWhatsApp?.productButtons;
  let productPrice: string | undefined;

  if (/\{product_price\}/i.test(productButtons?.[intent].message ?? "")) {
    const { amount, currencyCode } = resolveProductPrice(
      product.storefrontPrice,
      typeof product.price === "object" ? product.price?.value : product.price,
      safeCurrencyCode(product),
    );
    const currency = normalizeCurrencyCode(currencyCode);

    if (amount && currency) {
      productPrice = formatStorefrontPrice(amount, currency, await getStorefrontMoneyLocale());
    }
  }

  const whatsappProductUrl = buildProductWhatsAppUrl(tenantWhatsApp, {
    productName: product.name,
    productSku: product.sku,
    productPrice,
    productPath: `/product/${slug.replace(/^\/+/, "")}`,
    origin,
    intent,
  });

  return (
    <ProductDescription
      product={product}
      productSwatchReview={productSwatchReview}
      reviews={live === undefined ? reviews : live ?? []}
      showReviews={live === undefined ? showReviews : live !== null}
      totalReview={live === undefined ? totalReview : live?.length ?? 0}
      allowsCheckout={allowsCheckout}
      whatsappProductUrl={whatsappProductUrl}
      whatsappLabel={productButtons?.[intent].label}
      soldOutWhatsappLabel={productButtons?.inquiry.label}
      localeCode={localeCode || "es"}
      draftPreview={draftPreview}
      panelPreview={panelPreview}
    />
  );
}
