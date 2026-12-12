import { notFound } from "next/navigation";
import StorefrontProductDetail, { collectProductImageUrls, getSingleProduct } from "@/components/catalog/product/StorefrontProductDetail";
import { storefrontMetadataText, storefrontPageMetadata } from "@/utils/server/storefront-seo";

export type { SingleProductResponse } from "@/components/catalog/product/StorefrontProductDetail";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ urlProduct: string[] }> }) {
  const { urlProduct } = await params;
  const product = await getSingleProduct(urlProduct.join("/"), false);
  if (!product) return notFound();

  const path = (product.urlKey || urlProduct.join("/")).split("/").map(encodeURIComponent).join("/");
  return storefrontPageMetadata(`/product/${path}`, {
    title: storefrontMetadataText(product.name),
    description: storefrontMetadataText(product.shortDescription) ?? storefrontMetadataText(product.description),
    images: [...collectProductImageUrls(product), ...(product.variants ?? []).flatMap(collectProductImageUrls)],
    useStorefrontLogo: true,
  });
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ urlProduct: string[] }>;
  searchParams: Promise<{ type: string }>;
}) {
  const { urlProduct } = await params;
  return <StorefrontProductDetail fullPath={urlProduct.join("/")} />;
}
