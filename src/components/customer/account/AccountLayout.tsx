import type { ReactNode } from "react";
import styles from "../order/OrderDetails.module.css";

export const accountEyebrowClass = "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-muted";
export const accountCardClass = "rounded-[28px] border border-sf-border bg-sf-surface px-4 py-4 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:px-6 sm:py-6 lg:px-8 lg:py-7";
export const accountContentClass = "relative border-t border-sf-border pt-5";
export const accountGridClass = "grid gap-6 text-sf-content lg:grid-cols-[minmax(0,1.05fr)_minmax(340px,440px)] lg:gap-8";
export const accountSummaryClass = "overflow-hidden rounded-[28px] border border-sf-border bg-sf-surface shadow-[0_18px_50px_rgba(15,23,42,0.08)]";
export const accountActionClass = "relative inline-block w-fit rounded-full bg-sf-action px-8 py-3 text-base font-bold tracking-wide text-sf-action-content hover:bg-sf-action-hover focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2";

export function AccountSection({ children }: { children: ReactNode }) {
  return (
    <section className={`${styles.order} mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pb-20 lg:pt-10`}>
      {children}
    </section>
  );
}

export function AccountHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="pb-3 sm:pb-6">
      <div className="py-2 sm:mt-3 sm:py-5 lg:p-0">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div>
            <p className={accountEyebrowClass}>Mi cuenta</p>
            <h1 className="mt-2 text-2xl font-semibold text-sf-content sm:text-3xl">{title}</h1>
            {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-sf-muted">{description}</p>}
          </div>
        </div>
      </div>
    </header>
  );
}
