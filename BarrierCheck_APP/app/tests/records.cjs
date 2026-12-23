// Run with node --test tests/records.cjs. No Firebase credentials or real records.
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const app = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(app, name), "utf8");

function sandbox() {
  const alerts = [];
  const c = {
    console: { error() {}, warn() {} }, setTimeout, clearTimeout, alerts, alert: message => alerts.push(message),
    Blob, TextEncoder, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null }
  };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(read("script.js"), c);
  vm.runInContext(read("inspection-archive.js").replace(/\}\)\(\);\s*$/, "window.zip = createZip; window.addInspection = addInspection; })();"), c);
  Object.assign(c, {
    firebaseUser: {uid: "user"}, firebaseEnabled: true, firebaseApproved: true, firebaseDb: {},
    firebaseDataLoaded: true, firebaseBillingActive: true, profileCompleted: true,
    inspectionStarted: true, currentInspectionId: "A", currentTab: "home",
    getInspectionStatus: () => ({status: "In progress", completedSections: 0, totalSections: 5}),
    cloudInspections: [{id: "A", fields: {ownerName: "Alice"}}, {id: "B", fields: {ownerName: "Bob"}}]
  });
  return c;
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

test("separate records flush independently and coalesce only their own changes", async () => {
  const c = sandbox();
  const calls = [];
  c.saveInspectionToCloudNow = data => calls.push(data.id + data.version);
  c.queueCloudSave({id: "A", version: 1});
  c.queueCloudSave({id: "B", version: 1});
  c.queueCloudSave({id: "A", version: 2});
  assert.equal(await c.flushCurrentInspectionSave(), true);
  assert.deepEqual(calls, ["A2", "B1"]);
  assert.equal(c.inspectionSaves.size, 0);
});

test("a later version waits for its own pending write, without blocking B", async () => {
  const c = sandbox();
  const delay = deferred(), calls = [];
  c.saveInspectionToCloudNow = data => {
    calls.push(data.id + data.version);
    if (data.id === "A" && data.version === 1) return delay.promise;
  };
  c.queueCloudSave({id: "A", version: 1});
  const first = c.flushCurrentInspectionSave();
  c.queueCloudSave({id: "A", version: 2});
  c.queueCloudSave({id: "B", version: 1});
  const second = c.flushCurrentInspectionSave();
  assert.deepEqual(calls, ["A1", "B1"]);
  delay.resolve();
  assert.equal(await first, true);
  assert.equal(await second, true);
  assert.deepEqual(calls, ["A1", "B1", "A2"]);
});

test("failed saves survive an older Firestore snapshot and can be retried", async () => {
  const c = sandbox();
  let emit, saved;
  const db = c.firebaseDb = {
    collection: () => db, doc: () => db, orderBy: () => db,
    onSnapshot: callback => { emit = callback; },
    set: () => Promise.reject(new Error("offline"))
  };
  c.updateAuthUI = c.renderInspectionList = () => {};
  c.listenToCloudInspections();
  c.queueCloudSave({id: "A", fields: {ownerName: "latest"}});
  assert.equal(await c.flushCurrentInspectionSave(), false);
  emit({docs: [{id: "A", data: () => ({fields: {ownerName: "old"}})}]});
  assert.equal(c.getInspectionById("A").fields.ownerName, "latest");
  db.set = async value => { saved = value; };
  assert.equal(await c.flushCurrentInspectionSave(), true);
  assert.equal(saved.fields.ownerName, "latest");
  assert.equal(c.inspectionSaves.size, 0);
});

test("deletion waits for saves, suppresses new writes, and clears only the right folder", async () => {
  const c = sandbox();
  const delay = deferred(), deleting = deferred(), events = [];
  c.currentInspectionId = "B";
  const db = c.firebaseDb = {
    collection: () => db, doc: () => db,
    delete() { events.push("delete"); return deleting.promise; }
  };
  c.saveInspectionToCloudNow = () => delay.promise;
  c.firebaseStorage = {ref: () => ({child: name => name})};
  c.deleteStorageFolderRecursively = async name => { events.push(name); };
  c.confirmInspectionRetention = () => true;
  c.renderInspectionList = () => {};
  c.queueCloudSave({id: "A"});
  c.performDeleteInspection("A");
  assert.equal(events.length, 0);
  delay.resolve();
  await c.flushCurrentInspectionSave();
  const operation = c.performDeleteInspection("A");
  c.queueCloudSave({id: "A"});
  assert.equal(c.inspectionSaves.has("A"), false);
  deleting.resolve();
  await operation;
  assert.deepEqual(events, ["delete", "users/user/inspections/A"]);
  assert.equal(c.getInspectionById("A"), undefined);
  assert.equal(c.currentInspectionId, "B");
});

function startUpload(c, card) {
  const delay = deferred(), writes = [], paths = [];
  const widget = {closest: () => card, getAttribute: () => "cpr-sign", querySelector: () => null};
  c.buildPhotoStampLines = () => [c.currentInspectionId];
  c.compressImageFile = () => delay.promise;
  c.firebaseStorage = {ref: () => ({
    child: path => ({
      put: (blob, opts) => {
        paths.push([path, opts.customMetadata.stampText]);
        return {ref: {getDownloadURL: () => "stored:" + path}};
      }
    })
  })};
  c.addPhotoToGrid = () => writes.push("DOM");
  c.saveCurrentInspection = () => writes.push("current");
  c.saveInspectionToCloudNow = data => writes.push(data.id);
  const pending = c.uploadPhotoFile({name: "test.jpg"}, widget, {});
  return {pending, paths, writes, finish: () => delay.resolve({evidence: {blob: {}}, thumbnail: {blob: {}}})};
}

