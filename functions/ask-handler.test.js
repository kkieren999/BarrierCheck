"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createAskHandler } = require("./ask-handler");

const paid = { approved: true, subscriptionStatus: "active" };
const q = { question: "Does the CPR sign go by the pool?" };
const card = { id: "sign", source: "reg", title: "Sign", section: "s 13",
  answer: "Display the sign where people near the pool can see it.", check: "Check visibility." };
const other = { id: "link", source: "external", answer: "UNLICENSED" };
const size = { id: "size", source: "reg", answer: "At least 300 mm high and wide.", check: "Check measurements." };
const register = { cards: [card, other, size], sources: [
  { id: "reg", type: "legislation", title: "Regulation" }, { id: "external", type: "link" }
] };
const answer = { action: "answer", clarification: "", ids: ["sign"] };
const reply = value => ({ status: "completed", output: [{ type: "message",
  content: [{ type: "output_text", text: JSON.stringify(value) }] }] });

class TestError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function fixture({ profile = paid, matches = register.cards, clarification = "", key = "mock", result = reply(answer), failed = false } = {}) {
  const calls = [], counters = new Map();
  const db = {
    collection(name) { return { doc: id => name + "/" + id }; },
    runTransaction(callback) {
      return callback({
        async get(path) {
          const doc = path.startsWith("users/") ? profile : counters.get(path);
          return { exists: Boolean(doc), data: () => doc };
        },
        set(path, value) { counters.set(path, value); }
      });
    }
  };
  const handler = createAskHandler({
    db, HttpsError: TestError, getKey: () => key, register,
    lookup: () => ({ cards: matches, clarification }),
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (failed) throw new Error("No network. Private details.");
      return { ok: true, json: () => result };
    }
  });
  return { calls, counters, ask: (data = q, uid = "local-user") => handler({ data, auth: uid && { uid } }) };
}

test("only authenticated inspectors with current approved access", async () => {
  await assert.rejects(fixture().ask(q, null), { code: "unauthenticated" });
  for (const profile of [
    null, {}, { approved: true }, { subscriptionStatus: "active" },
    { ...paid, role: "deleted" }, { ...paid, billingAccess: "blocked" },
    { ...paid, verificationStatus: "suspended" }, { ...paid, deletionRequestedAt: 1 },
    { ...paid, subscriptionStatus: "cancelled", currentPeriodEndsAt: "2000-01-01" },
    { ...paid, subscriptionStatus: "free_inspections", freeInspectionLimit: 0, freeInspectionsUsed: 0 }
  ]) {
    const mock = fixture({ profile });
    await assert.rejects(mock.ask(), { code: "permission-denied" });
    assert.equal(mock.calls.length + mock.counters.size, 0);
  }
  for (const profile of [
    { ...paid, subscriptionStatus: "canceled", currentPeriodEndsAt: { toMillis: () => Date.now() + 100000 } },
    { ...paid, subscriptionStatus: "free_inspections", freeInspectionLimit: 3, freeInspectionsUsed: 3 }
  ]) assert.equal((await fixture({ profile }).ask()).mode, "ai");
});

test("rejects unrecognised fields, identifiers, contact details and unchecked context", async () => {
  const mock = fixture();
  for (const data of [
    null, [], { question: " " }, { question: "x".repeat(501) }, { question: 123 },
    { question: "Call 0412 345 678" }, { question: "abc@example.org" }, { question: "42 High Street" },
    { ...q, address: "forty" }, { ...q, topic: "made-up" }, { ...q, measurement: null },
    { ...q, measurement: "clientName: 123 mm" }, { ...q, measurement: "gateGapUnder: 123 mm, and sign" }
  ]) await assert.rejects(mock.ask(data), { code: "invalid-argument" });
  assert.equal(mock.calls.length, 0);
});

test("uses only approved evidence, no raw account or job data, verified IDs and checks", async () => {
  const mock = fixture();
  const data = { ...q, topic: "sign", measurement: "fenceHeight: 1400.5 mm" };
  assert.deepEqual(await mock.ask(data), { mode: "ai", ids: ["sign"], answer: card.answer, check: card.check, clarification: "" });
  const [{ url, options }] = mock.calls;
  const body = JSON.parse(options.body);
  assert.equal(url, "https://api.openai.com/v1/responses");
  assert.equal(body.store, false);
  assert.equal(body.text.format.strict, true);
  assert.equal(JSON.parse(body.input).measurement, data.measurement);
  assert.ok(options.signal instanceof AbortSignal);
  assert.doesNotMatch(options.body, /UNLICENSED|local-user|mock/);
  assert.doesNotMatch(JSON.stringify([...mock.counters]), /CPR|fenceHeight|local-user|mock/);
});

test("no key, unclear question, link only or no match never calls provider", async () => {
  for (const opts of [{ key: "" }, { clarification: "What sign?" }, { matches: [other] }, { matches: [] }]) {
    const mock = fixture(opts);
    assert.equal((await mock.ask()).mode, "reference");
    assert.equal(mock.calls.length + mock.counters.size, 0);
  }
});

test("rejects refusal, incomplete or ungrounded results, decisions and provider failures", async () => {
  for (const result of [
    { status: "incomplete" }, { status: "completed", output: [{ type: "message", content: [{ type: "refusal" }] }] },
    reply({ ...answer, ids: ["other"] }), reply({ ...answer, ids: [] }), reply({ ...answer, ids: ["link"] }),
    reply({ ...answer, answer: "A 13 mm gap is adequate" }), reply({ ...answer, answer: "This pool is compliant." }),
    reply({ ...answer, answer: "Visit https://example.org" }), reply({ ...answer, answer: "This passes." }),
    reply({ ...answer, action: "unknown" }), reply({ action: "clarify", ids: [], clarification: "Is it 900 mm?" })
  ]) {
    const actual = await fixture({ result }).ask();
    assert.equal(actual.mode, "reference");
    assert.equal(actual.answer, "");
  }
  const fallback = await fixture({ failed: true }).ask();
  assert.equal(fallback.mode, "reference");
  assert.doesNotMatch(JSON.stringify(fallback), /Private details/);
});

test("combines at most two complete answers and checks in relevance order", async () => {
  const response = await fixture({ result: reply({ ...answer, ids: ["size", "sign"] }) }).ask();
  assert.equal(response.mode, "ai");
  assert.equal(response.answer, size.answer + "\n\n" + card.answer);
  assert.equal(response.check, size.check + "\n\n" + card.check);
  const reversal = { ...answer, ids: ["size"], answer: "At most 300 mm high and wide." };
  assert.equal((await fixture({ result: reply(reversal) }).ask()).mode, "reference");
});

test("can ask a neutral clarification", async () => {
  const clarification = "Which sign do you mean?";
  const result = reply({ action: "clarify", ids: ["sign"], clarification });
  assert.equal((await fixture({ result }).ask()).clarification, clarification);
});

test("caps each inspector per minute and day, and all inspectors per day before fetch", async () => {
  const mock = fixture();
  for (let i = 0; i < 6; i++) await mock.ask();
  const personal = [...mock.counters.keys()].find(key => !key.endsWith("/all"));
  await assert.rejects(mock.ask(), { code: "resource-exhausted" });
  Object.assign(mock.counters.get(personal), { minute: -1, daily: 40 });
  await assert.rejects(mock.ask(), { code: "resource-exhausted" });
  mock.counters.get("barrierAIQuota/all").daily = 500;
  await assert.rejects(mock.ask(q, "another-user"), { code: "resource-exhausted" });
  assert.equal(mock.calls.length, 6);
});
