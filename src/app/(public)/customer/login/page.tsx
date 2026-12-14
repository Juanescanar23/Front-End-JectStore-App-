import { accountLoginDestination, storefrontCustomerLinksEnabled } from "@/utils/customer-links";
import LoginForm from "@components/customer/LoginForm";
import { generateMetadataForPage } from "@utils/helper";
import { staticSeo } from "@utils/metadata";
import { getRequestBaseUrl } from "@/utils/server/request-base-url";

export const revalidate = 60;

export async function generateMetadata() {
  const baseUrl = await getRequestBaseUrl();
  return generateMetadataForPage("", {
    ...staticSeo.login,
    baseUrl: baseUrl ?? undefined,
  });
}


export default async function LoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const returnTo = storefrontCustomerLinksEnabled() ? (await searchParams).returnTo : undefined;
  const destination = accountLoginDestination(typeof returnTo === "string" ? returnTo : undefined);
  return <LoginForm destination={destination} />;
}
