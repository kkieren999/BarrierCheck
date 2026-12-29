// Queensland cross-field checks. Keep the measurement, the inspector's
// assessment and outstanding questions separate. A Fail is a completed check.
(function () {
  "use strict";

  const inside = "Inside pool area";
  const outside = "Outside pool area";
  const clean = v => String(v == null ? "" : v).trim();
  const measured = v => !!clean(v) && Number.isFinite(Number(v)) && Number(v) >= 0;
  const assessed = v => v === "Pass" || v === "Fail";
  const yesNo = v => v === "Yes" || v === "No";
  const mesh = v => /mesh|chainwire/i.test(v);
  const apertures = v => /mesh|chainwire|perforated/i.test(v);
  const wet = v => /wet-edge|infinity/i.test(v);
  const sections = (data, key) => (data[key] || []).map(section => section.fields || {});
  const field = (card, key) => card && card.querySelector('[name="' + key + '"]');
  const read = (card, key) => (field(card, key) || {}).value || "";
  const parse = value => {
    try { return JSON.parse(value || "{}") || {}; } catch (_) { return {}; }
  };

  function verifiedShield(card) {
    const get = name => read(card, name);
    return get("gateLatchPath") === "Shielded release" &&
      ["gateLatchInside", "gateLatchReach", "gateLatchShielded", "gateLatchReachThroughGaps",
        "gateLatchHeightCompliant"].every(key => get(key) === "Pass") &&
      measured(get("gateLatchDrop")) && Number(get("gateLatchDrop")) >= 150 &&
      measured(get("gateLatchShieldGap")) && Number(get("gateLatchShieldGap")) <= 10 &&
      !!clean(get("gateLatchBasis"));
  }

  // Never mutate a shared rule when applying one structure's conditions.
  window.qldRuleForElement = function (el, rule) {
    if (el.name === "fenceHeight") {
      const card = el.closest(".fence-card");
      const aperture = read(card, "fenceApertureSize");
      if (measured(aperture) && Number(aperture) > rule.apertureLimit) {
        return Object.assign({}, rule, {
          id: "fence-large-aperture-height",
          threshold: rule.largeApertureHeight,
          requirement: "Mesh or perforations over 13 mm and up to 100 mm require at least 1800 mm effective height.",
          issueTemplate: "At {item}, the " + Number(aperture) + " mm opening is paired with only {value} mm of effective height.",
          recommendationTemplate: "Provide a barrier of sufficient effective height or replace the material with compliant smaller openings. Verify all mesh restraints and NCZ requirements."
        });
      }
    }
    if (["gateLatchHeight", "gateLatchRailHeight"].includes(el.name) && verifiedShield(el.closest(".gate-card"))) {
      return Object.assign({}, rule, { verifiedAlternative: true });
    }
    return rule;
  };

  // This check also applies to saved inspections, without consulting whichever
  // job happens to be open. Never rely on stale hidden values or auto-set N/A.
  window.qldPhysicalReviewVersion = 1;
  window.qldPhysicalGaps = function (data, section, emit) {
    const gaps = [];
    const fields = data.fields || {};
    const layout = parse(fields.barrierLayoutConfig);
    const cfg = parse(fields.barrierQuestionConfig);
    const runs = Array.isArray(layout.fences) ? layout.fences : [];
    const gateRuns = Array.isArray(layout.gates) ? layout.gates : [];
    const fenceFields = sections(data, "fenceSections");
    const ncz = sections(data, "climbabilitySections");
    const meta = index => (cfg.fences || {})[(runs[index] || {}).id] || {};
    let context;
    const scope = (tab, collection, index) => { context = {tab, collection, index}; };
    const require = (ok, label, message, fields = []) => {
      if (!ok) gaps.push(label + " — " + message);
      if (emit) emit({...context, ok: !!ok, label, message, fields});
    };
    const assess = (f, keys) => keys.split(" ").every(key => assessed(f[key]));
    function opening(label, observed, size, controller, measure) {
      require(measured(size) && (observed === "Yes" ? Number(size) > 0 : observed === "No" && Number(size) === 0),
        label, "Confirm whether there is an opening and record its largest clearance in mm.", [!yesNo(observed) || (observed === "No" && Number(size) !== 0) ? controller : measure, controller]);
    }

    if (!section || section === "barrier") {
      fenceFields.forEach((f, i) => {
        scope("barrier", "fenceSections", i);
        const label = "Fence " + (i + 1);
        const material = meta(i).materialType || f.fenceType;
        require((!meta(i).materialType || material === f.fenceType) &&
          (!meta(i).finishSafe || meta(i).finishSafe === f.fenceMaterialFinishSafe),
          label, "Confirm the saved material and finish match the overview.", ["@materialType", "@finishSafe"]);
        require(measured(f.fenceHeight), label, "Measure the effective height on the NCZ side.", ["fenceHeight"]);
        opening(label, meta(i).groundOpeningObserved, f.fenceGroundClearance, "@groundOpeningObserved", "fenceGroundClearance");
        if (apertures(material)) {
          require(measured(f.fenceApertureSize) && Number(f.fenceApertureSize) > 0, label, "Measure the largest opening.", ["fenceApertureSize"]);
          if (mesh(material)) require(assessed(f.fenceMeshRestraints), label, "Assess top and bottom mesh restraints.", ["fenceMeshRestraints"]);
        } else if (clean(f.fenceApertureSize)) {
          require(false, label, "Review the recorded aperture or correct the selected material.", ["fenceApertureSize", "@materialType"]);
        }
      });

      const linked = new Set();
      sections(data, "boundarySections").forEach((f, i) => {
        scope("barrier", "boundarySections", i);
        const label = "Boundary " + (i + 1);
        const idx = runs.findIndex(r => r.role === "Boundary fence" && r.id === f.boundaryRunId);
        if (idx < 0 || linked.has(f.boundaryRunId)) {
          require(false, label, "Select a distinct run marked Boundary fence in Barrier Overview.", ["@boundaryRunId", "#streamlineFenceEditors"]);
          return;
        }
        linked.add(f.boundaryRunId);
        const run = fenceFields[idx] || {};
        require(measured(f.boundaryFenceHeight) && Number(f.boundaryFenceHeight) === Number(run.fenceHeight),
          label, "Confirm the effective height of the linked run.", ["@boundaryRunId", "boundaryFenceHeight"]);
        require(assessed(f.boundaryCompliant), label, "Assess boundary compliance.", ["boundaryCompliant"]);
        if ((ncz[idx] || {}).nczSideOfBarrier === outside && !(ncz[idx] || {}).nczMeshException) {
          require(assessed(f.boundaryNeighbourSideClear), label, "Assess the outside of this boundary fence.", ["boundaryNeighbourSideClear"]);
        }
      });
      runs.forEach((r, i) => {
        if (r.role === "Boundary fence") {
          scope("barrier", "fenceSections", i);
          require(linked.has(r.id), "Fence " + (i + 1), "Link a boundary check to this run.", ["#addBoundarySectionBtn"]);
        }
      });

      sections(data, "waterBarrierSections").forEach((f, i) => {
        scope("barrier", "waterBarrierSections", i);
        const label = "Water barrier " + (i + 1);
        require(measured(f.waterBarrierDepth) && measured(f.waterBarrierWidth), label, "Measure minimum continuous depth and width.", ["waterBarrierDepth", "waterBarrierWidth"]);
        require(assess(f, "waterBarrierContinuous waterBarrierProtected waterBarrierCompliant"), label, "Assess permanence, access over and under water, and compliance.", ["waterBarrierContinuous", "waterBarrierProtected", "waterBarrierCompliant"]);
        require(assessed(f.waterBarrierIntersections) || (f.waterBarrierIntersections === "N/A" && clean(f.waterBarrierComments)),
          label, "Check 900 mm intersections and holds or explain why there is no intersection in comments.", ["waterBarrierIntersections", "waterBarrierComments"]);
      });

      sections(data, "specialPoolFeatureSections").forEach((f, i) => {
        scope("barrier", "specialPoolFeatureSections", i);
        const label = "Special feature " + (i + 1);
        if (wet(f.specialPoolFeatureType)) {
          require(yesNo(f.holdingTank300mmOrDeeper), label, "Check holding tank depth against 300 mm.", ["holdingTank300mmOrDeeper"]);
          if (f.holdingTank300mmOrDeeper === "Yes") require(assessed(f.holdingTankBarrier), label, "Assess the holding tank barrier.", ["holdingTankBarrier"]);
          if (f.holdingTank300mmOrDeeper === "No") require(assessed(f.holdingTankSide), label, "Check protection of the pool side above the shallow tank.", ["holdingTankSide"]);
        } else if (f.specialBarrierPath === "Pool wall") {
          require(assess(f, "poolWallUsedAsBarrier poolWallHeightCompliant designatedAccessCompliant") &&
            (assessed(f.ladderAccessSecured) || f.ladderAccessSecured === "N/A"), label, "Verify the wall and designated access enclosure with a gate, even without a ladder.", ["poolWallUsedAsBarrier", "poolWallHeightCompliant", "designatedAccessCompliant", "ladderAccessSecured"]);
        } else {
          require(f.specialBarrierPath === "Separate pool barrier" && assessed(f.separatePoolBarrier), label, "Identify and assess the barrier used.", ["specialBarrierPath", "separatePoolBarrier"]);
        }
        require(assessed(f.pumpFilterClimbableAccess) || f.pumpFilterClimbableAccess === "N/A", label, "Check equipment for climbing access.", ["pumpFilterClimbableAccess"]);
      });
    }

    if (!section || section === "climbability") {
      ncz.forEach((f, i) => {
        scope("climbability", "climbabilitySections", i);
        const label = "NCZ " + (i + 1);
        const fence = fenceFields[i] || {};
        const h = Number(fence.fenceHeight);
        const side = f.nczSideOfBarrier;
        require((side === outside || (side === inside && h >= 1800)) && assessed(f.nczCorrectSide),
          label, "Select and verify the NCZ side for the measured height.", ["nczSideOfBarrier", "nczCorrectSide", "fenceHeight"]);
        if (clean(f.nczDistance)) require(measured(f.nczDistance), label, "Enter a non-negative distance.", ["nczDistance"]);
        if (f.nczMeshException) {
          const minHeight = { "2400 mm or higher": 2400, "1800 mm plus figure 17(b) cranked top": 1800 }[f.nczMeshException];
          require(apertures(fence.fenceType) && h >= minHeight && !!clean(f.nczExceptionBasis),
            label, "Verify material, height and evidence for the selected item 12 exception.", ["nczMeshException", "nczExceptionBasis"]);
          return;
        }
        require(assess(f, "ncz900Provided nczNoHandholdsFootholds nczProjectionsIndentationsCompliant effectiveBarrierHeightMaintained nczCompliant"),
          label, "Assess the full NCZ, usable holds and effective barrier height.", ["ncz900Provided", "nczNoHandholdsFootholds", "nczProjectionsIndentationsCompliant", "effectiveBarrierHeightMaintained", "nczCompliant"]);
        if (side === outside) {
          require(f.additionalClearAreaRequired === "Yes" && assessed(f.additionalClearAreaMaintained) && assessed(f.nczEnds),
            label, "Assess the outside clear area, ends and intersections.", ["additionalClearAreaMaintained", "nczEnds"]);
        } else if (side === inside) {
          require(assessed(f.nczInsideIntersection), label, "Check the inside zone and any intersecting barrier.", ["nczInsideIntersection"]);
        }
        require(yesNo(f.nczHorizontalSurface) && (f.nczHorizontalSurface !== "Yes" || assessed(f.nczHorizontalUnusable)),
          label, "Assess horizontal surfaces and any usable holds.", ["nczHorizontalSurface", "nczHorizontalUnusable"]);
      });
    }

    if (!section || section === "gate" || section === "gates") {
      sections(data, "gateSections").forEach((f, i) => {
        scope("gate", "gateSections", i);
        const label = "Gate " + (i + 1);
        const gate = gateRuns[i] || {};
        const gateMeta = (cfg.gates || {})[gate.id] || {};
        opening(label, gateMeta.gapObserved, f.gateGapUnder, "@gapObserved", "gateGapUnder");
        require(assess(f, "gateSwingsAway gateSelfClosing gateSelfLatching gateClosesFromAnyPosition gateLatchPreventsReopening gateFullArc gateTestArc gateGapUnderCompliant gateLatchHeightCompliant gateLatchReachThroughGaps gateHardwareSecure"),
          label, "Assess gate operation and hardware, including the test resting on the latch.", ["gateSwingsAway", "gateSelfClosing", "gateSelfLatching", "gateClosesFromAnyPosition", "gateLatchPreventsReopening", "gateFullArc", "gateTestArc", "gateGapUnderCompliant", "gateLatchHeightCompliant", "gateLatchReachThroughGaps", "gateHardwareSecure"]);
        if (f.gateType === "Double leaf gate") require(assessed(f.gateDoubleLeaf), label, "Verify the fixed leaf or centre post and independent operation.", ["gateDoubleLeaf"]);
        require(measured(f.gateLatchHeight), label, "Measure the underside of the release.", ["gateLatchHeight"]);
        if (f.gateLatchPath === "Shielded release") {
          require(assess(f, "gateLatchInside gateLatchReach gateLatchShielded") &&
            measured(f.gateLatchDrop) && measured(f.gateLatchShieldGap) && clean(f.gateLatchBasis),
          label, "Record release location, reach, drop, shield and supporting measurements.", ["gateLatchInside", "gateLatchReach", "gateLatchShielded", "gateLatchDrop", "gateLatchShieldGap", "gateLatchBasis"]);
        } else {
          require(f.gateLatchPath === "Height" && yesNo(f.gateLowerRail) &&
            (f.gateLowerRail === "No" || measured(f.gateLatchRailHeight)), label, "Choose a latch arrangement and check height above any lower rail.", ["gateLatchPath", "gateLowerRail", "gateLatchRailHeight"]);
        }
        ["gateLatchDrop", "gateLatchShieldGap", "gateLatchRailHeight"].forEach(key => {
          if (clean(f[key])) require(measured(f[key]), label, "Review invalid latch measurements.", [key]);
        });
      });
    }

    if (!section || section === "safety") {
      sections(data, "temporaryFenceSections").forEach((f, i) => {
        scope("safety", "temporaryFenceSections", i);
        if (f.temporaryFencingPresent !== "Pass") return;
        const label = "Temporary fence " + (i + 1);
        require(clean(f.temporaryBasis) && clean(f.temporaryPath) && assessed(f.temporaryApprovalValid) && assessed(f.temporaryFenceSecure),
          label, "Check the work, current approval or notice, and temporary fence safety.", ["temporaryBasis", "temporaryPath", "temporaryApprovalValid", "temporaryFenceSecure"]);
        if (f.temporaryApprovalValid !== "Pass") return;
        const start = f.temporaryPeriodStart;
        const end = f.temporaryPeriodEnd;
        const inspection = fields.inspectionDate;
        require(validDate(start) && validDate(end) && validDate(inspection) &&
          start <= inspection && inspection <= end && end <= threeMonthsFrom(start),
        label, "Confirm a current approval period of no more than three months.", ["temporaryPeriodStart", "temporaryPeriodEnd"]);
      });
    }
    return gaps;
  };

  function validDate(value) {
    return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;
  }

  function threeMonthsFrom(value) {
    const date = new Date(value);
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + 3, 1);
    const end = new Date(date);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(day, end.getUTCDate()));
    return date.toISOString().slice(0, 10);
  }

  // Keep restored IDs in a saved hidden field so restoring a job cannot lose
  // a link before the layout has populated the visible selector.
  function syncBoundaries() {
    const layout = parse(read(document, "barrierLayoutConfig"));
    const runs = layout.fences || [];
    const cards = document.querySelectorAll('.fence-card[data-section="fence"]');
    document.querySelectorAll(".boundary-card").forEach(card => {
      const selector = card.querySelector("[data-qld-boundary]");
      const height = field(card, "boundaryFenceHeight");
      if (!selector || !height) return;
      const linked = read(card, "boundaryRunId");
      const options = [["", "Choose a boundary run"]];
      runs.forEach((run, i) => {
        if (run.role === "Boundary fence") options.push([run.id, (i + 1) + " · " + (run.customName || run.location || "Boundary fence")]);
      });
      const key = JSON.stringify(options);
      if (selector.dataset.options !== key) {
        selector.dataset.options = key;
        selector.replaceChildren(...options.map(([value, text]) => new Option(text, value)));
      }
      selector.value = linked;
      const idx = runs.findIndex(r => r.id === linked && r.role === "Boundary fence");
      if (idx >= 0 && cards[idx]) height.value = read(cards[idx], "fenceHeight");
      if (window.applyComplianceMarkerForElement) window.applyComplianceMarkerForElement(height);
    });
  }

  function syncQuestions(card) {
    const get = key => read(card, key);
    const isWet = wet(get("specialPoolFeatureType"));
    const shield = get("gateLatchPath") === "Shielded release";
    const side = get("nczSideOfBarrier");
    const conditions = {
      mesh: mesh(get("fenceType")),
      meshException: apertures(card.dataset.qldMaterial || "") || !!get("nczMeshException"),
      exception: !!get("nczMeshException"),
      horizontal: get("nczHorizontalSurface") === "Yes",
      outside: side === outside && !get("nczMeshException"),
      inside: side === inside && !get("nczMeshException"),
      wet: isWet,
      deepTank: isWet && get("holdingTank300mmOrDeeper") === "Yes",
      shallowTank: isWet && get("holdingTank300mmOrDeeper") === "No",
      wallFeature: !isWet && !!get("specialPoolFeatureType"),
      wall: !isWet && get("specialBarrierPath") === "Pool wall",
      separate: !isWet && get("specialBarrierPath") === "Separate pool barrier",
      temporary: get("temporaryFencingPresent") === "Pass",
      double: get("gateType") === "Double leaf gate",
      highLatch: get("gateLatchPath") === "Height",
      rail: get("gateLatchPath") === "Height" && get("gateLowerRail") === "Yes",
      shield: shield,
      windowRestricted: get("barrierWindowMethod") === "Restricted opening",
      windowScreen: get("barrierWindowMethod") === "Fixed screen or bars",
      indoorDoor: get("barrierDoorRoute") === "Indoor child-resistant doorset",
      doorFireExit: get("barrierDoorRoute") !== "Wall without opening"
    };
    card.querySelectorAll("[data-qld-if]").forEach(label => {
      const control = label.querySelector("[data-save]");
      // Preserve substantive stale evidence/failed checks for explicit review
      // instead of silently losing a previously recorded defect. Other old
      // non-defect selections remain stored but are hidden while irrelevant.
      const active = !!conditions[label.dataset.qldIf];
      const prior = control && control.value;
      const showStale = !!prior && !["N/A", "Pass", "Yes", "No"].includes(prior);
      label.classList.toggle("bcq-not-applicable", !active && !showStale);
      label.classList.toggle("qld-stale-review", !active && showStale);
    });
    if (window.updateComplianceUI) window.updateComplianceUI(card);
  }

  window.qldSyncPhysical = function () {
    syncBoundaries();
    document.querySelectorAll(".fence-card").forEach(syncQuestions);
  };

  function changed(event) {
    const el = event.target;
    const card = el.closest && el.closest(".fence-card");
    if (!card) return;
    if (el.matches("[data-qld-boundary]")) {
      const hidden = field(card, "boundaryRunId");
      if (hidden.value !== el.value) {
        hidden.value = el.value;
        ["boundaryCompliant", "boundaryNeighbourSideClear"].forEach(key => {
          if (read(card, key) !== "Fail") field(card, key).value = "";
        });
        hidden.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    if (/^(fenceHeight|boundaryRunId)$/.test(el.name)) syncBoundaries();
    if (event.type === "change" || /^(fenceApertureSize|gateLatch)/.test(el.name)) syncQuestions(card);
  }

  // Additional barrier/check cards can be added after the layout sync.
  // Initialise their conditional fields without a timer or a second save.
  document.addEventListener("DOMContentLoaded", function () {
    if (typeof MutationObserver !== "function") return;
    document.querySelectorAll(".fence-sections").forEach(list => {
      const observer = new MutationObserver(changes => {
        changes.forEach(change => change.addedNodes.forEach(node => {
          if (!node.matches || !node.matches(".fence-card")) return;
          if (node.matches(".boundary-card")) syncBoundaries();
          syncQuestions(node);
        }));
      });
      observer.observe(list, { childList: true });
    });
  }, { once: true });

  document.addEventListener("change", changed);
  document.addEventListener("input", changed);
  document.addEventListener("barriercheck:layout-changed", syncBoundaries);
})();
