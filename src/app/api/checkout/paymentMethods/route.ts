import { GET_CHECKOUT_PAYMENT_METHODS } from "@/graphql";
import { storefrontUnavailableResponse } from "@/utils/server/storefront-unavailable";
import { CheckoutPaymentMethodsOperation } from "@/types/checkout/type";
import { bagistoFetch } from "@/utils/bagisto";
import { isBagistoError } from "@/utils/type-guards";
import { getAuthToken } from "@/utils/helper";
import { admitsClassicPayment } from "@/utils/server/checkout-gateway-admission";

export async function POST(req: Request) {
  try {
    const guestToken = getAuthToken(req);

    const response = await bagistoFetch<CheckoutPaymentMethodsOperation>({
      query: GET_CHECKOUT_PAYMENT_METHODS,
      variables: { token: "" } as any,
      cache: "no-store",
      guestToken,
    });

    const methods = response.body?.data?.collectionPaymentMethods;
    return Response.json({
      data: Array.isArray(methods) ? methods.filter((entry) => admitsClassicPayment(entry?.method, req.headers)) : methods,
    }, { headers: { "Cache-Control": "private, no-store" } });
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
        message: "Network error",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
