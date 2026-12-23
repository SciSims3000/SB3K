const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {SheetsCohortStore}=require('../teacher/cohort/sheets-store.cjs'),{fixture}=require('../teacher/cohort/fixtures.cjs'),{fixtureEnvelope,digest}=require('../teacher/cohort/model.cjs'),{createDashboardService}=require('../teacher/cohort/dashboard-service.cjs');
class MockIO{
 constructor(){this.data=new Map();this.reads=[];this.writes=[];this.busy=false;this.fault=null;}
 locked(fn){if(this.busy)throw Error('Lock busy');this.busy=true;try{return fn()}finally{this.busy=false}}
 table(b,t){const k=b+'/'+t;if(!this.data.has(k))this.data.set(k,new Map());return this.data.get(k)}
 get(b,t,k){this.reads.push(['get',b,t,k]);return structuredClone(this.table(b,t).get(k)??null)}
 list(b,t){this.reads.push(['list',b,t]);return [...this.table(b,t)].map(([key,value])=>({key,value:structuredClone(value)}))}
 put(b,t,k,v){
  assert.equal(this.busy,true);const fault=this.fault?.(b,t,k,v);
  if(fault==='before'){this.fault=null;throw Error('Interrupted before write')}
  this.table(b,t).set(k,structuredClone(v));this.writes.push([b,t,k]);
  if(fault==='after'){this.fault=null;throw Error('Interrupted after write')}
 }
}
function setup(count=2){const f=fixture({count}),io=new MockIO(),s=SheetsCohortStore.initialise(io,f.roster,f.partitions);return {f,io,s};}
function add(s,f,i,y,md,n=1){return s.accept('SYNTH-'+y+'-H'+(Number(md.slice(0,2))>6?2:1),fixtureEnvelope(f.event(i,y,y+'-'+md,n)));}
function roll(s,y){for(const p of s.yearPartitions(y))s.reconcile(p.id);const job=s.prepare(y);s.commit(job,y);return job;}
function grant(s){return {...s.scope,role:'synthetic-reader',years:s.years,classes:[...new Set(s.roster.enrolments.map(e=>e.classCode))]};}
test('six logical annual workbooks match the memory reference, with bounded dashboard reads',()=>{
 const {f,io,s}=setup(12),m=f.store();
 for(const y of s.years){for(let i=0;i<12;i++)for(const [n,md] of ['03-01','08-01'].entries()){add(s,f,i,y,md,n);add(m,f,i,y,md,n);}
  const job=roll(s,y);for(const p of m.yearPartitions(y))m.reconcile(p.id);const expected=m.prepare(y);m.commit(expected);assert.equal(job,expected);assert.equal(s.version(y,job).checksum,m.checkedVersion(expected).checksum);}
 const reopened=new SheetsCohortStore(io),service=createDashboardService(reopened,grant(reopened));io.reads=[];
 const p=service.profile('90000',2032);assert.equal(p.cumulative.questions,240);assert.equal(p.history.length,6);assert.equal(p.history[0].classes.length,2);assert.equal(p.cumulative.attempts,12);
 assert.equal(io.reads.filter(r=>r[2]==='Profiles').length,7);assert.ok(io.reads.every(r=>r[0]==='get'&&!r[2].startsWith('Raw-')&&!r[2].startsWith('Routes-')));
 assert.equal(new Set(io.writes.map(r=>r[0])).size,7);
});
for(const [label,select] of [['route reservation',(_b,t,_k,v)=>t.startsWith('Routes-')&&v.status==='PENDING'],['raw event',(_b,t)=>t.startsWith('Raw-')],['receipt completion',(_b,t,_k,v)=>t.startsWith('Routes-')&&v.status==='DONE']])for(const timing of ['before','after'])test(label+' '+timing+' interruption recovers exactly once',()=>{
 const {f,io,s}=setup(),e=fixtureEnvelope(f.event(0,2027,'2027-02-01',1));
 io.fault=(...a)=>select(...a)?timing:null;
 assert.throws(()=>s.accept('SYNTH-2027-H1',e),/Interrupted/);
 const r=new SheetsCohortStore(io);
 const saved=r.accept('SYNTH-2027-H1',e);assert.equal(saved.partitionId,'SYNTH-2027-H1');
 assert.equal(r.accept('SYNTH-2027-H2',e).retry,true);
 assert.equal(io.list('2027','Raw-SYNTH-2027-H1').length,1);assert.equal(io.list('index','Routes-2027').length,1);
 assert.equal(r.version(2027,roll(r,2027)).annualTotals.attempts,1);
});
test('pending route blocks sealing and can recover without original caller',()=>{
 const {f,io,s}=setup();io.fault=(_b,t)=>t.startsWith('Raw-')?'before':null;assert.throws(()=>add(s,f,0,2027,'02-01'),/Interrupted/);
 assert.throws(()=>s.reconcile('SYNTH-2027-H1'),/Pending/);assert.deepEqual(s.recover(2027),{recovered:1,pending:0});assert.equal(s.recover(2027).recovered,0);
 const j=roll(s,2027);assert.equal(s.version(2027,j).annualTotals.attempts,1);
});
test('partial prepared profile and lost commit acknowledgement are idempotent; pointer never appears early',()=>{
 const {f,io,s}=setup();add(s,f,0,2027,'03-01');for(const p of s.yearPartitions(2027))s.reconcile(p.id);
 io.fault=(_b,t,k)=>t==='Profiles'&&k.endsWith(':closing')?'after':null;assert.throws(()=>s.prepare(2027),/Interrupted/);assert.equal(s.pointers.size,0);
 const r=new SheetsCohortStore(io),job=r.prepare(2027);assert.equal(r.prepare(2027),job);
 io.fault=(b,t,k,v)=>b==='index'&&t==='Config'&&k==='state'&&v.pointers[2027]?'after':null;assert.throws(()=>r.commit(job,2027),/Interrupted/);
 const reopened=new SheetsCohortStore(io);assert.equal(reopened.commit(job,2027).retry,true);assert.equal(reopened.journal.filter(x=>x.type==='COMMITTED').length,1);
});
test('stale prepared versions, conflicting routes, missing raw and corrupt profiles fail closed',()=>{
 const {f,io,s}=setup();add(s,f,0,2027,'02-01');
 const original=f.event(0,2027,'2027-02-01',1);original.responses[0].marksEarned=1-original.responses[0].marksEarned;
 assert.throws(()=>s.accept('SYNTH-2027-H1',fixtureEnvelope(original)),/Conflicting/);
 for(const p of s.yearPartitions(2027))s.reconcile(p.id);const job=s.prepare(2027);
 s.reconcile('SYNTH-2027-H1',1);assert.throws(()=>s.commit(job,2027),/Unreconciled/);s.reconcile('SYNTH-2027-H1');
 assert.throws(()=>s.commit(job,2027),/Stale/);const fresh=s.prepare(2027);
 const table=io.table('2027','Raw-SYNTH-2027-H1'),[key,raw]=[...table][0];table.delete(key);assert.throws(()=>s.commit(fresh,2027),/Missing raw/);table.set(key,raw);s.commit(fresh,2027);
 io.table('2027','Profiles').delete(fresh+':SYNTH-L000:annual');assert.throws(()=>s.query(grant(s),2027,'SYNTH-L000'),/Missing/);
});
test('late data invalidates all dependent pointers in one index update and preserves old immutable version',()=>{
 const {f,io,s}=setup();add(s,f,0,2027,'02-01');const a=roll(s,2027);add(s,f,0,2028,'02-01');const b=roll(s,2028);
 const service=createDashboardService(s,grant(s));assert.equal(service.profile('90000',2028).cumulative.questions,40);
 io.fault=(book,tab,k,v)=>book==='index'&&tab==='Config'&&k==='state'&&!v.pointers[2027]?'after':null;
 assert.throws(()=>s.reopen('SYNTH-2027-H2'),/Interrupted/);const r=new SheetsCohortStore(io);assert.equal(r.pointers.size,0);assert.equal(service.profile('90000',2028).status,'unavailable');
 add(r,f,0,2027,'08-01',2);const a2=roll(r,2027),b2=roll(r,2028);assert.notEqual(a,a2);assert.notEqual(b,b2);assert.equal(service.profile('90000',2028).cumulative.questions,60);
 assert.equal(r.version(2028,b).closingTotals.questions,40);
 assert.throws(()=>createDashboardService(r,{...grant(r),years:[2028]}).profile('90000',2028));
});
test('initialisation refuses mismatched roster and missing existing index state',()=>{
 const {f,io}=setup();assert.throws(()=>SheetsCohortStore.initialise(io,fixture({count:3}).roster,f.partitions),/differs/);
 io.table('index','Config').delete('state');assert.throws(()=>SheetsCohortStore.initialise(io,f.roster,f.partitions),/explicit recovery/);
});
// Apps Script V8 VM harness, including the actual SheetsIO range operations, private web entry and generated runtime.
function gas(){
 const files={},reads=[],writes=[],props={SB3K_COHORT_OWNER:'owner@example.test',SB3K_COHORT_ENVIRONMENT:'synthetic'},years=Array.from({length:6},(_,i)=>2027+i),keys=['index',...years.map(String)],ids={};
 const session={active:'owner@example.test',effective:'owner@example.test'};let busy=false;
 class Sheet{
  constructor(name){this.name=name;this.cells=[];this.rows=1000;this.cols=26;}
  getLastRow(){return this.cells.length}getMaxRows(){return this.rows}getMaxColumns(){return this.cols}
  insertRowsAfter(n,count){this.rows+=count}insertColumnsAfter(n,count){this.cols+=count}
  getRange(r,c,n=1,w=1){const self=this;return {getValue(){return this.getValues()[0][0]},setValue(v){this.setValues([[v]])},
   getValues(){reads.push([self.name,r,c,n,w]);return Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>self.cells[r+i-1]?.[c+j-1]??''))},
   setValues(values){writes.push([self.name,r,c,n,w]);for(let i=0;i<n;i++)for(let j=0;j<w;j++){(self.cells[r+i-1]??=[])[c+j-1]=values[i][j]}},
   createTextFinder(key){return {matchEntireCell(){return this},matchCase(){return this},useRegularExpression(){return this},findAll(){return Array.from({length:n},(_,i)=>r+i).filter(row=>self.cells[row-1]?.[c-1]===key).map(row=>({getRow:()=>row}))}}}
  }}
 }
 for(const k of keys){const id='BOOKID_SYNTHETIC_'+k+'_000000000';ids[k]=id;const tabs=new Map();files[id]={getName:()=> 'SB3K SYNTHETIC COHORT '+k,getSheetByName:n=>tabs.get(n)||null,insertSheet(n){const s=new Sheet(n);tabs.set(n,s);return s},tabs};}
 props.SB3K_COHORT_BOOKS=JSON.stringify(ids);
 const ctx=vm.createContext({Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_a,s)=>[...crypto.createHash('sha256').update(s).digest()],formatDate:d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},Session:{getActiveUser:()=>({getEmail:()=>session.active}),getEffectiveUser:()=>({getEmail:()=>session.effective})},SpreadsheetApp:{openById:id=>files[id],flush(){}},LockService:{getScriptLock:()=>({tryLock(){if(busy)return false;busy=true;return true},releaseLock(){busy=false}})},HtmlService:{createHtmlOutput:s=>s,createHtmlOutputFromFile:n=>({setTitle:()=>n})}});
 for(const name of ['CohortRuntime.gs','SheetsIO.gs','Code.gs'])vm.runInContext(fs.readFileSync('teacher/cohort/sheets/'+name,'utf8'),ctx);
 return {ctx,files,props,session,reads,writes,run:s=>vm.runInContext(s,ctx)};
}
test('generated Apps Script provisions seven simulated files and reads committed student history as owner only',()=>{
 const g=gas();assert.equal(g.run('doGet()'),'Dashboard');g.run('provisionSyntheticCohort_()');g.run('seedYear7_()');g.run('seedYear8_()');g.run('seedYear9_()');g.run('seedYear10_()');g.run('seedYear11_()');g.run('seedYear12_()');
 const p=JSON.parse(JSON.stringify(g.run("getCohortProfile('90000',2032)")));assert.equal(p.cumulative.questions,240);assert.equal(p.history.length,6);assert.equal(p.history[0].classes.length,2);
 g.run('seedYear7_()');assert.equal(g.run("getCohortProfile('90000',2028).cumulative.questions"),80);
 g.session.active='other@example.test';assert.throws(()=>g.run("getCohortProfile('90000',2028)"),/No authorised/);assert.match(g.run('doGet()'),/unavailable/);
 g.session.active='owner@example.test';g.session.effective='other@example.test';assert.throws(()=>g.run('getCohortCatalogue()'),/unavailable/);
});
test('transport preserves literal JSON and leading zeros, rejects duplicate keys and oversized rows',()=>{
 const g=gas();g.run('provisionSyntheticCohort_()');
 g.run("(()=>{const c=cohortConfig_();c.io.locked(()=>c.io.put('index','Config','test',{v:'=1+1',code:'00001',s:'😀'.repeat(12000)}));})()");
 assert.equal(g.run("cohortConfig_().io.get('index','Config','test').code"),'00001');
 assert.equal(g.run("cohortConfig_().io.get('index','Config','test').s.length"),24000);
 assert.throws(()=>g.run("cohortConfig_().io.row('too-large',{s:'x'.repeat(700000)})"),/width/);
 const config=Object.values(g.files)[0].tabs.get('Config');config.cells.push([...config.cells.at(-1)]);
 assert.throws(()=>g.run("cohortConfig_().io.get('index','Config','test')"),/Duplicate/);
});
test('existing trusted mixed-report adapter imports verified fixture rows into multi-workbook provider',()=>{
 const {f,io,s}=setup(),{importMixedReports}=require('../teacher/cohort/report-adapter.cjs');
 const id='SB3K-FIXTURE-1',receipt='a'.repeat(64),received='2027-02-01T02:00:00.000Z';
 const base={'Session ID':id,'Activity ID':'mixed-bank-practice','Activity Version':'2.0',Mode:'practice','Student ID':'00012','Student Name':'',Class:'TEST','Packet Schema':'2.0','Snapshot ID':'snapshot-fixture'};
 const summary={...base,'Session Kind':'mixed-bank-practice','Timer Mode':'','Publication ID':'pub-fixture','Schedule Revision':1,'As Of Date':'2027-02-01','Content Scope':'continuous','Revision Difficulty':'any','Requested Count':1,'Selection Shortfall':0,'Questions Attempted':1,'Curriculum Outcomes':1,Score:1,'Total Marks':1,'Requested Weights':'{"current":100,"earlier":0,"previous":0,"personal":0}','Actual Allocation':'{"current":1,"earlier":0,"previous":0,"personal":0}','Questions Correct':1,'Questions Incorrect':0,Percentage:100,'Submitted Successfully':'Yes','Received Timestamp':received,'Session Started':'2027-02-01T01:58:00.000Z','Session Completed':'2027-02-01T01:59:00.000Z','Duration (Seconds)':60};
 const response={...base,'Source Bank ID':'bank-a','Source Bank Version':'1.0','Source Question ID':'q1','Question ID':'q1','Release Date':'2027-01-01','Allocation Category':'current','Question Number':1,'Question Difficulty':'standard','Time Limit (Seconds)':'','Response Time (Milliseconds)':'','Timed Out?':'','Correct?':'Yes','Selected Answer':'a','Correct Answer':'a','Marks Available':1,'Marks Awarded':1,'Curriculum IDs':'concept-a'};
 const curriculum={...base,'Curriculum ID':'concept-a','Curriculum Name':'Concept A','Marks Awarded':1,'Marks Available':1,'Questions Correct':1,'Questions Attempted':1,Percentage:100};
 const raw={mixedSubmissions:[summary],mixedResponses:[response],mixedCurriculum:[curriculum],queue:[{'Session ID':id,State:'DONE','Packet Digest':receipt,'Received Timestamp':received}],receipts:[{'Session ID':id,'Packet Digest':receipt}]};
 const mappings=f.roster.enrolments.filter(e=>e.code==='90000').map(e=>({...e,sourceClass:'TEST',sourceCode:'00012'}));
 const first=importMixedReports(raw,s,mappings);assert.equal(first.accepted,1,JSON.stringify(first));assert.equal(importMixedReports(raw,s,mappings).retries,1);
 const bad=structuredClone(raw);bad.mixedResponses[0]['Marks Awarded']=5;assert.equal(importMixedReports(bad,s,mappings).sourceRejected,1);
 roll(s,2027);const p=createDashboardService(new SheetsCohortStore(io),grant(s)).profile('90000',2027);assert.equal(p.cumulative.questions,1);assert.equal(p.cumulative.percent,100);
 assert.doesNotMatch(JSON.stringify(p),/Packet Digest|sourceReceiptDigest|00012/);
});
