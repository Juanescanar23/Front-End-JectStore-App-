/**
 * The buyer always reads a Spanish, actionable sentence. Server messages that already come in
 * Spanish pass through; the generic English fallbacks of the HTTP/GraphQL layers never reach the screen.
 */
export const STOREFRONT_GENERIC_ERROR = "No pudimos completar este paso. Revisa tus datos e inténtalo de nuevo.";
export const STOREFRONT_NETWORK_ERROR = "No pudimos conectar con la tienda. Revisa tu conexión e inténtalo de nuevo.";

const NETWORK = /^(failed to fetch|network ?error|load failed|networkerror when attempting to fetch resource\.?|fetch failed)$/i;
const GENERIC_ENGLISH = /^(an unexpected error occurred\.?|unknown error|something went wrong\.?|internal server error|bad request|unprocessable (content|entity)|forbidden|unauthorized|not found|service unavailable)$/i;
const LARAVEL_REQUIRED = /^the [\w .-]+ field is required\.?$/i;
const LARAVEL_ENGLISH = /^the [\w .-]+ (field )?(must|may|format|is invalid|has already been taken|should)/i;

function pick(value: unknown, depth = 0): string {
  if (depth > 4 || value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return pick(value[0], depth + 1);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.message === "string") return record.message;
    for (const key of ["error", "errors", "cause", "debugMessage"]) {
      if (key in record) {
        const found = pick(record[key], depth + 1);
        if (found) return found;
      }
    }
  }
  return "";
}

export function storefrontErrorMessage(error: unknown, fallback: string = STOREFRONT_GENERIC_ERROR): string {
  const message = pick(error).replace(/\s+/g, " ").trim();
  if (!message || message.length > 300) return fallback;
  if (NETWORK.test(message)) return STOREFRONT_NETWORK_ERROR;
  if (LARAVEL_REQUIRED.test(message)) return "Completa todos los campos obligatorios.";
  if (GENERIC_ENGLISH.test(message) || LARAVEL_ENGLISH.test(message)) return fallback;
  return message;
}

/** Plain GraphQL error objects (not Error instances) carry the server's validation text. */
export function isPlainGraphqlError(error: unknown): boolean {
  return error !== null && typeof error === "object" && !(error instanceof Error)
    && typeof (error as Record<string, unknown>).message === "string";
}
