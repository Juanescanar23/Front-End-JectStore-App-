import { cookies, headers as nextHeaders } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { backgroundGraphqlEndpoint, clientContextFetch, clientContextHost, optionalRequestHeaders, StorefrontConnectionUnavailable } from "@/utils/server/client-context";
import { assertStorefrontHttpResponse, StorefrontOperationRejected, StorefrontRateLimited, StorefrontSessionExpired } from "@/utils/server/storefront-http-error";
import {
  BagistoCreateUserOperation,
  BagistoProductInfo,
  ImageInfo,
} from "@/types/types";
import {
  BAGISTO_SESSION,
  HIDDEN_PRODUCT_TAG,
  STOREFRONT_KEY,
} from "../constants";
import { getServerSession } from "next-auth";
import {
  CUSTOMER_LOGOUT,
  CUSTOMER_REGISTRATION,
  FORGET_PASSWORD,
} from "@/graphql/customer/mutations";
import { DocumentNode } from "graphql";
import { GRAPHQL_URL } from "@/utils/constants";
import { PAGE_BY_URL_KEY } from "@/graphql";
import { getStorefrontTheme } from "@/utils/server/storefront-theme";
import { SUBSCRIBE_TO_NEWSLETTER } from "@/graphql/theme/mutations";
import { createTenantAuthOptions } from "@utils/auth";
import { requestHost } from "@/utils/request-host";
import { RegisterInputs } from "@components/customer/RegistrationForm";
import { ThemeCustomizationResult } from "@/types/theme/theme-customization";
import { getStorefrontLocaleCode } from "@/utils/server/storefront-locale";
import {
  buildTenantForwardHeaders,
  resolveServerGraphqlUrl,
} from "@/utils/graphql-endpoint";

type ExtractVariables<T> = T extends { variables: object }
  ? T["variables"]
  : never;

const normalizeBase = (value?: string) => {
  if (!value) return "";
  return value.replace(/\/+$/, "");
};

const resolveGraphqlUrl = (headerStore: Pick<Headers, "get"> | null) => {
  if (!headerStore) return backgroundGraphqlEndpoint(GRAPHQL_URL);
  if (!GRAPHQL_URL) return GRAPHQL_URL;
  const runtimeHost = clientContextHost(headerStore);

  if (!runtimeHost) return GRAPHQL_URL;

  const resolved = resolveServerGraphqlUrl(GRAPHQL_URL, runtimeHost);
  if (!resolved) return GRAPHQL_URL;
  if (!resolved.startsWith("/")) return resolved;

  const proto = headerStore.get("x-forwarded-proto") ?? "https";
  const base = normalizeBase(runtimeHost.split(",")[0]?.trim());
  return `${proto}://${base}${resolved}`;
};

export async function bagistoFetch<T>({
  cache: _cache = "force-cache",
  headers,
  query,
  tags: _tags,
  variables,
  isCookies = true,
  guestToken,
  revalidate: _revalidate = 60,
}: {
  cache?: RequestCache;
  headers?: HeadersInit | Record<string, string>;
  query: string | DocumentNode;
  tags?: string[];
  variables?: ExtractVariables<T>;
  isCookies?: boolean;
  guestToken?: string;
  revalidate?: number;
}): Promise<{ status: number; body: T } | never> {
  try {
    const headerStore = await optionalRequestHeaders();
    const endpoint = resolveGraphqlUrl(headerStore);
    const send = clientContextFetch(endpoint, headerStore);
    const queryString =
      typeof query === "string" ? query : query.loc?.source?.body ?? "";
    const localeCode = headerStore ? await getStorefrontLocaleCode() : undefined;

    let bagistoCartId = "";
    let accessToken: string | undefined = undefined;

    if (isCookies && headerStore) {
      const cookieStore = await cookies();
      bagistoCartId = cookieStore.get(BAGISTO_SESSION)?.value ?? "";
      const sessions = await getServerSession(createTenantAuthOptions(requestHost(headerStore)));
      accessToken = (sessions as any)?.user?.accessToken;

    }

    const baseHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      "X-STOREFRONT-KEY": STOREFRONT_KEY,
      "x-locale": localeCode || "es",
    };

    Object.assign(
      baseHeaders,
      buildTenantForwardHeaders(headerStore ? requestHost(headerStore) : ""),
    );

    if (accessToken) {
      baseHeaders.Authorization = `Bearer ${accessToken}`;
    }
    else if (guestToken) {
      baseHeaders.Authorization = `Bearer ${guestToken}`;
    }

    if (bagistoCartId) {
      baseHeaders.Cookie = `${BAGISTO_SESSION}=${bagistoCartId}`;
    }

    if (isCookies && headers) {
      if (headers instanceof Headers) {
        headers.forEach((value, key) => (baseHeaders[key] = value));
      } else {
        Object.assign(baseHeaders, headers);
      }
    }

    // Signed transport is never a Next fetch-cache entry: headers contain a
    // short-lived client proof. Public query caching remains in graphqlRequest.
    const result = await send(endpoint, {
      method: "POST",
      headers: baseHeaders,
      body: JSON.stringify({
        query: queryString,
        ...(variables && { variables }),
      }),
    });

    assertStorefrontHttpResponse(result);
    const body = await result.json();

    if (body.errors) throw body.errors[0];

    return { status: result.status, body };
  } catch (e) {
    throw e;
  }
}

