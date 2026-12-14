// import { parseCsv } from './helper';

export const CACHE_KEY = {
  homeTheme: "collection-homepage",
  headerMenus: "header-menus",
  footerLink: "footer-link",
};
/**
 * Caching Tags for caching
 */
export const TAGS = {
  collections: "collections",
  products: "products",
  cart: "cart",
  carDetail: "carDetail",
  address: "address",
  themeCustomize: "themeCustomize",
  defaultChannel: "channel",
};

/**
 * Checkout Caching Tags
 */
export const CHECKOUT = {
  shipping: "collections",
  method: "products",
  cart: "cart",
};
export const HIDDEN_PRODUCT_TAG = "nextjs-frontend-hidden";
export const DEFAULT_OPTION = "Default Title";
export const BAGISTO_GRAPHQL_API_ENDPOINT = "/graphql";

/**
 * productJsonLd constant
 */
export const BASE_SCHEMA_URL = "https://schema.org";
export const PRODUCT_TYPE = "Product";
export const PRODUCT_OFFER_TYPE = "AggregateOffer";

/**
 * cookies constant
 */
export const BAGISTO_SESSION = process.env.BAGISTO_SESSION ?? "bagisto_session";
export const TOKEN = "token";
export const BASE_URL = process.env.NEXT_PUBLIC_NEXT_AUTH_URL;
const envGraphqlEndpoint = process.env.NEXT_PUBLIC_BAGISTO_GRAPHQL_ENDPOINT;
const normalizedGraphqlEndpoint = envGraphqlEndpoint?.replace(/\/+$/, "");
export const GRAPHQL_URL = normalizedGraphqlEndpoint
  ? normalizedGraphqlEndpoint
  : BAGISTO_GRAPHQL_API_ENDPOINT;
export const STOREFRONT_KEY = process.env.NEXT_PUBLIC_BAGISTO_STOREFRONT_KEY || ""


// -----Pagination--------//
export const PAGE = "page";
export const LIMIT = "limit";
export const LOADING = "loading";
export const QUERY = "q";
export const SORT = "sort";

/**
 * Placeholder Images
 */
export const SIGNUP_IMG = "/image/sign-in.webp";
export const SIGNIN_IMG = "/image/login.webp";
export const FORGET_PASSWORD_IMG = "/image/forget-password.webp";
export const NOT_IMAGE = "/image/placeholder.webp";

export const variants = {
  hidden: { opacity: 0, y: 50 },
  visible: { opacity: 1, y: 0 },
};


