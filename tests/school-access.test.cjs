'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {SchoolAccess,fixture,issuer,domain}=require('../teacher/school/access.cjs'),{googleVerifier}=require('../teacher/school/google-identity.cjs');
// Synthetic provider: proof token is looked up in a private fixture map, not a client assertion.
function setup(state=fixture()){
 let date='2027-02-10';const proofs=new Map(state.accounts.map(a=>['proof-'+a.id,{iss:a.issuer,sub:a.sub,hd:domain,email_verified:true,email:a.email}]));
 const app=new SchoolAccess(state,{verify:async proof=>proofs.get(proof),today:()=>date});
 return {app,login:id=>app.signIn('proof-'+id,'fixture-challenge'),date:d=>date=d,proofs};
}
const publish=(app,s,classId,subject,section='intro',date='2027-02-01',expected=0)=>app.release(s,{classId,bankId:'SYNTH-BANK-'+subject,version:'1.0',section,date,expected});
test('same code across six simultaneous subjects; distinct music and TAS',async()=>{
 const {app,login}=setup();const a=app.home(await login('student-a')),b=app.home(await login('student-b'));
 assert.equal(a.code,'10001');assert.equal(b.code,'10002');assert.deepEqual(a.classes.map(c=>c.id),['SciL','MthL','PEL','HisL','MusLa','TASLa']);assert.deepEqual(b.classes.map(c=>c.id),['SciL','MthL','PEL','HisL','MusLb','TASLb']);
});
test('reject same-subject overlapping enrolment',()=>{
 const s=fixture();s.enrolments.push({learnerId:'SYNTH-A',classId:'MusLb',from:'2027-01-01',to:'2027-12-31'});assert.throws(()=>setup(s),/Overlapping/);
});
test('different teachers share within subject; independent pacing and version checks',async()=>{
 const {app,login}=setup(),a=await login('teacher-MusLa'),b=await login('teacher-MusLb'),s=await login('student-a'),t=await login('student-b');
 assert.deepEqual(app.library(a),app.library(b));
 publish(app,a,'MusLa','music');publish(app,b,'MusLb','music','intro','2027-03-01');
 assert.equal(app.studentReleases(s,'MusLa').length,1);assert.equal(app.studentReleases(t,'MusLb').length,0);
 assert.throws(()=>app.studentReleases(s,'MusLb'),/denied/);assert.throws(()=>publish(app,a,'MusLb','music'),/denied/);
 assert.throws(()=>publish(app,a,'MusLa','science','intro','2027-02-01',1),/Invalid subject/);assert.throws(()=>publish(app,a,'MusLa','music'),/changed/);
});
test('verified stable subject identity; rejects forged session, email, wrong domain and unknown user',async()=>{
 const {app,login,proofs}=setup();await assert.rejects(app.signIn({email:'teacher-SciL@'+domain}),/denied/);
 assert.throws(()=>app.home({id:'teacher-SciL'}),/denied/);
 proofs.set('wrong',{iss:issuer,sub:'fixture-teacher-SciL',hd:'other.invalid',email_verified:true});await assert.rejects(app.signIn('wrong'),/denied/);
 proofs.set('spoof',{iss:issuer,sub:'unknown',hd:domain,email_verified:true,email:'teacher-SciL@'+domain});await assert.rejects(app.signIn('spoof'),/denied/);
 const s=await login('teacher-SciL');app.signOut(s);assert.throws(()=>app.home(s),/denied/);
});
test('need-to-know report scope, no default administrator access to results',async()=>{
 const {app,login}=setup();
 app.ingestVerified({id:'SYNTH-1',learnerId:'SYNTH-A',classId:'SciL',date:'2027-02-09',questions:3,earned:2,available:3});
 app.ingestVerified({id:'SYNTH-2',learnerId:'SYNTH-A',classId:'MusLa',date:'2027-02-09',questions:4,earned:4,available:4});
 const sci=await login('teacher-SciL'),head=await login('head-science'),admin=await login('administrator'),mus=await login('teacher-MusLa');
 assert.equal(app.report(sci,'SciL')[0].code,'10001');assert.equal(app.report(head,'SciL').length,1);assert.throws(()=>app.report(head,'MusLa'),/denied/);assert.throws(()=>app.report(admin,'SciL'),/denied/);assert.throws(()=>app.report(mus,'SciL'),/denied/);
 assert.equal(app.myHistory(await login('student-a')).length,2);assert.equal(app.myHistory(await login('student-b')).length,0);
});
test('admin can grant and revoke scoped access; active sessions checked on every call',async()=>{
 const {app,login}=setup();const admin=await login('administrator'),u=await login('unassigned'),sci=await login('teacher-SciL');
 const grant={role:'teacher',classId:'SciL',from:'2027-01-01',to:'2027-12-31'};
 assert.throws(()=>app.report(u,'SciL'),/denied/);assert.throws(()=>app.staffRegister(sci),/denied/);
 assert.throws(()=>app.setTeachingGrants(admin,{accountId:'administrator',expected:1,grants:[grant]}),/denied/);
 assert.throws(()=>app.setTeachingGrants(admin,{accountId:'unassigned',expected:1,grants:[{...grant,role:'admin'}]}),/Invalid/);
 app.setTeachingGrants(admin,{accountId:'unassigned',expected:1,grants:[grant]});assert.equal(app.report(u,'SciL').length,0);
 assert.throws(()=>app.setTeachingGrants(admin,{accountId:'unassigned',expected:1,grants:[]}),/changed/);
 app.setTeachingGrants(admin,{accountId:'unassigned',expected:2,grants:[]});assert.throws(()=>app.report(u,'SciL'),/denied/);
});
test('class transfer preserves learner and class-at-attempt; current class cannot read old class',async()=>{
 const s=fixture(),e=s.enrolments.find(e=>e.learnerId==='SYNTH-A'&&e.classId==='MusLa');e.to='2027-06-30';s.enrolments.push({...e,classId:'MusLb',from:'2027-07-01',to:'2027-12-31'});
 const {app,login,date}=setup(s),a=await login('student-a'),t1=await login('teacher-MusLa'),t2=await login('teacher-MusLb');
 const r={id:'SYNTH-FIRST',learnerId:'SYNTH-A',classId:'MusLa',date:'2027-02-09',questions:2,earned:1,available:2};
 assert.deepEqual(app.ingestVerified(r),{retry:false});assert.deepEqual(app.ingestVerified(r),{retry:true});assert.throws(()=>app.ingestVerified({...r,earned:2}),/conflict/);
 date('2027-07-20');assert.ok(app.home(a).classes.some(c=>c.id==='MusLb'));assert.throws(()=>app.studentReleases(a,'MusLa'),/denied/);
 app.ingestVerified({...r,id:'SYNTH-SECOND',classId:'MusLb',date:'2027-07-19'});
 assert.equal(app.myHistory(a).length,2);assert.equal(app.report(t1,'MusLa').length,1);assert.equal(app.report(t2,'MusLb').length,1);
});
test('official verifier adapter passes audience and rejects nonce replay, wrong domain and invalid claims',async()=>{
 const now=Date.now();const p={iss:issuer,aud:'client',hd:domain,email_verified:true,sub:'fixture-student-a',email:'a@'+domain,exp:now/1000+120,nonce:'n'};
 let payload={...p},called=0;const unused=new Set(['n']);
 const verify=googleVerifier({client:{verifyIdToken:async args=>{assert.deepEqual(args,{idToken:'token',audience:'client'});called++;return {getPayload:()=>payload};}},clientId:'client',hostedDomain:domain,consumeNonce:async n=>unused.delete(n),now:()=>now});
 assert.equal((await verify('token','n')).sub,p.sub);await assert.rejects(verify('token','n'),/failed/);
 for(const patch of [{hd:'other.invalid'},{aud:'wrong'},{email_verified:false},{exp:0},{iss:'wrong'},{nonce:'different'}]){unused.add('n');payload={...p,...patch};await assert.rejects(verify('token','n'),/failed/);assert.ok(unused.has('n'));}
 assert.equal(called,8);
});
test('expired staff grant removes access even with an existing session',async()=>{
 const {app,login,date}=setup();const s=await login('teacher-SciL');date('2028-01-01');assert.throws(()=>app.report(s,'SciL'),/denied/);
});
test('disable blocks new and existing sessions; restoring requires new login',async()=>{
 const {app,login}=setup(),admin=await login('administrator'),s=await login('teacher-SciL');
 app.setStaffActive(admin,{accountId:'teacher-SciL',expected:1,active:false});assert.throws(()=>app.home(s),/denied/);await assert.rejects(login('teacher-SciL'),/denied/);
 app.setStaffActive(admin,{accountId:'teacher-SciL',expected:2,active:true});assert.throws(()=>app.home(s),/denied/);assert.equal(app.home(await login('teacher-SciL')).classes[0].id,'SciL');
});
