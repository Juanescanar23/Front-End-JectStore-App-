import "server-only";

import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { READ_CUSTOMER_ACCOUNT, READ_CUSTOMER_ORDERS } from "@/graphql/customer/storefront-links";
import { createTenantAuthOptions } from "@/utils/auth";
import { bagistoFetchNoSession } from "@/utils/bagisto";
import { customerAccountLoginPath, storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import { requestHost } from "@/utils/request-host";
import { logStorefrontReadFailure } from "./storefront-read-log";
import { StorefrontSessionExpired } from "./storefront-http-error";
import type { StorefrontOrder } from "./customer-links";

export type CustomerAccount = {
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
};

export type CustomerOrderSummary = {
  id?: number | string | null;
  number?: string | null;
  createdAt?: string | null;
  stage?: StorefrontOrder["stage"] | null;
  total?: string | number | null;
  currencyCode?: string | null;
  items?: { name?: string | null; quantity?: number | null }[] | null;
};

export type CustomerOrders = {
  total: number;
  currentPage: number;
  lastPage: number;
  orders: CustomerOrderSummary[];
};

export function customerName({ firstName, lastName }: CustomerAccount) {
  return [firstName?.trim(), lastName?.trim()].filter(Boolean).join(" ");
}

export async function getCustomerAccountUser() {
  if (!storefrontCustomerLinksEnabled()) return null;
  const session = await getServerSession(createTenantAuthOptions(requestHost(await headers())));
  const accessToken = session?.user?.accessToken;
  return accessToken ? { accessToken, email: session.user.email } : null;
}

export async function requireCustomerAccountUser(destination: string) {
  if (!storefrontCustomerLinksEnabled()) notFound();
  const user = await getCustomerAccountUser();
  if (!user) redirect(customerAccountLoginPath(destination));
  return user;
}

function assertAccountSessionActive(accessToken: string) {
  const parts = accessToken.split(".");
  if (parts.length !== 3) return;
  let claims: { exp?: unknown } | null;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return;
  }
  // Laravel can return a null order list after token expiry. The claim only rejects an expired token.
  if (typeof claims?.exp === "number" && Number.isFinite(claims.exp) && claims.exp <= Date.now() / 1000) {
    throw new StorefrontSessionExpired();
  }
}

function accountReadFailure(
  operation: "ReadStorefrontCustomerAccount" | "ReadStorefrontCustomerOrders",
  error: unknown,
  destination?: string,
) {
  if (error instanceof StorefrontSessionExpired) {
    if (destination) redirect(customerAccountLoginPath(destination, true));
  } else {
    logStorefrontReadFailure(operation, error);
  }
  return null;
}

export async function readCustomerAccount(accessToken: string, destination?: string) {
  const operationName = "ReadStorefrontCustomerAccount";
  try {
    assertAccountSessionActive(accessToken);
    const { body } = await bagistoFetchNoSession<{ data: { accountInfo: CustomerAccount | null } }>({
      query: READ_CUSTOMER_ACCOUNT,
      operationName,
      headers: { Authorization: `Bearer ${accessToken}` },
      recognizeSessionExpiry: true,
      cache: "no-store",
    });
    return body.data.accountInfo ?? null;
  } catch (error) {
    return accountReadFailure(operationName, error, destination);
  }
}

export async function readCustomerOrders(page: number, accessToken: string, destination?: string) {
  const operationName = "ReadStorefrontCustomerOrders";
  try {
    assertAccountSessionActive(accessToken);
    const { body } = await bagistoFetchNoSession<{
      variables: { page: number };
      data: { readStorefrontCustomerOrders: CustomerOrders | null };
    }>({
      query: READ_CUSTOMER_ORDERS,
      operationName,
      variables: { page },
      headers: { Authorization: `Bearer ${accessToken}` },
      recognizeSessionExpiry: true,
      cache: "no-store",
    });
    const result = body.data.readStorefrontCustomerOrders;
    if (!result || !Array.isArray(result.orders) || !Number.isInteger(result.total) || result.total < 0
      || !Number.isInteger(result.currentPage) || result.currentPage < 1
      || !Number.isInteger(result.lastPage) || result.lastPage < 1) return null;
    return result;
  } catch (error) {
    return accountReadFailure(operationName, error, destination);
  }
}