export const configHeader = [
  // Security headers for all routes
  {
    source: "/:path*",
    headers: [
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-DNS-Prefetch-Control", value: "off" },
      { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Cross-Origin-Resource-Policy", value: "same-site" },
      {
        key: "Permissions-Policy",
        value:
          "camera=(), microphone=(), geolocation=(), browsing-topics=()",
      },
    ],
  },
  // Cache dynamic pages - shorter cache for frequently updated content
  {
    source: "/search/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "no-store, no-cache, must-revalidate, max-age=0",
      },
    ],
  },
  {
    source: "/product/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "no-store, no-cache, must-revalidate, max-age=0",
      },
      {
        key: "Vary",
        value: "Accept-Encoding",
      },
    ],
  },
  {
    source: "/checkout/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "private, no-cache, no-store, must-revalidate",
      },
    ],
  },
  {
    source: "/cart/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "private, no-cache, no-store, must-revalidate",
      },
    ],
  },
  {
    source: "/customer/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "private, no-cache, no-store, must-revalidate",
      },
    ],
  },
  // Email links carry private credentials before their same-store redirect.
  ...["/customer/reset-password/:path*", "/customer/account/orders/view/:path*"].map((source) => ({
    source,
    headers: [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  })),
  // Next.js static assets - long cache with immutable
  {
    source: "/_next/static/:path*",
    headers: [
      // Public build assets must also load in the editor's opaque sandbox origin.
      // No credentialed CORS is enabled, and HTML/API policies remain unchanged.
      { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
      { key: "Access-Control-Allow-Origin", value: "*" },
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ],
  },
  {
    source: "/_next/image/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ],
  },
  // Public folder assets - long cache
  {
    // Exact public brand file; no arbitrary tenant upload route is opened.
    source: "/brand/jectstore-logo.svg",
    headers: [
      { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
      { key: "Access-Control-Allow-Origin", value: "*" },
    ],
  },
  {
    source: "/image/:path*",
    headers: [
      { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
      { key: "Access-Control-Allow-Origin", value: "*" },
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ],
  },
  {
    // Only the shipped preview fonts can be read from the sandbox's opaque origin.
    source: "/fonts/panel-preview/v1/:path*",
    headers: [
      { key: "Cross-Origin-Resource-Policy", value: "cross-origin" },
      { key: "Access-Control-Allow-Origin", value: "*" },
    ],
  },
  {
    source: "/fonts/:path*",
    headers: [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ],
  },
]


// export const magentoImageDomains = parseCsv(
//   process.env.NEXT_SERVER_BAGISTO_IMAGE_DOMAINS
// );

export const imageProtocol = (process.env.NEXT_SERVER_MAGENTO_PROTOCOL ||
  "https") as "http" | "https";



export function getImageUrl(url?: string, baseUrl?: string, fallback?: string) {
  if (!url) return fallback;

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  const normalizedPath = url.startsWith("/") ? url : `/${url}`;
  if (!baseUrl) return normalizedPath;
  return `${baseUrl}${normalizedPath}`;
}

export function getProductImageUrl(product?: {
  baseImageUrl?: string | null;
  images?: Array<{ url?: string | null; imageUrl?: string | null }>;
  cacheBaseImage?:
    | Array<{
        smallImageUrl?: string | null;
        mediumImageUrl?: string | null;
        largeImageUrl?: string | null;
        originalImageUrl?: string | null;
      }>
    | {
        smallImageUrl?: string | null;
        mediumImageUrl?: string | null;
        largeImageUrl?: string | null;
        originalImageUrl?: string | null;
      }
    | null;
  cacheGalleryImages?:
    | Array<{
        smallImageUrl?: string | null;
        mediumImageUrl?: string | null;
        largeImageUrl?: string | null;
        originalImageUrl?: string | null;
      }>
    | {
        smallImageUrl?: string | null;
        mediumImageUrl?: string | null;
        largeImageUrl?: string | null;
        originalImageUrl?: string | null;
      }
    | null;
}) {
  const cacheBaseImages = Array.isArray(product?.cacheBaseImage)
    ? product.cacheBaseImage
    : product?.cacheBaseImage
      ? [product.cacheBaseImage]
      : [];
  const cacheGalleryImages = Array.isArray(product?.cacheGalleryImages)
    ? product.cacheGalleryImages
    : product?.cacheGalleryImages
      ? [product.cacheGalleryImages]
      : [];

  const directUrl =
    product?.images?.[0]?.url ||
    product?.images?.[0]?.imageUrl ||
    cacheBaseImages[0]?.originalImageUrl ||
    cacheBaseImages[0]?.largeImageUrl ||
    cacheBaseImages[0]?.mediumImageUrl ||
    cacheBaseImages[0]?.smallImageUrl ||
    cacheGalleryImages[0]?.originalImageUrl ||
    cacheGalleryImages[0]?.largeImageUrl ||
    cacheGalleryImages[0]?.mediumImageUrl ||
    cacheGalleryImages[0]?.smallImageUrl ||
    product?.baseImageUrl ||
    undefined;

  const runtimeBaseUrl =
    typeof window !== "undefined" ? window.location.origin : "";
  return getImageUrl(directUrl, runtimeBaseUrl, NOT_IMAGE);
}


export type SortOrderTypes = {
  key: string;
  title: string;
  value: string;
  sortKey: string;
  reverse: boolean;
};

export const SortByFields: SortOrderTypes[] = [
  {
    key: "name-asc",
    title: "De A a Z",
    value: "name-asc",
    sortKey: "TITLE",
    reverse: false,
  },
  {
    key: "name-desc",
    title: "De Z a A",
    value: "name-desc",
    sortKey: "TITLE",
    reverse: true,
  },
  {
    key: "newest",
    title: "Más nuevos primero",
    value: "newest",
    sortKey: "CREATED_AT",
    reverse: true,
  },
  {
    key: "oldest",
    title: "Más antiguos primero",
    value: "oldest",
    sortKey: "CREATED_AT",
    reverse: false,
  },
  {
    key: "price-asc",
    title: "Más baratos primero",
    value: "price-asc",
    sortKey: "PRICE",
    reverse: false,
  },
  {
    key: "price-desc",
    title: "Más caros primero",
    value: "price-desc",
    sortKey: "PRICE",
    reverse: true,
  },
];

export const GUEST_CART_TOKEN = "guest_cart_token";
export const GUEST_CART_ID = "guest_cart_id";
export const IS_GUEST = "is_guest";


export const NEXTAUTH_TOKEN = "next-auth.session-token";
export const NEXTAUTH_SECURE_TOKEN = "__Secure-next-auth.session-token";

export const ORDER_ID = "order_id";

export const EMAIL_REGEX = /^(?![.-])(?!.*[.-]@)(?!.*\.\.)[a-zA-Z0-9._-]+@[a-zA-Z0-9-]+(\.[a-zA-Z]{2,})+$/;

export const IS_VALID_INPUT = /^[a-zA-Z0-9\s]*$/;
export const IS_VALID_ADDRESS = /^[a-zA-Z0-9\s,\/-]*$/;
export const IS_VALID_PHONE = /^[0-9]{10}$/;
