import { Price } from "@/components/theme/ui/Price";

export function ShippingAmount({ amount, selected }: { amount?: string; selected?: unknown }) {
  if (amount != null && Number(amount) > 0) {
    return <Price amount={amount} className="text-right text-base text-sf-content" />;
  }

  return <p className="text-right text-base text-sf-muted">
    {selected && amount != null && Number(amount) === 0 ? "Gratis" : "Calculado en el siguiente paso"}
  </p>;
}
