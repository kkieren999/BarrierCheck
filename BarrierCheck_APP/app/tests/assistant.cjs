// Run with node --test tests/*.cjs. No Firebase, provider or third-party DOM dependency.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const card = {
  id: "sign", title: "Sign", source: "reg", section: "s 13", url: "https://example.org/#sec.13",
  answer: "Local field note", check: "Check the original."
};
const reply = { mode: "ai", answer: "AI selection", check: card.check, ids: [card.id] };

// Model only the DOM operations used by the assistant and inspection navigation.
// Static HTML registers controls. Dynamic content must be written as text nodes.
class Element {
  constructor(id) {
    this.id = id;
    this.parentElement = {};
    this.value = "";
    this.checked = false;
    this.disabled = false;
    this.children = [];
    this.classList = { toggle: (name, enabled) => { this.classList[name] = enabled; } };
  }
  set innerHTML(html) {
    assert.equal(this.id, "ask", "Dynamic text must never be inserted as HTML");
    assert.doesNotMatch(html, /data-save|<form[^>]+action=/);
    this.controls = new Map([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => ["#" + id, new Element(id)]));
  }
  querySelector(selector) { return this.controls?.get(selector); }
  replaceChildren(...children) { this.children = children; this.controls = null; this.value = ""; }
  get options() { return this.children; }
  add(child) { this.children.push(child); }
  get childElementCount() { return this.children.length; }
  get firstElementChild() { return this.children[0]; }
  append(...children) {
    for (const child of children) {
      if (typeof child !== "string") child.remove = () => this.children.splice(this.children.indexOf(child), 1);
      this.children.push(child);
    }
  }
  text() { return [this.textContent, ...this.children.map(c => typeof c === "string" ? c : c.text())].join(" "); }
  getAttribute(name) { return this[name]; }
  setAttribute(name, value) { this[name] = value; }
  requestSubmit() { return this.onsubmit({preventDefault() {}}); }
  scrollIntoView() {}
  focus() {}
  blur() {}
}

function setup({ enabled = true, online = true } = {}) {
  const root = new Element("ask"), gate = new Element("gate"), tab = new Element("assistantTab");
  tab.setAttribute("data-tab", "ask");
  const fields = [], events = {}, sent = [];
  const doc = {
    readyState: "loading", body: new Element("body"), addEventListener() {},
    createElement: name => new Element(name), createTextNode: text => text,
    getElementById: id => id === "ask" ? root : null,
    querySelector: selector => selector === "#ask" ? root : null,
    querySelectorAll: selector => ({
      ".tab": [tab], ".page": [root, gate], '.form-page input[type="number"][data-save]': fields
    })[selector] || []
  };
  const app = {
    document: doc, console, Event, setTimeout, clearTimeout, navigator: { onLine: online },
    Option: class { constructor(label, value) { Object.assign(this, {label, value}); } },
    addEventListener(name, handler) { events[name] = handler; },
    scrollTo(x, y) { app.scrollY = y; }
  };
  app.window = app;
  vm.createContext(app);
  for (const file of ["script.js", "ask-ai.js"]) vm.runInContext(read(file), app, {filename: file});
  Object.assign(app, {
    currentInspectionId: "job1", currentTab: "gate", inspectionStarted: true, firebaseUser: {uid: "test"},
    firebaseApproved: true, firebaseBillingActive: true, profileCompleted: true, barrierCheckReady: enabled,
    firebaseFunctions: { httpsCallable(name) {
      return async payload => { sent.push({ name, ...payload }); return { data: reply }; };
    }},
    BarrierSources: {
      version: "test", cards: [card],
      sources: [{id: "reg", title: "Regulation", type: "legislation", url: "https://example.org/"}]
    },
    BarrierSearch: { lookup: () => ({cards: [card], clarification: ""}) },
    renderInspectionList() {}
  });
  const get = id => root.querySelector("#ask-" + id);
  const ask = question => { get("question").value = question; return get("form").requestSubmit(); };
  return {app, get, ask, gate, tab, root, fields, events, sent};
}

test("Ask AI stays locked outside an active, authorised inspection and during report download", () => {
  const { app, tab } = setup();
  for (const [key, value] of Object.entries({ inspectionStarted: false, currentInspectionId: null, firebaseUser: null,
    firebaseApproved: false, firebaseBillingActive: false, profileCompleted: false, downloadModeActive: true })) {
    const initial = app[key];
    app[key] = value;
    app.updateNavLock();
    if (key !== "downloadModeActive") assert.equal(tab.hidden, true, key);
    app.showTab("ask");
    assert.equal(app.currentTab, "gate", key);
    app[key] = initial;
  }
});