export async function bagistoFetchNoSession<T>({
  query,
  operationName,
  requestContext,
  recognizeOperationRejection = false,
  recognizeSessionExpiry = false,
  tags: _tags,
  variables,
  headers,
  cache: _cache = "force-cache",
  revalidate: _revalidate = 60,
}: {
  query: string;
  operationName?: string;
  requestContext?: Headers;
  recognizeOperationRejection?: boolean;
  recognizeSessionExpiry?: boolean;
  tags?: string[];
  variables?: ExtractVariables<T>;
  headers?: HeadersInit | Record<string, string>;
  cache?: RequestCache;
  isCookies?: boolean;
  revalidate?: number,
}): Promise<{ status: number; body: T } | never> {
  try {
    const headerStore = requestContext ?? await optionalRequestHeaders();
    const endpoint = resolveGraphqlUrl(headerStore);
    const send = clientContextFetch(endpoint, headerStore);
    const localeCode = requestContext ? requestContext.get("x-locale") : headerStore ? await getStorefrontLocaleCode() : undefined;
    const tenantHeaders = buildTenantForwardHeaders(headerStore ? requestHost(headerStore) : "");

    const result = await send(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-STOREFRONT-KEY": STOREFRONT_KEY,
        "x-locale": localeCode || "es",
        ...tenantHeaders,
        ...headers,
      },
      body: JSON.stringify({
        ...(query && { query }),
        ...(operationName && { operationName }),
        ...(variables && { variables }),
      }),
    });

    if (recognizeSessionExpiry && result.status === 401) throw new StorefrontSessionExpired();
    if (recognizeOperationRejection && result.status === 403) throw new StorefrontOperationRejected();
    assertStorefrontHttpResponse(result);
    const body = await result.json();

    if (recognizeSessionExpiry && Array.isArray(body.errors) && body.errors.some(
      (error: { extensions?: { code?: unknown }; message?: unknown } | null) =>
        error?.extensions?.code === "UNAUTHENTICATED" || error?.message === "Unauthenticated."
    )) throw new StorefrontSessionExpired();
    if (Array.isArray(body.errors) && body.errors.length > 0 && recognizeOperationRejection) {
      throw new StorefrontOperationRejected();
    }
    if (body.errors) throw body.errors[0];

    return {
      status: result.status,
      body,
    };
  } catch (e) {
    if (e instanceof StorefrontConnectionUnavailable || e instanceof StorefrontRateLimited
      || e instanceof StorefrontOperationRejected || e instanceof StorefrontSessionExpired) throw e;
    throw { error: e, query };
  }
}

export const removeEdgesAndNodes = <T>(array: Array<T>) => {
  return array?.map((edge) => edge);
};

const reshapeImages = (images: Array<ImageInfo>, productTitle: string) => {
  const flattened = removeEdgesAndNodes(images);

  return flattened.map((image) => {
    const filename = image?.url.match(/.*\/(.*)\..*/)?.[1];

    return {
      ...image,
      altText: image?.altText || `${productTitle} - ${filename}`,
    };
  });
};

const reshapeProduct = (
  product: BagistoProductInfo,
  filterHiddenProducts: boolean = true
) => {
  if (
    !product ||
    (filterHiddenProducts && product.tags?.includes(HIDDEN_PRODUCT_TAG))
  ) {
    return undefined;
  }

  const { images, variants, ...rest } = product;

  return {
    ...rest,
    images: reshapeImages(images, product.title),
    variants: removeEdgesAndNodes(variants),
  };
};

