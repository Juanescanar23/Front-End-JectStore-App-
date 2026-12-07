import {MainProvider} from "./MainProvider";
import { StorefrontCurrencyProvider } from "./StorefrontCurrencyProvider";
import { getStorefrontCurrencyCode } from "@/utils/server/storefront-currency";

import { getStorefrontCountryCode } from "@/utils/server/checkout-locations";

interface AppWrapperProps {
  children: React.ReactNode;
  className?: string;
}

async function AppWrapper({ children }: AppWrapperProps) {
  // Missing metadata must not relabel an amount or make the entire shop fail.
  const [currencyCode, country] = await Promise.all([
    getStorefrontCurrencyCode().catch(() => null),
    getStorefrontCountryCode().catch(() => null),
  ]);
  return (
        <StorefrontCurrencyProvider currencyCode={currencyCode} country={country}>
          <MainProvider>
            {children}
          </MainProvider>
        </StorefrontCurrencyProvider>
  );
}

export { AppWrapper };
