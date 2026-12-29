// node --test tests/report.cjs
// Exercise the real collector, display, print checks and archive boundary with
// synthetic form controls. No browser session or Firebase setup required.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function harness() {
  const components = [], events = {}, inputs = {};
  const doc = {
    addEventListener() {},
    getElementById: () => null,
    querySelector: key => inputs[key] || null,
    querySelectorAll(selector) {
      if (selector === '.fence-card') return components.filter(c => c.dataset.section);
      if (selector === '[data-save]') return components.flatMap(c => c.controls);
      if (selector === '.photo-widget') return components.map(c => c.widget);
      return [];
    }
  };
  const ctx = vm.createContext({ document: doc, console, addEventListener: (k, fn) => { events[k] = fn; } });
  ctx.window = ctx;
  for (const file of ['script.js', 'rectification-library.js', 'report-logic-bank.js']) {
    vm.runInContext(read(file), ctx);
  }
  // Expose private helpers only in this isolated test realm.
  const js = read('customer-report-v2.js');
  vm.runInContext(js.slice(0, js.lastIndexOf('})();')) +
    'Object.assign(window,{buildPhotoRegistry, reportOutcome, reportHeader, renderFindings, renderFindingGroup, renderFollowUps, groupClientFindings, applyReportMerges, linkedFenceScopes, filterClientFindings, inspectionState, printReport, validatePreview});})();', ctx);

  function addCard(id, title, area, values, section = 'gateItem') {
    const card = {
      dataset: { section, recordId: id }, title,
      querySelector(sel) {
        if (sel.includes('h3')) return { textContent: this.title };
        if (sel === '[data-save][name]') return this.controls[0];
        return null;
      },
      querySelectorAll(sel) {
        if (sel.startsWith('textarea')) return [{ value: 'Note ' + id, closest }];
        if (sel.startsWith('.photo-widget')) return [this.widget];
        return [];
      }
    };
    function closest(sel) {
      return sel === (section ? '.fence-card' : 'details') ? card : null;
    }
    card.closest = closest;
    card.controls = Object.entries(values).map(([name, value]) => ({
      name, value: String(value), closest, hasAttribute: k => k === 'data-save',
      tagName: typeof value === 'number' ? 'INPUT' : 'SELECT'
    }));
    card.widget = {
      closest, getAttribute: () => area, querySelectorAll: () => [{
        querySelector: () => ({ src: 'photo-' + id + '.jpg' })
      }]
    };
    components.push(card);
    return card;
  }

  function render(data, splitKeys) {
    const all = ctx.collectFindings();
    const groups = ctx.groupClientFindings(ctx.filterClientFindings(all), data && ctx.linkedFenceScopes(data), splitKeys);
    const photos = ctx.buildPhotoRegistry();
    return { all, groups, content: ctx.renderFindings(groups, photos), advice: ctx.renderFollowUps(all, photos) };
  }
  return { ctx, addCard, render, components, events, inputs };
}

test('two equally named gates retain separate measurements, notes and photos after reordering', () => {
  const { render, addCard, components } = harness();
  const a = addCard('a', 'Rear Gate', 'gate-1', { gateSelfClosing: 'Fail' });
  // Simulate a reused legacy area label after removing an earlier card.
  addCard('b', 'Rear Gate', 'gate-1', { gateSelfClosing: 'Fail' });
  let { groups, content, all } = render();
  assert.equal(groups.length, 2);
  assert.notEqual(all[0].reportGroupKey, all[1].reportGroupKey);
  assert.notEqual(all[0].item, all[1].item);
  const first = content.split('</article>')[0];
  assert.match(first, /Note a/);
  assert.match(first, /photo-a.jpg/);
  assert.doesNotMatch(first, /Note b|photo-b.jpg/);
  assert.match(content, /photo-b.jpg/);
  a.title = 'Pool side';
  components.reverse();
  assert.equal(render().all[1].reportGroupKey, all[0].reportGroupKey);
});

