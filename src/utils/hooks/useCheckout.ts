import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCustomToast } from "./useToast";
import { isObject } from "../type-guards";
import { fetchHandler } from "../fetch-handler";
import { getCartToken, getCookie } from "@utils/getCartToken";
import { setCookie } from "@utils/helper";
import { useGuestCartToken } from './useGuestCartToken';
import { useDispatch } from "react-redux";
import { clearCart } from "@/store/slices/cart-slice";
import { ORDER_ID, IS_GUEST } from "@/utils/constants";
import { isCheckoutAddressSaveSuccessful } from "@/utils/checkout-address-location";
import { useRef } from "react";
import { createCheckoutSubmissionGuard } from "@/utils/checkout-submit";
import { updateCheckoutStep } from "@/utils/checkout-step";
import { isWhatsAppOrderId, WHATSAPP_RECEIPT_PATH } from "@/utils/whatsapp-order";
import { transferReceipt } from "@/utils/checkout-transfer";

export interface InputDataTypes {
  input: {
    productId: number;
    quantity: number;
    isBuyNow: boolean;
  };
}

interface saveShippingMethodsTypes {
  token: string;
  shippingMethod: string;
}

interface savePaymentMethodsTypes {
  token: string;
  paymentMethod: string;
}

const getSafePaymentGatewayUrl = (value: unknown): string | null => {
  if (typeof value !== "string") return null;

  const candidate = value.trim();
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return null;

    return parsed.toString();
  } catch {
    return null;
  }
};


