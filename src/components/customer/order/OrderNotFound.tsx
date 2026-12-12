import Image from "next/image";
import StorefrontLink from "@/components/common/StorefrontLink";
import { getStorefrontDefaultChannel } from "@/utils/server/storefront-default-channel";
import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";

const ASSETS = "/storefront-closed";
const titleId = "storefront-v3-not-found-title";

function whatsappLink(raw?: string | null) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && ["wa.me", "api.whatsapp.com"].includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export default async function OrderNotFound() {
  const [channel, contact] = await Promise.all([getStorefrontDefaultChannel(), getTenantWhatsAppConfig()]);
  const name = channel?.name?.trim();
  const initial = name ? Array.from(name)[0]?.toLocaleUpperCase("es") : null;
  const whatsapp = contact?.enabled ? whatsappLink(contact.waBaseUrl) : null;

  return (
    <section data-storefront-v3-not-found aria-labelledby={titleId}>
      <link rel="stylesheet" href={`${ASSETS}/not-found.css`} precedence="default" />
      <div className="flex min-h-[calc(100vh-40px)] items-center justify-center px-4 py-10">
        <div className="w-full min-w-0 max-w-sm lg:max-w-md">
          {name && (
            <div className="flex justify-center">
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-neutral text-xs font-bold text-neutral-content">{initial}</span>
                <span data-storefront-name>{name}</span>
              </span>
            </div>
          )}
          <div className="caja mt-6 p-6 sm:p-8 lg:p-10">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-base-200">
              <i className="ph-duotone ph-compass text-[28px]" aria-hidden="true">
                <Image src={`${ASSETS}/compass-duotone.svg`} alt="" width={28} height={28} unoptimized />
              </i>
            </span>
            <h1 id={titleId} className="t-seccion mt-4">No encontramos este pedido</h1>
            <p className="mt-2 text-sm text-base-content/70">
              {whatsapp
                ? "El enlace venció o está incompleto. Escríbenos con el número de tu pedido y te ayudamos."
                : "El enlace venció o está incompleto. Responde el correo de tu pedido y te ayudamos."}
            </p>
            <div className="mt-5 space-y-2">
              {whatsapp && (
                <a className="btn btn-accent w-full" href={whatsapp} target="_blank" rel="noopener noreferrer">
                  <i className="ph-bold ph-whatsapp-logo text-base" aria-hidden="true">
                    <Image src={`${ASSETS}/whatsapp-logo.svg`} alt="" width={16} height={16} unoptimized />
                  </i>
                  Escribir a la tienda
                </a>
              )}
              <StorefrontLink className={whatsapp ? "btn w-full" : "btn btn-accent w-full"} href="/" prefetch={false}>
                <i className="ph-bold ph-storefront text-base" aria-hidden="true">
                  <Image src={`${ASSETS}/storefront-bold.svg`} alt="" width={16} height={16} unoptimized />
                </i>
                Ver la tienda
              </StorefrontLink>
            </div>
          </div>
          <p className="t-nota mt-6 text-center">
            Tienda hecha con{" "}
            <a className="underline underline-offset-4" href="https://jectstore.com/" target="_blank" rel="noopener noreferrer">JectStore</a>
          </p>
        </div>
      </div>
    </section>
  );
}
