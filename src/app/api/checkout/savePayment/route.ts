import { NextResponse } from "next/server";
import { storefrontUnavailableResponse } from "@/utils/server/storefront-unavailable";
import { bagistoFetch } from "@/utils/bagisto";
import { CREATE_CHECKOUT_PAYMENT_METHODS } from "@/graphql";
import { getAuthToken } from "@/utils/helper";
import { checkoutGatewayPath, checkoutGatewayUrl } from "@/utils/checkout-gateway";
import { admitsClassicPayment } from "@/utils/server/checkout-gateway-admission";

const headers = { "Cache-Control": "private, no-store" };
const unavailableMethod = "No pudimos guardar el método de pago. Elige otro o vuelve a intentarlo.";
const unavailableGateway = "No pudimos abrir el pago. Tu carrito sigue disponible.";

type PaymentSelectionOperation = {
  variables: { paymentMethod: string; successUrl: string; failureUrl: string; cancelUrl: string };
  data: { createCheckoutPaymentMethod?: { checkoutPaymentMethod?: { success?: boolean; paymentGatewayUrl?: string } } };
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const paymentMethod = body?.paymentMethod;
  if (!admitsClassicPayment(paymentMethod, req.headers)) {
    return NextResponse.json({ error: unavailableMethod }, { status: 422, headers });
  }

  try {
    const guestToken = getAuthToken(req);

    const res = await bagistoFetch<PaymentSelectionOperation>({
      query: CREATE_CHECKOUT_PAYMENT_METHODS,
      variables: {
        paymentMethod,
        successUrl: "payment/success",
        failureUrl: "payment/failure",
        cancelUrl: "payment/cancel",
      },
      cache: "no-store",
      guestToken,
    });

    const result = res.body?.data?.createCheckoutPaymentMethod?.checkoutPaymentMethod;
    if (result?.success !== true) {
      return NextResponse.json({ error: unavailableMethod }, { status: 422, headers });
    }

    const paymentGatewayUrl = checkoutGatewayUrl(paymentMethod, result.paymentGatewayUrl);
    if (checkoutGatewayPath(paymentMethod) && !paymentGatewayUrl) {
      return NextResponse.json({ error: unavailableGateway }, { status: 422, headers });
    }

    return NextResponse.json({
      data: { createCheckoutPaymentMethod: { checkoutPaymentMethod: { success: true, paymentGatewayUrl } } },
    }, { headers });
  } catch (error) {
    const unavailable = storefrontUnavailableResponse(error);
    if (unavailable) return unavailable;
    return NextResponse.json({ error: unavailableMethod }, { status: 422, headers });
  }
}
