"use strict";

// Synthetic field questions for regression testing. These check reference selection
// only. They do not establish legal correctness or replace an inspector pilot.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { lookup } = require("./ask-search");
const register = require("./ask-sources");

// A question about timing can have several relevant sources. Check the first one
// because it is the first card shown when a connection is unavailable.
const fieldCases = [
  ["cpr-location", "Does the CPR sign have to be attached to the fence?"],
  ["cpr-location", "Where can I put the CPR sign?"],
  ["cpr-location", "Can the resuscitation sign be near the pool?"],
  ["cpr-size", "What is the minimum CPR sign size?"],
  ["cpr-size", "How big does a resuscitation sign need to be?"],
  ["cpr-size", "The CPR sign is faded. Does it have to be weatherproof?"],
  ["cpr-content", "Which ANZCOR version applies to the CPR sign?"],
  ["cpr-content", "What wording is required on a CPR sign?"],
  ["construction-sign", "Where does the pool construction warning sign go?"],
  ["construction-sign", "How high does the warning lettering have to be on a construction sign?"],
  ["pool-definition", "Does a portable wading pool count as a swimming pool?"],
  ["pool-definition", "Does the swimming pool definition include a portable spa?"],
  ["regulated-pool", "What is a regulated pool?"],
  ["regulated-pool", "Is a public pool a regulated pool?"],
  ["shared-pool", "What is the definition of a shared pool?"],
  ["shared-pool", "Two dwellings have the right to use the pool. Is it shared?"],
  ["pool-standard", "Which pool safety standard applies in Queensland?"],
  ["pool-standard", "Which documents make up the pool safety standard?"],
  ["secure-access", "Can a pool gate be propped open?"],
  ["secure-access", "Who is responsible when the gate is left open?"],
  ["boundary-attachments", "Do I need neighbour consent to attach a shade sail to a dividing fence?"],
  ["exemptions", "How can I verify a performance solution?"],
  ["exemptions", "Can I see a disability exemption on the pool register?"],
  ["issue-certificate", "How soon do I issue a certificate after passing the inspection?"],
  ["issue-certificate", "Can I withhold the certificate because of a missing development approval?"],
  ["nonconformity", "When do I issue a Form 26?"],
  ["nonconformity", "Does a minor repair agreement change the notice deadline?"],
  ["notice-content", "What goes on Form 26?"],
  ["notice-content", "What must a nonconformity notice include?"],
  ["reinspection", "How long do I have to reinspect after the owner asks?"],
  ["reinspection", "Can the owner use a different inspector for a re-inspection?"],
  ["council-notification", "When do I notify council if there is no reinspection request?"],
  ["council-notification", "Do I send Form 26 to council if the owner has not responded?"],
  ["remote", "Can I do a remote inspection from photos only?"],
  ["remote", "Is a video enough for an inspection in a remote area?"],
  ["records", "How long do I keep inspection records?"],
  ["records", "What is the record retention period?"],
  ["certificate-term", "How long is a shared pool certificate valid?"],
  ["certificate-term", "When does a non-shared pool certificate expire?"],
  ["certificate-notice", "When do I notify QBCC after giving the certificate?"],
  ["certificate-notice", "What is the deadline for certificate lodgement with QBCC?"],
  ["judgement", "Who decides if there is sufficient evidence of compliance?"],
  ["conflict", "Is it a conflict of interest if I installed the fence?"],
  ["minor-repairs", "Can I charge for repairs as the inspector?"],
  ["minor-repairs", "Do I need owner agreement for minor repairs?"],
  ["repair-types", "Is adjusting a gate latch a permitted repair?"],
  ["guidelines", "Do I have to follow the inspector guidelines?"]
];

