"use client";

import { shippingMethodLabel } from "@/utils/checkout-shipping";
import { useForm } from "react-hook-form";
import {
  AddressDataTypes,
} from "@/types/types";
import { isObject } from "@/utils/type-guards";
import { useCheckout } from "@utils/hooks/useCheckout";
import { ProceedToCheckout } from "../ProceedToCheckout";
import { isWhatsAppOrderId } from "@/utils/whatsapp-order";
export default function OrderReview({
  selectedPaymentTitle,
  whatsappCartId,
  shippingAddress,
  billingAddress,
  selectedShipping : _selectedShipping,
  selectedShippingRateTitle,
}: {
  selectedPaymentTitle?: string;
  whatsappCartId?: number;
  shippingAddress?: AddressDataTypes;
  billingAddress?: AddressDataTypes;
  selectedShipping?: string;
  selectedShippingRateTitle?: string;
}) {
  const { isPlaceOrder, SavePlaceOrder } = useCheckout();
  const { handleSubmit, formState: { isSubmitting } } = useForm();
  const isWhatsAppOrder = whatsappCartId !== undefined;
  const canSubmit = !isWhatsAppOrder || isWhatsAppOrderId(whatsappCartId);
  const onSubmit = async () => {
    if (isPlaceOrder || !canSubmit) return;
    return await SavePlaceOrder(whatsappCartId);
  };

  return (
    <div className="mt-4 flex-col mb-20 sm:mb-0">
      <div className="relative">
        {isObject(shippingAddress) && (
          <table className="w-full text-left text-sm text-sf-muted">
            <tbody>
              <tr className="">
                <td className="py-4">Contacto</td>
                <th
                  className="break-all px-6 py-4 font-medium text-sf-content"
                  scope="row"
                >
                  {shippingAddress?.email}
                </th>
              </tr>
              <tr className="">
                <td className="py-4">Facturación</td>
                <th
                  className="break-all px-6 py-4 font-medium text-sf-content"
                  scope="row"
                >
                  {billingAddress?.firstName}, {billingAddress?.lastName},{" "}
                  {billingAddress?.address}, {billingAddress?.city},{" "}
                  {billingAddress?.state}, {billingAddress?.postcode},{" "}
                  {billingAddress?.country}
                </th>
              </tr>
              <tr className="">
                <td className="py-4">Envío</td>
                <th
                  className="break-all px-6 py-4 font-medium text-sf-content"
                  scope="row"
                >
                  {shippingAddress?.firstName}, {shippingAddress?.lastName},{" "}
                  {shippingAddress?.address}, {shippingAddress?.city},{" "}
                  {shippingAddress?.state}, {shippingAddress?.postcode},{" "}
                  {shippingAddress?.country}
                </th>
              </tr>
              <tr className="">
                <td className="py-4">Método</td>
                <th
                  className="break-all px-6 py-4 font-medium text-sf-content"
                  scope="row"
                >
                  {shippingMethodLabel(selectedShippingRateTitle)}
                </th>
              </tr>
              <tr className="">
                <td className="py-4">Pago</td>
                <th
                  className="break-all px-6 py-4 font-medium text-sf-content"
                  scope="row"
                >
                  {selectedPaymentTitle}
                </th>
              </tr>
            </tbody>
          </table>
        )}
      </div>
      <div className="flex flex-col gap-6">
        {isWhatsAppOrder && (
          <p className="text-base text-sf-muted">
            Tu pedido quedará por confirmar. La tienda coordinará contigo el pago y la entrega.
          </p>
        )}
        {canSubmit && <form onSubmit={handleSubmit(onSubmit)}>
          <div className="justify-self-end">
            <ProceedToCheckout
              buttonName={isWhatsAppOrder ? "Crear pedido" : "Realizar pedido"}
              pending={isPlaceOrder || isSubmitting}
            />
          </div>
        </form>}
      </div>
    </div>
  );
}
