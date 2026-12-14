"use client";

import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { useAddProduct } from "@utils/hooks/useAddToCart";
import LoadingDots from "@components/common/icons/LoadingDots";
import { getVariantInfo } from "@utils/hooks/useVariantInfo";
import { safeParse } from "@utils/helper";

const subscribeToHydration = () => () => {};
const browserHasHandlers = () => true;
const serverHasHandlers = () => false;

function SubmitButton({
  selectedVariantId,
  pending,
  type,
  isSaleable,
  panelPreview = false,
}: {
  selectedVariantId: boolean;
  pending: boolean;
  type: string;
  isSaleable: boolean;
  panelPreview?: boolean;
}) {
  const buttonClasses =
    "sf-branded-action relative flex h-fit w-full items-center justify-center rounded-full bg-neutral-900 px-5 py-4 text-sm font-semibold tracking-wide text-white transition hover:bg-neutral-800 lg:w-auto lg:min-w-[11.75rem]";
  const disabledClasses = "cursor-wait opacity-60";
  const hydrated = useSyncExternalStore(subscribeToHydration, browserHasHandlers, serverHasHandlers);
  const unavailable = (!panelPreview && !hydrated) || pending;
  const needsVariant = !selectedVariantId && type === "configurable";
  const addLabel = "Agregar al carrito";
  const soldOutLabel = "Agotado";
  const soldOut = (
    <button
      aria-disabled
      aria-label={soldOutLabel}
      type="button"
      disabled
      hidden={panelPreview && isSaleable}
      data-panel-stock-state={panelPreview ? "sold-out" : undefined}
      className={clsx(buttonClasses, "opacity-60 !cursor-not-allowed")}
    >
      {soldOutLabel}
    </button>
  );
  if (!panelPreview && !isSaleable) return soldOut;

  return (
    <>
      {panelPreview && soldOut}
      <button
        aria-disabled={unavailable || needsVariant}
        disabled={unavailable || needsVariant}
        aria-label={needsVariant ? "Selecciona una opción" : addLabel}
        type={panelPreview || needsVariant ? "button" : "submit"}
        hidden={panelPreview && !isSaleable}
        data-panel-stock-state={panelPreview ? "available" : undefined}
        className={clsx(buttonClasses, {
          "hover:opacity-90": !needsVariant,
          "opacity-60 !cursor-not-allowed": needsVariant,
          [disabledClasses]: unavailable && !needsVariant,
        })}
      >
        {!needsVariant && (
          <div className="absolute left-0 ml-4">
            {pending ? <LoadingDots className="sf-branded-loading mb-3 bg-white" /> : ""}
          </div>
        )}
        {addLabel}
      </button>
    </>
  );
}

function WhatsAppButton({
  href,
  label,
  primary = false,
}: {
  href?: string | null;
  label: string;
  primary?: boolean;
}) {
  if (!href) {
    return null;
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={clsx(
        "inline-flex h-fit w-full items-center justify-center rounded-full px-6 py-4 text-sm font-semibold transition lg:w-auto",
        primary
          ? "sf-branded-action border border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-800 lg:min-w-[13rem]"
          : "border border-neutral-900 bg-white text-neutral-900 hover:bg-neutral-900 hover:text-white lg:min-w-[9.75rem]",
      )}
    >
      {label}
    </a>
  );
}

