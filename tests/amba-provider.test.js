import test from "node:test";
import assert from "node:assert/strict";
import { createAmbaProvider } from "../public/src/services/amba-provider.js";

test("adventure content is loaded only from the compiled GM syndication", async () => {
  const calls = [];
  const snapshot = { moduleId: "a/b", revision: "r1", tree: [], pages: {} };
  const provider = createAmbaProvider({
    get: async path => { calls.push(path); return snapshot; },
    request: () => { throw new Error("Unexpected write"); },
  });
  assert.equal(await provider.loadPublishedAdventure("a/b"), snapshot);
  assert.deepEqual(calls, ["/modules/a%2Fb/syndication/gm"]);
  assert.equal(Object.isFrozen(provider), true);
});

test("listing and campaign persistence use separate operations", async () => {
  const calls = [];
  const store = { list() {} };
  const provider = createAmbaProvider({
    get: async path => { calls.push(path); return []; },
    store: (owner, module) => { calls.push([owner, module]); return store; },
  });
  await provider.listPublishedAdventures();
  await provider.getCurrentUser();
  assert.equal(provider.campaignStore("owner", "module"), store);
  assert.deepEqual(calls, ["/modules?status=published", "/auth/me", ["owner", "module"]]);
});
