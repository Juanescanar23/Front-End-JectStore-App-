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
}: {
  product: ProductData;
  slug: string;
  reviews: ProductReviewNode[];
  showReviews: boolean;
  totalReview: number;
}) {
  const [productSwatchReview, tenantWhatsApp, localeCode, origin] = await Promise.all([
    getProductWithSwatchAndReview(slug),
    getTenantWhatsAppConfig(),
    getStorefrontLocaleCode(),
    getRequestBaseUrl(),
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
      slug={slug}
      reviews={reviews}
      showReviews={showReviews}
      totalReview={totalReview}
      allowsCheckout={tenantWhatsApp?.allowsCheckout !== false}
      whatsappProductUrl={whatsappProductUrl}
      localeCode={localeCode || "es"}
    />
  );
}
