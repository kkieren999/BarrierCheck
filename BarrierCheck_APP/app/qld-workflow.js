// Queensland inspection workflow. Decisions use one inspection snapshot, including
// when the saved jobs list is open and the form belongs to another inspection.
(function () {
  "use strict";

  const answered = value => value != null && String(value).trim() !== "";
  const assessed = value => value === "Pass" || value === "Fail";
  const binary = value => value === "Yes" || value === "No";
  const validMeasure = value => answered(value) && Number.isFinite(+value) && +value >= 0;
  const cpr = ["PresentSafety", "Visible", "Weatherproof", "MinimumSize", "ContentCompliant"];

  function otherPoolTemplate(number) {
    function choice(name, label) {
      return '<label class="field"><span>' + label + '</span><select data-save name="' + name +
        '"><option value=""></option><option>Pass</option><option>Fail</option></select></label>';
    }
    return '<div class="fence-card-head"><h3>Additional pool ' + number + '</h3><button class="remove-section-btn" type="button">Remove</button></div>' +
      '<div class="form-grid">' +
      '<label class="field"><span>Pool or spa identifier and location</span><input data-save name="otherPoolName"></label>' +
      '<label class="field"><span>Barrier runs or full inspection reference</span><input data-save name="otherPoolRecord"></label>' +
      choice("otherPoolBarrier", "All applicable barrier checks completed and compliant") +
      '<label class="field"><span>CPR sign at barrier or near pool</span><select data-save name="otherPoolSignPresentSafety"><option value=""></option><option value="Pass">Present (Pass)</option><option value="Fail">Missing (Fail)</option></select></label>' +
      choice("otherPoolSignVisible", "Conspicuous and easily visible") +
      choice("otherPoolSignWeatherproof", "Legible, durable and weatherproof") +
      choice("otherPoolSignMinimumSize", "At least 300 mm × 300 mm") +
      choice("otherPoolSignContentCompliant", "Emergency actions, first aid and CPR per ANZCOR Guideline 8 (January 2016)") +
      '<label class="field full"><span>Assessment notes</span><textarea data-save name="otherPoolComments"></textarea></label></div>' +
      '<div class="photo-widget" data-photo-area="other-pool-' + number + '"><button class="camera-btn" type="button">+ Evidence Photo</button>' +
      '<input type="file" accept="image/*" capture="environment" multiple hidden><div class="photo-grid"></div></div>';
  }

  window.addOtherPoolSection = function (data) {
    window.addDynamicSection({
      listSelector: "#otherPoolSections", className: "fence-card other-pool-card",
      sectionName: "otherPool", counter: document.querySelectorAll(".other-pool-card").length,
      template: otherPoolTemplate,
      renumber() {
        document.querySelectorAll(".other-pool-card h3").forEach((heading, i) => {
          heading.textContent = "Additional pool " + (i + 1);
        });
      }
    }, data);
    refreshQldWorkflow();
  };

  // Review checks are derived from the saved snapshot, never from current DOM.
  // Each also describes its destination in the editor. Record identity is
  // retained when names repeat, and legacy snapshots fall back to their index.
  const labels = {details: "Details", barrier: "Barrier", climbability: "NCZ", gate: "Gates", safety: "Safety"};
  const collections = {
    otherPoolSections: ["details", "Additional pool"], fenceSections: ["barrier", "Fence"],
    climbabilitySections: ["climbability", "NCZ"], gateSections: ["gate", "Gate"],
    balconySections: ["barrier", "Balcony"], retainingWallSections: ["barrier", "Retaining wall"],
    boundarySections: ["barrier", "Boundary"], waterBarrierSections: ["barrier", "Water barrier"],
    specialPoolFeatureSections: ["barrier", "Special feature"], barrierWindowSections: ["barrier", "Window"],
    barrierDoorSections: ["barrier", "Door / building access"], temporaryFenceSections: ["safety", "Temporary fence"],
    decommissionedPoolSections: ["safety", "Decommissioned pool"], referralSections: ["safety", "Referral"]
  };
  const parse = value => { try { return JSON.parse(value || "{}") || {}; } catch (_) { return {}; } };
  const list = names => typeof names === "string" ? names.split(" ").filter(Boolean) : names;
  const human = name => name.replace(/^@/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
  const sectionFields = (data, key, i) => (data[key] || [])[i]?.fields || {};
  const filled = value => typeof value === "boolean" ? value : answered(value);
  const validChoice = choices => v => choices.includes(v);

  function checkFactory(data, tab, checks) {
    const layout = parse((data.fields || {}).barrierLayoutConfig);
    function add(ok, fields, message, collection, index, options = {}) {
      fields = list(fields || []);
      const record = collection && (data[collection] || [])[index];
      const run = collection === "gateSections" ? (Array.isArray(layout.gates) ? layout.gates : [])[index] :
        ["fenceSections", "climbabilitySections"].includes(collection) ? (Array.isArray(layout.fences) ? layout.fences : [])[index] : null;
      checks.push({
        ok: !!ok, tab, collection, index, fields, message: message || "Complete " + human(fields[0] || "check") + ".",
        label: collection ? collections[collection][1] + " " + (index + 1) : labels[tab],
        recordId: record?.recordId || "", layoutId: run?.id || "",
        ...options
      });
    }
    const required = (values, names, predicate = filled, collection, index) => {
      for (const field of list(names)) add(predicate(values[field]), [field], "", collection, index, { question: true });
    };
    return {add, required};
  }

  function signChecks(f, prefix, require, collection, index) {
    require(f, prefix + cpr[0], assessed, collection, index);
    if (f[prefix + cpr[0]] === "Pass")
      require(f, cpr.slice(1).map(key => prefix + key), assessed, collection, index);
  }

  // Explicit CPR absence makes the subsidiary attributes inapplicable, but is
  // itself a failed check. Preserve old saved values/attachments; don't report
  // them as additional defects. Historical archived reports are not rewritten.
  function signFieldApplicable(fields, name) {
    for (const prefix of ["cprSign", "otherPoolSign"]) {
      if (cpr.slice(1).some(key => prefix + key === name)) return fields[prefix + cpr[0]] === "Pass";
    }
    return true;
  }

  function scopeChecks(data, check) {
    const {add, required} = check;
    const f = data.fields || {};
    required(f, "inspectorName ownerName propertyAddress inspectionType inspectionPurpose poolType lotPlan poolIdentifier weatherVisibility siteAccessCondition");
    required(f, "inspectionDate", v => !!date(v));
    required(f, "poolSetting", validChoice(["Indoor", "Outdoor"]));
    add(!((f.poolType === "Indoor pool" && f.poolSetting !== "Indoor") ||
      (f.poolType === "Outdoor pool" && f.poolSetting !== "Outdoor")),
      ["poolSetting", "poolType"], "Resolve the conflict between pool type and setting.");
    required(f, "sharedPool multiplePools", binary);
    required(f, "sharedStatusConfirmed poolTypeConfirmed holds300mmWater regulatedPool regulatedLand", v => v === "Yes");
    required(f, "relevantFactsObtained approvalsExemptionsChecked", v => v === true);
    required(f, "assessmentBasis", v => answered(v) && v !== "Enquiries pending");
    if (f.assessmentBasis && f.assessmentBasis !== "Standard requirements")
      required(f, "approvalReference");
    const extra = data.otherPoolSections || [];
    if (f.multiplePools === "Yes")
      add(extra.length > 0 && Number(f.poolCount) === extra.length + 1, ["poolCount", "#addOtherPool"], "Enter the total pool count and assess every additional pool and spa on this lot.");
    else add(!extra.length && (!answered(f.poolCount) || +f.poolCount === 1), ["multiplePools", "poolCount"], "Reconcile the pool count and additional pool records with the classification.");
    const names = new Set([String(f.poolIdentifier || "").trim().toLowerCase()]);
    extra.forEach(({fields: pool = {}}, i) => {
      const name = String(pool.otherPoolName || "").trim().toLowerCase();
      add(!!name && !names.has(name), ["otherPoolName"], "Record a unique location or identifier.", "otherPoolSections", i);
      names.add(name);
      required(pool, "otherPoolRecord", filled, "otherPoolSections", i);
      required(pool, "otherPoolBarrier", assessed, "otherPoolSections", i);
      signChecks(pool, "otherPoolSign", required, "otherPoolSections", i);
    });
  }

  const components = [
    ["balcony", "balconySections", "balconyLocation balconyType", "balconyAccessControlled balconyBarrierCompliant"],
    ["retaining", "retainingWallSections", "retainingWallLocation retainingWallType", "retainingWallCompliant"],
    ["boundary", "boundarySections", "boundaryLocation boundarySide boundaryFenceType boundaryFenceHeight", "boundaryCompliant"],
    ["water", "waterBarrierSections", "waterBarrierLocation waterBarrierType", "waterBarrierCompliant"],
    ["special", "specialPoolFeatureSections", "specialPoolFeatureLocation specialPoolFeatureType", ""],
    ["windows", "barrierWindowSections", "barrierWindowLocation barrierWindowMethod", "barrierWindowCompliant"],
    ["doors", "barrierDoorSections", "barrierDoorLocation barrierDoorType barrierDoorRoute", "barrierDoorCompliant"]
  ];

  function barrierChecks(data, check) {
    const {add, required} = check;
    const f = data.fields || {};
    const layout = parse(f.barrierLayoutConfig);
    const cfg = parse(f.barrierQuestionConfig);
    const fences = Array.isArray(layout.fences) ? layout.fences : [];
    const gates = Array.isArray(layout.gates) ? layout.gates : [];
    add(!!layout.configuration, ["#streamlineBarrierConfiguration"], "Select the barrier configuration.");
    add(fences.length > 0, ["#streamlineAddFence"], "Map each fence run.");
    add(gates.length > 0, ["#streamlineAddGate"], "Map each gate.");
    required(f, "barrierLocation");
    if (f.barrierLocation === "Other / Custom") required(f, "barrierLocationCustom");
    required(f, "barrierSurroundsPool buildingAccessControlled neighbourAccessControlled poolAreaFreeOfUnrelatedStructures", assessed);
    const selected = layout.components || {};
    const ids = new Set();
    for (const [kind, runs] of [["fenceSections", fences], ["gateSections", gates]]) {
      runs.forEach((run, i) => {
        const validId = !!run.id && !ids.has(run.id);
        ids.add(run.id);
        add(validId, ["@location"], "Review the layout record identity (missing or duplicate ID).", kind, i, {tab:"barrier"});
        add(!!run.location && run.location !== "Other / Custom" || answered(run.customName),
          [run.location === "Other / Custom" ? "@customName" : "@location"], "Enter the run or gate location/name in Barrier Overview.", kind, i, {tab:"barrier"});
      });
    }
    if (layout.configuration === "Pool fence + boundary fence" || selected.boundary)
      add(fences.some(run => run.role === "Boundary fence"), ["#streamlineFenceEditors"], "Set the matching run to Boundary fence in Barrier Overview.");
    if (layout.configuration === "Pool fence + building")
      add(selected.doors || selected.windows, ["@component:doors", "@component:windows"], "Select how the building forms part of the barrier.");
    if (f.poolType === "Above-ground pool")
      add(selected.special, ["@component:special"], "Select and assess the above-ground feature in the barrier layout.");
    add((data.fenceSections || []).length === fences.length && fences.length > 0,
      ["#streamlineFenceEditors"], "Reconcile the fence assessments with the layout.");
    fences.forEach((run, i) => {
      const meta = cfg.fences?.[run.id] || {};
      add(answered(meta.materialType), ["@materialType"], "Select fence material/type in Barrier Overview.", "fenceSections", i);
      add(assessed(meta.finishSafe), ["@finishSafe"], "Assess fence material/finish in Barrier Overview.", "fenceSections", i);
      add(binary(meta.groundOpeningObserved), ["@groundOpeningObserved"], "Confirm whether an opening below the barrier is observed.", "fenceSections", i);
    });
    (data.fenceSections || []).forEach(({fields: run = {}}, i) => {
      required(run, "fenceGaps fenceStrengthRigid fenceFixingsSecure fenceProjectionsCompliant", assessed, "fenceSections", i);
      required(run, "fenceHeight fenceGroundClearance", validMeasure, "fenceSections", i);
      add(answered(run.fenceLocation), ["@location"], "Identify this fence run in Barrier Overview.", "fenceSections", i);
      add(answered(run.fenceType), ["@materialType"], "Select fence material/type in Barrier Overview.", "fenceSections", i);
      add(assessed(run.fenceMaterialFinishSafe), ["@finishSafe"], "Assess fence material/finish in Barrier Overview.", "fenceSections", i);
    });
    const exception = f.assessmentBasis && !["Standard requirements", "Enquiries pending"].includes(f.assessmentBasis) && answered(f.approvalReference);
    for (const [key, collection, names, results] of components) {
      const entries = data[collection] || [];
      const label = collections[collection][1];
      if (selected[key]) add(!!entries.length, ["@add:" + collection], label + " selected. Add the assessment under Additional Barrier Components.");
      if (entries.length) add(!!selected[key], ["@component:" + key], "Reconcile the recorded " + label.toLowerCase() + " with the layout.");
      entries.forEach(({fields: item = {}}, i) => {
        const req = (fields, predicate = filled) => required(item, fields, predicate, collection, i);
        const review = (ok, fields, message, options) => add(ok, fields, message, collection, i, options);
        req(names);
        req(results, assessed);
        if (key === "balcony") req("balconyHeightAssessed", v => v === "Yes");
        if (key === "retaining") req("retainingWallHeight retainingWallDistance", validMeasure);
        if (key === "boundary") {
          // The physical check below determines whether the neighbour side applies.
          const nczIndex = fences.findIndex(run => run.id === item.boundaryRunId);
          const ncz = sectionFields(data, "climbabilitySections", nczIndex);
          if (!ncz.nczSideOfBarrier || (ncz.nczSideOfBarrier === "Outside pool area" && !ncz.nczMeshException))
            req("boundaryNeighbourSideClear", assessed);
        }
        if (key === "windows") {
          const method = item.barrierWindowMethod;
          review(["Restricted opening","Fixed screen or bars","Height and clearances","Documented exception","Fail"].includes(method),
            ["barrierWindowMethod"], "Select the assessed window protection.");
          if (method === "Fixed screen or bars") req("barrierWindowScreenBarsMeshFixed barrierWindowFixingsRequireTools", assessed);
          if (method === "Restricted opening") req("barrierWindowOpeningRestricted", assessed);
          if (method === "Height and clearances") req("barrierWindowComments");
          if (method === "Documented exception") review(exception, ["approvalReference"], "Document the approval or exception in Details.", {tab:"details", collection:undefined, index:undefined, recordId:"", layoutId:""});
        }
        if (key === "doors") {
          const path = item.barrierDoorRoute;
          review(["Fail","Intervening compliant barrier","Indoor child-resistant doorset","Qualifying open-sided area","Wall without opening","Documented exception"].includes(path),
            ["barrierDoorRoute"], "Select the assessed building access route.");
          if (path === "Indoor child-resistant doorset") {
            review(f.poolSetting === "Indoor" && !["Pet door", "Building wall"].includes(item.barrierDoorType),
              ["barrierDoorRoute", "barrierDoorType"], "Select a matching route for the recorded pool setting and access type.");
            req("barrierDoorSelfClosing barrierDoorSelfLatching", assessed);
          }
          if (path !== "Wall without opening") req("barrierDoorFireExitSafe");
          if (path === "Wall without opening") review(item.barrierDoorType === "Building wall", ["barrierDoorType"], "Confirm this is a wall without an opening.");
          if (path === "Documented exception") review(exception, ["approvalReference"], "Document the approval or exception in Details.", {tab:"details", collection:undefined, index:undefined, recordId:"", layoutId:""});
          if (["Intervening compliant barrier", "Qualifying open-sided area", "Indoor child-resistant doorset"].includes(path)) req("barrierDoorComments");
        }
      });
    }
  }

  function nczChecks(data, check) {
    const {add, required} = check;
    const fields = data.fields || {};
    const layout = parse(fields.barrierLayoutConfig);
    const runs = Array.isArray(layout.fences) ? layout.fences : [];
    const cfg = parse(fields.barrierQuestionConfig);
    const sections = data.climbabilitySections || [];
    add(runs.length > 0 && sections.length === runs.length, ["#streamlineFenceEditors"], "Reconcile the NCZ assessments with the fence layout.", undefined, undefined, {tab:"barrier"});
    sections.forEach(({fields: f = {}}, i) => {
      const meta = cfg.fences?.[runs[i]?.id] || {};
      add(answered(f.nczLocation), ["@location"], "Identify the matching fence in Barrier Overview.", "climbabilitySections", i, {tab:"barrier"});
      required(f, "nczSideOfBarrier nczCorrectSide", filled, "climbabilitySections", i);
      add(binary(meta.nczClimbables), ["@nczClimbables"], "Confirm whether potential climbable features are present.", "climbabilitySections", i);
      if (meta.nczClimbables === "Yes")
        required(f, "nczVegetationNonClimbable nczObjectsRemoved stepsLedgesRaisedAreasClear tapsPowerOutletsAssessed raisedGardenBedsAssessed", filled, "climbabilitySections", i);
      required(f, "nczCompliant", assessed, "climbabilitySections", i);
      if (!f.nczMeshException) required(f, "ncz900Provided nczNoHandholdsFootholds nczProjectionsIndentationsCompliant", assessed, "climbabilitySections", i);
    });
  }

  function gateChecks(data, check) {
    const {add, required} = check;
    const f = data.fields || {};
    const layout = parse(f.barrierLayoutConfig);
    const runs = Array.isArray(layout.gates) ? layout.gates : [];
    const cfg = parse(f.barrierQuestionConfig);
    const sections = data.gateSections || [];
    add(runs.length > 0 && sections.length === runs.length, ["#streamlineGateEditors"], "Reconcile the gate assessments with the layout.", undefined, undefined, {tab:"barrier"});
    sections.forEach(({fields: gate = {}}, i) => {
      const meta = cfg.gates?.[runs[i]?.id] || {};
      add(answered(gate.gateLocation), ["@location"], "Identify this gate in Barrier Overview.", "gateSections", i, {tab:"barrier"});
      required(gate, "gateType", filled, "gateSections", i);
      add(binary(meta.gapObserved), ["@gapObserved"], "Confirm whether an opening below the gate is observed.", "gateSections", i);
      required(gate, "gateSwingsAway gateSelfClosing gateSelfLatching gateClosesFromAnyPosition gateLatchPreventsReopening gateFullArc gateCannotBeProppedOpen gateGapUnderCompliant gateLatchHeightCompliant gateLatchReachThroughGaps gateHardwareSecure gateTestArc", assessed, "gateSections", i);
      required(gate, "gateHingesSafe", filled, "gateSections", i);
      if (gate.gateLatchPath === "Shielded release") required(gate, "gateLatchShielded", assessed, "gateSections", i);
    });
  }

  function safetyChecks(data, check) {
    const {required} = check;
    const f = data.fields || {};
    signChecks(f, "cprSign", required);
    required(f, "extremeDanger", binary);
    if (f.extremeDanger === "Yes") required(f, "dangerRecord");
    required(f, "finalInspectionNotes sharpEdgesAbsent sharpProjectionsAbsent entrapmentSpacesAbsent looseBrokenComponentsAbsent rustedWeakenedComponentsAbsent siteHazardsNoted overallInspectionResult certificateReadyToIssue nonconformityNoticeRequired reinspectionRequired ownerAdvisedActions");
    (data.temporaryFenceSections || []).forEach(({fields: item = {}}, i) => {
      required(item, "temporaryFencingPresent buildingWorkAffectingBarrier barrierNotAlteredUnsafely", filled, "temporaryFenceSections", i);
      if (item.temporaryFencingPresent === "Pass") required(item, "temporaryFenceSecure", assessed, "temporaryFenceSections", i);
    });
    (data.decommissionedPoolSections || []).forEach(({fields: item = {}}, i) =>
      required(item, "poolClaimedDecommissioned cannotHold300mmWater convertedPoolUse registerUpdateRequired", filled, "decommissionedPoolSections", i));
    (data.referralSections || []).forEach(({fields: item = {}}, i) =>
      required(item, "referralType referralRecommended referralActionNoted", filled, "referralSections", i));
  }

  function sectionChecks(data, key) {
    const checks = [];
    const tracker = checkFactory(data, key, checks);
    ({details:scopeChecks, barrier:barrierChecks, climbability:nczChecks, gate:gateChecks, safety:safetyChecks})[key]?.(data, tracker);
    if (key !== "details") {
      if (!window.qldPhysicalGaps || window.qldPhysicalReviewVersion !== 1) tracker.add(false, [], "Physical checks unavailable or out of date. Reload before finalising.", undefined, undefined, {system:true});
      else window.qldPhysicalGaps(data, key, item => tracker.add(item.ok, item.fields, item.message, item.collection, item.index, { physical:true }));
    }
    return checks;
  }
  function sectionGaps(data, key) {
    return sectionChecks(data, key).filter(c => !c.ok).map(c => c.label + " — " + c.message);
  }

  function findingTarget(data, finding) {
    const field = finding.fieldName || "";
    for (const [collection, [tab, label]] of Object.entries(collections)) {
      const records = data[collection] || [];
      const i = records.findIndex((r, index) => r.recordId && finding.reportGroupKey &&
        finding.reportGroupKey.split(":")[2] === r.recordId && (r.fields || {})[field] !== undefined);
      if (i >= 0) return {tab, collection, index:i, recordId:records[i].recordId, fields:[field], label:label + " " + (i+1)};
      // Old finding arrays may not carry identity. Only resolve a unique match.
      const matches = records.map((r, i) => (r.fields || {})[field] === finding.value && field in (r.fields || {}) ? i : -1).filter(i => i >= 0);
      if (!finding.reportGroupKey && matches.length === 1) return {tab, collection, index:matches[0], recordId:records[matches[0]].recordId || "", fields:[field], label:label + " " + (matches[0]+1)};
    }
    return {tab: field in (data.fields || {}) ? (field.startsWith("cprSign") ? "safety" : undefined) : undefined, fields:field ? [field] : [], label:"Failed check"};
  }

  function relevantFindings(data) {
    return (Array.isArray(data.findings) ? data.findings : []).filter(finding => {
      const field = finding.fieldName || "";
      if (field.startsWith("cprSign")) return signFieldApplicable(data.fields || {}, field);
      if (field.startsWith("otherPoolSign")) {
        const target = findingTarget(data, finding);
        if (target.collection === "otherPoolSections") return signFieldApplicable(sectionFields(data, target.collection, target.index), field);
      }
      return true;
    });
  }

  function decision(data, sections) {
    const f = data.fields || {};
    const findings = relevantFindings(data);
    const failures = findings.filter(x => x.status !== "followup" && x.id !== "overall-result-fail" && x.fieldName !== "overallInspectionResult");
    const progress = {};
    const issues = [];
    for (const key of Object.keys(labels)) {
      const checks = sectionChecks(data, key);
      progress[key] = {total:checks.length, completed:checks.filter(c => c.ok).length};
      issues.push(...checks.filter(c => !c.ok));
      // Explicit external completion flags remain a conservative safety net.
      if (sections && !sections[key]?.complete && checks.every(c => c.ok))
        issues.push({tab:key, label:labels[key], fields:[], message:labels[key] + " is incomplete."});
    }
    const issue = (message, fields = [], tab = "safety", extra = {}) => issues.push({message, fields, tab, label:labels[tab], ...extra});
    if (!window.QLD_RULE_VERSION || data.ruleVersion !== window.QLD_RULE_VERSION || !Array.isArray(data.findings))
      issue("Reopen and review this inspection under the current rule set.", [], "details", {system:true});
    const groups = window.getAllDynamicSections(data);
    if (window.qldPhotoConflict) {
      const conflict = (photos, recordId) => Array.isArray(photos) && photos.some(photo => window.qldPhotoConflict(photo, data, recordId));
      if (groups.some(section => conflict(section.photos, section.recordId)) || Object.values(data.photos || {}).some(photos => conflict(photos)))
        issue("Check photo ownership, inspection stamps and component IDs. Conflicting evidence is excluded from the guide.", [], "details", {system:true});
    }
    const pass = f.overallInspectionResult === "Pass";
    const fail = f.overallInspectionResult === "Fail";
    if (pass) {
      const rules = window.COMPLIANCE_RULE_BANK;
      if (!Array.isArray(rules) || !rules.length) issue("Rule bank unavailable. Reload before finalising.", [], "details", {system:true});
      else {
        const explicit = new Set(rules.filter(rule => !rule.category && rule.triggerValues?.includes("Fail")).map(rule => rule.field));
        ["barrierDoorRoute", "barrierWindowMethod", "otherPoolBarrier", ...cpr.map(key => "otherPoolSign" + key)].forEach(key => explicit.add(key));
        const inspect = (values, target = {}) => {
          for (const field of Object.keys(values || {})) {
            if (values[field] === "Fail" && explicit.has(field) && signFieldApplicable(values, field))
              issue("Failed check conflicts with the proposed Pass. Review the check or record a Fail.", [field], target.tab || "safety", {...target, fields:[field], kind:"conflict"});
          }
        };
        inspect(f, {tab:undefined, label:"Failed check"});
        for (const [collection, [tab,label]] of Object.entries(collections)) (data[collection] || []).forEach((r,i) =>
          inspect(r.fields, {tab, collection, index:i, recordId:r.recordId || "", label:label + " " + (i+1)}));
      }
      failures.forEach(finding => {
        const target = findingTarget(data, finding);
        if (!issues.some(c => c.kind === "conflict" && c.fields[0] === finding.fieldName &&
          (c.recordId || "") === (target.recordId || "") && c.index === target.index))
          issue("Failed check conflicts with the proposed Pass: " + (finding.field || finding.issue || finding.fieldName || "review finding") + ".", target.fields, target.tab || "safety", {...target, kind:"conflict"});
      });
    }
    if (!pass && !fail) issue("Record the inspector’s decision.", ["overallInspectionResult"]);
    if (pass) {
      for (const [field, value] of Object.entries({certificateReadyToIssue:"Yes", nonconformityNoticeRequired:"No", reinspectionRequired:"No"}))
        if (f[field] !== value) issue("Resolve conflicting outcome answer before a Pass.", [field]);
      if (f.extremeDanger === "Yes") issue("Resolve extreme danger before recording a Pass.", ["extremeDanger"]);
    }
    if (fail) {
      if (f.certificateReadyToIssue !== "No") issue("A failed inspection cannot be marked certificate ready.", ["certificateReadyToIssue"]);
      if (!failures.length) issue("Record the failed checks underlying this outcome.", ["overallInspectionResult"]);
      if (f.nonconformityNoticeRequired !== "Yes" && !(f.nonconformityNoticeRequired === "No" && documentedException(f)))
        issue("Record the required notice or document the applicable exception.", ["nonconformityNoticeRequired", "noticePath", "repairNotes"]);
    }
    const gaps = [...new Set(issues.map(c => c.label + " — " + c.message))];
    return {gaps, issues, progress, failures, canPass:pass && !issues.length, canFinalize:(pass || fail) && !issues.length};
  }

  // Work with civil dates, independent of the device timezone or DST. The
  // inspector supplies local holidays. Never issue a notice from a reminder.
  function date(value) {
    if (!/^\d{4}-\d\d-\d\d$/.test(value)) return null;
    const day = new Date(value + "T00:00:00Z");
    return isFinite(day) && iso(day) === value ? day : null;
  }
  const iso = day => day.toISOString().slice(0, 10);
  const display = ymd => ymd.split("-").reverse().join("/");
  function afterBusinessDays(value, count, f) {
    const day = date(value);
    if (!day) return "";
    const excluded = new Set(String(f.excludedDays || "").split(/[\s,]+/));
    while (count > 0) {
      day.setUTCDate(day.getUTCDate() + 1);
      if (day.getUTCDay() % 6 && !excluded.has(iso(day))) count--;
    }
    return iso(day);
  }
  function threeMonths(value) {
    const day = date(value);
    if (!day) return "";
    const end = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 4, 0));
    end.setUTCDate(Math.min(day.getUTCDate(), end.getUTCDate()));
    return iso(end);
  }
  function documentedException(f) {
    if (!answered(f.repairNotes)) return false;
    const initial = f.inspectionDate;
    const due = afterBusinessDays(initial, 2, f);
    const recheck = f.reinspectedDate;
    if (f.noticePath === "Passing reinspection within two business days")
      return date(recheck) && recheck >= initial && recheck <= due && f.recheckOutcome === "Complying";
    if (f.noticePath === "Agreed inspector minor repairs") {
      const agreed = f.repairAgreementDate;
      if (!date(agreed) || agreed < initial || agreed > due) return false;
      const limit = afterBusinessDays(agreed, 20, f);
      if (f.recheckOutcome === "Not complying") return false;
      if (f.recheckOutcome === "Complying") return date(f.repairFinishedDate) && date(recheck) &&
        f.repairFinishedDate >= agreed && f.repairFinishedDate <= recheck && recheck <= limit;
      // A pending agreement is tracked in the diary. It is not yet an exception.
      return false;
    }
    return f.noticePath === "Other documented pathway" && answered(f.approvalReference);
  }

  function reminders(f) {
    const tasks = [];
    if (f.extremeDanger === "Yes" && !answered(f.dangerRecord))
      tasks.push("Urgent — give council a pool safety complaint notice with the location as soon as practicable.");
    if (!date(f.inspectionDate)) return tasks;
    const due = afterBusinessDays(f.inspectionDate, 2, f);
    if (String(f.excludedDays || "").split(/[\s,]+/).some(s => s && !date(s)))
      tasks.push("Correct the holiday dates. Invalid dates have been ignored.");
    if (f.officialRecordDate && !answered(f.officialRecordRef)) tasks.push("Add the official document reference.");
    if (f.overallInspectionResult === "Pass") {
      if (!f.officialRecordDate) tasks.push("If satisfied the pool complies, give Form 23 within two business days. Check " + display(due) + ".");
    } else if (f.overallInspectionResult === "Fail" || f.nonconformityNoticeRequired === "Yes") {
      if (!date(f.officialRecordDate)) {
        const agreement = f.repairAgreementDate;
        if (f.noticePath === "Agreed inspector minor repairs" && date(agreement) && agreement >= f.inspectionDate && agreement <= due) {
          const limit = afterBusinessDays(agreement, 20, f);
          if (!documentedException(f)) {
            tasks.push("Complete agreed inspector repairs and a passing reinspection within 20 business days. Check " + display(limit) + ".");
            const failedEarly = f.recheckOutcome === "Not complying" && date(f.reinspectedDate) && f.reinspectedDate <= limit;
            const reference = failedEarly ? f.reinspectedDate : limit;
            tasks.push("If unsuccessful, verify the further two-business-day notice deadline immediately. Check " + display(afterBusinessDays(reference, 2, f)) + ".");
          }
        } else if (!documentedException(f)) {
          tasks.push("Give the owner a nonconformity notice within two business days unless a statutory exception applies. Check " + display(due) + ".");
        }
      } else {
        const end = threeMonths(f.officialRecordDate);
        const request = f.reinspectionRequestedDate;
        if (date(request) && request >= f.officialRecordDate && request <= end) {
          if (!date(f.reinspectedDate) || f.reinspectedDate < request) {
            const normal = afterBusinessDays(request, 5, f);
            const extended = date(f.agreedReinspectionDate) && f.agreedReinspectionDate > normal;
            tasks.push((extended ? "Check agreed extended reinspection date " : "Reinspect within five business days. Check ") +
              display(extended ? f.agreedReinspectionDate : normal) + ".");
          } else if (!["Complying", "Not complying"].includes(f.recheckOutcome)) {
            tasks.push("Record the reinspection result and track the new certificate or notice in its inspection record.");
          }
        } else if (!f.councilNotifiedDate) {
          if (request) tasks.push("Request outside recorded reinspection period. Verify dates and council obligations.");
          tasks.push("Reinspection request period ends " + display(end) +
            ". Without a valid request, notify council and provide the notice copy within five business days. Check " +
            display(afterBusinessDays(end, 5, f)) + ".");
        }
      }
    }
    return tasks;
  }

  function showList(parent, title, entries) {
    if (!entries.length) return;
    const heading = document.createElement("strong");
    heading.textContent = title;
    const list = document.createElement("ul");
    for (const text of entries) {
      const li = document.createElement("li");
      li.textContent = text;
      list.appendChild(li);
    }
    parent.append(heading, list);
  }

  function refreshQldWorkflow() {
    const other = document.getElementById("qldOtherPools");
    if (!other) return;
    const f = {};
    for (const el of document.querySelectorAll("#safety [data-save], [name=inspectionDate], [name=multiplePools], [name=approvalReference]"))
      f[el.name] = el.value;
    if (window.qldRefreshSignUI) window.qldRefreshSignUI();
    other.hidden = f.multiplePools !== "Yes" && !other.querySelector(".other-pool-card");
    document.getElementById("dangerAction").hidden = f.extremeDanger !== "Yes";
    const diary = document.getElementById("qldDiary");
    diary.replaceChildren();
    showList(diary, "Follow-up to check", reminders(f));
  }

  window.renderQldDecision = function (data, result) {
    const panel = document.getElementById("qldDecisionPanel");
    if (!panel) return;
    panel.hidden = false;
    panel.classList.toggle("qld-blocked", !result.canFinalize);
    panel.replaceChildren();
    const heading = document.createElement("h3");
    heading.textContent = result.canFinalize ? "Customer guide ready for review" : "Draft — review before finalising";
    panel.appendChild(heading);
    if (window.qldRenderReviewIssues) window.qldRenderReviewIssues(panel, data, result);
    else showList(panel, "Outstanding checks", result.gaps);
    const tasks = data.findings.filter(x => x.status === "followup").map(x => x.issue || x.field);
    showList(panel, "Advice and follow-up", [...new Set(tasks)]);
    showList(panel, "Diary reminders · verify dates and local holidays", reminders(data.fields));
  };

  Object.assign(window, { qldSectionGaps: sectionGaps, qldSectionChecks: sectionChecks, qldSignFieldApplicable: signFieldApplicable, qldDecision: decision, qldReminders: reminders, refreshQldWorkflow });
  document.addEventListener("DOMContentLoaded", function () {
    document.getElementById("addOtherPool").addEventListener("click", function () {
      window.addOtherPoolSection();
      window.scheduleCurrentInspectionSave(250);
    });
    document.addEventListener("change", function (event) {
      if (event.target.matches("#safety [data-save], [name=multiplePools], [name=inspectionDate], [name=approvalReference]"))
        refreshQldWorkflow();
    });
    refreshQldWorkflow();
  });
})();
