import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const appJs = fs.readFileSync(path.join(root, "homepage/js/app.js"), "utf8");
const projects = JSON.parse(
  fs.readFileSync(path.join(root, "homepage/projects.json"), "utf8")
);

function loadHomepage() {
  const document = {
    readyState: "complete",
    getElementById() {
      return null;
    },
    addEventListener() {},
  };
  const window = { Homepage: undefined, localStorage: memoryStorage() };
  window.document = document;
  const context = { window, document };
  vm.createContext(context);
  vm.runInContext(appJs, context);
  return context.window.Homepage;
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

test("projects.json lists known sibling apps with real hosts", () => {
  assert.ok(Array.isArray(projects));
  assert.ok(projects.length >= 3);
  const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
  assert.equal(byId["block-drop"].production, "https://blockdrop.7oas7er.com");
  assert.equal(byId["block-drop"].staging, "https://blockdrop-stg.7oas7er.com");
  assert.equal(byId["block-drop"].repository, "https://github.com/7oas7er/block-drop");
  assert.equal(byId.dressme.production, "https://dressme.7oas7er.com");
  assert.equal(byId.dressme.repository, "https://github.com/7oas7er/dressme");
  assert.equal(byId.netrunner.production, "https://netrunner.7oas7er.com");
  assert.equal(byId.netrunner.repository, "https://github.com/7oas7er/netrunner");
  assert.equal(byId["fuboot-tours"].production, "https://fuboot.7oas7er.com");
  assert.equal(byId["fuboot-tours"].staging, "https://fuboot-stg.7oas7er.com");
  assert.equal(
    byId["fuboot-tours"].repository,
    "https://github.com/7oas7er/fuboot-tours"
  );
  assert.equal(
    byId["long-way-home"].production,
    "https://longwayhome.7oas7er.com"
  );
  assert.equal(
    byId["long-way-home"].staging,
    "https://longwayhome-stg.7oas7er.com"
  );
  assert.equal(
    byId["long-way-home"].repository,
    "https://github.com/7oas7er/long-way-home"
  );
  assert.equal(
    byId["swiss-army-knife"].repository,
    "https://github.com/7oas7er/swiss-army-knife"
  );
  assert.equal(byId["swiss-army-knife"].production, undefined);
  assert.equal(byId["swiss-army-knife"].staging, undefined);
  for (const p of projects) {
    assert.ok(
      typeof p.description === "string" && p.description.length > 80,
      `${p.id} should have a multi-sentence description`
    );
  }
});

test("Homepage.renderProjects emits headline, description, and links", () => {
  const Homepage = loadHomepage();
  const html = Homepage.renderProjects([
    {
      id: "demo",
      name: "Demo <App>",
      description: "A & B. More detail here.",
      production: "https://example.com",
      staging: "https://stg.example.com",
      repository: "https://github.com/example/demo",
    },
  ]);
  assert.match(html, /<h2>/);
  assert.match(html, /Demo &lt;App&gt;/);
  assert.match(html, /A &amp; B\. More detail here\./);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.match(html, /href="https:\/\/stg\.example\.com"/);
  assert.match(html, /href="https:\/\/github\.com\/example\/demo"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, />production</);
  assert.match(html, />staging</);
  assert.match(html, />repository</);
  assert.match(html, /<font face="Verdana/);
  assert.doesNotMatch(html, /<tr[\s>]/);
  assert.doesNotMatch(html, /<table[\s>]/);
});

test("Homepage.renderProjects omits missing production and staging links", () => {
  const Homepage = loadHomepage();
  const html = Homepage.renderProjects([
    {
      id: "local-only",
      name: "Local Only",
      description: "A private desktop tool with no public web host yet.",
      repository: "https://github.com/example/local-only",
    },
  ]);
  assert.match(html, />repository</);
  assert.match(html, /href="https:\/\/github\.com\/example\/local-only"/);
  assert.doesNotMatch(html, />production</);
  assert.doesNotMatch(html, />staging</);
});

test("Homepage.bumpVisitorCounter increments local storage", () => {
  const Homepage = loadHomepage();
  const store = memoryStorage();
  assert.equal(Homepage.bumpVisitorCounter(store), "000001");
  assert.equal(Homepage.bumpVisitorCounter(store), "000002");
});
