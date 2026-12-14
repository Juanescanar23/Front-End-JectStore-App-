export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.JECTSTORE_PERF_START) {
    const { registerStorefrontHttpTiming } = await import("./instrumentation.storefront");
    registerStorefrontHttpTiming();
  }
}