test('grouped gate checks retain observed value, units, limit and source', () => {
  const { render, addCard } = harness();
  addCard('gap', 'Side', 'gate-1', { gateGapUnder: 135, gateGapUnderCompliant: 'Fail' });
  const { groups, content } = render();
  assert.equal(groups.length, 1);
  assert.equal(groups[0].findings.length, 2);
  assert.match(content, /135 mm \(maximum 100 mm\)/);
  assert.match(content, /QDC MP 3.4/);
  assert.doesNotMatch(content, /bc2-finding-remove/);
});

test('sign failure never borrows private notes or photos from sibling details', () => {
  const { render, addCard } = harness();
  addCard('sign', 'CPR', 'cpr-sign', { cprSignVisible: 'Fail' }, '');
  addCard('safety', 'Hazards', 'general-safety', { sharpEdgesAbsent: 'Pass' }, '');
  addCard('outcome', 'Outcome', 'inspection-outcome', { overallInspectionResult: 'Fail' }, '');
  const { content } = render();
  assert.match(content, /Note sign/);
  assert.match(content, /photo-sign/);
  assert.match(content, /Building Regulation 2021/);
  assert.doesNotMatch(content, /(Note |photo-)(outcome|safety)/);
});

test('referrals print as advice and administration stays internal', () => {
  const { render, addCard } = harness();
  addCard('referral', 'Electrical', 'referral-1', { referralRecommended: 'Yes' }, 'referral');
  addCard('admin', 'Outcome', 'inspection-outcome', { ownerAdvisedActions: 'No' }, '');
  const { groups, advice } = render();
  assert.equal(groups.length, 0);
  assert.match(advice, /Referral/);
  assert.doesNotMatch(advice, /admin|ownerAdvisedActions/);
});

test('a failure, a gap, missing checks or a manual finding preclude a passing report', () => {
  const { ctx, render, addCard, inputs } = harness();
  addCard('g', 'Rear Gate', 'gate-1', { gateSelfClosing: 'Fail' });
  const { groups } = render();
  const data = { fields: { overallInspectionResult: 'Pass' } };
  inputs['[name="officialRecordRef"]'] = { value: 'Ref <26>' };
  assert.equal(ctx.reportOutcome(data, []), 'Draft');
  const decision = { canPass: true, canFinalize: true, failures: [], gaps: [] };
  ctx.qldDecision = () => decision;
  assert.equal(ctx.reportOutcome(data, groups), 'Draft');
  assert.equal(ctx.reportOutcome(data, []), 'Pass');
  assert.equal(ctx.reportOutcome(data, [], true), 'Draft');
  decision.gaps.push('Window unassessed');
  assert.equal(ctx.reportOutcome(data, []), 'Draft');
  decision.gaps = [];
  decision.failures = groups;
  assert.equal(ctx.reportOutcome(data, []), 'Draft');
  data.fields.overallInspectionResult = 'Fail';
  assert.equal(ctx.reportOutcome(data, groups), 'Fail');
  const header = ctx.reportHeader(groups, 'Pass');
  assert.doesNotMatch(header, />Pass</);
  assert.match(header, /Form 23/);
  assert.match(header, /Form 26/);
  assert.match(header, /Ref &lt;26&gt;/);
});

