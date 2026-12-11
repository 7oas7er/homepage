import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const healthPath = join(root, "homepage/api/health");

test("static /api/health JSON matches synthetics contract", () => {
  const body = JSON.parse(readFileSync(healthPath, "utf8"));
  assert.equal(body.ok, true);
  assert.equal(body.service, "homepage");
  assert.equal(body.path, "/api/health");
});
