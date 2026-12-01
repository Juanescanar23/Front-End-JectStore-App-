import { ProductData, ProductReviewNode } from "../type";
import { ProductDescription } from "./ProductDescription";
import { getProductWithSwatchAndReview } from "@/utils/hooks/getProductSwatchAndReview";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";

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
  const [productSwatchReview, tenantWhatsApp, localeCode] = await Promise.all([
    getProductWithSwatchAndReview(slug),
    getTenantWhatsAppConfig(),
    getStorefrontLocaleCode(),
  ]);

  return (
    <ProductDescription
      product={product}
      productSwatchReview={productSwatchReview}
      slug={slug}
      reviews={reviews}
      showReviews={showReviews}
      totalReview={totalReview}
      tenantWhatsApp={tenantWhatsApp}
      localeCode={localeCode || "es"}
    />
  );
}
