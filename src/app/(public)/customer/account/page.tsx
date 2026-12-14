import { notFound, redirect } from "next/navigation";
import { CUSTOMER_PROFILE_PATH, storefrontCustomerLinksEnabled } from "@/utils/customer-links";

export default function CustomerAccountPage() {
  if (!storefrontCustomerLinksEnabled()) notFound();
  redirect(CUSTOMER_PROFILE_PATH);
}
