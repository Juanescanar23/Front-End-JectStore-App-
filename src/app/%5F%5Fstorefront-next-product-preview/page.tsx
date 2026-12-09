import { notFound } from "next/navigation";
import StorefrontShell from "@/components/layout/StorefrontShell";
import StorefrontProductDetail from "@/components/catalog/product/StorefrontProductDetail";
import { getNextPublishedPreview } from "@/lib/storefront-experience/server";

export const dynamic = "force-dynamic";

export default async function PublishedProductPreview() {
  const published = await getNextPublishedPreview().catch(() => null);
  if (!published?.experience.document || !published.product) notFound();
  return (
    <StorefrontShell document={published.experience.document} brandColor={published.experience.brand_color}>
      {"draft" in published.product
        ? <StorefrontProductDetail fullPath="" previewProductId={published.product.id} draft={published.product.draft} />
        : <StorefrontProductDetail fullPath={published.product.slug} previewProductId={published.product.id} />}
    </StorefrontShell>
  );
}
