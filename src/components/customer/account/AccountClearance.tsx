import { getTenantWhatsAppConfig } from "@/utils/server/tenant-whatsapp";

export default async function AccountClearance() {
  const whatsapp = await getTenantWhatsAppConfig();
  if (!whatsapp?.enabled || !whatsapp.waBaseUrl) return null;

  // Account sections already reserve 4rem below their controls. The floating button uses 5rem
  // plus the safe area and measures 42px (46px at md). At lg the existing 5rem is enough.
  return <div aria-hidden="true" className="h-[calc(3.625rem+env(safe-area-inset-bottom))] md:h-[calc(3.875rem+env(safe-area-inset-bottom))] lg:hidden" />;
}
