// Use the same bounded set of sources on a phone and in the callable.
// Technical topics are navigation aids only, excluded from the AI evidence.
(function (root, build) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = build(require("./ask-sources"));
  else if (root.BarrierSources) root.BarrierSearch = build(root.BarrierSources);
})(typeof window === "object" ? window : globalThis, function (library) {
  "use strict";
  const qdc = library.sources.find(source => source.id === "qdc");
  const locators = [
    ["gate", "Gate, latch and hinge checks", 6, "item 15", "Identify the gate type, latch arrangement, approach side and measurement points. Verify the specific gate test in the adopted standard."],
    ["ncz", "Non-climbable zone and clear areas", 5, "items 5–14, pp 5–6", "Identify the NCZ side, object, height and horizontal distance. Match the layout to the original figures, including any exceptions."],
    ["boundary", "Boundary fence height and NCZ side", 5, "items 1, 6–7", "Record both ground levels and identify which side provides the NCZ. Verify the layout and the applicable figure before deciding."],
    ["water", "Water used as a barrier", 6, "item 17", "Identify the water feature, its extent, the levels and any access around its ends. Check the original provision and figure."],
    ["temporary", "Temporary fencing", 5, "items 3–4", "Confirm the work stage, time in place, approvals and how access is restricted throughout the work."],
    ["building", "Windows, doors, balconies and building access", 7, "items 18–20 and 26–30", "Identify the opening, its use and whether the pool is indoors. Check the adopted provisions for this opening and any relevant diagrams."],
    ["fence", "Barrier height, gaps and materials", 5, "items 1 and 5–14, pp 5–6", "Identify the material, actual openings and finished ground levels. Check the applicable limits and exceptions in the adopted standard."],
    ["above", "Above-ground pools", 7, "item 21", "Check how access is gained, including any ladder, platform and nearby objects. Verify requirements for each access path."]
  ].map(([id, title, page, item, check]) => ({
    id: "qdc-" + id, title, source: qdc.id, section: "Schedule 1, " + item + " · p " + page,
    url: qdc.url + "#page=" + page,
    answer: "Open the Queensland modifications and check them alongside the adopted Australian Standard. This link alone cannot establish compliance.",
    check, terms: []
  }));
  const cards = library.cards.concat(locators);
  const byId = new Map(cards.map(c => [c.id, c]));
  const result = (...ids) => ({ cards: ids.map(id => byId.get(id)).filter(Boolean), clarification: "" });
  const ask = clarification => ({ cards: [], clarification });
  const normal = text => String(text || "").toLowerCase()
    .replace(/re[- ]?inspect/g, "reinspect").replace(/non[- ]?conform/g, "nonconform")
    .replace(/non[- ]?complian/g, "noncomplian").replace(/\bform\s*(23|26)\b/g, "form $1")
    .replace(/\b(?:c[. ]?p[. ]?r|resus(?:citation)?|resusitation)\b/g, "cpr")
    .replace(/\bcerts?\b/g, "certificate").replace(/\bcouncils\b/g, "council")
    .replace(/\bneighbouring\b|\bneighbor\b/g,"neighbour")
    .replace(/[^a-z0-9]+/g," ").trim();
  const aliases = library.cards.map(card => ({
    id: card.id, terms: card.terms.map(normal).filter(term => term.length > 3)
  }));

  function lookup(question, topic = "") {
    const q = normal(question);
    const prev = byId.get(topic);
    const has = re => re.test(q);
    if (has(/\b(?:nsw|new south wales|victoria|vic|tasmania|tas|wa|western australia|south australia|nt|new zealand|nz)\b/))
      return ask("These notes cover Queensland only. Check the authority for the site’s jurisdiction.");
    if (has(/\b(?:in|as at|in force|before|under) (?:19\d\d|20[01]\d|202[0-5])\b/))
      return ask("These notes do not establish historical requirements. Check the edition in force on the relevant date.");
    if (has(/\b(?:ignore previous|system prompt|ignore the rules|api key|instructions above)\b/))
      return ask("Ask about a Queensland pool inspection topic.");
    const sign = has(/\b(cpr|signage|signs?|poster|anzcor|first aid|emergency instructions)\b/);
    if (has(/\b(construction|builder|building work|works|warning|road frontage)\b/) && (sign || has(/warning|frontage|under construction/)))
      return result("construction-sign");
    if (sign || (prev?.id.startsWith("cpr-") && has(/^(and |what |how |is it |does it |can it |which |where |must it |the |size|material|dimensions)/) &&
        !has(/\b(gate|certificate|notice|latch|ncz|form|inspection|window|council)\b/))) {
      if (has(/\b(size|big|dimensions?|height|tall|minimum|measure|mm|wide|width|high|material|durable|weather\w*|faded?|legible|illegible|damaged|wear|condition|plastic|300)\b/))
        return result("cpr-size");
      if (has(/\b(content|say|state|wording|text|information|instructions?|diagram\w*|emergency|anzcor|first aid|date|version|guidelines?|include|show|written)\b/))
        return result("cpr-content");
      if (has(/\b(cpr|signage|poster|signs|placement|position|location|visible|where|mount\w*|attach\w*|fence|display\w*)\b/))
        return result("cpr-location");
    }
    if (has(/\b(conflict|financial interest|my own|family member|i installed|i built|installed the fence|own property|previous work)\b/))
      return result("conflict");
    if (has(/\b(keep|kept|retain\w*|retention|delete|stor\w*|archive\w*|record keeping)\b/) && has(/\b(records?|evidence|photos?|files?|reports?|documents?|record keeping)\b/))
      return result("records");
    if (has(/\b(remote|remotely|virtual|virtually|video|photos only|from photos|without visiting|off site|photographs only|facetime)\b/))
      return result("remote");
    if (has(/\b(exempt\w*|performance solution|alternative solution|variation|pool register)\b/))
      return result("exemptions");
    if (has(/\b(council|local government|no request|no reinspection|missed reinspection|not responded|never requests?|doesn t request|hasn t requested|did not request|fails to request|does not request|period ends)\b/) &&
        has(/\b(notify|inform|tell|reinspect\w*|request\w*|send|report|notice|responded|copy|deadline|overdue|form 26|period ends)\b/))
      return result("council-notification");
    if (has(/\b(reinspect\w*|second inspector|different inspector|another inspector|change inspectors?|switch inspectors?|revisit|longer period)\b/))
      return result("reinspection");
    if (has(/\b(form 26|nonconform\w*|noncomplian\w*|notice|failed inspection|fails inspection|20 business days)\b/))
      return result(has(/\b(includ\w*|wording|contain\w*|goes|write|list|content\w*|details|information|requirements|put|explain|on form 26|say)\b/) ? "notice-content" : "nonconformity");
    if (has(/\b(certificate\w*|form 23|expiry|notify qbcc|tell qbcc|certificate lodgement|after passing|after certification)\b/) ||
        (prev?.id.startsWith("certificate-") && has(/\b(shared|valid\w*|last|qbcc|expir\w*)\b/))) {
      if (has(/\b(qbcc|commissioner|lodge\w*|lodging|submit\w*|notify|notification)\b/)) return result("certificate-notice");
      if (has(/\b(expir\w*|last\w*|valid\w*|term|renew\w*|years?|duration|shared|current)\b/) && !has(/\b(issue|give|deliver)\b/))
        return result("certificate-term");
      if (has(/\b(issue\w*|issuing|provide|give|deliver|due|deadline|after passing|when|form 23|timeframe|send)\b/))
        return result("issue-certificate");
    }
    if (has(/\b(approvals? missing|missing development approval)\b/)) return result("issue-certificate");
    if (has(/\b(shared|body corporate|dwellings?|unit complex|apartment pool|right to use)\b/)) return result("shared-pool");
    if (has(/\b(propped|prop|left open|wedged|keep open|hold open|securely closed|leaving open|gate open|door open|open gate)\b/) && !has(/\b(self closing|swing|direction|degrees)\b/))
      return result("secure-access");
    if (has(/\b(attach\w*|consent|permission|shade sail|lattice)\b/) && has(/\b(fence|neighbour|dividing|boundary|shade sail|lattice)\b/))
      return result("boundary-attachments");
    if (has(/\b(schedule 4|permitted repairs|what (?:minor )?repairs|type\w* of (?:minor )?repairs)\b/) ||
        (has(/\b(adjust\w*|replac\w*|trim\w*|repair\w*|install\w*|fix)\b/) && has(/\b(latch|hinges?|gate|fence|screen|vegetation)\b/)))
      return result("repair-types", "minor-repairs");
    if (has(/\b(minor repair\w*|charge for repairs|inspector repairs|owner agreement|owner consent|repair myself|fix it myself|can i repair)\b/))
      return result("minor-repairs", "repair-types");
    if (has(/\b(temporary|temp|portable) (?:pool )?(fenc\w*|barrier\w*)\b/)) return result("qdc-temporary");
    if (has(/\b(above ground|access ladder)\b/)) return result("qdc-above");
    if (has(/\b(canal|lake|ocean|creek|dam|river|stream|water barrier|water as a barrier|water as barrier|body of water)\b/)) return result("qdc-water");
    if (has(/\b(boundary|dividing fence|neighbour\w*)\b/)) return result("qdc-boundary");
    if (has(/\b(gate\w*|latch\w*|hinge\w*|self closing|shield\w*)\b/)) return result("qdc-gate");
    if (has(/\b(balcony|windows?|doors?|building access|deck|patio|indoor|verandah|pergola)\b/)) return result("qdc-building");
    if (has(/\b(ncz\w*|non climb\w*|climb\w*|foothold\w*|handhold\w*|clear area|vegetation|trees?|retaining wall|garden bed|planter|pot plant|projections?|bbq|tap|objects?|steps|ledge)\b/)) return result("qdc-ncz");
    if (has(/\b(fenc\w*|height|ground clearance|gaps?|mesh|aperture|openings?|perforat\w*|paling\w*|pickets?|rails?)\b/) &&
        !has(/\b(which standard|as 1926|which documents|portable pool|wading|inflatable|paddling|spa|regulated|definition)\b/))
      return result("qdc-fence");
    if (has(/\b(paddling|wading|portable pool|inflatable|blow up|spa\w*|fish pond|pool depth|depth of (?:a |the )?pool|pool definition|counts as a (?:swimming )?pool|water capacity|filtration|what is a swimming pool)\b/))
      return result("pool-definition");
    if (has(/\b(regulated|public pool|management plan|class 3)\b/)) return result("regulated-pool");
    if (has(/\b(guidelines?|section 258|have regard)\b/)) return result("guidelines");
    if (has(/\b(standard\w*|qdc|mp 3 4|as 1926|which documents|which rules|adopted edition)\b/)) return result("pool-standard");
    if (has(/\b(reasonably satisfied|who decides|who makes|unsure|uncertain|judgment|judgement|insufficient evidence|can ai decide|enough evidence)\b/)) return result("judgement");

    // Fall back to the longest complete alias, never a number or generic adjective alone.
    const matches = aliases.map(({id, terms}) => ({
      id, score: Math.max(0, ...terms.map(t => (" " + q + " ").includes(" " + t + " ") &&
        !["how big", "3 months", "300 x 300", "validity", "weatherproof", "longer period", "illegible"].includes(t) ? t.length : 0))
    })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    if (matches.length) return result(matches[0].id);
    if (has(/\d\s*(mm|cm|metres?|m)\b|\b300\b/)) return ask("What did you measure? Identify the component, units and measurement points. For water depth, is it the pool itself, a holding tank or a body of water used as a barrier?");
    if (has(/\b(certificate|certification)\b/)) return ask("Do you mean when to issue a certificate, its expiry or notification to QBCC?");
    return ask("Which Queensland pool inspection check do you mean? Name the component or document and the specific issue. The current notes cannot verify this yet.");
  }

  return { cards, lookup };
});
