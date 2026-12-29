// Inspection review UI: editor destinations are calculated from a current
// snapshot. No persistence, report markup or historical record is changed here.
(function () {
  "use strict";
  const tabs = ["details", "barrier", "climbability", "gate", "safety"];
  const selectors = {
    fenceSections: "#fenceSections .fence-card", climbabilitySections: "#climbabilitySections .climbability-card",
    gateSections: "#gateSectionGroups .gate-card", otherPoolSections: "#otherPoolSections .other-pool-card",
    balconySections: "#balconySections .fence-card", retainingWallSections: "#retainingWallSections .fence-card",
    boundarySections: "#boundarySections .fence-card", waterBarrierSections: "#waterBarrierSections .fence-card",
    specialPoolFeatureSections: "#specialPoolFeatureSections .fence-card", barrierWindowSections: "#barrierWindowSections .fence-card",
    barrierDoorSections: "#barrierDoorSections .fence-card", temporaryFenceSections: "#temporaryFenceSections .fence-card",
    decommissionedPoolSections: "#decommissionedPoolSections .fence-card", referralSections: "#referralSections .fence-card"
  };
  const addControls = {
    balconySections:"addBalconySectionBtn", retainingWallSections:"addRetainingWallSectionBtn",
    boundarySections:"addBoundarySectionBtn", waterBarrierSections:"addWaterBarrierSectionBtn",
    specialPoolFeatureSections:"addSpecialPoolFeatureSectionBtn", barrierWindowSections:"addBarrierWindowSectionBtn",
    barrierDoorSections:"addBarrierDoorSectionBtn", otherPoolSections:"addOtherPool"
  };
  const q = (selector, root = document) => root.querySelector(selector);
  const qa = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const named = (root, name) => root && qa("[name]", root).find(el => el.name === name);
  const pageOf = el => el?.closest(".page")?.id;
  const labelOf = el => el?.closest(".field, .check-field, .toggle-field, label");
  const canTarget = el => el && !el.disabled && el.type !== "hidden" &&
    !el.closest("[hidden], .bcq-not-applicable, .bcq-hidden-source, .streamline-hidden, [aria-hidden=true]");
  const titleOf = el => (labelOf(el)?.querySelector("span")?.textContent || el?.textContent || el?.name || "").trim();
  const empty = el => el && el.matches("input,select,textarea") && (/^(checkbox|radio)$/.test(el.type) ? !el.checked : !String(el.value ?? "").trim() || (el.type === "number" && !el.validity.valid));
  let refreshTimer, returnJob, highlighted;
  const signSuffixes = ["Visible", "Weatherproof", "MinimumSize", "ContentCompliant"];

  function signScope(el) {
    const prefix = el?.name?.startsWith("otherPoolSign") ? "otherPoolSign" : el?.name?.startsWith("cprSign") ? "cprSign" : "";
    if (!prefix || !signSuffixes.some(s => prefix + s === el.name)) return null;
    return {prefix, root: prefix === "otherPoolSign" ? el.closest(".other-pool-card") : q("#safety")};
  }

  function applicable(el) {
    const sign = signScope(el);
    return !sign || named(sign.root, sign.prefix + "PresentSafety")?.value === "Pass";
  }

  function refreshSigns() {
    const scopes = [[q("#safety"), "cprSign"], ...qa(".other-pool-card").map(card => [card, "otherPoolSign"])];
    for (const [root, prefix] of scopes) {
      if (!root) continue;
      const parent = named(root, prefix + "PresentSafety");
      if (!parent) continue;
      let note = q(".qld-sign-status", labelOf(parent));
      if (!note) {
        note = document.createElement("small");
        note.className = "qld-sign-status";
        note.setAttribute("aria-live", "polite");
        labelOf(parent).appendChild(note);
      }
      note.textContent = parent.value === "Fail" ? "Missing sign — record the nonconformity; further sign checks do not apply." :
        parent.value === "Pass" ? "" : "Record whether a sign is present to display the relevant checks.";
      parent.dataset.reviewPresence = parent.value;
      for (const suffix of signSuffixes) {
        const child = named(root, prefix + suffix);
        if (!child) continue;
        const label = labelOf(child);
        label.classList.add("qld-sign-child");
        label.hidden = parent.value !== "Pass";
        child.disabled = label.hidden; // the existing snapshot collector retains the values
        if (label.hidden) label.classList.remove("required-field", "required-missing", "compliance-pass", "compliance-fail", "compliance-na");
      }
    }
  }

  function handleSignChange(event) {
    const el = event.target;
    if (!["cprSignPresentSafety", "otherPoolSignPresentSafety"].includes(el.name)) return;
    const prefix = el.name.replace("PresentSafety", "");
    const root = prefix === "cprSign" ? q("#safety") : el.closest(".other-pool-card");
    // Only a deliberate change to present requires fresh assessment. Opening
    // a historical job never clears its recorded answers.
    if (el.value === "Pass" && el.dataset.reviewPresence !== "Pass") {
      for (const suffix of signSuffixes) {
        const child = named(root, prefix + suffix);
        if (child) child.value = "";
      }
    }
    refreshSigns();
    window.updateComplianceUI?.(root);
    window.markFailures?.();
    scheduleRefresh();
  }

  function cardFor(issue) {
    const selector = selectors[issue.collection];
    if (!selector) return null;
    const cards = qa(selector);
    if (issue.recordId) return cards.find(card => card.dataset.recordId === issue.recordId) || null;
    if (issue.layoutId) return cards.find(card => card.dataset.layoutId === issue.layoutId) || null;
    return cards[issue.index] || null;
  }

  function overview(issue, field) {
    const gate = issue.collection === "gateSections";
    const rows = qa(gate ? "#streamlineGateEditors [data-gate-id]" : "#streamlineFenceEditors [data-fence-id]");
    const row = issue.layoutId ? rows.find(el => (gate ? el.dataset.gateId : el.dataset.fenceId) === issue.layoutId) : rows[issue.index];
    if (!row) return q(gate ? "#streamlineAddGate" : "#streamlineAddFence");
    if (field === "@materialType" || field === "@finishSafe") return qa("[data-bcq-field]", row).find(el => el.dataset.bcqField === field.slice(1));
    return qa(gate ? "[data-gate-field]" : "[data-fence-field]", row).find(el => (gate ? el.dataset.gateField : el.dataset.fenceField) === field.slice(1));
  }

  function resolve(issue, field) {
    const card = cardFor(issue);
    let el;
    if (field.startsWith("#")) el = q(field);
    else if (field.startsWith("@component:")) el = qa("[data-component-key]").find(x => x.dataset.componentKey === field.slice(11));
    else if (field.startsWith("@add:")) el = document.getElementById(addControls[field.slice(5)]);
    else if (["@location","@customName","@materialType","@finishSafe"].includes(field)) el = overview(issue, field);
    else if (field.startsWith("@")) {
      const sel = {"@groundOpeningObserved":"[data-bcq-ground-observed]", "@gapObserved":"[data-bcq-gate-gap-observed]",
        "@nczClimbables":"[data-bcq-ncz-climbables]", "@boundaryRunId":"[data-qld-boundary]"}[field];
      el = card && sel ? q(sel, card) : null;
    } else if (issue.collection) {
      if (!card) return null;
      el = named(card, field);
      // The NCZ-side control can be derived from a separate fence measurement.
      if (field === "fenceHeight" && issue.collection === "climbabilitySections")
        el = named(cardFor({...issue, collection:"fenceSections", recordId:""}), field);
    } else {
      const root = issue.tab ? document.getElementById(issue.tab) : document;
      el = root && qa("[name]", root).find(node => node.name === field && !node.closest(".fence-card"));
      if (!el) el = qa(".page [name]").find(node => node.name === field && !node.closest(".fence-card"));
    }
    return canTarget(el) ? {el, tab:pageOf(el)} : null;
  }

  function targets(issue) {
    const entries = (issue.fields || []).map(field => ({field, target:resolve(issue, field)})).filter(x => x.target?.tab);
    // A composite check can contain several unanswered controls. Expose each
    // of them, not merely the first card; for conflicts choose relevant input.
    const missing = entries.filter(x => empty(x.target.el));
    return missing.length ? missing : entries.filter(x => x.target.el.value === "N/A").slice(0,1).concat(entries.slice(0,1)).slice(0,1);
  }

  function jump(issue, field, jobId) {
    if (!window.inspectionStarted || window.currentInspectionId !== jobId || !["summary", ...tabs].includes(window.currentTab)) return;
    const target = resolve(issue, field);
    const card = cardFor(issue);
    const tab = target?.tab || pageOf(card) || issue.tab;
    if (!tabs.includes(tab)) return;
    returnJob = jobId;
    window.showTab(tab);
    const node = target?.el || card || document.getElementById(tab);
    for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.tagName === "DETAILS") ancestor.open = true;
    }
    highlighted?.classList.remove("qld-review-target");
    highlighted = labelOf(node) || node;
    highlighted.classList.add("qld-review-target");
    if (!highlighted.hasAttribute("tabindex")) highlighted.tabIndex = -1;
    highlighted.focus({preventScroll:true});
    // Wait for expanded details and the active page to lay out.
    const destination = highlighted;
    requestAnimationFrame(() => { if (window.currentInspectionId === jobId && highlighted === destination) destination.scrollIntoView({block:"center", inline:"nearest", behavior:"instant"}); });
    updateReturnButton();
  }

  function updateReturnButton() {
    const span = q("#reviewSummaryBtn > span");
    if (!span) return;
    if (window.currentTab === "home" || window.currentTab === "summary" || returnJob !== window.currentInspectionId) {
      returnJob = null;
      highlighted?.classList.remove("qld-review-target");
      highlighted = null;
    }
    span.textContent = returnJob ? "Return to Review Summary" : "Review Summary / Download Report";
  }

  function renderIssues(panel, data, result) {
    const issues = result.issues || [];
    if (!issues.length) return;
    const groups = new Map();
    function put(issue, field, target) {
      const key = target?.el || [issue.tab, issue.collection, issue.recordId || issue.index, issue.message].join("|");
      let row = groups.get(key);
      if (!row) {
        row = {issue, field, target, messages:new Set(), conflict:false};
        groups.set(key, row);
      }
      row.conflict ||= issue.kind === "conflict";
      if (!issue.question) row.messages.add(issue.message);
    }
    for (const issue of issues) {
      if (issue.system) { put(issue, "", null); continue; }
      const choices = targets(issue);
      if (choices.length) choices.forEach(({field,target}) => put(issue, field, target));
      else put(issue, "", null);
    }
    const heading = document.createElement("strong");
    heading.textContent = groups.size + " outstanding " + (groups.size === 1 ? "item" : "items");
    panel.appendChild(heading);
    const list = document.createElement("ul");
    list.className = "qld-review-list";
    for (const row of groups.values()) {
      const item = document.createElement("li");
      const wrap = document.createElement(row.issue.system || (!row.target && !row.issue.tab && !row.issue.collection) ? "div" : "button");
      wrap.className = "qld-review-item";
      const heading = document.createElement("span");
      heading.className = "qld-review-item-title";
      const fieldTitle = row.target && titleOf(row.target.el);
      heading.textContent = (row.conflict ? "Outcome conflict · " : "") + (row.issue.label || "Review") + (fieldTitle ? " · " + fieldTitle : "");
      wrap.appendChild(heading);
      const body = document.createElement("span");
      body.className = "qld-review-item-message";
      body.textContent = [...row.messages].join(" ") || (fieldTitle ? "Complete or review this answer." : row.issue.message);
      wrap.appendChild(body);
      if (wrap.tagName === "BUTTON") {
        wrap.type = "button";
        const link = document.createElement("span");
        link.className = "qld-review-item-link";
        link.textContent = "Go to " + (row.target ? "item" : "section") + " ›";
        wrap.appendChild(link);
        wrap.addEventListener("click", () => jump(row.issue, row.field, data.id));
      }
      item.appendChild(wrap);
      list.appendChild(item);
    }
    panel.appendChild(list);
  }

  function updateProgress(data, result) {
    for (const key of tabs) {
      const tab = q('.tab[data-tab="' + key + '"]');
      if (!tab) continue;
      let count = q(".qld-tab-count", tab);
      if (!count) {
        count = document.createElement("small");
        count.className = "qld-tab-count";
        tab.appendChild(count);
      }
      const status = result?.progress?.[key];
      count.hidden = !status?.total;
      count.textContent = status?.total ? status.completed + "/" + status.total : "";
      count.classList.toggle("qld-complete", !!status?.total && status.completed === status.total);
      const label = q("span", tab)?.textContent || key;
      tab.setAttribute("aria-label", status?.total ? label + ", " + status.completed + " of " + status.total + " checks complete" : label);
    }
    // The field markers are derived from exactly the same applicable checks.
    qa(".required-field, .required-missing").forEach(el => el.classList.remove("required-field","required-missing"));
    if (!data) return;
    for (const key of tabs) for (const check of window.qldSectionChecks(data, key)) {
      if (check.ok && !check.question) continue;
      for (const {target} of targets(check)) {
        const label = labelOf(target.el);
        if (!label || !target.el.matches("input,select,textarea")) continue;
        label.classList.add("required-field");
        if (!check.ok) label.classList.add("required-missing");
      }
    }
  }

  function scheduleRefresh() {
    // Navigation and job identity change immediately; only expensive progress
    // recomputation is debounced. Never carry a prior job's return label.
    updateReturnButton();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      updateReturnButton();
      if (!window.inspectionStarted || !window.currentInspectionId || window.currentTab === "home") {
        updateProgress(null,null);
        return;
      }
      if (window.downloadModeActive || window.currentTab === "ask") return;
      const data = window.gatherInspectionData();
      updateProgress(data, window.qldDecision(data));
    }, 100);
  }

  Object.assign(window, {qldElementApplicable: applicable, qldRefreshSignUI: refreshSigns,
    qldRenderReviewIssues: renderIssues, qldScheduleReviewRefresh: scheduleRefresh, qldReviewJump: jump});
  document.addEventListener("DOMContentLoaded", () => {
    refreshSigns();
    document.addEventListener("change", handleSignChange, true);
    document.addEventListener("input", scheduleRefresh);
    document.addEventListener("change", scheduleRefresh);
    document.addEventListener("barriercheck:layout-changed", scheduleRefresh);
    // Newly loaded or added cards may not dispatch a change event.
    if (typeof MutationObserver === "function") {
      const observer = new MutationObserver(() => { refreshSigns(); scheduleRefresh(); });
      for (const selector of Object.values(selectors)) {
        const container = q(selector.split(" ")[0]);
        if (container) observer.observe(container, {childList:true});
      }
    }
  });
})();
