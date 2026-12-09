import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Price } from "@/components/theme/ui/Price";
import { READ_WHATSAPP_ORDER } from "@/graphql/checkout/whatsapp-order";
import { bagistoFetch } from "@/utils/bagisto";
import { isWhatsAppOrderId, parseWhatsAppOrder, WHATSAPP_RECEIPT_COOKIE } from "@/utils/whatsapp-order";

export const metadata = { title: "Pedido por WhatsApp", robots: { index: false, follow: false } };

export default async function WhatsAppOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = /^\d+$/.test(id) ? Number(id) : null;
  const cookie = (await cookies()).get(WHATSAPP_RECEIPT_COOKIE)?.value;
  const proof = cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : undefined;
  const result = isWhatsAppOrderId(orderId) ? await bagistoFetch<{
    variables: { id: number; receiptToken?: string };
    data?: { readWhatsAppOrder?: unknown };
  }>({
    query: READ_WHATSAPP_ORDER, variables: { id: orderId, receiptToken: proof }, cache: "no-store",
  }).catch(() => null) : null;
  const order = parseWhatsAppOrder(result?.body.data?.readWhatsAppOrder);
  if (!order) notFound();

  return (
    <section className="mx-auto max-w-xl space-y-4 rounded-2xl border border-sf-border bg-sf-surface p-6 text-sf-content">
      <h1 className="text-2xl font-semibold">
        Pedido #{order.number}
      </h1>
      <p className="text-sf-muted">{order.status === "pending" ? "Por confirmar" : "Pedido registrado"}</p>
      <ul className="divide-y divide-sf-border">
        {order.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-3 py-2">
            <span>{item.name}</span>
            <span aria-label={`Cantidad: ${item.quantity}`}>{item.quantity}</span>
          </li>
        ))}
      </ul>
      {order.total && (
        <div className="flex justify-between gap-3 font-semibold">
          <span>Total</span>
          <Price amount={order.total} currencyCode={order.currencyCode} />
        </div>
      )}
      {order.whatsappUrl ? (
        <a className="inline-flex rounded-full bg-sf-action px-6 py-3 font-semibold text-sf-action-content focus-visible:outline-2 focus-visible:outline-sf-focus"
          href={order.whatsappUrl} target="_blank" rel="noopener noreferrer">
          Abrir WhatsApp
        </a>
      ) : (
        <p className="text-sf-muted">Puedes contactar a la tienda con el número de pedido.</p>
      )}
      <Link className="block text-sf-link underline" href="/">Volver a la tienda</Link>
    </section>
  );
}