test('printing rechecks the original job after archiving, and native print forces a draft', async () => {
  const { ctx, events } = harness();
  const data = { id: 'first', fields: { overallInspectionResult: 'Pass' }, findings: [], gateSections: [] };
  const state = { printed: [], archive: [], errors: [] };
  const badge = {}, attrs = new Set();
  const root = {
    previewState: ctx.inspectionState(data), dataset: {}, isConnected: true,
    querySelector: sel => sel === '.bc2-status' ? badge : null, querySelectorAll: () => [],
    cloneNode: () => ({ querySelectorAll: () => [], setAttribute() {}, removeAttribute() {}, outerHTML: '<main>Pass</main>' }),
    hasAttribute: k => attrs.has(k), setAttribute: k => attrs.add(k), removeAttribute: k => attrs.delete(k)
  };
  ctx.document.getElementById = id => id === 'customerReportV2Root' ? root : { textContent: 'styles' };
  ctx.gatherInspectionData = () => data;
  ctx.qldDecision = () => ({ canPass: true, canFinalize: true, failures: [], gaps: [] });
  ctx.alert = e => state.errors.push(e);
  ctx.print = () => { events.beforeprint(); state.printed.push(badge.textContent); events.afterprint(); };
  ctx.archiveReportSnapshot = async (id, snap) => state.archive.push([id, snap]);
  await ctx.printReport(root, {});
  assert.deepEqual(state.printed, ['Pass']);
  assert.equal(state.archive[0][0], 'first');
  assert.equal(state.archive[0][1].ruleVersion, ctx.QLD_RULE_VERSION);
  ctx.print();
  assert.deepEqual(state.printed, ['Pass', 'Draft']);
  ctx.archiveReportSnapshot = async () => { throw new Error('Archive failed'); };
  await ctx.printReport(root, {});
  assert.match(state.errors.at(-1), /Archive failed/);
  ctx.archiveReportSnapshot = async () => { data.id = 'second'; };
  await ctx.printReport(root, {});
  assert.match(state.errors.at(-1), /changed/);
  assert.equal(root.dataset.outcome, 'Draft');
  assert.equal(state.printed.length, 2);
});

test('explicit foreign photo stamps, paths and component IDs are excluded without deleting records', () => {
  const { ctx, addCard } = harness();
  const data = { id: 'b', fields: { inspectionNumber: 'BC-2' } };
  const card = addCard('gate', 'Rear Gate', 'gate-1', { gateSelfClosing: 'Fail' });
  const photo = {
    recordId: 'gate', url: 'photo.jpg', path: 'users/test/inspections/b/gate-1/photo.jpg',
    stampText: '23/12/2026 | BC-2 | Gate 1 | Test'
  };
  ctx.firebaseUser = { uid: 'test' };
  card.widget.querySelectorAll = () => [{ dataset: { photo: JSON.stringify(photo) }, querySelector: () => null }];
  assert.equal(ctx.buildPhotoRegistry(data).length, 1);
  assert.equal(ctx.qldPhotoConflict({ path: 'users/test/inspections/a/photo.jpg' }, data), true);
  assert.equal(ctx.qldPhotoConflict({ path: 'users/other/inspections/b/photo.jpg' }, data), true);
  assert.equal(ctx.qldPhotoConflict(photo, data, 'different'), true);
  photo.stampText = '23/12/2026 | BC-1 | Gate 1 | Test';
  assert.equal(ctx.buildPhotoRegistry(data).length, 0);
  assert.equal(photo.url, 'photo.jpg');
});

