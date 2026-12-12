"use server";
import {
  createUserToLogin,
  logoutUser,
  recoverUserLogin,
  subsCribeUser,
} from '@/utils/bagisto';
import { isObject } from "@utils/type-guards";
import { RegisterInputs } from "@components/customer/RegistrationForm";
import { RecoverPasswordFormState } from "@components/customer/types";

export type RegisterFormState = {
  errors?: {
    firstName?: string[];
    lastName?: string[];
    email?: string[];
    password?: string[];
    passwordConfirmation?: string[];
    apiError?: string;
    agreement?: string[];
  };
};

export async function createUser(formData: RegisterInputs) {
  try {
    const { firstName, lastName, email, password, passwordConfirmation } =
      formData;

    const { verificationRequired } = await createUserToLogin({
      firstName,
      lastName,
      email,
      password,
      passwordConfirmation,
    });

    return {
      error: {},
      success: true,
      verificationRequired,
      customer: {},
    };
  } catch (err: any) {
    return {
      error: { message: err?.message || "No pudimos crear tu cuenta. Inténtalo de nuevo." },
      success: false,
      verificationRequired: false,
      customer: {},
    };
  }
}


export async function recoverPassword(formData: {
  email: string;
}, neutralResponse = false): Promise<RecoverPasswordFormState> {

  const result = await recoverUserLogin({ email: String(formData.email ?? "").trim() }) as any;

  if (neutralResponse) {
    if (result instanceof Error) {
      return { errors: { apiRes: { status: false, msg: "Algo salió mal. Intenta más tarde." } } };
    }
    return { success: { status: true, msg: "Si el correo tiene una cuenta, te enviamos un enlace para cambiar la contraseña." } };
  }

  if (isObject(result?.error)) {
    const error = result.error as Record<string, unknown>;
    return {
      errors: {
        apiRes: {
          status: false,
          msg: (error?.message as string) ?? "No pudimos enviar el correo. Inténtalo de nuevo.",
        },
      },
    };
  }

  const body = result?.body;
  const forgotPassword = body?.data?.forgotPassword;

  return {
    success: {
      status: forgotPassword?.success ?? false,
      msg: "Si el correo tiene una cuenta, te enviamos un enlace para cambiar la contraseña.",
    },
  };
}




export async function userSubscribe(
  _prevState: RecoverPasswordFormState,
  formData: FormData
): Promise<RecoverPasswordFormState> {
  const email = formData.get("email");

  const data = {
    email: typeof email === "string" ? email.trim() : "",
  };

  if (!data.email) {
    return { errors: { apiRes: { status: false, msg: "Escribe tu correo." } } };
  }

  try {
    const result = await subsCribeUser(data) as Record<string, unknown>;
    const body = result?.body as Record<string, unknown> | undefined;
    const bodyData = body?.data as Record<string, unknown> | undefined;
    const subscribe = bodyData?.subscribe as Record<string, unknown> | undefined;

    if (subscribe?.success === true) {
      return { errors: { apiRes: { status: true, msg: "Listo, te suscribiste." } } };
    }

    // The store answers in English; the buyer reads Spanish.
    const error = (result?.error ?? result) as Record<string, unknown> | undefined;
    const raw = typeof error?.message === "string" ? error.message : "";
    return {
      errors: {
        apiRes: {
          status: false,
          msg: /already|ya est/i.test(raw)
            ? "Este correo ya está suscrito."
            : "No pudimos registrar tu correo. Inténtalo de nuevo.",
        },
      },
    };
  } catch {
    return {
      errors: {
        apiRes: {
          status: false,
          msg: "No pudimos completar la acción. Inténtalo de nuevo.",
        },
      },
    };
  }
}


export async function logoutAction() {
  return await logoutUser();
}