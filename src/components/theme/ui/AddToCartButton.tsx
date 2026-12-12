"use client";

import ShoppingCartIcon from "@components/common/icons/ShoppingCartIcon";
import clsx from "clsx";
import Link from "@/components/common/StorefrontLink";
import { useAddProduct } from "@utils/hooks/useAddToCart";
import { useAppSelector } from "@/store/hooks";
import LoadingDots from "@components/common/icons/LoadingDots";
import { useCustomToast } from "@utils/hooks/useToast";

export default function AddToCartButton({
  productType,
  productUrlKey,
  productId,
  productName,
  isSaleable
}: {
  productType?: string;
  productId: string;
  productUrlKey: string;
  productName: string;
  isSaleable?: boolean | string | null;
}) {
  const isSaleableValue =
    isSaleable === true || isSaleable === "1" || isSaleable === "true";
  const { isCartLoading, onAddToCart } = useAddProduct();
  const { showToast } = useCustomToast();
  const { user } = useAppSelector((state) => state.user);
  const session = { user };

  const handleAddToCart = () => {
    if (!isSaleableValue) {
      showToast("Este producto está agotado", "warning");
      return;
    }

    onAddToCart({
      productId: productId.split("/").pop() || "",
      quantity: 1,
      token: session?.user?.token ?? undefined,
    });
  };

  const buttonClasses =
    " flex w-full cursor-pointer items-center  justify-center px-4 rounded-full min-h-8  tracking-wide ";
  const disabledClasses = "cursor-wait opacity-60 hover:opacity-60";

  return productType !== "simple" ? (
    <Link
      aria-disabled="true"
      aria-label={productName ? `Ver opciones de compra de ${productName}` : "Ver opciones de compra"}
      rel="prefetch"
      prefetch={true}
      className={clsx(buttonClasses, {
        "hover:opacity-90": true,
      })}
      href={`/product/${productUrlKey}`}
      type="submit"
    >
      <ShoppingCartIcon className="size-6 -rotate-6 stroke-black stroke-[1.5]" />
    </Link>
  ) : (
    <button
      aria-disabled={isCartLoading || !isSaleableValue}
      aria-label={productName ? `Agregar ${productName} al carrito` : "Agregar al carrito"}
      className={clsx(buttonClasses, {
        "hover:opacity-90": isSaleableValue,
        [disabledClasses]: isCartLoading || !isSaleableValue,
      })}
      type="button"
      onClick={handleAddToCart}
    >
      {isCartLoading ? (
        <LoadingDots className="bg-black" />
      ) : (
        <ShoppingCartIcon className="size-6 -rotate-6 stroke-black stroke-[1.5]" />
      )}
    </button>
  );
}
