import "server-only";
import { createHash } from "node:crypto";

import { INSPECT_PASSWORD_LINK, READ_CUSTOMER_ORDER, READ_GUEST_ORDER, SET_STOREFRONT_PASSWORD } from "@/graphql/customer/storefront-links";
import { bagistoFetchNoSession } from "@/utils/bagisto";
import type { PasswordProof } from "@/utils/customer-links";
import { StorefrontOperationRejected } from "@/utils/server/storefront-http-error";

export type PasswordLink = { purpose: "RESET" | "ACTIVATION"; email: string };
export type PasswordFields = { password: string; passwordConfirmation: string };
type Stage = "CONFIRMAR" | "PREPARACION" | "ENVIADO" | "EN_REPARTO" | "LISTO_RETIRAR" | "ENTREGADO" | "CANCELADO";
type Address = {
  firstName?: string | null;
  lastName?: string | null;
  address: string | null;
  city: string | null;
  state?: string | null;
};
export type StorefrontOrder = {
  number: string;
  stage: Stage;
  deliveredAt: string | null;
  customerFirstName: string | null;
  currencyCode: string;
  subtotal: string;
  shippingAmount: string;
  discountAmount: string | null;
  taxAmount: string | null;
  total: string;
  paymentMethod: string | null;
  paymentLabel: string | null;
  paymentStatus: "PAGADO" | "POR_COBRAR" | "DEVOLUCION" | "SIN_COBRAR" | null;
  shipments: {
    shippedAt: string | null;
    outForDeliveryAt: string | null;
    carrier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
  }[];
  shippingAddress: Address | null;
  items: { name: string; quantity: number; total: string; imageUrl: string | null }[];
};

// An open tab may outlive a different link that replaces its path-scoped cookie.
export function passwordLinkBinding({ token, email }: PasswordProof) {
  return createHash("sha256").update(token).update("\0").update(email).digest("base64url");
}

async function readLinkData<T>(request: Promise<{ body: { data: T } }>) {
  try {
    return (await request).body.data;
  } catch (error) {
    if (error instanceof StorefrontOperationRejected) return null;
    throw error;
  }
}

export async function inspectPasswordLink(proof: PasswordProof, requestContext?: Headers) {
  const data = await readLinkData(bagistoFetchNoSession<{
    variables: PasswordProof;
    data: { inspectStorefrontPasswordLink: PasswordLink | null };
  }>({
    query: INSPECT_PASSWORD_LINK,
    operationName: "InspectStorefrontPasswordLink",
    variables: proof,
    requestContext,
    recognizeOperationRejection: true,
    cache: "no-store",
  }));
  return data?.inspectStorefrontPasswordLink ?? null;
}

export async function setStorefrontPassword(proof: PasswordProof, fields: PasswordFields) {
  const { body } = await bagistoFetchNoSession<{
    variables: PasswordProof & PasswordFields;
    data: { setStorefrontPassword: PasswordLink | null };
  }>({
    query: SET_STOREFRONT_PASSWORD,
    operationName: "SetStorefrontPassword",
    variables: { ...proof, ...fields },
    cache: "no-store",
  });
  return body.data.setStorefrontPassword;
}

export async function readCustomerOrder(id: number, accessToken: string, requestContext?: Headers) {
  const data = await readLinkData(bagistoFetchNoSession<{
    variables: { id: number };
    data: { readStorefrontCustomerOrder: StorefrontOrder | null };
  }>({
    query: READ_CUSTOMER_ORDER,
    operationName: "ReadStorefrontCustomerOrder",
    variables: { id },
    headers: { Authorization: `Bearer ${accessToken}` },
    requestContext,
    recognizeOperationRejection: true,
    cache: "no-store",
  }));
  return data?.readStorefrontCustomerOrder ?? null;
}

export async function readGuestOrder(id: number, token: string, requestContext?: Headers) {
  const data = await readLinkData(bagistoFetchNoSession<{
    variables: { id: number; token: string };
    data: { readStorefrontGuestOrder: StorefrontOrder | null };
  }>({
    query: READ_GUEST_ORDER,
    operationName: "ReadStorefrontGuestOrder",
    variables: { id, token },
    requestContext,
    recognizeOperationRejection: true,
    cache: "no-store",
  }));
  return data?.readStorefrontGuestOrder ?? null;
}
