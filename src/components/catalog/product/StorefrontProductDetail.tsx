import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import {
  ProductGallerySkeleton,
  ProductInfoSkeleton,
  RelatedProductSkeleton,
} from "@/components/common/skeleton/ProductSkeleton";
import {
  BASE_SCHEMA_URL,
  getProductImageUrl,
  NOT_IMAGE,
  PRODUCT_TYPE,
} from "@/utils/constants";
import HeroCarousel from "@/components/common/slider/HeroCarousel";
import { GET_PRODUCT_BY_URL_KEY, GET_PUBLIC_PRODUCT_DETAIL, GET_PUBLIC_PRODUCT_DETAIL_WITH_VIDEOS, GET_PRODUCT_REVIEWS } from "@/graphql/catelog/queries/Product";
import { graphqlRequest } from "@/lib/graphql-fetch";
import { PANEL_PREVIEW_PROTOCOL_HEADER } from "@/lib/storefront-experience/runtime";
import { ProductNode, ProductsResponse } from "@/components/catalog/type";
import { RelatedProductsSection } from "@components/catalog/product/RelatedProductsSection";
import ProductInfo from "@components/catalog/product/ProductInfo";
import { MobileSearchBar } from "@components/layout/navbar/MobileSearch";
import { buildStorefrontFilterInput } from "@/utils/storefront-filters";
import StorefrontVisit from "@/components/common/StorefrontVisit";
import { extractNumericId } from "@/utils/helper";

export interface SingleProductResponse {
  products: ProductsResponse["products"];
}

const normalizeImageUrl = (value?: string | null) => {
  if (!value) return null;
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  return value.startsWith("/") ? value : `/${value}`;
};

const toArray = <T,>(value?: T | T[] | null): T[] => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

const pickPreferredImage = (image?: {
  originalImageUrl?: string | null;
  largeImageUrl?: string | null;
  mediumImageUrl?: string | null;
  smallImageUrl?: string | null;
} | null) =>
  image?.originalImageUrl ||
  image?.largeImageUrl ||
  image?.mediumImageUrl ||
  image?.smallImageUrl ||
  null;

export const collectProductImageUrls = (product?: ProductNode | null): string[] => {
  if (!product) return [];

  const uniqueImages = new Set<string>();

  const addNormalized = (image?: string | null) => {
    const normalized = normalizeImageUrl(image);
    if (normalized) {
      uniqueImages.add(normalized);
    }
  };

  // Prefer explicit gallery images from the product payload.
  for (const image of toArray(product.images)) {
    addNormalized(image?.url);
    addNormalized(image?.imageUrl);
  }

  if (uniqueImages.size > 0) {
    return Array.from(uniqueImages);
  }

  for (const image of toArray(product.cacheGalleryImages)) {
    addNormalized(pickPreferredImage(image));
  }

  if (uniqueImages.size > 0) {
    return Array.from(uniqueImages);
  }

  for (const image of toArray(product.cacheBaseImage)) {
    addNormalized(pickPreferredImage(image));
  }

  if (uniqueImages.size > 0) {
    return Array.from(uniqueImages);
  }

  addNormalized(product.baseImageUrl);
  return Array.from(uniqueImages);
};

export const getSingleProduct = cache(async (urlKey: string, preview: boolean) => {
  try {
    const input = buildStorefrontFilterInput({
      base: {
        page: 1,
        limit: 1,
        url_key: urlKey,
      },
    });

    const showVideos = !preview && process.env.STOREFRONT_PRODUCT_VIDEOS_ENABLED === "true";
    const readDetail = (query: typeof GET_PUBLIC_PRODUCT_DETAIL) => graphqlRequest<SingleProductResponse>(
      query,
      { input },
      preview ? { noCache: true } : { publicCatalog: true, tags: ["product"], life: "seconds" }
    );
    const dataById = await (showVideos
      ? readDetail(GET_PUBLIC_PRODUCT_DETAIL_WITH_VIDEOS).catch(() => readDetail(GET_PUBLIC_PRODUCT_DETAIL))
      : readDetail(preview ? GET_PRODUCT_BY_URL_KEY : GET_PUBLIC_PRODUCT_DETAIL));

    return dataById?.products?.data?.[0] || null;
  } catch (error) {
    logStorefrontReadFailure(preview ? "GetProductByUrlKey" : "GetPublicProductDetail", error);
    return null;
  }
});

