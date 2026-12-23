// Smoke-test a local copy of the inspection app with a synthetic session.
// No account, data service, AI request, or changes to the deployed build.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "ask-mobile-"));
const base = "BarrierCheck_APP/app";
const target = path.join(root, base);
const inline = `
window.initFirebase = function () {};
window.alert = function (msg) { throw new Error(msg); };
window.addEventListener("load", function () {
  const status = document.getElementById("smoke");
  try {
    const get = x => document.querySelector(x);
    const expect = (ok, label) => { if (!ok) throw new Error(label); };
    document.body.classList.remove("auth-checking", "firebase-signed-out");
    firebaseUser = {uid: "test"};
    currentInspectionId = "fake-job";
    inspectionStarted = profileCompleted = firebaseApproved = firebaseBillingActive = true;
    showTab("safety");
    const tab = get("[data-tab=ask]");
    expect(!tab.hidden && !tab.disabled && tab.offsetWidth >= 44, "visible touch target");
    expect(tab.getBoundingClientRect().right <= innerWidth, "six visible tabs");
    tab.click();
    expect(currentTab === "ask" && get("#ask-question"), "assistant opens");
    expect(get("#ask-question").getBoundingClientRect().width > 180, "usable text area");
    expect(get("#ask").scrollWidth <= get("#ask").clientWidth + 1, "no overflow");
    expect(!get("#ask [data-save]") && !get("#reviewSummaryBtn").offsetHeight, "isolated tab");
    get("#ask-question").value = "Where can I place a CPR sign?";
    get("#ask-send").click();
    const ref = get("#ask-thread a");
    expect(ref && ref.href.endsWith("#sec.13"), "legislation citation");
    get("#ask-question").value = "What about gate latch height?";
    get("#ask-send").click();
    expect(get("#ask-thread a[href*='page=6']"), "technical referral");
    get("#ask-back").click();
    expect(currentTab === "safety", "return to check");
    showTab("home");
    expect(!get("#ask-thread"), "session cleared");
    status.textContent = "PASSED";
  } catch (err) { status.textContent = err.message; }
});
`;
try {
  fs.mkdirSync(target, { recursive: true });
  fs.mkdirSync(path.join(root, "functions"));
  for (const name of ["ask-search.js", "ask-sources.js"]) {
    fs.copyFileSync("functions/" + name, path.join(root, "functions", name));
  }
  let html = fs.readFileSync(base + "/index.html", "utf8");
  html = html.replace(/<script[^>]*src="[^"]*(?:https:\/\/|firebase-config|irongate-import|ask-config)[^"]*"[^>]*><\/script>/g, "");
  html = html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' data: blob:;connect-src 'none'">`)
    .replace("</head>", '<script defer src="./harness.js"></script></head>')
    .replace("<body ", '<body ').replace("</body>", '<output id="smoke">Waiting</output></body>');
  for (const name of fs.readdirSync(base)) {
    if (/\.(js|css)$/.test(name) && html.includes("./" + name)) fs.copyFileSync(base + "/" + name, path.join(target, name));
  }
  const page = path.join(target, "index.html");
  fs.writeFileSync(page, html);
  fs.writeFileSync(path.join(target, "harness.js"), inline);
  for (const width of [320, 390, 768]) {
    const output = execFileSync("google-chrome", [
      "--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
      "--user-data-dir=" + path.join(root, "chrome-" + width), "--window-size=" + width + ",840",
      "--dump-dom", "--virtual-time-budget=3000", pathToFileURL(page).href
    ], { encoding: "utf8", maxBuffer: 6000000, timeout: 30000, stdio: ["ignore", "pipe", "ignore"] });
    const result = output.match(/<output id="smoke">([^<]*)<\/output>/)?.[1];
    if (result !== "PASSED") throw Error("Assistant smoke test at " + width + "px: " + result);
    console.log("Assistant navigation, citations and account isolation OK at " + width + "px");
  }
} finally { fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }); }
