import { createHash, randomBytes } from "node:crypto";

const QA_HOST = "qa-cafe.staging.jectstore.com";
export const SAMPLE_HEADER = "x-jectstore-perf";
export const CALL_HEADER = "x-jectstore-perf-call";
export const ROUTE_HEADER = "x-jectstore-perf-route";
export type StorefrontRoute = "home" | "search" | "product" | "preview_home" | "preview_product";
export type RequestSample = { nonce: string; route: StorefrontRoute };

export function timingEnabled(): boolean {
  const start = process.env.JECTSTORE_PERF_START ?? "";
  if (!/^[0-9]{10}$/.test(start)) return false;
  const age = Math.floor(Date.now() / 1000) - Number(start);
  return age >= 0 && age < 900;
}

export function storefrontRoute(path: string): StorefrontRoute | undefined {
  if (path === "/") return "home";
  if (path === "/__storefront-next-published-preview"
    || path === "/__storefront-next-preview" || path === "/__storefront-next-preview/") return "preview_home";
  if (path === "/__storefront-next-product-preview") return "preview_product";
  if (/^\/search(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(path)) return "search";
  if (/^\/product\/[a-zA-Z0-9_-]+\/?$/.test(path)) return "product";
}

export function readSample(
  host: string | null | undefined, nonce: string | null | undefined, route: string | null | undefined,
): RequestSample | undefined {
  if (!timingEnabled() || host?.toLowerCase() !== QA_HOST || !nonce || !/^[a-f0-9]{32}$/.test(nonce)) return;
  if (route === "home" || route === "search" || route === "product" || route === "preview_home" || route === "preview_product") {
    return { nonce, route };
  }
}

export function readNavigationSample(
  method: string | undefined, path: string, header: (name: string) => string | null | undefined,
): RequestSample | undefined {
  if (method !== "GET" || header("rsc") || header("next-router-prefetch") || header("sec-purpose") || header("purpose")) return;
  return readSample(header("host"), header(SAMPLE_HEADER), storefrontRoute(path));
}

export function outboundSample(headers: Headers, sample: RequestSample): string {
  const call = randomBytes(16).toString("hex");
  headers.set(SAMPLE_HEADER, sample.nonce);
  headers.set(CALL_HEADER, call);
  return opaqueId(call);
}

function opaqueId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

type TimingEvent =
  | { phase: "experience" | "graphql"; elapsed_ms: number; outcome: "ok" | "error"; backend_call: boolean }
  | { phase: "experience_http" | "graphql_http" | "preview_http"; elapsed_ms: number; outcome: "ok" | "error"; call_id: string; status?: number; variant?: PreviewVariant; failure?: "timeout" | "transport" }
  | { phase: "next_http"; elapsed_ms: number; status?: number; outcome: "ok" | "aborted"; before_renderer_ms?: number; renderer_to_headers_ms?: number; renderer_to_finish_ms?: number };

export function recordTiming(sample: RequestSample, timing: TimingEvent): void {
  process.stdout.write(JSON.stringify({
    event: "storefront_request_timing",
    runtime: "next",
    route: sample.route,
    trace_id: opaqueId(sample.nonce),
    ended_at_ms: Date.now(),
    ...timing,
  }) + "\n");
}

export function ms(start: number, end = performance.now()): number {
  return Math.round(Math.max(0, end - start) * 100) / 100;
}

export async function timeRead<T>(
  sample: RequestSample, phase: "experience" | "graphql", send: () => Promise<T>, backendCall: () => boolean,
): Promise<T> {
  const start = performance.now();
  let outcome: "ok" | "error" = "error";
  try {
    const result = await send();
    outcome = "ok";
    return result;
  } finally {
    recordTiming(sample, { phase, elapsed_ms: ms(start), outcome, backend_call: backendCall() });
  }
}

export type PreviewVariant = "published" | "draft";

export async function timeBackend(
  sample: RequestSample, phase: "experience_http" | "graphql_http" | "preview_http", headers: Headers, send: () => Promise<Response>,
  preview?: { variant: PreviewVariant; signal?: AbortSignal | null },
): Promise<Response> {
  const callId = outboundSample(headers, sample);
  const start = performance.now();
  let status: number | undefined;
  try {
    const response = await send();
    status = response.status;
    return response;
  } finally {
    recordTiming(sample, {
      phase, elapsed_ms: ms(start), outcome: status && status < 400 ? "ok" : "error",
      call_id: callId, status, variant: preview?.variant,
      failure: preview && status === undefined
        ? (preview.signal?.aborted && preview.signal.reason?.name === "TimeoutError" ? "timeout" : "transport")
        : undefined,
    });
  }
}

// Only the HTTP observer owns entries. The proxy marks the transition to
// App Router on the same process, if the request is still active.
type RenderTiming = { proxyEnd?: number };
const timings = globalThis as typeof globalThis & { storefrontRenderTimings?: Map<string, RenderTiming> };

export function observeRender(sample: RequestSample): RenderTiming | undefined {
  const active = timings.storefrontRenderTimings ??= new Map();
  if (active.size >= 64 || active.has(sample.nonce)) return;
  const timing: RenderTiming = {};
  active.set(sample.nonce, timing);
  return timing;
}

export function markRendererStart(sample: RequestSample): void {
  const timing = timings.storefrontRenderTimings?.get(sample.nonce);
  if (timing) timing.proxyEnd = performance.now();
}

export function endRenderObservation(sample: RequestSample): void {
  timings.storefrontRenderTimings?.delete(sample.nonce);
}
