'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SchoolAccess,issuer,domain}=require('../teacher/school/access.cjs'),{RegistryStore}=require('../teacher/school/store.cjs'),{buildDemo}=require('../teacher/school/archive-demo.cjs'),{ArchiveBridge,exportSchoolYear}=require('../teacher/school/archive-bridge.cjs'),{SqliteCohortStore}=require('../teacher/cohort/sqlite-store.cjs'),{fixtureEnvelope}=require('../teacher/cohort/model.cjs');
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
async function setup(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-followup-archive-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const d=await buildDemo(dir,{withFollowups:true});t.after(()=>d.store.close());return d;}
async function profile(d,b=d.binding,code='10001'){const app=new SchoolAccess(d.initial,{today:d.today,archive:new ArchiveBridge([{store:d.store,binding:b}]),verify});return app.studentProfile(await app.signIn('head-science'),{classId:'Sci12L',code,scope:'subject'});}
test('actual server-issued intervention survives durable rollover and six-year authorised read',async t=>{
 const d=await setup(t),p=await profile(d),a=p.archive,year=a.years[0];
 assert.equal(year.questions,8);assert.equal(year.attempts,4);assert.equal(year.followup.sessions,1);assert.equal(year.followup.questions,3);assert.equal(year.followup.correct,3);assert.equal(year.followup.parentCorrect,0);assert.equal(year.followup.parentQuestions,2);
 assert.equal(a.cumulative.questions,128);assert.equal(a.combined.questions,148);assert.equal(a.combined.attempts,17);assert.equal(a.cumulativeFollowup.questions,3);assert.equal(a.combinedFollowup.questions,3);
 assert.ok(a.years.slice(1).every(y=>y.followup===null));assert.equal(p.followup,null);
 const section=Object.values(a.combinedFollowup.concepts)[0];assert.equal(section.name,'Cell parts');assert.equal(section.correct,3);assert.equal(a.concepts.find(c=>c.id==='cell-parts').questions,2);assert.ok(a.concepts.find(c=>c.id==='cell-parts').lag.every(g=>!g.questions));
 const q=await profile(d,d.binding,'10002');assert.equal(q.archive.cumulativeFollowup,null);assert.equal(q.archive.combinedFollowup,null);
 const job=d.store.pointers.get(2031),v=d.store.checkedVersion(job);assert.equal(v.closingTotals.followup.questions,3);assert.equal(v.closingTotals.followup.sessions,1);assert.equal(v.annualTotals.followup,undefined);
 assert.equal(v.closing['SYNTH-ARCH-A'].classes['SYNTH-SCI-2027-L'].followup.questions,3);
});
test('withheld or reopened year never leaks follow-up totals or item facts',async t=>{
 const d=await setup(t),b=structuredClone(d.binding);b.grants[0].classes=b.grants[0].classes.filter(c=>c.year!==2027);
 let r=(await profile(d,b)).archive;assert.deepEqual(r.years[0],{year:2027,level:7,status:'unavailable'});assert.equal(r.cumulativeFollowup,null);assert.equal(r.combinedFollowup,null);assert.equal(JSON.stringify(r).includes('Cell parts'),false);
 const writer=new SqliteCohortStore(d.archivePath);try{writer.reopen('SYNTH-2027-H2');r=(await profile(d)).archive;assert.equal(r.combinedFollowup,null);assert.ok(r.years.every(y=>y.status==='unavailable'));}finally{writer.close();}
});
test('closed-year export is idempotent and rejects malformed or changed completed follow-up atomically',async t=>{
 const d=await setup(t),source=new RegistryStore(d.sourcePath),writer=new SqliteCohortStore(d.archivePath);
 try{const state=source.load(),retry=exportSchoolYear(state,writer,d.binding,2027);assert.equal(retry.length,7);assert.ok(retry.every(x=>x.retry));const before=writer.index()[0].partitions.reduce((n,p)=>n+p.rows,0);
 for(const mutate of [s=>s.followups[0].submission.earned=99,s=>s.followups.push({...s.followups[0],id:'SYNTH-FOLLOWUP-DUP'}),s=>s.followups[0].parentId='SYNTH-NO-PARENT',s=>s.followups[0].date='2027-07-21',s=>s.followups[0].items[0]=s.attempts.find(a=>a.id===s.followups[0].parentId).items[0]]){
  const changed=structuredClone(state);mutate(changed);assert.throws(()=>exportSchoolYear(changed,writer,d.binding,2027),/follow-up/i);assert.equal(writer.index()[0].partitions.reduce((n,p)=>n+p.rows,0),before);
 }
 const late=structuredClone(state);late.followups=[];assert.throws(()=>exportSchoolYear(late,writer,d.binding,2027),/Conflicting session receipt/);
 const changed=structuredClone(state),f=changed.followups[0];f.submission.answers[0]=f.items[0].options.find(o=>o!==f.items[0].answer);f.submission.earned--;
 assert.throws(()=>exportSchoolYear(changed,writer,d.binding,2027),/Conflicting session receipt/);
 assert.equal(writer.index()[0].partitions.reduce((n,p)=>n+p.rows,0),before);
 }finally{source.close();writer.close();}
});
test('live authorised student summary separates follow-up evidence from regular attempts',async t=>{
 const d=await setup(t),source=new RegistryStore(d.sourcePath);try{const app=new SchoolAccess(source.load(),{today:()=> '2027-07-20',verify}),teacher=await app.signIn('teacher-SciL'),other=await app.signIn('teacher-MusLa');
 const p=app.studentProfile(teacher,{classId:'SciL',code:'10001'});assert.equal(p.totals.questions,8);assert.equal(p.followup.questions,3);assert.equal(p.followup.parentQuestions,2);
 assert.equal(app.studentProfile(other,{classId:'MusLa',code:'10001'}).followup,null);
 }finally{source.close();}
});
test('cohort envelope independently rejects nonfresh, wrong-section and nonqualifying intervention facts',async t=>{
 const d=await setup(t),source=new RegistryStore(d.sourcePath);try{const state=source.load(),f=state.followups[0],parent=state.attempts.find(a=>a.id===f.parentId),receipt=state.results.find(r=>r.id===parent.id),{factsFor}=require('../teacher/school/analytics.cjs'),{toArchiveFollowup}=require('../teacher/school/followup-archive.cjs');
 const e={schema:1,...d.store.scope,sessionId:'SYNTH-CHECK-1',year:2027,code:'90000',classCode:'SYNTH-SCI-2027-L',received:'2027-07-20T02:00:00.000Z',clock:'unknown',start:null,responses:factsFor(receipt,parent,state.banks),followup:toArchiveFollowup(f,parent,receipt,state.banks)};
 assert.ok(fixtureEnvelope(e).receiptDigest);
 for(const mutate of [x=>x.followup.responses[0]={...x.responses[0],ordinal:1},x=>x.followup.sectionId='wrong',x=>x.responses.forEach(q=>q.marksEarned=q.marksAvailable),x=>x.followup.responses[0].answered=false,x=>x.followup.responses.push(x.followup.responses[0])]){const bad=structuredClone(e);mutate(bad);assert.throws(()=>fixtureEnvelope(bad));}
 }finally{source.close();}
});
