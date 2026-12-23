// Shared public reference cards. Only legislation is used for retrieval.
// Do not add extracts, summaries or index entries from the link-only publications.
(function (root, build) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = build();
  else root.BarrierSources = build();
})(typeof window === "object" ? window : globalThis, function () {
  "use strict";

  const version = "2026-12-23";
  const rights = "© State of Queensland 2026. Based on content from the Queensland Legislation website at 23 December 2026. For the latest information on Queensland Government legislation please go to https://www.legislation.qld.gov.au. Adapted into field summaries under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).";
  const linkOnly = "Link only. Open the official document to check the applicable requirements.";
  const sources = [
    {
      id: "act", title: "Building Act 1975", publisher: "State of Queensland",
      type: "legislation", edition: "1 February 2026", rights,
      url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/act-1975-011"
    },
    {
      id: "regulation", title: "Building Regulation 2021", publisher: "State of Queensland",
      type: "legislation", edition: "14 August 2026", rights,
      url: "https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2021-0126"
    },
    {
      id: "qdc", title: "QDC MP 3.4 · Swimming pool barriers", publisher: "Queensland Government",
      type: "link", edition: "18 July 2012", rights: linkOnly,
      url: "https://www.housing.qld.gov.au/__data/assets/pdf_file/0015/4812/qdcmp3.4swimmingpoolbarriers.pdf"
    },
    {
      id: "guideline", title: "Guideline for pool safety inspectors", publisher: "Queensland Government",
      type: "link", edition: "10 June 2024", rights: linkOnly,
      url: "https://www.housing.qld.gov.au/__data/assets/pdf_file/0035/58985/guideline-pool-safety-inspsecter-swimming-pool-safety.pdf"
    },
    {
      id: "qbcc", title: "Code of conduct for swimming pool safety inspectors", publisher: "QBCC",
      type: "link", edition: "Version 2, September 2019", rights: linkOnly,
      url: "https://qbcc.qld.gov.au/sites/default/files/2021-09/publication-pool-safety-inspector-code-conduct.pdf"
    },
    {
      id: "records", title: "Record keeping for pool safety inspectors", publisher: "QBCC",
      type: "link", edition: "May 2026", rights: linkOnly,
      url: "https://www.qbcc.qld.gov.au/sites/default/files/documents/guide-psi-record-keeping.pdf"
    },
    {
      id: "standards", title: "AS 1926.1 and AS 1926.2", publisher: "Standards Australia",
      type: "link", edition: "Check the editions and amendments adopted by QDC MP 3.4",
      rights: "Licensed access only. Do not upload or paste standards into Ask BarrierAI.",
      url: "https://store.standards.org.au/"
    }
  ];

  function card(id, title, source, section, anchor, answer, check, terms) {
    const publication = sources.find(s => s.id === source && s.type === "legislation");
    if (!publication) throw new Error("Unsupported legislative source for " + id);
    return { id, title, source, section, url: publication.url + "#" + anchor, answer, check, terms };
  }

  const cards = [
    card("cpr-location", "Where to display a CPR sign", "regulation", "s 13(2)–(3)(a)", "sec.13",
      "A regulated pool needs a resuscitation sign. It can be attached to the barrier or displayed near the pool. Anyone near the pool must be able to see it easily and it must stand out.",
      "Check the view from around the pool, including any screening by plants, furniture or an open gate. Verify size, durability and content separately.",
      ["CPR sign", "resuscitation sign", "CPR signage", "sign placement", "sign location", "CPR sign on the fence", "attached to the fence", "sign visible", "sign near pool", "where to put CPR", "CPR poster"]),
    card("cpr-size", "CPR sign size and condition", "regulation", "s 13(3)(b)–(c), (4)", "sec.13",
      "The resuscitation sign must be at least 300 mm wide and 300 mm high. The sign, lettering and diagrams must withstand weather and wear. All text and diagrams must be clear and legible.",
      "Measure both dimensions. Look for faded text, peeling diagrams and weather damage.",
      ["CPR sign size", "resuscitation sign size", "CPR dimensions", "how big", "CPR sign minimum", "sign material", "weatherproof", "faded sign", "illegible", "300 x 300", "sign width", "sign height"]),
    card("cpr-content", "Required CPR sign information", "regulation", "s 13(3)(d)–(e), (4)", "sec.13",
      "Include prominent emergency instructions and first aid procedures. The CPR information must follow ANZCOR Guideline 8 from January 2016, the version named in this provision.",
      "Compare the emergency instructions and CPR diagrams with the cited requirements. Check legibility and weather resistance. The emergency wording in the regulation is an example.",
      ["CPR sign content", "CPR sign wording", "ANZCOR", "CPR diagrams", "CPR version", "first aid sign", "emergency instructions", "resuscitation instructions", "CPR sign date"]),
    card("construction-sign", "Construction warning sign", "regulation", "s 14", "sec.14",
      "Where required, the sign must warn that a pool is under construction and danger to young children. Use durable weatherproof material and bold warning letters at least 50 mm high.",
      "Check road visibility, bottom edge at least 300 mm above ground and location on or within 1.5 m of the road frontage. One frontage suffices if there are several. Check the access definition and Building Act s 233 for when the duty applies.",
      ["construction sign", "construction warning", "pool under construction", "warning sign", "road frontage", "builder warning", "warning lettering"]),
    card("pool-definition", "What counts as a swimming pool?", "act", "sch 2 · swimming pool and portable wading pool", "sch.2",
      "Consider capacity for at least 300 mm of water, suitability for human water activity and principal use or design. A low water level alone does not settle the question. Spas are included, subject to specific exclusions.",
      "Check all exclusions. A portable wading pool must meet all three limits for that exclusion — depth capacity up to 300 mm, volume up to 2,000 L and no filtration system. Separately check whether the land and pool are regulated.",
      ["swimming pool definition", "portable wading pool", "paddling pool", "inflatable pool", "portable pool", "spa pool", "spa bath", "portable spa", "pool depth", "water capacity", "fish pond", "filtration system"]),
    card("regulated-pool", "Which pools and barriers are regulated?", "act", "s 231B", "sec.231B",
      "A regulated pool generally means a swimming pool on regulated land together with its barriers. These can include an enclosing building wall or another barrier recognised by the standard. A body of water may qualify only in particular circumstances.",
      "Check the land definition in s 231A, public pool exclusion and special provisions for certain class 3 premises with an approved management plan. Verify any proposed water barrier against QDC MP 3.4.",
      ["regulated pool", "regulated land", "public pool", "building wall", "body of water", "water barrier", "canal barrier", "pool safety management plan", "class 3 building"]),
    card("shared-pool", "Is the pool shared?", "act", "s 231A · shared pool", "sec.231A",
      "Look at whether residents of at least two existing or planned dwellings on the regulated land have or will have the right to use the regulated pool. A regulated pool on land with a current or planned class 3 building is also included.",
      "Verify rights of use, building classification and whether the pool is regulated. The definition also covers certain moveable dwellings and manufactured homes.",
      ["shared pool definition", "is it shared", "shared or non shared", "two dwellings", "right to use", "apartment pool", "body corporate", "unit complex", "shared pool classification"]),
    card("pool-standard", "Which pool safety standard applies?", "act", "s 231D", "sec.231D",
      "Queensland’s pool safety standard combines QDC MP 3.4 with other standards prescribed by regulation for regulated pool safety.",
      "Open MP 3.4 and check the adopted editions and Queensland changes. Use the applicable regulation for signage. For a technical measurement, verify the actual clause and diagram before deciding.",
      ["pool safety standard", "which standard", "which documents", "QDC MP 3.4", "Queensland modifications", "Australian standard", "adopted edition", "AS 1926"]),
    card("secure-access", "Leaving a gate or door open", "act", "s 245T", "sec.245T",
      "Unless there is a reasonable excuse, the person who opens a pool access gate or door must ensure it is securely closed when idle. This duty also falls on the shared pool owner or, for a non-shared pool, the premises occupier.",
      "Check for props or obstructions and secure access when finished. Assess the gate mechanism separately against the applicable technical requirements.",
      ["propped open", "gate open", "door open", "gate wedged", "hold gate open", "securely closed", "gate left open", "keeping gate shut"]),
    card("boundary-attachments", "Attaching items to a dividing fence", "act", "s 245XI(1)–(2)", "sec.245XI",
      "An owner or someone on their land with express consent needs the adjoining owner’s consent for an attachment that unreasonably and materially alters or damages a dividing fence forming part of the pool barrier. This restriction does not apply where the item was attached to bring the fence into compliance with the pool safety standard.",
      "Check who attached the item, why, and its effect on the fence. Assess climbability separately. Consent alone cannot establish barrier safety.",
      ["attach to dividing fence", "neighbour consent", "neighbour permission", "shade sail", "lattice attachment", "boundary fence attachment", "attach to boundary fence"]),
    card("exemptions", "Checking exemptions and performance solutions", "regulation", "s 27(a)–(d)", "sec.27",
      "Register information includes whether a performance solution was used, relevant variations and whether certain local government or tribunal exemptions apply.",
      "Obtain and check the actual decision, location, dates, scope and conditions. A register entry alone does not establish that the observed arrangement is covered.",
      ["performance solution", "exemption", "disability exemption", "variation", "tribunal exemption", "pool register", "council approval", "alternative solution"]),
    card("issue-certificate", "Deadline for giving a certificate", "act", "s 246AA", "sec.246AA",
      "If you are reasonably satisfied after inspection that the regulated pool is a complying pool, give the owner the pool safety certificate within 2 business days after the inspection.",
      "Record the inspection and delivery dates. A missing development approval or departure from that approval alone is insufficient grounds to withhold the certificate.",
      ["issue certificate", "give certificate", "certificate deadline", "certificate due", "how soon to issue", "after passing", "missing development approval", "form 23 deadline"]),
    card("nonconformity", "When to give a nonconformity notice", "act", "s 246AB(1)–(4)", "sec.246AB",
      "If you are not satisfied of compliance, the usual notice deadline is 2 business days after initial inspection. Exceptions require a satisfactory reinspection or a qualifying agreement for inspector repairs within those 2 business days, subject to the conditions below.",
      "For agreed minor repairs, finish them and establish compliance on reinspection within 20 business days after agreement. Otherwise give the notice within a further 2 business days. Verify s 246AW before issuing.",
      ["nonconformity notice", "non conformity", "noncompliance notice", "form 26", "notice deadline", "failed inspection", "20 business days", "minor repair agreement", "when to issue notice"]),
    card("notice-content", "What the notice must cover", "act", "s 246AB(2), (5)", "sec.246AB",
      "State that the pool does not comply, why and how to fix it. Include the right to request reinspection within 3 months after the notice is given, the offence of asking an unauthorised alternative inspector to inspect for certification during that period and the duty to notify council if no timely request arrives.",
      "Include the required information notice about the decision. Check the statutory wording, the QBCC permission process in s 246AC and the applicable official form.",
      ["notice contents", "what goes on form 26", "form 26 wording", "information notice", "rectification wording", "notice requirements", "3 months"]),
    card("reinspection", "Reinspection requests and inspector changes", "act", "s 246AC(1)–(3), (5)–(6)", "sec.246AC",
      "For a request made in the reinspection period, reinspect within 5 business days after the request unless the owner and inspector agree on a longer period. Certificate and notice requirements apply again.",
      "During that period the owner must normally return to the original inspector or council. For a different inspector, verify the owner’s written request to the QBCC commissioner and the commissioner’s notice of agreement.",
      ["reinspection", "re-inspection", "reinspect", "another inspector", "different inspector", "change inspectors", "second inspector", "longer period", "revisit deadline"]),
    card("council-notification", "No reinspection request received", "act", "s 246AC(4)", "sec.246AC",
      "If the owner does not request reinspection within the reinspection period, notify the local government and provide a copy of the nonconformity notice within 5 business days after that period ends.",
      "Verify the original notice delivery date and whether a request arrived in time. Record when the notification and copy were sent.",
      ["notify council", "notify local government", "council deadline", "no reinspection", "no request", "owner has not responded", "reinspection period ends", "missed reinspection", "send form 26 to council"]),
    card("remote", "Remote inspection eligibility", "act", "s 246ACA", "sec.246ACA",
      "The remote inspection provision requires an area declared remote by resolution of a prescribed local government. The documents or technology used must let you determine whether the pool meets the standard.",
      "Confirm the exact site is covered by the resolution and check Building Regulation s 26 and schedule 3. Distance or a set of photographs alone does not establish eligibility.",
      ["remote inspection", "remote area", "inspect by video", "photos only", "inspect from photos", "off site inspection", "onsite inspection", "virtual inspection"]),
    card("records", "How long to keep inspection records", "act", "s 246AD", "sec.246AD",
      "Unless there is a reasonable excuse, retain the inspection record for at least 5 years from the inspection date. Include any pool safety certificate and nonconformity notice given.",
      "Confirm that records can be retrieved for the full period. Open the QBCC record keeping guide to check further evidence expectations.",
      ["keep records", "record keeping", "retain records", "record retention", "inspection records", "keep photos", "delete records", "archive duration"]),
    card("certificate-term", "Certificate expiry", "act", "s 246AL", "sec.246AL",
      "From the date the certificate is given, the term is 1 year for a shared pool and 2 years for other regulated pools. Earlier cancellation can end either term.",
      "Verify the pool classification, date the certificate was given and whether it has been cancelled.",
      ["certificate expiry", "certificate expire", "certificate last", "certificate valid", "validity", "how long is a certificate", "term of certificate", "shared pool expiry", "renew certificate"]),
    card("certificate-notice", "Notifying QBCC after certification", "act", "s 246AM", "sec.246AM",
      "Give the QBCC commissioner the certificate details by the approved method within 5 business days after giving the pool safety certificate.",
      "Check the date the certificate was given to the owner and retain confirmation of lodgement.",
      ["notify QBCC", "tell QBCC", "certificate lodgement", "lodge certificate", "send certificate to QBCC", "QBCC notification", "report certificate"]),
    card("judgement", "Who makes the compliance decision?", "act", "s 246AW", "sec.246AW",
      "An inspector can give a certificate only after inspecting and being reasonably satisfied of compliance. A nonconformity notice also requires inspection and reasonable satisfaction that the pool does not comply.",
      "Identify any missing evidence promptly, check the applicable requirements and document your reasoning. Review the statutory deadlines separately.",
      ["reasonably satisfied", "who decides", "inspector judgement", "inspector judgment", "uncertain outcome", "unsure of compliance", "insufficient evidence", "can AI decide"]),
    card("conflict", "Conflicts of interest", "act", "s 246AY", "sec.246AY",
      "An inspector must not perform the function with a conflict of interest. Examples include previous work subject to the pool safety standard beyond minor repairs, ownership or tenancy interests in the building, and direct or indirect financial interests in it.",
      "Check all connections to the work and property before accepting. The examples in the Act are not exhaustive.",
      ["conflict of interest", "financial interest", "inspect my own", "installed the fence", "previous building work", "own property", "family member"]),
    card("minor-repairs", "When an inspector can carry out minor repairs", "act", "s 246BE", "sec.246BE",
      "After inspection, an inspector may do prescribed minor repairs needed to make the pool comply if the owner agrees. The inspector can charge the reasonable cost.",
      "Verify the scope under Building Regulation schedule 4, any licence conditions and the timing under s 246AB. Confirm compliance on reinspection before certifying.",
      ["minor repairs", "can I repair", "inspector repairs", "repair myself", "charge for repairs", "owner agreement", "fix it myself", "owner consent"]),
    card("repair-types", "Work listed as minor repairs", "regulation", "sch 4, items 1–4", "sch.4",
      "Schedule 4 covers specified barrier, gate, window, door and non-climbable zone work. Examples include latch adjustments, hinge work, fitting a security screen and trimming vegetation affecting the barrier.",
      "Match the actual work to the item, limits and exceptions. Check Building Act s 246BE and licence conditions first. The repair list cannot establish the technical acceptance criteria.",
      ["replace latch", "adjust latch", "repair gate", "adjust hinges", "replace hinges", "trim vegetation", "install screen", "repair fence", "permitted repairs", "schedule 4"]),
    card("guidelines", "Using inspector guidelines", "act", "s 246BF", "sec.246BF",
      "An inspector performing a pool safety inspection function must have regard to relevant guidelines made under s 258 of the Act.",
      "Open the inspector guideline, identify the applicable guidance and check the underlying legislation and technical provisions for the situation.",
      ["inspector guideline", "guidelines mandatory", "follow guidelines", "guideline binding", "section 258", "have regard"])
  ];

  return { version, sources, cards };
});
