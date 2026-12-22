'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createServer}=require('../teacher/school/server.cjs'),{RegistryStore}=require('../teacher/school/store.cjs');
const {SchoolAccess,issuer,domain}=require('../teacher/school/access.cjs');
function fixtureDir(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-registry-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return path.join(dir,'registry.sqlite');}
const appFor=store=>new SchoolAccess(store.load(),{verify:async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true}),persist:(next,prior)=>store.save(next,prior)});
test('registry transactions persist staff, new class and dated transfer across restart',async t=>{
 const file=fixtureDir(t);let store=new RegistryStore(file),app=appFor(store),admin=await app.signIn('administrator');
 app.addClass(admin,{id:'SYNTH-MusicC',subject:'music',expected:1});
 app.setTeachingGrants(admin,{accountId:'unassigned',expected:2,grants:[{role:'teacher',classId:'SYNTH-MusicC',from:'2027-01-01',to:'2027-12-31'}]});
 app.transferStudent(admin,{learnerId:'SYNTH-A',fromClass:'MusLa',toClass:'SYNTH-MusicC',effective:'2027-07-01',expected:3});
 assert.throws(()=>app.transferStudent(admin,{learnerId:'SYNTH-A',fromClass:'SciL',toClass:'MthL',effective:'2027-07-01',expected:4}),/same subject/);
 store.close();store=new RegistryStore(file);t.after(()=>store.close());app=appFor(store);admin=await app.signIn('administrator');
 const r=app.registry(admin);assert.equal(r.revision,4);assert.equal(r.audit.length,3);assert.equal(r.enrolments.find(e=>e.learnerId==='SYNTH-A'&&e.classId==='MusLa').to,'2027-06-30');assert.equal(r.enrolments.find(e=>e.learnerId==='SYNTH-A'&&e.classId==='SYNTH-MusicC').from,'2027-07-01');assert.equal(app.home(await app.signIn('unassigned')).classes[0].id,'SYNTH-MusicC');
});
test('stale writer fails without changing memory or disk',async t=>{
 const file=fixtureDir(t),s1=new RegistryStore(file),s2=new RegistryStore(file);t.after(()=>{s1.close();s2.close()});const a=appFor(s1),b=appFor(s2),x=await a.signIn('administrator'),y=await b.signIn('administrator');
 a.addClass(x,{id:'SYNTH-One',subject:'science',expected:1});assert.throws(()=>b.addClass(y,{id:'SYNTH-Two',subject:'science',expected:1}),/changed on disk/);assert.equal(b.registry(y).revision,1);assert.equal(s1.load().revision,2);assert.ok(!s1.load().classes.some(c=>c.id==='SYNTH-Two'));
});
test('loopback HTTP authorisation, cookies, origin and revision checks',async t=>{
 const server=createServer(fixtureDir(t));await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));const base='http://127.0.0.1:'+server.address().port;
 const post=(route,body,cookie='',origin=base)=>fetch(base+'/api/'+route,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
 const login=async profile=>{const r=await post('demo-login',{profile});assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);return r.headers.get('set-cookie').split(';')[0];};
 assert.equal((await fetch(base+'/api/registry')).status,401);
 assert.equal((await post('demo-login',{profile:'administrator'},'','https://external.invalid')).status,403);
 const teacher=await login('teacher-SciL'),student=await login('student-a'),admin=await login('administrator');
 for(const cookie of [teacher,student]){assert.equal((await fetch(base+'/api/registry',{headers:{cookie}})).status,403);assert.equal((await post('classes',{id:'SYNTH-X',subject:'science',expected:1},cookie)).status,403);}
 const r=await fetch(base+'/api/registry',{headers:{cookie:admin}});assert.equal(r.status,200);assert.equal((await r.json()).learners.length,2);
 assert.equal((await post('staff-active',{accountId:'teacher-SciL',active:false,expected:1},admin)).status,200);
 assert.equal((await fetch(base+'/api/home',{headers:{cookie:teacher}})).status,403);
 assert.equal((await post('classes',{id:'SYNTH-X',subject:'science',expected:1},admin)).status,400);
 assert.equal((await post('demo-login',{profile:'teacher-SciL'})).status,403);
 assert.equal((await post('logout',{},admin)).status,200);assert.equal((await fetch(base+'/api/registry',{headers:{cookie:admin}})).status,401);
 const html=await fetch(base+'/');assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(await html.text(),/Fictional sandbox/);
});
