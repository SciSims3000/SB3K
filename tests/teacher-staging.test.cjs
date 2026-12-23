const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const A=require('../teacher/analytics.js');
const {makeDemoData}=require('../teacher/demo-fixtures.js');
const code=fs.readFileSync('teacher/apps-script/Code.gs','utf8');
const digest='ab'.repeat(32);
function makeRaw(){
 const d=makeDemoData(), id=d.submissions[0]['Session ID'];
 for(const k of ['submissions','curriculum','responses'])d[k]=d[k].filter(r=>r['Session ID']===id).map(r=>({...r,Class:'TEST','Student Name':'Synthetic Student'}));
 d.receipts=[{'Session ID':id,'Packet Digest':digest}];d.queue=[{'Session ID':id,'Packet Digest':digest,State:'DONE'}];return d;
}
function setup(d=makeRaw(),opts={}){
 const props={SB3K_TEACHER_EMAIL:'teacher@example.test',SB3K_REPORTING_SPREADSHEET_ID:'fixed-stage',SB3K_REPORTING_ENVIRONMENT:'staging',...opts.props};
 let calls=0, read=[];
 const names={'Submissions':'submissions','Curriculum Results':'curriculum','Question Responses':'responses','Submission Receipts':'receipts','Submission Queue':'queue'};
 const ctx=vm.createContext({PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},Session:{getActiveUser:()=>({getEmail:()=>opts.active??'teacher@example.test'}),getEffectiveUser:()=>({getEmail:()=>opts.effective??'teacher@example.test'})},Sheets:{Spreadsheets:{get:id=>{
 calls++;assert.equal(id,'fixed-stage');return {properties:{title:opts.title??'SB3K STAGING — synthetic only',timeZone:'Australia/Sydney'},sheets:Object.entries(names).map(([title,key])=>({properties:{title,gridProperties:{rowCount:100,columnCount:key==='queue'?40:30}}}))};
 },Values:{get:(id,range,args)=>{
 assert.equal(id,'fixed-stage');assert.equal(args.valueRenderOption,'UNFORMATTED_VALUE');
 const [,name,col]=range.match(/^'([^']+)'!A1:([A-Z]+)\d+$/),key=names[name],w=[...col].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0);
 const rows=d[key],headers=key==='queue'?['Session ID','Packet Digest','State','Received Timestamp','Private payload']:Object.keys(rows[0]||{});
 read.push({key,w});return {values:[headers.slice(0,w),...rows.map(x=>headers.slice(0,w).map(h=>x[h]??''))]};
 }}}}});
 vm.runInContext(code,ctx);
 return {run:()=>vm.runInContext('getDashboardData()',ctx),calls:()=>calls,read};
}
test('only authorised owner, matching effective user and staging configuration may open workbook',()=>{
 for(const opts of [{active:''},{active:'other@example.test'},{effective:'other@example.test'},{props:{SB3K_REPORTING_ENVIRONMENT:'production'}},{props:{SB3K_TEACHER_EMAIL:''}}]){
  const t=setup(makeRaw(),opts);assert.throws(t.run,/not authorised/);assert.equal(t.calls(),0);
 }
 const t=setup(makeRaw(),{title:'Production'});assert.throws(t.run,/synthetic staging/);
});
test('matching DONE receipt yields one report; queue payload is never read; digest not returned',()=>{
 const t=setup(),out=t.run();assert.equal(out.meta.completed,1);assert.equal(A.completed(out).accepted.length,1);assert.ok(t.read.filter(r=>r.key==='queue').every(r=>r.w===4));assert.equal(t.read[0].key,'queue');assert.ok(!JSON.stringify(out).includes(digest));
});
test('pending, legacy, duplicate, tampered digest, non-synthetic and inconsistent rows are excluded',()=>{
 for(const mutate of [d=>d.queue[0].State='PENDING',d=>d.queue[0]['Packet Digest']='cd'.repeat(32),d=>d.queue.push(d.queue[0]),d=>d.submissions[0]['Student Name']='Actual Person',d=>d.responses[0].Class='OTHER',d=>d.responses[0]['Marks Awarded']=99,d=>d.submissions.push(d.submissions[0])]){
  const d=makeRaw();mutate(d);assert.equal(setup(d).run().meta.completed,0);
 }
 const d=makeRaw();d.queue=[];assert.equal(setup(d).run().meta.legacy,1);
});
test('generated dashboard scripts parse and no demo dataset or endpoint is embedded',()=>{
 const html=fs.readFileSync('teacher/apps-script/Dashboard.html','utf8');
 for(const [,js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(js);
 assert.ok(!html.includes('makeDemoData'));assert.ok(html.includes('google.script.run'));assert.ok(html.includes('main[hidden]'));
});

test('private reporting accepts new reserved code-only staged records and strips historical synthetic names',()=>{const old=makeRaw(),legacy=setup(old).run();assert.equal(legacy.submissions[0]['Student Name'],'');const d=makeRaw();for(const k of ['submissions','responses','curriculum'])for(const r of d[k]){r['Student ID']='00001';r['Student Name']=''}const out=setup(d).run();assert.equal(out.meta.completed,1);assert.equal(out.submissions[0]['Student ID'],'00001');for(const k of ['submissions','responses','curriculum'])assert.ok(out[k].every(r=>r['Student Name']===''));});

test('optional timing and difficulty fields project without weakening legacy report validation',()=>{
 const current=setup().run();assert.equal(current.submissions[0]['Timer Mode'],'normal');
 const r=current.responses[0];assert.equal(r['Time Limit (Seconds)'],30);assert.equal(typeof r['Response Time (Milliseconds)'],'number');assert.equal(r['Question Difficulty'],'easy');
 const v=A.select(A.completed(current),{attempts:'all'});assert.ok(v.timing.timedCount>0);
 const d=makeRaw();delete d.submissions[0]['Timer Mode'];for(const row of d.responses)for(const k of ['Question Difficulty','Time Limit (Seconds)','Response Time (Milliseconds)','Timed Out?'])delete row[k];
 const legacy=setup(d).run();assert.equal(legacy.meta.completed,1);assert.ok(!('Timer Mode' in legacy.submissions[0]));assert.equal(A.select(A.completed(legacy),{attempts:'all'}).timing.timedCount,0);
});

test('private staged revision plans use the projected report and remain code-only',()=>{
 const out=setup().run(),v=A.select(A.completed(out),{attempts:'all'}),p=v.students[0].revision;
 assert.equal(p.coveredAttempts,1);assert.ok(p.concepts.length>0);assert.equal(p.invalidRows,0);
 assert.ok(p.focus.length<=3);assert.ok(p.focus.every(c=>c.limited));assert.ok(!JSON.stringify(p).includes('Synthetic Student'));
 const html=fs.readFileSync('teacher/apps-script/Dashboard.html','utf8');assert.match(html,/Suggested revision plan/);assert.match(html,/revisionPlan/);assert.match(html,/id="revision-tags" readonly/);
});

test('private intervention groups contain only eligible projected code identities and tag evidence',()=>{
 const out=setup().run(),v=A.select(A.completed(out),{attempts:'all'});
 assert.ok(v.interventions.groups.length>0);
 for(const g of v.interventions.groups){assert.equal(g.className,'TEST');assert.ok(g.members.every(m=>/^\d{5}$/.test(m.code)));assert.equal(g.assessed,1);assert.equal(g.flagged,1);}
 assert.doesNotMatch(JSON.stringify(v.interventions),/Synthetic Student|Session ID|Received Timestamp/);
 const html=fs.readFileSync('teacher/apps-script/Dashboard.html','utf8');assert.match(html,/Class intervention groups/);assert.match(html,/data-intervention/);
});

test('private progress compares only projected verified attempts and omits identifying names',()=>{
 const d=makeRaw(),id=d.submissions[0]['Session ID'],copy=id+'-followup';
 for(const k of ['submissions','curriculum','responses','receipts','queue'])for(const r of d[k].slice())d[k].push({...r,'Session ID':copy,...(k==='submissions'?{'Received Timestamp':'2026-12-22T00:00:00.000Z'}:{})});
 const out=setup(d).run(),p=A.select(A.completed(out),{attempts:'latest'}).progress;
 assert.ok(p.pairCount>0);assert.equal(p.students,1);assert.ok(p.groups.every(g=>g.className==='TEST'&&g.context==='same'&&g.unchanged===1));
 assert.doesNotMatch(JSON.stringify(p),/Synthetic Student|Session ID/);
 const html=fs.readFileSync('teacher/apps-script/Dashboard.html','utf8');assert.match(html,/Progress over time/);assert.match(html,/data-progress/);
});