function rearFixture() {
  const h = harness();
  const fence = h.addCard('rear-fence', 'Back Rear Fence', 'fence-1', {
    fenceGroundClearance: 145, fenceGaps: 'Fail', fenceProjectionsCompliant: 'Fail'
  }, 'fence');
  const ncz = h.addCard('rear-ncz', 'NCZ — Back Rear Fence', 'climbability-1', {
    nczNoHandholdsFootholds: 'Fail', nczProjectionsIndentationsCompliant: 'Fail',
    ncz900Provided: 'Fail', nczCompliant: 'Fail'
  }, 'climbabilityItem');
  fence.dataset.layoutId = ncz.dataset.layoutId = 'rear-run';
  const data = {
    fields: { barrierLayoutConfig: JSON.stringify({fences: [{id: 'rear-run'}]}) },
    fenceSections: [{recordId:'rear-fence'}], climbabilitySections: [{recordId:'rear-ncz'}]
  };
  return {...h, fence, ncz, data};
}
test('seven rear fence/NCZ failures produce two actionable items with exact check coverage', () => {
  const {render, data} = rearFixture();
  const {all, groups, content} = render(data);
  assert.equal(all.length, 7);
  assert.equal(groups.length, 2);
  assert.deepEqual(Array.from(groups, g => g.scenario.id), ['fence-bottom-gap', 'fixed-foothold']);
  assert.deepEqual(Array.from(groups, g => g.findings.length), [2,5]);
  const covered = groups.flatMap(g => g.findings).map(f => f.__reportIndex).sort((a,b)=>a-b);
  assert.deepEqual(Array.from(covered), [0,1,2,3,4,5,6]);
  assert.match(content, /145 mm \(maximum 100 mm\)/);
  assert.match(content, /treated-timber plinth/);
  assert.match(content, /angled timber wedge/);
  assert.match(content, /polycarbonate/);
  assert.match(content, /photo-rear-fence.jpg/);
  assert.match(content, /photo-rear-ncz.jpg/);
  assert.equal((content.match(/photo-rear-ncz.jpg/g)||[]).length,1);
  assert.doesNotMatch(content.split('</article>')[0], /photo-rear-ncz.jpg|Note rear-ncz/);
  assert.match(content, /Show these checks separately/);
  assert.ok(all.every(f=>!('__reportIndex' in f)), 'source findings not mutated');
});

test('missing or ambiguous links never combine different fence and NCZ scopes', () => {
  const {render, data, fence, ncz, addCard} = rearFixture();
  assert.equal(render().groups.length,3);
  ncz.dataset.layoutId = 'other-run';
  assert.equal(render(data).groups.length,3);
  ncz.dataset.layoutId = fence.dataset.layoutId;
  const extra = addCard('other-ncz','NCZ — Back Rear Fence','climbability-2',{nczCompliant:'Fail'},'climbabilityItem');
  extra.dataset.layoutId = 'rear-run';
  data.climbabilitySections.push({recordId:'other-ncz'});
  assert.equal(render(data).groups.length,4);
  extra.dataset.layoutId = 'another-run';
  assert.equal(render(data).groups.length,3);
  data.fields.barrierLayoutConfig = JSON.stringify({fences:[{id:'rear-run'},{id:'rear-run'}]});
  assert.equal(render(data).groups.length,4);
});

test('unrelated climbing causes and unknown opening assessments are not assigned to another cause', () => {
  const {render, data, addCard, ncz, fence} = rearFixture();
  const vegetation = addCard('unused','Temporary','climbability-3',{nczVegetationNonClimbable:'Fail'},'climbabilityItem');
  // Move its test control to the actual corresponding NCZ card.
  vegetation.controls[0].closest = ncz.closest;
  ncz.controls.push(vegetation.controls.pop());
  const aperture = addCard('unused2','Temporary','fence-3',{fenceApertureSize:120},'fence');
  aperture.controls[0].closest = fence.closest;
  fence.controls.push(aperture.controls.pop());
  const {groups, all} = render(data);
  assert.deepEqual(Array.from(groups, g=>g.scenario.id).sort(), ['fence-apertures','fence-bottom-gap','fence-openings','fixed-foothold','climbable-vegetation','ncz-assessment'].sort());
  assert.equal(groups.flatMap(g=>g.findings).length, all.length);
  assert.equal(groups.find(g=>g.scenario.id==='fixed-foothold').findings.length,2);
});

test('split restores individual checks without changing other items, measurements or evidence', () => {
  const {render, data} = rearFixture();
  const initial = render(data);
  const split = render(data,[initial.groups[1].key]);
  assert.equal(split.groups.length,6);
  assert.equal(split.groups[0].key,initial.groups[0].key);
  const covered = split.groups.flatMap(g=>g.findings).map(f=>f.__reportIndex).sort((a,b)=>a-b);
  assert.deepEqual(Array.from(covered),[0,1,2,3,4,5,6]);
  assert.match(split.content,/145 mm \(maximum 100 mm\)/);
  assert.match(split.content,/photo-rear-ncz.jpg/);
});

