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
const panelCookie = "qa_panel_session=fixture";
const panelHeaders = {
  Cookie: panelCookie, "X-JectStore-Panel-Preview": "1", "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty",
};
const realPanelHeaders = { ...panelHeaders, "X-JectStore-Panel-Preview-Protocol": "2" };
const privateHome = "/__storefront-next-published-preview";
const draftHome = "/__storefront-next-preview";
const privateProduct = "/__storefront-next-product-preview";
const signature = "a".repeat(64);
const session = "b".repeat(64);

function previewPath(path, product, draft = false) {
  const query = new URLSearchParams({
    tenant: "fixture", host, actor: "1", session, revision: String(revision),
    expires: String(Math.floor(Date.now() / 1000) + 60), signature,
  });
  if (product) query.set("product", String(product));
  if (draft) query.set("draft", "1");
  return `${path}?${query}`;
}

function draftHomePath(panel = true) {
  const query = new URLSearchParams({
    tenant: "fixture", host, actor: "1", session, channel: "default", locale: "es", page: "0",
    version: "1", expires: String(Math.floor(Date.now() / 1000) + 60), signature,
  });
  if (panel) query.set("panel", "1");
  else query.set("proposal", "fixture-proposal");
  return `${draftHome}?${query}`;
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

const provider = createServer(async (req, res) => {
  for await (const chunk of req) assert.ok(chunk.length <= 65536);
  const url = new URL(req.url, "http://fixture.invalid");
  if (url.pathname === "/api/storefront/next-preview") {
    hops.push({ type: "draft_home", sample: req.headers["x-jectstore-perf"], call: req.headers["x-jectstore-perf-call"] });
    if (req.headers.host !== host || req.headers.cookie !== panelCookie
      || url.searchParams.get("signature") !== signature || url.searchParams.get("session") !== session) {
      res.writeHead(403).end();
      return;
    }
    const isPanel = url.searchParams.get("panel") === "1";
    const body = experience({ preview: true, published_revision_id: null, editor_preview: !isPanel });
    body.data.document.sections[1].settings.title = "Portada QA en borrador";
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
    return;
  }
  if (url.pathname === "/api/storefront/next-published-preview/home" || url.pathname === "/api/storefront/next-published-preview/product") {
    const isProduct = url.pathname.endsWith("/product");
    const type = isProduct ? "preview_product" : "preview_home";
    hops.push({ type, sample: req.headers["x-jectstore-perf"], call: req.headers["x-jectstore-perf-call"] });
    if (req.headers.host !== host || req.headers.cookie !== panelCookie || url.searchParams.get("signature") !== signature
      || url.searchParams.get("session") !== session || url.searchParams.get("revision") !== String(revision)) {
      res.writeHead(403).end();
      return;
    }
    const id = Number(url.searchParams.get("product"));
    if (id === 404) {
      res.writeHead(404).end();
      return;
    }
    if (id === 504) {
      await wait(5500);
      if (res.destroyed) return;
    }
    const draft = {
      id, name: "QA ficha en borrador", type: "simple", short_description: "QA", description_html: "",
      price: { amount: "100", currency: "MXN" }, media: [],
    };
    const product = !isProduct ? null : url.searchParams.has("draft") ? { id, draft } : { id, slug: "qa-producto" };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(experience({ published_revision_id: revision, preview: true, product })));
    return;
  }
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
      let html = "";
      res.setEncoding("utf8");
      res.on("data", chunk => { html += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, html }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.setTimeout(20000, () => req.destroy(new Error("Timed out waiting for the local Next response")));
    req.end();
  });
}

async function checkOutfitDisplay(port, html, expected) {
  const stylesheets = [...html.matchAll(/<link\b(?=[^>]*\brel="stylesheet")[^>]*\bhref="(\/_next\/static\/[^"]+)"/g)]
    .map(match => match[1].replaceAll("&amp;", "&"));
  const sheets = await Promise.all(stylesheets.map(path => query(port, path, "")));
  assert.ok(sheets.every(sheet => sheet.status === 200));
  const inline = [...html.matchAll(/<style\b[^>]*>([^<]*)<\/style>/g)].map(match => match[1]);
  const display = new Set();
  for (const css of [...inline, ...sheets.map(sheet => sheet.html)]) {
    for (const face of css.matchAll(/@font-face\s*\{[^}]+\}/gi)) {
      if (!/font-family:\s*["']?Outfit(?: Panel Preview)?["']?\s*;/i.test(face[0])) continue;
      const mode = face[0].match(/font-display:\s*([a-z-]+)/i)?.[1];
      if (mode) display.add(mode);
    }
  }
  assert.deepEqual([...display].sort(), expected);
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

async function recordsAfterResponseClose(sample) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const events = records(sample);
    if (events.some(row => row.phase === "next_http")) return events;
    await wait(10);
  }
  return records(sample);
}

