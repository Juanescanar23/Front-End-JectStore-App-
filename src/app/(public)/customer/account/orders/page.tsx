import { Suspense } from "react";
import { redirect } from "next/navigation";
import AccountClearance from "@/components/customer/account/AccountClearance";
import AccountError from "@/components/customer/account/AccountError";
import { OrdersLoading } from "@/components/customer/account/AccountLoading";
import { CustomerOrders } from "@/components/customer/account/CustomerOrders";
import { orderLinkId, ORDER_LIST_PATH } from "@/utils/customer-links";
import { readCustomerOrders, requireCustomerAccountUser } from "@/utils/server/customer-account";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mis pedidos", robots: { index: false, follow: false } };

async function Orders({ accessToken, page, destination }: { accessToken: string; page: number; destination: string }) {
  const [orders, branding] = await Promise.all([readCustomerOrders(page, accessToken, destination), getStorefrontSeoPayload()]);
  if (!orders) return <AccountError />;
  if (orders.total > 0 && page > orders.lastPage) redirect(`${ORDER_LIST_PATH}?page=${orders.lastPage}`);
  return <CustomerOrders data={orders} storeName={branding?.siteName} />;
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const requestedPage = (await searchParams).page;
  const page = (typeof requestedPage === "string" ? orderLinkId(requestedPage) : null) ?? 1;
  const destination = page === 1 ? ORDER_LIST_PATH : `${ORDER_LIST_PATH}?page=${page}`;
  const { accessToken } = await requireCustomerAccountUser(destination);
  return (
    <Suspense key={page} fallback={<OrdersLoading />}>
      <Orders accessToken={accessToken} page={page} destination={destination} />
      <AccountClearance />
    </Suspense>
  );
}