export const reshapeProducts = (products: BagistoProductInfo[]) => {
  const reshapedProducts = [];

  for (const product of products) {
    if (product) {
      const reshapedProduct = reshapeProduct(product);

      if (reshapedProduct) {
        reshapedProducts.push(reshapedProduct);
      }
    }
  }

  return reshapedProducts;
};

export async function createUserToLogin(
  input: RegisterInputs
): Promise<{ verificationRequired: boolean }> {
  try {
    const res = await bagistoFetch<BagistoCreateUserOperation>({
      query: CUSTOMER_REGISTRATION,
      variables: {
        input: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email: input.email.trim(),
          password: input.password,
          passwordConfirmation: input.passwordConfirmation,
          // Marketing email needs the buyer's own opt-in, never a default.
          subscribedToNewsLetter: false,
        },
      },
      cache: "no-store",
      isCookies: false,
    });

    const result = res?.body?.data?.customerSignUp;
    if (!result) {
      throw new Error("No pudimos crear tu cuenta. Inténtalo de nuevo.");
    }

    // The store asks new buyers to confirm their email: the account exists, without a session yet.
    return { verificationRequired: result.success !== true };
  } catch (error: any) {
    throw new Error(error?.message || "No pudimos crear tu cuenta. Inténtalo de nuevo.");
  }
}

export async function logoutUser() {
  try {
    const session = await getServerSession(createTenantAuthOptions(requestHost(await nextHeaders())));
    const token = session?.user?.accessToken;

    if (!token) {
      return {
        success: false,
        message: "Tu sesión ya estaba cerrada.",
      };
    }

    const res = await bagistoFetch<{
      data: { customerLogout: { success: boolean; message: string } | null };
      variables: Record<string, never>;
    }>({
      query: CUSTOMER_LOGOUT,
      isCookies: true,
      cache: "no-store",
    });

    const success = res?.body?.data?.customerLogout?.success ?? false;

    const message =
      res?.body?.data?.customerLogout?.message ?? "Cerraste sesión.";

    const cookieStore = await cookies();
    cookieStore.delete(BAGISTO_SESSION);

    return {
      success,
      message,
    };
  } catch (error: unknown) {
    // An expired token still ends the session on this device.
    try {
      (await cookies()).delete(BAGISTO_SESSION);
    } catch {
      // Outside a request there is no cookie to clear.
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : "No pudimos completar la acción. Inténtalo de nuevo.",
    };
  }
}

export async function recoverUserLogin(
  input: Record<string, unknown>
): Promise<unknown> {
  try {
    return await bagistoFetch<{
      data: unknown;
      variables: Record<string, unknown>;
    }>({
      query: FORGET_PASSWORD,
      variables: {
        ...input,
      },
      cache: "no-store",
      revalidate: 3600,
    });
  } catch (error) {
    return error;
  }
}

export async function subsCribeUser(
  input: Record<string, unknown>
): Promise<unknown> {
  try {
    return await bagistoFetch<{
      data: unknown;
      variables: Record<string, unknown>;
    }>({
      query: SUBSCRIBE_TO_NEWSLETTER,
      variables: {
        ...input,
      },
      cache: "no-store",
    });
  } catch (error) {
    return error;
  }
}


export async function getThemeCustomization(): Promise<ThemeCustomizationResult> {
  try {
    const allThemes = await getStorefrontTheme();
    const footerLinks = allThemes.filter((t) => t.type === "footer_links");
    const servicesContent = allThemes.filter((t) => t.type === "services_content");

    return {
      footer_links: footerLinks,
      services_content: servicesContent,
    };
  } catch (err) {
    console.error("ThemeCustomization Error:", err);
  }

  return {
    footer_links: null,
    services_content: null,
  };
}

export async function revalidate(_req: NextRequest): Promise<NextResponse> {
  return NextResponse.json({ revalidated: false, message: "Legacy endpoint retired." }, { status: 410, headers: { "Cache-Control": "no-store" } });
}


export async function getPage(
  input: { urlKey: string }
): Promise<any> {
  try {
    const res = await bagistoFetch<any>({
      query: PAGE_BY_URL_KEY,
      cache: "no-store",
      isCookies: false,
      variables: { pageByUrlKey: input.urlKey },
    });

    return res.body.data?.pageByUrlKeypages;
  } catch (error) {
    if (error instanceof Error) {
      console.error("getPage Error:", {
        message: error.message,
        urlKey: input.urlKey,
      });
    }

    return [];
  }
}