export const useCheckout = () => {
  const router = useRouter();
  const { resetGuestToken } = useGuestCartToken();
  const { showToast } = useCustomToast();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const submitOnce = useRef(createCheckoutSubmissionGuard()).current;



  const { mutateAsync: saveAddressToCheckout, isPending: isLoadingToSave } =
    useMutation({
      mutationFn: ({ token, ...data }: any) =>
        fetchHandler({
          url: "checkout/saveCheckoutAddresses",
          method: "POST",
          contentType: true,
          body: data,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }),

      onSuccess: (response) => {
        const responseData =
          response?.data?.createCheckoutAddress?.checkoutAddress;

        if (isCheckoutAddressSaveSuccessful(response)) {
          showToast(responseData?.message as string, "success");
          queryClient.invalidateQueries({ queryKey: ["cart-detail"] });
          queryClient.invalidateQueries({ queryKey: ["address"] });
          updateCheckoutStep("shipping", "replace");
        } else {
          showToast(response?.error?.message || "No pudimos guardar la dirección. Revisa los datos e inténtalo nuevamente.", "warning");
        }
      },

      onError: (error) => {
        showToast(error?.message, "danger");
      },
    });

  const saveCheckoutAddress = async (input: any) => {
    const token = getCartToken();
    return await submitOnce("address", () => saveAddressToCheckout({
      token: token || "",
      ...input,
    }));
  };

  // ---Get Shipping Rates from checkout

  const {
    mutateAsync: getShippingRates,
    isPending: isLoadingToGetShippingMethods,
    isSuccess
  } = useMutation({
    mutationFn: async ({ token }: { token: string }) => {
      return fetchHandler({
        url: "checkout/shippingMethods",
        method: "POST",
        contentType: true,
        body: {},
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
    },
    onError: (error) => {
      showToast(error?.message || "Something went wrong", "danger");
    },
  });

  const handleGetShippingRates = async () => {
    if (isLoadingToGetShippingMethods || isSuccess) return;

    try {
      const token = getCartToken() || "";

      const response = await getShippingRates({ token });
      if (Array.isArray(response?.data)) {
        showToast("Shipping rates loaded", "success");
      } else {
        showToast("No shipping rates found", "warning");
      }

      return response;
    } catch (error: any) {
      showToast(error?.message || "Something went wrong", "danger");
      throw error;
    }
  };

  // --------Save Shipping Methods to checkout --------//
  const { mutateAsync: saveShipping, isPending: isSaving } = useMutation({
    mutationFn: ({ token, ...data }: saveShippingMethodsTypes) =>
      fetchHandler({
        url: "checkout/saveShipping",
        method: "POST",
        contentType: true,
        body: data,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }),
    onSuccess: (response) => {
      const responseData = response?.data?.createCheckoutShippingMethod?.checkoutShippingMethod;

      if (isObject(responseData)) {
        showToast(responseData?.message as string, "success");
        queryClient.invalidateQueries({ queryKey: ["cart-detail"] });
        updateCheckoutStep("payment", "replace");
      } else {
        showToast(response?.error?.message as string, "warning");
      }
    },
    onError: (error) => {
      showToast(error?.message as string, "danger");
    },
  });

  const saveCheckoutShipping = async (input: any) => {
    const token = getCartToken();
    return await submitOnce("shipping", () => saveShipping({
      token: token || "",
      shippingMethod: input
    }));
  };

  // ---Get Payment Methods from checkout

  // --------Save Payment Methods to checkout --------//
  const { mutateAsync: savePayment, isPending: isPaymentLoading } = useMutation(
    {
      mutationFn: ({ token, ...data }: savePaymentMethodsTypes) =>
        fetchHandler({
          url: "checkout/savePayment",
          method: "POST",
          contentType: true,
          body: data,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }),
      onSuccess: (response) => {
        const responseData = response?.data?.createCheckoutPaymentMethod?.checkoutPaymentMethod;
        const paymentGatewayUrl = getSafePaymentGatewayUrl(responseData?.paymentGatewayUrl);

        if (isObject(responseData)) {
          showToast(responseData?.message as string, "success");
          queryClient.invalidateQueries({ queryKey: ["cart-detail"] });

          if (paymentGatewayUrl) {
            window.location.assign(paymentGatewayUrl);
            return;
          }

          if (typeof responseData?.paymentGatewayUrl === "string" && responseData?.paymentGatewayUrl.trim() !== "") {
            showToast("La URL de pago recibida no es segura.", "warning");
          }

          updateCheckoutStep("review", "replace", false);
        } else {
          showToast(response?.error?.message as string, "warning");
        }
      },
      onError: (error) => {
        showToast(error?.message as string, "danger");
      },
    }
  );

  const saveCheckoutPayment = async (input: any) => {
    const token = getCartToken();
    return await submitOnce("payment", () => savePayment({
      token: token || "",
      paymentMethod: input
    }));
  };

  // -------Finally Place Order---------------//
  const { mutateAsync: placeOrder, isPending: isPlaceOrder } = useMutation({
    mutationFn: ({ token, ...data }: any) =>
      fetchHandler({
        url: "checkout/placeOrder",
        method: "POST",
        contentType: true,
        body: data,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }),
    onSuccess: (response) => {
      const whatsappOrderId = response?.whatsappOrder?.id;
      if (isWhatsAppOrderId(whatsappOrderId)) {
        dispatch(clearCart());
        router.replace(`${WHATSAPP_RECEIPT_PATH}/${whatsappOrderId}`);
        return;
      }
      const responseData = response?.data?.createCheckoutOrder?.checkoutOrder;

      if (isObject(responseData)) {
        showToast("Pedido realizado correctamente.", "success");
        setCookie(ORDER_ID, responseData?.orderId as string);
        transferReceipt.save(responseData.orderId, responseData.transferInstructions);
        dispatch(clearCart())
        router.replace("/success");
      }
      else {
        showToast(response?.message || response?.error?.message, "warning");
      }
    },
    onError: (error) => {
      showToast(error?.message as string, "danger");
    },
  });

  const SavePlaceOrder = async (whatsappCartId?: number) => {
    const token = getCartToken();
    return await submitOnce("order", async () => {
      const response = await placeOrder({
        token: token || "",
        ...(whatsappCartId !== undefined ? { whatsappCartId } : {}),
      });

      const isGuest = getCookie(IS_GUEST);
      if (isGuest === "true" && (whatsappCartId === undefined || isWhatsAppOrderId(response?.whatsappOrder?.id))) {
        await resetGuestToken();
      }
      return response;
    });
  };

  return {
    isLoadingToSave,
    saveCheckoutAddress,
    isSaving,
    saveCheckoutShipping,
    isPaymentLoading,
    saveCheckoutPayment,
    SavePlaceOrder,
    isPlaceOrder,
    handleGetShippingRates,
    isLoadingToGetShippingMethods,
  };
};
