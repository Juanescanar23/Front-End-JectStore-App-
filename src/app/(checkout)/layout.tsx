import LogoIcon from "@/components/common/icons/LogoIcon";
import { getStorefrontSeoPayload } from "@/utils/server/storefront-seo";
import Link from "next/link";
import type { ReactNode } from "react";

export default async function CheckoutLayout({ children }: { children: ReactNode }) {
  const store = await getStorefrontSeoPayload();
  const name = store?.siteName ?? "Volver a la tienda";

  return (
    <>
      <header className="border-b border-sf-border bg-sf-surface">
        <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center px-4 sm:px-6 lg:px-10 xl:px-14">
          <Link href="/" aria-label={name} className="text-lg font-semibold text-sf-content">
            {store?.logo ? <LogoIcon src={store.logo} alt={name} /> : name}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1440px] px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] pt-3 sm:px-6 lg:px-10 lg:pb-12 lg:pt-6 xl:px-14">
        {children}
      </main>
    </>
  );
}
