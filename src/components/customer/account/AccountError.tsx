"use client";

import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { AccountHeader, AccountSection, accountActionClass, accountCardClass, accountContentClass } from "./AccountLayout";

export default function AccountError({ profile = false }: { profile?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <AccountSection>
      <div className={`${accountCardClass} text-sf-content`}>
        <AccountHeader title={profile ? "Mi perfil" : "Mis pedidos"} />
        <section className={accountContentClass} aria-label={profile ? "Tus datos" : "Pedidos"}>
          <div className="flex flex-col gap-6" role="alert">
            <div className="flex items-start gap-3">
              <ExclamationCircleIcon className="h-6 w-6 shrink-0 text-sf-error" />
              <div>
                <p className="text-base font-medium text-sf-content">{profile ? "No pudimos cargar tus datos." : "No pudimos cargar tus pedidos."}</p>
                <p className="mt-1 text-sm text-sf-muted">Revisa tu conexión e intenta otra vez.</p>
              </div>
            </div>
            <button type="button" className={accountActionClass} disabled={pending} onClick={() => startTransition(() => router.refresh())}>
              Intentar otra vez
            </button>
          </div>
        </section>
      </div>
    </AccountSection>
  );
}
