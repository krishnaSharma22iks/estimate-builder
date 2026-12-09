import assert from "node:assert/strict";
import { test } from "node:test";
import resolveDatabaseUrl from "../src/config/resolveDatabaseUrl.js";

test("resolveDatabaseUrl makes legacy SSL aliases explicit without changing their current behavior", async () => {
  const resolved = new URL(
    await resolveDatabaseUrl(
      "postgresql://db.example.test/estimate?sslmode=require&hostaddr=192.0.2.1"
    )
  );

  assert.equal(resolved.searchParams.get("sslmode"), "verify-full");
  assert.equal(resolved.searchParams.get("hostaddr"), "192.0.2.1");
});

test("resolveDatabaseUrl preserves explicit libpq-compatible SSL mode", async () => {
  const resolved = new URL(
    await resolveDatabaseUrl(
      "postgresql://db.example.test/estimate?sslmode=require&uselibpqcompat=true&hostaddr=192.0.2.1"
    )
  );

  assert.equal(resolved.searchParams.get("sslmode"), "require");
  assert.equal(resolved.searchParams.get("uselibpqcompat"), "true");
});
