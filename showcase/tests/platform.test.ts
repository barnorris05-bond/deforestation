import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { allowedSubtabs, allowedTabs, findTab, NAVIGATION } from "@/config/navigationConfig";
import { can, isRole, PERMISSIONS, ROLE_PERMISSIONS, ROLES } from "@/config/rbac";
import { ApiError, assertSameOrigin } from "@/server/api";
import { diffSnapshots } from "@/server/diff";
import { csvCell } from "@/server/exporter";
import { hashPassword, verifyPassword } from "@/server/password";
import { computeTier } from "@/server/signals";

test("rbac matrix gates roles and navigation", () => {
  assert.equal(isRole("owner"), true);
  assert.equal(isRole("intern"), false);
  assert.equal(PERMISSIONS.length, 10);
  assert.equal(ROLES.filter((role) => can(role, "billing:manage")).join(","), "owner");
  assert.equal(can("admin", "billing:manage"), false);
  assert.equal(can("viewer", "run:execute"), false);
  assert.equal(can("viewer", "project:write"), false);
  assert.equal(can("viewer", "app:read"), true);
  assert.equal(ROLE_PERMISSIONS.viewer.size, 1);
  assert.equal(can("builder", "member:manage"), false);
  assert.equal(can("analyst", "data:export"), true);

  assert.equal(NAVIGATION.length, 6);
  assert.equal(NAVIGATION.flatMap((t) => t.subtabs).length, 24);
  assert.deepEqual(allowedSubtabs(findTab("settings")!, "viewer"), []);
  assert.equal(allowedTabs("viewer").some((t) => t.id === "settings"), false);
  assert.equal(allowedSubtabs(findTab("overview")!, "viewer").some((s) => s.id === "launch"), false);
  assert.equal(allowedSubtabs(findTab("overview")!, "viewer").length, 3);
  assert.equal(allowedSubtabs(findTab("overview")!, "owner").length, 4);
});

test("signal tiers follow first-party, volume and fit rules", () => {
  assert.equal(computeTier(true, 0, false), 1);
  assert.equal(computeTier(false, 2, false), 1);
  assert.equal(computeTier(false, 1, false), 2);
  assert.equal(computeTier(false, 0, true), 2);
  assert.equal(computeTier(false, 0, false), 3);
});

test("csv cells escape spreadsheet formulas and quotes", () => {
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("+SUM(A1)"), "'+SUM(A1)");
  assert.equal(csvCell("-5"), "'-5");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("line\nbreak"), '"line\nbreak"');
  assert.equal(csvCell(null), "");
});

test("snapshot diff reports added, removed and changed keys", () => {
  const result = diffSnapshots(
    [{ key: "a", value: "1" }, { key: "b", value: "1" }],
    [{ key: "a", value: "2" }, { key: "c", value: "1" }],
  );
  assert.deepEqual(result.added, [{ key: "c", value: "1" }]);
  assert.deepEqual(result.removed, [{ key: "b", value: "1" }]);
  assert.deepEqual(result.changed, [{ key: "a", value: "2", previous: "1" }]);
});

test("password hashes verify with scrypt and reject wrong input", async () => {
  const hash = await hashPassword("correct horse battery");
  assert.equal(hash.split(".").length, 2);
  assert.equal(await verifyPassword("correct horse battery", hash), true);
  assert.equal(await verifyPassword("wrong", hash), false);
  assert.equal(await verifyPassword("anything", "malformed"), false);
  const second = await hashPassword("correct horse battery");
  assert.notEqual(hash, second);
});

test("csrf origin and x-bp-csrf checks reject with 403", () => {
  process.env.APP_ORIGIN = process.env.APP_ORIGIN ?? "http://localhost:3000";
  const origin = process.env.APP_ORIGIN;
  const post = (headers: Record<string, string>) =>
    new NextRequest(`${origin}/api/projects`, { method: "POST", headers });

  for (const headers of [{}, { origin }, { "x-bp-csrf": "1" }, { origin: "http://evil.test", "x-bp-csrf": "1" }]) {
    assert.throws(
      () => assertSameOrigin(post(headers)),
      (error: unknown) =>
        error instanceof ApiError && error.status === 403 && error.code === "CSRF_REJECTED",
    );
  }
  assert.doesNotThrow(() => assertSameOrigin(post({ origin, "x-bp-csrf": "1" })));
  assert.doesNotThrow(() => assertSameOrigin(new NextRequest(`${origin}/api/projects`, { method: "GET" })));
});
