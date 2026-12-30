/* Offline, fictional-only durable cohort provider. No live Google Sheets or authentication. */
'use strict';
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs');
const {MemoryCohortStore,fixtureEnvelope,digest,validateRoster}=require('./model.cjs');
const copy=v=>JSON.parse(JSON.stringify(v)),fail=m=>{throw Error(m);};
const SCHEMA=`
CREATE TABLE config (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, checksum TEXT NOT NULL);
CREATE TABLE partitions (id TEXT PRIMARY KEY, year INTEGER NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, revision INTEGER NOT NULL, pending INTEGER NOT NULL, sealed INTEGER NOT NULL CHECK(sealed IN (0,1)));
CREATE INDEX partitions_year ON partitions(year);
CREATE TABLE events (session TEXT PRIMARY KEY, partition_id TEXT NOT NULL REFERENCES partitions(id), year INTEGER NOT NULL, learner TEXT NOT NULL, receipt TEXT NOT NULL, event TEXT NOT NULL);
CREATE INDEX events_year ON events(year);
CREATE TABLE receipts (session TEXT PRIMARY KEY, partition_id TEXT NOT NULL REFERENCES partitions(id), year INTEGER NOT NULL, learner TEXT NOT NULL, digest TEXT NOT NULL);
CREATE INDEX receipts_year ON receipts(year);
CREATE TABLE versions (job TEXT PRIMARY KEY, year INTEGER NOT NULL, payload TEXT NOT NULL, checksum TEXT NOT NULL);
CREATE TABLE profiles (job TEXT NOT NULL REFERENCES versions(job), learner TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('annual','closing')), payload TEXT NOT NULL, checksum TEXT NOT NULL, PRIMARY KEY(job,learner,kind)) WITHOUT ROWID;
CREATE TABLE pointers (year INTEGER PRIMARY KEY, job TEXT UNIQUE NOT NULL REFERENCES versions(job));
CREATE TABLE journal (seq INTEGER PRIMARY KEY, type TEXT NOT NULL, year INTEGER NOT NULL, job TEXT NOT NULL REFERENCES versions(job));
PRAGMA user_version=1;`;
class SqliteCohortStore{
 #db; #reading=false; #closed=false; #readOnly=false; #plan; #learners;
 static create(file,roster,partitions){
  // Check the entire approved plan before touching disk; never overwrite an existing file.
  const model=new MemoryCohortStore(roster,partitions);
  fs.closeSync(fs.openSync(file,'wx',0o600));
  const db=new DatabaseSync(file);
  try{
   db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; BEGIN IMMEDIATE;');
   db.exec(SCHEMA);
   const config={schema:1,roster:model.roster,partitions:copy(partitions)};
   db.prepare('INSERT INTO config VALUES (1,?,?)').run(JSON.stringify(config),digest(config));
   const insert=db.prepare('INSERT INTO partitions VALUES (?,?,?,?,0,0,0)');
   for(const p of partitions)insert.run(p.id,p.year,p.from,p.to);
   db.exec('COMMIT');
  }catch(e){try{db.exec('ROLLBACK')}catch{}throw e}finally{db.close();}
  return new SqliteCohortStore(file);
 }
 constructor(file,{readOnly=false}={}){
  if(!fs.statSync(file).isFile())fail('Existing cohort database required.');
  this.#db=new DatabaseSync(file,{readOnly});this.#readOnly=readOnly;
  try{
   this.#db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
   if(readOnly)this.#db.exec('PRAGMA query_only=ON;');else this.#db.exec('PRAGMA synchronous=FULL;');
   if(this.#db.prepare('PRAGMA user_version').get().user_version!==1)fail('Unsupported cohort database schema.');
   const row=this.#db.prepare('SELECT payload,checksum FROM config WHERE id=1').get(),config=JSON.parse(row?.payload||'null');
   if(!config||config.schema!==1||digest(config)!==row.checksum)fail('Invalid cohort configuration checksum.');
   const model=new MemoryCohortStore(config.roster,config.partitions);
   this.roster=model.roster;this.rosterIndex=validateRoster(this.roster);this.rosterDigest=model.rosterDigest;this.scope=model.scope;this.years=model.years;
   this.#plan=config.partitions;this.#learners=[...this.rosterIndex.byLearner.keys()].sort();
   this.#base(); // Validate persisted partition metadata before accepting queries.
  }catch(e){this.#db.close();throw e;}
 }
 close(){if(!this.#closed){this.#db.close();this.#closed=true;}}
 #transaction(write,fn){
  if(write&&this.#readOnly)fail('Read-only cohort provider.');
  if(this.#reading){if(write)fail('Write inside read snapshot.');return fn();}
  this.#db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  this.#reading=true;
  try{const result=fn();this.#db.exec('COMMIT');return result;}
  catch(e){try{this.#db.exec('ROLLBACK')}catch{}throw e;}
  finally{this.#reading=false;}
 }
 withReadSnapshot(fn){return this.#transaction(false,fn);}
 get pointers(){return new Map(this.#db.prepare('SELECT year,job FROM pointers ORDER BY year').all().map(r=>[r.year,r.job]));}
 get journal(){return this.#db.prepare('SELECT type,year,job FROM journal ORDER BY seq').all().map(r=>({...r}));}
 yearPartitions(year){
  return this.#db.prepare('SELECT id,year,start AS "from",end AS "to",revision,pending,sealed FROM partitions WHERE year=? ORDER BY id').all(year).map(r=>({...r,sealed:Boolean(r.sealed)}));
 }
 #base(){
  const m=new MemoryCohortStore(this.roster,this.#plan);
  const rows=this.#db.prepare('SELECT * FROM partitions').all();
  if(rows.length!==m.partitions.size)fail('Partition plan mismatch.');
  for(const r of rows){
   const p=m.partitions.get(r.id);
   if(!p||p.year!==r.year||p.from!==r.start||p.to!==r.end||!Number.isSafeInteger(r.revision)||r.revision<0||!Number.isSafeInteger(r.pending)||r.pending<0||r.sealed&&r.pending)fail('Invalid partition metadata.');
   Object.assign(p,{revision:r.revision,pending:r.pending,sealed:Boolean(r.sealed)});
  }
  m.pointers=this.pointers;return m;
 }
 accept(id,envelope){return this.acceptMany([{partitionId:id,envelope}])[0];}
 acceptMany(batch){
  if(!Array.isArray(batch)||!batch.length||batch.length>1000)fail('Batch must contain 1–1000 events.');
  return this.#transaction(true,()=>{
   const m=this.#base(),find=this.#db.prepare('SELECT * FROM receipts WHERE session=?'),findEvent=this.#db.prepare('SELECT * FROM events WHERE session=?');
   const eventInsert=this.#db.prepare('INSERT INTO events VALUES (?,?,?,?,?,?)'),receiptInsert=this.#db.prepare('INSERT INTO receipts VALUES (?,?,?,?,?)');
   const changed=new Set(),result=[];
   for(const {partitionId,envelope} of batch){
    const {event,receiptDigest}=envelope;
    if(fixtureEnvelope(event).receiptDigest!==receiptDigest)fail('Synthetic receipt conflict.');
    if(['schoolId','cohortId','subject'].some(k=>event[k]!==this.scope[k]))fail('Wrong cohort scope.');
    const prior=find.get(event.sessionId);
    if(prior){
     if(prior.digest!==receiptDigest)fail('Conflicting session receipt.');
     const original=findEvent.get(event.sessionId);
     if(!original||original.receipt!==prior.digest||original.partition_id!==prior.partition_id||original.learner!==prior.learner||original.year!==prior.year||digest(JSON.parse(original.event))!==receiptDigest)fail('Stored retry receipt reconciliation failed.');
     result.push({partitionId:prior.partition_id,digest:prior.digest,learnerId:prior.learner,year:prior.year,retry:true});continue;
    }
    const route=m.accept(partitionId,envelope);
    eventInsert.run(event.sessionId,partitionId,event.year,route.learnerId,receiptDigest,JSON.stringify(event));
    receiptInsert.run(event.sessionId,partitionId,event.year,route.learnerId,receiptDigest);
    changed.add(partitionId);result.push(route);
   }
   const update=this.#db.prepare('UPDATE partitions SET revision=? WHERE id=?');
   for(const id of changed)update.run(m.partitions.get(id).revision,id);
   return result;
  });
 }
 reconcile(id,pending=0){
  return this.#transaction(true,()=>{
   const m=this.#base();m.reconcile(id,pending);const p=m.partitions.get(id);
   this.#db.prepare('UPDATE partitions SET revision=?,pending=?,sealed=? WHERE id=?').run(p.revision,p.pending,Number(p.sealed),id);
  });
 }
 #metadata(job){
  const r=this.#db.prepare('SELECT year,payload,checksum FROM versions WHERE job=?').get(job);
  const v=JSON.parse(r?.payload||'null');
  if(!v||digest(v)!==r.checksum||v.job!==job||v.year!==r.year||v.rosterDigest!==this.rosterDigest||['schoolId','cohortId','subject'].some(k=>v.scope[k]!==this.scope[k]))fail('Invalid stored summary metadata.');
  return v;
 }
 #readProfile(job,learner,kind){
  const row=this.#db.prepare('SELECT payload,checksum FROM profiles WHERE job=? AND learner=? AND kind=?').get(job,learner,kind);
  if(!row)fail('Missing stored learner summary.');
  const record=JSON.parse(row.payload);
  if(digest({job,learner,kind,record})!==row.checksum)fail('Invalid learner summary checksum.');
  return record;
 }
 #version(job){
  const meta=this.#metadata(job),annual={},closing={};
  const rows=this.#db.prepare('SELECT learner,kind,payload,checksum FROM profiles WHERE job=? ORDER BY learner,kind').all(job),seen=new Set();
  if(rows.length!==this.#learners.length*2)fail('Incomplete summary version.');
  const learners=new Set(this.#learners);
  for(const r of rows){
   const record=JSON.parse(r.payload),key=r.learner+':'+r.kind;
   if(!learners.has(r.learner)||seen.has(key)||digest({job,learner:r.learner,kind:r.kind,record})!==r.checksum)fail('Corrupt summary version.');
   seen.add(key);if(record!==null)(r.kind==='annual'?annual:closing)[r.learner]=record;
  }
  const v={...meta,annual,closing},{checksum,...body}=v;
  if(digest(body)!==checksum)fail('Prepared checksum mismatch.');
  return v;
 }
 checkedVersion(job){return this.withReadSnapshot(()=>this.#version(job));}
 #loadYear(year){
  const m=this.#base();
  if(!m.years.includes(year))fail('Year outside cohort.');
  // Reconstruct only the relevant year's raw events; independent receipt index must match.
  const rows=this.#db.prepare('SELECT * FROM events WHERE year=? ORDER BY session').all(year);
  for(const r of rows){
   const e=JSON.parse(r.event),p=m.partitions.get(r.partition_id);
   if(!p||p.year!==year||e.year!==year||e.sessionId!==r.session||fixtureEnvelope(e).receiptDigest!==r.receipt)fail('Corrupt source event.');
   // Re-run the approved routing/identity rules; only use an isolated scratch model.
   const originalSeal=p.sealed,had=m.pointers.has(year),prior=m.pointers.get(year),revision=p.revision;
   p.sealed=false;m.pointers.delete(year);
   const route=m.accept(p.id,{event:e,receiptDigest:r.receipt});
   p.sealed=originalSeal;p.revision=revision;if(had)m.pointers.set(year,prior);
   if(route.learnerId!==r.learner||route.retry)fail('Invalid saved identity or route.');
  }
  const receipts=this.#db.prepare('SELECT * FROM receipts WHERE year=?').all(year);
  if(receipts.length!==rows.length)fail('Source receipt reconciliation failed.');
  for(const r of receipts){const v=m.receipts.get(r.session);if(!v||v.digest!==r.digest||v.partitionId!==r.partition_id||v.learnerId!==r.learner||v.year!==r.year)fail('Source receipt reconciliation failed.');}
  const previous=m.pointers.get(year-1);if(previous)m.versions.set(previous,this.#version(previous));
  return m;
 }
 prepare(year){
  return this.#transaction(true,()=>{
   const m=this.#loadYear(year),job=m.prepare(year),v=m.checkedVersion(job);
   if(this.#db.prepare('SELECT job FROM versions WHERE job=?').get(job)){
    if(this.#version(job).checksum!==v.checksum)fail('Conflicting prepared summary.');return job;
   }
   const {annual,closing,...meta}=v;
   this.#db.prepare('INSERT INTO versions VALUES (?,?,?,?)').run(job,year,JSON.stringify(meta),digest(meta));
   const insert=this.#db.prepare('INSERT INTO profiles VALUES (?,?,?,?,?)');
   for(const learner of this.#learners)for(const [kind,profile] of [['annual',annual],['closing',closing]]){
    const record=profile[learner]||null;insert.run(job,learner,kind,JSON.stringify(record),digest({job,learner,kind,record}));
   }
   this.#db.prepare('INSERT INTO journal(type,year,job) VALUES (?,?,?)').run('PREPARED',year,job);return job;
  });
 }
 commit(job){
  return this.#transaction(true,()=>{
   const v=this.#version(job),m=this.#loadYear(v.year);m.versions.set(job,v);
   const result=m.commit(job);
   if(!result.retry){
    this.#db.prepare('INSERT INTO pointers VALUES (?,?)').run(v.year,job);
    this.#db.prepare('INSERT INTO journal(type,year,job) VALUES (?,?,?)').run('COMMITTED',v.year,job);
   }
   return result;
  });
 }
 reopen(id){
  return this.#transaction(true,()=>{
   const m=this.#base();m.reopen(id);const p=m.partitions.get(id);
   this.#db.prepare('UPDATE partitions SET sealed=0,revision=? WHERE id=?').run(p.revision,id);
   const log=this.#db.prepare('INSERT INTO journal(type,year,job) VALUES (?,?,?)');
   for(const v of m.journal)log.run(v.type,v.year,v.job);
   this.#db.prepare('DELETE FROM pointers WHERE year>=?').run(p.year);
  });
 }
 index(){
  return this.withReadSnapshot(()=>{
   const pointers=this.pointers,counts=new Map(this.#db.prepare('SELECT partition_id,COUNT(*) AS n FROM events GROUP BY partition_id').all().map(r=>[r.partition_id,r.n]));
   return this.years.map((year,i)=>({year,yearLevel:7+i,committed:pointers.get(year)||null,partitions:this.yearPartitions(year).map(p=>({id:p.id,rows:counts.get(p.id)||0,sealed:p.sealed,pending:p.pending})),previousYear:i?year-1:null,previousClosing:pointers.get(year-1)||null,nextYear:i<5?year+1:null}));
  });
 }
 query(access,year,learner,{cumulative=false}={}){
  return this.withReadSnapshot(()=>{
   if(!access||access.role!=='synthetic-reader'||['schoolId','cohortId','subject'].some(k=>access[k]!==this.scope[k])||!Array.isArray(access.years)||!Array.isArray(access.classes)||!this.years.includes(year)||!this.rosterIndex.byLearner.has(learner))fail('Unauthorised synthetic query.');
   const required=cumulative?this.years.filter(y=>y<=year):[year];
   if(required.some(y=>!access.years.includes(y))||(this.rosterIndex.byLearner.get(learner)||[]).some(e=>required.includes(e.year)&&!access.classes.includes(e.classCode)))fail('Unauthorised historical scope.');
   const pointers=this.pointers,job=pointers.get(year);if(!job)fail('Year is not committed.');
   const meta=this.#metadata(job);
   if(meta.year!==year||meta.prior!==(pointers.get(year-1)||null))fail('Invalid summary lineage.');
   const record=this.#readProfile(job,learner,cumulative?'closing':'annual');
   if(!record)return null;
   if(Object.keys(record.classes).some(cl=>!access.classes.includes(cl)))fail('Unauthorised historical class.');
   return {year,learnerId:learner,kind:cumulative?'cumulative':'annual',record};
  });
 }
}
module.exports={SqliteCohortStore};
