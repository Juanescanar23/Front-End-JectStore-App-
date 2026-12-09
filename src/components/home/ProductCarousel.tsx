import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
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

export type CarouselSource = {
    options: CarouselOptions;
    itemCount?: number;
    sortOrder?: number;
    layout?: "three-item" | "grid";
};

interface ProductCarouselProps extends CarouselSource {
    excludeFrom?: CarouselSource[];
    currency?: string;
}

const seededTitles = new Map([
    ["nuevos productos", "Nuevos productos"],
    ["colecciones destacadas", "Colecciones destacadas"],
    ["todos los productos", "Todos los productos"],
    ["new products", "New products"],
    ["featured collections", "Featured collections"],
    ["all products", "All products"],
]);

export function seededCarousel(options: CarouselOptions): boolean {
    const title = options.title?.trim().toLowerCase() ?? "";
    const filters = normalizeCarouselFilters(options.filters);
    if (!seededTitles.has(title) || filters.category_id || options.description?.trim()) return false;
    if (["nuevos productos", "new products"].includes(title)) return String(filters.new) === "1";
    if (["colecciones destacadas", "featured collections"].includes(title)) return String(filters.featured) === "1";
    return !filters.new && !filters.featured;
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

const usesThreeItemGrid = (source: Pick<CarouselSource, "layout" | "sortOrder">, count: number) =>
    (source.layout === "three-item" || !source.layout && source.sortOrder === 2) && count >= 3;

const ProductCarousel: FC<ProductCarouselProps> = async ({ options, excludeFrom = [], itemCount = 4, sortOrder, layout, currency }) => {
    const { filters } = options;
    const title = seededTitles.get(options.title?.trim().toLowerCase() ?? "") ?? options.title;
    let currencyCode = currency;
    let products: Array<ComponentProps<typeof ThreeItemGrid>["products"][number] & { sku: string }>;

    try {
        const [current, ...previous] = await Promise.all([
            loadCarouselProducts(filters, itemCount, layout),
            ...excludeFrom.map(source => loadCarouselProducts(source.options.filters, source.itemCount ?? 4, source.layout)),
        ]);
        const existing = new Set<string>();
        previous.forEach((items, index) => {
            const remaining = items.filter(product => !existing.has(product.id));
            const visible = usesThreeItemGrid(excludeFrom[index], remaining.length) ? remaining.slice(0, 3) : remaining;
            visible.forEach(product => existing.add(product.id));
        });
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
    } catch (error) {
        logStorefrontReadFailure("GetProducts", error);
        return null;
    }

        if (!products.length || !currencyCode) {
            return null;
        }

        const description = options.description ?? "";
        if (usesThreeItemGrid({ layout, sortOrder }, products.length)) {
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
