'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SchoolAccess,fixture,issuer,domain}=require('../teacher/school/access.cjs'),{RegistryStore}=require('../teacher/school/store.cjs'),{template}=require('../teacher/school/bank-import.cjs');
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
function setup(){const app=new SchoolAccess(fixture(),{verify});return {app,login:id=>app.signIn(id)};}
const release=(classId,bankId,version,section,expected=0,extra={})=>({classId,bankId,version,section,expected,date:'2027-02-01',...extra});
test('spreadsheet publishing is shared with other subject teachers, immutable editions and scope',async()=>{
 const {app,login}=setup(),a=await login('teacher-MusLa'),b=await login('teacher-MusLb'),s=await login('teacher-SciL'),student=await login('student-a');
 const p={subject:'music',title:'Music sample',text:template};assert.equal(app.validateBank(a,p).questions,3);
 assert.throws(()=>app.publishBank(s,p),/denied/);assert.throws(()=>app.publishBank(student,p),/denied/);
 assert.throws(()=>app.publishBank(a,{...p,text:'bad'}),/headings/);
 const bank=app.publishBank(a,p);assert.ok(app.teacherWorkspace(b).banks.some(x=>x.id===bank.id));assert.ok(!app.teacherWorkspace(s).banks.some(x=>x.id===bank.id));
 assert.equal(app.copyBank(b,{bankId:bank.id,version:'1.0'}).title,'Music sample');
 assert.throws(()=>app.publishBank(b,{...p,bankId:bank.id,expectedVersion:'1.0'}),/denied/);
 app.release(a,release('MusLa',bank.id,'1.0','cell-structure'));
 const v2=app.publishBank(a,{...p,title:'Second edition',bankId:bank.id,expectedVersion:'1.0'});assert.equal(v2.version,'2.0');
 assert.equal(app.teacherWorkspace(a).classes[0].plan.rows[0].version,'1.0');
 assert.throws(()=>app.release(a,release('MusLa',bank.id,'2.0','classification',1)),/pinned/);
 app.release(a,release('MusLa',bank.id,'2.0','classification',1,{replaceBank:true}));
 assert.equal(app.teacherWorkspace(a).classes[0].plan.rows.length,1);
 assert.equal(app.copyBank(a,{bankId:bank.id,version:'1.0'}).title,'Music sample');
});
test('real scheduler preview, independent class pacing, holds and continuous inclusion',async()=>{
 const {app,login}=setup(),a=await login('teacher-MusLa'),b=await login('teacher-MusLb'),sa=await login('student-a'),sb=await login('student-b');
 const r=release('MusLa','SYNTH-BANK-music','1.0','intro');assert.equal(app.previewRelease(a,r).available,2);
 assert.equal(app.studentWorkspace(sa).classes.find(c=>c.id==='MusLa').available,0);
 app.release(a,r);app.release(b,{...r,classId:'MusLb',date:'2027-03-01'});
 assert.equal(app.studentWorkspace(sa).classes.find(c=>c.id==='MusLa').available,2);
 assert.equal(app.studentWorkspace(sb).classes.find(c=>c.id==='MusLb').available,0);
 assert.throws(()=>app.startPractice(sa,{classId:'MusLb'}),/denied/);
 assert.throws(()=>app.startPractice(sb,{classId:'MusLb'}),/No questions/);
 app.release(a,{...r,expected:1,continuous:false});assert.equal(app.studentWorkspace(sa).classes.find(c=>c.id==='MusLa').continuous,0);
 assert.throws(()=>app.startPractice(sa,{classId:'MusLa'}),/No questions/);
 const run=app.startPractice(sa,{classId:'MusLa',scope:'all'});assert.equal(run.items.length,2);
 app.release(a,{...r,expected:2,status:'held'});assert.equal(app.studentWorkspace(sa).classes.find(c=>c.id==='MusLa').available,0);
});
test('start snapshots hide correct answers; server marking, retries and class-specific reports',async()=>{
 const {app,login}=setup(),a=await login('teacher-SciL'),sa=await login('student-a'),sb=await login('student-b'),m=await login('teacher-MthL');
 app.release(a,release('SciL','SYNTH-BANK-science','1.0','intro'));
 const run=app.startPractice(sa,{classId:'SciL',scope:'continuous',count:10});assert.equal(run.items.length,2);assert.ok(run.items.every(q=>!Object.hasOwn(q,'answer')&&!Object.hasOwn(q,'feedback')));
 const answers=run.items.map(q=>q.question.includes('DNA')?'Nucleus':'Cell membrane');
 assert.throws(()=>app.submitPractice(sb,{id:run.id,answers}),/denied/);assert.throws(()=>app.submitPractice(sa,{id:run.id,answers:['wrong','wrong']}),/listed option/);
 const f=app.submitPractice(sa,{id:run.id,answers});assert.equal(f.earned,2);assert.equal(f.available,2);assert.equal(app.submitPractice(sa,{id:run.id,answers}).retry,true);
 const conflict=run.items.map((q,i)=>q.options.find(o=>o!==answers[i]));assert.throws(()=>app.submitPractice(sa,{id:run.id,answers:conflict}),/conflict/);
 assert.equal(app.teacherWorkspace(a).classes[0].report.length,1);assert.equal(app.teacherWorkspace(a).classes[0].report[0].code,'10001');assert.equal(app.teacherWorkspace(m).classes[0].report.length,0);assert.equal(app.studentWorkspace(sa).history.length,1);assert.equal(app.studentWorkspace(sb).history.length,0);
});
test('bank and practice receipt persist after restart, duplicate submit remains idempotent',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-workspace-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'data.sqlite');let store=new RegistryStore(file),app=new SchoolAccess(store.load(),{verify,persist:(n,p)=>store.save(n,p)});
 let teacher=await app.signIn('teacher-SciL'),student=await app.signIn('student-a');let b=app.publishBank(teacher,{subject:'science',title:'Test',text:template});app.release(teacher,release('SciL',b.id,b.version,'cell-structure'));let run=app.startPractice(student,{classId:'SciL'}),answers=run.items.map(q=>q.question.includes('DNA')?'Nucleus':'Membrane');app.submitPractice(student,{id:run.id,answers});store.close();
 store=new RegistryStore(file);t.after(()=>store.close());app=new SchoolAccess(store.load(),{verify,persist:(n,p)=>store.save(n,p)});student=await app.signIn('student-a');teacher=await app.signIn('teacher-SciL');assert.equal(app.submitPractice(student,{id:run.id,answers}).retry,true);assert.equal(app.teacherWorkspace(teacher).classes[0].report.length,1);assert.ok(app.teacherWorkspace(teacher).banks.some(x=>x.id===b.id));
});
test('in-process HTTP handler checks role, origin and student receipt isolation without opening a socket',async t=>{
 const {createServer}=require('../teacher/school/server.cjs'),{Readable}=require('node:stream');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-route-'));const server=createServer(path.join(dir,'data.sqlite'),8770);t.after(()=>{server.emit('close');fs.rmSync(dir,{recursive:true,force:true});});
 const handler=server.listeners('request')[0],origin='http://127.0.0.1:8770';
 async function request(url,data,cookie='',originHeader=origin){
  const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);Object.assign(req,{url,method:data===undefined?'GET':'POST',headers:{host:'127.0.0.1:8770',origin:originHeader,cookie,'content-type':'application/json'}});
  const headers={};let code=0,body;const res={setHeader:(k,v)=>headers[k]=v,writeHead:(c,h)=>{code=c;Object.assign(headers,h);},end:b=>body=b};
  await handler(req,res);return {code,headers,body:headers['Content-Type']?.startsWith('application/json')?JSON.parse(body):body};
 }
 const login=async profile=>{const r=await request('/api/demo-login',{profile});assert.equal(r.code,200);return r.headers['Set-Cookie'].split(';')[0];};
 const teacher=await login('teacher-SciL'),student=await login('student-a'),other=await login('student-b'),admin=await login('administrator');
 assert.equal((await request('/api/teacher-workspace',undefined,student)).code,403);
 assert.equal((await request('/api/student-workspace',undefined,teacher)).code,403);
 assert.equal((await request('/api/teacher-workspace',undefined,admin)).code,403);
 const input=release('SciL','SYNTH-BANK-science','1.0','intro');
 assert.equal((await request('/api/release-publish',input,student)).code,403);
 assert.equal((await request('/api/release-publish',input,teacher,'https://other.invalid')).code,403);
 assert.equal((await request('/api/release-publish',input,teacher)).code,200);
 const run=(await request('/api/practice-start',{classId:'SciL'},student)).body;
 assert.ok(run.items.every(q=>!Object.hasOwn(q,'answer')));
 const answers=run.items.map(q=>q.question.includes('DNA')?'Nucleus':'Cell membrane');
 assert.equal((await request('/api/practice-submit',{id:run.id,answers},other)).code,403);
 assert.equal((await request('/api/practice-submit',{id:run.id,answers},student)).body.earned,2);
 assert.equal((await request('/api/teacher-workspace',undefined,teacher)).body.classes[0].report.length,1);
 assert.equal((await request('/api/student-profile',{classId:'SciL',code:'10001'},teacher)).body.totals.questions,2);
 assert.equal((await request('/api/student-profile',{classId:'SciL',code:'10001'},student)).code,403);
 assert.equal((await request('/api/student-profile',{classId:'SciL',code:'10001'},admin)).code,403);
 const retrieval=await request('/api/retrieval-report',{classId:'SciL'},teacher);assert.equal(retrieval.code,200);assert.equal(retrieval.body.metrics.questions,2);
 assert.equal(retrieval.headers['Cache-Control'],'no-store');
 for(const cookie of [student,admin,other])assert.equal((await request('/api/retrieval-report',{classId:'SciL'},cookie)).code,403);
 assert.equal((await request('/api/retrieval-report',{classId:'SciL'})).code,401);
 assert.equal((await request('/api/retrieval-report',{classId:'MusLa'},teacher)).code,403);
 assert.equal((await request('/api/retrieval-report',{classId:'SciL'},teacher,'https://other.invalid')).code,403);
 assert.equal((await request('/workspace.js')).code,200);
});
