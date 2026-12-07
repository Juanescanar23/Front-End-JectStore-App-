import CheckOut from "@/components/checkout";
import { checkoutPaymentReturnNotice } from "@/utils/checkout-gateway";

export default async function Information({
  searchParams,
}: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { step, payment } = (await searchParams) ?? {};
  return <CheckOut step={typeof step === "string" ? step : "email"}
    paymentNotice={checkoutPaymentReturnNotice(payment)} />;
}
