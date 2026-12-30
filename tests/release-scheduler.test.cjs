const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const S=require('../teacher/scheduler/scheduler.js');
const banks=JSON.parse(fs.readFileSync('activities/manifest.json','utf8')).activities.map(e=>JSON.parse(fs.readFileSync(e.path,'utf8')));
const universe=banks.find(a=>a.activityId==='year7-universe-revision');
const nature='SCI-7.1.1',practice='SCI-7.1.2';
const row=(topicId,date,status='scheduled',continuous=true,bank=universe)=>({bankId:bank.activityId,bankVersion:bank.version,topicId,date,status,continuous});
const weeks=[{year:2027,term:1,week:1,start:'2027-02-01',end:'2027-02-05'},{year:2027,term:1,week:2,start:'2027-02-08',end:'2027-02-12'},{year:2027,term:2,week:1,start:'2027-05-03',end:'2027-05-07'}];
const group=(code,releases,calendar=weeks)=>({code,yearLevel:'Year 7',weeks:structuredClone(calendar),releases:structuredClone(releases)});
const plan=(...groups)=>({schema:1,revision:3,groups});
const eligible=(schedule,code,date,items=banks)=>S.eligibility(schedule,items,code,date);
test('release scheduler validates actual dates, Sydney day boundary and explicit gaps',()=>{
 assert.ok(S.validDate('2028-02-29'));for(const invalid of ['2027-02-29','2027-2-01','2027-04-31','2027-13-01'])assert.equal(S.validDate(invalid),false);
 assert.equal(S.today(new Date('2027-01-31T13:01:00Z')),'2027-02-01');
 assert.equal(S.today(new Date('2027-06-30T13:59:00Z')),'2027-06-30');
 const g=group('TEST-A',[]);
 assert.equal(S.teachingWeek(g,'2027-02-05').week,1);assert.equal(S.teachingWeek(g,'2027-02-06'),null);
 assert.equal(S.teachingWeek(g,'2027-04-10'),null);assert.equal(S.teachingWeek(g,'2027-05-03').term,2);
});
test('same subsection releases on different dates across classes, inclusive of release day',()=>{
 const p=plan(group('TEST-A',[row(nature,'2027-02-01')]),group('TEST-B',[row(nature,'2027-02-08')]));
 assert.deepEqual(S.validate(p,banks),[]);
 assert.equal(eligible(p,'TEST-A','2027-01-31').counts.available,0);
 const a=eligible(p,'TEST-A','2027-02-01');assert.ok(a.counts.available>0);
 assert.equal(eligible(p,'TEST-B','2027-02-01').counts.available,0);
 assert.equal(eligible(p,'TEST-B','2027-02-08').counts.available,a.counts.available);
 assert.equal(eligible(p,'TEST-A','2027-05-03').counts.available,a.counts.available);
 assert.equal(a.scheduleRevision,3);assert.ok(a.questions.every(q=>q.bankId===universe.activityId&&q.releaseDate==='2027-02-01'));
});
test('held and archived rows exclude content; manual release uses effective date and opt-out limits continuous retrieval',()=>{
 const p=plan(group('TEST-A',[row(nature,'2027-02-01','released',false),row(practice,'2027-02-02','held')]));
 const a=eligible(p,'TEST-A','2027-02-03');assert.ok(a.counts.available>0);assert.equal(a.counts.continuous,0);
 assert.ok(a.questions.every(q=>q.topicIds.includes(nature)&&!q.topicIds.includes(practice)));
 assert.equal(eligible(p,'TEST-A','2027-01-31').counts.available,0);
 p.groups[0].releases[0].status='archived';assert.equal(eligible(p,'TEST-A','2027-02-03').counts.available,0);
});
test('invalid overlapping, duplicate or out-of-order calendar ranges fail closed',()=>{
 const p=plan(group('TEST-A',[]));
 p.groups[0].weeks[1].start='2027-02-04';
 assert.match(S.validate(p,banks).join(' '),/overlap/);assert.throws(()=>eligible(p,'TEST-A','2027-02-04'));
 p.groups[0].weeks=structuredClone(weeks);p.groups[0].weeks[1].week=1;
 assert.match(S.validate(p,banks).join(' '),/duplicate/);
 p.groups[0].weeks=structuredClone(weeks);p.groups[0].weeks[1].week=3;p.groups[0].weeks[0].week=4;
 assert.match(S.validate(p,banks).join(' '),/date order/);
});
test('stale bank versions, unknown topics, duplicate rows, unsupported groups or schema fail closed',()=>{
 const r=row(nature,'2027-02-01'),p=plan(group('TEST-A',[r]));
 p.groups[0].releases[0].bankVersion='old';assert.match(S.validate(p,banks).join(' '),/stale/);
 p.groups[0].releases[0]={...r,topicId:'unknown'};assert.match(S.validate(p,banks).join(' '),/unknown/);
 p.groups[0].releases=[r,r];assert.match(S.validate(p,banks).join(' '),/duplicate release/);
 p.groups[0].releases=[{...r,bankId:'unknown'}];assert.match(S.validate(p,banks).join(' '),/unknown/);
 p.groups[0].code='7A';assert.match(S.validate(p,banks).join(' '),/synthetic/);
 assert.throws(()=>eligible({...p,schema:99},'TEST-A','2027-02-01'),/Unsupported/);
});
test('all fine-grained tags must be released, latest release determines age; retired and untagged questions excluded',()=>{
 const q=(id,tags,extra={})=>({id,curriculum:tags.map(id=>({id,name:id})),...extra});
 const a={activityId:'a',title:'A',yearLevel:'Year 7',version:'1',mode:'practice',questions:[q('q1',['local-one','SCI-7.1.1']),q('q2',['local-one','local-two']),q('q3',['local-one'],{retired:true}),q('q4',[])]};
 const b={...a,activityId:'b',questions:[q('q1',['local-one'])]};
 const p=plan(group('TEST-A',[row('local-one','2027-02-01','scheduled',true,a),row('local-two','2027-02-08','scheduled',false,a),row('local-one','2027-02-01','scheduled',true,b)]));
 const early=eligible(p,'TEST-A','2027-02-01',[a,b]);assert.deepEqual(early.questions.map(q=>[q.bankId,q.questionId]),[['a','q1'],['b','q1']]);
 const later=eligible(p,'TEST-A','2027-02-08',[a,b]);assert.equal(later.counts.available,3);assert.equal(later.counts.continuous,2);
 const multi=later.questions.find(q=>q.questionId==='q2');assert.equal(multi.releaseDate,'2027-02-08');assert.equal(multi.releaseWeek.week,2);
 assert.equal(multi.continuous,false);assert.equal('question' in multi,false);
});
test('fixed activities are not schedulable; missing class and bad preview dates fail closed',()=>{
 const fixed={...universe,settings:{fixedQuestionSet:true}};
 assert.equal(S.catalog([fixed]).size,0);
 assert.throws(()=>eligible(plan(group('TEST-A',[row(nature,'2027-02-01')])), 'TEST-A','2027-02-01',[fixed]),/unknown/);
 assert.throws(()=>eligible(plan(group('TEST-A',[])),'TEST-B','2027-02-01'),/Unknown synthetic class/);
 assert.throws(()=>eligible(plan(group('TEST-A',[])),'TEST-A','2027-02-30'),/Invalid preview date/);
});
test('eligibility returns a pure snapshot and never mutates release schedules or banks',()=>{
 const p=plan(group('TEST-A',[row(nature,'2027-02-01')]));
 const before=JSON.stringify(p),bankBefore=JSON.stringify(banks);
 const first=eligible(p,'TEST-A','2027-02-01');p.groups[0].releases[0].status='held';
 assert.ok(first.counts.available>0);assert.equal(eligible(p,'TEST-A','2027-02-01').counts.available,0);
 p.groups[0].releases[0].status='scheduled';assert.equal(JSON.stringify(p),before);assert.equal(JSON.stringify(banks),bankBefore);
});
test('scheduler page links back to workspace and does not reference receiver or real student records',()=>{
 const html=fs.readFileSync('teacher/scheduler/index.html','utf8'),ui=fs.readFileSync('teacher/scheduler/ui.js','utf8');
 assert.match(html,/href="..\/workspace\/index.html"/);
 assert.match(html,/Synthetic prototype only/);assert.match(ui,/sb3k.release-scheduler.v1/);
 assert.doesNotMatch(ui,/script\.google\.com|google\.script\.run|method:\s*['"]POST/);
});