test('every practical family maps real fields and contains bounded editable guidance', () => {
  const {ctx} = harness();
  const families = ctx.BARRIER_CHECK_REPORT_LOGIC.smartFamilies;
  const profiles = ctx.BARRIER_CHECK_RECTIFICATION_LIBRARY.smartGuidance;
  const bank = JSON.parse(read('rules/qld-pool-safety-2024.json')).rules;
  const fields = new Set();
  for (const family of families) {
    assert.ok(profiles[family.id],family.id);
    for (const field of family.fields) {
      assert.ok(!fields.has(field),field);
      fields.add(field);
      assert.ok(bank.some(r=>r.field===field.replace(/^otherPoolSign/,'cprSign')), field);
    }
    assert.ok(profiles[family.id].rectificationOptions.length<=3);
    assert.ok(profiles[family.id].rectificationOptions.length>=1);
  }
  assert.equal(Object.keys(profiles).length,families.length);
});

test('different CPR signs and independent gate defects remain separate', () => {
  const {render,addCard} = harness();
  addCard('main','CPR','cpr-sign',{cprSignPresentSafety:'Fail'},'');
  addCard('spa','Spa','spa-1',{otherPoolSignVisible:'Fail',otherPoolSignMinimumSize:'Fail'},'otherPool');
  addCard('gate','Gate','gate-1',{gateSelfClosing:'Fail',gateClosesFromAnyPosition:'Fail',gateSelfLatching:'Fail',gateGapUnder:120,gateGapUnderCompliant:'Fail'});
  const {groups,content} = render();
  assert.equal(groups.length,4);
  assert.deepEqual(Array.from(groups,g=>g.findings.length),[1,2,3,2]);
  assert.match(content,/300 × 300 mm/);
  assert.match(content,/120 mm \(maximum 100 mm\)/);
});

test('manual merge preserves the exact partition, all original notes, measurements and evidence', () => {
  const {ctx, render, data, addCard} = rearFixture();
  addCard('independent','Side Gate','gate-1',{gateSelfClosing:'Fail'});
  const {all, groups} = render(data);
  const photos = ctx.buildPhotoRegistry();
  const merged = ctx.applyReportMerges(groups, [[groups[0].key,groups[1].key]]);
  assert.equal(merged.length,2);
  assert.equal(merged[0].findings.length,7);
  assert.equal(merged[1],groups[2]);
  assert.deepEqual(Array.from(merged.flatMap(g=>g.findings).map(f=>f.__reportIndex).sort((a,b)=>a-b)), Array.from({length:all.length},(_,i)=>i));
  const html=ctx.renderFindingGroup(merged[0],0,photos);
  assert.match(html,/145 mm \(maximum 100 mm\)/);
  assert.match(html,/treated-timber plinth/);
  assert.match(html,/angled timber wedge/);
  assert.match(html,/Note rear-fence/);
  assert.match(html,/Note rear-ncz/);
  assert.match(html,/QDC MP 3.4/);
  assert.equal((html.match(/photo-rear-fence.jpg/g)||[]).length,1);
  assert.equal((html.match(/photo-rear-ncz.jpg/g)||[]).length,1);
  assert.doesNotMatch(html,/photo-independent.jpg|Note independent/);
  assert.match(html,/Separate merged cards/);
  assert.ok(all.every(f=>!('__reportIndex' in f)));
});

