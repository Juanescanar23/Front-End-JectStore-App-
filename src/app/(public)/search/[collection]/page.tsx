import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isArray } from "@/utils/type-guards";
import Grid from "@components/theme/ui/grid/Grid";
import FilterList from "@components/theme/filters/FilterList";
import SortOrder from "@components/theme/filters/SortOrder";
import MobileFilter from "@components/theme/filters/MobileFilter";
import ProductGridItems from "@components/catalog/product/ProductGridItems";
import Pagination from "@components/catalog/Pagination";
import {
  ProductFilterAttributeResponse,
  ProductsResponse,
} from "@components/catalog/type";
import {
  GET_FILTER_OPTIONS,
  GET_FILTER_PRODUCTS,
  GET_TREE_CATEGORIES,
  graphqlRequest,
} from "@/graphql";
import { GET_STOREFRONT_CATEGORY_METADATA } from "@/graphql/catelog/queries/Category";
import { SortByFields } from "@utils/constants";
import { CategoryDetail } from "@components/theme/search/CategoryDetail";
import { cache, Suspense } from "react";
import FilterListSkeleton from "@components/common/skeleton/FilterSkeleton";
import { TreeCategoriesResponse } from "@/types/theme/category-tree";
import { MobileSearchBar } from "@components/layout/navbar/MobileSearch";
import { extractNumericId, findCategoryBySlug } from "@utils/helper";
import {
  buildStorefrontFilterInput,
  resolveSortToStorefrontFilters,
} from "@/utils/storefront-filters";
import { pickTranslationByLocale } from "@/utils/theme-translation";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import StorefrontVisit from "@/components/common/StorefrontVisit";
import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
import { storefrontMetadataText, storefrontPageMetadata } from "@/utils/server/storefront-seo";

const getCategoryTree = cache(() => graphqlRequest<TreeCategoriesResponse>(
  GET_TREE_CATEGORIES,
  { getCategoryTree: true },
  { tags: ["categories"], life: "hours" },
));

function CategoryFallback({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8 lg:pb-24 lg:pt-14">
      <div className="rounded-[32px] border border-neutral-200 bg-white px-6 py-12 text-center shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:px-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-neutral-500">
          Categoría
        </p>
        <h1 className="mt-4 text-3xl font-semibold text-neutral-950 sm:text-4xl">
          {title}
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-neutral-600 sm:text-base">
          {description}
        </p>
        <Link
          href="/search"
          className="mt-8 inline-flex items-center justify-center rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          Ir a búsqueda
        </Link>
      </div>
    </section>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ collection: string }>;
}): Promise<Metadata> {
  const { collection: categorySlug } = await params;

  const path = `/search/${encodeURIComponent(categorySlug)}`;
  const treeData = await graphqlRequest<TreeCategoriesResponse>(
    GET_STOREFRONT_CATEGORY_METADATA,
    { getCategoryTree: true },
    { publicCatalog: true, tags: ["categories"], life: "hours" },
  ).catch(() => getCategoryTree().catch((error: unknown) => {
    logStorefrontReadFailure("HomeCategories", error);
    return null;
  }));
  if (!treeData) return storefrontPageMetadata(path, { title: "Categoría", images: [] });

  const category = findCategoryBySlug(treeData.homeCategories || [], categorySlug);
  if (!category) return notFound();

  return storefrontPageMetadata(path, {
    title: storefrontMetadataText(category.metaTitle) ?? storefrontMetadataText(category.name),
    description: storefrontMetadataText(category.metaDescription) ?? storefrontMetadataText(category.description),
    images: [category.bannerUrl, category.logoUrl],
  });
}

