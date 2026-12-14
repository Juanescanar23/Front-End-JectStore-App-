import { AccountHeader, AccountSection, accountCardClass, accountContentClass, accountEyebrowClass, accountGridClass, accountSummaryClass } from "./AccountLayout";

const rows = [0, 1, 2];

export function OrdersLoading() {
  return (
    <AccountSection>
      <div className={`${accountCardClass} text-sf-content`} aria-busy="true">
        <AccountHeader title="Mis pedidos" />
        <p className="sr-only">Cargando tus pedidos</p>
        <section className={accountContentClass} aria-label="Pedidos">
          <ul className="divide-y divide-sf-border">
            {rows.map((row) => (
              <li className="py-5 first:pt-0 last:pb-0" key={row}>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
                  <div className="flex w-56 shrink-0 flex-col gap-2">
                    <div className="h-5 w-32 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-4 w-40 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                  <div className="h-4 w-3/4 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800 lg:flex-1" />
                  <div className="flex items-center gap-4">
                    <div className="h-6 w-24 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />
                    <div className="ml-auto h-5 w-20 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AccountSection>
  );
}

export function ProfileLoading() {
  return (
    <AccountSection>
      <div className={accountGridClass}>
        <div className="min-w-0">
          <div className={accountCardClass} aria-busy="true">
            <AccountHeader title="Mi perfil" />
            <p className="sr-only">Cargando tus datos</p>
            <section className={accountContentClass} aria-label="Tus datos">
              <div className="flex flex-col gap-6 py-4">
                {rows.map((row) => (
                  <div className="flex items-center gap-6" key={row}>
                    <div className="h-4 w-20 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-4 w-1/3 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                ))}
                <div className="h-12 w-56 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />
              </div>
            </section>
          </div>
        </div>
        <div className="min-w-0">
          <div className={accountSummaryClass} aria-busy="true">
            <div className="border-b border-sf-border px-6 py-6">
              <p className={accountEyebrowClass}>Pedidos</p>
              <h2 className="mt-3 text-2xl font-semibold text-sf-content">Tus últimos pedidos</h2>
            </div>
            <div className="flex flex-col gap-y-5 px-6 py-6">
              {rows.map((row) => (
                <div className="flex justify-between gap-4" key={row}>
                  <div className="flex flex-col gap-2">
                    <div className="h-5 w-32 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-4 w-40 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                  <div className="h-5 w-20 animate-pulse rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AccountSection>
  );
}
