import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { experience } from "./fixtures/storefront-experience.mjs";

const host = "qa-cafe.staging.jectstore.com";
const nonce = () => randomBytes(16).toString("hex");
const fingerprint = (value) => createHash("sha256").update(value).digest("hex").slice(0, 32);
const hops = [];
let revision = randomBytes(4).readUInt32BE() + 1;

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

const provider = createServer(async (req, res) => {
  for await (const chunk of req) assert.ok(chunk.length <= 65536);
  const type = req.url === "/api/storefront/experience" ? "experience" : "graphql";
  hops.push({ type, sample: req.headers["x-jectstore-perf"], call: req.headers["x-jectstore-perf-call"] });
  const catalog = {
    data: [{
      __typename: "Product", id: "1", sku: "QA-PERF", name: "QA Producto", urlKey: "qa-producto", type: "simple",
      price: "100", isSaleable: true, images: [], cacheBaseImage: [], cacheGalleryImages: [], categories: [], variants: [],
    }],
    paginatorInfo: { total: 1, count: 1, currentPage: 1, lastPage: 1 },
  };
  const data = type === "experience" ? experience({ published_revision_id: revision }) : { data: {
    getDefaultChannel: {
      id: "1", name: "QA", description: "QA", defaultLocale: { code: "es" },
      baseCurrency: { code: "MXN", symbol: "$" }, homeSeo: { metaTitle: "QA", metaDescription: "QA" },
    },
    allProducts: catalog, products: catalog, homeCategories: [], categories: [],
  } };
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
});
let child;
let output;

async function query(port, path, sample, target = host, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1", port, path,
      headers: { Host: target, "X-JectStore-Client-IP": "203.0.113.42", "X-JectStore-Perf": sample, ...extraHeaders },
    }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(20000, () => req.destroy(new Error("Timed out waiting for the local Next response")));
    req.end();
  });
}

async function start(startedAt) {
  const portProbe = createServer();
  const port = await listen(portProbe);
  await new Promise(resolve => portProbe.close(resolve));
  output = "";
  child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], {
    env: {
      PATH: process.env.PATH, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
      BAGISTO_SERVER_ENDPOINT: `http://127.0.0.1:${providerPort}`,
      STOREFRONT_BACKEND_ORIGIN: `http://127.0.0.1:${providerPort}`,
      STOREFRONT_EXPERIENCES_ENABLED: "true",
      STOREFRONT_EXPERIENCE_HOST_POLICY: "backend-registered",
      STOREFRONT_RUNTIME_SIGNING_KEY: randomBytes(32).toString("hex"),
      JECTSTORE_PERF_START: startedAt,
    }, stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  for (let attempt = 0; attempt < 100 && !output.includes("Ready in") && child.exitCode === null; attempt++) await wait(100);
  assert.match(output, /Ready in/);
  return port;
}

async function stop() {
  if (child?.exitCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await exited;
  }
}

function records(sample) {
  return output.split("\n")
    .filter(line => line.startsWith('{"event":"storefront_request_timing",'))
    .map(line => JSON.parse(line))
    .filter(row => row.trace_id === fingerprint(sample));
}

const providerPort = await listen(provider);
try {
  const disabledSample = nonce();
  const off = await start("");
  assert.equal((await query(off, "/", disabledSample)).status, 200);
  assert.equal(records(disabledSample).length, 0);
  assert.ok(hops.every(hop => hop.sample !== disabledSample));
  await stop();

  revision++;
  const port = await start(String(Math.floor(Date.now() / 1000)));
  // Next installs the Node registration with its first App Router response.
  assert.equal((await query(port, "/robots.txt", "")).status, 200);
  const home = nonce();
  const response = await query(port, "/", home);
  assert.equal(response.status, 200);
  assert.ok(Object.keys(response.headers).every(name => !name.startsWith("x-jectstore-perf")));
  const second = nonce();
  await query(port, "/", second);
  const search = nonce();
  assert.equal((await query(port, "/search?q=private-fixture-token", search)).status, 200);
  const product = nonce();
  assert.equal((await query(port, "/product/qa-producto", product)).status, 200);
  const outside = nonce();
  await query(port, "/", outside, "outside.example.test");
  const prefetch = nonce();
  await query(port, "/", prefetch, host, { "Sec-Purpose": "prefetch" });

  const sampled = records(home);
  const http = sampled.find(row => row.phase === "next_http");
  assert.ok(http?.renderer_to_headers_ms >= 0 && http.renderer_to_finish_ms >= http.renderer_to_headers_ms,
    `Built Next connects the proxy and native HTTP clock: ${JSON.stringify(sampled)}`);
  assert.equal(http.status, 200);
  assert.ok(sampled.some(row => row.phase === "experience" && row.backend_call));
  assert.ok(sampled.some(row => row.phase === "graphql" && row.backend_call));
  for (const type of ["experience", "graphql"]) {
    const hop = hops.find(item => item.type === type && item.sample === home);
    assert.match(hop?.call ?? "", /^[a-f0-9]{32}$/);
    assert.ok(sampled.some(row => row.phase === `${type}_http` && row.call_id === fingerprint(hop.call)));
  }
  assert.ok(records(second).some(row => row.phase === "experience" && row.backend_call === false));
  assert.ok(records(search).some(row => row.route === "search" && row.phase === "next_http"));
  assert.ok(records(product).some(row => row.route === "product" && row.renderer_to_headers_ms >= 0));
  assert.ok(!JSON.stringify(records(search)).includes("private-fixture-token"));
  assert.equal(records(outside).length, 0);
  assert.equal(records(prefetch).length, 0);
  assert.ok(hops.every(hop => hop.sample !== outside && hop.sample !== prefetch));
  console.log("Next HTTP timing PASS: disabled default, renderer, experience reuse, correlated GraphQL, route scope and private fields.");
} finally {
  await stop();
  provider.close();
  provider.closeAllConnections();
}
