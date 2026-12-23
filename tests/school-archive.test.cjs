'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SchoolAccess,issuer,domain}=require('../teacher/school/access.cjs'),{RegistryStore}=require('../teacher/school/store.cjs'),{buildDemo}=require('../teacher/school/archive-demo.cjs'),{ArchiveBridge,exportSchoolYear}=require('../teacher/school/archive-bridge.cjs'),{SqliteCohortStore}=require('../teacher/cohort/sqlite-store.cjs');
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
async function setup(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-archive-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const d=await buildDemo(dir);t.after(()=>d.store.close());return d;}
const appFor=(d,archive=d.archive)=>new SchoolAccess(d.initial,{today:d.today,archive,verify});
test('Year 7 server-marked receipts reconcile through Year 11 and combine once with Year 12',async t=>{
 const d=await setup(t),app=appFor(d),head=await app.signIn('head-science');
 const p=app.studentProfile(head,{classId:'Sci12L',code:'10001',scope:'subject'});
 assert.deepEqual(p.archive.years.map(y=>y.questions),[6,30,30,30,30]);assert.equal(p.archive.cumulative.questions,126);assert.equal(p.archive.combined.questions,146);assert.equal(p.archive.combined.attempts,16);assert.equal(p.archive.combined.earned,118);assert.equal(p.archive.combined.percent,80.8);assert.equal(p.totals.questions,20);
 assert.equal(p.archive.years[0].classes[0].classId,'SciL');assert.equal(p.archive.years.at(-1).classes[0].classId,'Sci11L');assert.ok(!d.store.pointers.has(2032));
 const b=app.studentProfile(head,{classId:'Sci12L',code:'10002',scope:'subject'});assert.equal(b.archive.combined.questions,141);
 assert.equal(p.archive.concepts.find(c=>c.bankId==='SYNTH-BANK-science').unknownGapQuestions,6);assert.ok(p.archive.concepts.find(c=>c.bankId==='SYNTH-BANK-science').lag.every(g=>!g.questions));
});
test('explicit archive grant required even for head; current teacher, class scope, students and admin isolated',async t=>{
 const d=await setup(t),app=appFor(d),head=await app.signIn('head-science'),teacher=await app.signIn('teacher-SciL'),admin=await app.signIn('administrator'),student=await app.signIn('student-a'),music=await app.signIn('teacher-MusLa');
 assert.equal(app.studentProfile(head,{classId:'Sci12L',code:'10001',scope:'class'}).archive,null);
 assert.equal(app.studentProfile(teacher,{classId:'Sci12L',code:'10001',scope:'subject'}).archive,null);
 for(const s of [admin,student,music])assert.throws(()=>app.studentProfile(s,{classId:'Sci12L',code:'10001',scope:'subject'}),/denied/);
 const ungranted=structuredClone(d.binding);ungranted.grants=[];const other=appFor(d,new ArchiveBridge([{store:d.store,binding:ungranted}]));
 assert.equal(other.studentProfile(await other.signIn('head-science'),{classId:'Sci12L',code:'10001',scope:'subject'}).archive,null);
 app.setTeachingGrants(admin,{accountId:'head-science',expected:1,grants:[]});assert.throws(()=>app.studentProfile(head,{classId:'Sci12L',code:'10001',scope:'subject'}),/denied/);
});
test('partial year-class grants withhold entire unavailable year and cumulative results',async t=>{
 const d=await setup(t),b=structuredClone(d.binding);b.grants[0].classes=b.grants[0].classes.filter(c=>c.year!==2029);
 const app=appFor(d,new ArchiveBridge([{store:d.store,binding:b}])),head=await app.signIn('head-science'),r=app.studentProfile(head,{classId:'Sci12L',code:'10001',scope:'subject'}).archive;
 assert.deepEqual(r.years.find(y=>y.year===2029),{year:2029,level:9,status:'unavailable'});assert.equal(r.years.find(y=>y.year===2028).questions,30);assert.equal(r.cumulative,null);assert.equal(r.combined,null);assert.deepEqual(r.concepts,[]);
});
test('mapping must be one-to-one and pinned to exact roster; no overlap in combined years',async t=>{
 const d=await setup(t),b=structuredClone(d.binding);b.learners[1].archiveId=b.learners[0].archiveId;assert.throws(()=>new ArchiveBridge([{store:d.store,binding:b}]),/Ambiguous/);
 b.learners=d.binding.learners;b.rosterDigest='bad';assert.throws(()=>new ArchiveBridge([{store:d.store,binding:b}]),/Unapproved/);
 const direct=d.archive.profile({schoolId:'SYNTH-SCHOOL',cohort:'SYNTH-2027',subject:'science',actorId:'head-science',learnerId:'SYNTH-A',asOf:'2032-02-10',live:{annual:[{year:2027},{year:2032}],totals:{attempts:2,questions:99,earned:90,available:99}}});assert.equal(direct.combined,null);
 assert.equal(d.archive.profile({schoolId:'SYNTH-SCHOOL',cohort:'SYNTH-WRONG',subject:'science',actorId:'head-science',learnerId:'SYNTH-A',asOf:'2032-02-10'}),null);
});
test('export is transactional/idempotent; refuses missing detail, conflicting receipts and wrong mapped enrolment',async t=>{
 const d=await setup(t),source=new RegistryStore(d.sourcePath),writer=new SqliteCohortStore(d.archivePath);t.after(()=>{source.close();writer.close()});
 const state=source.load(),retry=exportSchoolYear(state,writer,d.binding,2027);assert.equal(retry.length,6);assert.ok(retry.every(x=>x.retry));
 const missing=structuredClone(state);missing.attempts=[];assert.throws(()=>exportSchoolYear(missing,writer,d.binding,2027),/aggregate-only/);
 const wrong=structuredClone(state);wrong.results[0].classId='Other';assert.throws(()=>exportSchoolYear(wrong,writer,d.binding,2027),/Unmapped/);
 const conflict=structuredClone(state),r=conflict.results[0],a=conflict.attempts.find(a=>a.id===r.id);a.submission.answers[0]=a.items[0].options.find(x=>x!==a.items[0].answer);r.earned--;assert.throws(()=>exportSchoolYear(conflict,writer,d.binding,2027),/Conflicting/);
 assert.equal(writer.index()[0].partitions.reduce((n,p)=>n+p.rows,0),6);
});
test('archive corrections invalidate downstream history and prevent misleading cumulative totals',async t=>{
 const d=await setup(t),writer=new SqliteCohortStore(d.archivePath);t.after(()=>writer.close());
 writer.reopen('SYNTH-2029-H1');const app=appFor(d),head=await app.signIn('head-science'),a=app.studentProfile(head,{classId:'Sci12L',code:'10001',scope:'subject'}).archive;
 assert.deepEqual(a.years.map(y=>y.status),['verified','verified','unavailable','unavailable','unavailable']);assert.equal(a.combined,null);
});
test('read-only archive HTTP handler checks scope; cannot mutate archive demonstration',async t=>{
 const d=await setup(t),{createServer}=require('../teacher/school/server.cjs'),{Readable}=require('node:stream');
 const server=createServer(d.schoolPath,8770,{initialState:d.initial,today:d.today,archive:d.archive,readOnly:true});t.after(()=>server.emit('close'));
 const handler=server.listeners('request')[0];
 async function request(url,data,cookie=''){
  const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);Object.assign(req,{url,method:data===undefined?'GET':'POST',headers:{host:'127.0.0.1:8770',origin:'http://127.0.0.1:8770',cookie,'content-type':'application/json'}});
  const headers={};let code=0,body;const res={setHeader:(k,v)=>headers[k]=v,writeHead:(c,h)=>{code=c;Object.assign(headers,h);},end:b=>body=b};await handler(req,res);return {code,headers,body:JSON.parse(body)};
 }
 const login=async profile=>{const r=await request('/api/demo-login',{profile});assert.equal(r.code,200);return r.headers['Set-Cookie'].split(';')[0];};
 const head=await login('head-science'),teacher=await login('teacher-SciL'),admin=await login('administrator');
 assert.equal((await request('/api/teacher-workspace',undefined,head)).body.archiveDemo,true);
 const input={classId:'Sci12L',code:'10001',scope:'subject'};assert.equal((await request('/api/student-profile',input,head)).body.archive.combined.questions,146);assert.equal((await request('/api/student-profile',input,teacher)).body.archive,null);
 assert.equal((await request('/api/student-profile',input,admin)).code,403);
 assert.equal((await request('/api/classes',{id:'SYNTH-X',subject:'science',expected:1},admin)).code,403);
});
