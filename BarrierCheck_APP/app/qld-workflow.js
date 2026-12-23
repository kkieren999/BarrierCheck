// Queensland inspection workflow. Decisions use one inspection snapshot, including
// when the saved jobs list is open and the form belongs to another inspection.
(function () {
  "use strict";

  const answered = value => value != null && String(value).trim() !== "";
  const assessed = value => value === "Pass" || value === "Fail";
  const binary = value => value === "Yes" || value === "No";
  const complete = (fields, names) => names.every(key => answered(fields[key]));
  const evaluated = (fields, names) => names.every(key => assessed(fields[key]));
  const validMeasure = value => answered(value) && Number.isFinite(+value) && +value >= 0;
  const checked = (fields, names) => names.every(name => fields[name] === true);
  const cpr = ["PresentSafety", "Visible", "Weatherproof", "MinimumSize", "ContentCompliant"];

  function signChecked(fields, prefix) {
    return fields[prefix + cpr[0]] === "Fail" || evaluated(fields, cpr.map(key => prefix + key));
  }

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
      choice("otherPoolSignPresentSafety", "Sign at barrier or near pool") +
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

  function scopeGaps(data, gaps) {
    const f = data.fields || {};
    if (!date(f.inspectionDate)) gaps.push("Enter a valid inspection date.");
    if (!complete(f, ["lotPlan", "poolIdentifier"]) || !["Indoor", "Outdoor"].includes(f.poolSetting))
      gaps.push("Identify the property, pool or spa and indoor or outdoor setting.");
    if ((f.poolType === "Indoor pool" && f.poolSetting !== "Indoor") ||
        (f.poolType === "Outdoor pool" && f.poolSetting !== "Outdoor"))
      gaps.push("Resolve the conflict between pool type and setting.");
    if (!binary(f.sharedPool) || !binary(f.multiplePools) ||
        !["sharedStatusConfirmed", "poolTypeConfirmed", "holds300mmWater", "regulatedPool", "regulatedLand"].every(key => f[key] === "Yes"))
      gaps.push("Resolve classification and confirm that the regulated pool assessment applies.");
    if (!checked(f, ["relevantFactsObtained", "approvalsExemptionsChecked"]) ||
        !answered(f.assessmentBasis) || f.assessmentBasis === "Enquiries pending")
      gaps.push("Complete the relevant facts, approvals and assessment basis checks.");
    if (f.assessmentBasis && f.assessmentBasis !== "Standard requirements" && !answered(f.approvalReference))
      gaps.push("Document enquiries, approval reference, conditions and checks affected.");
    const extra = data.otherPoolSections || [];
    if (f.multiplePools === "Yes") {
      if (!extra.length || Number(f.poolCount) !== extra.length + 1)
        gaps.push("Enter the total pool count and assess every additional pool and spa on this lot.");
    } else if (extra.length || (answered(f.poolCount) && +f.poolCount !== 1)) {
      gaps.push("Reconcile the pool count and additional pool records with the classification.");
    }
    const names = new Set([String(f.poolIdentifier || "").trim().toLowerCase()]);
    extra.forEach(({fields: pool = {}}, i) => {
      const name = String(pool.otherPoolName || "").trim().toLowerCase();
      if (!name || names.has(name) || !answered(pool.otherPoolRecord) ||
          !assessed(pool.otherPoolBarrier) || !signChecked(pool, "otherPoolSign"))
        gaps.push("Additional pool " + (i + 1) + " needs a unique location, inspection reference, barrier and CPR checks.");
      names.add(name);
    });
  }

  // Each declared component needs at least one real assessment. Retain and
  // validate any existing cards even if a legacy record has an unchecked box.
  const components = [
    ["balcony", "balconySections", "Balcony", ["balconyLocation", "balconyType"], ["balconyAccessControlled", "balconyBarrierCompliant"]],
    ["retaining", "retainingWallSections", "Retaining wall", ["retainingWallLocation", "retainingWallType"], ["retainingWallCompliant"]],
    ["boundary", "boundarySections", "Boundary fence", ["boundaryLocation", "boundarySide", "boundaryFenceType", "boundaryFenceHeight", "boundaryNeighbourSideClear"], ["boundaryCompliant"]],
    ["water", "waterBarrierSections", "Water barrier", ["waterBarrierLocation", "waterBarrierType", "waterBarrierDepth"], ["waterBarrierCompliant"]],
    ["special", "specialPoolFeatureSections", "Special pool feature", ["specialPoolFeatureLocation", "specialPoolFeatureType"], []],
    ["windows", "barrierWindowSections", "Window", ["barrierWindowLocation", "barrierWindowMethod", "barrierWindowOpeningRestricted", "barrierWindowScreenBarsMeshFixed", "barrierWindowFixingsRequireTools"], ["barrierWindowCompliant"]],
    ["doors", "barrierDoorSections", "Door or building access", ["barrierDoorLocation", "barrierDoorType", "barrierDoorRoute", "barrierDoorSelfClosing", "barrierDoorSelfLatching", "barrierDoorFireExitSafe"], ["barrierDoorCompliant"]]
  ];

  function barrierGaps(data, gaps) {
    const f = data.fields || {};
    let layout;
    try { layout = JSON.parse(f.barrierLayoutConfig); } catch (_) { /* incomplete layout */ }
    if (!layout || !Array.isArray(layout.fences) || !Array.isArray(layout.gates)) {
      gaps.push("Map the enclosure, fence runs and gates.");
      return;
    }
    if (!answered(f.barrierLocation) || (f.barrierLocation === "Other / Custom" && !answered(f.barrierLocationCustom)) ||
        !evaluated(f, ["barrierSurroundsPool", "buildingAccessControlled", "neighbourAccessControlled", "poolAreaFreeOfUnrelatedStructures"]))
      gaps.push("Complete the overall enclosure, building, neighbour and pool-area checks.");
    const selected = layout.components || {};
    if (!layout.fences.length || !layout.gates.length || !layout.configuration)
      gaps.push("Complete the barrier configuration and identify each fence and gate.");
    const structures = layout.fences.concat(layout.gates);
    if (new Set(structures.map(s => s.id)).size !== structures.length ||
        structures.some(s => !s.id || ((!s.location || s.location === "Other / Custom") && !answered(s.customName))))
      gaps.push("Give every run and gate a location or name in the overview and resolve any duplicate record IDs.");
    if ((layout.configuration === "Pool fence + boundary fence" || selected.boundary) &&
        !layout.fences.some(run => run.role === "Boundary fence"))
      gaps.push("Set the matching run to Boundary fence in the overview.");
    if (layout.configuration === "Pool fence + building" && !selected.doors && !selected.windows)
      gaps.push("Record how the building forms part of the barrier using the door, wall or window checks.");
    if (f.poolType === "Above-ground pool" && !selected.special)
      gaps.push("Select and assess the above-ground feature in the barrier layout.");
    (data.fenceSections || []).forEach(({fields: run = {}}, i) => {
      if (!evaluated(run, ["fenceGaps", "fenceStrengthRigid", "fenceFixingsSecure", "fenceMaterialFinishSafe", "fenceProjectionsCompliant"]))
        gaps.push("Fence " + (i + 1) + " needs opening, finish, projection, strength and fixing checks.");
    });
    const exception = f.assessmentBasis && !["Standard requirements", "Enquiries pending"].includes(f.assessmentBasis) && answered(f.approvalReference);
    for (const [key, id, label, required, results] of components) {
      const entries = data[id] || [];
      if (selected[key] && !entries.length) gaps.push(label + " selected. Add the assessment under Additional Barrier Components.");
      if (!selected[key] && entries.length) gaps.push("Reconcile the recorded " + label.toLowerCase() + " with the layout.");
      entries.forEach(({fields: item = {}}, i) => {
        const prefix = label + " " + (i + 1);
        if (!complete(item, required) || !evaluated(item, results)) gaps.push(prefix + " needs its location and applicable checks.");
        if (key === "balcony" && item.balconyHeightAssessed !== "Yes") gaps.push(prefix + " needs a height or drop assessment.");
        if (key === "retaining" && (!validMeasure(item.retainingWallHeight) || !validMeasure(item.retainingWallDistance)))
          gaps.push(prefix + " needs valid height and distance measurements.");
        if (key === "windows") {
          const method = item.barrierWindowMethod;
          if ((method === "Fixed screen or bars" && !evaluated(item, ["barrierWindowScreenBarsMeshFixed", "barrierWindowFixingsRequireTools"])) ||
              (method === "Restricted opening" && !assessed(item.barrierWindowOpeningRestricted)) ||
              (method === "Height and clearances" && !answered(item.barrierWindowComments)) ||
              (method === "Documented exception" && !exception)) gaps.push(prefix + " needs the checks, measurements or approval for the selected protection.");
        }
        if (key === "doors") {
          const path = item.barrierDoorRoute;
          if ((path === "Indoor child-resistant doorset" && (f.poolSetting !== "Indoor" ||
              !evaluated(item, ["barrierDoorSelfClosing", "barrierDoorSelfLatching"]) || ["Pet door", "Building wall"].includes(item.barrierDoorType))) ||
              (path === "Wall without opening" && item.barrierDoorType !== "Building wall") ||
              (path === "Documented exception" && !exception) ||
              (["Intervening compliant barrier", "Qualifying open-sided area", "Indoor child-resistant doorset"].includes(path) && !answered(item.barrierDoorComments)))
            gaps.push(prefix + " needs a matching access route and evidence in comments or the approval record.");
        }
      });
    }
  }

  function sectionGaps(data, key) {
    const gaps = [];
    const f = data.fields || {};
    if (key === "details") scopeGaps(data, gaps);
    if (key === "barrier") barrierGaps(data, gaps);
    if (key === "safety") {
      if (!signChecked(f, "cprSign")) gaps.push("Record whether a CPR sign is present and assess each sign requirement.");
      if (!binary(f.extremeDanger)) gaps.push("Assess extreme danger to young children.");
      if (f.extremeDanger === "Yes" && !answered(f.dangerRecord)) gaps.push("Record urgent council notification, including the location.");
      if (!answered(f.finalInspectionNotes)) gaps.push("Document the reasons for your decision under Inspection Outcome.");
    }
    if (key !== "details") {
      if (!window.qldPhysicalGaps) gaps.push("Physical checks unavailable. Reload before finalising.");
      else gaps.push(...window.qldPhysicalGaps(data, key));
    }
    return gaps;
  }

  // Reject stale snapshots that claim a pass after a checklist edit, even
  // when an old findings array has not yet been recomputed by the form.
  function checkEvidence(data, gaps) {
    const groups = window.getAllDynamicSections(data);
    if (window.qldPhotoConflict) {
      const conflict = (photos, recordId) => Array.isArray(photos) &&
        photos.some(photo => window.qldPhotoConflict(photo, data, recordId));
      if (groups.some(section => conflict(section.photos, section.recordId)) ||
          Object.values(data.photos || {}).some(photos => conflict(photos))) {
        gaps.push("Check photo ownership, inspection stamps and component IDs. Conflicting evidence is excluded from the guide.");
      }
    }
    if ((data.fields || {}).overallInspectionResult !== "Pass") return;
    const rules = window.COMPLIANCE_RULE_BANK;
    if (!Array.isArray(rules) || !rules.length) {
      gaps.push("Rule bank unavailable. Reload before finalising.");
      return;
    }
    const explicit = new Set(rules.filter(rule => !rule.category && rule.triggerValues &&
      rule.triggerValues.includes("Fail")).map(rule => rule.field));
    // Checklist controls introduced after the original bank use its wildcard.
    ["barrierDoorRoute", "barrierWindowMethod", "otherPoolBarrier",
      ...cpr.map(key => "otherPoolSign" + key)].forEach(key => explicit.add(key));
    if ([data.fields, ...groups.map(s => s.fields)].some(fields =>
      Object.keys(fields || {}).some(key => fields[key] === "Fail" && explicit.has(key)))) {
      gaps.push("At least one checklist answer is Fail. Review it before recording a Pass.");
    }
  }

  function decision(data, sections) {
    const f = data.fields || {};
    const findings = Array.isArray(data.findings) ? data.findings : [];
    const failures = findings.filter(x => x.status !== "followup" && x.id !== "overall-result-fail" && x.fieldName !== "overallInspectionResult");
    const gaps = [];
    const labels = {details: "Details", barrier: "Barrier", climbability: "Climbability", gate: "Gates", safety: "Safety"};
    sections = sections || window.getSectionCompletion(data);
    for (const key of Object.keys(labels)) {
      const missing = sectionGaps(data, key);
      if (!sections[key] || !sections[key].complete) gaps.push(labels[key] + " is incomplete.");
      gaps.push(...missing);
    }
    if (!window.QLD_RULE_VERSION || data.ruleVersion !== window.QLD_RULE_VERSION || !Array.isArray(data.findings))
      gaps.push("Reopen and review this inspection under the current rule set.");
    checkEvidence(data, gaps);
    const pass = f.overallInspectionResult === "Pass";
    const fail = f.overallInspectionResult === "Fail";
    if (pass && failures.length && !gaps.some(msg => msg.startsWith("At least one checklist"))) gaps.push("Resolve " + failures.length + " failed check(s) or change the result to Fail.");
    if (!pass && !fail) gaps.push("Record the inspector’s decision.");
    if (pass && (f.certificateReadyToIssue !== "Yes" || f.nonconformityNoticeRequired !== "No" ||
        f.reinspectionRequired !== "No" || f.extremeDanger === "Yes"))
      gaps.push("Resolve conflicting certificate, notice, reinspection or danger answers before a Pass.");
    if (fail) {
      if (f.certificateReadyToIssue !== "No") gaps.push("A failed inspection cannot be marked certificate ready.");
      if (!failures.length) gaps.push("Record the failed checks underlying this outcome.");
      if (f.nonconformityNoticeRequired !== "Yes" &&
          !(f.nonconformityNoticeRequired === "No" && documentedException(f)))
        gaps.push("Record the required notice or document the applicable exception in Official documents and follow-up.");
    }
    return { gaps: [...new Set(gaps)], failures, canPass: pass && !gaps.length, canFinalize: (pass || fail) && !gaps.length };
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
    showList(panel, "Outstanding checks", result.gaps);
    const tasks = data.findings.filter(x => x.status === "followup").map(x => x.issue || x.field);
    showList(panel, "Advice and follow-up", [...new Set(tasks)]);
    showList(panel, "Diary reminders · verify dates and local holidays", reminders(data.fields));
  };

  Object.assign(window, { qldSectionGaps: sectionGaps, qldDecision: decision, qldReminders: reminders, refreshQldWorkflow });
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
