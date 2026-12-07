import { GET_CHECKOUT_PAYMENT_METHODS } from "@/graphql";
import { CHECKOUT_WHATSAPP_AVAILABILITY } from "@/graphql/checkout/whatsapp-order";
import { storefrontErrorMessage } from "@/utils/storefront-error-message";
import { storefrontUnavailableResponse } from "@/utils/server/storefront-unavailable";
import { CheckoutPaymentMethodsOperation } from "@/types/checkout/type";
import { bagistoFetch } from "@/utils/bagisto";
import { isBagistoError } from "@/utils/type-guards";
import { getAuthToken } from "@/utils/helper";
import { admitsClassicPayment } from "@/utils/server/checkout-gateway-admission";
import { WHATSAPP_ORDER_METHOD, WHATSAPP_ORDER_TITLE } from "@/utils/whatsapp-order";

export async function POST(req: Request) {
  try {
    const guestToken = getAuthToken(req);

    const response = await bagistoFetch<CheckoutPaymentMethodsOperation>({
      query: GET_CHECKOUT_PAYMENT_METHODS,
      variables: { token: "" } as any,
      cache: "no-store",
      guestToken,
    });

    const returnedMethods = response.body.data?.collectionPaymentMethods;
    if (Array.isArray(returnedMethods)) {
      const methods = returnedMethods.filter((entry) => admitsClassicPayment(entry?.method, req.headers));
      const availability = await bagistoFetch<{ data?: { storefrontWhatsAppOrderAvailable?: boolean } }>({
        query: CHECKOUT_WHATSAPP_AVAILABILITY,
        cache: "no-store",
        guestToken,
      }).catch(() => null);
      if (availability?.body.data?.storefrontWhatsAppOrderAvailable === true
        && !methods.some((entry) => entry.method === WHATSAPP_ORDER_METHOD)) {
        return Response.json({
          data: [...methods, {
            id: WHATSAPP_ORDER_METHOD, method: WHATSAPP_ORDER_METHOD, title: WHATSAPP_ORDER_TITLE,
            description: "Coordina el pago y la entrega con la tienda.", isAllowed: true,
          }],
        }, { headers: { "Cache-Control": "private, no-store" } });
      }
      return Response.json({ data: methods }, { headers: { "Cache-Control": "private, no-store" } });
    }

    return Response.json({ data: returnedMethods }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const unavailable = storefrontUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (isBagistoError(error)) {
      return Response.json(
        {
          data: { collectionPaymentMethods: null },
          error: error.cause ?? error,
        },
        { status: 200 }
      );
    }

    return Response.json(
      {
        message: storefrontErrorMessage(error),
        error: storefrontErrorMessage(error),
      },
      { status: 500 }
    );
  }
}