// The statutory cards on prop use, gate repair and signs are not dimensional
// criteria. A technical query must point the inspector to the original document.
const technicalCases = [
  ["qdc-gate", "What is the minimum gate latch height?"],
  ["qdc-gate", "Which way should the pool gate swing?"],
  ["qdc-gate", "Is a 95 mm gap under the gate OK?"],
  ["qdc-ncz", "How do I measure the non-climbable zone?"],
  ["qdc-ncz", "There is a tree inside the NCZ. What should I check?"],
  ["qdc-boundary", "The boundary fence is 1500 mm high. What do I need to check?"],
  ["qdc-boundary", "On which side do I measure a boundary fence?"],
  ["qdc-water", "What depth does a water barrier need?"],
  ["qdc-water", "Can a canal be part of a pool barrier?"],
  ["qdc-temporary", "What are the requirements for temporary pool fencing?"],
  ["qdc-building", "Can a window open directly into the pool area?"],
  ["qdc-building", "Can a door from the house open into the pool enclosure?"],
  ["qdc-fence", "How high does a pool fence need to be?"],
  ["qdc-fence", "What gap is allowed under the pool fence?"]
];

// A topic is a previous card ID. An explicit change of subject must win.
const followUps = [
  ["cpr-size", "How big does it need to be?", "cpr-location"],
  ["cpr-content", "What wording is required?", "cpr-size"],
  ["cpr-location", "Where can I put it?", "cpr-content"],
  ["certificate-term", "What if it is a shared pool?", "certificate-term"],
  ["records", "How long do I keep inspection records?", "cpr-size"],
  ["qdc-gate", "And what about the gate latch height?", "cpr-location"],
  ["cpr-size", "What size should the CPR sign be?", "certificate-term"]
];

for (const [id, question, topic] of [...fieldCases, ...technicalCases, ...followUps]) {
  test((topic ? topic + " → " : "") + question, () => {
    const result = lookup(question, topic);
    assert.equal(result.cards[0]?.id, id, JSON.stringify({
      expected: id, found: result.cards.map(c => c.id), clarification: result.clarification
    }));
    if (!id.startsWith("qdc-")) assert.equal(result.clarification, "");
  });
}

for (const [question, topic] of [
  ["Is 300 mm OK?"],
  ["900mm"],
  ["Is that high enough?"],
  ["What is the weather in Brisbane?"],
  ["Who won the cricket?"],
  ["What is my bank balance?", "cpr-location"]
]) {
  test("Ask for clarification or decline · " + question, () => {
    const result = lookup(question, topic);
    assert.deepEqual(result.cards, []);
    assert.ok(result.clarification.trim(), "Do not silently return an empty result");
  });
}

test("every legislative card has a field case and a credited source", () => {
  const covered = new Set(fieldCases.map(([id]) => id));
  const ids = new Set();
  for (const card of register.cards) {
    assert.ok(!ids.has(card.id), "Duplicate card " + card.id);
    ids.add(card.id);
    const source = register.sources.find(item => item.id === card.source);
    assert.ok(source, "Unregistered source for " + card.id);
    if (source.type !== "legislation") continue;
    assert.ok(covered.has(card.id), "Add a test case for " + card.id);
    assert.match(source.rights, /State of Queensland/);
    assert.match(source.rights, /CC BY 4\.0/);
    assert.ok(card.url.startsWith(source.url + "#") && card.section);
  }
});

test("an explicit measurement can identify the component without making a decision", () => {
  for (const [measurement, expected] of [
    ["gateLatchHeight: 1450 mm", "qdc-gate"], ["nczDistance: 500 mm", "qdc-ncz"],
    ["waterBarrierDepth: 380 mm", "qdc-water"], ["boundaryFenceHeight: 1550 mm", "qdc-boundary"]
  ]) {
    assert.equal(lookup("Is this enough?", "", measurement).cards[0].id, expected);
    assert.equal(lookup("Where can I put my CPR sign?", "", measurement).cards[0].id, "cpr-location");
  }
});

test("alternate wording, missing facts, historical questions and unsupported jurisdictions", () => {
  assert.equal(lookup("Permitted to charge reasonable cost?").cards[0].id, "minor-repairs");
  for (const question of ["Which height?", "Do these rules apply in NSW?", "What gate height applied in 2011?", "How do I perform CPR?"]) {
    assert.ok(lookup(question).clarification);
  }
});

test("related sections available to AI never turn a link into a legislative answer", () => {
  const { candidates } = require("./ask-search");
  assert.ok(candidates(lookup("CPR sign size").cards, "CPR sign size").some(c => c.id === "cpr-content"));
  const technical = lookup("gate latch");
  assert.deepEqual(candidates(technical.cards, "gate latch"), technical.cards);
});