export function AddToCart({
  productSwatchReview,
  index,
  productId,
  userInteracted,
  whatsappUrl,
  whatsappLabel,
  isSaleable = true,
  allowsCheckout = true,
  showSoldOutWhatsappCta = false,
  panelPreview = false,
  soldOutWhatsappUrl,
  soldOutWhatsappLabel,
  soldOutHelperText,
}: {
  productSwatchReview: any;
  productId: string;
  index: Record<string, Record<string, number>>;
  userInteracted: boolean;
  whatsappUrl?: string | null;
  whatsappLabel?: string | null;
  isSaleable?: boolean;
  allowsCheckout?: boolean;
  showSoldOutWhatsappCta?: boolean;
  panelPreview?: boolean;
  soldOutWhatsappUrl?: string | null;
  soldOutWhatsappLabel?: string | null;
  soldOutHelperText?: string;
}) {
  const { onAddToCart, isCartLoading } = useAddProduct();
  const { handleSubmit, setValue, control, register } = useForm({
    defaultValues: {
      quantity: 1,
      isBuyNow: false,
    },
  });

  const quantity = useWatch({
    control,
    name: "quantity",
  });

  const increment = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setValue("quantity", Number(quantity) + 1);
  };

  const decrement = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setValue("quantity", Math.max(1, Number(quantity) - 1));
  };

  const searchParams = useSearchParams();
  const type = productSwatchReview?.type;

  const superAttributes = productSwatchReview?.superAttributeOptions
    ? safeParse(productSwatchReview.superAttributeOptions)
    : productSwatchReview?.superAttributes || [];

  const isConfigurable = superAttributes.length > 0;

  const { productid: selectedVariantId, Instock: checkStock } = getVariantInfo(
    isConfigurable,
    searchParams.toString(),
    superAttributes,
    JSON.stringify(index),
  );
  const buttonStatus = !!selectedVariantId;

  const actionWithVariant = async (data: any) => {
    const pid =
      type === "configurable"
        ? String(selectedVariantId)
        : (String(productId).split("/").pop() ?? "");
    onAddToCart({
      productId: pid,
      quantity: data.quantity,
    });
  };

  return (
    <>
      {!checkStock && type === "configurable" && userInteracted && (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-700">
          No hay stock disponible para esta combinación.
        </div>
      )}
      <form
        className={clsx(
          "flex flex-col gap-4",
          !showSoldOutWhatsappCta && allowsCheckout && "lg:flex-row lg:items-center lg:gap-5",
        )}
        onSubmit={handleSubmit(actionWithVariant)}
      >
        {!showSoldOutWhatsappCta && (isSaleable || panelPreview) && allowsCheckout ? (
          <div className="flex items-center justify-start lg:flex-none" hidden={!isSaleable} data-panel-stock-state={panelPreview ? "available" : undefined}>
            <div className="flex items-center rounded-full border border-neutral-900">
              <div
                aria-label="Disminuir cantidad"
                role="button"
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-l-full text-neutral-700 transition-colors hover:text-black"
                onClick={decrement}
              >
                <MinusIcon className="h-4 w-4" />
              </div>

              <input
                type="hidden"
                {...register("quantity", { valueAsNumber: true })}
              />

              <div className="flex h-12 min-w-[3rem] items-center justify-center px-4 font-medium text-neutral-900">
                {quantity}
              </div>

              <div
                aria-label="Aumentar cantidad"
                role="button"
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-r-full text-neutral-700 transition-colors hover:text-black"
                onClick={increment}
              >
                <PlusIcon className="h-4 w-4" />
              </div>
            </div>
          </div>
        ) : null}

        <div
          className={clsx(
            "flex w-full flex-col gap-3",
            !showSoldOutWhatsappCta && allowsCheckout && "lg:flex-1 lg:flex-row lg:items-center lg:gap-3",
          )}
        >
          {showSoldOutWhatsappCta ? (
            <>
              <WhatsAppButton
                href={soldOutWhatsappUrl}
                label={soldOutWhatsappLabel ?? "Consultar por WhatsApp"}
                primary
              />
              {soldOutHelperText ? (
                <p className="max-w-xl text-sm leading-6 text-neutral-600">
                  {soldOutHelperText}
                </p>
              ) : null}
            </>
          ) : allowsCheckout ? (
            <SubmitButton
              pending={isCartLoading}
              selectedVariantId={buttonStatus}
              type={type || ""}
              isSaleable={isSaleable}
              panelPreview={panelPreview}
            />
          ) : (
            <>
              <WhatsAppButton href={whatsappUrl} label={whatsappLabel ?? "Pedir por WhatsApp"} primary />
              <p className="max-w-xl text-sm leading-6 text-neutral-600">
                {whatsappUrl
                  ? "Esta tienda recibe pedidos directamente por WhatsApp."
                  : "Las compras en línea no están disponibles en esta tienda."}
              </p>
            </>
          )}

          {!showSoldOutWhatsappCta && allowsCheckout && whatsappUrl ? (
            <WhatsAppButton href={whatsappUrl} label={whatsappLabel ?? "WhatsApp"} />
          ) : null}
        </div>
      </form>
    </>
  );
}
