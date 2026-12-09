const gatewayPaths: Readonly<Record<string, string>> = Object.freeze({
  mercadopago: "/checkout/mercadopago/clasica/",
  stripe_connect: "/checkout/stripe/clasica/",
});

const offlinePaymentMethods = new Set(["cashondelivery", "moneytransfer", "whatsapp_order"]);
const paymentTicket = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\?/;

export function checkoutGatewayPath(method: unknown): string | null {
  return typeof method === "string" && Object.hasOwn(gatewayPaths, method)
    ? gatewayPaths[method]
    : null;
}

export function canReviewClassicPayment(method: unknown): boolean {
  return typeof method === "string" && offlinePaymentMethods.has(method);
}

// Only Laravel can verify and redeem this one-use URL. Keep its signed query
// byte for byte and hand off only to the selected gateway's local entry point.
export function checkoutGatewayUrl(method: unknown, value: unknown): string | null {
  const path = checkoutGatewayPath(method);
  if (!path || typeof value !== "string" || value.length > 1024 || !value.startsWith(path)
    || /[\s\\#]/.test(value)) return null;

  const ticket = paymentTicket.exec(value.slice(path.length));
  if (!ticket) return null;
  const rawQuery = value.slice(path.length + ticket[0].length);
  const query = new URLSearchParams(rawQuery);
  const carts = query.getAll("cart");
  const expires = query.getAll("expires");
  const signatures = query.getAll("signature");

  return query.toString() === rawQuery && [...query].length === 3 && carts.length === 1 && /^[1-9][0-9]{0,19}$/.test(carts[0])
    && expires.length === 1 && /^[1-9][0-9]{0,11}$/.test(expires[0])
    && signatures.length === 1 && /^[a-f0-9]{64}$/.test(signatures[0])
    ? value
    : null;
}

export function checkoutPaymentReturnNotice(status: unknown): string | null {
  switch (status) {
    case "declined":
      return "El pago no se completó. Tu carrito sigue disponible. Espera a que el proveedor cierre el intento antes de volver a pagar.";
    case "pending":
      return "Estamos esperando la confirmación del pago. Consulta el estado antes de volver a pagar.";
    case "unavailable":
      return "No pudimos abrir el pago. Tu carrito sigue disponible.";
    default:
      return null;
  }
}
