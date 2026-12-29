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
    // Local fixture photos: same actual fence image is shared by its cards;
    // the NCZ image is distinct even though both refer to the same fence run.
    const pixel="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    third.fenceSections[0].photos=[{url:pixel,recordId:"fence-record"}];
    third.climbabilitySections[0].photos=[{url:pixel,recordId:"ncz-record"}];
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
    const mergeBar=get(".bc2-merge-bar",report);
    const select=article=>get(".bc2-merge-select",article).click();
    const mergeButton=get(".bc2-merge-apply",report);
    select(cards()[1]);
    expect(!mergeBar.hidden && mergeButton.disabled,"one selected cannot merge");
    get(".bc2-merge-clear",report).click();
    expect(mergeBar.hidden && !all(".bc2-merge-select").some(el=>el.checked),"clear selection");
    const sourceOne=cards()[1], sourceTwo=cards()[2];
    get(".bc2-options li",sourceOne).textContent="Shared site-specific repair";
    get(".bc2-options li",sourceTwo).textContent="Shared site-specific repair";
    select(sourceOne);select(sourceTwo);
    expect(!mergeButton.disabled && get(".bc2-merge-count",report).textContent==="2 selected","two selected can merge");
    expect(mergeBar.getBoundingClientRect().right<=innerWidth && mergeBar.getBoundingClientRect().left>=0,"merge bar fits width");
    mergeButton.click();
    expect(cards().length===5,"two split checks merge into one");
    let merged=get(".bc2-merged-finding",report);
    expect(merged && cards()[0]===first && edited.textContent==="Custom repair note for this gap","unrelated edited card preserved");
    expect(get(".bc2-finding-head strong",merged).isContentEditable,"merged heading editable");
    expect(Array.from(merged.querySelectorAll(".bc2-options li")).filter(el=>el.textContent==="Shared site-specific repair").length===1,"duplicate edited suggestions combined");
    expect(merged.querySelectorAll(".bc2-evidence img").length===2,"both selected components' evidence retained");
    expect(merged.textContent.includes("Ground gap and rail") && merged.textContent.includes("Rail foothold"),"both source notes retained");
    get(".bc2-finding-head strong",merged).textContent="Rear fence rail foothold";
    // Preserve an explicit exclusion when merging this already merged card with
    // three remaining NCZ checks. Other NCZ copies still appear exactly once.
    const fenceImage=Array.from(merged.querySelectorAll(".bc2-evidence img")).find(img=>img.alt.startsWith("IMG-F"));
    expect(fenceImage,"merged fence photo found");
    get(".bc2-photo-exclude",fenceImage.closest("figure")).click();
    cards().slice(1).forEach(select);
    mergeButton.click();
    expect(cards().length===2,"merged card can be merged again with multiple others");
    merged=get(".bc2-merged-finding",report);
    expect(merged.textContent.includes("Rear fence rail foothold") && merged.textContent.includes("Shared site-specific repair"),"merged title and edited fix retained");
    expect(merged.querySelectorAll(".bc2-evidence img").length===1 && get(".bc2-evidence img",merged).alt.startsWith("IMG-NCZ"),"duplicate photos removed; excluded fence image remains excluded");
    expect(get(".bc2-summary strong",report).textContent==="2" && report.dataset.outcome==="Draft","merged totals correct and draft unchanged");
    expect(JSON.stringify(gatherInspectionData().findings)===JSON.stringify(originalData.findings),"merge did not change recorded failures");
    expect(JSON.stringify(gatherInspectionData().fenceSections)===JSON.stringify(originalData.fenceSections),"merge did not change original measurements/photos");
    expect(report.scrollWidth<=report.clientWidth+1,"merged report fits width");
    get(".bc2-unmerge",merged).click();
    expect(cards().length===6,"separate merged cards restores the five original checks");
    expect(cards().includes(sourceOne) && cards().includes(sourceTwo),"original edited cards restored");
    expect(get(".bc2-options li",sourceOne).textContent==="Shared site-specific repair" && sourceOne.querySelectorAll(".bc2-evidence img").length===1,"original edit and photo restored");
    expect(!get(".bc2-merged-finding",report) && mergeBar.hidden,"merge state cleared");
    get("#bc2EditorBar .bc2-reset").click();
    expect(cards().length===2,"reset restores grouping");
    expect(!get("#customerReportV2Root").textContent.includes("Custom repair note"),"reset discards preview edits as expected");
    // A user can merge two automatically grouped cards too. The merged
    // card cannot erase the seven recorded checks or the gap measurement.
    cards().forEach(select);
    get(".bc2-merge-apply",get("#customerReportV2Root")).click();
    expect(cards().length===1 && cards()[0].textContent.includes("145 mm (maximum 100 mm)"),"merge auto groups into one; measurement retained");
    expect(get(".bc2-merge-choice",cards()[0]).hidden && get(".bc2-unmerge",cards()[0]),"sole merged card offers separate, not merge");
    get(".bc2-unmerge",cards()[0]).click();
    expect(cards().length===2,"one merged card separates");
    get("#bc2EditorBar .bc2-close").click();
    expect(!get("#customerReportV2Root") && currentTab==="home","close returns to existing inspection list");
    expect(loadInspectionIntoForm(third),"reopen original saved report");
    expect(get('[data-record-id=fence-record] [name=fenceGroundClearance]').value==="145","saved inspection measurement retained on reopen");
    expect(gatherInspectionData().findings.filter(f=>f.status==="fail").length===7,"saved checklist still has seven failures");
    // Simulate the decision boundary of a finalised Fail using the real
    // preview/print flow, with all archive writes and browser printing stubbed.
    // No synthetic record is ever saved to production.
    set(get('[name=overallInspectionResult]'),"Fail");
    const actualDecision=window.qldDecision;
    window.qldDecision=(...args)=>({...actualDecision(...args),canFinalize:true,canPass:false,gaps:[]});
    let savedSnapshot=null, printedOutcome=null;
    window.archiveReportSnapshot=async (id,snapshot)=>{expect(id===third.id,"archive uses correct job");savedSnapshot=snapshot;};
    window.print=()=>{window.dispatchEvent(new Event("beforeprint"));printedOutcome=get("#customerReportV2Root").dataset.outcome;window.dispatchEvent(new Event("afterprint"));};
    window.enterDownloadMode();
    expect(get("#customerReportV2Root").dataset.outcome==="Fail","mock finalisation boundary starts as Fail");
    cards().forEach(select);
    get(".bc2-merge-apply",get("#customerReportV2Root")).click();
    expect(cards().length===1 && get("#customerReportV2Root").dataset.outcome==="Fail","manual merge leaves final Fail unchanged");
    get(".bc2-finding-head strong",cards()[0]).textContent="Inspector combined repairs";
    get("#bc2EditorBar .bc2-print").click();
    await wait();
    expect(savedSnapshot && savedSnapshot.outcome==="Fail" && printedOutcome==="Fail","merged final report validated before archive/print");
    const saved=new DOMParser().parseFromString(savedSnapshot.html,"text/html");
    expect(saved.querySelectorAll(".bc2-finding").length===1,"snapshot contains one merged card");
    expect(saved.body.textContent.includes("Inspector combined repairs") && saved.body.textContent.includes("145 mm (maximum 100 mm)"),"archived report retains merged title and original measurement");
    expect(saved.querySelectorAll(".bc2-evidence img").length===2,"archived report retains both distinct evidence references");
    expect(!saved.querySelector(".bc2-merge-controls,.bc2-merge-bar,input,button,[contenteditable]"),"no merge selection or editing controls in archived HTML");
    window.qldDecision=actualDecision;
    get("#bc2EditorBar .bc2-close").click();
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
    console.log("Review links, restored answers, smart report grouping/merge/split and mobile layout OK at "+width+"px");
  }
} finally {fs.rmSync(root,{recursive:true,force:true,maxRetries:3});}
