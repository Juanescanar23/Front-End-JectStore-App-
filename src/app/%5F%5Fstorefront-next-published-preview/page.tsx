import { notFound } from "next/navigation";
import StorefrontShell from "@/components/layout/StorefrontShell";
import RenderStorefrontDocument from "@/components/home/RenderStorefrontDocument";
import { getNextPublishedPreview } from "@/lib/storefront-experience/server";

export const dynamic = "force-dynamic";

export default async function PublishedStorefrontPreview() {
  const published = await getNextPublishedPreview().catch(() => null);
  const document = published?.experience.document;
  if (!published || !document || published.product) notFound();
  return (
    <StorefrontShell document={document} brandColor={published.experience.brand_color}>
      <RenderStorefrontDocument document={document} currency={published.experience.currency} />
    </StorefrontShell>
  );
}
