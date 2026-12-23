const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite');
const {SqliteCohortStore}=require('../teacher/cohort/sqlite-store.cjs'),{fixture}=require('../teacher/cohort/fixtures.cjs'),{fixtureEnvelope}=require('../teacher/cohort/model.cjs'),{createDashboardService}=require('../teacher/cohort/dashboard-service.cjs'),{createServer}=require('../teacher/cohort/dashboard-server.cjs');
function setup(t,count=2){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-persist-test-')),file=path.join(dir,'cohort.sqlite'),f=fixture({count}),s=SqliteCohortStore.create(file,f.roster,f.partitions);
 t.after(()=>{s.close();fs.rmSync(dir,{recursive:true,force:true})});
 return {file,f,s};
}
function env(f,i,y,date,n=1){return {partitionId:'SYNTH-'+y+'-H'+(Number(date.slice(5,7))>6?2:1),envelope:fixtureEnvelope(f.event(i,y,date,n))}}
function add(s,f,i,y,date,n){const e=env(f,i,y,date,n);return s.accept(e.partitionId,e.envelope);}
function seal(s,y){for(const p of s.yearPartitions(y))s.reconcile(p.id);}
function roll(s,y){seal(s,y);const job=s.prepare(y);s.commit(job);return job;}
function grant(s){return {...s.scope,role:'synthetic-reader',years:s.years,classes:[...new Set(s.roster.enrolments.map(e=>e.classCode))]};}
function raw(file,fn){const db=new DatabaseSync(file);try{return fn(db)}finally{db.close();}}
test('persistent six-year rollovers survive independent reopen and reconcile to memory reference',t=>{
 const {s,f,file}=setup(t,240),m=f.store();
 for(const y of s.years){
  const batch=[...Array(240).keys()].flatMap(i=>[env(f,i,y,y+'-03-03',1),env(f,i,y,y+'-11-03',2)]);
  assert.equal(s.acceptMany(batch).length,480);
  for(const x of batch)m.accept(x.partitionId,x.envelope);
  const job=roll(s,y),expected=roll(m,y);assert.equal(job,expected);assert.equal(s.checkedVersion(job).checksum,m.checkedVersion(expected).checksum);
 }
 s.close();const reader=new SqliteCohortStore(file,{readOnly:true});t.after(()=>reader.close());
 assert.equal(reader.checkedVersion(reader.pointers.get(2032)).closingTotals.questions,57600);
 const p=createDashboardService(reader,grant(reader)).profile('90000',2032);
 assert.equal(p.cumulative.questions,240);assert.equal(p.history.length,6);assert.equal(p.history[0].classes.length,2);
 assert.equal(reader.index().flatMap(y=>y.partitions).length,12);
 assert.throws(()=>reader.reopen('SYNTH-2027-H1'),/Read-only/);
 assert.equal(fs.statSync(file).mode&0o777,0o600);
 assert.throws(()=>SqliteCohortStore.create(file,f.roster,f.partitions),/EEXIST/);
});
test('durable receipt and event insertion are atomic even if later row fails',t=>{
 const {s,f,file}=setup(t),a=env(f,0,2027,'2027-02-01'),b=env(f,1,2027,'2027-02-01');
 raw(file,db=>db.exec("CREATE TRIGGER abort_receipt BEFORE INSERT ON receipts WHEN NEW.learner='SYNTH-L001' BEGIN SELECT RAISE(ABORT,'injected receipt failure'); END;"));
 assert.throws(()=>s.acceptMany([a,b]),/injected/);
 raw(file,db=>{assert.equal(db.prepare('SELECT COUNT(*) n FROM events').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) n FROM receipts').get().n,0);db.exec('DROP TRIGGER abort_receipt')});
 assert.equal(s.acceptMany([a,b]).filter(x=>!x.retry).length,2);
 assert.equal(s.accept('SYNTH-2027-H2',a.envelope).partitionId,a.partitionId);
 const changed=structuredClone(a.envelope.event);changed.responses[0].marksEarned=1-changed.responses[0].marksEarned;
 assert.throws(()=>s.accept(a.partitionId,fixtureEnvelope(changed)),/Conflicting/);
 assert.equal(s.index()[0].partitions[0].rows,2);
});
test('prepared snapshot is durable, atomic and retryable after separate process exit',t=>{
 const {s,f,file}=setup(t);add(s,f,0,2027,'2027-03-01');seal(s,2027);
 // Interrupt profile insertion; the metadata, all learner rows and PREPARED log roll back together.
 raw(file,db=>db.exec("CREATE TRIGGER abort_profile BEFORE INSERT ON profiles WHEN NEW.kind='closing' BEGIN SELECT RAISE(ABORT,'injected profile failure'); END;"));
 assert.throws(()=>s.prepare(2027),/injected/);assert.equal(s.journal.length,0);
 raw(file,db=>{assert.equal(db.prepare('SELECT COUNT(*) n FROM versions').get().n,0);db.exec('DROP TRIGGER abort_profile')});
 s.close();
 const code="const {SqliteCohortStore}=require('./teacher/cohort/sqlite-store.cjs');const s=new SqliteCohortStore(process.argv[1]);console.log(s.prepare(2027));process.exit(0)";
 const child=spawnSync(process.execPath,['-e',code,file],{cwd:path.resolve(__dirname,'..'),encoding:'utf8'});assert.equal(child.status,0,child.stderr);const job=child.stdout.trim();
 const writer=new SqliteCohortStore(file);t.after(()=>writer.close());assert.equal(writer.prepare(2027),job);
 raw(file,db=>db.exec("CREATE TRIGGER abort_publish BEFORE INSERT ON journal WHEN NEW.type='COMMITTED' BEGIN SELECT RAISE(ABORT,'injected pointer failure'); END;"));
 assert.throws(()=>writer.commit(job),/injected/);assert.equal(writer.pointers.size,0);
 raw(file,db=>db.exec('DROP TRIGGER abort_publish'));
 assert.equal(writer.commit(job).retry,false);assert.equal(writer.commit(job).retry,true);assert.equal(writer.journal.filter(j=>j.type==='COMMITTED').length,1);
});
test('concurrent process retries preserve exactly one durable route and receipt',async t=>{
 const {s,f,file}=setup(t);s.close();
 const code="const {SqliteCohortStore}=require('./teacher/cohort/sqlite-store.cjs');const {fixture}=require('./teacher/cohort/fixtures.cjs');const {fixtureEnvelope}=require('./teacher/cohort/model.cjs');const s=new SqliteCohortStore(process.argv[1]);const e=fixture({count:2}).event(0,2027,'2027-03-01',1);console.log(JSON.stringify(s.accept('SYNTH-2027-H1',fixtureEnvelope(e))));s.close()";
 const run=()=>new Promise((resolve,reject)=>{const c=spawn(process.execPath,['-e',code,file],{cwd:path.resolve(__dirname,'..')});let out='',err='';c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>err+=d);c.on('error',reject);c.on('exit',n=>n===0?resolve(JSON.parse(out)):reject(Error(err)));});
 const r=await Promise.all(Array.from({length:6},run));assert.equal(r.filter(x=>!x.retry).length,1);
 const reader=new SqliteCohortStore(file);t.after(()=>reader.close());const job=roll(reader,2027);assert.equal(reader.checkedVersion(job).annualTotals.attempts,1);
});
test('pending evidence and source corruption prevent rollover; missing profile rows do not become zero marks',t=>{
 const {s,f,file}=setup(t);add(s,f,0,2027,'2027-02-01');s.reconcile('SYNTH-2027-H1',1);s.reconcile('SYNTH-2027-H2');
 assert.throws(()=>s.prepare(2027),/Unreconciled/);seal(s,2027);
 const job=s.prepare(2027);
 raw(file,db=>db.exec("UPDATE events SET receipt='"+'f'.repeat(64)+"'"));
 assert.throws(()=>s.commit(job),/Corrupt source/);
 raw(file,db=>db.exec('UPDATE events SET receipt=(SELECT digest FROM receipts WHERE receipts.session=events.session)'));
 s.commit(job);const g=grant(s);
 raw(file,db=>db.prepare('DELETE FROM profiles WHERE job=? AND learner=? AND kind=?').run(job,'SYNTH-L000','annual'));
 assert.throws(()=>s.query(g,2027,'SYNTH-L000'),/Missing stored learner summary/);
});
test('reopening invalidates dependent pointers atomically, while reader snapshot sees one consistent version',t=>{
 const {s,f,file}=setup(t);add(s,f,0,2027,'2027-02-01');const a=roll(s,2027);add(s,f,0,2028,'2028-02-01');const b=roll(s,2028);
 const reader=new SqliteCohortStore(file,{readOnly:true});t.after(()=>reader.close());const service=createDashboardService(reader,grant(reader));
 reader.withReadSnapshot(()=>{assert.equal(service.profile('90000',2028).cumulative.questions,40);s.reopen('SYNTH-2027-H2');assert.equal(service.profile('90000',2028).cumulative.questions,40);});
 assert.equal(service.profile('90000',2028).status,'unavailable');
 add(s,f,0,2027,'2027-11-01',2);const aa=roll(s,2027),bb=roll(s,2028);
 assert.notEqual(a,aa);assert.notEqual(b,bb);assert.equal(service.profile('90000',2028).cumulative.questions,60);assert.equal(s.checkedVersion(b).closingTotals.questions,40);
 assert.equal(s.journal.filter(j=>j.type==='INVALIDATED').length,2);
});
test('read-only HTTP dashboard uses durable indexed summaries, not raw events, and denies scope leakage',async t=>{
 const {s,f,file}=setup(t);add(s,f,0,2027,'2027-02-01');roll(s,2027);s.close();
 // A deliberately damaged raw-record source prevents future rollover, not already published summary reads.
 raw(file,db=>db.exec('DELETE FROM events'));
 const r=new SqliteCohortStore(file,{readOnly:true});t.after(()=>r.close());
 const restricted=createDashboardService(r,{...grant(r),classes:[]});assert.throws(()=>restricted.profile('90000',2027));
 const server=createServer(r);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const res=await fetch('http://127.0.0.1:'+server.address().port+'/api/profile?code=90000&year=2027');assert.equal(res.status,200);
 const profile=await res.json();assert.equal(profile.cumulative.questions,20);assert.doesNotMatch(JSON.stringify(profile),/receiptDigest|learnerId|Session ID/);
});
