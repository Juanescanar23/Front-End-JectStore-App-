"use client"

import { FC } from "react";
import Link from "@/components/common/StorefrontLink";
import { GridTileImage } from "@/components/theme/ui/grid/Tile";
import { useMediaQuery } from "@utils/hooks/useMediaQueryHook";
import { getProductImageUrl, NOT_IMAGE } from "@/utils/constants";
import { resolveProductPrice, type StorefrontPrice } from "@/utils/storefront-money";

interface ThreeItemGridProps {
    title: string;
    description: string;
    currency: string;
    products: Array<{
        id: string;
        name: string;
        urlKey: string;
        baseImageUrl?: string;
        images?: Array<{ url?: string | null; imageUrl?: string | null }>;
        cacheBaseImage?: Array<{ originalImageUrl?: string | null; largeImageUrl?: string | null }>;
        price?: string | number | null;
        storefrontPrice?: StorefrontPrice | null;
        isSaleable?: boolean | null;
        type: string;
    }>;
}

function ThreeItemGridItem({ product, size, priority, currency }: {
    product: ThreeItemGridProps["products"][number];
    size: 'full' | 'half';
    priority?: boolean;
    currency: string;
}) {
    const imageUrl = getProductImageUrl(product) || NOT_IMAGE;
    const price = resolveProductPrice(product.storefrontPrice, product.price, currency);

    return (
        <div
            className={
                size === 'full'
                    ? 'md:col-span-4 md:row-span-2'
                    : 'md:col-span-2 md:row-span-1'
            }
        >
            <Link
                className="relative block h-full w-full"
                href={`/product/${product.urlKey}`}
                aria-label={`${product?.name}`}
                style={{
                    aspectRatio: size === 'full' ? '1018 / 800' : '502 / 393'
                }}
            >
                <GridTileImage
                    src={imageUrl}
                    className="object-cover "
                    fill
                    sizes={
                        size === 'full'
                            ? '(min-width: 768px) 66vw, 100vw'
                            : '(min-width: 768px) 33vw, 100vw'
                    }
                    priority={priority}
                    alt={product.name}
                    label={{
                        position: size === 'full' ? 'center' : 'bottom',
                        title: product.name,
                        amount: price.amount,
                        currencyCode: price.currencyCode,
                        previousAmount: product.type === "configurable" ? null : price.previousAmount,
                    }}
                />
            </Link>
        </div>
    );
}


function MobileThreeItemGridItem({ product, size, priority, currency }: {
    product: ThreeItemGridProps["products"][number];
    size: 'full' | 'half';
    priority?: boolean;
    currency: string;
}) {
    const imageUrl = getProductImageUrl(product) || NOT_IMAGE;
    const price = resolveProductPrice(product.storefrontPrice, product.price, currency);

    return (
        <div
            className={
                size === 'full' ? 'col-span-1 xs:col-span-2 order-2' : 'col-span-1'
            }
        >
            <Link
                className="relative block h-full w-full"
                href={`/product/${product.urlKey}`}
                aria-label={`${product?.name}`}
                style={{
                    aspectRatio: size === 'full' ? '380 / 280' : '182 / 280'
                }}
            >
                <GridTileImage
                    src={imageUrl}
                    className="object-cover "
                    fill
                    sizes={
                        size === 'full'
                            ? '(min-width: 768px) 66vw, 100vw'
                            : '(min-width: 768px) 33vw, 100vw'
                    }
                    priority={priority}
                    alt={product.name}
                    label={{
                        position: size === 'full' ? 'center' : 'bottom',
                        title: product.name,
                        amount: price.amount,
                        currencyCode: price.currencyCode,
                        previousAmount: product.type === "configurable" ? null : price.previousAmount,
                    }}
                />
            </Link>
        </div>
    );
}
export const ThreeItemGrid: FC<ThreeItemGridProps> = ({ title, description, products, currency }) => {
    if (!products || products.length < 3) return null;

    const [firstProduct, secondProduct, thirdProduct] = products;
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const isDesktop = useMediaQuery("(min-width: 768px)");

    return (
        <section className="pt-8 sm:pt-12 lg:pt-20">
            <div className="md:max-w-4.5xl mx-auto mb-10 w-auto px-0 text-center md:px-36">
                <h1 className="mb-4 font-outfit text-xl md:text-4xl font-semibold text-black dark:text-white">
                    {title}
                </h1>
                {description && <p className="text-sm md:text-base font-normal text-black/60 dark:text-neutral-300">
                    {description}
                </p>}
            </div>
            {
                isDesktop ?
                    <div className="grid gap-4 md:grid-cols-6 md:grid-rows-2 lg:max-h-[calc(100vh-200px)]">
                        <ThreeItemGridItem product={firstProduct} size="full" priority={true} currency={currency} />
                        <ThreeItemGridItem product={secondProduct} size="half" priority={true} currency={currency} />
                        <ThreeItemGridItem product={thirdProduct} size="half" currency={currency} />
                    </div>
                    :
                    (
                        <div className="grid  gap-4 grid-cols-1 xs:grid-cols-2 lg:max-h-[calc(100vh-200px)]">
                            <MobileThreeItemGridItem product={firstProduct} size="full" priority={true} currency={currency} />
                            <MobileThreeItemGridItem product={secondProduct} size="half" priority={true} currency={currency} />
                            <MobileThreeItemGridItem product={thirdProduct} size="half" currency={currency} />
                        </div>
                    )}
        </section>
    );
};

export default ThreeItemGrid;
