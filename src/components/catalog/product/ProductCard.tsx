import Link from "@/components/common/StorefrontLink";
import { FC } from "react";
import Grid from "@/components/theme/ui/grid/Grid";
import AddToCartButton from "@/components/theme/ui/AddToCartButton";
import { NextImage } from "@/components/common/NextImage";
import { Price } from "@/components/theme/ui/Price";
import { resolveProductPrice, type StorefrontPrice } from "@/utils/storefront-money";

export const ProductCard: FC<{
  currency?: string | null;
  price?: string | number | null;
  storefrontPrice?: StorefrontPrice | null;
  imageUrl: string;
  product: {
    urlKey: string;
    name: string;
    id: string;
    type: string;
    isSaleable?: boolean | string | null;
  };
}> = ({ currency, price, storefrontPrice, imageUrl, product }) => {
  const isOutOfStock =
    product.isSaleable === false || product.isSaleable === "0" || product.isSaleable === "false";
  const displayedPrice = resolveProductPrice(storefrontPrice, price, currency);
  const showFromPrice = product.type === "configurable";
  const productHref = `/product/${product.urlKey}`;

  return (
    <Grid.Item
      key={product.id}
      className="animate-fadeIn gap-y-4.5 flex flex-col"
    >
      <div className="group relative overflow-hidden rounded-lg">
        <Link href={productHref} aria-label={`Ver ${product.name}`}>
          <div className="aspect-[353/283] h-auto truncate rounded-lg">
            <NextImage
              alt={product?.name || "Imagen del producto"}
              src={imageUrl}
              width={353}
              height={283}
              className={`rounded-lg bg-neutral-100 object-cover transition duration-300 ease-in-out group-hover:scale-105`}
            />
          </div>
        </Link>
        {!isOutOfStock && (
          <>
            <div
              className="hidden lg:block absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-x-4 rounded-full border-[1.5px] border-white bg-white/70 px-4 py-1.5 text-xs font-semibold text-black opacity-0 shadow-2xl backdrop-blur-md duration-300 group-hover:opacity-100 focus-within:opacity-100 dark:text-white"
            >
              <AddToCartButton productType={product.type} productId={product.id} productUrlKey={product.urlKey} productName={product.name} isSaleable={product.isSaleable} />
            </div>
            <div
              className="block lg:hidden absolute bottom-[10px] left-1/2 flex -translate-x-1/2 items-center gap-x-4 rounded-full border-[1.5px] border-white bg-white/70 px-4 py-1.5 text-xs font-semibold text-black opacity-100 shadow-2xl backdrop-blur-md duration-300 group-hover:opacity-100 dark:text-white"
            >
              <AddToCartButton productType={product.type} productId={product.id} productUrlKey={product.urlKey} productName={product.name} isSaleable={product.isSaleable} />
            </div>
          </>
        )}
      </div>

      <div>
        <h3 className="mb-2.5 text-sm font-medium md:text-lg">
          {product.urlKey?.trim() && product.name ? (
            <Link href={productHref} prefetch={false}>{product.name}</Link>
          ) : product.name}
        </h3>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {showFromPrice && (
            <span className="text-xs text-gray-600 dark:text-gray-400 md:text-sm">
              Desde
            </span>
          )}
          <Price
            amount={displayedPrice.amount}
            className="text-xs font-semibold md:text-sm"
            currencyCode={displayedPrice.currencyCode}
          />
          {!showFromPrice && displayedPrice.previousAmount !== null && (
            <del className="text-xs text-gray-600 dark:text-gray-400">
              <Price amount={displayedPrice.previousAmount} currencyCode={displayedPrice.currencyCode} />
            </del>
          )}
        </div>
      </div>
    </Grid.Item>
  );
};
