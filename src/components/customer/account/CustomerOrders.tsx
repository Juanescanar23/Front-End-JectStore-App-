import { ChevronRightIcon } from "@heroicons/react/24/outline";
import Pagination from "@/components/catalog/Pagination";
import Link from "@/components/common/StorefrontLink";
import { Price } from "@/components/theme/ui/Price";
import { orderLinkId, ORDER_LINK_PATH, ORDER_LIST_PATH } from "@/utils/customer-links";
import type { CustomerOrderSummary, CustomerOrders as Orders } from "@/utils/server/customer-account";
import { normalizeCurrencyCode } from "@/utils/storefront-money";
import { orderDate } from "../order/order-presentation";
import { AccountHeader, AccountSection, accountActionClass, accountCardClass, accountContentClass, accountEyebrowClass, accountSummaryClass } from "./AccountLayout";

const statusLabel = {
  CONFIRMAR: "Por confirmar",
  PREPARACION: "En preparación",
  ENVIADO: "Enviado",
  EN_REPARTO: "En reparto",
  LISTO_RETIRAR: "Listo para retirar",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

const statusClass = "rounded-full bg-sf-subtle px-3 py-1 text-xs font-semibold text-sf-muted";
const priceClass = "text-right font-outfit text-lg font-medium text-sf-content";
const focusClass = "focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2";

function presentOrderRows(orders: CustomerOrderSummary[]) {
  return orders.flatMap((order) => {
    const id = orderLinkId(String(order.id));
    if (id === null) return [];
    const number = order.number?.trim();
    const stage = order.stage && Object.hasOwn(statusLabel, order.stage) ? statusLabel[order.stage] : undefined;
    const date = orderDate(order.createdAt ?? null, "date");
    const currencyCode = normalizeCurrencyCode(order.currencyCode);
    const value = order.total == null ? "" : String(order.total).trim();
    const amount = /^-?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? value : undefined;

    if (!number && !stage && !date && !(amount && currencyCode)) return [];
    return [{ id, number, stage, date, price: amount && currencyCode ? { amount, currencyCode } : null, items: order.items }];
  });
}

function orderProducts(items: CustomerOrderSummary["items"]) {
  const names = (items ?? []).flatMap((item) => {
    const name = item.name?.trim();
    if (!name) return [];
    return [item.quantity != null && item.quantity > 1 ? `${name} (${item.quantity})` : name];
  });
  const remaining = names.length - 2;
  const products = names.slice(0, 2).join(", ");
  return remaining > 0 ? `${products} y ${remaining} ${remaining === 1 ? "producto más" : "productos más"}` : products;
}

export function RecentOrders({ data }: { data: Orders }) {
  const { total, orders } = data;
  const empty = total === 0;
  const rows = presentOrderRows(orders.slice(0, 3));
  return (
    <div className={accountSummaryClass}>
      <div className="border-b border-sf-border px-6 py-6">
        <p className={accountEyebrowClass}>Pedidos</p>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-sf-content">Tus últimos pedidos</h2>
            <p className="mt-2 text-sm leading-6 text-sf-muted">
              {empty ? "Todavía no tienes pedidos." : `${total} ${total === 1 ? "pedido" : "pedidos"} en total`}
            </p>
          </div>
        </div>
      </div>
      {!empty && rows.length > 0 && (
        <ul className="m-0 flex flex-col gap-y-5 px-6 py-6">
          {rows.map(({ id, number, date, stage, price }) => (
            <li className="flex w-full flex-col" key={id}>
              <Link className={`relative flex w-full flex-row justify-between gap-4 rounded-2xl ${focusClass}`} href={`${ORDER_LINK_PATH}/${id}`} prefetch={false}>
                <div className="flex min-w-0 flex-1 flex-col items-start text-base">
                  {number && <h3 className="font-outfit text-lg font-medium text-sf-content">Pedido #{number}</h3>}
                  {date && <span className="mt-2 font-normal text-sf-muted">{date}</span>}
                  {stage && <span className={`mt-3 ${statusClass}`}>{stage}</span>}
                </div>
                {price && <Price {...price} className={priceClass} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className={empty ? "bg-sf-subtle px-6 py-6" : "border-t border-sf-border bg-sf-subtle px-6 py-6"}>
        <Link
          className={`block w-full rounded-full border border-sf-control-border px-4 py-3 text-center text-sm font-medium text-sf-content transition hover:bg-neutral-50 dark:hover:bg-neutral-800 ${focusClass}`}
          href={empty ? "/" : ORDER_LIST_PATH}
          prefetch={false}
        >
          {empty ? "Ver la tienda" : "Ver todos mis pedidos"}
        </Link>
      </div>
    </div>
  );
}

export function CustomerOrders({ data, storeName }: { data: Orders; storeName?: string }) {
  const { total, currentPage, lastPage, orders } = data;
  const empty = total === 0;
  const description = storeName && (empty
    ? `Aquí verás cada compra que hagas en ${storeName} y cómo va.`
    : `Tienes ${total} ${total === 1 ? "pedido" : "pedidos"} en ${storeName}. Abre uno para ver cómo va.`);
  const rows = presentOrderRows(orders);
  return (
    <AccountSection>
      <div className={`${accountCardClass} text-sf-content`}>
        <AccountHeader title="Mis pedidos" description={description} />
        <section className={accountContentClass} aria-label="Pedidos">
          {empty ? (
            <div className="flex flex-col gap-6">
              <p className="text-base text-sf-muted">Todavía no tienes pedidos.</p>
              <Link className={accountActionClass} href="/">Ver la tienda</Link>
            </div>
          ) : rows.length > 0 && (
            <ul className="divide-y divide-sf-border">
              {rows.map(({ id, number, date, stage, price, items }) => {
                const products = orderProducts(items);
                return (
                  <li className="py-5 first:pt-0 last:pb-0" key={id}>
                    <Link
                      className={`flex flex-col gap-3 rounded-2xl lg:flex-row lg:items-center lg:gap-6 ${focusClass}`}
                      href={`${ORDER_LINK_PATH}/${id}`}
                      prefetch={false}
                    >
                      {(number || date) && (
                        <div className="w-56 shrink-0">
                          {number && <h2 className="font-outfit text-lg font-medium text-sf-content">Pedido #{number}</h2>}
                          {date && <p className="mt-1 text-sm text-sf-muted">{date}</p>}
                        </div>
                      )}
                      {products && <p className="min-w-0 flex-1 text-sm text-sf-muted [overflow-wrap:anywhere]">{products}</p>}
                      <div className="flex items-center gap-4">
                        {stage && <span className={statusClass}>{stage}</span>}
                        {price && <Price {...price} className={`ml-auto min-w-32 ${priceClass}`} />}
                        <ChevronRightIcon className="h-5 w-5 shrink-0 text-sf-muted" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      {!empty && lastPage > 1 && <Pagination className="mt-8" currentPage={currentPage - 1} itemsPerPage={10} itemsTotal={total} lastPage={lastPage} />}
    </AccountSection>
  );
}
