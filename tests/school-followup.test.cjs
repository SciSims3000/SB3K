'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SchoolAccess,fixture,issuer,domain}=require('../teacher/school/access.cjs'),{RegistryStore}=require('../teacher/school/store.cjs'),{template,parseBank}=require('../teacher/school/bank-import.cjs');
const text=template+'\nq4\tcell-structure\tCell structure\tWhich organelle releases energy during respiration?\tMitochondrion\tNucleus\tCell wall\tRibosome\tA\t1\tstandard\tMitochondria support aerobic respiration.\nq5\tcell-structure\tCell structure\tWhich part of a plant cell supports its shape?\tCell wall\tNucleolus\tCell membrane\tCytoplasm\tA\t1\tstandard\tThe cell wall supports the cell.\nq6\tcell-structure\tCell structure\tWhere is much of a cell’s chemical activity carried out?\tCytoplasm\tCell wall\tOutside the cell\tNucleolus\tA\t1\tstandard\tMany reactions occur in the cytoplasm.';
const byId=new Map(parseBank(text).questions.map(q=>[q.id,q]));
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
function setup(store=null){let date='2027-02-10';const app=new SchoolAccess(store?store.load():fixture(),{verify,today:()=>date,persist:store?(n,p)=>store.save(n,p):()=>{}});return {app,login:id=>app.signIn(id),day:d=>date=d};}
const answers=(run,right)=>run.items.map(q=>{const answer=byId.get(JSON.parse(q.key)[2]).answer;return right?answer:q.options.find(o=>o!==answer);});
async function prepare(x){const {app,login}=x,t=await login('teacher-SciL'),s=await login('student-a'),other=await login('student-b'),bank=app.publishBank(t,{subject:'science',title:'Fictional cell follow-up bank',text}),release={classId:'SciL',bankId:bank.id,version:bank.version,section:'cell-structure',date:'2027-02-01',expected:0};app.release(t,release);return {t,s,other,bank,release};}
test('fresh question follow-up is server marked and separate from delayed review and ordinary effort',async()=>{
 const x=setup(),{app,day}=x,{t,s}=await prepare(x);
 const parent=app.startPractice(s,{classId:'SciL',scope:'all',count:2});app.submitPractice(s,{id:parent.id,answers:answers(parent,false)});
 let r=app.retrievalReport(t,{classId:'SciL'});assert.equal(r.rows[0].targets[0].immediate,null);
 const f=app.startFollowup(s,{parentId:parent.id});assert.ok(f.available);assert.equal(f.items.length,3);assert.ok(f.items.every(q=>!parent.items.some(p=>p.key===q.key)&&!Object.hasOwn(q,'answer')&&!Object.hasOwn(q,'feedback')));
 assert.deepEqual(app.startFollowup(s,{parentId:parent.id}),f);
 const a=answers(f,true),saved=app.submitFollowup(s,{id:f.id,answers:a});assert.equal(saved.earned,3);assert.equal(saved.retry,false);
 assert.equal(app.submitFollowup(s,{id:f.id,answers:a}).retry,true);
 assert.throws(()=>app.submitFollowup(s,{id:f.id,answers:answers(f,false)}),/conflict/);
 assert.equal(app.startFollowup(s,{parentId:parent.id}).available,false);
 r=app.retrievalReport(t,{classId:'SciL'});const target=r.rows[0].targets[0];assert.deepEqual(target.immediate,{date:'2027-02-10',correct:3,total:3});assert.equal(target.latestDelayed,null);assert.equal(target.due,'2027-02-17');assert.equal(r.metrics.questions,2);assert.equal(r.metrics.followupAnswers,3);assert.equal(r.metrics.attempts,1);assert.equal(r.metrics.ambiguousDays,0);assert.equal(app.myHistory(s).length,1);
 day('2027-02-17');const later=app.startPractice(s,{classId:'SciL',scope:'all',count:2});app.submitPractice(s,{id:later.id,answers:answers(later,true)});r=app.retrievalReport(t,{classId:'SciL'});assert.equal(r.metrics.successful,1);assert.equal(r.rows[0].targets[0].immediate.correct,3);assert.equal(r.rows[0].targets[0].interval,14);
});
test('follow-up scope, original completion, date, class and request payload are enforced',async()=>{
 const x=setup(),{app,day}=x,{t,s,other,release}=await prepare(x);
 const parent=app.startPractice(s,{classId:'SciL',scope:'all',count:2});assert.throws(()=>app.startFollowup(s,{parentId:parent.id}),/denied/);
 app.submitPractice(s,{id:parent.id,answers:answers(parent,false)});
 for(const actor of [other,t,{}])assert.throws(()=>app.startFollowup(actor,{parentId:parent.id}),/denied/);
 assert.throws(()=>app.startFollowup(s,{parentId:parent.id,classId:'MusLa'}),/denied/);
 const f=app.startFollowup(s,{parentId:parent.id});
 assert.throws(()=>app.submitFollowup(other,{id:f.id,answers:answers(f,true)}),/denied/);
 assert.throws(()=>app.submitFollowup(s,{id:f.id,answers:answers(f,true),earned:99}),/denied/);
 assert.throws(()=>app.submitFollowup(s,{id:f.id,answers:['x']}),/Answer every/);
 app.release(t,{...release,expected:1,status:'held'});assert.equal(app.startFollowup(s,{parentId:parent.id}).available,false);
 assert.throws(()=>app.submitFollowup(s,{id:f.id,answers:answers(f,true)}),/no longer released/);
 day('2027-02-11');assert.throws(()=>app.startFollowup(s,{parentId:parent.id}),/denied/);
});
test('no substantial gap or fresh released items yields no follow-up, not invented evidence',async()=>{
 const x=setup(),{app}=x,{t,s}=await prepare(x);
 let run=app.startPractice(s,{classId:'SciL',scope:'all',count:2});app.submitPractice(s,{id:run.id,answers:answers(run,true)});
 assert.equal(app.startFollowup(s,{parentId:run.id}).available,false);
 run=app.startPractice(s,{classId:'SciL',scope:'all',count:10});app.submitPractice(s,{id:run.id,answers:answers(run,false)});
 assert.equal(app.startFollowup(s,{parentId:run.id}).available,false);assert.equal(app.retrievalReport(t,{classId:'SciL'}).metrics.followupAnswers,0);
});
test('persisted intervention survives restart, retry and duplicated requests do not inflate effort',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-followup-')),file=path.join(dir,'registry.sqlite');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let store=new RegistryStore(file),x=setup(store),{s}=await prepare(x),parent=x.app.startPractice(s,{classId:'SciL',scope:'all',count:2});x.app.submitPractice(s,{id:parent.id,answers:answers(parent,false)});const f=x.app.startFollowup(s,{parentId:parent.id}),a=answers(f,true);x.app.submitFollowup(s,{id:f.id,answers:a});store.close();
 store=new RegistryStore(file);try{x=setup(store);s=await x.login('student-a');const teacher=await x.login('teacher-SciL');assert.equal(x.app.submitFollowup(s,{id:f.id,answers:a}).retry,true);assert.equal(x.app.retrievalReport(teacher,{classId:'SciL'}).metrics.followupAnswers,3);}finally{store.close();}
});
test('teacher projection rejects corrupt, repeated-parent or repeated-question intervention evidence',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-followup-check-')),file=path.join(dir,'registry.sqlite');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const store=new RegistryStore(file);
 try{const x=setup(store),{s}=await prepare(x),parent=x.app.startPractice(s,{classId:'SciL',scope:'all',count:2});x.app.submitPractice(s,{id:parent.id,answers:answers(parent,false)});const f=x.app.startFollowup(s,{parentId:parent.id});x.app.submitFollowup(s,{id:f.id,answers:answers(f,true)});
 const clean=store.load();for(const corrupt of [state=>state.followups[0].submission.earned=99,state=>state.followups[0].items[0]=state.attempts[0].items[0],state=>state.followups.push({...state.followups[0],id:'SYNTH-FOLLOWUP-DUP'}),state=>state.followups[0].groupKey='wrong',state=>state.followups[0].date='2027-02-11']){
  const state=JSON.parse(JSON.stringify(clean));corrupt(state);const app=new SchoolAccess(state,{verify}),teacher=await app.signIn('teacher-SciL'),r=app.retrievalReport(teacher,{classId:'SciL'});assert.equal(r.metrics.followupAnswers,0);assert.equal(r.rows[0].targets[0].immediate,null);
 }
 }finally{store.close();}
});
