import { ProductData, ProductReviewNode } from "../type";
import { ProductDescription } from "./ProductDescription";
import { getProductWithSwatchAndReview } from "@/utils/hooks/getProductSwatchAndReview";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
import { buildProductWhatsAppUrl } from "@/utils/whatsapp";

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
  const whatsappProductUrl = buildProductWhatsAppUrl(tenantWhatsApp, {
    productName: product.name || "Producto",
    productPath: `/product/${slug.replace(/^\/+/, "")}`,
    origin,
  });

  return (
    <ProductDescription
      product={product}
      productSwatchReview={productSwatchReview}
      reviews={live === undefined ? reviews : live ?? []}
      showReviews={live === undefined ? showReviews : live !== null}
      totalReview={live === undefined ? totalReview : live?.length ?? 0}
      allowsCheckout={tenantWhatsApp?.allowsCheckout !== false}
      whatsappProductUrl={whatsappProductUrl}
      localeCode={localeCode || "es"}
      draftPreview={draftPreview}
      panelPreview={panelPreview}
    />
  );
}