test("delayed photo and thumbnail stay with A after the static grid is reused by B", async () => {
  const c = sandbox();
  const upload = startUpload(c);
  assert.equal(c.recordTaskPending("A"), true);
  c.currentInspectionId = "B";
  upload.finish();
  await upload.pending;
  await c.flushCurrentInspectionSave();
  assert.equal(c.alerts.length, 0);
  assert.deepEqual(upload.writes, ["A"]);
  assert.equal(upload.paths.length, 2);
  upload.paths.forEach(([key, stamp]) => {
    assert.match(key, /^users\/user\/inspections\/A\/cpr-sign\//);
    assert.equal(stamp, "A");
  });
  assert.equal(c.getInspectionById("A").photos["cpr-sign"].length, 1);
  assert.equal(c.getInspectionById("B").photos, undefined);
  assert.equal(c.recordTasks.size, 0);
});

test("duplicate gate names do not affect asynchronous evidence routing", async () => {
  const c = sandbox();
  const sections = c.cloudInspections[0].gateSections = ["gate1", "gate2"].map(recordId => ({
    recordId, fields: {gateLocation: "Rear"}, photos: []
  }));
  const upload = startUpload(c, {getAttribute: () => "gate2", setAttribute() {}});
  c.currentInspectionId = "B";
  sections.reverse();
  upload.finish();
  await upload.pending;
  await c.flushCurrentInspectionSave();
  const gates = c.getInspectionById("A").gateSections;
  assert.equal(gates[0].photos[0].recordId, "gate2");
  assert.equal(gates[1].photos.length, 0);
});

test("changing user while compressing abandons the old transfer and pending saves", async () => {
  const c = sandbox();
  const upload = startUpload(c);
  c.queueCloudSave({id: "B"});
  c.resetInspectionSession();
  c.firebaseUser = {uid: "new-user"};
  upload.finish();
  await upload.pending;
  await c.flushCurrentInspectionSave();
  assert.equal(upload.paths.length, 0);
  assert.equal(upload.writes.length, 0);
});

test("report snapshots are archived under their job after acknowledgement", async () => {
  const c = sandbox();
  const writes = [];
  c.saveCurrentInspection = () => c.queueCloudSave(c.getInspectionById("A"));
  c.saveInspectionToCloudNow = async () => { writes.push("save"); };
  c.firebaseStorage = {ref: () => ({child: base => ({child: name => ({
    fullPath: base + "/" + name, put: async blob => { writes.push(JSON.parse(await blob.text())); }
  })})})};
  const location = await c.archiveReportSnapshot("A", {html: "<main>guide</main>", outcome: "Fail"});
  assert.match(location, /^users\/user\/inspections\/A\/records\/reports\/.+\.json$/);
  assert.equal(writes[0], "save");
  assert.equal(writes[1].report.outcome, "Fail");
  assert.equal(writes[1].inspection.fields.ownerName, "Alice");
  c.saveInspectionToCloudNow = async () => { throw new Error("no connection"); };
  await assert.rejects(c.archiveReportSnapshot("A", {html: "other"}));
  assert.equal(writes.length, 2);
});

test("ZIP includes evidence bytes and checklist, flags failed reads, avoids foreign paths", async () => {
  const c = sandbox();
  const prefix = "users/user/inspections/A/";
  const refs = ["photo.jpg", "records/notice/notice.pdf"].map(name => ({
    fullPath: prefix + name, getDownloadURL: () => name
  }));
  c.firebaseStorage = {ref: () => ({child: () => ({
    fullPath: prefix.slice(0, -1), listAll: async () => ({items: refs, prefixes: []})
  })})};
  c.fetch = async name => ({ok: name === "photo.jpg", blob: () => new Blob(["original bytes"])});
  c.cloudInspections[0].photos = {area: [{path: prefix + "photo.jpg"}, {path: "users/user/inspections/B/photo.jpg"}]};
  const zip = c.zip(), missing = [];
  await c.addInspection(zip, c.beginRecordTask("A"), c.getInspectionById("A"), "job", missing);
  const bytes = Buffer.from(await zip.finish().arrayBuffer());
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 3);
  assert.equal(bytes.includes("original bytes"), true);
  assert.equal(bytes.includes("inspection.json"), true);
  assert.equal(bytes.includes("file-index.json"), true);
  assert.equal(missing.length, 2);
});

test("a stalled save stops print but remains queued until Firestore acknowledges it", async () => {
  const c = sandbox();
  const pending = deferred();
  c.setTimeout = (fn, ms) => ms === 15000 ? queueMicrotask(fn) : setTimeout(fn, ms);
  c.saveCurrentInspection = () => c.queueCloudSave(c.getInspectionById("A"));
  c.saveInspectionToCloudNow = () => pending.promise;
  await assert.rejects(c.archiveReportSnapshot("A", {html: "<main>guide</main>"}), /waiting for online confirmation/);
  assert.equal(c.recordTasks.size, 0);
  assert.equal(c.inspectionSaves.has("A"), true);
  pending.resolve();
  assert.equal(await c.flushCurrentInspectionSave(), true);
});

test("retention acknowledgement belongs to this account and this inspection only", () => {
  const c = sandbox();
  const checkbox = {checked: false};
  const panel = {dataset: {record: "A", owner: "user"}, querySelector: () => checkbox};
  c.document.querySelector = () => panel;
  assert.equal(c.confirmInspectionRetention("A"), false);
  checkbox.checked = true;
  assert.equal(c.confirmInspectionRetention("A"), true);
  assert.equal(c.confirmInspectionRetention("B"), false);
  c.firebaseUser.uid = "other";
  assert.equal(c.confirmInspectionRetention("A"), false);
});
