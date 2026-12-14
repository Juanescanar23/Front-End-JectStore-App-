"use client";
import { Price } from "@/components/theme/ui/Price";
import { Rating } from "@/components/common/Rating";
import { AddToCart } from "@/components/cart/AddToCart";
import { VariantSelector } from "./VariantSelector";
import { ProductMoreDetails } from "./ProductMoreDetail";
import { Fragment, useMemo, useState } from "react";
import { getVariantInfo } from "@utils/hooks/useVariantInfo";
import { useSearchParams } from "next/navigation";
import Prose from "@components/theme/search/Prose";
import { ProductData, ProductReviewNode } from "../type";
import {
  extractNumericId,
  safeCurrencyCode,
  safeParse,
} from "@utils/helper";
import Link from "next/link";
import CodQuickCheckout from "@/components/cod/CodQuickCheckout";
import { resolveLocaleRoot, getStorefrontCopy } from "@/utils/storefront-copy";
import { resolveProductPrice } from "@/utils/storefront-money";
import {
  resolveProductPurchaseState,
  SOLD_OUT_WHATSAPP_HELPER,
} from "@/utils/product-commerce";

export function ProductDescription({
  product,
  reviews,
  showReviews,
  totalReview,
  productSwatchReview,
  allowsCheckout,
  whatsappProductUrl,
  whatsappLabel,
  soldOutWhatsappLabel,
  localeCode,
  draftPreview = false,
  panelPreview = false,
}: {
  product: ProductData;
  reviews: ProductReviewNode[];
  showReviews: boolean;
  totalReview: number;
  productSwatchReview: any;
  allowsCheckout: boolean;
  whatsappProductUrl: string | null;
  whatsappLabel?: string | null;
  soldOutWhatsappLabel?: string | null;
  localeCode: string | null;
  draftPreview?: boolean;
  panelPreview?: boolean;
}) {
  const configurableProductIndexData =
    safeParse<Record<string, Record<string, number>>>(
      productSwatchReview?.combinations
    ) || {};
  const searchParams = useSearchParams();
  const [userInteracted, setUserInteracted] = useState(false);
  const localeRoot = resolveLocaleRoot(localeCode);
  const category = product.categories?.find(item => item.slug && item.name);

  const superAttributes = productSwatchReview?.superAttributeOptions
    ? safeParse(productSwatchReview.superAttributeOptions)
    : productSwatchReview?.superAttributes || [];

  const variantInfo = getVariantInfo(
    product?.type === "configurable",
    searchParams.toString(),
    superAttributes,
    productSwatchReview?.combinations
  );
  const selectedVariantId = variantInfo?.productid
    ? String(variantInfo.productid)
    : null;
  const purchaseState = useMemo(
    () => resolveProductPurchaseState(product, selectedVariantId),
    [product, selectedVariantId],
  );
  const pricedProduct = purchaseState.selectedVariant ?? product;
  const price = resolveProductPrice(
    pricedProduct.storefrontPrice,
    typeof pricedProduct.price === "object" ? pricedProduct.price?.value : pricedProduct.price,
    safeCurrencyCode(pricedProduct),
  );
  const showFromPrice = product.type === "configurable" && !purchaseState.selectedVariant;
  const showStock = !draftPreview || (panelPreview && typeof product.isSaleable === "boolean");
  const stockStates = panelPreview ? [true, false] : [purchaseState.isSaleable];

  const additionalData = productSwatchReview?.attributeValues || [];
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const codProductId = useMemo(() => {
    const fromProduct = extractNumericId(String(product?.id || ""));
    if (fromProduct) {
      return Number(fromProduct);
    }

    const fromSwatch = extractNumericId(String(productSwatchReview?.id || ""));
    if (fromSwatch) {
      return Number(fromSwatch);
    }

    return null;
  }, [product?.id, productSwatchReview?.id]);

  const handleReviewClick = () => {
    setExpandedKeys(new Set(["2"]));
  };

  return (
    <>
      <div className="mb-2 flex flex-col pb-6">
        <nav aria-label={getStorefrontCopy("breadcrumbLabel", localeRoot)} className="mb-2 text-sm text-neutral-500 dark:text-neutral-400">
          <ol className="flex flex-wrap gap-x-2">
            <li><Link href="/" className="hover:underline">{getStorefrontCopy("homeBreadcrumb", localeRoot)}</Link></li>
            {(category?.slug || panelPreview) && (
              <li hidden={!category?.slug} data-panel-product-category={panelPreview ? "" : undefined}>
                <span aria-hidden="true">/ </span>
                <Link href={category?.slug ? `/search/${encodeURIComponent(category.slug)}` : "/search"} className="hover:underline" data-panel-product-category-name={panelPreview ? "" : undefined}>
                  {category?.name}
                </Link>
              </li>
            )}
            <li aria-current="page"><span aria-hidden="true">/ </span>{panelPreview ? <span data-panel-product-field="name">{product.name}</span> : product.name}</li>
          </ol>
        </nav>
        <h1 className="font-outfit text-2xl md:text-3xl lg:text-4xl font-semibold" data-panel-product-field={panelPreview ? "name" : undefined}>
          {product?.name || ""}
        </h1>

        <div className="flex w-auto justify-between items-baseline gap-y-2 py-4 xs:flex-row xs:gap-y-0 sm:py-6 flex-wrap">
          <div className="flex flex-wrap gap-x-4 gap-y-1 items-baseline">
            {showFromPrice && (
              <p className="text-base text-gray-600 dark:text-gray-400">
                {getStorefrontCopy("asLowAs", localeRoot)}
              </p>
            )}
            <Price
              amount={price.amount}
              currencyCode={price.currencyCode}
              className="font-outfit text-xl md:text-2xl font-semibold"
              data-panel-product-field={panelPreview ? "price" : undefined}
            />
            {!showFromPrice && (price.previousAmount !== null || panelPreview) && (
              <del className="text-sm text-gray-600 dark:text-gray-400" data-panel-product-field={panelPreview ? "previous_price" : undefined} hidden={price.previousAmount === null}>
                {price.previousAmount !== null && <Price amount={price.previousAmount} currencyCode={price.currencyCode} />}
              </del>
            )}
          </div>

          {showReviews && (
            <Rating
              length={5}
              star={reviews[0]?.rating ?? 0}
              reviewCount={totalReview}
              className="mt-2"
              onReviewClick={handleReviewClick}
            />
          )}
        </div>

        {(showStock || panelPreview) && <div className="mt-2 flex flex-wrap items-center gap-3" hidden={!showStock} data-panel-product-stock={panelPreview ? "" : undefined}>
          {stockStates.map((available) => {
            const state = available ? "available" : "sold-out";
            const current = available === purchaseState.isSaleable;
            return (
              <Fragment key={state}>
                <span
                  data-panel-stock-state={panelPreview ? state : undefined}
                  hidden={!current}
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] ${
                    available ? "bg-neutral-100 text-neutral-900" : "bg-neutral-900 text-white"
                  }`}
                >
                  {current ? purchaseState.statusLabel : available ? "Disponible" : "Agotado"}
                </span>
                {!draftPreview && <p data-panel-stock-state={panelPreview ? state : undefined} hidden={!current} className="text-sm text-neutral-600 dark:text-neutral-400">
                  {available
                    ? allowsCheckout ? "Disponible para compra." : "Disponible para pedir por WhatsApp."
                    : purchaseState.showWhatsAppCta ? "Producto agotado por ahora." : "Este producto no está disponible en este momento."}
                </p>}
              </Fragment>
            );
          })}
        </div>}
      </div>

      {!draftPreview && <div className="rounded-[32px] border border-neutral-200 bg-white p-5 shadow-[0_1px_0_rgba(0,0,0,0.04)] md:p-6 lg:p-7">
        <div className="space-y-5">
          <VariantSelector
            variants={variantInfo?.variantAttributes}
            setUserInteracted={setUserInteracted}
            possibleOptions={variantInfo.possibleOptions}
          />

          <div
            data-product-actions
            className={
              variantInfo?.variantAttributes?.length
                ? "border-t border-neutral-200 pt-5"
                : ""
            }
          >
            <AddToCart
              index={configurableProductIndexData}
              productId={product?.id || ""}
              productSwatchReview={productSwatchReview}
              userInteracted={userInteracted}
              whatsappUrl={whatsappProductUrl}
              whatsappLabel={whatsappLabel}
              isSaleable={purchaseState.isSaleable}
              allowsCheckout={allowsCheckout}
              showSoldOutWhatsappCta={purchaseState.showWhatsAppCta}
              soldOutWhatsappUrl={purchaseState.whatsappUrl}
              soldOutWhatsappLabel={soldOutWhatsappLabel}
              soldOutHelperText={SOLD_OUT_WHATSAPP_HELPER}
              panelPreview={panelPreview}
            />
          </div>

          {Number.isFinite(codProductId) && codProductId && (
            <div className="border-t border-neutral-200 pt-5">
              <CodQuickCheckout productId={codProductId} />
            </div>
          )}
        </div>
      </div>}

      {product?.shortDescription || panelPreview ? (
        <Prose
          className="mb-6 mt-6 text-base font-light text-selected-black dark:text-white"
          html={product.shortDescription ?? ""}
          previewField={panelPreview ? "short_description" : undefined}
          hidden={!product?.shortDescription}
        />
      ) : null}

      <ProductMoreDetails
        additionalData={additionalData}
        description={product?.description ?? ""}
        reviews={reviews}
        showReviews={showReviews}
        totalReview={totalReview}
        productId={product?.id ?? ""}
        expandedKeys={expandedKeys}
        setExpandedKeys={setExpandedKeys}
        panelPreview={panelPreview}
      />
    </>
  );
}
