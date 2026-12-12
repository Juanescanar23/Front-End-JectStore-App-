import { channel } from "node:diagnostics_channel";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  endRenderObservation, ms, observeRender, readNavigationSample, recordTiming, timingEnabled,
} from "./lib/storefront-experience/request-timing";

const requestStart = channel("http.server.request.start");
const scope = globalThis as typeof globalThis & { storefrontHttpTimingRegistered?: boolean };

export function registerStorefrontHttpTiming(): void {
  if (!timingEnabled() || scope.storefrontHttpTimingRegistered) return;
  scope.storefrontHttpTimingRegistered = true;

  requestStart.subscribe((message) => {
    const { request, response } = message as { request: IncomingMessage; response: ServerResponse };
    const sample = readNavigationSample(request.method, (request.url ?? "").split("?", 1)[0], (name) => {
      const value = request.headers[name];
      return typeof value === "string" ? value : undefined;
    });
    if (!sample) return;
    const render = observeRender(sample);
    if (!render) return;

    const started = performance.now();
    let headersAt: number | undefined;
    const writeHead = response.writeHead;
    // Node has a response-finish diagnostic channel but no header-commit
    // event. Observe the sampled response's normal writeHead once.
    response.writeHead = function (this: ServerResponse, ...args: unknown[]) {
      headersAt = performance.now();
      this.writeHead = writeHead;
      return Reflect.apply(writeHead, this, args);
    };

    response.once("close", () => {
      endRenderObservation(sample);
      if (sample.route.startsWith("preview_") && render.proxyEnd === undefined) return;
      const finish = performance.now();
      recordTiming(sample, {
        phase: "next_http",
        elapsed_ms: ms(started, finish),
        outcome: response.writableFinished ? "ok" : "aborted",
        status: headersAt === undefined ? undefined : response.statusCode,
        before_renderer_ms: render.proxyEnd !== undefined ? ms(started, render.proxyEnd) : undefined,
        renderer_to_headers_ms: render.proxyEnd !== undefined && headersAt !== undefined && headersAt >= render.proxyEnd
          ? ms(render.proxyEnd, headersAt) : undefined,
        renderer_to_finish_ms: render.proxyEnd !== undefined && response.writableFinished ? ms(render.proxyEnd, finish) : undefined,
      });
    });
  });
}
