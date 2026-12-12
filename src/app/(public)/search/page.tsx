import dynamicImport from "next/dynamic";
import Link from "next/link";
import Grid from "@/components/theme/ui/grid/Grid";
import { GET_PRODUCTS, graphqlRequest } from "@/graphql";
import { generateMetadataForPage } from "@/utils/helper";
import SortOrder from "@/components/theme/filters/SortOrder";
import { SortByFields } from "@/utils/constants";
import MobileFilter from "@/components/theme/filters/MobileFilter";
import FilterList from "@/components/theme/filters/FilterList";
import {
  ProductsResponse,
} from "@/components/catalog/type";
import { MobileSearchBar } from "@components/layout/navbar/MobileSearch";
import {
  buildStorefrontFilterInput,
  resolveSortToStorefrontFilters,
} from "@/utils/storefront-filters";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";
import StorefrontVisit from "@/components/common/StorefrontVisit";
import { logStorefrontReadFailure } from "@/utils/server/storefront-read-log";
const Pagination = dynamicImport(
  () => import("@/components/catalog/Pagination")
);
const ProductGridItems = dynamicImport(
  () => import("@/components/catalog/product/ProductGridItems")
);

export const dynamicParams = true;


export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const searchQuery = params?.q as string | undefined;
  const baseUrl = await getRequestBaseUrl();

  return generateMetadataForPage("search", {
    title: searchQuery ? `Búsqueda: ${searchQuery}` : "Buscar productos",
    description: searchQuery
      ? `Resultados de búsqueda para "${searchQuery}"`
      : "Busca productos en nuestra tienda",
    image: "/search-og.jpg",
    baseUrl: baseUrl ?? undefined,
  });
}

function SearchFallback({
  title,
  description,
  href = "/",
  action = "Volver al inicio",
}: {
  title: string;
  description: string;
  href?: string;
  action?: string;
}) {
  return (
    <section className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 lg:px-8 lg:pb-24 lg:pt-14">
      <div className="rounded-[32px] border border-neutral-200 bg-white px-6 py-12 text-center shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:px-10">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-neutral-500">
          Catálogo
        </p>
        <h1 className="mt-4 text-3xl font-semibold text-neutral-950 sm:text-4xl">
          {title}
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-neutral-600 sm:text-base">
          {description}
        </p>
        <Link
          href={href}
          className="mt-8 inline-flex items-center justify-center rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          {action}
        </Link>
      </div>
    </section>
  );
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const { q, page, sort } = params ?? {};
  const searchValue = typeof q === "string" ? q.trim() : undefined;

  const itemsPerPage = 12;
  const parsedPage = typeof page === "string" ? parseInt(page, 10) : 1;
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const input = buildStorefrontFilterInput({
    base: {
      page: currentPage,
      limit: itemsPerPage,
      ...(searchValue ? { name: searchValue } : {}),
      ...resolveSortToStorefrontFilters(typeof sort === "string" ? sort : undefined),
    },
    searchParams: params || {},
    // The general search has no filter menus: links with extra parameters still load.
    allowedKeys: new Set<string>(),
  });

  let data: ProductsResponse | null = null;

  try {
    data = await graphqlRequest<ProductsResponse>(
      GET_PRODUCTS,
      { input },
      { noCache: true }
    );
    if (!Array.isArray(data?.products?.data)) throw new Error("Missing catalog response");
  } catch (error) {
    logStorefrontReadFailure("GetProducts", error);

    return (
      <SearchFallback
        title="No pudimos cargar el catálogo"
        description="No pudimos cargar los productos. Vuelve al inicio e inténtalo de nuevo en unos minutos."
      />
    );
  }

  const filterAttributes: Array<{
    id: string;
    code: string;
    adminName: string;
    options: Array<{ id: string; adminName: string }>;
  }> = [];

  const products = data.products.data;
  const pageInfo = data.products.paginatorInfo;
  const totalCount = pageInfo?.total ?? products.length;

  if (!products.length) {
    return (
      <>
        <StorefrontVisit pageType="search" term={searchValue} results={totalCount} />
        <MobileSearchBar />
        {totalCount > 0 ? (
          <SearchFallback
            title="No hay productos en esta página"
            description="Vuelve a la primera página para ver los resultados."
            href={searchValue ? `/search?${new URLSearchParams({ q: searchValue })}` : "/search"}
            action="Ver resultados"
          />
        ) : searchValue ? (
          <SearchFallback
            title="No encontramos productos"
            description={`Tu búsqueda de “${searchValue}” no tuvo resultados. Prueba con otra palabra.`}
            href="/search"
            action="Ver todos los productos"
          />
        ) : (
          <SearchFallback
            title="Aún no hay productos disponibles"
            description="Vuelve más adelante para conocer los productos de esta tienda."
          />
        )}
      </>
    );
  }

  return (
    <>
      <StorefrontVisit pageType="search" term={typeof searchValue === "string" ? searchValue : undefined} results={totalCount} />
      <MobileSearchBar />
      <h2 className="text-2xl sm:text-4xl font-semibold mx-auto mt-7.5 w-full max-w-screen-2xl my-3 mx-auto px-4 xss:px-7.5">
        Todos los productos destacados
      </h2>

      <div className="my-10 hidden gap-4 md:flex md:items-baseline md:justify-between w-full mx-auto max-w-screen-2xl px-4 xss:px-7.5">
        <FilterList filterAttributes={filterAttributes} />

        <SortOrder sortOrders={SortByFields} title="Ordenar por" />
      </div>
      <div className="flex items-center justify-between gap-4 py-8 md:hidden  mx-auto w-full max-w-screen-2xl px-4 xss:px-7.5">
        <MobileFilter filterAttributes={filterAttributes} />

        <SortOrder sortOrders={SortByFields} title="Ordenar por" />
      </div>

      <Grid className="grid grid-flow-row grid-cols-2 gap-5 md:gap-11.5 w-full max-w-screen-2xl mx-auto md:grid-cols-3 lg:grid-cols-4 px-4 xss:px-7.5">
        <ProductGridItems products={products} />
      </Grid>

      {totalCount > itemsPerPage && (
        <nav
          aria-label="Paginación de productos"
          className="my-10 block items-center sm:flex"
        >
          <Pagination
            itemsPerPage={itemsPerPage}
            itemsTotal={totalCount || 0}
            currentPage={(pageInfo?.currentPage ?? currentPage) - 1}
          />
        </nav>
      )}
    </>
  );
}
