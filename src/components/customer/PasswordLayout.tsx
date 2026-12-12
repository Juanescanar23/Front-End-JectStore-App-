import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { FORGET_PASSWORD_IMG } from "@/utils/constants";

export function PasswordLayout({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="my-8 mx-auto flex w-full max-w-screen-2xl items-center justify-between gap-4 px-4 xss:px-7.5 lg:my-16 xl:my-32">
      <div className="flex w-full flex-col gap-y-4 lg:max-w-[583px] lg:gap-y-12">
        <div className="font-outfit">
          <h2 className="py-1 text-2xl font-semibold sm:text-4xl">{title}</h2>
          <p className="mt-2 text-base font-normal text-black/60 md:text-lg dark:text-neutral-400">
            {description}
          </p>
        </div>
        {children}
      </div>

      <div className="relative hidden aspect-[1] max-h-[692px] w-full max-w-[790px] sm:block md:aspect-[1.14]">
        <Image
          fill
          priority
          alt="Ilustración de recuperación de contraseña"
          className="relative h-full w-full object-fill transition duration-300 ease-in-out group-hover:scale-105"
          sizes="(min-width: 768px) 66vw, 100vw"
          src={FORGET_PASSWORD_IMG}
        />
      </div>
    </div>
  );
}

export function ReturnToLogin() {
  return (
    <span className="mx-auto px-1 font-outfit md:mx-0">
      ¿Volver a iniciar sesión?{" "}
      <Link className="text-blue-600 underline dark:text-blue-400" href="/customer/login" aria-label="Ir a iniciar sesión">
        Iniciar sesión
      </Link>
    </span>
  );
}