const providerPort = await listen(provider);
try {
  const disabledSample = nonce();
  const off = await start("");
  assert.equal((await query(off, "/", disabledSample)).status, 200);
  assert.equal(records(disabledSample).length, 0);
  assert.ok(hops.every(hop => hop.sample !== disabledSample));
  const disabledPreview = nonce();
  assert.match((await query(off, previewPath(privateHome), disabledPreview, host, panelHeaders)).html, /Productos editoriales/);
  assert.equal(records(disabledPreview).length, 0);
  assert.ok(hops.every(hop => hop.sample !== disabledPreview));
  const disabledDraft = nonce();
  assert.match((await query(off, draftHomePath(), disabledDraft, host, panelHeaders)).html, /Portada QA en borrador/);
  assert.ok(hops.every(hop => hop.sample !== disabledDraft));
  await stop();
  assert.equal(records(disabledDraft).length, 0);

  revision++;
  const port = await start(String(Math.floor(Date.now() / 1000)));
  // Next installs the Node registration with its first App Router response.
  assert.equal((await query(port, "/robots.txt", "")).status, 200);
  const home = nonce();
  const response = await query(port, "/", home);
  assert.equal(response.status, 200);
  assert.ok(Object.keys(response.headers).every(name => !name.startsWith("x-jectstore-perf")));
  const fontPath = response.html.match(/href="(\/_next\/static\/media\/[^"?]+\.woff2(?:\?[^"]*)?)"/)?.[1]
    ?? response.headers.link?.match(/<(\/_next\/static\/media\/[^>?]+\.woff2(?:\?[^>]*)?)>/)?.[1];
  assert.ok(fontPath, "The built storefront preloads its font");
  const font = await query(port, fontPath, "", host, { Origin: "null", "Sec-Fetch-Site": "cross-site" });
  assert.equal(font.status, 200);
  assert.match(font.headers["content-type"], /^font\/woff2/);
  assert.equal(font.headers["access-control-allow-origin"], "*");
  assert.equal(font.headers["access-control-allow-credentials"], undefined);
  await checkOutfitDisplay(port, response.html, ["optional"]);
  assert.ok(!/<body[^>]*\bdata-panel-preview-font=/.test(response.html), "The public body has no preview font marker");
  for (const subset of ["latin", "latin-ext"]) {
    const asset = await query(port, `/fonts/panel-preview/v1/outfit-${subset}.woff2`, "", host,
      { Origin: "null", "Sec-Fetch-Site": "cross-site" });
    assert.equal(asset.status, 200);
    assert.match(asset.headers["content-type"], /^font\/woff2/);
    assert.equal(asset.headers["access-control-allow-origin"], "*");
    assert.equal(asset.headers["access-control-allow-credentials"], undefined);
  }
  const forgedPanel = await query(port, "/", "", host, realPanelHeaders);
  assert.equal(forgedPanel.status, 200);
  await checkOutfitDisplay(port, forgedPanel.html, ["optional"]);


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

  for (const [path, id, draft, route, title] of [
    [privateHome, undefined, false, "preview_home", /Productos editoriales/],
    [privateProduct, 1, false, "preview_product", /QA Producto/],
    [privateProduct, 1, true, "preview_product", /QA ficha en borrador/],
  ]) {
    const trace = nonce();
    const preview = await query(port, previewPath(path, id, draft), trace, host, realPanelHeaders);
    assert.equal(preview.status, 200);
    assert.match(preview.html, title);
    assert.match(preview.html, /data-panel-preview-font=""/);
    await checkOutfitDisplay(port, preview.html, ["optional", "swap"]);
    assert.match(preview.headers["cache-control"], /no-store/);
    assert.equal(preview.headers["x-frame-options"], "SAMEORIGIN");
    assert.ok(Object.keys(preview.headers).every(name => !name.startsWith("x-jectstore-perf")));
    const events = await recordsAfterResponseClose(trace);
    const sent = hops.find(item => item.type === route && item.sample === trace);
    assert.match(sent?.call ?? "", /^[a-f0-9]{32}$/);
    assert.ok(events.some(row => row.route === route && row.phase === "preview_http" && row.status === 200
      && row.variant === (draft ? "draft" : "published") && row.call_id === fingerprint(sent.call)));
    assert.ok(events.some(row => row.route === route && row.phase === "next_http" && row.renderer_to_headers_ms >= 0),
      `Expected the private renderer and HTTP response to correlate: ${JSON.stringify(events)}`);
    const log = JSON.stringify(events);
    assert.ok([signature, session, panelCookie, path, trace].every(value => !log.includes(value)));
  }

  const draftTrace = nonce();
  const draft = await query(port, draftHomePath(), draftTrace, host, realPanelHeaders);
  assert.equal(draft.status, 200);
  assert.match(draft.html, /Portada QA en borrador/);
  await checkOutfitDisplay(port, draft.html, ["optional", "swap"]);
  assert.match(draft.headers["content-security-policy"], /frame-ancestors 'self'/);
  assert.match(draft.headers["cache-control"], /no-store/);
  assert.ok(Object.keys(draft.headers).every(name => !name.startsWith("x-jectstore-perf")));
  const draftEvents = await recordsAfterResponseClose(draftTrace);
  const sentDraft = hops.find(item => item.type === "draft_home" && item.sample === draftTrace);
  assert.match(sentDraft?.call ?? "", /^[a-f0-9]{32}$/);
  assert.ok(draftEvents.some(row => row.route === "preview_home" && row.phase === "preview_http" && row.status === 200
    && row.variant === "draft" && row.call_id === fingerprint(sentDraft.call)));
  assert.ok(draftEvents.some(row => row.route === "preview_home" && row.phase === "next_http" && row.renderer_to_headers_ms >= 0));
  assert.ok([signature, session, panelCookie, draftHome, draftTrace].every(value => !JSON.stringify(draftEvents).includes(value)));

  const legacyPanel = await query(port, previewPath(privateHome), "", host, panelHeaders);
  assert.equal(legacyPanel.status, 200);
  await checkOutfitDisplay(port, legacyPanel.html, ["optional"]);

  const editorTrace = nonce();
  const beforeEditor = hops.length;
  const editor = await query(port, draftHomePath(false), editorTrace, host, realPanelHeaders);
  assert.equal(editor.status, 200);
  assert.match(editor.html, /Portada QA en borrador/);
  await checkOutfitDisplay(port, editor.html, ["optional"]);
  assert.ok(hops.slice(beforeEditor).some(hop => hop.type === "draft_home" && hop.sample === undefined));

  const rejectedDraft = nonce();
  const beforeRejectedDraft = hops.length;
  assert.equal((await query(port, draftHomePath(), rejectedDraft, host, { Cookie: panelCookie })).status, 404);
  assert.equal(hops.length, beforeRejectedDraft);

  const rejected = nonce();
  assert.equal((await query(port, previewPath(privateHome), rejected)).status, 404);
  assert.equal(records(rejected).length, 0);
  assert.ok(hops.every(hop => hop.sample !== rejected));

  const missing = nonce();
  await query(port, previewPath(privateProduct, 404), missing, host, panelHeaders);
  const expired = nonce();
  await query(port, previewPath(privateProduct, 504), expired, host, panelHeaders);
  assert.ok(records(missing).some(row => row.phase === "preview_http" && row.status === 404 && !row.failure));
  assert.ok(records(expired).some(row => row.phase === "preview_http" && row.status === undefined && row.failure === "timeout"));
  assert.equal(records(editorTrace).length, 0);
  assert.equal(records(rejectedDraft).length, 0);
  assert.ok(hops.every(hop => hop.sample !== editorTrace));
  console.log("Next HTTP timing PASS: public rendering, published and draft home and product, excluded editor, privacy, origin 404 and timeout.");
} finally {
  await stop();
  provider.close();
  provider.closeAllConnections();
}
