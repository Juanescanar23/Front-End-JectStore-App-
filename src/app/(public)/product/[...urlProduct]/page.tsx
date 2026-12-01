import StorefrontProductDetail from "@/components/catalog/product/StorefrontProductDetail";

export type { SingleProductResponse } from "@/components/catalog/product/StorefrontProductDetail";

export const dynamic = "force-dynamic";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ urlProduct: string[] }>;
  searchParams: Promise<{ type: string }>;
}) {
  const { urlProduct } = await params;
  return <StorefrontProductDetail fullPath={urlProduct.join("/")} />;
}
