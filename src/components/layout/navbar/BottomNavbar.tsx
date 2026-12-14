"use client";

import Cart from "@components/cart";
import { CategoryIcon } from "@components/common/icons/CategoryIcon";
import { HomeIcon } from "@components/common/icons/HomeIcon";
import { IconSkeleton } from "@components/common/skeleton/IconSkeleton";
import UserAccount from "@components/customer/credentials";
import Link from "@/components/common/StorefrontLink";
import { Suspense, memo } from "react";
import clsx from "clsx";
import OpenCart from "@components/cart/OpenCart";
import { useAppSelector } from "@/store/hooks";
import OpenAuth from "@components/customer/OpenAuth";

type Tab = "home" | "category" | "cart" | "account" | null;

const BottomNavbar = memo(function BottomNavbar({
  onMenuOpen,
  activeTab,
  setActiveTab,
  allowsCheckout = true,
  accountLinksEnabled,
}: {
  onMenuOpen: () => void;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  allowsCheckout?: boolean;
  accountLinksEnabled?: boolean;
}) {
  const cartDetail = useAppSelector((state) => state.cartDetail);
  const itemBase =
    "flex flex-col items-center gap-1 text-xs font-semibold py-2 rounded-lg transition-colors cursor-pointer";

  const getIconWrapperClass = (tab: Tab) =>
    clsx(
      "flex items-center justify-center rounded-full transition-all duration-300 px-6 py-1",
      activeTab === tab
        ? "bg-selected-color dark:bg-selected-bg-bottom-dark dark:text-selected-bottom-dark"
        : "bg-transparent text-neutral-900 dark:text-neutral-400"
    );

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 lg:hidden" data-storefront-pinned="">
      <nav className="px-3 h-16 border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-black">
        <div className="flex h-full items-center justify-between">
          <Link
            href="/"
            aria-label="Ir al inicio"
            onClick={() => setActiveTab("home")}
            className={itemBase}
          >
            <div className={getIconWrapperClass("home")}>
              <HomeIcon />
            </div>
            <span>Inicio</span>
          </Link>

          <button
            onClick={() => {
              setActiveTab("category");
              onMenuOpen();
            }}
            type="button"
            className={itemBase}
          >
            <div className={getIconWrapperClass("category")}>
              <CategoryIcon />
            </div>
            <span>Categorías</span>
          </button>

          {allowsCheckout ? (
            <Cart
              className={itemBase}
              onClick={() => setActiveTab("cart")}
              onClose={() => setActiveTab(null)}
            >
              <div className={getIconWrapperClass("cart")}>
                <OpenCart quantity={cartDetail?.cart?.itemsQty} />
              </div>
              <span>Carrito</span>
            </Cart>
          ) : null}

          <Suspense fallback={<IconSkeleton />}>
            <UserAccount
              accountLinksEnabled={accountLinksEnabled}
              className={itemBase}
              onClick={() => setActiveTab("account")}
              onClose={() => setActiveTab(null)}
            >
              <div className={getIconWrapperClass("account")}>
                <OpenAuth />
              </div>
              <span>Cuenta</span>
            </UserAccount>
          </Suspense>
        </div>
      </nav>
    </div>
  );
});

export default BottomNavbar;
