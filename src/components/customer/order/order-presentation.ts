import type { StorefrontOrder } from "@/utils/server/customer-links";
import type { OrderDetailsProps } from "./OrderDetails";

export function orderDate(value: string | null, style: "date" | "day-month" | "date-time") {
  if (!value) return undefined;
  // Display the local date/time given by Laravel's ISO offset without using the Next host's time zone.
  const local = new Date(value.replace(/(?:Z|[+-]\d{2}:\d{2})$/, "Z"));
  if (Number.isNaN(local.getTime())) return undefined;
  const date = new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "long",
    ...(style !== "day-month" ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(local);
  if (style !== "date-time") return date;
  const time = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(local);
  return `${date}, ${time}`;
}

function httpsLink(value: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function stageText(order: StorefrontOrder, stage: StorefrontOrder["stage"]) {
  const name = order.customerFirstName?.trim();
  const thanks = name ? `Gracias, ${name}.` : "Gracias.";
  const courier = name ? `${name}, el mensajero` : "El mensajero";
  switch (stage) {
    case "CONFIRMAR":
      return {
        title: "Recibimos tu pedido",
        description: order.paymentMethod === "moneytransfer"
          ? `${thanks} Apenas veamos tu transferencia lo preparamos y te avisamos cuando salga.`
          : `${thanks} Te avisamos apenas lo confirmemos.`,
      };
    case "PREPARACION":
      return {
        title: "Recibimos tu pedido",
        description: `${thanks} Ya lo estamos preparando y te avisamos apenas salga.`,
      };
    case "ENVIADO": {
      const sent = order.shipments.map(({ shippedAt }) => orderDate(shippedAt, "day-month")).find(Boolean);
      return { title: "Tu pedido va en camino", description: sent ? `Lo entregamos a la transportadora el ${sent}.` : undefined };
    }
    case "EN_REPARTO":
      return { title: "Tu pedido salió a reparto", description: `${courier} ya va con tu pedido hacia tu dirección.` };
    case "LISTO_RETIRAR":
      return { title: "Tu pedido está listo para retirar", description: name ? `${name}, ya puedes pasar a recogerlo.` : "Ya puedes pasar a recogerlo." };
    case "ENTREGADO":
      return { title: "Entregamos tu pedido", description: name ? `${name}, gracias por tu compra.` : "Gracias por tu compra." };
    case "CANCELADO": {
      const cancellation = name ? `${name}, tu pedido quedó cancelado.` : "Tu pedido quedó cancelado.";
      const unpaid = order.paymentMethod === "cashondelivery" && order.paymentStatus === "SIN_COBRAR";
      return {
        title: "Cancelamos tu pedido",
        description: unpaid ? `${cancellation} Como era contraentrega, no se te cobró nada.` : cancellation,
      };
    }
  }
}

export function presentOrder(order: StorefrontOrder, signedLink: boolean): OrderDetailsProps {
  const address = order.shippingAddress;
  const addressParts = address && (signedLink ? [address.address, address.city] : [
    [address.firstName, address.lastName].filter(Boolean).join(" "),
    address.address,
    address.city,
    address.state,
  ]);
  const stage = order.stage === "EN_REPARTO" && !order.shipments.some(({ outForDeliveryAt }) => orderDate(outForDeliveryAt, "date-time"))
    ? "ENVIADO" : order.stage;
  const isDelivered = stage === "ENTREGADO";
  const paymentStatuses = {
    PAGADO: "Pagado",
    POR_COBRAR: order.paymentMethod === "cashondelivery" ? "Pagas al recibir" : "Por pagar",
    DEVOLUCION: "Con devolución",
    SIN_COBRAR: undefined,
  };

  return {
    ...stageText(order, stage),
    number: order.number,
    signedLink,
    isDelivered,
    delivered: isDelivered ? orderDate(order.deliveredAt, "date") : undefined,
    address: addressParts ? addressParts.filter(Boolean).join(", ") : undefined,
    payment: order.paymentLabel ?? undefined,
    paymentStatus: order.paymentStatus ? paymentStatuses[order.paymentStatus] : undefined,
    shipments: order.shipments.map((shipment) => ({
      outForDelivery: stage === "EN_REPARTO" ? orderDate(shipment.outForDeliveryAt, "date-time") : undefined,
      carrier: shipment.carrier ?? undefined,
      trackingNumber: shipment.trackingNumber ?? undefined,
      trackingUrl: isDelivered ? undefined : httpsLink(shipment.trackingUrl),
    })),
    items: order.items.map(({ name, quantity, total, imageUrl }) => ({
      name, quantity, amount: total, image: imageUrl?.startsWith("/") && !imageUrl.startsWith("//") ? imageUrl : httpsLink(imageUrl),
    })),
    currencyCode: order.currencyCode,
    subtotal: order.subtotal,
    shipping: order.shippingAmount,
    discount: order.discountAmount ?? undefined,
    tax: order.taxAmount ?? undefined,
    total: order.total,
  };
}
