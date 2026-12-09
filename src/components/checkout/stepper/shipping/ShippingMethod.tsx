"use client";

import { FieldValues, useForm, Controller } from "react-hook-form";
import { cn, Radio, RadioGroup } from "@heroui/react";
import { useState } from "react";
import { useStorefrontCurrency, useStorefrontMoneyLocale } from "@/providers/StorefrontCurrencyProvider";
import { formatStorefrontPrice } from "@/utils/storefront-money";
import { shippingMethodLabel } from "@/utils/checkout-shipping";
import { ProceedToCheckout } from "../ProceedToCheckout";
import { useCustomToast } from "@utils/hooks/useToast";
import { useCheckout } from "@utils/hooks/useCheckout";
import { CustomRadioProps, ShippingMethodType } from "@components/checkout/type";


export default function ShippingMethod({
  shippingMethod,
  selectedShippingRate,
}: {
  shippingMethod?: ShippingMethodType[];
  selectedShippingRate?: any;
  methodDesc?: string;
}) {
  const { isSaving, saveCheckoutShipping } = useCheckout();
  const currency = useStorefrontCurrency();
  const moneyLocale = useStorefrontMoneyLocale();
  const shippingPrice = (amount?: string | number) =>
    amount == null ? "" : Number(amount) === 0 ? "Gratis" : formatStorefrontPrice(String(amount), currency, moneyLocale);
  const { showToast } = useCustomToast();
  const [isOpen, setIsOpen] = useState(true);
  const { control, handleSubmit, formState: { isSubmitting } } = useForm({
    mode: "onSubmit",
    defaultValues: {
      method: selectedShippingRate ?? "",
    },
  });
  const selected = shippingMethod?.find((method) => method.method === selectedShippingRate);
  const selectedSummary = [shippingMethodLabel(selected?.label), shippingPrice(selected?.price)].filter(Boolean).join(" · ");

  const onSubmit = async (data: FieldValues) => {
    if (isSaving) return;
    if (!data?.method) {
      showToast("Selecciona el método de envío", "warning");
      return;
    }
    try {
      await saveCheckoutShipping(data?.method);
    } catch {
      showToast("No se pudo guardar el método de envío. Intenta de nuevo.");
    }
  };


  return (
    <div>
      {(selectedShippingRate) ? (
        isOpen ? (
          <>
             <div className="mt-4  justify-between hidden sm:flex">
            <div className="flex">
              <p className="w-auto text-base font-normal text-sf-muted sm:w-[192px]">
                Método de envío
              </p>
              <p className="text-base font-normal">{selectedSummary}</p>
            </div>
          <div className="flex">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="cursor-pointer text-base font-normal text-sf-muted underline hover:text-sf-link-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
            >
              Cambiar
            </button>
            </div>
          </div>

            <div className="mt-4 block sm:hidden flex flex-col justify-between sm:flex-row relative  ">
            <div className="flex justify-between  flex-1 wrap">
              <p className="w-auto text-base font-normal text-sf-muted sm:w-[192px]">
                Método de envío
              </p>
              <p className="text-base font-normal">{selectedSummary}</p>
            </div>

            <button
              onClick={() => setIsOpen(!isOpen)}
              className="cursor-pointer absolute right-0  text-base font-normal text-sf-muted underline hover:text-sf-link-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
              style={{ top: "-36px" }}
            >
              Cambiar
            </button>
          </div>
          </>
        
        ) : (
          <form className="mt-6" onSubmit={handleSubmit(onSubmit)}>
            <div className="flex flex-col gap-5">
              {Array.isArray(shippingMethod) && (
                <Controller
                  control={control}
                  name="method"
                  render={({ field }) => (
                    <RadioGroup
                      {...field}
                      label=""
                      value={field.value || null}
                      onValueChange={field.onChange}
                    >
                      {shippingMethod.map((method: any) => (
                        <CustomRadio
                          key={method?.code}
                          className="inset-0 my-1 border border-solid border-sf-control-border"
                          description={shippingPrice(method.price)}
                            value={method?.method}
                        >
                          <span className="text-sf-muted">
                            {shippingMethodLabel(method.label)}
                          </span>
                        </CustomRadio>
                      ))}
                    </RadioGroup>
                  )}
                />
              )}
            </div>

            <div className="my-6 justify-self-end">
              <ProceedToCheckout buttonName="Siguiente" pending={isSaving || isSubmitting} />
            </div>
          </form>
        )
      ) : (
        <form className="mt-6" onSubmit={handleSubmit(onSubmit)}>
          <div className="flex flex-col gap-5">
            {Array.isArray(shippingMethod) && (
              <Controller
                control={control}
                name="method"
                render={({ field }) => {
                  return (
                    <RadioGroup
                      {...field}
                      label=""
                      value={field.value || null}
                      onValueChange={(value) => {
                        field.onChange(value);
                      }}
                    >
                      {shippingMethod.map((method: any) => (
                        <CustomRadio
                          key={method?.code}
                          className="inset-0 my-1 border border-solid border-sf-control-border"
                          description={shippingPrice(method.price)}
                            value={method?.method}
                        >
                          <span className="text-sf-muted">
                            {shippingMethodLabel(method.label)}
                          </span>
                        </CustomRadio>
                      ))}
                    </RadioGroup>
                  )
                }}
              />
            )}
          </div>

          <div className="my-6 justify-self-end">
            <ProceedToCheckout buttonName="Siguiente" pending={isSaving || isSubmitting} />
          </div>
        </form>
      )}
    </div>
  );
}

const CustomRadio = (props: CustomRadioProps) => {
  const { children, ...otherProps } = props;

  return (
    <Radio
      {...otherProps}
      classNames={{
        base: cn(
          "inline-flex m-0 bg-sf-surface data-[hover=true]:bg-sf-subtle items-center",
          "flex-row items-baseline max-w-full cursor-pointer rounded-lg gap-4 p-4 border-2 border-transparent",
          "data-[selected=true]:border-sf-selected-border data-[selected=true]:bg-sf-selected-bg"
        ),
        hiddenInput: "peer absolute h-0 w-0 opacity-0",
        wrapper: "border-sf-control-border group-data-[selected=true]:border-sf-selected-border group-data-[hover-unselected=true]:bg-sf-subtle group-data-[focus-visible=true]:ring-sf-focus group-data-[focus-visible=true]:ring-offset-sf-surface",
        control: "bg-sf-selected-border",
        label: "text-sf-muted",
        description: "text-sf-muted",
      }}
    >
      {children}
    </Radio>
  );
};
