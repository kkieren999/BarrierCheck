// Local, network-isolated Chrome regression harness. No real user, Firestore
// credentials or requests; the iframe matches the app's production embedding.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {pathToFileURL} = require("node:url");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "review-mobile-"));
const base = "BarrierCheck_APP/app";
const target = path.join(root, base);
const inline = `
window.initFirebase = function () {};
window.alert = message => { throw Error(message); };
window.addEventListener("load", async () => {
  const get = (selector, root = document) => root.querySelector(selector);
  const all = selector => Array.from(document.querySelectorAll(selector));
  const expect = (ok, message) => { if (!ok) throw Error(message); };
  const set = (el,value) => { el.value=value; el.dispatchEvent(new Event("change", {bubbles:true})); };
  const wait = () => new Promise(resolve => setTimeout(resolve, 150));
  const result = message => parent.postMessage({reviewSmoke:message}, "*");
  try {
    document.body.classList.remove("auth-checking","firebase-signed-out");
    firebaseUser = {uid:"synthetic"};
    profileCompleted = firebaseApproved = firebaseBillingActive = true;
    // Test editing and existing restoration without making any storage writes.
    window.saveCurrentInspection = () => {};
    window.flushCurrentInspectionSave = () => {};
    window.scheduleCurrentInspectionSave = () => {};
    const legacy = {
      id:"job-a", ruleVersion:QLD_RULE_VERSION, fields:{
        ownerName:"", inspectionDate:"2026-04-01", inspectorName:"Synthetic",
        cprSignPresentSafety:"Fail", cprSignVisible:"Fail", cprSignWeatherproof:"Pass", cprSignMinimumSize:"Fail", cprSignContentCompliant:"Pass",
        cprSignComments:"Historical notes", multiplePools:"Yes", poolCount:"2", poolIdentifier:"Main pool",
        barrierLayoutConfig:JSON.stringify({configuration:"Fully freestanding pool fence",fences:[
          {id:"f1",location:"Rear",role:"Internal pool fence"}],gates:[
          {id:"g1",location:"Front",customName:"Gate"},{id:"g2",location:"Rear",customName:"Gate"}],components:{}}),
        barrierQuestionConfig:JSON.stringify({fences:{f1:{materialType:"Aluminium",finishSafe:"Pass",groundOpeningObserved:"No",nczClimbables:"No"}},gates:{g1:{gapObserved:"No"},g2:{gapObserved:"No"}}})
      },
      fenceSections:[{recordId:"fence-record",fields:{fenceHeight:"",fenceType:"Aluminium",fenceGroundClearance:"0",fenceMaterialFinishSafe:"Pass"}}],
      climbabilitySections:[{recordId:"ncz-record",fields:{nczSideOfBarrier:"Outside pool area"}}],
      gateSections:[{recordId:"gate-one",fields:{gateType:"Single leaf gate",gateSelfClosing:"Pass",gateLatchPath:"Height",gateLowerRail:"No",gateGapUnder:"0"}},
        {recordId:"gate-two",fields:{gateType:"Single leaf gate",gateSelfClosing:"",gateLatchPath:"Height",gateLowerRail:"No",gateGapUnder:"0"}}],
      otherPoolSections:[{recordId:"spa-one",fields:{otherPoolName:"Spa",otherPoolSignPresentSafety:"Pass",otherPoolSignVisible:"Fail"}}],
      photos:{}, findings:[], removedSections:[]
    };
    expect(loadInspectionIntoForm(legacy), "opens legacy job");
    showTab("safety");
    await wait();
    const present = get('[name=cprSignPresentSafety]');
    const visible = get('[name=cprSignVisible]');
    const signChildren = ["Visible","Weatherproof","MinimumSize","ContentCompliant"];
    expect(signChildren.every(s=>get('[name=cprSign'+s+']').closest("label").hidden), "hide four CPR questions for old absent sign");
    expect(visible.value === "Fail", "old answer preserved");
    expect(get('[name=cprSignComments]').value === "Historical notes" && !get('[name=cprSignComments]').closest("label").hidden, "notes retained");
    const oldFindings = collectFindings();
    expect(oldFindings.filter(f=>f.fieldName.startsWith("cprSign")).length === 1, "only main missing-sign finding, not stale answers");
    expect(oldFindings.some(f=>f.fieldName === "otherPoolSignVisible"), "other pool finding not hidden");
    expect(gatherInspectionData().fields.cprSignVisible === "Fail", "snapshot keeps historical data");
    set(present,"Pass");
    expect(signChildren.every(s=>!get('[name=cprSign'+s+']').closest("label").hidden && !get('[name=cprSign'+s+']').value), "show fresh checks after sign becomes present");
    set(visible,"Fail");
    set(present,"Fail");
    expect(visible.closest("label").hidden && !collectFindings().some(f=>f.fieldName === "cprSignVisible"), "toggle absence ignores stale failure");
    const spa = get(".other-pool-card");
    set(get('[name=otherPoolSignPresentSafety]',spa),"Fail");
    expect(get('[name=otherPoolSignVisible]',spa).closest("label").hidden && !collectFindings().some(f=>f.fieldName==="otherPoolSignVisible"), "additional pool conditional independently");
    const gateTwo = get('[data-record-id=gate-two]');
    expect(gateTwo && get('[name=gateLatchShielded]',gateTwo).closest("label").classList.contains("bcq-not-applicable"), "height latch hides shielding");
    set(get('[name=gateLatchPath]',gateTwo),"Shielded release");
    expect(!get('[name=gateLatchShielded]',gateTwo).closest("label").classList.contains("bcq-not-applicable"), "shield arrangement reveals checks");
    set(get('[name=gateLatchPath]',gateTwo),"Height");
    const fence = get('[data-record-id=fence-record]');
    expect(fence, "legacy fence identity intact");
    for (let e=fence; e; e=e.parentElement) if(e.tagName==="DETAILS") e.open=false;
    const fenceDetail=get("details",fence); if(fenceDetail) fenceDetail.open=false;
    get("#reviewSummaryBtn").click();
    expect(currentTab==="summary", "review opens");
    expect(get("#qldDecisionPanel h3").textContent==="Draft — review before finalising", "draft kept");
    const find = (part) => all("button.qld-review-item").find(b=>b.querySelector(".qld-review-item-title").textContent.includes(part));
    const owner = find("Owner");
    expect(owner, "exact owner link");
    owner.click();
    expect(currentTab==="details" && get('[name=ownerName]').closest("label").classList.contains("qld-review-target"), "exact owner navigation");
    set(get('[name=ownerName]'),"Owner test");
    get("#reviewSummaryBtn").click();
    expect(!find("Owner / Client Name"), "completed owner removed");
    const height = find("Fence 1 · Effective height");
    expect(height, "exact fence measurement link");
    height.click();
    const control=get('[name=fenceHeight]',fence);
    expect(currentTab==="barrier" && control.closest("label").classList.contains("qld-review-target"), "correct fence highlighted");
    expect(!control.closest("details:not([open])"), "all nested details expanded");
    get("#reviewSummaryBtn").click();
    const selfClosing = find("Gate 2 · Self-closes");
    expect(selfClosing, "second gate link");
    selfClosing.click();
    expect(currentTab==="gate" && get('[name=gateSelfClosing]',gateTwo).closest("label").classList.contains("qld-review-target"), "second gate, not first");
    expect(!get('[data-record-id=gate-one] [name=gateSelfClosing]').closest("label").classList.contains("qld-review-target"), "no wrong card highlight");
    await wait();
    expect(get("#reviewSummaryBtn span").textContent==="Return to Review Summary", "return to review button");
    expect(all(".qld-tab-count").filter(e=>!e.hidden).length===5, "five progress counts");
    expect(get("#reviewSummaryBtn").getBoundingClientRect().right<=innerWidth, "summary button fits width");
    expect(get(".inspection-bottom-nav").getBoundingClientRect().right<=innerWidth, "navigation fits width");
    get("#reviewSummaryBtn").click();
    expect(get("#summaryCompletionList").scrollWidth<=get("#summaryCompletionList").clientWidth+1, "completion list fits width");
    // Reopening another job must not carry over the first job's CPR applicability.
    const second=JSON.parse(JSON.stringify(legacy));
    second.id="job-b";
    second.fields.cprSignPresentSafety="Pass";
    second.fields.cprSignVisible="Pass";
    expect(loadInspectionIntoForm(second), "opens second existing job");
    showTab("safety");
    await wait();
    expect(!get('[name=cprSignVisible]').closest("label").hidden && get('[name=cprSignVisible]').value==="Pass", "no cross-job answer leakage");
    expect(!get("#reviewSummaryBtn span").textContent.startsWith("Return"), "no cross-job return point");
    // Reopen a saved inspection with seven failed checks for two rear-fence issues.
    const third=JSON.parse(JSON.stringify(legacy));
    third.id="smart-report";
    Object.assign(third.fields,{cprSignPresentSafety:"Pass",cprSignVisible:"Pass",cprSignMinimumSize:"Pass",cprSignContentCompliant:"Pass",multiplePools:"No",poolCount:"1"});
    const cfg=JSON.parse(third.fields.barrierQuestionConfig);
    cfg.fences.f1={materialType:"Timber",finishSafe:"Pass",groundOpeningObserved:"Yes",nczClimbables:"Yes"};
    third.fields.barrierQuestionConfig=JSON.stringify(cfg);
    third.fenceSections[0].fields={fenceType:"Timber",fenceHeight:"1250",fenceGroundClearance:"145",fenceGaps:"Fail",fenceProjectionsCompliant:"Fail",fenceMaterialFinishSafe:"Pass",fenceComments:"Ground gap and rail"};
    third.climbabilitySections[0].fields={nczSideOfBarrier:"Outside pool area",nczNoHandholdsFootholds:"Fail",nczProjectionsIndentationsCompliant:"Fail",ncz900Provided:"Fail",nczCompliant:"Fail",nczComments:"Rail foothold"};
    third.otherPoolSections=[];
    expect(loadInspectionIntoForm(third), "opens saved report fixture");
    await wait();
    const originalData=gatherInspectionData();
    const failed=originalData.findings.filter(f=>f.status==="fail");
    expect(failed.length===7,"seven actual failed checks: "+failed.map(f=>f.fieldName).join(","));
    window.enterDownloadMode();
    const report=get("#customerReportV2Root");
    const cards=()=>all("#customerReportV2Root .bc2-finding");
    expect(cards().length===2, "two grouped cards: "+cards().map(c=>c.querySelector("strong").textContent).join(","));
    expect(report.textContent.includes("145 mm (maximum 100 mm)") && report.textContent.includes("treated-timber plinth") && report.textContent.includes("angled timber wedge"), "measurements and practical guidance visible");
    expect(get(".bc2-summary strong",report).textContent==="2", "correct summary count");
    expect(report.dataset.outcome==="Draft","incomplete report remains draft");
    expect(report.scrollWidth<=report.clientWidth+1,"report fits mobile width");
    const first=cards()[0];
    const edited=get(".bc2-options li",first);
    edited.textContent="Custom repair note for this gap";
    window.confirm=()=>true;
    get(".bc2-split",cards()[1]).click();
    expect(cards().length===6, "split restores every individual foothold check");
    expect(get(".bc2-summary strong",report).textContent==="6","split updates count");
    expect(cards()[0]===first && edited.textContent==="Custom repair note for this gap","split retains other edits");
    expect(report.dataset.outcome==="Draft","split cannot change draft decision");
    expect(JSON.stringify(gatherInspectionData().findings)===JSON.stringify(originalData.findings),"split did not change recorded checks");
    get("#bc2EditorBar .bc2-reset").click();
    expect(cards().length===2,"reset restores grouping");
    expect(!get("#customerReportV2Root").textContent.includes("Custom repair note"),"reset discards preview edits as expected");
    get("#bc2EditorBar .bc2-close").click();
    expect(!get("#customerReportV2Root") && currentTab==="home","close returns to existing inspection list");
    expect(loadInspectionIntoForm(third),"reopen original saved report");
    expect(get('[data-record-id=fence-record] [name=fenceGroundClearance]').value==="145","saved inspection measurement retained on reopen");
    expect(gatherInspectionData().findings.filter(f=>f.status==="fail").length===7,"saved checklist still has seven failures");
    result("PASSED");
  } catch (error) { result(error.stack || error.message); }
});
`;
try {
  fs.mkdirSync(target,{recursive:true});
  fs.mkdirSync(path.join(root,"functions"));
  for (const name of ["ask-search.js","ask-sources.js"])
    fs.copyFileSync("functions/"+name,path.join(root,"functions",name));
  let html = fs.readFileSync(base+"/index.html","utf8");
  html = html.replace(/<script[^>]*src="[^"]*(?:https:\/\/|firebase-config|irongate-import|ask-config)[^"]*"[^>]*><\/script>/g,"");
  html = html.replace("<head>", "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self' 'unsafe-inline' data: blob:;connect-src 'none'\">")
    .replace("</head>",'<script defer src="./harness.js"></script></head>');
  for (const name of fs.readdirSync(base)) if (/\.(js|css)$/.test(name) && html.includes("./"+name)) fs.copyFileSync(base+"/"+name,path.join(target,name));
  fs.writeFileSync(path.join(target,"index.html"),html);
  fs.writeFileSync(path.join(target,"harness.js"),inline);
  for (const width of [320,390,768,1200]) {
    const wrapper=path.join(root,"test-"+width+".html");
    fs.writeFileSync(wrapper,`<!doctype html><meta charset="utf-8"><output id="smoke">Waiting</output><script>onmessage=e=>{if(e.data&&typeof e.data.reviewSmoke==="string")document.querySelector("#smoke").textContent=e.data.reviewSmoke}</script><iframe style="width:${width}px;height:840px;border:0" src="${base}/index.html"></iframe>`);
    const output = execFileSync(process.env.CHROME_BIN || "google-chrome", [
      "--headless","--disable-gpu","--disable-background-networking","--no-first-run",
      "--user-data-dir="+path.join(root,"chrome-"+width),"--window-size="+(width+40)+",1000",
      "--dump-dom","--virtual-time-budget=6000",pathToFileURL(wrapper).href
    ],{encoding:"utf8",maxBuffer:6000000,timeout:40000,stdio:["ignore","pipe","ignore"]});
    const result=output.match(/<output id="smoke">([\s\S]*?)<\/output>/)?.[1];
    if(result!=="PASSED") throw Error("Inspection review smoke test at "+width+"px: "+result);
    console.log("Review links, restored answers, smart report grouping/split and mobile layout OK at "+width+"px");
  }
} finally {fs.rmSync(root,{recursive:true,force:true,maxRetries:3});}
