"use client";

import { Controller, FieldValues, useForm } from "react-hook-form";
import { cn, Radio, RadioGroup } from "@heroui/react";
import { useEffect } from "react";
import { useCustomToast } from "@utils/hooks/useToast";
import { useCheckout } from "@utils/hooks/useCheckout";
import { ProceedToCheckout } from "../ProceedToCheckout";
import { CustomRadioProps } from "@components/checkout/type";
import { canReviewClassicPayment } from "@/utils/checkout-gateway";
import { updateCheckoutStep } from "@/utils/checkout-step";
import { WHATSAPP_ORDER_METHOD } from "@/utils/whatsapp-order";

export default function PaymentMethod({
  selectedPayment,
  methods,
  isOpen,
  setIsOpen
}: {
  selectedPayment?: string;
  methods: any;
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
}) {
  const { showToast } = useCustomToast();
  const { isPaymentLoading, saveCheckoutPayment } = useCheckout();

  const { handleSubmit, control, reset, formState: { isSubmitting } } = useForm({
    mode: "onSubmit",
    defaultValues: {
      method: selectedPayment ?? "",
    },
  });
  const selectedMethodLabelPrior = methods?.find(
    (method: any) => method?.method === selectedPayment
  )?.title;


  useEffect(() => {
    reset({ method: selectedPayment ?? "" });
  }, [selectedPayment, reset]);

  const onSubmit = async (data: FieldValues) => {
    if (isPaymentLoading) return;
    if (!data?.method) {
      showToast("Selecciona el método de pago", "warning");
      return;
    }

    const selectedMethod = methods?.find(
      (method: any) => method?.method === data.method
    );

    if (!selectedMethod || selectedMethod.disabled) {
      showToast(
        selectedMethod?.helperMessage ||
          "Este método de pago no está disponible en este momento.",
        "warning"
      );
      return;
    }

    try {
      if (data.method === WHATSAPP_ORDER_METHOD) {
        updateCheckoutStep("review", "replace", true);
        setIsOpen(false);
        return;
      }
      const response = await saveCheckoutPayment(data.method);
      if (canReviewClassicPayment(data.method)
        && response?.data?.createCheckoutPaymentMethod?.checkoutPaymentMethod?.success === true) {
        setIsOpen(false);
      }
    } catch {
      showToast("No se pudo guardar el método de pago. Intenta de nuevo.");
    }
  };
  return (
    <>
      {selectedPayment && !isOpen && (
        <>
        <div className="mt-4  justify-between hidden sm:flex ">
          <div className="flex">
            <p className="w-auto text-base font-normal text-sf-muted sm:w-[192px]">
              Método de pago
            </p>
            <p className="text-base font-normal">
              {selectedMethodLabelPrior as string}
            </p>
          </div>

          <button
            onClick={() => {
              setIsOpen(true);
            }}
            className="cursor-pointer text-base font-normal text-sf-muted underline hover:text-sf-link-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
         >
            Cambiar
          </button>
        </div>
        <div className="mt-4 flex sm:hidden justify-between relative">
          <div className="flex justify-between justify-between  flex-1 wrap">
            <p className="w-auto text-base font-normal text-sf-muted sm:w-[192px]">
              Método de pago
            </p>
            <p className="text-base font-normal">
              {selectedMethodLabelPrior as string}
            </p>
          </div>

          <button
            onClick={() => {
              setIsOpen(true);
            }}
            className="cursor-pointer absolute right-0 text-base font-normal text-sf-muted underline hover:text-sf-link-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
          style={{ top: "-36px" }}
         >
            Cambiar
          </button>
        </div>
        </>
      )}

      {isOpen && (
        <div className="mt-6">
          <form onSubmit={handleSubmit(onSubmit)}>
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
                  {methods?.map((method: any) => (
                    <CustomRadio
                      key={method?.method}
                      className="my-1 border border-solid border-sf-control-border bg-sf-surface"
                      description={method?.helperMessage || method?.description}
                      isDisabled={Boolean(method?.disabled)}
                      value={method?.method}
                    >
                      <span
                        className={
                          method?.disabled
                            ? "text-sf-placeholder"
                            : "text-sf-muted"
                        }
                      >
                        {method?.title}
                      </span>
                    </CustomRadio>
                  ))}
                </RadioGroup>
              )}
            />

            <div className="my-6 justify-self-end">
                <ProceedToCheckout
                buttonName="Continuar"
                pending={isPaymentLoading || isSubmitting}
              />
            </div>
          </form>
        </div>
      )}
    </>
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
          "data-[selected=true]:border-sf-selected-border data-[selected=true]:bg-sf-selected-bg data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-60"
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
