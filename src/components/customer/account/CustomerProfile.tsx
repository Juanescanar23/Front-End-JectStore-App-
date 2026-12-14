import { customerName, type CustomerAccount, type CustomerOrders } from "@/utils/server/customer-account";
import { DetailRow } from "../order/OrderDetails";
import { AccountHeader, AccountSection, accountCardClass, accountContentClass, accountGridClass } from "./AccountLayout";
import ChangePassword from "./ChangePassword";
import { RecentOrders } from "./CustomerOrders";

export default function CustomerProfile({ account, sessionEmail, storeName, recentOrders }: {
  account: CustomerAccount;
  sessionEmail?: string | null;
  storeName?: string;
  recentOrders: CustomerOrders | null;
}) {
  const firstName = account.firstName?.trim();
  const name = customerName(account);
  const email = account.email?.trim() || sessionEmail?.trim();
  const phone = account.phone?.trim();
  const description = firstName && storeName ? `Hola, ${firstName}. Estos son tus datos en ${storeName}.` : undefined;

  return (
    <AccountSection>
      <div className={accountGridClass}>
        <div className="min-w-0">
          <div className={accountCardClass}>
            <AccountHeader title="Mi perfil" description={description} />
            {(name || email || phone) && (
              <section className={accountContentClass} aria-label="Tus datos">
                <table className="w-full border-separate border-spacing-[2px] text-left text-sm text-sf-muted">
                  <tbody>
                    <DetailRow label="Nombre" value={name} />
                    <DetailRow label="Correo" value={email} />
                    <DetailRow label="Teléfono" value={phone} />
                  </tbody>
                </table>
                {email && <ChangePassword key={email} />}
              </section>
            )}
          </div>
        </div>
        {recentOrders && (
          <div className="min-w-0">
            <RecentOrders data={recentOrders} />
          </div>
        )}
      </div>
    </AccountSection>
  );
}
