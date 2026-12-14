"use client";

import { Popover, PopoverTrigger, PopoverContent } from "@heroui/popover";
import { Drawer, DrawerContent, DrawerBody, DrawerHeader, DrawerFooter } from "@heroui/drawer";
import { useDisclosure } from "@heroui/react";
import clsx from "clsx";
import { signOut } from "next-auth/react";
import Link from "@/components/common/StorefrontLink";
import { Avatar } from "@heroui/avatar";
import { useForm } from "react-hook-form";
import { usePathname, useRouter } from "next/navigation";
import { useCustomToast } from '@/utils/hooks/useToast';
import { useMediaQuery } from "@utils/hooks/useMediaQueryHook";
import OpenAuth from "../OpenAuth";
import { isObject } from '@/utils/type-guards';
import { useGuestCartToken } from "@utils/hooks/useGuestCartToken";
import LoadingDots from "@components/common/icons/LoadingDots";
import { logoutAction } from "@utils/actions";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearUser } from "@/store/slices/user-slice";
import { clearCart } from "@/store/slices/cart-slice";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { CUSTOMER_PROFILE_PATH, ORDER_LIST_PATH } from "@/utils/customer-links";
import { readAccountMenuName } from "../account/actions";

const accountLinks = [
  { href: ORDER_LIST_PATH, label: "Mis pedidos" },
  { href: CUSTOMER_PROFILE_PATH, label: "Mi perfil" },
];

