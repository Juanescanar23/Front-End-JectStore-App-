type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// Kept local on purpose: the checkout contract tests load this file with a closed dependency list.
const STEP_ERROR = "No pudimos completar este paso. Revisa tus datos e inténtalo de nuevo.";
const NETWORK_ERROR = "No pudimos conectar con la tienda. Revisa tu conexión e inténtalo de nuevo.";
const ENGLISH_FALLBACK = /^(an unexpected error occurred\.?|unknown error|something went wrong\.?|network error|internal server error)$/i;
const readableError = (value: unknown): string => {
  const raw = typeof value === "string"
    ? value
    : value && typeof value === "object" && typeof (value as { message?: unknown }).message === "string"
      ? (value as { message: string }).message
      : "";
  const message = raw.trim();
  return !message || ENGLISH_FALLBACK.test(message) ? STEP_ERROR : message;
};

interface FetchHandlerOptions<TBody = unknown> {
  url: string; // API route, e.g., "addToCart"
  method?: Method;
  body?: TBody;
  headers?: Record<string, string>;
  contentType?: boolean;
}

export async function fetchHandler({
  url,
  method = "GET",
  body,
  headers = {},
  contentType = true,
 
}: FetchHandlerOptions): Promise<any> {
  try {
    const defaultHeaders: Record<string, string> = {
      ...(contentType ? { "Content-Type": "application/json" } : {}),
      ...headers,
    };

    const response = await fetch(`/api/${url}`, {
      method,
      headers: defaultHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });
   
     
    const result = await response.json();
    if (!response.ok) {
      return {
        data: null,
        error: {
          status: response?.status,
          message: readableError(result?.error ?? result?.message),
        },
      };
    }
    return {
      ...result,
    };
  } catch (err) {
    const error = err instanceof TypeError ? NETWORK_ERROR : readableError(err);

    return {
      data: null,
      error: {
        message: error,
      },
    };
  }
}
