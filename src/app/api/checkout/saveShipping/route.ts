import { NextResponse } from "next/server";
import { isPlainGraphqlError, storefrontErrorMessage } from "@/utils/storefront-error-message";
import { storefrontUnavailableResponse } from "@/utils/server/storefront-unavailable";
import { bagistoFetch } from "@/utils/bagisto";
import { isBagistoError } from "@/utils/type-guards";
import { CREATE_CHECKOUT_SHIPPING_METHODS } from "@/graphql";
import { CreateCheckoutShippingMethodVariables } from "@/types/checkout/type";
import { getAuthToken } from "@/utils/helper";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const guestToken = getAuthToken(req);

    const variables: CreateCheckoutShippingMethodVariables = {
      shippingMethod: body.shippingMethod
    }

    const res = await bagistoFetch<any>({
      query: CREATE_CHECKOUT_SHIPPING_METHODS,
      variables: variables as any,
      cache: "no-store",
      guestToken,
    });

    return NextResponse.json({ data: res?.body?.data }, { status: 200 });
  } catch (error) {
    const unavailable = storefrontUnavailableResponse(error);
    if (unavailable) return unavailable;
    if (isBagistoError(error)) {
      return NextResponse.json(
        {
          data: { saveShipping: null },
          error: { ...error.cause },
        },
        { status: 200 },
      );
    }

    return NextResponse.json(
      { error: storefrontErrorMessage(error) },
      { status: isPlainGraphqlError(error) ? 422 : 500 },
    );
  }
}
