import { Suspense } from "react";
import AccountClearance from "@/components/customer/account/AccountClearance";
import AccountError from "@/components/customer/account/AccountError";
import { ProfileLoading } from "@/components/customer/account/AccountLoading";
import CustomerProfile from "@/components/customer/account/CustomerProfile";
import { CUSTOMER_PROFILE_PATH } from "@/utils/customer-links";
import { readCustomerAccount, readCustomerOrders, requireCustomerAccountUser } from "@/utils/server/customer-account";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi perfil", robots: { index: false, follow: false } };

async function Profile({ accessToken, email }: { accessToken: string; email?: string | null }) {
  const [account, orders, branding] = await Promise.all([
    readCustomerAccount(accessToken, CUSTOMER_PROFILE_PATH),
    readCustomerOrders(1, accessToken, CUSTOMER_PROFILE_PATH),
    getStorefrontSeoPayload(),
  ]);
  if (!account) return <AccountError profile />;
  return <CustomerProfile account={account} sessionEmail={email} storeName={branding?.siteName} recentOrders={orders} />;
}

export default async function ProfilePage() {
  const { accessToken, email } = await requireCustomerAccountUser(CUSTOMER_PROFILE_PATH);
  return (
    <Suspense fallback={<ProfileLoading />}>
      <Profile accessToken={accessToken} email={email} />
      <AccountClearance />
    </Suspense>
  );
}
