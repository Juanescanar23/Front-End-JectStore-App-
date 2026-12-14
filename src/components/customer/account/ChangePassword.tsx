"use client";

import { useState, useTransition } from "react";
import LoadingDots from "@/components/common/icons/LoadingDots";
import { sendAccountPasswordLink } from "./actions";
import { accountActionClass } from "./AccountLayout";

export default function ChangePassword() {
  const [email, setEmail] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function sendLink() {
    setFailed(false);
    startTransition(async () => {
      const sentTo = await sendAccountPasswordLink().catch(() => null);
      if (sentTo) setEmail(sentTo);
      else setFailed(true);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {email ? (
        <p className="text-base text-sf-content [overflow-wrap:anywhere]" role="status">
          Te enviamos un enlace a {email}. Ábrelo antes de una hora para elegir tu nueva contraseña.
        </p>
      ) : (
        <>
          <p className="text-base text-sf-muted">¿Quieres cambiar tu contraseña? Te enviamos un enlace a tu correo para que elijas una nueva.</p>
          {failed && <p className="text-sm text-sf-error" role="alert">No pudimos enviar el enlace. Intenta otra vez en un minuto.</p>}
          <button
            type="button"
            className={pending ? `${accountActionClass} cursor-wait` : accountActionClass}
            aria-busy={pending || undefined}
            aria-disabled={pending || undefined}
            disabled={pending}
            onClick={sendLink}
          >
            {pending ? (
              <span className="flex items-center justify-center gap-2">
                <LoadingDots className="bg-white" />
                <span>Enviando</span>
              </span>
            ) : "Cambiar contraseña"}
          </button>
        </>
      )}
    </div>
  );
}
