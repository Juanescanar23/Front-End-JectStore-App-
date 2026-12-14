import { Fragment } from "react";
import styles from "./OrderDetails.module.css";
import { GridTileImage } from "@/components/theme/ui/grid/Tile";
import { Price } from "@/components/theme/ui/Price";
import Link from "@/components/common/StorefrontLink";
import { NOT_IMAGE } from "@/utils/constants";
import { ORDER_LIST_PATH } from "@/utils/customer-links";

export type OrderDetailsProps = {
  number: string;
  title: string;
  description?: string;
  signedLink: boolean;
  isDelivered: boolean;
  delivered?: string;
  address?: string;
  payment?: string;
  paymentStatus?: string;
  shipments: { outForDelivery?: string; carrier?: string; trackingNumber?: string; trackingUrl?: string }[];
  items: { name: string; quantity: number; amount: string; image?: string }[];
  currencyCode: string;
  subtotal: string;
  shipping: string;
  discount?: string;
  tax?: string;
  total: string;
};

const eyebrowClass = "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-muted";
const itemPriceClass = "text-start font-outfit text-lg font-medium text-sf-content xl:text-right";

export function DetailRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <tr>
      <th scope="row" className="py-4 text-left align-middle font-normal">{label}</th>
      <td className="px-6 py-4 font-medium text-sf-content [overflow-wrap:anywhere]">{value}</td>
    </tr>
  );
}

function TrackingLink({ href }: { href: string }) {
  return (
    <a
      className="relative inline-block w-fit rounded-full bg-sf-action px-8 py-3 text-base font-bold tracking-wide text-sf-action-content hover:bg-sf-action-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      Seguir mi envío
    </a>
  );
}

function OrderSummary({ items, paymentStatus, subtotal, shipping, discount, tax, total, currencyCode }: OrderDetailsProps) {
  const breakdown = [
    { label: "Subtotal", amount: subtotal },
    { label: "Envío", amount: shipping },
    ...(discount && Number(discount) > 0 ? [{ label: "Descuento", amount: discount }] : []),
    ...(tax && Number(tax) > 0 ? [{ label: "Impuestos", amount: tax }] : []),
  ];

  return (
    <div className="overflow-hidden rounded-[28px] border border-sf-border bg-sf-surface shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="border-b border-sf-border px-6 py-6">
        <p className={eyebrowClass}>Resumen</p>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-sf-content">Tu pedido</h2>
            <p className="mt-2 text-sm leading-6 text-sf-muted">
              {items.length} {items.length === 1 ? "producto" : "productos"}
            </p>
          </div>
          {paymentStatus && (
            <div className="rounded-full bg-sf-subtle px-3 py-1 text-xs font-semibold text-sf-muted">
              {paymentStatus}
            </div>
          )}
        </div>
      </div>
      <ul className="m-0 flex max-h-[calc(100dvh-430px)] flex-col gap-y-5 overflow-y-auto px-6 py-6">
        {items.map((item, index) => (
          <li className="flex w-full flex-col" key={index}>
            <div className="relative flex w-full flex-row justify-between gap-4">
              <div className="z-30 flex min-w-0 flex-row items-center space-x-4">
                <div className="relative h-24 w-24 shrink-0 rounded-2xl bg-sf-subtle xl:h-28 xl:w-28">
                  <GridTileImage alt={item.name} width={112} height={112} src={item.image || NOT_IMAGE} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col text-base">
                  <h3 className="line-clamp-2 font-outfit text-lg font-medium text-sf-content">{item.name}</h3>
                  <span className="mt-2 font-normal text-sf-muted">Cantidad: {item.quantity}</span>
                  <div className="mt-3 block xl:hidden">
                    <Price amount={item.amount} currencyCode={currencyCode} className={itemPriceClass} />
                  </div>
                </div>
              </div>
              <div className="hidden xl:block">
                <Price amount={item.amount} currencyCode={currencyCode} className={itemPriceClass} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-sf-border bg-sf-subtle px-6 py-6 text-sm text-sf-muted">
        {breakdown.map(({ label, amount }, index) => (
          <div key={label} className={`mb-3 flex items-center justify-between pb-1${index > 0 ? " pt-1" : ""}`}>
            <p className="font-outfit text-base font-normal text-sf-muted">{label}</p>
            {label === "Envío" && Number(amount) === 0 ? (
              <p className="text-right text-base text-sf-content">Gratis</p>
            ) : (
              <Price amount={amount} currencyCode={currencyCode} className="text-right text-base text-sf-content" />
            )}
          </div>
        ))}
        <div className="mt-6 flex items-center justify-between">
          <p className="font-outfit text-2xl font-normal text-sf-muted">Total</p>
          <Price amount={total} currencyCode={currencyCode} className="text-right font-outfit text-2xl font-normal text-sf-content" />
        </div>
      </div>
    </div>
  );
}

export default function OrderDetails(order: OrderDetailsProps) {
  const { number, title, description, signedLink, isDelivered, delivered, address, payment, shipments } = order;
  return (
    <section className={`${styles.order} mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pb-20 lg:pt-10`}>
      <div className="grid gap-6 text-sf-content lg:grid-cols-[minmax(0,1.05fr)_minmax(340px,440px)] lg:gap-8">
        <div className="min-w-0">
          <div className="rounded-[28px] border border-sf-border bg-sf-surface px-4 py-4 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:px-6 sm:py-6 lg:px-8 lg:py-7">
            <header className="pb-3 sm:pb-6">
              <div className="py-2 sm:mt-3 sm:p-5 lg:p-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div>
                    <p className={eyebrowClass}>Pedido #{number}</p>
                    <h1 className="mt-2 text-2xl font-semibold text-sf-content sm:text-3xl">{title}</h1>
                    {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-sf-muted">{description}</p>}
                  </div>
                </div>
              </div>
            </header>
            <section className="relative border-t border-sf-border pt-5" aria-label="Envío">
              <table className="w-full border-separate border-spacing-[2px] text-left text-sm text-sf-muted">
                <tbody>
                  {delivered && <DetailRow label="Entrega" value={delivered} />}
                  {shipments.map((shipment, index) => (
                    <Fragment key={index}>
                      <DetailRow label="Salió a reparto" value={shipment.outForDelivery} />
                      <DetailRow label={isDelivered ? "Lo llevó" : "Lo lleva"} value={shipment.carrier} />
                      <DetailRow label="Guía" value={shipment.trackingNumber} />
                      {shipments.length > 1 && shipment.trackingUrl && (
                        <tr><td colSpan={2}><TrackingLink href={shipment.trackingUrl} /></td></tr>
                      )}
                    </Fragment>
                  ))}
                  <DetailRow label={isDelivered ? "Te llegó a" : "Te llega a"} value={address} />
                  <DetailRow label="Pago" value={payment} />
                </tbody>
              </table>
              <div className="flex flex-col gap-6">
                {signedLink && (
                  <p className="text-base text-sf-muted">Ves este pedido con el enlace de tu correo. Es solo tuyo: no lo reenvíes.</p>
                )}
                {shipments.length === 1 && shipments[0].trackingUrl && <TrackingLink href={shipments[0].trackingUrl} />}
                {!signedLink && (
                  <Link href={ORDER_LIST_PATH} prefetch={false} className="block w-fit rounded-full border border-sf-control-border px-4 py-3 text-center text-sm font-medium text-sf-content transition hover:bg-neutral-50 dark:hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2">
                    Volver a mis pedidos
                  </Link>
                )}
              </div>
            </section>
          </div>
        </div>
        <div className="min-w-0">
          <OrderSummary {...order} />
        </div>
      </div>
    </section>
  );
}
