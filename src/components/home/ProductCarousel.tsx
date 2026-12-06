import { cache, ComponentProps, FC } from "react";
import { graphqlRequest } from "../../lib/graphql-fetch";
import { GET_PRODUCTS } from "@/graphql/catelog/queries/Product";
import { ThreeItemGrid } from "./ThreeItemGrid";
import Theme from "./ProductCarouselTheme";
import {
  buildStorefrontFilterInput,
  resolveSortToStorefrontFilters,
} from "@/utils/storefront-filters";
import { ProductsResponse } from "@/components/catalog/type";
import { getStorefrontCurrencyCode } from "@/utils/server/storefront-currency";


export type CarouselOptions = {
    title?: string;
    description?: string;
    filters: Record<string, unknown> | Array<{ key: string; value?: unknown }>;
};

interface ProductCarouselProps {
    options: CarouselOptions;
    excludeFrom?: CarouselOptions;
    itemCount?: number;
    sortOrder?: number;
    layout?: "three-item" | "grid";
    currency?: string;
}

const seededTitles = new Map([
    ["nuevos productos", "Nuevos productos"],
    ["colecciones destacadas", "Colecciones destacadas"],
    ["new products", "New products"],
    ["featured collections", "Featured collections"],
]);

export function seededCarousel(options: CarouselOptions, kind: "new" | "featured"): boolean {
    const title = options.title?.trim().toLowerCase();
    const names = kind === "new" ? ["nuevos productos", "new products"] : ["colecciones destacadas", "featured collections"];
    const filters = normalizeCarouselFilters(options.filters);
    return Boolean(title && names.includes(title) && String(filters[kind]) === "1"
        && !filters.category_id && !options.description?.trim());
}

const queryCarouselProducts = cache(async (serializedInput: string) => {
    const data = await graphqlRequest<ProductsResponse>(GET_PRODUCTS, { input: JSON.parse(serializedInput) },
        { publicCatalog: true, life: "seconds", tags: ["products"] });
    return (data?.products?.data ?? []).slice(0, 8);
});

function normalizeCarouselFilters(filters: CarouselOptions["filters"]): Record<string, unknown> {
    return Array.isArray(filters)
        ? filters.reduce<Record<string, string>>((acc, item) => {
            if (item?.key) acc[item.key] = String(item.value ?? "");
            return acc;
        }, {})
        : (filters || {});
}

function loadCarouselProducts(filters: CarouselOptions["filters"], itemCount: number, layout?: ProductCarouselProps["layout"]) {
    const { sort, limit, ...rest } = normalizeCarouselFilters(filters);
    const parsedLimit = Number.parseInt(String(limit), 10);
    const input = buildStorefrontFilterInput({
        base: {
            page: 1,
            limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : itemCount,
            ...(layout && ["name", "price", "created_at"].includes(String(sort))
                ? { sort }
                : resolveSortToStorefrontFilters(typeof sort === "string" ? sort : undefined)),
            ...rest,
        },
    });
    return queryCarouselProducts(JSON.stringify(input));
}

const ProductCarousel: FC<ProductCarouselProps> = async ({ options, excludeFrom, itemCount = 4, sortOrder, layout, currency }) => {
    const { filters } = options;
    const title = seededTitles.get(options.title?.trim().toLowerCase() ?? "") ?? options.title;
    let currencyCode = currency;
    let products: Array<ComponentProps<typeof ThreeItemGrid>["products"][number] & { sku: string }>;

    try {
        const [current, repeated] = await Promise.all([
            loadCarouselProducts(filters, itemCount, layout),
            excludeFrom ? loadCarouselProducts(excludeFrom.filters, itemCount, layout) : [],
        ]);
        const existing = new Set(repeated.map(product => product.id));
        products = current
          .filter(product => !existing.has(product.id))
          .map((product) => ({
            id: product.id,
            sku: product.sku,
            name: product.name || product.sku,
            urlKey: product.urlKey || product.sku,
            baseImageUrl: product.baseImageUrl ?? undefined,
            images: Array.isArray(product.images) ? product.images : undefined,
            cacheBaseImage: Array.isArray(product.cacheBaseImage)
              ? product.cacheBaseImage
              : product.cacheBaseImage
                ? [product.cacheBaseImage]
                : undefined,
            price: product.price,
            storefrontPrice: product.storefrontPrice,
            isSaleable: product.isSaleable,
            type: product.type || "simple",
          }));
        if (products.length) {
          currencyCode ||= await getStorefrontCurrencyCode();
          if (!/^[A-Z]{3}$/.test(currencyCode)) throw new Error("The channel currency is unavailable.");
        }
    } catch {
        console.error("Error fetching public carousel.");
        return null;
    }

        if (!products.length || !currencyCode) {
            return null;
        }

        const description = options.description ?? "";
        if ((layout === "three-item" || !layout && sortOrder === 2) && products.length >= 3) {
            return (
                <ThreeItemGrid
                    title={title || "Productos"}
                    currency={currencyCode}
                    description={description}
                    products={products.slice(0, 3)}
                />
            );
        }

        return (

            <Theme
                title={title || "Productos"}
                currency={currencyCode}
                description={description}
                products={products}
            />
        );
};

export default ProductCarousel;