test('a merged card retains exact original check membership and rejects invalid partitions', () => {
  const {ctx, render, data} = rearFixture();
  const initial=render(data);
  const base=render(data,[initial.groups[1].key]).groups;
  const keys=Array.from(base,g=>g.key);
  const multi=ctx.applyReportMerges(base,[[keys[3],keys[1],keys[2]],[keys[4],keys[5]]]);
  assert.equal(multi.length,3);
  assert.deepEqual(Array.from(multi.flatMap(g=>g.findings).map(f=>f.__reportIndex).sort((a,b)=>a-b)),[0,1,2,3,4,5,6]);
  assert.equal(multi[0],base[0]);
  assert.equal(ctx.applyReportMerges(base,[[keys[1],keys[1]]]),null);
  assert.equal(ctx.applyReportMerges(base,[[keys[1],keys[2]],[keys[2],keys[3]]]),null);
  assert.equal(ctx.applyReportMerges(base,[[keys[1],"old-card"]]),null);
  assert.equal(ctx.applyReportMerges(base,[[keys[1]]]),null);
  assert.equal(ctx.applyReportMerges(base,["not-a-set"]),null);
  assert.equal(ctx.applyReportMerges(base,"not-an-array"),null);
  assert.equal(ctx.applyReportMerges(base,[[keys[1],initial.groups[1].key]]),null);
  // The input group objects stay intact after merging/unmerging.
  assert.equal(base.length,6);
  assert.deepEqual(Array.from(ctx.applyReportMerges(base,[]),g=>g.key),keys);
});

test('manual merge respects edited suggestions, deduplicates exact text and honors explicit image exclusions', () => {
  const {ctx, render, data} = rearFixture();
  const {groups}=render(data);
  const merged=ctx.applyReportMerges(groups,[[groups[0].key,groups[1].key]])[0];
  const photos=ctx.buildPhotoRegistry();
  const html=ctx.renderFindingGroup(merged,0,photos,{
    title:'Rear fence <combined>',
    options:['Owner repair note','Owner repair note','Other & safe option'],
    visiblePhotoCodes:[photos.find(p=>p.area==='climbability-1').code]
  });
  assert.match(html,/Rear fence &lt;combined&gt;/);
  assert.equal((html.match(/Owner repair note/g)||[]).length,1);
  assert.match(html,/Other &amp; safe option/);
  assert.match(html,/145 mm \(maximum 100 mm\)/);
  assert.doesNotMatch(html,/photo-rear-fence.jpg/);
  assert.equal((html.match(/photo-rear-ncz.jpg/g)||[]).length,1);
  assert.match(html,/Note rear-fence/);
  assert.match(html,/Note rear-ncz/);
});

test('merge validation cannot change the compliance decision or accept a stale group', () => {
  const {ctx,render,data}=rearFixture();
  const {all,groups}=render(data);
  data.id='merge-fixture';
  data.findings=all;
  data.fields.overallInspectionResult='Fail';
  ctx.gatherInspectionData=()=>data;
  ctx.qldDecision=()=>({canPass:false,canFinalize:true,failures:all,gaps:[]});
  const mergeSets=[[groups[0].key,groups[1].key]];
  const merged=ctx.applyReportMerges(groups,mergeSets);
  const badge={};
  let visibleKeys=Array.from(merged,g=>g.key);
  const root={dataset:{},previewState:ctx.inspectionState(data),splitGroupKeys:[],mergeSets,
    querySelector:sel=>sel==='.bc2-status'?badge:null,
    querySelectorAll:()=>visibleKeys.map(key=>({getAttribute:()=>key}))};
  assert.equal(ctx.validatePreview(root),data);
  assert.equal(root.dataset.outcome,'Fail');
  data.fields.overallInspectionResult='Pass';
  root.previewState=ctx.inspectionState(data);
  assert.equal(ctx.validatePreview(root),data);
  assert.equal(root.dataset.outcome,'Draft');
  data.fields.overallInspectionResult='Fail';
  root.previewState=ctx.inspectionState(data);
  visibleKeys=['stale-merged-key'];
  assert.equal(ctx.validatePreview(root),null);
  assert.equal(root.dataset.outcome,'Draft');
  visibleKeys=Array.from(merged,g=>g.key);
  root.mergeSets=[[groups[0].key,groups[0].key]];
  assert.equal(ctx.validatePreview(root),null);
  assert.equal(root.dataset.outcome,'Draft');
});
