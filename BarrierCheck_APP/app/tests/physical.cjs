// Offline regression cases for field decisions, linked measurements and completion.
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
const doc = { readyState: "loading", addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
const ctx = { document: doc, console, Event, clearTimeout, setTimeout };
ctx.window = ctx;
vm.createContext(ctx);
const run = code => vm.runInContext(code, ctx);
run(source("script.js"));
run(source("qld-physical.js"));
run(source("inspection-question-rules.js").replace("  function syncNczCards()", "  window.sideLogic = applyNczSideLogic; function syncNczCards()"));
run(source("inspection-streamline.js").split("  // Replace the dynamic templates")[0] +
    "window.nczTemplate = nczTemplate; window.fenceTemplate = fenceTemplate; })();");

const controls = fields => {
  const card = {
    querySelector: selector => fields[selector.match(/name="([^"]+)"/)?.[1]] || null,
    querySelectorAll: () => [],
    dataset: {}
  };
  return card;
};
function evaluate(name, value, related = {}) {
  const card = controls(Object.fromEntries(Object.entries(related).map(([k, v]) => [k, { value: String(v) }])));
  const el = {
    name, value: String(value), type: typeof value === "number" ? "number" : "select-one",
    tagName: typeof value === "number" ? "INPUT" : "SELECT",
    hasAttribute: key => key === "data-save",
    closest: selector => [".fence-card", ".gate-card"].includes(selector) ? card : null
  };
  return ctx.evaluateComplianceForElement(el);
}
const status = (...args) => evaluate(...args)?.status;
const gaps = ctx.qldPhysicalGaps;
const section = fields => [{ fields }];

test("one rule per field, same online and embedded bank, reachable dropdown triggers", () => {
  const bank = JSON.parse(source("rules/qld-pool-safety-2024.json"));
  assert.equal(JSON.stringify(bank.rules), JSON.stringify(ctx.COMPLIANCE_RULE_BANK));
  assert.equal(ctx.QLD_RULE_VERSION, bank.version);
  assert.equal(new Set(bank.rules.map(r => r.field)).size, bank.rules.length);
  const html = source("index.html") + ["gate", "fence", "ncz", "temporaryFence", "specialPoolFeature", "boundary",
    "waterBarrier", "barrierWindow", "barrierDoor", "referral", "balcony", "retainingWall", "decommissionedPool"]
    .map(t => ctx[t+"Template"](1)).join("");
  for (const [, name, options] of html.matchAll(/<select [^>]*name="(\w+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const rule = ctx.getComplianceRuleForField(name);
    if (rule?.field === "*") continue;
    const values = [...options.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map(m => (m[1].match(/\bvalue="([^"]*)"/)?.[1] ?? m[2]).trim());
    assert.ok(rule.triggerValues.some(v => values.includes(v)), name + " has no reachable trigger");
  }
});

test("mesh height depends on opening and cannot change the next fence's threshold", () => {
  for (const [height, size, result] of [[1200, 13, "pass"], [1200, 13.1, "fail"], [1799, 50, "fail"], [1800, 100, "pass"]]) {
    assert.equal(status("fenceHeight", height, { fenceApertureSize: size }), result);
  }
  assert.equal(status("fenceHeight", 1200), "pass");
  assert.equal(status("fenceApertureSize", 101), "fail");
  const fence = { fenceType: "Chainwire / mesh", fenceHeight: "1800", fenceGroundClearance: "0" };
  const data = { fields: { barrierLayoutConfig: '{"fences":[{"id":"f"}]}',
    barrierQuestionConfig: '{"fences":{"f":{"groundOpeningObserved":"No"}}}' }, fenceSections: section(fence) };
  assert.equal(gaps(data).length, 2);
  Object.assign(fence, { fenceApertureSize: "50", fenceMeshRestraints: "Pass" });
  assert.equal(gaps(data).length, 0);
  fence.fenceGroundClearance = "50";
  assert.equal(gaps(data).length, 1);
  assert.equal(status("fenceGroundClearance", -1), "invalid");
  assert.equal(status("gateGapUnder", -1), "invalid");
  assert.equal(status("gateGapUnder", 100), "pass");
  assert.equal(status("gateGapUnder", 101), "fail");
});

test("outside NCZ permits 1500 mm boundary, tied to matching run", () => {
  const fence = { fenceHeight: 1500, fenceType: "Timber", fenceGroundClearance: 5 };
  const boundary = { boundaryRunId: "f", boundaryFenceHeight: 1500, boundaryCompliant: "Pass", boundaryNeighbourSideClear: "Pass" };
  const ncz = { nczSideOfBarrier: "Outside pool area", nczCorrectSide: "Pass", ncz900Provided: "Pass", nczNoHandholdsFootholds: "Pass",
    nczProjectionsIndentationsCompliant: "Pass", effectiveBarrierHeightMaintained: "Pass", nczCompliant: "Pass", additionalClearAreaRequired: "Yes",
    additionalClearAreaMaintained: "Pass", nczEnds: "Pass", nczHorizontalSurface: "No" };
  const data = { fields: { barrierLayoutConfig: '{"fences":[{"id":"f","role":"Boundary fence"}]}',
    barrierQuestionConfig: '{"fences":{"f":{"groundOpeningObserved":"Yes"}}}' }, fenceSections: section(fence), boundarySections: section(boundary),
    climbabilitySections: section(ncz) };
  assert.equal(status("boundaryFenceHeight", 1199), "fail");
  assert.equal(status("boundaryFenceHeight", 1500), "pass");
  assert.equal(gaps(data).length, 0);
  boundary.boundaryFenceHeight = 1800;
  assert.ok(gaps(data, "barrier").length > 0);
  ncz.nczHorizontalSurface = "Yes";
  assert.equal(gaps(data, "climbability").length, 1);
  ncz.nczHorizontalUnusable = "Pass";
  ncz.additionalClearAreaMaintained = "N/A";
  assert.equal(gaps(data, "climbability").length, 1);
  ncz.nczSideOfBarrier = "Inside pool area";
  ncz.nczInsideIntersection = "Pass";
  assert.equal(gaps(data, "climbability").length, 1);
  fence.fenceHeight = 1800;
  assert.equal(gaps(data).length, 0);
});

test("switching NCZ sides resets derived answers without hiding existing failures", () => {
  const fields = {};
  for (const [k, v] of Object.entries({ nczSideOfBarrier: "Inside pool area", nczCorrectSide: "Pass", additionalClearAreaRequired: "N/A",
    additionalClearAreaMaintained: "N/A", nczCompliant: "Pass", nczNoHandholdsFootholds: "Fail", nczDistance: "900" })) {
    fields[k] = { value: v, closest: () => null, classList: {add() {}, remove() {}}, dispatchEvent() {} };
  }
  const card = controls(fields);
  for (const value of [1800, 1500]) ctx.sideLogic(card, {}, controls({ fenceHeight: { value } }), {});
  assert.equal(fields.nczSideOfBarrier.value, "Outside pool area");
  assert.equal(fields.additionalClearAreaMaintained.value, "");
  assert.equal(fields.nczCompliant.value, "");
  assert.equal(fields.nczDistance.value, "");
  assert.equal(fields.nczNoHandholdsFootholds.value, "Fail");
});

test("permanent body of water uses strict depth, width and protective checks", () => {
  assert.equal(status("waterBarrierDepth", 300), "fail");
  assert.equal(status("waterBarrierDepth", 300.1), "pass");
  assert.equal(status("waterBarrierWidth", 1799), "fail");
  assert.equal(status("waterBarrierWidth", 1800), "pass");
  const f = { waterBarrierDepth: 350, waterBarrierCompliant: "Pass" };
  assert.ok(gaps({ waterBarrierSections: section(f) }).length > 0);
  Object.assign(f, { waterBarrierWidth: 1800, waterBarrierProtected: "Pass", waterBarrierIntersections: "Pass", waterBarrierContinuous: "Pass" });
  assert.equal(gaps({ waterBarrierSections: section(f) }).length, 0);
});

test("a manual Pass cannot replace shield measurements, clearance and operational checks", () => {
  const f = { gateLatchHeightCompliant: "Pass", gateLatchShielded: "N/A", gateLatchHeight: 1300 };
  assert.equal(status("gateLatchHeight", 1300, f), "fail");
  Object.assign(f, { gateLatchPath: "Shielded release", gateLatchInside: "Pass", gateLatchReach: "Pass", gateLatchReachThroughGaps: "Pass",
    gateLatchShielded: "Pass", gateLatchDrop: 150, gateLatchShieldGap: 10, gateLatchBasis: "Verified inside release, reach 1250 mm." });
  assert.equal(status("gateLatchHeight", 1300, f), "pass");
  assert.equal(status("gateLatchRailHeight", 1200, f), "pass");
  assert.equal(status("gateLatchHeight", 1300, { ...f, gateLatchShieldGap: 11 }), "fail");
  assert.equal(status("gateLatchRailHeight", 1399), "fail");
  assert.equal(status("gateLatchRailHeight", 1400), "pass");
  const data = { fields: { barrierLayoutConfig: '{"gates":[{"id":"g"}]}', barrierQuestionConfig: '{"gates":{"g":{"gapObserved":"Yes"}}}' }, gateSections: section(f) };
  Object.assign(f, { gateSwingsAway: "Pass", gateSelfClosing: "Pass", gateSelfLatching: "Pass", gateClosesFromAnyPosition: "Pass",
    gateLatchPreventsReopening: "Pass", gateFullArc: "Pass", gateTestArc: "Pass", gateGapUnderCompliant: "Pass", gateHardwareSecure: "Pass", gateType: "Double leaf gate" });
  assert.equal(gaps(data).length, 2);
  Object.assign(f, { gateGapUnder: 50, gateDoubleLeaf: "Pass" });
  assert.equal(gaps(data).length, 0);
});

test("wet edge depth routes to the applicable assessment, above-ground wall needs enclosed access", () => {
  const f = { specialPoolFeatureType: "Wet-edge pool", pumpFilterClimbableAccess: "N/A", holdingTank300mmOrDeeper: "Yes" };
  const data = { specialPoolFeatureSections: section(f) };
  assert.notEqual(status("holdingTank300mmOrDeeper", "Yes"), "fail");
  assert.equal(gaps(data).length, 1);
  f.holdingTankBarrier = "Pass";
  assert.equal(gaps(data).length, 0);
  f.holdingTank300mmOrDeeper = "No";
  assert.equal(gaps(data).length, 1);
  f.holdingTankSide = "Pass";
  assert.equal(gaps(data).length, 0);
  Object.assign(f, { specialPoolFeatureType: "Above-ground pool", specialBarrierPath: "Pool wall",
    poolWallUsedAsBarrier: "Pass", poolWallHeightCompliant: "Pass", ladderAccessSecured: "N/A" });
  assert.equal(gaps(data).length, 1);
  f.ladderAccessSecured = "Pass";
  assert.equal(gaps(data).length, 1);
  f.designatedAccessCompliant = "Pass";
  assert.equal(gaps(data).length, 0);
  f.ladderAccessSecured = "N/A";
  assert.equal(gaps(data).length, 0);
});

test("administrative tasks and referrals are separate from actual defects", () => {
  for (const n of ["ownerAdvisedActions", "certificateReadyToIssue"]) assert.equal(status(n, "No"), "followup");
  for (const n of ["referralRecommended", "minorRepairsMaintenanceNoted", "electricalIssueObserved"]) assert.equal(status(n, "Yes"), "followup");
  assert.match(evaluate("otherPoolSignVisible", "Fail").rule.source, /Building Regulation 2021/);
  assert.equal(status("buildingWorkAffectingBarrier", "Fail"), "fail");
  assert.equal(status("nczHorizontalUnusable", "Fail"), "fail");
});

test("temporary authorisation must cover inspection and stay within three calendar months", () => {
  const f = { temporaryFencingPresent: "Pass", temporaryFenceSecure: "Pass", temporaryApprovalValid: "Pass",
    temporaryBasis: "Inspection reference", temporaryPath: "Building certifier approval", temporaryPeriodStart: "2026-01-31", temporaryPeriodEnd: "2026-04-30" };
  const data = { fields: { inspectionDate: "2026-04-01" }, temporaryFenceSections: section(f) };
  assert.equal(gaps(data, "safety").length, 0);
  f.temporaryPeriodEnd = "2026-05-01";
  assert.equal(gaps(data, "safety").length, 1);
  f.temporaryPeriodEnd = "2026-03-31";
  assert.equal(gaps(data, "safety").length, 1);
});