test("switching tabs flushes pending edits and returns to the same section, open card and offset", () => {
  const {app, get, gate, root, tab} = setup();
  let saves = 0;
  app.saveCurrentInspection = () => saves++;
  const openCard = {open: true};
  gate.append(openCard);
  app.scrollY = 640;
  app.scheduleCurrentInspectionSave();
  app.showTab("ask");
  app.showTab("ask"); // a repeat tap must not replace the return point
  assert.equal(saves, 1);
  assert.equal(app.currentInspectionSaveTimer, null);
  assert.equal(tab.hidden, false);
  assert.equal(root.classList["active-page"], true);
  assert.match(get("back").textContent, /Gate/);
  get("back").onclick();
  assert.equal(app.currentTab, "gate");
  assert.equal(app.scrollY, 640);
  assert.equal(gate.classList["active-page"], true);
  assert.equal(gate.children[0], openCard);
  assert.equal(openCard.open, true);
});

test("no configuration, offline drafts and explicit search-only mode never call Firebase", async () => {
  for (const config of [{enabled: false}, {online: false}, {}]) {
    const {app, get, ask, events, sent} = setup(config);
    app.showTab("ask");
    if (config.online === false) {
      get("question").value = "Draft";
      app.navigator.onLine = true;
      events.online();
      assert.equal(get("local").checked, true);
    } else if (config.enabled !== false) {
      get("local").checked = true;
      get("local").onchange();
    }
    await ask("Where is the sign?");
    assert.equal(sent.length, 0);
    assert.match(get("thread").text(), /Local field note/);
    assert.match(get("thread").text(), /s 13/);
    assert.equal(get("measure").parentElement.hidden, true);
  }
});

test("only explicitly selected, visible and permitted measurements go to the callable", async () => {
  const {app, fields, ask, get, sent} = setup();
  const input = (name, value, hidden = false) => ({name, value, closest: () => hidden});
  fields.push(input("gateLatchHeight", "1500"), input("gateGapUnder", "75", true), input("licenceNumber", "123456"),
    input("fenceHeight", "123 name"), {...input("fenceHeight", "1200"), disabled: true});
  app.showTab("ask");
  assert.deepEqual(get("measure").options.map(o => o.value), ["", "gateLatchHeight: 1500 mm"]);
  await ask("First question");
  get("measure").value = "gateLatchHeight: 1500 mm";
  await ask("Follow-up");
  assert.deepEqual(sent, [
    {name: "askBarrierAI", question: "First question", topic: "", measurement: ""},
    {name: "askBarrierAI", question: "Follow-up", topic: card.id, measurement: "gateLatchHeight: 1500 mm"}
  ]);
  assert.equal(get("measure").value, "");
  assert.match(get("thread").text(), /AI selection/);
});

test("invalid citations or callable failure fall back to local text without exposing provider errors", async () => {
  const {app, get, ask} = setup();
  app.showTab("ask");
  app.callFirebaseFunction = async () => ({...reply, ids: ["fake"]});
  await ask("<img src=x>");
  app.callFirebaseFunction = async () => { throw new Error("private error"); };
  await ask("Follow-up");
  assert.equal(get("thread").childElementCount, 2);
  assert.match(get("thread").text(), /<img src=x>/);
  assert.match(get("thread").text(), /Local field note/);
  assert.doesNotMatch(get("thread").text(), /AI selection|private error/);
});

test("leaving, clearing, switching accounts or changing jobs discards late replies", async () => {
  for (const action of ["leave", "clear", "job", "account", "home"]) {
    const { app, get, ask } = setup();
    app.showTab("ask");
    let resolve;
    app.callFirebaseFunction = () => new Promise(done => { resolve = done; });
    const pending = ask("Pending");
    const old = get("thread");
    if (action === "clear") get("reset").onclick();
    else {
      app.showTab(action === "home" ? "home" : "gate");
      if (action === "job") app.currentInspectionId = "job2";
      if (action === "account") app.firebaseUser = {uid: "second"};
      if (action === "home") assert.equal(get("thread"), undefined);
      else app.showTab("ask");
    }
    resolve(reply);
    await pending;
    assert.equal(old.childElementCount, 0, action);
    if (action !== "home") {
      assert.equal(get("thread").childElementCount, 0, action);
      assert.equal(get("send").disabled, false, action);
      if (action !== "leave") assert.equal(get("question").value, "", action);
    }
  }
});

test("clear chat removes all prior turns and the active follow-up topic", async () => {
  const { app, ask, get, sent } = setup();
  app.showTab("ask");
  for (let i = 0; i < 10; i++) await ask("Question " + i);
  assert.equal(get("thread").childElementCount, 8);
  get("reset").onclick();
  assert.equal(get("thread").childElementCount, 0);
  await ask("New topic");
  assert.equal(sent.at(-1).topic, "");
  assert.doesNotMatch(get("thread").text(), /Question/);
});
