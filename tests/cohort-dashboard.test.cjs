const {test}=require('node:test'),assert=require('node:assert/strict'),{demoStore,createServer}=require('../teacher/cohort/dashboard-server.cjs'),{createDashboardService}=require('../teacher/cohort/dashboard-service.cjs');
const store=demoStore(),grant={...store.scope,role:'synthetic-reader',years:store.years,classes:[...new Set(store.roster.enrolments.map(e=>e.classCode))]},service=createDashboardService(store,grant);
test('six annual views reconcile to weighted cumulative evidence and show class changes',()=>{
 const p=service.profile('90000',2032);assert.equal(p.history.length,6);assert.equal(p.cumulative.questions,480);assert.equal(p.cumulative.attempts,24);
 for(const k of ['attempts','questions','earned','available'])assert.equal(p.history.reduce((a,y)=>a+y[k],0),p.cumulative[k]);
 assert.equal(p.history[0].classes.length,2);assert.equal(p.cumulative.percent,100*p.cumulative.earned/p.cumulative.available);assert.equal(p.concepts.length,6);
 assert.equal(service.profile('90000',2027).cumulative.questions,80);
});
test('selected year with no evidence is distinct from zero accuracy and later evidence',()=>{
 const p=service.profile('90011',2029);assert.equal(p.status,'no-evidence');assert.equal(p.cumulative.percent,null);assert.equal(p.history.length,3);assert.ok(p.history.every(y=>y.status==='no-evidence'));assert.equal(p.concepts.length,0);
 assert.equal(service.profile('90011',2032).cumulative.questions,240);
});
test('queries reject unauthorised or ambiguous historical enrolments and invalid codes',()=>{
 const restricted=createDashboardService(store,{...grant,years:[2032]});assert.throws(()=>restricted.profile('90000',2032));
 const classes=grant.classes.filter(c=>c!=='SYNTH-Y7-2');assert.throws(()=>createDashboardService(store,{...grant,classes}).profile('90000',2032));
 for(const code of ['00000','90099','9000','90000<script>'])assert.throws(()=>service.profile(code,2032));
 assert.throws(()=>createDashboardService(store,{...grant,schoolId:'SYNTH-OTHER'}).catalogue());
});
test('invalidated version is unavailable rather than stale and no raw events are needed for queries',()=>{
 const s=demoStore(),svc=createDashboardService(s,grant);s.source=()=>{throw Error('raw scan forbidden')};assert.equal(svc.profile('90000',2032).cumulative.questions,480);
 s.reopen('SYNTH-2029-H1');const p=svc.profile('90000',2032);assert.equal(p.status,'unavailable');assert.equal(p.cumulative,null);assert.equal(p.history[2].status,'unavailable');
});
test('loopback read-only server serves exact assets and minimal profiles, disallows writes and cross-site access',async()=>{
 const s=createServer(store);await new Promise(r=>s.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+s.address().port;
 try{
  for(const url of ['/','/base.css','/dashboard.js','/dashboard.css']){const r=await fetch(base+url);assert.equal(r.status,200);assert.ok(r.headers.get('content-security-policy'));assert.ok((await r.text()).length>100);}
  const r=await fetch(base+'/api/profile?code=90000&year=2032'),p=await r.json();assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(p.cumulative.questions,480);assert.equal(r.status,200);assert.doesNotMatch(JSON.stringify(p),/learnerId|receiptDigest|packetDigest|responses":\[/);
  for(const url of ['/api/profile?code=90000&year=2032&role=admin','/api/profile?code=90000&code=90001&year=2032','/api/profile?code=00000&year=2032','/../model.cjs','/api/profile?code=90000&year=2032.0'])assert.equal((await fetch(base+url)).status,404,url);
  assert.equal((await fetch(base+'/api/catalogue',{method:'POST'})).status,405);
  assert.equal((await fetch(base+'/api/catalogue',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 }finally{await new Promise(r=>s.close(r));}
});
test('dashboard UI renders results, switches year and clears previous learner on an unavailable request',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),els=new Map();function el(id){if(!els.has(id))els.set(id,{value:id==='code'?'90000':'',innerHTML:'',textContent:'',hidden:true,events:{},replaceChildren(...c){this.value=c[0]?.value||''},addEventListener(k,f){this.events[k]=f}});return els.get(id);}
 const ctx=vm.createContext({document:{getElementById:el},Option:function(text,value){this.value=value;this.text=text;},fetch:async url=>{try{const u=new URL(url,'http://127.0.0.1');const v=u.pathname.includes('catalogue')?service.catalogue():service.profile(u.searchParams.get('code'),Number(u.searchParams.get('year')));return {ok:true,json:async()=>v};}catch{return {ok:false}}},URL,Intl});
 vm.runInContext(fs.readFileSync('teacher/cohort/dashboard/dashboard.js','utf8'),ctx);await new Promise(r=>setImmediate(r));
 assert.equal(el('profile').hidden,false);assert.match(el('metrics').innerHTML,/480/);assert.match(el('annual').innerHTML,/2032/);assert.match(el('classes').innerHTML,/Class 2/);assert.match(el('lag').innerHTML,/91\+ days/);
 el('year').value='2027';el('lookup').events.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.match(el('metrics').innerHTML,/80/);assert.doesNotMatch(el('annual').innerHTML,/2032/);
 el('code').value='90099';el('lookup').events.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.equal(el('profile').hidden,true);assert.match(el('status').textContent,/No authorised/);
});
test('generated dashboard UI renders recorded intervention separately, then clears it for another learner or invalidated year',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),{fixture,followupFixture}=require('../teacher/cohort/fixtures.cjs'),{fixtureEnvelope}=require('../teacher/cohort/model.cjs');
 const f=fixture({count:2}),s=f.store();s.accept('SYNTH-2027-H1',fixtureEnvelope(followupFixture(f)));
 for(const p of s.yearPartitions(2027))s.reconcile(p.id);s.commit(s.prepare(2027));
 const svc=createDashboardService(s,{...s.scope,role:'synthetic-reader',years:s.years,classes:[...new Set(s.roster.enrolments.map(e=>e.classCode))]});
 const els=new Map();function el(id){if(!els.has(id))els.set(id,{value:id==='code'?'90000':'',innerHTML:'',textContent:'',hidden:true,events:{},replaceChildren(...c){this.value=c[0]?.value||''},addEventListener(k,f){this.events[k]=f}});return els.get(id);}
 const makeRun=()=>{let success,failure;return {withSuccessHandler(fn){success=fn;return this},withFailureHandler(fn){failure=fn;return this},getCohortCatalogue(){try{success(svc.catalogue())}catch(e){failure(e)}},getCohortProfile(code,year){try{success(svc.profile(code,year))}catch(e){failure(e)}}};};
 const ctx=vm.createContext({document:{getElementById:el},Option:function(text,value){this.value=value;this.text=text;},google:{script:{get run(){return makeRun()}}},URLSearchParams,Intl});
 const html=fs.readFileSync('teacher/cohort/sheets/Dashboard.html','utf8');assert.match(html,/id="followup"/);assert.match(html,/Follow-up answers<\/th>/);
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];vm.runInContext(script,ctx);await new Promise(r=>setImmediate(r));
 assert.match(el('followup').innerHTML,/unavailable/);
 el('year').value='2027';el('lookup').events.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));
 assert.match(el('followup').innerHTML,/0 \/ 2/);assert.match(el('followup').innerHTML,/3 \/ 3/);assert.match(el('followup').innerHTML,/Cell structure/);assert.match(el('annual').innerHTML,/<td>3<\/td>/);
 assert.match(el('metrics').innerHTML,/Questions practised<\/span><strong>2/);assert.match(el('classes').innerHTML,/3 separate follow-up answers/);
 el('code').value='90001';el('lookup').events.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.match(el('followup').innerHTML,/No verified follow-up/);assert.doesNotMatch(el('followup').innerHTML,/Cell structure/);
 s.reopen('SYNTH-2027-H1');el('code').value='90000';el('lookup').events.submit({preventDefault(){}});await new Promise(r=>setImmediate(r));assert.match(el('followup').innerHTML,/unavailable/);assert.doesNotMatch(el('followup').innerHTML,/3 \/ 3/);
});
