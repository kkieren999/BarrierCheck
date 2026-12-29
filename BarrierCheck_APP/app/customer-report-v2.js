// BarrierCheck customer-facing report generator v2.
// Customer PDF contains only the inspection outcome, identified issues, rectification guidance and referenced evidence.
(function () {
  "use strict";

  var REPORT_VERSION = "20261229.2";
  var priorCloseDownloadMode = window.closeDownloadMode;
  var CLIENT_REPORT_HIDDEN_FINDING_IDS = [
    "overall-result-fail",
    "observed-nonconformitynoticerequired",
    "observed-reinspectionrequired"
  ];

  function esc(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clean(value) {
    return String(value === undefined || value === null ? "" : value).replace(/\s+/g, " ").trim();
  }

  function valueOf(name) {
    var el = document.querySelector('[name="' + name + '"]');
    if (!el) return "";
    if (el.type === "checkbox") return el.checked ? "Yes" : "No";
    return clean(el.value);
  }

  function displayDate(value) {
    if (!value) return "—";
    if (typeof window.formatDate === "function" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return window.formatDate(value);
    return value;
  }

  function library() {
    return window.BARRIER_CHECK_RECTIFICATION_LIBRARY || { rules: {}, reportPolicy: {}, sourceRegister: {} };
  }

  function fillTemplate(template, finding) {
    var replacements = {
      location: finding.item || finding.field || "the inspected area",
      item: finding.item || "the inspected item",
      field: finding.field || "item",
      value: finding.value == null ? "" : finding.value,
      requirement: finding.requirement || ""
    };
    return clean(template).replace(/\{(location|item|field|value|requirement)\}/g, function (_, key) {
      return replacements[key] === undefined || replacements[key] === null ? "" : String(replacements[key]);
    });
  }

  function photoPrefix(area) {
    var match;
    if (area === "barrier-location") return "IMG-OV";
    match = /^fence-(\d+)$/i.exec(area); if (match) return "IMG-F" + match[1];
    match = /^climbability-(\d+)$/i.exec(area); if (match) return "IMG-NCZ-F" + match[1];
    match = /^gate-(\d+)$/i.exec(area); if (match) return "IMG-G" + match[1];
    match = /^balcony-(\d+)$/i.exec(area); if (match) return "IMG-BAL" + match[1];
    match = /^retaining-wall-(\d+)$/i.exec(area); if (match) return "IMG-RW" + match[1];
    match = /^boundary-(\d+)$/i.exec(area); if (match) return "IMG-BF" + match[1];
    match = /^special-pool-feature-(\d+)$/i.exec(area); if (match) return "IMG-SP" + match[1];
    match = /^water-barrier-(\d+)$/i.exec(area); if (match) return "IMG-WB" + match[1];
    match = /^barrier-window-(\d+)$/i.exec(area); if (match) return "IMG-WIN" + match[1];
    match = /^barrier-door-(\d+)$/i.exec(area); if (match) return "IMG-DOOR" + match[1];
    var slug = clean(area).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 12);
    return "IMG-" + (slug || "GEN");
  }

  function contextualTitle(el, fallback) {
    if (!el) return fallback || "Inspection evidence";
    var selectors = [
      ".streamline-card-summary h3", ".fence-card-head h3", ".barrier-check-title h3",
      ".climbability-section-title h3", ".gate-section-title h3", ".section-heading h2", "h3"
    ];
    for (var i = 0; i < selectors.length; i += 1) {
      var node = el.querySelector(selectors[i]);
      if (node && clean(node.textContent)) return clean(node.textContent);
    }
    return fallback || "Inspection evidence";
  }

  // Old uploads could be stamped for job A but saved under B. Keep the
  // original record available to the inspector, never embed it in B's guide.
  window.qldPhotoConflict = function (photo, data, expectedRecordId) {
    if (!photo || !data) return false;
    if (photo.recordId && photo.recordId !== expectedRecordId) return true;
    var path = /^users\/([^/]+)\/inspections\/([^/]+)\//.exec(photo.path || "");
    if (path && (path[2] !== data.id || (window.firebaseUser && path[1] !== window.firebaseUser.uid))) return true;
    var stamp = String(photo.stampText || "").split(" | ");
    var number = clean((data.fields || {}).inspectionNumber || data.inspectionNumber);
    return stamp.length >= 3 && !!number && !!clean(stamp[1]) &&
      clean(stamp[1]) !== number && clean(stamp[1]) !== data.id;
  };

  function buildPhotoRegistry(data) {
    var photos = [];
    var counts = {};
    var scopeOf = window.createFindingScopes();
    Array.prototype.slice.call(document.querySelectorAll(".photo-widget")).forEach(function (widget) {
      var area = clean(widget.getAttribute("data-photo-area"));
      if (!area) return;
      var prefix = photoPrefix(area);
      var scope = scopeOf(widget);
      var structureKey = scope.key;
      var caption = scope.title || contextualTitle(scope.node, area);
      Array.prototype.slice.call(widget.querySelectorAll(".photo-box")).forEach(function (box) {
        var img = box.querySelector("img");
        var fullSrc = "";
        if (box.dataset && box.dataset.photo) {
          try {
            var record = JSON.parse(box.dataset.photo);
            if (window.qldPhotoConflict(record, data, scope.node && scope.node.dataset.recordId)) return;
            fullSrc = clean(record && (record.url || record.src));
          } catch (error) { return; }
        }
        if (!fullSrc && img && img.src) fullSrc = img.src;
        if (!fullSrc) return;
        counts[prefix] = (counts[prefix] || 0) + 1;
        var code = prefix + "-" + String(counts[prefix]).padStart(2, "0");
        photos.push({ code: code, area: area, structureKey: structureKey, src: fullSrc, caption: caption });
      });
    });
    return photos;
  }

  function findingEvidence(finding, photos) {
    var areas = finding.evidenceAreas || [];
    // Never guess from a caption, display name or an old photo number.
    return photos.filter(function (photo) {
      return finding.reportGroupKey && photo.structureKey === finding.reportGroupKey &&
        areas.indexOf(photo.area) !== -1;
    });
  }

  function filterClientFindings(findings) {
    return (findings || []).filter(function (finding) {
      return finding.status !== "followup" && CLIENT_REPORT_HIDDEN_FINDING_IDS.indexOf(finding.id) === -1;
    });
  }

  function renderFollowUps(findings, photos) {
    var items = findings.filter(function (finding) {
      return finding.status === "followup" && finding.category !== "administration";
    });
    if (!items.length) return "";
    return '<section class="bc2-section bc2-advice"><h2>Safety advice and referrals</h2>' +
      '<p>These observations may require action or specialist advice. They are separate from the failed checks.</p>' +
      items.map(function (item) {
        var type = item.category === "referral" ? "Referral" : "Follow-up";
        return '<div class="bc2-block"><b>' + esc(type + " · " + item.item) + '</b>' +
          '<p>' + esc(item.field + " — " + item.value) + '</p>' +
          (item.risk ? '<p>' + esc(item.risk) + '</p>' : '') +
          (item.recommendation ? '<p>' + esc(item.recommendation) + '</p>' : '') +
          (item.inspectorNotes ? '<p>' + esc(item.inspectorNotes) + '</p>' : '') +
          renderInlineEvidence(findingEvidence(item, photos)) + '</div>';
      }).join("") + '</section>';
  }

  function sourcesText(rule, finding) {
    if (rule && Array.isArray(rule.sources) && rule.sources.length) {
      return rule.sources.map(function (source) {
        return clean(source.document) + (source.clause ? ", " + clean(source.clause) : "");
      }).join("; ");
    }
    return clean(finding.source || "BarrierCheck rule bank");
  }

  function listHtml(items) {
    if (!Array.isArray(items) || !items.length) return "";
    return '<ul>' + items.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join("") + '</ul>';
  }

  function uniqueStrings(items) {
    var seen = Object.create(null);
    return (items || []).map(clean).filter(function (item) {
      if (!item || seen[item]) return false;
      seen[item] = true;
      return true;
    });
  }

  function reportLogicBank() {
    return window.BARRIER_CHECK_REPORT_LOGIC || { scenarios: [] };
  }

  function hasAll(ids, required) {
    return (required || []).every(function (id) { return !!ids[id]; });
  }

  function hasAny(ids, options) {
    if (!options || !options.length) return true;
    return options.some(function (id) { return !!ids[id]; });
  }

  function scenarioMatch(findings, scenario) {
    var ids = {};
    (findings || []).forEach(function (finding) {
      if (finding && finding.id) ids[finding.id] = true;
    });

    if (!hasAll(ids, scenario.all || [])) return null;
    if (scenario.anyCause && scenario.anyCause.length && !hasAny(ids, scenario.anyCause)) return null;
    if (scenario.any && scenario.any.length && !hasAny(ids, scenario.any)) return null;

    if (scenario.matchIds && scenario.minMatches) {
      var count = scenario.matchIds.filter(function (id) { return !!ids[id]; }).length;
      if (count < scenario.minMatches) return null;
    }

    var consume = scenario.consume || scenario.matchIds || [];
    var matched = (findings || []).filter(function (finding) {
      return finding && consume.indexOf(finding.id) !== -1;
    });
    return matched.length ? matched : null;
  }

  function splitBucketByCausalLogic(bucket) {
    var remaining = (bucket.findings || []).slice();
    var result = [];
    var scenarios = (reportLogicBank().scenarios || []).slice().sort(function (a, b) {
      return (b.priority || 0) - (a.priority || 0);
    });

    scenarios.forEach(function (scenario) {
      var matched = scenarioMatch(remaining, scenario);
      if (!matched || matched.length < 2) return;

      var matchedSet = {};
      matched.forEach(function (finding) { matchedSet[finding.__reportIndex] = true; });
      result.push({
        key: bucket.key + ":scenario:" + scenario.id,
        findings: matched,
        scenario: scenario,
        order: Math.min.apply(Math, matched.map(function (finding) { return finding.__reportIndex; }))
      });
      remaining = remaining.filter(function (finding) { return !matchedSet[finding.__reportIndex]; });
    });

    remaining.forEach(function (finding) {
      result.push({
        key: bucket.key + ":single:" + finding.__reportIndex,
        findings: [finding],
        scenario: null,
        order: finding.__reportIndex
      });
    });

    return result;
  }

  // The layout editor explicitly pairs one fence and one NCZ card by ID.
  // Read that relationship in the report only: no new persisted fields, no
  // title matching, no change to photo/record identity or the rule engine.
  function linkedFenceScopes(data) {
    var links = Object.create(null);
    var layout;
    try { layout = JSON.parse((data.fields || {}).barrierLayoutConfig || "{}"); }
    catch (error) { return links; }
    if (!Array.isArray(layout.fences)) return links;
    var scopeOf = window.createFindingScopes();
    var cards = Array.from(document.querySelectorAll(".fence-card"));
    layout.fences.forEach(function (run) {
      if (!run || !run.id || layout.fences.filter(function (f) { return f && f.id === run.id; }).length !== 1) return;
      var pair = cards.filter(function (card) {
        return card.dataset.layoutId === run.id &&
          ["fence", "climbabilityItem"].indexOf(card.dataset.section) !== -1;
      });
      if (pair.length !== 2) return;
      var fence = pair.find(function (card) { return card.dataset.section === "fence"; });
      var ncz = pair.find(function (card) { return card.dataset.section === "climbabilityItem"; });
      if (!fence || !ncz || !fence.dataset.recordId || !ncz.dataset.recordId) return;
      function uniqueRecord(card, sections) {
        return Array.isArray(sections) && sections.filter(function (record) {
          return record && record.recordId === card.dataset.recordId;
        }).length === 1 && cards.filter(function (other) {
          return other.dataset.section === card.dataset.section && other.dataset.recordId === card.dataset.recordId;
        }).length === 1;
      }
      if (!uniqueRecord(fence, data.fenceSections) || !uniqueRecord(ncz, data.climbabilitySections)) return;
      var key = "fence-run:" + run.id;
      var fenceScope = scopeOf(fence);
      var nczScope = scopeOf(ncz);
      var link = { key: key, title: fenceScope.title };
      links[fenceScope.key] = link;
      links[nczScope.key] = link;
    });
    return links;
  }

  function smartScenario(id) {
    var profiles = library().smartGuidance || {};
    return profiles[id] ? Object.assign({ id: id }, profiles[id]) : null;
  }

  function smartBuckets(bucket) {
    var remaining = bucket.findings.slice();
    var groups = [];
    var families = reportLogicBank().smartFamilies || [];
    function take(family) {
      var scenario = smartScenario(family.id);
      if (!scenario) return;
      var matched = remaining.filter(function (finding) {
        return family.fields.indexOf(finding.fieldName) !== -1;
      });
      if (!matched.length) return;
      var group = { key: bucket.key + ":smart:" + family.id, findings: matched, scenario: scenario,
        shared: family.shared, title: bucket.title };
      groups.push(group);
      remaining = remaining.filter(function (finding) { return matched.indexOf(finding) === -1; });
    }
    families.filter(function (family) { return !family.fallback; }).forEach(take);
    families.filter(function (family) { return family.fallback; }).forEach(function (family) {
      var causes = groups.filter(function (group) { return group.shared === family.fallback; });
      // Generic assessments may describe the same defect. If two independent
      // causes are present, do not guess which one explains the shared failure.
      if (causes.length === 1) {
        var related = remaining.filter(function (finding) {
          return family.fields.indexOf(finding.fieldName) !== -1;
        });
        causes[0].findings = causes[0].findings.concat(related);
        remaining = remaining.filter(function (finding) { return related.indexOf(finding) === -1; });
      } else take(family);
    });
    // Never broaden a legacy scenario across different original structures.
    var originalScopes = Object.create(null);
    remaining.forEach(function (finding) {
      var key = clean(finding.reportGroupKey) || "single-scope:" + finding.__reportIndex;
      if (!originalScopes[key]) originalScopes[key] = { key: key, findings: [] };
      originalScopes[key].findings.push(finding);
    });
    Object.keys(originalScopes).forEach(function (key) {
      groups = groups.concat(splitBucketByCausalLogic(originalScopes[key]));
    });
    groups.forEach(function (group) {
      group.findings.sort(function (a, b) { return a.__reportIndex - b.__reportIndex; });
      group.order = group.findings[0].__reportIndex;
    });
    return groups;
  }

  function groupClientFindings(findings, links, splitKeys) {
    var buckets = [];
    var bucketMap = Object.create(null);
    links = links || Object.create(null);
    (findings || []).forEach(function (original, index) {
      var finding = Object.assign({}, original, { __reportIndex: index });
      var scope = clean(finding.reportGroupKey) || "single-scope:" + index;
      var link = Object.prototype.hasOwnProperty.call(links, scope) ? links[scope] : null;
      var key = link ? link.key : scope;

      if (!bucketMap[key]) {
        bucketMap[key] = { key: key, findings: [], title: link && link.title };
        buckets.push(bucketMap[key]);
      }
      bucketMap[key].findings.push(finding);
    });

    var groups = [];
    buckets.forEach(function (bucket) {
      groups = groups.concat(smartBuckets(bucket));
    });
    // An inspector may split a suggested group back into the original checks.
    // This is a presentation choice only; every failed check still appears once.
    if (splitKeys && splitKeys.length) {
      groups = groups.reduce(function (result, group) {
        if (splitKeys.indexOf(group.key) === -1 || group.findings.length < 2) return result.concat(group);
        return result.concat(group.findings.map(function (finding) {
          var family = (reportLogicBank().smartFamilies || []).find(function (entry) {
            return entry.fields.indexOf(finding.fieldName) !== -1;
          });
          return { key: group.key + ":split:" + finding.__reportIndex, findings: [finding],
            scenario: null, guidance: family && smartScenario(family.id), order: finding.__reportIndex };
        }));
      }, []);
    }
    groups.sort(function (a, b) { return a.order - b.order; });
    return groups;
  }

  function ruleDetails(finding) {
    if (finding.fieldName === "barrierDoorRoute") {
      return {
        finding: finding,
        problem: "A building door gives direct access to the outdoor pool area.",
        why: "A child may reach the pool directly from the building.",
        requirement: "An ordinary outdoor pool requires separation from direct building door access.",
        options: ["Provide a compliant intervening barrier or remove direct access. A self-closing latch alone cannot resolve this access route."],
        source: "QDC MP 3.4 P1(e) and Schedule 1 item 18"
      };
    }
    var lib = library();
    var rule = lib.rules && lib.rules[finding.id] ? lib.rules[finding.id] : null;
    return {
      finding: finding,
      rule: rule,
      problem: rule && rule.customerProblemTemplate ? fillTemplate(rule.customerProblemTemplate, finding) : clean(finding.issue || ((finding.field || "Item") + " was recorded as " + (finding.value || "Fail") + ".")),
      why: rule && rule.whyItMatters ? rule.whyItMatters : clean(finding.risk || "This condition may reduce the effectiveness of the pool safety barrier."),
      requirement: rule && rule.requirementSummary ? rule.requirementSummary : clean(finding.requirement || "The item must satisfy the applicable pool safety requirement."),
      options: rule && rule.possibleRectificationOptions && rule.possibleRectificationOptions.length ? rule.possibleRectificationOptions : [clean(finding.recommendation || "Rectify this item so it satisfies the applicable pool safety requirement.")],
      itemTypes: rule && rule.possibleItemTypes ? rule.possibleItemTypes : [],
      source: sourcesText(rule, finding)
    };
  }

  function groupEvidence(group, photos) {
    var byCode = {};
    var result = [];
    (group.findings || []).forEach(function (finding) {
      findingEvidence(finding, photos).forEach(function (photo) {
        if (!photo || byCode[photo.code]) return;
        byCode[photo.code] = true;
        result.push(photo);
      });
    });
    return result;
  }

  function renderInlineEvidence(evidence) {
    if (!evidence.length) return "";
    return '<div class="bc2-block bc2-evidence"><b>Photographic evidence</b><div class="bc2-inline-photo-grid">' +
      evidence.map(function (photo) {
        return '<figure><img src="' + esc(photo.src) + '" alt="' + esc(photo.code) + '"><figcaption><strong>' + esc(photo.code) + '</strong> — ' + esc(photo.caption) + '</figcaption><button class="bc2-photo-exclude" type="button">Exclude from this report</button></figure>';
      }).join("") +
    '</div></div>';
  }

  function scenarioText(value, item) {
    return clean(String(value || "").replace(/\{item\}/g, item || "this inspection area"));
  }

  function checkText(detail) {
    var finding = detail.finding;
    var unit = finding.unit ? " " + finding.unit : "";
    var value = clean(finding.value) + unit;
    var labels = { "<=": "maximum", ">=": "minimum", ">": "more than", "<": "less than", "===": "exactly" };
    if (finding.threshold !== "" && finding.threshold != null && labels[finding.operator]) {
      value += " (" + labels[finding.operator] + " " + finding.threshold + unit + ")";
    }
    return clean(finding.field).replace(/ *\(mm\)$/i, "") + " — " + value;
  }

  function renderFindingGroup(group, index, photos) {
    var details = (group.findings || []).map(ruleDetails);
    if (!details.length) return "";

    var primary = details[0];
    var firstFinding = primary.finding;
    var item = clean(group.title || firstFinding.item || firstFinding.field || "Inspection issue");
    var scenario = group.scenario || null;
    var title = scenario ? scenarioText(scenario.title, item) : (primary.rule && primary.rule.customerTitle || item);
    var subTitle = item !== clean(title) ? item : "";
    var evidence = groupEvidence(group, photos);

    var problemHtml = '<p>' + esc(scenario ? scenarioText(scenario.problem, item) : primary.problem) + '</p>';

    var whyItems = scenario
      ? [scenarioText(scenario.why, item)]
      : uniqueStrings(details.map(function (detail) { return detail.why; }));
    var requirementItems = uniqueStrings(details.map(function (detail) {
      return detail.finding.requirement || detail.requirement;
    }));
    if (scenario && !requirementItems.length) requirementItems.push(scenarioText(scenario.requirement, item));
    var sourceItems = uniqueStrings(details.reduce(function (sources, detail) {
      return sources.concat(detail.source, detail.finding.source || "");
    }, []));
    var guidance = scenario || group.guidance;
    var options = guidance && guidance.rectificationOptions
      ? uniqueStrings(guidance.rectificationOptions.map(function (option) { return scenarioText(option, item); }))
      : uniqueStrings([].concat.apply([], details.map(function (detail) { return detail.options || []; })));
    var itemTypes = guidance ? [] : uniqueStrings([].concat.apply([], details.map(function (detail) { return detail.itemTypes || []; })));
    var notes = uniqueStrings(details.map(function (detail) { return detail.finding.inspectorNotes; }));

    return '<article class="bc2-finding" data-report-group="' + esc(group.key) + '"' + (scenario ? ' data-report-scenario="' + esc(scenario.id) + '"' : '') + '>' +
      '<div class="bc2-finding-head"><span>F' + String(index + 1).padStart(2, "0") + '</span><div><strong>' + esc(title) + '</strong>' + (subTitle ? '<small>' + esc(subTitle) + '</small>' : '') + '</div></div>' +
      '<div class="bc2-block"><b>What needs attention</b>' + problemHtml +
        '<p class="bc2-small">' + esc(whyItems.join(" ")) + '</p></div>' +
      '<div class="bc2-block bc2-options"><b>Suggested fixes</b>' + listHtml(options) + '</div>' +
      '<div class="bc2-block bc2-technical"><b>Recorded checks and requirements</b>' + listHtml(details.map(function (detail) {
          var prefix = group.title && /^structure:climbabilityItem:/.test(detail.finding.reportGroupKey) ? "NCZ: " : "";
          return prefix + checkText(detail);
        })) +
        '<p class="bc2-related-label">Requirement</p>' + (requirementItems.length === 1 ? '<p>' + esc(requirementItems[0]) + '</p>' : listHtml(requirementItems)) +
        '<p class="bc2-source"><strong>Source:</strong> ' + esc(sourceItems.join("; ")) + '</p></div>' +
      (group.findings.length > 1 ? '<div class="bc2-split-row"><button type="button" class="bc2-split">Show these checks separately</button></div>' : '') +
      (itemTypes.length ? '<div class="bc2-block bc2-items"><b>Examples of repair/component types that may be suitable</b>' + listHtml(itemTypes) + '<p class="bc2-small">These are generic examples only, not product approvals or guarantees of compliance.</p></div>' : '') +
      (notes.length ? '<div class="bc2-block"><b>Inspector notes</b>' + (notes.length === 1 ? '<p>' + esc(notes[0]) + '</p>' : listHtml(notes)) + '</div>' : '') +
      renderInlineEvidence(evidence) +
    '</article>';
  }

  function renderFindings(groups, photos) {
    var items = (groups || []).map(function (group, index) {
      return renderFindingGroup(group, index, photos);
    }).join("");
    return '<section class="bc2-section bc2-findings-section"><h2>Items requiring attention</h2>' +
      '<p class="bc2-intro">Related failed checks are grouped by issue and location. Every recorded measurement and applicable limit is retained. Suggested fixes are alternatives to review with your inspector.</p>' +
      '<p class="bc2-findings-empty"' + (groups.length ? ' hidden' : '') + '>No failed checks recorded.</p>' +
      '<div class="bc2-findings-list">' + items + '</div>' +
      '<div class="bc2-add-finding-row"><button class="bc2-add-finding" type="button">+ Add draft item</button></div>' +
    '</section>';
  }

  function reportOutcome(data, groups, manual) {
    var requested = data && data.fields && data.fields.overallInspectionResult;
    var decision = typeof window.qldDecision === "function" && data ? window.qldDecision(data) : null;
    if (manual || !decision || !decision.canFinalize || !Array.isArray(decision.gaps) || decision.gaps.length) return "Draft";
    if (requested === "Pass" && decision.canPass && Array.isArray(decision.failures) && !decision.failures.length && !groups.length) return "Pass";
    if (requested === "Fail" && groups.length) return "Fail";
    return "Draft";
  }

  function reportHeader(findings, outcome) {
    var company = clean((document.getElementById("reportCompanyName") || {}).textContent) || "BarrierCheck Inspection Report";
    var businessMeta = clean((document.getElementById("reportBusinessMeta") || {}).textContent);
    var address = valueOf("propertyAddress") || "—";
    var number = valueOf("inspectionNumber") || "—";
    var date = displayDate(valueOf("inspectionDate"));
    var owner = valueOf("ownerName") || valueOf("clientName") || "—";
    var ref = valueOf("officialRecordRef");
    var issued = valueOf("officialRecordDate");
    var result = outcome === "Pass" && !findings.length ? "Pass" : outcome === "Fail" ? "Fail" : "Draft";
    var resultClass = result.toLowerCase();

    return '<header class="bc2-header">' +
      '<div class="bc2-brand"><div><div class="bc2-kicker">Pool Safety Inspection Findings & Rectification Guide</div><h1>' + esc(company) + '</h1>' + (businessMeta ? '<p>' + esc(businessMeta) + '</p>' : '') + '</div><span class="bc2-version">Guide ' + esc(REPORT_VERSION) + '<br>Rules ' + esc(window.QLD_RULE_VERSION || "unavailable") + '</span></div>' +
      '<table class="bc2-meta"><tbody>' +
        '<tr><th>Property</th><td colspan="3">' + esc(address) + '</td></tr>' +
        '<tr><th>Inspection No.</th><td>' + esc(number) + '</td><th>Date</th><td>' + esc(date) + '</td></tr>' +
        '<tr><th>Client / Owner</th><td>' + esc(owner) + '</td><th>Outcome</th><td class="bc2-outcome"><span class="bc2-status bc2-' + resultClass + '">' + esc(result) + '</span></td></tr>' +
        (ref ? '<tr><th>Official record</th><td colspan="3">' + esc(ref) + (issued ? ' · Issued ' + esc(displayDate(issued)) : '') + '</td></tr>' : '') +
      '</tbody></table>' +
      '<p class="bc2-notice">This guide is for information only. Your inspector issues any pool safety certificate (Form 23) or nonconformity notice (such as Form 26) separately. Refer to those documents for formal decisions, deadlines and review rights.</p>' +
      '<p class="bc2-draft-info">Draft only. Review any outstanding checks and record additional defects in the inspection. Use the app’s Print / Save PDF button to archive and print a final guide.</p>' +
      '<div class="bc2-summary"' + (findings.length ? '' : ' hidden') + '><strong>' + findings.length + '</strong><span>item' + (findings.length === 1 ? '' : 's') + ' requiring attention</span></div>' +
    '</header>';
  }

  function guidanceNote() {
    var lib = library();
    var policy = lib.reportPolicy || {};
    var disclaimer = clean(policy.rectificationDisclaimer || "Possible rectification options are examples only. The selected repair must suit the actual barrier and site conditions, satisfy the applicable requirements and be confirmed by inspection after the work is complete.");
    return '<section class="bc2-guidance"><h2>Important information about rectification</h2><p>' + esc(disclaimer) + '</p><p>Examples are not product approvals. Confirm proposed repairs with your inspector before starting; maintain a safe barrier during work and seek qualified help for structural, electrical or other specialist repairs.</p></section>';
  }

  function nextSteps(findings) {
    return '<section class="bc2-next"' + ((findings || []).length ? '' : ' hidden') + '><h2>What happens next?</h2><ol><li>Refer to any nonconformity notice for the required work and time limits. Arrange rectification of the failed checks.</li><li>Ensure the completed work does not create another barrier or non-climbable-zone issue.</li><li>Contact your inspector promptly to arrange reassessment within the applicable period.</li></ol></section>';
  }

  function sourceNote() {
    return '<section class="bc2-source-note"><strong>Requirement references:</strong> Queensland Development Code MP 3.4 modifies the referenced AS 1926.1—2007 and AS 1926.2—2007 provisions and prevails to the extent of any inconsistency. This report uses plain-English summaries and clause references rather than reproducing substantial portions of the Australian Standards.</section>';
  }

  function injectStyles() {
    if (document.getElementById("customerReportV2Styles")) return;
    var style = document.createElement("style");
    style.id = "customerReportV2Styles";
    style.textContent = [
      "#customerReportV2Root{display:none}#customerReportV2Root[data-archived]{display:block}",
      "body.customer-report-v2{background:#fff!important}",
      "body.customer-report-v2>.app-shell{display:none!important}",
      "body.customer-report-v2 #customerReportV2Root{display:block;max-width:210mm;margin:0 auto;padding:10mm;background:#fff;color:#173044;font:9.2pt/1.4 Arial,sans-serif}",
      "#customerReportV2Root [hidden]{display:none!important}.bc2-draft,.bc2-draft-info{background:#fff2d9;color:#7c4700}.bc2-draft-info{display:none;padding:3mm;font-weight:bold}#customerReportV2Root[data-outcome=Draft] .bc2-draft-info{display:block}.bc2-notice{font-size:8.5pt}.bc2-advice{border-left:3px solid #a36608;padding-left:3mm}.bc2-advice .bc2-block{break-inside:avoid}",
      ".bc2-header{border-bottom:2px solid #0d82d8;padding-bottom:4mm;margin-bottom:4mm}",
      ".bc2-brand{display:flex;justify-content:space-between;gap:4mm}.bc2-brand h1{margin:1mm 0 0;color:#03286a;font-size:18pt}.bc2-brand p{margin:1.5mm 0 0;color:#5e6d77;font-size:8pt}.bc2-kicker{font-size:7.4pt;text-transform:uppercase;letter-spacing:.08em;font-weight:800;color:#0d82d8}.bc2-version{font-size:7pt;color:#8a969d}",
      ".bc2-meta{width:100%;border-collapse:collapse;margin-top:3mm}.bc2-meta th,.bc2-meta td{border:1px solid #dce5ea;padding:1.6mm 2mm;vertical-align:top}.bc2-meta th{width:23%;background:#f3f7f9;text-align:left;color:#345164}",
      ".bc2-status{display:inline-block;padding:.7mm 1.8mm;border-radius:99px;font-weight:800}.bc2-fail{background:#fdecec;color:#9d2424}.bc2-pass{background:#e9f5ec;color:#23663a}",
      ".bc2-summary{display:flex;align-items:baseline;gap:2mm;margin-top:3mm;padding:2.5mm 3mm;background:#fff4f4;border:1px solid #efd2d2;border-radius:2mm}.bc2-summary strong{font-size:18pt;color:#b3261e}.bc2-summary span{color:#6b3c3a}",
      ".bc2-section,.bc2-guidance,.bc2-next{margin-bottom:4mm}.bc2-section>h2,.bc2-guidance h2,.bc2-next h2,.bc2-appendix h2{margin:0 0 2mm;color:#03286a;font-size:12pt;border-bottom:1px solid #bed8e5;padding-bottom:1mm}.bc2-intro{margin:0 0 3mm;color:#536773;font-size:8.3pt}",
      ".bc2-finding{border:1px solid #e5c0bd;border-left:4px solid #c62828;margin:0 0 3.5mm;border-radius:2mm;break-inside:avoid;background:#fff;position:relative}.bc2-finding-head{display:flex;gap:2mm;align-items:center;padding:2mm 9mm 2mm 2.5mm;background:#fff5f4;border-bottom:1px solid #efd6d3}.bc2-finding-head>span{background:#c62828;color:#fff;font-weight:800;border-radius:99px;padding:.8mm 1.6mm;font-size:7.5pt}.bc2-finding-head strong{display:block;color:#7f211b;font-size:10pt}.bc2-finding-head small{display:block;color:#80635f;font-size:7.3pt;margin-top:.5mm}.bc2-finding-remove{position:absolute;top:1.6mm;right:1.8mm;z-index:2;width:6mm;height:6mm;border:0;border-radius:99px;background:#fff;color:#9d2424;font-size:13pt;line-height:1;cursor:pointer;box-shadow:0 0 0 1px #e7bbb7}.bc2-finding-remove:hover{background:#fdeceb}.bc2-findings-empty{margin:0 0 3mm;padding:2.5mm 3mm;background:#f7fafb;border:1px dashed #c9d8df;border-radius:2mm;color:#5d707b}.bc2-add-finding-row{display:flex;justify-content:center;margin:2mm 0 0}.bc2-add-finding{border:1px dashed #5b9fbd;background:#f4fbff;color:#0a527b;border-radius:8px;padding:2.4mm 4mm;font-weight:800;cursor:pointer}.bc2-add-finding:hover{background:#eaf7fd}",
      ".bc2-block{padding:2mm 2.7mm;border-bottom:1px solid #edf0f2}.bc2-block:last-child{border-bottom:0}.bc2-block>b{display:block;color:#29495d;font-size:7.8pt;margin-bottom:.7mm}.bc2-block p{margin:0}.bc2-block ul{margin:1mm 0 0 4mm;padding-left:4mm}.bc2-block li{margin:.6mm 0}.bc2-source{margin-top:1.2mm!important;color:#536773;font-size:7.7pt}.bc2-options{background:#f7fbfd}.bc2-items{background:#fbfcfd}.bc2-small{margin-top:1mm!important;color:#687780;font-size:7.2pt;font-style:italic}.bc2-evidence{background:#f8fafb}",
      ".bc2-guidance,.bc2-next,.bc2-source-note,.bc2-compliant{padding:2.5mm 3mm;border:1px solid #d8e4ea;background:#f8fbfc;break-inside:avoid}.bc2-guidance p,.bc2-next p,.bc2-source-note p,.bc2-compliant p{margin:1mm 0 0}.bc2-next ol{margin:1mm 0 0 5mm;padding-left:4mm}.bc2-next li{margin:.7mm 0}.bc2-source-note{font-size:7.4pt;color:#536570;margin:4mm 0}",
      ".bc2-inline-photo-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3mm;margin-top:1.5mm}.bc2-inline-photo-grid figure{margin:0;border:1px solid #d7e2e7;border-radius:2mm;padding:1.5mm;background:#fff;break-inside:avoid;position:relative}.bc2-inline-photo-grid img{width:100%;height:58mm;object-fit:contain;background:#f5f7f8}.bc2-inline-photo-grid figcaption{margin-top:1mm;font-size:7.2pt;color:#52636d}.bc2-photo-exclude{margin-top:1.5mm;border:1px solid #c9dbe3;background:#fff;color:#36596b;border-radius:5px;padding:1.2mm 2mm;font-size:7pt;cursor:pointer}",
      ".bc2-split-row{padding:1.2mm 2.7mm;border-bottom:1px solid #edf0f2}.bc2-split{border:1px solid #c9dbe3;background:#fff;color:#36596b;border-radius:5px;padding:1.2mm 2mm;font-size:8pt;cursor:pointer}.bc2-technical{font-size:8pt}.bc2-technical ul{margin-top:.5mm}.bc2-related-label{margin-top:1.5mm!important;font-weight:700;color:#3d5664}.bc2-editable[contenteditable]{outline:1px dashed transparent;border-radius:2px;transition:outline-color .15s,background .15s}.bc2-editable[contenteditable]:hover{outline-color:#80b9d4;background:#f4fbff}.bc2-editable[contenteditable]:focus{outline:2px solid #0d82d8;background:#fff;box-shadow:0 0 0 2px rgba(13,130,216,.08)}",
      "#bc2EditorBar{position:fixed;z-index:1000002;left:50%;top:10px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;max-width:calc(100vw - 20px);padding:8px 10px;background:#0b3553;color:#fff;border-radius:12px;box-shadow:0 6px 22px rgba(0,0,0,.22);font:13px/1.25 Arial,sans-serif}#bc2EditorBar .bc2-editor-note{font-weight:700;margin-right:6px;white-space:nowrap}#bc2EditorBar button{border:0;border-radius:8px;padding:8px 11px;font-weight:700;cursor:pointer}#bc2EditorBar .bc2-print{background:#fff;color:#073158}#bc2EditorBar .bc2-reset{background:#dcedf6;color:#073158}#bc2EditorBar .bc2-close{background:#ffe7e5;color:#8b201b}",
      "@media screen{body.customer-report-v2 #customerReportV2Root{box-shadow:0 0 30px rgba(0,0,0,.12);margin-top:64px;margin-bottom:70px}.download-close-btn{display:none!important}}",
      "@media screen and (max-width:760px){#bc2EditorBar{width:calc(100% - 20px);justify-content:center;gap:4px;top:4px;padding:5px}#bc2EditorBar .bc2-editor-note{display:none}#bc2EditorBar button{font-size:12px;padding:6px}body.customer-report-v2 #customerReportV2Root{padding:4mm;overflow-wrap:anywhere;margin-top:76px}}",
      "@media print{#customerReportV2Root:not([data-archived]) .bc2-status{display:none!important}#customerReportV2Root:not([data-archived]) .bc2-draft-info{display:block!important}#customerReportV2Root:not([data-archived]) .bc2-outcome::before{content:'Draft';font-weight:bold}}",
      "@media print{@page{size:A4;margin:8mm 9mm}body.customer-report-v2 #customerReportV2Root{display:block!important;max-width:none!important;margin:0!important;padding:0!important}body.customer-report-v2>.app-shell,body.customer-report-v2 .download-close-btn,#bc2EditorBar,.bc2-photo-exclude,.bc2-finding-remove,.bc2-add-finding-row,.bc2-split-row{display:none!important}.bc2-editable[contenteditable]{outline:0!important;background:transparent!important;box-shadow:none!important}.bc2-finding{break-inside:auto}.bc2-finding-head,.bc2-block{break-inside:avoid}.bc2-inline-photo-grid img{height:56mm}}"
    ].join("\n");
    document.head.appendChild(style);
  }

  // Ignore save timestamps and archive metadata when checking whether the
  // current form still matches the preview. Include all dynamic components.
  function inspectionState(data) {
    var values = [data.id, data.ruleVersion, data.inspectorSnapshot, data.fields, data.photos, data.findings];
    Object.keys(data).sort().forEach(function (key) {
      if (/Sections$/.test(key)) values.push([key, data[key]]);
    });
    return JSON.stringify(values);
  }

  function buildReport() {
    injectStyles();
    var oldCompact = document.getElementById("compactReportRoot");
    if (oldCompact) oldCompact.remove();
    var old = document.getElementById("customerReportV2Root");
    if (old) old.remove();
    if (typeof window.refreshSummary === "function") window.refreshSummary(true);

    var data = window.gatherInspectionData();
    var allFindings = data.findings;
    var findings = filterClientFindings(allFindings);
    var groups = groupClientFindings(findings, linkedFenceScopes(data));
    var photos = buildPhotoRegistry(data);
    var findingsHtml = renderFindings(groups, photos);

    var root = document.createElement("main");
    root.id = "customerReportV2Root";
    root.setAttribute("aria-label", "Customer inspection findings and rectification guide");
    root.previewState = inspectionState(data);
    root.splitGroupKeys = [];
    root.reportGroups = groups;
    root.reportPhotos = photos;
    var outcome = reportOutcome(data, groups, false);
    root.dataset.outcome = outcome;
    root.innerHTML = reportHeader(groups, outcome) + findingsHtml + renderFollowUps(allFindings, photos) + guidanceNote() + nextSteps(groups) + sourceNote();
    document.body.appendChild(root);
    return root;
  }

  function waitForReportImages(root) {
    var images = root ? Array.prototype.slice.call(root.querySelectorAll("img")) : [];
    if (!images.length) return Promise.resolve();

    return Promise.all(images.map(function (img) {
      if (img.complete) return Promise.resolve();
      return new Promise(function (resolve) {
        var settled = false;
        function done() {
          if (settled) return;
          settled = true;
          resolve();
        }
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
        window.setTimeout(done, 5000);
      });
    }));
  }

  function makeReportTextEditable(scope) {
    // Generated evidence, tests, outcome, sources and identifiers are
    // immutable. Edit recommendations or annotate a new draft item only.
    var selector = scope.classList.contains("bc2-manual-finding")
      ? ".bc2-finding-head strong, .bc2-block p, .bc2-block li"
      : ".bc2-options li";
    scope.querySelectorAll(selector).forEach(function (el) {
      el.setAttribute("contenteditable", "plaintext-only");
      el.setAttribute("spellcheck", "true");
      el.classList.add("bc2-editable");
    });
  }

  function setOutcome(root, outcome) {
    root.dataset.outcome = outcome;
    var badge = root.querySelector(".bc2-status");
    badge.textContent = outcome;
    badge.className = "bc2-status bc2-" + outcome.toLowerCase();
    var print = document.querySelector("#bc2EditorBar .bc2-print");
    if (print) print.textContent = outcome === "Draft" ? "Print draft" : "Print / Save PDF";
  }

  function validatePreview(root) {
    setOutcome(root, "Draft");
    var data = window.gatherInspectionData();
    if (inspectionState(data) !== root.previewState) return null;
    var generated = root.querySelectorAll(".bc2-finding:not(.bc2-manual-finding)");
    var groups = groupClientFindings(filterClientFindings(data.findings), linkedFenceScopes(data), root.splitGroupKeys);
    if (generated.length !== groups.length) return null;
    // Verify the same deterministic partition and order, not just card count.
    if (groups.some(function (group, index) {
      return generated[index].getAttribute("data-report-group") !== group.key;
    })) return null;
    var manual = root.querySelector(".bc2-manual-finding");
    setOutcome(root, reportOutcome(data, groups, manual));
    return data;
  }

  function syncFindingControls(root) {
    if (!root) return;
    var findings = Array.prototype.slice.call(root.querySelectorAll(".bc2-findings-list .bc2-finding"));
    findings.forEach(function (article, index) {
      var number = article.querySelector(".bc2-finding-head>span");
      if (number) number.textContent = "F" + String(index + 1).padStart(2, "0");
    });

    var empty = root.querySelector(".bc2-findings-empty");
    if (empty) empty.hidden = findings.length > 0;

    var summary = root.querySelector(".bc2-summary");
    if (summary) {
      summary.hidden = findings.length === 0;
      var count = summary.querySelector("strong");
      var label = summary.querySelector("span");
      if (count) count.textContent = String(findings.length);
      if (label) label.textContent = "item" + (findings.length === 1 ? "" : "s") + " requiring attention";
    }

    var next = root.querySelector(".bc2-next");
    if (next) next.hidden = findings.length === 0;
    validatePreview(root);
  }

  function addManualFinding(root) {
    if (!root) return;
    var list = root.querySelector(".bc2-findings-list");
    if (!list) return;

    var article = document.createElement("article");
    article.className = "bc2-finding bc2-manual-finding";
    article.setAttribute("data-report-group", "manual");
    article.innerHTML =
      '<button class="bc2-finding-remove" type="button" aria-label="Remove this item from report" title="Remove from report">×</button>' +
      '<div class="bc2-finding-head"><span>F00</span><div><strong>New item requiring attention</strong><small>Click the text below to edit this client-facing item.</small></div></div>' +
      '<div class="bc2-block"><b>What needs attention</b><p>Describe the issue observed.</p></div>' +
      '<div class="bc2-block"><b>Why this matters</b><p>Explain why this condition matters.</p></div>' +
      '<div class="bc2-block"><b>Requirement</b><p>Describe the requirement that needs to be met.</p></div>' +
      '<div class="bc2-block bc2-options"><b>Possible ways to rectify the issue</b><ul><li>Describe the recommended rectification action.</li></ul></div>';

    list.appendChild(article);
    makeReportTextEditable(article);
    syncFindingControls(root);
    article.scrollIntoView({ block: "center" });
    var title = article.querySelector(".bc2-finding-head strong");
    if (title && typeof title.focus === "function") title.focus();
  }

  function enableReportEditing(root) {
    if (!root) return;
    makeReportTextEditable(root);

    if (root.dataset.bcReportControlsBound !== "1") {
      root.dataset.bcReportControlsBound = "1";
      root.addEventListener("click", function (event) {
        var photoButton = event.target.closest(".bc2-photo-exclude");
        if (photoButton && root.contains(photoButton)) {
          var figure = photoButton.closest("figure");
          var grid = photoButton.closest(".bc2-inline-photo-grid");
          var block = photoButton.closest(".bc2-evidence");
          if (figure) figure.remove();
          if (grid && !grid.querySelector("figure") && block) block.remove();
          return;
        }

        var splitButton = event.target.closest(".bc2-split");
        if (splitButton && root.contains(splitButton)) {
          var groupedArticle = splitButton.closest(".bc2-finding");
          var key = groupedArticle && groupedArticle.getAttribute("data-report-group");
          var group = (root.reportGroups || []).find(function (entry) { return entry.key === key; });
          if (!group || group.findings.length < 2 || !validatePreview(root)) return;
          if (!window.confirm("Show these checks individually? Repair-option edits and photo exclusions on this item will reset. Other report items stay unchanged.")) return;
          var data = window.gatherInspectionData();
          var splitKeys = root.splitGroupKeys.concat(key);
          var nextGroups = groupClientFindings(filterClientFindings(data.findings), linkedFenceScopes(data), splitKeys);
          // Separate checks may interleave with other groups. Reorder only the
          // generated cards; do not rebuild or discard edits on other items.
          var existing = new Map(Array.from(root.querySelectorAll(".bc2-finding:not(.bc2-manual-finding)")).map(function (article) {
            return [article.getAttribute("data-report-group"), article];
          }));
          var list = root.querySelector(".bc2-findings-list");
          var manual = list.querySelector(".bc2-manual-finding");
          groupedArticle.remove();
          nextGroups.forEach(function (entry, index) {
            var article = existing.get(entry.key);
            if (!article) {
              var template = document.createElement("template");
              template.innerHTML = renderFindingGroup(entry, index, root.reportPhotos);
              article = template.content.firstElementChild;
              makeReportTextEditable(article);
            }
            list.insertBefore(article, manual || null);
          });
          root.splitGroupKeys = splitKeys;
          root.reportGroups = nextGroups;
          syncFindingControls(root);
          return;
        }

        var removeButton = event.target.closest(".bc2-finding-remove");
        if (removeButton && root.contains(removeButton)) {
          var article = removeButton.closest(".bc2-finding");
          if (article && article.classList.contains("bc2-manual-finding")) article.remove();
          syncFindingControls(root);
          return;
        }

        var addButton = event.target.closest(".bc2-add-finding");
        if (addButton && root.contains(addButton)) {
          addManualFinding(root);
        }
      });
    }

    syncFindingControls(root);
  }

  function removeEditorBar() {
    var bar = document.getElementById("bc2EditorBar");
    if (bar) bar.remove();
  }

  function reportSnapshot(root, data) {
    var copy = root.cloneNode(true);
    copy.querySelectorAll("button, .bc2-add-finding-row, .bc2-split-row, .bc2-draft-info").forEach(function (el) { el.remove(); });
    copy.querySelectorAll("[contenteditable]").forEach(function (el) {
      el.textContent = el.textContent;
      el.removeAttribute("contenteditable");
    });
    copy.setAttribute("data-archived", "true");
    copy.removeAttribute("inert");
    return {
      createdAt: new Date().toISOString(),
      reportVersion: REPORT_VERSION,
      ruleVersion: data.ruleVersion || window.QLD_RULE_VERSION,
      outcome: root.dataset.outcome,
      html: copy.outerHTML,
      styles: document.getElementById("customerReportV2Styles").textContent
    };
  }

  async function printReport(root, bar) {
    if (!root || root.inert) return;
    root.inert = true;
    bar.inert = true;
    try {
      await waitForReportImages(root);
      if (!root.isConnected) return;
      if (Array.from(root.querySelectorAll("img")).some(function (img) { return !img.complete || !img.naturalWidth; })) {
        throw new Error("An evidence photo did not load. Retry or exclude it from this guide.");
      }
      var data = validatePreview(root);
      if (!data) throw new Error("The inspection changed. Reset the preview before printing.");
      if (root.dataset.outcome !== "Draft") {
        var snapshot = reportSnapshot(root, data);
        if (!snapshot.ruleVersion || typeof window.archiveReportSnapshot !== "function") {
          throw new Error("The report archive or rule version is unavailable. Reload before printing.");
        }
        await window.archiveReportSnapshot(data.id, snapshot);
        if (!root.isConnected || !validatePreview(root) || root.dataset.outcome !== snapshot.outcome ||
            reportSnapshot(root, data).html !== snapshot.html) {
          throw new Error("The inspection changed while saving. Reset the preview before printing.");
        }
        root.setAttribute("data-archived", "true");
      }
      window.print();
    } catch (error) {
      window.alert("Printing stopped. " + error.message);
    } finally {
      root.removeAttribute("data-archived");
      root.inert = false;
      bar.inert = false;
    }
  }

  // Native browser printing cannot await a save. Without a validated
  // snapshot, print only a draft, even when the preview had been complete.
  window.addEventListener("beforeprint", function () {
    var root = document.getElementById("customerReportV2Root");
    if (!root) return;
    if (!root.hasAttribute("data-archived") || !validatePreview(root) || root.dataset.outcome === "Draft") {
      root.removeAttribute("data-archived");
      setOutcome(root, "Draft");
    }
  });
  window.addEventListener("afterprint", function () {
    var root = document.getElementById("customerReportV2Root");
    if (root) {
      root.removeAttribute("data-archived");
      validatePreview(root);
    }
  });

  function ensureEditorBar() {
    removeEditorBar();
    var bar = document.createElement("div");
    bar.id = "bc2EditorBar";
    bar.innerHTML =
      '<span class="bc2-editor-note">Review grouped items &amp; edit fixes</span>' +
      '<button class="bc2-print" type="button">Print / Save PDF</button>' +
      '<button class="bc2-reset" type="button">Reset preview</button>' +
      '<button class="bc2-close" type="button">Close</button>';

    bar.querySelector(".bc2-print").addEventListener("click", function () {
      printReport(document.getElementById("customerReportV2Root"), bar);
    });

    bar.querySelector(".bc2-reset").addEventListener("click", function () {
      var root = buildReport();
      enableReportEditing(root);
      window.scrollTo(0, 0);
    });

    bar.querySelector(".bc2-close").addEventListener("click", function () {
      window.closeDownloadMode();
    });

    document.body.appendChild(bar);
  }

  window.enterDownloadMode = function () {
    var reportRoot = buildReport();
    document.body.classList.remove("compact-report-mode");
    document.body.classList.add("download-mode", "customer-report-v2");
    var closeBtn = document.getElementById("downloadCloseBtn");
    if (closeBtn) closeBtn.hidden = true;
    ensureEditorBar();
    enableReportEditing(reportRoot);
    window.scrollTo(0, 0);
  };

  window.closeDownloadMode = function () {
    removeEditorBar();
    var root = document.getElementById("customerReportV2Root");
    if (root) root.remove();
    document.body.classList.remove("customer-report-v2");
    if (typeof priorCloseDownloadMode === "function") return priorCloseDownloadMode.apply(this, arguments);
    document.body.classList.remove("download-mode");
    var closeBtn = document.getElementById("downloadCloseBtn");
    if (closeBtn) closeBtn.hidden = true;
  };
})();
