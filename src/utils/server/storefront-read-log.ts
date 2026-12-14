import "server-only";

type StorefrontRead =
  | "DefaultChannel"
  | "GetPublicProductDetail"
  | "GetProductByUrlKey"
  | "GetProducts"
  | "HomeCategories"
  | "ReadStorefrontCustomerAccount"
  | "ReadStorefrontCustomerOrders"
  | "ThemeCustomization";

const errorTypes = new Set([
  "ApolloError", "Error", "ServerError", "ServerParseError", "StorefrontConnectionUnavailable",
  "StorefrontExperienceError", "StorefrontRateLimited", "TypeError",
]);
const graphqlCodes = new Set([
  "BAD_USER_INPUT", "FORBIDDEN", "GRAPHQL_PARSE_FAILED", "GRAPHQL_VALIDATION_FAILED",
  "INTERNAL_SERVER_ERROR", "STORE_PLAN_API_UNAVAILABLE", "UNAUTHENTICATED",
]);
const experienceCodes = new Set([
  "backend-unreachable", "backend-upgrade", "continuity-contract", "document-contract",
  "empty-response", "guest-cookie", "host", "legacy-contract", "missing-document",
  "missing-request-selection", "pin-base-changed", "pin-revision-changed", "request-release-changed",
  "response-contract", "response-json", "response-shape", "response-size", "response-type", "signing-key",
]);

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

export function logStorefrontReadFailure(operation: StorefrontRead, error: unknown): void {
  const failure = record(error);
  const network = record(failure.networkError);
  const candidateType = network.name ?? failure.name;
  const type = typeof candidateType === "string" && errorTypes.has(candidateType) ? candidateType : "UnknownError";
  const upstream = record(Array.isArray(failure.graphQLErrors) ? failure.graphQLErrors[0] : failure);
  const graphqlCode = record(upstream.extensions).code;
  const status = network.statusCode ?? failure.statusCode ?? failure.status;
  const code = typeof graphqlCode === "string" && graphqlCodes.has(graphqlCode) ? graphqlCode
    : type === "StorefrontExperienceError" && typeof failure.code === "string" && experienceCodes.has(failure.code) ? failure.code
    : typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599 ? "HTTP_" + status
    : type === "StorefrontConnectionUnavailable" ? "CONNECTION_UNAVAILABLE"
    : "READ_FAILED";
  console.error("Storefront read failed.", { operation, type, code });
}
