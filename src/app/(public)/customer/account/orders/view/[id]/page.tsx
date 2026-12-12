import { getServerSession } from "next-auth";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import OrderDetails from "@/components/customer/order/OrderDetails";
import { presentOrder } from "@/components/customer/order/order-presentation";
import { createTenantAuthOptions } from "@/utils/auth";
import { CUSTOMER_LINK_CONTEXT_HEADER, guestOrderProof, orderLinkId, ORDER_LINK_PATH, ORDER_PROOF_COOKIE, storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import { requestHost } from "@/utils/request-host";
import { takeCustomerLink } from "@/utils/server/customer-link-context";
import { readCustomerOrder, readGuestOrder } from "@/utils/server/customer-links";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ver mi pedido", robots: { index: false, follow: false } };

export default async function StorefrontOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = orderLinkId((await params).id);
  if (!storefrontCustomerLinksEnabled() || id === null) notFound();
  const incoming = await headers();
  const host = requestHost(incoming);
  const pathname = `${ORDER_LINK_PATH}/${id}`;
  const context = takeCustomerLink(incoming.get(CUSTOMER_LINK_CONTEXT_HEADER), host, pathname);
  if (context && "order" in context) {
    if (!context.order) notFound();
    return <OrderDetails {...presentOrder(context.order, context.signedLink)} />;
  }

  const cookie = (await cookies()).get(ORDER_PROOF_COOKIE);
  if (cookie) {
    const guestToken = guestOrderProof(cookie.value);
    const order = guestToken ? await readGuestOrder(id, guestToken) : null;
    if (!order) notFound();
    return <OrderDetails {...presentOrder(order, true)} />;
  }

  const session = await getServerSession(createTenantAuthOptions(host));
  if (!session?.user?.accessToken) redirect(`/customer/login?returnTo=${encodeURIComponent(pathname)}`);
  const order = await readCustomerOrder(id, session.user.accessToken);
  if (!order) notFound();
  return <OrderDetails {...presentOrder(order, false)} />;
}
