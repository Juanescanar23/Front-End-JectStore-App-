"use client";
import LoadingDots from "@components/common/icons/LoadingDots";
import clsx from "clsx";
import { useFormStatus } from "react-dom";



function SubmitButton({
  pending,
  disabled,
  buttonName,
  className,
}: {
  pending: boolean;
  disabled: boolean;
  buttonName: string;
  className?: string;
}) {
  const { pending: formPending } = useFormStatus();
  const busy = pending || formPending;
  const unavailable = busy || disabled;
  const buttonClasses =
    "relative text-base w-fit cursor-pointer rounded-full px-8 py-3 font-bold border-white items-center justify-center bg-sf-action tracking-wide text-sf-action-content enabled:hover:bg-sf-action-hover enabled:active:bg-sf-action-active focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2 disabled:opacity-60";

  return (
    <button
      type="submit"
      disabled={unavailable}
      aria-disabled={unavailable}
      aria-busy={busy}
      aria-label={buttonName}
      className={clsx(
        buttonClasses,
        className,
        disabled ? "disabled:cursor-not-allowed" : "disabled:cursor-wait",
      )}
    >
      <div className="absolute left-0 ml-4">
        {formPending && <LoadingDots className="mb-3 bg-white" />}
      </div>
      {pending ? "Procesando..." : buttonName}
    </button>
  );
}

export function ProceedToCheckout({
  buttonName,
  className,
  pending = false,
  disabled = false,
}: {
  buttonName: string;
  className?: string;
  pending: boolean;
  disabled?: boolean;
}) {
  return (
    <SubmitButton
      pending={pending}
      disabled={disabled}
      buttonName={buttonName}
      className={className}
    />
  );
}
