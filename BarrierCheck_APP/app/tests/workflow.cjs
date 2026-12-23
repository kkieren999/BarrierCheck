const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const text = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const doc = {readyState: "loading", addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }};
const app = {document: doc, console, Event, setTimeout, clearTimeout};
app.window = app;
vm.createContext(app);
const run = s => vm.runInContext(s, app);
run(text("script.js"));
run(text("qld-physical.js"));
run(text("inspection-streamline.js").split("  // Replace the dynamic templates")[0] + "patchCompletionRules();})();");
run(text("inspection-question-rules-compat-fix.js").split("  function patchLoadMigration")[0] + "patchCompletionRules();})();");
run(text("qld-workflow.js"));

function fixture() {
  const pass = names => Object.fromEntries(names.split(" ").map(name => [name, "Pass"]));
  const fields = {
    inspectionDate: "2026-04-01", inspectorName: "Test", ownerName: "Test", propertyAddress: "Test", inspectionType: "Initial inspection",
    inspectionPurpose: "Sale", poolType: "Outdoor pool", poolSetting: "Outdoor", lotPlan: "Test lot", poolIdentifier: "Main pool",
    sharedPool: "No", holds300mmWater: "Yes", regulatedPool: "Yes", regulatedLand: "Yes", multiplePools: "No", sharedStatusConfirmed: "Yes",
    poolTypeConfirmed: "Yes", relevantFactsObtained: true, approvalsExemptionsChecked: true, assessmentBasis: "Standard requirements",
    weatherVisibility: "Clear", siteAccessCondition: "Clear access", barrierLocation: "Whole pool area", extremeDanger: "No",
    overallInspectionResult: "Pass", certificateReadyToIssue: "Yes", nonconformityNoticeRequired: "No", reinspectionRequired: "No",
    ownerAdvisedActions: "Yes", finalInspectionNotes: "Each component inspected", siteHazardsNoted: "No hazards observed",
    ...pass("barrierSurroundsPool buildingAccessControlled neighbourAccessControlled poolAreaFreeOfUnrelatedStructures"),
    ...pass("cprSignPresentSafety cprSignVisible cprSignWeatherproof cprSignMinimumSize cprSignContentCompliant"),
    ...pass("sharpEdgesAbsent sharpProjectionsAbsent entrapmentSpacesAbsent looseBrokenComponentsAbsent rustedWeakenedComponentsAbsent"),
    barrierLayoutConfig: JSON.stringify({configuration: "Fully freestanding pool fence", fences: [{id:"a", location:"Rear",role:"Internal pool fence"}], gates:[{id:"b", location:"Front"}], components:{}}),
    barrierQuestionConfig: JSON.stringify({fences:{a:{materialType:"Aluminium", finishSafe:"Pass", groundOpeningObserved:"Yes", nczClimbables:"No"}}, gates:{b:{gapObserved:"Yes"}}})
  };
  const fence = {fenceLocation:"Rear Fence",fenceType:"Aluminium",fenceHeight:"1300",fenceGroundClearance:"50",
    ...pass("fenceGaps fenceMaterialFinishSafe fenceProjectionsCompliant fenceStrengthRigid fenceFixingsSecure")};
  const ncz = {nczLocation:"Rear Fence", nczSideOfBarrier:"Outside pool area", additionalClearAreaRequired:"Yes", nczHorizontalSurface:"No",
    ...pass("ncz900Provided nczCorrectSide nczNoHandholdsFootholds nczProjectionsIndentationsCompliant nczVegetationNonClimbable nczObjectsRemoved stepsLedgesRaisedAreasClear tapsPowerOutletsAssessed raisedGardenBedsAssessed nczCompliant additionalClearAreaMaintained effectiveBarrierHeightMaintained nczEnds")};
  const gate = {gateLocation:"Front Gate", gateType:"Single leaf gate", gateGapUnder:"50", gateLatchHeight:"1500", gateLatchPath:"Height", gateLowerRail:"No",
    ...pass("gateSwingsAway gateSelfClosing gateSelfLatching gateClosesFromAnyPosition gateLatchPreventsReopening gateFullArc gateCannotBeProppedOpen gateGapUnderCompliant gateLatchHeightCompliant gateLatchShielded gateLatchReachThroughGaps gateHingesSafe gateHardwareSecure gateTestArc")};
  return {id:"test-job", fields, ruleVersion: app.QLD_RULE_VERSION, findings:[], fenceSections:[{fields:fence}],climbabilitySections:[{fields:ncz}],gateSections:[{fields:gate}]};
}
test("a reviewed, complete snapshot can pass without reading controls from another job", () => {
  const job = fixture();
  assert.deepEqual([...app.qldDecision(job).gaps], []);
  assert.equal(app.qldDecision(job).canPass, true);
  assert.equal(app.getInspectionStatus(job).status, "Ready");
  delete job.ruleVersion;
  assert.equal(app.qldDecision(job).canPass, false);
});
test("separate advice, failed checks, contradictory Pass and finished Fail", () => {
  const job = fixture();
  job.findings.push({status:"followup", fieldName:"referralRecommended"});
  assert.equal(app.qldDecision(job).canPass, true);
  job.findings.push({status:"fail", fieldName:"gateSelfClosing"});
  job.gateSections[0].fields.gateSelfClosing = "Fail";
  assert.equal(app.qldDecision(job).canPass, false);
  assert.equal(app.getInspectionStatus(job).status, "Needs review");
  Object.assign(job.fields, {overallInspectionResult:"Fail",certificateReadyToIssue:"No",nonconformityNoticeRequired:"Yes",reinspectionRequired:"Yes"});
  assert.equal(app.qldDecision(job).canFinalize, true);
  assert.equal(app.qldDecision(job).canPass, false);
});
test("no component tick, unknown classification, missing CPR sign or approval bypasses review", () => {
  for (const key of ["windows","doors","balcony","special","retaining","water","boundary"]) {
    const job = fixture();
    const layout = JSON.parse(job.fields.barrierLayoutConfig);
    layout.components[key] = true;
    job.fields.barrierLayoutConfig = JSON.stringify(layout);
    assert.equal(app.barrierComplete(job), false, key);
    assert.equal(app.qldDecision(job).canPass, false, key);
  }
  for (const [name, value] of Object.entries({barrierSurroundsPool:"",buildingAccessControlled:"N/A",multiplePools:"Unknown",
    regulatedLand:"No",assessmentBasis:"Exemption",sharedPool:"Unknown",cprSignMinimumSize:"N/A",extremeDanger:"Yes",certificateReadyToIssue:"No"})) {
    const job = fixture();
    job.fields[name] = value;
    assert.equal(app.qldDecision(job).canPass, false, name);
  }
});
test("multiple pools require distinct linked assessments and CPR checks", () => {
  const job = fixture();
  Object.assign(job.fields,{multiplePools:"Yes",poolCount:"2"});
  assert.equal(app.detailsComplete(job), false);
  const p = {otherPoolName:"Spa", otherPoolRecord:"Run 2", otherPoolBarrier:"Pass"};
  job.otherPoolSections = [{fields:p}];
  assert.equal(app.detailsComplete(job), false);
  for (const k of Object.keys(job.fields).filter(x => x.startsWith("cprSign"))) p[k.replace("cprSign","otherPoolSign")] = "Pass";
  assert.equal(app.qldDecision(job).canPass,true);
  p.otherPoolName = "main pool";
  assert.equal(app.detailsComplete(job), false);
});
test("notice diary handles month ends, weekends, entered holidays and urgent danger", () => {
  const f = {inspectionDate:"2026-04-01",excludedDays:"2026-04-03, 2026-04-06",overallInspectionResult:"Fail",extremeDanger:"Yes"};
  assert.match(app.qldReminders(f).join(" "), /Urgent.*07\/04\/2026/);
  f.officialRecordDate = "2026-08-31";
  assert.match(app.qldReminders(f).join(" "), /30\/11\/2026.*07\/12\/2026/);
  f.reinspectionRequestedDate = "2026-11-30";
  assert.match(app.qldReminders(f).join(" "), /Reinspect within five.*07\/12\/2026/);
  f.agreedReinspectionDate = "2026-12-10";
  assert.match(app.qldReminders(f).join(" "), /10\/12\/2026/);
});
test("a minor repairs agreement alone never proves a successful reinspection", () => {
  const job = fixture();
  job.findings = [{status:"fail", fieldName:"gateSelfClosing"}];
  Object.assign(job.fields,{overallInspectionResult:"Fail", certificateReadyToIssue:"No", noticePath:"Agreed inspector minor repairs",
    repairAgreementDate:"2026-04-02",repairNotes:"Gate repair",reinspectionRequired:"Yes"});
  assert.equal(app.qldDecision(job).canFinalize,false);
  assert.match(app.qldReminders(job.fields).join(" "), /20 business days/);
  Object.assign(job.fields,{repairFinishedDate:"2026-04-08",reinspectedDate:"2026-04-09",recheckOutcome:"Complying"});
  assert.equal(app.qldDecision(job).canFinalize,true);
  job.fields.reinspectedDate = "2026-07-01";
  assert.equal(app.qldDecision(job).canFinalize,false);
});
test("current templates can actually represent the successful inspection fixture", () => {
  run(text("inspection-streamline.js").split("  // Replace the dynamic templates")[0] +
    "window.fenceTemplate = fenceTemplate; window.nczTemplate = nczTemplate;})();");
  const d = fixture();
  const layout = text("inspection-streamline.js");
  for (const [fields, html] of [
    [d.fields, text("index.html")], [d.fenceSections[0].fields, app.fenceTemplate(1)],
    [d.climbabilitySections[0].fields, app.nczTemplate(1)], [d.gateSections[0].fields, app.gateTemplate(1)]
  ]) {
    for (const [key, value] of Object.entries(fields)) {
      if (key === "barrierLayoutConfig" || key === "barrierQuestionConfig") continue;
      assert.ok(html.includes('name="' + key + '"'), key + " missing");
      const select = new RegExp('<select [^>]*name="' + key + '"[^>]*>([\\s\\S]*?)</select>').exec(html);
      if (select) assert.ok(select[1].includes(">" + value + "</option>") || select[1].includes('value="' + value + '"'), key + " has no option for " + value);
    }
  }
  const editor = layout.slice(layout.indexOf("function buildBarrierOverview"), layout.indexOf("function bindOverviewEvents"));
  assert.doesNotMatch(editor,/body\.innerHTML\s*=/);
  assert.match(editor,/body\.prepend\(editor\)/);
  assert.doesNotMatch(text("index.html"),/inspection-streamline-order-fix/);
});
test("inconsistent image identity blocks finalisation until reviewed, archived removals do not", () => {
  const job = fixture();
  app.qldPhotoConflict = (photo, data, id) => photo.recordId !== id;
  job.gateSections[0].recordId = "a";
  job.gateSections[0].photos = [{recordId:"b"}];
  assert.equal(app.qldDecision(job).canPass,false);
  job.removedSections = [{photos: job.gateSections[0].photos}];
  job.gateSections[0].photos = [{recordId:"a"}];
  assert.equal(app.qldDecision(job).canPass,true);
  delete app.qldPhotoConflict;
});
test("a stale empty finding list cannot turn failed answers or direct outdoor access into a Pass", () => {
  const job = fixture();
  job.gateSections[0].fields.gateSelfClosing = "Fail";
  assert.equal(app.qldDecision(job).canPass,false);
  job.gateSections[0].fields.gateSelfClosing = "Pass";
  const layout = JSON.parse(job.fields.barrierLayoutConfig);
  layout.components.doors = true;
  job.fields.barrierLayoutConfig = JSON.stringify(layout);
  const door = {barrierDoorLocation:"Rear",barrierDoorType:"Sliding door",barrierDoorRoute:"Fail",
    barrierDoorSelfClosing:"Pass",barrierDoorSelfLatching:"Pass",barrierDoorFireExitSafe:"Pass",barrierDoorCompliant:"Pass"};
  job.barrierDoorSections = [{fields:door}];
  assert.equal(app.qldDecision(job).canPass,false);
  door.barrierDoorRoute = "Indoor child-resistant doorset";
  door.barrierDoorComments = "Test";
  assert.equal(app.qldDecision(job).canPass,false);
  door.barrierDoorRoute = "Intervening compliant barrier";
  assert.equal(app.qldDecision(job).canPass,true);
});
