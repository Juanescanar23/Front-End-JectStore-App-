import OrderNotFound from "@/components/customer/order/OrderNotFound";
import { storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import StorefrontNotFound from "../../../../not-found";

export default function NotFound() {
  return storefrontCustomerLinksEnabled() ? <OrderNotFound /> : <StorefrontNotFound />;
}