export default async function CategoryPage({
  searchParams,
  params,
}: {
  params: Promise<{ collection: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { collection: categorySlug } = await params;
  const resolvedParams = await searchParams;
  const localeCode = await getStorefrontLocaleCode();

  let treeData: TreeCategoriesResponse | null = null;
  let filterOptionsData: ProductFilterAttributeResponse | null = null;

  try {
    [treeData, filterOptionsData] = await Promise.all([
      getCategoryTree(),
      graphqlRequest<ProductFilterAttributeResponse>(
        GET_FILTER_OPTIONS,
        { categorySlug },
        {
          tags: ["products", "categories"],
          life: "hours",
        }
      ),
    ]);
  } catch (error) {
    console.error("Unable to resolve category page filters:", error);

    return (
      <CategoryFallback
        title="No pudimos cargar esta categoría"
        description="No pudimos cargar esta categoría. Puedes ver todos los productos e intentarlo de nuevo en un momento."
      />
    );
  }

  const categories = treeData?.homeCategories || [];
  const categoryItem = findCategoryBySlug(categories, categorySlug);

  if (!categoryItem) return notFound();

  const numericId = extractNumericId(categoryItem.id);

  const {
    q: searchValue,
    page,
    sort,
  } = (resolvedParams || {}) as {
    [key: string]: string;
  };

  const itemsPerPage = 12;
  const parsedPage = page ? parseInt(page, 10) : 1;
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const filterCodes = new Set<string>(
    (filterOptionsData?.getFilterAttribute?.filterAttributes || [])
      .map((attr: { code?: unknown }) => (typeof attr?.code === "string" ? attr.code : ""))
      .filter((code: string) => code !== "" && code !== "price")
  );

  const input = buildStorefrontFilterInput({
    base: {
        page: currentPage,
        limit: itemsPerPage,
        ...(searchValue ? { name: searchValue } : {}),
      ...(numericId ? { category_id: numericId } : {}),
      ...resolveSortToStorefrontFilters(sort),
    },
    searchParams: resolvedParams || {},
    allowedKeys: filterCodes,
  });

  let data: ProductsResponse | null = null;

  try {
    data = await graphqlRequest<ProductsResponse>(
      GET_FILTER_PRODUCTS,
      { input },
      { noCache: true }
    );
  } catch (error) {
    console.error("Unable to resolve category products:", error);

    return (
      <CategoryFallback
        title="No pudimos cargar esta categoría"
        description="El catálogo de esta categoría está temporalmente fuera de servicio. Puedes volver a la búsqueda general e intentarlo de nuevo."
      />
    );
  }

  const filterAttributes = (
    filterOptionsData?.getFilterAttribute?.filterAttributes || []
  ).map((attr: any) => ({
      id: attr.id,
      code: attr.code,
      adminName: attr.adminName || attr.code.toUpperCase(),
      options: (attr.options || []).map((o: any) => {
        const translation = pickTranslationByLocale<{ label?: string; locale?: string }>(
          o.translations,
          localeCode
        );
        return {
          id: o.id,
          adminName: translation?.label || o.adminName,
        };
      }),
    }));

  const products = data?.products?.data || [];
  const pageInfo = data?.products?.paginatorInfo;
  const totalCount = pageInfo?.total || products.length;

  return (
    <>
      <StorefrontVisit pageType={searchValue ? "search" : "category"} pageId={numericId} term={typeof searchValue === "string" ? searchValue : undefined} results={totalCount} />
      <MobileSearchBar />
      <section>
        <Suspense fallback={<FilterListSkeleton />}>
          <CategoryDetail
            categoryItem={{ description: categoryItem.description ?? "", name: categoryItem.name ?? "" }}
          />
        </Suspense>
        <div className="my-10 hidden gap-4 md:flex md:items-baseline md:justify-between w-full max-w-screen-2xl mx-auto px-4">
          <FilterList filterAttributes={filterAttributes} />
          <SortOrder sortOrders={SortByFields} title="Ordenar por" />
        </div>
        <div className="flex items-center justify-between gap-4 py-8 md:hidden w-full max-w-screen-2xl mx-auto px-4">
          <MobileFilter filterAttributes={filterAttributes} />
          <SortOrder sortOrders={SortByFields} title="Ordenar por" />
        </div>

        {isArray(products) && products.length > 0 ? (
          <Grid className="grid-cols-2 lg:grid-cols-4 gap-5 md:gap-11.5 w-full max-w-screen-2xl mx-auto px-4"
          >
            <ProductGridItems products={products} />
          </Grid>
        ) : (
          <div className="px-4">
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-neutral-300">
              <p className="text-neutral-500">
                No se encontraron productos en esta categoría.
              </p>
            </div>
          </div>
        )}

        {isArray(products) && totalCount > itemsPerPage && (
          <nav
            aria-label="Paginación de productos"
            className="my-10 block items-center pb-[calc(5.125rem+env(safe-area-inset-bottom))] sm:flex md:pb-[calc(5.375rem+env(safe-area-inset-bottom))] lg:pb-0"
          >
            <Pagination
              itemsPerPage={itemsPerPage}
              itemsTotal={totalCount || 0}
              currentPage={currentPage - 1}
            />
          </nav>
        )}
      </section>
    </>
  );
}
