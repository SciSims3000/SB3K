'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {SchoolAccess,fixture,issuer,domain}=require('../teacher/school/access.cjs'),{RegistryStore}=require('../teacher/school/store.cjs');
const {template}=require('../teacher/school/bank-import.cjs');
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
function setup(state=fixture()){let d='2027-02-10';const app=new SchoolAccess(state,{verify,today:()=>d});return {app,login:id=>app.signIn(id),date:x=>d=x};}
const release=(app,s,classId,subject,options={})=>app.release(s,{classId,bankId:'SYNTH-BANK-'+subject,version:'1.0',section:'intro',date:'2027-02-01',expected:0,...options});
function practise(app,student,classId,correct=true){
 const a=app.startPractice(student,{classId,scope:'all'}),answer=q=>q.question.includes('DNA')?'Nucleus':q.question.includes('entry')?'Cell membrane':q.question.includes('tempo')?'Speed of music':q.question.includes('dynamics')?'Loudness':q.options[0];
 return app.submitPractice(student,{id:a.id,answers:a.items.map(q=>correct?answer(q):q.options.find(o=>o!==answer(q)))});
}
test('no-evidence student is visible, accuracy remains null, other class and student denied',async()=>{
 const {app,login}=setup(),t=await login('teacher-SciL'),music=await login('teacher-MusLa'),admin=await login('administrator'),student=await login('student-a');
 assert.deepEqual(app.classRoster(t,'SciL').map(r=>r.code),['10001','10002']);
 const p=app.studentProfile(t,{classId:'SciL',code:'10002'});assert.equal(p.totals.attempts,0);assert.equal(p.totals.percent,null);assert.equal(p.annual[0].status,'no-evidence');assert.equal(p.annual.length,1);
 for(const s of [music,admin,student])assert.throws(()=>app.studentProfile(s,{classId:'SciL',code:'10001'}),/denied/);
 assert.throws(()=>app.studentProfile(music,{classId:'MusLa',code:'10002'}),/denied/);
});
test('date-only observed gaps, marks, effort, distinct practice days and version-specific concepts',async()=>{
 const {app,login,date}=setup(),t=await login('teacher-SciL'),s=await login('student-a');
 release(app,t,'SciL','science');practise(app,s,'SciL');
 date('2027-02-17');practise(app,s,'SciL',false);date('2027-03-10');practise(app,s,'SciL');date('2027-06-20');practise(app,s,'SciL');
 const p=app.studentProfile(t,{classId:'SciL',code:'10001'});assert.equal(p.totals.questions,8);assert.equal(p.totals.attempts,4);assert.equal(p.totals.activeDays,4);assert.equal(p.totals.percent,75);
 assert.equal(p.coverage.detailedAttempts,4);assert.equal(p.coverage.unknownGapQuestions,2);
 assert.equal(p.gaps.find(g=>g.band==='1–7').questions,2);assert.equal(p.gaps.find(g=>g.band==='1–7').percent,0);
 assert.equal(p.gaps.find(g=>g.band==='8–30').percent,100);assert.equal(p.gaps.find(g=>g.band==='91+').questions,2);
 assert.equal(p.gaps.find(g=>g.band==='31–90').percent,null);assert.equal(p.concepts[0].questions,8);
});
test('same-day repeats and aggregate-only intervening evidence do not create fabricated lag',async()=>{
 const {app,login,date}=setup(),t=await login('teacher-SciL'),s=await login('student-a');release(app,t,'SciL','science');practise(app,s,'SciL');
 date('2027-02-15');practise(app,s,'SciL');practise(app,s,'SciL');
 date('2027-02-17');app.ingestVerified({id:'SYNTH-UNKNOWN',learnerId:'SYNTH-A',classId:'SciL',date:'2027-02-17',questions:4,earned:2,available:4});
 date('2027-03-01');practise(app,s,'SciL');const p=app.studentProfile(t,{classId:'SciL',code:'10001'});
 assert.equal(p.totals.questions,12);assert.equal(p.coverage.aggregateOnlyAttempts,1);assert.equal(p.coverage.unknownGapQuestions,8);assert.equal(p.coverage.knownGapQuestions,0);
 assert.equal(p.totals.activeDays,4);assert.equal(p.concepts[0].questions,8);
});
test('class change history is limited to granted classes, subject head sees both, no cross-subject leakage',async()=>{
 const {app,login,date}=setup(),a=await login('teacher-MusLa'),b=await login('teacher-MusLb'),admin=await login('administrator'),s=await login('student-a'),science=await login('teacher-SciL'),head=await login('unassigned');
 app.setTeachingGrants(admin,{accountId:'unassigned',expected:1,grants:[{role:'head',subject:'music',from:'2027-01-01',to:'2027-12-31'}]});
 app.transferStudent(admin,{learnerId:'SYNTH-A',fromClass:'MusLa',toClass:'MusLb',effective:'2027-07-01',expected:2});
 release(app,a,'MusLa','music');release(app,b,'MusLb','music');release(app,science,'SciL','science');practise(app,s,'MusLa');practise(app,s,'SciL');
 date('2027-07-20');practise(app,s,'MusLb');
 const old=app.studentProfile(a,{classId:'MusLa',code:'10001',scope:'subject'}),current=app.studentProfile(b,{classId:'MusLb',code:'10001',scope:'subject'}),all=app.studentProfile(head,{classId:'MusLb',code:'10001',scope:'subject'});
 assert.equal(old.totals.attempts,1);assert.equal(current.totals.attempts,1);assert.equal(current.coverage.knownGapQuestions,0);assert.equal(all.totals.attempts,2);assert.equal(all.classes.length,2);assert.equal(all.gaps.find(g=>g.band==='91+').questions,2);
 assert.deepEqual(old.classes.map(c=>c.classId),['MusLa']);assert.deepEqual(current.classes.map(c=>c.classId),['MusLb']);assert.equal(all.subject,'music');assert.equal(app.classRoster(a,'MusLa')[0].current,false);
 app.setTeachingGrants(admin,{accountId:'unassigned',expected:3,grants:[]});assert.throws(()=>app.studentProfile(head,{classId:'MusLb',code:'10001'}),/denied/);
});
test('manual bank version updates cannot imply the same concept gap across editions',async()=>{
 const {app,login,date}=setup(),t=await login('teacher-SciL'),s=await login('student-a');
 const b=app.publishBank(t,{subject:'science',title:'Cells',text:template});const row={classId:'SciL',bankId:b.id,version:'1.0',section:'cell-structure',date:'2027-02-01',expected:0};app.release(t,row);
 let run=app.startPractice(s,{classId:'SciL',scope:'all'});app.submitPractice(s,{id:run.id,answers:run.items.map(q=>q.options[0])});
 date('2027-02-20');app.publishBank(t,{subject:'science',title:'Cells 2',text:template,bankId:b.id,expectedVersion:'1.0'});app.release(t,{...row,version:'2.0',expected:1,replaceBank:true});
 run=app.startPractice(s,{classId:'SciL',scope:'all'});app.submitPractice(s,{id:run.id,answers:run.items.map(q=>q.options[0])});
 const p=app.studentProfile(t,{classId:'SciL',code:'10001'});assert.equal(p.concepts.length,2);assert.equal(p.coverage.knownGapQuestions,0);assert.equal(p.coverage.unknownGapQuestions,4);
});
test('summary reconstructs persistent evidence after restart',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-analytics-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'db.sqlite');
 let store=new RegistryStore(file),app=new SchoolAccess(store.load(),{verify,persist:(n,p)=>store.save(n,p)}),teacher=await app.signIn('teacher-SciL'),student=await app.signIn('student-a');release(app,teacher,'SciL','science');practise(app,student,'SciL');const before=app.studentProfile(teacher,{classId:'SciL',code:'10001'});store.close();
 store=new RegistryStore(file);t.after(()=>store.close());app=new SchoolAccess(store.load(),{verify,persist:(n,p)=>store.save(n,p)});teacher=await app.signIn('teacher-SciL');assert.deepEqual(app.studentProfile(teacher,{classId:'SciL',code:'10001'}),before);
});
