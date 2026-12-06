"use client";

import { ORDER_ID } from "@/utils/constants";
import { getCookie } from "@utils/getCartToken";
import { useEffect, useState } from "react";
import { transferReceipt } from "@/utils/checkout-transfer";

export default function OrderDetail() {
  const [orderId, setOrderId] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<string | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const order = getCookie(ORDER_ID);
      setOrderId(order);
      setInstructions(transferReceipt.take(order));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="mb-8 font-outfit">
      <h1 className="my-2 text-center text-3xl font-semibold sm:text-4xl">
        Tu pedido{" "}
        <span className="text-primary">
          #{orderId ? orderId : <span className="animate-pulse">...</span>}
        </span>{" "}
        se realizó correctamente
      </h1>
      <p className="text-center text-lg font-normal text-black/60 dark:text-neutral-300">
        Guarda el número de tu pedido para futuras consultas.
      </p>
      {instructions && (
        <section className="mt-6 rounded-xl border border-sf-border bg-sf-surface p-4 text-sf-content" aria-labelledby="transfer-details">
          <h2 id="transfer-details" className="text-lg font-semibold">Transferencia bancaria</h2>
          <p className="mb-3 text-sm text-sf-muted">Por confirmar</p>
          <p className="whitespace-pre-wrap break-words">{instructions}</p>
        </section>
      )}
    </div>
  );
}
