const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");

function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log("ok  " + name);
    })
    .catch((err) => {
      console.error("fail  " + name);
      console.error(err);
      process.exitCode = 1;
    });
}

function navLabels(html) {
  return [...html.matchAll(/<nav\b[^>]*aria-label="([^"]+)"[^>]*>/g)].map((match) => match[1]);
}

function loadServiceWorker(fetchImpl) {
  const listeners = {};
  const stored = new Map();
  const cache = {
    addAll: async () => {},
    put: async (request, response) => {
      stored.set(request.url, response);
    },
    match: async (request) => stored.get(request.url),
  };
  const caches = {
    open: async () => cache,
    match: async (request) => stored.get(request.url),
    keys: async () => ["macro-planner-v2"],
    delete: async () => true,
  };
  const self = {
    location: { origin: "https://example.test" },
    addEventListener: (type, handler) => {
      listeners[type] = handler;
    },
    skipWaiting: () => {},
    clients: { claim: () => {} },
  };
  const source = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  vm.runInNewContext(source, {
    self,
    caches,
    fetch: fetchImpl,
    URL,
    Promise,
    console,
  });
  return { listeners, stored, source };
}

function makeResponse({ ok, status, type }) {
  const response = {
    ok,
    status,
    type: type || "basic",
    clone() {
      return makeResponse({ ok, status, type });
    },
  };
  return response;
}

async function dispatchFetch(listeners, request, responseOrError) {
  let responded;
  const event = {
    request,
    respondWith(value) {
      responded = Promise.resolve(value);
    },
  };
  listeners.fetch(event);
  if (!responded) return { handled: false, stored: false };
  const result = await responded;
  return { handled: true, result };
}

async function run() {
  await test("nav landmarks have distinct descriptive aria-labels", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const labels = navLabels(html);
    assert.strictEqual(labels.length, 2, "page should keep both nav elements");
    assert.ok(labels[0] && labels[1], "each nav should have an aria-label");
    assert.notStrictEqual(labels[0], labels[1], "nav aria-labels should be distinct");
    assert.ok(
      labels.every((label) => label.toLowerCase() !== "primary"),
      "generic duplicate Primary labels should be replaced"
    );
    const joined = labels.join(" ").toLowerCase();
    assert.ok(/tab/.test(joined), "labels should describe the tab navigation");
  });

  await test("service worker cache version is bumped", () => {
    const source = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
    assert.match(source, /const CACHE = "macro-planner-v3"/);
  });

  await test("runtime cache stores same-origin GET responses that are ok", async () => {
    const request = { method: "GET", url: "https://example.test/app.js" };
    const { listeners, stored } = loadServiceWorker(async () =>
      makeResponse({ ok: true, status: 200, type: "basic" })
    );
    await dispatchFetch(listeners, request);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.ok(stored.has(request.url), "ok same-origin GET should be cached");
  });

  await test("runtime cache skips non-GET, cross-origin, opaque, and error responses", async () => {
    const cases = [
      {
        name: "POST",
        request: { method: "POST", url: "https://example.test/app.js" },
        response: makeResponse({ ok: true, status: 200 }),
      },
      {
        name: "cross-origin",
        request: { method: "GET", url: "https://cdn.example.net/lib.js" },
        response: makeResponse({ ok: true, status: 200, type: "cors" }),
      },
      {
        name: "opaque",
        request: { method: "GET", url: "https://example.test/opaque" },
        response: makeResponse({ ok: false, status: 0, type: "opaque" }),
      },
      {
        name: "404",
        request: { method: "GET", url: "https://example.test/missing.js" },
        response: makeResponse({ ok: false, status: 404, type: "basic" }),
      },
    ];

    for (const item of cases) {
      const { listeners, stored } = loadServiceWorker(async () => item.response);
      await dispatchFetch(listeners, item.request);
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.strictEqual(
        stored.has(item.request.url),
        false,
        item.name + " should not be stored in the runtime cache"
      );
    }
  });

  await test("offline fetch falls back to the cached app shell", async () => {
    const request = { method: "GET", url: "https://example.test/index.html" };
    const cached = makeResponse({ ok: true, status: 200 });
    const { listeners, stored } = loadServiceWorker(async () => {
      throw new Error("offline");
    });
    stored.set(request.url, cached);
    const outcome = await dispatchFetch(listeners, request);
    assert.strictEqual(outcome.handled, true);
    assert.strictEqual(outcome.result, cached);
  });

  if (!process.exitCode) {
    console.log("all cleanup tests passed");
  }
}

run();
