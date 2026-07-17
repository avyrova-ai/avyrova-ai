import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
async function render(pathname) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${pathname}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${pathname}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server handles every product route", async () => {
  const routes = ["/dashboard","/conversations","/leads","/appointments","/customers","/services","/knowledge-base","/analytics","/integrations","/settings"];
  for (const route of routes) {
    const response = await render(route);
    if (response.status === 307) {
      assert.match(response.headers.get("location") ?? "", /\/login(?:\?|$)/, route);
      continue;
    }
    assert.equal(response.status, 200, route);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
    const html = await response.text();
    assert.match(html, /Avyrova/);
  }
});

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (["node_modules","dist",".git",".next",".open-next",".vinext",".wrangler"].includes(entry.name)) continue;
    const url = new URL(`${entry.name}${entry.isDirectory()?"/":""}`, directory);
    if (entry.isDirectory()) files.push(...await sourceFiles(url));
    else if (/\.(?:ts|tsx|md|json)$/.test(entry.name) && entry.name !== "package-lock.json") files.push(url);
  }
  return files;
}

test("source uses one final product identity", async () => {
  const files = await sourceFiles(root);
  const contents = await Promise.all(files.map(file => readFile(file,"utf8")));
  assert.doesNotMatch(contents.join("\n"), /Lead\s*Pilot|\bLia\b/i);
  assert.match(contents.join("\n"), /Every lead answered\. Every opportunity captured\./);
});