async function getLiveReviews(urlKey: string) {
  const input = buildStorefrontFilterInput({ base: { page: 1, limit: 1, url_key: urlKey } });
  try {
    const data = await graphqlRequest<SingleProductResponse>(GET_PRODUCT_REVIEWS, { input }, { noCache: true });
    return data?.products?.data?.[0]?.reviews ?? null;
  } catch {
    return null;
  }
}

export default async function StorefrontProductDetail({
  fullPath,
  previewProductId,
  draft,
}: {
  fullPath: string;
  previewProductId?: number;
  draft?: ProductNode;
}) {
  const product = draft ?? await getSingleProduct(fullPath, previewProductId !== undefined);

  if (!product || (previewProductId !== undefined && Number(extractNumericId(product.id)) !== previewProductId)) return notFound();

  if (product.urlKey && product.urlKey !== fullPath) {
    if (previewProductId !== undefined) return notFound();
    redirect(`/product/${product.urlKey}`);
  }

  const panelPreview = previewProductId !== undefined && (await headers()).get(PANEL_PREVIEW_PROTOCOL_HEADER) === "2";
  const imageUrl = getProductImageUrl(product);
  const productImages = collectProductImageUrls(product).map((src) => ({
    src,
    altText: product?.name || "product image",
  }));

  const variantImages = Array.isArray(product?.variants)
    ? product.variants.flatMap((variant) =>
        collectProductImageUrls(variant).map((src) => ({
          src,
          altText: variant?.name || product?.name || "product image",
        }))
      )
    : [];

  const heroImages =
    variantImages.length > 0
      ? variantImages
      : productImages.length > 0
        ? productImages
        : [
            {
              src: imageUrl || NOT_IMAGE,
              altText: product?.name || "product image",
            },
          ];

  const productJsonLd = {
    "@context": BASE_SCHEMA_URL,
    "@type": PRODUCT_TYPE,
    name: product?.name,
    description: product?.description,
    sku: product?.sku,
  };

  const { reviews: productReviews, storefrontVideos, ...productData } = product;
  const videos = (storefrontVideos ?? []).flatMap((video) => {
    const src = normalizeImageUrl(video.url?.trim());
    if (!src) return [];
    return [{
      id: video.id,
      src,
      mimeType: video.mimeType,
      poster: normalizeImageUrl(video.posterUrl?.trim()) ?? heroImages[0].src,
    }];
  });
  const showReviews = productReviews !== null;
  const reviews = Array.isArray(productReviews) ? productReviews : [];

  return (
    <>
      {previewProductId === undefined && <StorefrontVisit pageType="product" pageId={product.id} />}
      <MobileSearchBar />
      {previewProductId === undefined && <script
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd),
        }}
        type="application/ld+json"
      />}
      <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-y-4 rounded-lg px-4 pb-0 pt-4 xss:px-7.5 sm:gap-y-6 md:py-7.5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(420px,36rem)] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1.02fr)_minmax(460px,40rem)] xl:gap-14">
        <div className="h-full w-full min-w-0" data-panel-product-gallery={panelPreview ? NOT_IMAGE : undefined}>
          <Suspense fallback={<ProductGallerySkeleton />}>
            <HeroCarousel images={heroImages} videos={videos} panelPreview={panelPreview} />
          </Suspense>
        </div>
        <div className="w-full min-w-0">
          <Suspense fallback={<ProductInfoSkeleton />}>
            <ProductInfo
              product={productData}
              showReviews={showReviews}
              slug={fullPath}
              reviews={reviews}
              liveReviews={previewProductId === undefined && !draft ? getLiveReviews(fullPath) : undefined}
              totalReview={reviews.length}
              draftPreview={draft !== undefined}
              panelPreview={panelPreview}
            />
          </Suspense>
        </div>
      </div>

      {!draft && <Suspense fallback={<RelatedProductSkeleton />}>
        <RelatedProductsSection fullPath={fullPath} />
      </Suspense>}
    </>
  );
}