export default function CredentialModal({
  children,
  className,
  onClick,
  onClose: onCloseProp,
  accountLinksEnabled = false,
}: {
  children?: React.ReactNode;
  className?: string;
  onClick?: () => void;
  onClose?: () => void;
  accountLinksEnabled?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { showToast } = useCustomToast();
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { resetGuestToken } = useGuestCartToken();

  const handleOpen = () => {
    onOpen();
    if (onClick) {
      onClick();
    }
  };

  const handleOpenChange = (open: boolean) => {
    onOpenChange();
    if (!open && onCloseProp) {
      onCloseProp();
    }
  };

  const {
    handleSubmit,
    formState: { isSubmitting },
  } = useForm();

  const { user } = useAppSelector((state) => state.user);
  const session = { user };
  const [profile, setProfile] = useState<{ userId: string; name: string | null }>();
  const userId = user?.id;
  useEffect(() => {
    if (!accountLinksEnabled || !isOpen || !userId) return;
    let active = true;
    void readAccountMenuName().catch(() => null).then((name) => {
      if (active) setProfile({ userId, name });
    });
    return () => { active = false; };
  }, [accountLinksEnabled, isOpen, userId]);

  const accountName = accountLinksEnabled ? (profile?.userId === userId ? profile?.name : null) : user?.name?.trim();
  const accountEmail = user?.email?.trim();
  const accountTitle = accountName || accountEmail;
  const showAccountEmail =
    accountName && accountEmail && accountName.toLowerCase() !== accountEmail.toLowerCase();

  const onSubmit = async () => {
    try {
      const res = await logoutAction();

      if (!res.success) {
        showToast(res.message, "danger");
      }

      await signOut({
        callbackUrl: "/customer/login",
        redirect: false,
      });

      await resetGuestToken();
      dispatch(clearUser());
      dispatch(clearCart());
      if (accountLinksEnabled) handleOpenChange(false);
      showToast("Sesión cerrada correctamente.", "success");
      setTimeout(() => {
        router.push("/customer/login");
        router.refresh();
      }, 100);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "No se pudo cerrar sesión.";
      showToast(message, "danger");
    }
  };

  const innerContent = (onClose?: () => void) => (
    <div className={clsx("flex w-full flex-col rounded-md py-4", {
      "gap-y-6": !!session?.user || (!session?.user && isDesktop),
      "gap-y-10": !session?.user && !isDesktop,
    })}>
      {isObject(session?.user) ? (
        <>
          <header>
            <div className={clsx("flex flex-col gap-3", !isDesktop && "items-center justify-center")}>
              <div className={clsx("flex gap-3", !isDesktop ? "flex-col items-center" : "items-center")}>
                <Avatar
                  isBordered
                  showFallback
                  color="default"
                  icon={<OpenAuth className={clsx(isDesktop ? "h-8" : "h-12 w-12", accountLinksEnabled && "text-white")} />}
                  size={isDesktop ? "md" : "lg"}
                  className={clsx(!isDesktop && "h-24 w-24 text-large")}
                />
                {accountTitle && (
                  <div className={clsx("flex flex-col justify-center", !isDesktop ? "items-center gap-1" : "items-start", accountLinksEnabled && "min-w-0")}>
                    <h4 className={clsx("leading-none dark:text-white", isDesktop ? "font-semibold text-default-500 text-small" : "text-xl font-bold text-black", accountLinksEnabled && "[overflow-wrap:anywhere]")}>
                      {accountTitle}
                    </h4>
                    {showAccountEmail && (
                      <h5 className={clsx("tracking-tight dark:text-white", isDesktop ? "text-default-500 text-small" : "text-sm text-gray-500", accountLinksEnabled && "[overflow-wrap:anywhere]")}>
                        {accountEmail}
                      </h5>
                    )}
                  </div>
                )}
              </div>

              {!accountLinksEnabled && <p className={clsx("text-default-500 dark:text-white", isDesktop ? "text-small pl-px" : "text-center mt-2")}>
                Gestiona tu carrito y pedidos
                <span aria-label="confeti" className="px-2" role="img">
                  🎉
                </span>
              </p>}
            </div>
          </header>

          {accountLinksEnabled && (
            <nav aria-label="Tu cuenta">
              <ul className="divide-y divide-sf-border border-t border-b border-sf-border">
                {accountLinks.map(({ href, label }) => (
                  <li key={href}>
                    <Link
                      className="flex items-center justify-between gap-3 py-3 text-base font-medium text-sf-content focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
                      href={href}
                      prefetch={false}
                      onClick={onClose}
                      aria-current={pathname === href ? "page" : undefined}
                    >
                      {label}
                      <ChevronRightIcon className="h-5 w-5 shrink-0 text-sf-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <footer>
            <form onSubmit={handleSubmit(onSubmit)} className={clsx(!isDesktop && "flex justify-center")}>
              <button
                className={clsx(
                  accountLinksEnabled
                    ? "rounded-full bg-gray-800 px-5 py-3 text-sm font-medium text-white hover:bg-gray-900 dark:bg-gray-800 dark:hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
                    : "rounded-full bg-gray-800 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-900 focus:outline-none focus:ring-4 focus:ring-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700 dark:focus:ring-gray-700",
                  isSubmitting ? " cursor-not-allowed" : " cursor-pointer",
                  isDesktop ? "w-full" : "w-40 min-w-[150px] mt-2"
                )}
                type="submit"
              >
                <div className="mx-1">
                  {isSubmitting ? (
                    <div className="flex items-center justify-center">
                      <p>Cargando</p>
                      <LoadingDots className="bg-white" />
                    </div>
                  ) : (
                    <p> Cerrar sesión</p>
                  )}
                </div>
              </button>
            </form>
          </footer>
        </>
      ) : (
        <>
          <header className={clsx({ "text-center": !isDesktop })}>
            <div className="flex flex-col gap-y-2">
              <h4 className={clsx("font-bold leading-none text-black dark:text-white",
                isDesktop ? "text-xl" : "text-3xl")}>
                Bienvenido, invitado
              </h4>
              <p className={clsx("text-default-500 dark:text-neutral-400",
                isDesktop ? "text-sm" : "text-lg")}>
                Gestiona tu carrito y pedidos
                <span aria-label="confeti" className="px-2" role="img">
                  🎉
                </span>
              </p>
            </div>
          </header>

          <footer className="flex gap-4">
            <Link className="w-full" href="/customer/login" onClick={onClose} aria-label="Ir a iniciar sesión">
              <button
                className={clsx(
                  "w-full rounded-full bg-blue-600 px-5 py-3 text-center text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300 dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-blue-800",
                  pathname === "/customer/login"
                    ? " cursor-not-allowed"
                    : " cursor-pointer"
                )}
                disabled={pathname === "/customer/login"}
                type="button"
              >
                Iniciar sesión
              </button>
            </Link>

            <Link className="w-full" href="/customer/register" onClick={onClose} aria-label="Ir a crear cuenta">
              <button
                className={clsx(
                  "w-full rounded-full bg-[#1e293b] px-5 py-3 text-sm font-medium text-white hover:bg-gray-900 focus:outline-none focus:ring-4 focus:ring-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700 dark:focus:ring-gray-700",
                  pathname === "/customer/register"
                    ? " cursor-not-allowed"
                    : " cursor-pointer"
                )}
                disabled={pathname === "/customer/register"}
                type="button"
              >
                Registrarse
              </button>
            </Link>
          </footer>
        </>
      )}
    </div>
  );

  if (isDesktop) {
    return (
      <Popover
        backdrop="opaque"
        isOpen={isOpen}
        onOpenChange={handleOpenChange}
        defaultOpen={false}
        color="default"
        placement="bottom-end"
      >
        <PopoverTrigger>
          <button
            type="button"
            aria-label="Abrir cuenta"
            className={clsx(className, "cursor-pointer bg-transparent")}
          >
            {children ? children : <OpenAuth />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="min-w-[300px] px-4" aria-label={accountLinksEnabled ? "Tu cuenta" : undefined}>
          {innerContent(() => handleOpenChange(false))}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Abrir cuenta"
        className={clsx(className, "cursor-pointer bg-transparent")}
        onClick={handleOpen}
      >
        {children ? children : <OpenAuth />}
      </button>

      <Drawer
        backdrop="transparent"
        hideCloseButton
        isOpen={isOpen}
        radius="none"
        onOpenChange={handleOpenChange}
        classNames={{
          base: "z-50",
          backdrop: "z-40",
          wrapper: "top-[68px] bottom-[64px]",
        }}
      >
        <DrawerContent className="z-50 h-[calc(var(--visual-viewport-height)-132px)] max-h-[calc(var(--visual-viewport-height)-132px)]">
          {(onClose) => (
            <>
              <DrawerHeader className="flex flex-col gap-1 border-b border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <p className="text-xl font-semibold">Cuenta</p>
                </div>
              </DrawerHeader>

              <DrawerBody className="flex flex-col justify-center py-0">
                {innerContent(onClose)}
              </DrawerBody>

              <DrawerFooter className="flex flex-col gap-1" />
            </>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
