export const PASSWORD_LINK_PATH = "/customer/reset-password";
export const CUSTOMER_ACCOUNT_PATH = "/customer/account";
export const CUSTOMER_PROFILE_PATH = `${CUSTOMER_ACCOUNT_PATH}/profile`;
export const ORDER_LIST_PATH = `${CUSTOMER_ACCOUNT_PATH}/orders`;
export const ORDER_LINK_PATH = `${ORDER_LIST_PATH}/view`;
export const PASSWORD_PROOF_COOKIE = "storefront_password_link";
export const ORDER_PROOF_COOKIE = "storefront_order_link";
export const CUSTOMER_LINK_CONTEXT_HEADER = "x-jectstore-customer-link-context";

export const privateLinkHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

export function storefrontCustomerLinksEnabled() {
  return process.env.STOREFRONT_CUSTOMER_LINKS_ENABLED === "true";
}

export function isCustomerAccountPage(pathname: string) {
  return pathname === CUSTOMER_ACCOUNT_PATH || pathname === CUSTOMER_PROFILE_PATH || pathname === ORDER_LIST_PATH;
}

export function nativeCustomerFallback(pathname: string, method: string, linksEnabled: boolean) {
  const page = method === "GET" || method === "HEAD";
  if (linksEnabled) return false;

  if (pathname === "/customer/forgot-password") return page || method === "POST";
  if (pathname === PASSWORD_LINK_PATH) return method === "POST";
  return page && (
    isCustomerAccountPage(pathname)
    || /^\/customer\/reset-password\/[^/]+$/.test(pathname)
    || /^\/customer\/account\/orders\/view\/[^/]+$/.test(pathname)
  );
}

export function orderLinkId(value: string) {
  const id = /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  return id !== null && id <= 2147483647 ? id : null;
}

export function accountLoginDestination(value?: string | null) {
  if (value === CUSTOMER_PROFILE_PATH || value === ORDER_LIST_PATH) return value;
  if (value?.startsWith(`${ORDER_LIST_PATH}?page=`)) {
    return orderLinkId(value.slice(`${ORDER_LIST_PATH}?page=`.length)) ? value : "/";
  }
  if (!value?.startsWith(`${ORDER_LINK_PATH}/`)) return "/";
  return orderLinkId(value.slice(ORDER_LINK_PATH.length + 1)) ? value : "/";
}

export function customerAccountLoginPath(destination: string, expired = false) {
  const params = new URLSearchParams({ returnTo: destination });
  if (expired) params.set("sessionExpired", "1");
  return `/customer/login?${params}`;
}

export function scopedLinkCookie(path: string, secure: boolean) {
  return { path, httpOnly: true, secure, sameSite: "lax" as const };
}

export type PasswordProof = { token: string; email: string };

export function passwordProof(token: unknown, email: unknown): PasswordProof | null {
  return typeof token === "string" && /^[a-fA-F0-9]{64}$/.test(token)
    && typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email)
    ? { token, email } : null;
}

export function decodePasswordProof(cookie?: string): PasswordProof | null {
  if (!cookie) return null;
  try {
    const data = JSON.parse(cookie);
    return passwordProof(data?.token, data?.email);
  } catch {
    return null;
  }
}

export function guestOrderProof(token?: string | null) {
  if (!token || token.length > 1024 || /[^\x21-\x7e]/.test(token)) return null;
  return token;
}
