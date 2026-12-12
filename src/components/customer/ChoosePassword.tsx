"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { Button } from "@/components/common/button/Button";
import InputText from "@/components/common/form/Input";
import { useCustomToast } from "@/utils/hooks/useToast";
import ForgetPasswordForm from "./ForgetPassword";
import { PasswordLayout, ReturnToLogin } from "./PasswordLayout";
import { customerPasswordRules } from "@/utils/customer-password";

type PasswordFields = { password: string; passwordConfirmation: string };

type SavePasswordResult = "saved" | "expired" | "error"
  | { field: keyof PasswordFields; message: string };

export default function ChoosePassword({ email, activation, storeName, binding }: {
  email: string | null;
  activation: boolean;
  storeName: string | null;
  binding: string;
}) {
  const [state, setState] = useState<"form" | "saved" | "expired">("form");
  const { showToast } = useCustomToast();
  const { register, handleSubmit, getValues, setError, reset, formState: { errors, isSubmitting } } = useForm<PasswordFields>({
    reValidateMode: "onChange",
  });

  if (state === "expired") return <ForgetPasswordForm expired />;

  if (state === "saved") {
    const destination = storeName ? ` a ${storeName}` : "";
    const description = activation
      ? `Desde ahora entras${destination} con ${email ? `${email} y ` : ""}tu contraseña.`
      : `Desde ahora entras${destination} con la nueva.`;

    return (
      <PasswordLayout title={activation ? "Activaste tu cuenta" : "Cambiaste tu contraseña"} description={description}>
        <div className="flex flex-col gap-y-3 md:gap-y-2">
          <Link
            href="/customer/login"
            className="sf-branded-action relative flex w-full items-center justify-center rounded-[100px] bg-blue-600 p-3 font-outfit text-lg font-semibold tracking-wide text-white hover:opacity-90 md:rounded-xl"
          >
            <span className="mx-2">Entrar a mi cuenta</span>
          </Link>
        </div>
      </PasswordLayout>
    );
  }

  async function submit(fields: PasswordFields) {
    try {
      const response = await fetch("/customer/reset-password/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, binding }),
        cache: "no-store",
      });
      const result: SavePasswordResult = response.ok || response.status === 422 ? await response.json() : "error";
      if (result === "saved" || result === "expired") {
        reset();
        setState(result);
      } else if (typeof result === "object") {
        setError(result.field, { message: result.message }, { shouldFocus: true });
      } else {
        showToast("Algo salió mal. Intenta más tarde.", "danger");
      }
    } catch {
      showToast("Algo salió mal. Intenta más tarde.", "danger");
    }
  }

  const rules = "Usa 8 caracteres o más, con una mayúscula, una minúscula y un número.";
  return (
    <PasswordLayout title="Elige tu contraseña" description={email ? `Tu usuario es ${email}. ${rules}` : rules}>
      <form noValidate className="flex flex-col gap-y-5 md:gap-y-10" onSubmit={handleSubmit(submit)}>
        <InputText
          {...register("password", customerPasswordRules)}
          errorMsg={errors.password?.message ? [errors.password.message] : undefined}
          label="Contraseña"
          labelPlacement="outside"
          placeholder="Ingresa tu contraseña"
          size="lg"
          typeName="password"
          autoComplete="new-password"
        />
        <InputText
          {...register("passwordConfirmation", {
            required: "Confirma tu contraseña",
            validate: (value) => value === getValues("password") || "Las contraseñas no coinciden",
          })}
          errorMsg={errors.passwordConfirmation?.message ? [errors.passwordConfirmation.message] : undefined}
          label="Confirmar contraseña"
          labelPlacement="outside"
          placeholder="Confirma tu contraseña"
          size="lg"
          typeName="password"
          autoComplete="new-password"
        />
        <div className="flex flex-col gap-y-3 md:gap-y-2">
          <Button loading={isSubmitting} title={activation ? "Activar mi cuenta" : "Cambiar mi contraseña"} type="submit" />
          {!activation && <ReturnToLogin />}
        </div>
      </form>
    </PasswordLayout>
  );
}
