/* Fictional-only cross-workbook provider. All operations run under one provider lock.
 * IO: locked(fn), get(book,tab,key), list(book,tab), put(book,tab,key,value).
 * The IO must durably verify each write before returning; readers use the same lock.
 */
'use strict';
const {MemoryCohortStore,fixtureEnvelope,digest,validateRoster}=require('./model.cjs');
const copy=x=>JSON.parse(JSON.stringify(x)),fail=m=>{throw Error(m)};
const eq=(a,b)=>digest(a)===digest(b);
class SheetsCohortStore{
 constructor(io){
  this.io=io;
  const c=io.get('index','Config','cohort');
  if(!c||c.schema!==1||c.checksum!==digest({roster:c.roster,partitions:c.partitions}))fail('Invalid cohort configuration.');
  const m=new MemoryCohortStore(c.roster,c.partitions);
  this.roster=m.roster;this.rosterIndex=validateRoster(this.roster);this.rosterDigest=m.rosterDigest;this.scope=m.scope;this.years=m.years;
  this.plan=c.partitions;this.learners=[...this.rosterIndex.byLearner.keys()].sort();this.depth=0;this.cachedState=null;this.manifestCache=new Map();
  this.state();
 }
 static initialise(io,roster,partitions){
  const m=new MemoryCohortStore(roster,partitions);
  return io.locked(()=>{
   const c={schema:1,roster:m.roster,partitions:copy(partitions),checksum:digest({roster:m.roster,partitions})};
   const old=io.get('index','Config','cohort');
   if(old&&!eq(old,c))fail('Existing cohort configuration differs.');
   const existingState=io.get('index','Config','state');
   if(!old&&existingState)fail('Orphan cohort state; stop for explicit recovery.');
   if(!old)io.put('index','Config','cohort',c);
   const body={revision:0,partitions:Object.fromEntries(partitions.map(p=>[p.id,{epoch:0,pending:0,sealed:false}])),pointers:{},journal:[]};
   const state=existingState;
   if(!state){if(old)fail('Existing configuration has no state; stop for explicit recovery.');io.put('index','Config','state',{...body,checksum:digest(body)});}
   return new SheetsCohortStore(io);
  });
 }
 locked(fn){if(this.depth)return fn();return this.io.locked(()=>{this.depth++;try{return fn()}finally{this.depth--;this.cachedState=null;this.manifestCache.clear()}});}
 withReadSnapshot(fn){return this.locked(fn);}
 state(){
  if(this.depth&&this.cachedState)return copy(this.cachedState);
  const s=this.io.get('index','Config','state');if(!s)fail('Missing cohort state.');
  const {checksum,...body}=s;
  if(checksum!==digest(body)||!Number.isSafeInteger(body.revision)||body.revision<0||Object.keys(body.partitions||{}).length!==this.plan.length||!Array.isArray(body.journal)||body.journal.length>1000)fail('Invalid cohort index state.');
  for(const p of this.plan){const v=body.partitions[p.id];if(!v||!Number.isSafeInteger(v.epoch)||v.epoch<0||!Number.isSafeInteger(v.pending)||v.pending<0||typeof v.sealed!=='boolean'||v.sealed&&v.pending)fail('Invalid partition index state.');}
  for(const [y,j] of Object.entries(body.pointers||{}))if(!this.years.includes(Number(y))||!(/^[a-f0-9]{64}$/).test(j)||Number(y)!==this.years[0]&&!body.pointers[Number(y)-1])fail('Invalid pointer lineage.');
  for(const [y,d] of Object.entries(body.transfers||{}))if(!this.years.includes(Number(y))||!/^[a-f0-9]{64}$/.test(d))fail('Invalid transfer anchor.');
  if(this.depth)this.cachedState=copy(body);return body;
 }
 save(s){if(s.journal.length>1000)fail('Index journal capacity reached.');s.revision++;this.io.put('index','Config','state',{...s,checksum:digest(s)});this.cachedState=copy(s);}
 get pointers(){return new Map(Object.entries(this.state().pointers).map(([y,j])=>[Number(y),j]));}
 get journal(){return copy(this.state().journal);}
 yearPartitions(year){const s=this.state();return this.plan.filter(p=>p.year===year).map(p=>({...p,...s.partitions[p.id]}));}
 routeTab(year){return 'Routes-'+year}
 rawTab(id){return 'Raw-'+id}
 versionKey(job,learner,kind){return job+':'+learner+':'+kind}
 immutable(book,tab,key,value){const old=this.io.get(book,tab,key);if(old!==null){if(!eq(old,value))fail('Immutable record conflict.');}else this.io.put(book,tab,key,value);}
 findRoute(id){let found=null;for(const y of this.years){const r=this.io.get('index',this.routeTab(y),id);if(r){if(found||r.session!==id||r.year!==y)fail('Conflicting route index.');found=r;}}return found;}
 validateRoute(r){
  const {checksum,...body}=r;
  if(checksum!==digest(body)||!['PENDING','DONE'].includes(r.status)||!this.plan.some(p=>p.id===r.partitionId&&p.year===r.year)||!/^[a-f0-9]{64}$/.test(r.digest))fail('Invalid route index record.');
  return body;
 }
 saveRoute(r){this.io.put('index',this.routeTab(r.year),r.session,{...r,checksum:digest(r)});}
 validateRaw(raw,r){
  if(!raw||raw.learnerId!==r.learnerId||raw.event.sessionId!==r.session||raw.event.year!==r.year||raw.receiptDigest!==r.digest||fixtureEnvelope(raw.event).receiptDigest!==r.digest)fail('Raw event reconciliation failed.');
  return raw;
 }
 // The index anchor is written BEFORE the manifest or receipts. A missing
 // manifest after interruption therefore cannot silently enable annual rollover.
 transferKey(year){return 'Transfer-'+year}
 readManifest(year,allowMissing=false){
  if(this.manifestCache.has(year))return this.manifestCache.get(year);
  const anchor=this.state().transfers?.[year],v=this.io.get('index','Config',this.transferKey(year));
  if(!v){if(anchor&&!allowMissing)fail('Pending transfer manifest requires recovery.');return null;}
  const {checksum,status,manifest,...extra}=v;
  if(Object.keys(extra).length||!anchor||checksum!==digest({status,manifest})||anchor!==digest(manifest)||!['PENDING','COMPLETE'].includes(status)||manifest.schema!==1||manifest.year!==year||manifest.rosterDigest!==this.rosterDigest||!eq(manifest.scope,this.scope)||!Array.isArray(manifest.entries)||manifest.entries.length>1000)fail('Invalid transfer manifest.');
  const entries=new Map();let last='';
  for(const e of manifest.entries){if(typeof e.session!=='string'||e.session<=last||!/^SYNTH-/.test(e.session)||!/^[a-f0-9]{64}$/.test(e.digest)||!this.plan.some(p=>p.year===year&&p.id===e.partitionId))fail('Invalid manifest entry.');last=e.session;entries.set(e.session,e);}
  const result={status,manifest,entries};if(this.depth)this.manifestCache.set(year,result);return result;
 }
 saveManifest(year,manifest,status){
  this.io.put('index','Config',this.transferKey(year),{status,manifest,checksum:digest({status,manifest})});this.manifestCache.delete(year);
  const v=this.readManifest(year);if(v.status!==status||!eq(v.manifest,manifest))fail('Transfer manifest write not verified.');return v;
 }
 checkManifestRoute(year,session,partitionId,receiptDigest){
  const m=this.readManifest(year);if(!m)return;
  const e=m.entries.get(session);if(!e||e.partitionId!==partitionId||e.digest!==receiptDigest)fail('Receipt outside immutable transfer manifest.');
 }
 checkTransferRows(year,m){
  const routes=new Map(),rawSeen=new Set();
  for(const {key,value:r} of this.io.list('index',this.routeTab(year))){
   this.validateRoute(r);const e=m.entries.get(key);
   if(!e||r.year!==year||r.session!==key||r.partitionId!==e.partitionId||r.digest!==e.digest||routes.has(key))fail('Transfer route reconciliation failed.');
   routes.set(key,r);
  }
  for(const p of this.plan.filter(p=>p.year===year))for(const {key,value:raw} of this.io.list(String(year),this.rawTab(p.id))){
   const r=routes.get(key);if(!r||r.partitionId!==p.id||rawSeen.has(key))fail('Unindexed transfer raw event.');
   this.validateRaw(raw,r);rawSeen.add(key);
  }
  const done=new Set();for(const [key,r] of routes)if(r.status==='DONE'){if(!rawSeen.has(key))fail('Missing raw event for completed transfer receipt.');done.add(key);}
  return done;
 }
 requireCompleteTransfer(year){
  const m=this.readManifest(year);if(!m)return;
  if(m.status!=='COMPLETE'||this.checkTransferRows(year,m).size!==m.entries.size)fail('Pending or unreconciled annual transfer.');
 }
 // Caller supplies the complete, frozen, preflighted school-year source on
 // every retry. Only manifest identities (not unsent student evidence) persist.
 transferYear(year,batch,limit=25){return this.locked(()=>{
  if(!this.years.includes(year)||!Array.isArray(batch)||batch.length>1000||!Number.isInteger(limit)||limit<1||limit>100)fail('Invalid synthetic transfer scope or limit.');
  const model=new MemoryCohortStore(this.roster,this.plan),items=new Map();
  for(const item of batch){
   const {partitionId,envelope}=item,session=envelope.event.sessionId;
   if(envelope.event.year!==year||items.has(session))fail('Duplicate or wrong-year transfer receipt.');
   model.accept(partitionId,envelope);items.set(session,item);
  }
  const entries=[...items.keys()].sort().map(session=>{const {partitionId,envelope}=items.get(session);return {session,partitionId,digest:envelope.receiptDigest};});
  const manifest={schema:1,year,scope:this.scope,rosterDigest:this.rosterDigest,entries},anchor=digest(manifest),s=this.state();
  let m=this.readManifest(year,true);
  if(s.transfers?.[year]&&s.transfers[year]!==anchor)fail('Transfer source differs from frozen manifest.');
  if(!m){
   if(s.pointers[year]||this.yearPartitions(year).some(p=>p.sealed||p.pending)||this.io.list('index',this.routeTab(year)).length||this.plan.filter(p=>p.year===year).some(p=>this.io.list(String(year),this.rawTab(p.id)).length))fail('Transfer requires an empty, unsealed year or its existing manifest.');
   for(const session of items.keys())if(this.findRoute(session))fail('Transfer receipt already routed in another year.');
   if(!s.transfers?.[year]){s.transfers={...s.transfers,[year]:anchor};this.save(s);}
   m=this.saveManifest(year,manifest,'PENDING');
  }
  let done=this.checkTransferRows(year,m);
  if(m.status==='COMPLETE'&&done.size!==entries.length)fail('Incomplete completed transfer.');
  if(m.status==='PENDING'){
   let count=0;for(const e of entries){if(done.has(e.session))continue;if(count++>=limit)break;const item=items.get(e.session);this.accept(item.partitionId,item.envelope);}
   done=this.checkTransferRows(year,m);
   if(done.size===entries.length)m=this.saveManifest(year,manifest,'COMPLETE');
  }
  return {year,status:m.status,total:entries.length,completed:done.size,remaining:entries.length-done.size,manifestDigest:anchor};
 });}
 finishRoute(r){
  this.validateRoute(r);this.checkManifestRoute(r.year,r.session,r.partitionId,r.digest);
  const p=this.plan.find(p=>p.id===r.partitionId),book=String(r.year);
  if(r.status==='DONE'){this.validateRaw(this.io.get(book,this.rawTab(p.id),r.session),r);return {...this.routeResult(r),retry:true};}
  const env=r.envelope;
  if(!env||env.receiptDigest!==r.digest||fixtureEnvelope(env.event).receiptDigest!==r.digest)fail('Invalid pending envelope.');
  const raw={event:env.event,receiptDigest:r.digest,learnerId:r.learnerId};
  this.immutable(book,this.rawTab(p.id),r.session,raw);
  this.validateRaw(this.io.get(book,this.rawTab(p.id),r.session),r);
  const {checksum,envelope,...done}=r;done.status='DONE';this.saveRoute(done);
  return {...this.routeResult(done),retry:false};
 }
 routeResult(r){return {partitionId:r.partitionId,digest:r.digest,learnerId:r.learnerId,year:r.year};}
 accept(partitionId,envelope){return this.locked(()=>{
  const e=envelope.event;
  if(fixtureEnvelope(e).receiptDigest!==envelope.receiptDigest)fail('Synthetic receipt conflict.');
  if(['schoolId','cohortId','subject'].some(k=>e[k]!==this.scope[k]))fail('Wrong cohort scope.');
  this.checkManifestRoute(e.year,e.sessionId,partitionId,envelope.receiptDigest);
  const old=this.findRoute(e.sessionId);
  if(old){this.validateRoute(old);if(old.digest!==envelope.receiptDigest)fail('Conflicting session receipt.');const result=this.finishRoute(old);return {...result,retry:true};}
  const s=this.state(),m=new MemoryCohortStore(this.roster,this.plan);
  for(const p of m.partitions.values())p.sealed=s.partitions[p.id].sealed;
  m.pointers=new Map(Object.entries(s.pointers).map(([y,j])=>[Number(y),j]));
  const route=m.accept(partitionId,envelope),body={...route,session:e.sessionId,status:'PENDING',envelope};
  delete body.retry;this.saveRoute(body);
  const saved=this.io.get('index',this.routeTab(e.year),e.sessionId);
  return this.finishRoute(saved);
 });}
 recover(year,limit=50){return this.locked(()=>{
  if(!this.years.includes(year)||!Number.isInteger(limit)||limit<1||limit>100)fail('Invalid recovery scope.');
  const routes=this.io.list('index',this.routeTab(year));let recovered=0,pending=0;
  for(const r of routes){this.validateRoute(r.value);if(r.key!==r.value.session||r.value.year!==year)fail('Route key mismatch.');
   if(r.value.status==='PENDING'){if(recovered<limit){this.finishRoute(r.value);recovered++;}else pending++;}}
  return {recovered,pending};
 });}
 reconcile(id,pending=0){return this.locked(()=>{
  const p=this.plan.find(p=>p.id===id),s=this.state();
  if(!p||s.pointers[p.year]||!Number.isSafeInteger(pending)||pending<0)fail('Invalid reconciliation.');
  this.requireCompleteTransfer(p.year);
  const routes=this.io.list('index',this.routeTab(p.year));
  if(routes.some(r=>{this.validateRoute(r.value);return r.value.partitionId===id&&r.value.status==='PENDING'}))fail('Pending durable routes require recovery.');
  const v=s.partitions[id];if(v.pending!==pending||v.sealed!==(pending===0)){v.pending=pending;v.sealed=pending===0;v.epoch++;this.save(s);}
 });}
 metadata(year,job){const v=this.io.get(String(year),'Versions',job);if(!v||v.year!==year||v.job!==job||v.rosterDigest!==this.rosterDigest||['schoolId','cohortId','subject'].some(k=>v.scope[k]!==this.scope[k]))fail('Missing or invalid version.');const {metaChecksum,...body}=v;if(metaChecksum!==digest(body))fail('Version metadata checksum mismatch.');return body;}
 readProfile(year,job,learner,kind){
  const v=this.io.get(String(year),'Profiles',this.versionKey(job,learner,kind));
  if(!v||v.checksum!==digest({job,learner,kind,record:v.record}))fail('Missing or invalid learner summary.');
  return v.record;
 }
 version(year,job){
  const meta=this.metadata(year,job),annual={},closing={};
  const rows=new Map(this.io.list(String(year),'Profiles').filter(r=>r.key.startsWith(job+':')).map(r=>[r.key,r.value]));
  if(rows.size!==this.learners.length*2)fail('Incomplete summary version.');
  for(const learner of this.learners)for(const [kind,records] of [['annual',annual],['closing',closing]]){const v=rows.get(this.versionKey(job,learner,kind));if(!v||v.checksum!==digest({job,learner,kind,record:v.record}))fail('Invalid summary row.');if(v.record!==null)records[learner]=v.record;}
  const v={...meta,annual,closing},{checksum,...body}=v;if(checksum!==digest(body))fail('Version checksum mismatch.');return v;
 }
 sourceModel(year,s){
  if(!this.years.includes(year))fail('Invalid year.');
  this.requireCompleteTransfer(year);
  const m=new MemoryCohortStore(this.roster,this.plan);
  const routes=this.io.list('index',this.routeTab(year)),index=new Map();
  for(const {key,value:r} of routes){this.validateRoute(r);if(r.session!==key||r.year!==year||r.status!=='DONE'||index.has(key))fail('Unreconciled route index.');index.set(key,r);}
  for(const p of m.yearPartitions(year)){
   const state=s.partitions[p.id];if(!state.sealed||state.pending)fail('Unreconciled or missing partition.');
   const rows=this.io.list(String(year),this.rawTab(p.id));
   for(const {key,value:r} of rows){const route=index.get(key);if(!route||route.partitionId!==p.id)fail('Unindexed raw event.');
    this.validateRaw(r,route);const actual=m.accept(p.id,{event:r.event,receiptDigest:r.receiptDigest});
    if(actual.learnerId!==route.learnerId||actual.retry)fail('Raw event route mismatch.');index.delete(key);}
   p.revision=rows.length+state.epoch;p.pending=state.pending;p.sealed=state.sealed;
  }
  if(index.size)fail('Missing raw event for durable route.');
  m.pointers=new Map(Object.entries(s.pointers).map(([y,j])=>[Number(y),j]));
  const prev=s.pointers[year-1];if(prev)m.versions.set(prev,this.version(year-1,prev));
  return m;
 }
 prepare(year){return this.locked(()=>{
  const s=this.state(),m=this.sourceModel(year,s),job=m.prepare(year),v=m.checkedVersion(job),{annual,closing,...meta}=v;
  const rows=[];
  for(const learner of this.learners)for(const [kind,records] of [['annual',annual],['closing',closing]]){
   const record=records[learner]||null;rows.push({key:this.versionKey(job,learner,kind),value:{record,checksum:digest({job,learner,kind,record})}});
  }
  if(this.io.putImmutableMany)this.io.putImmutableMany(String(year),'Profiles',rows);
  else for(const row of rows)this.immutable(String(year),'Profiles',row.key,row.value);
  this.immutable(String(year),'Versions',job,{...meta,metaChecksum:digest(meta)});
  if(this.version(year,job).checksum!==v.checksum)fail('Incomplete prepared version.');
  return job;
 });}
 commit(job,year){return this.locked(()=>{
  if(!this.years.includes(year))fail('Explicit year required.');
  const s=this.state(),v=this.version(year,job),m=this.sourceModel(year,s);m.versions.set(job,v);
  const result=m.commit(job);
  if(!result.retry){s.pointers[year]=job;s.journal.push({type:'COMMITTED',year,job});this.save(s);}
  return result;
 });}
 reopen(id){return this.locked(()=>{
  const p=this.plan.find(p=>p.id===id),s=this.state();if(!p||!s.pointers[p.year])fail('Only a committed year may be reopened.');
  if(this.readManifest(p.year))fail('Frozen transfer year requires explicit correction workflow.');
  const state=s.partitions[id];state.sealed=false;state.epoch++;
  for(const year of this.years.filter(y=>y>=p.year))if(s.pointers[year]){s.journal.push({type:'INVALIDATED',year,job:s.pointers[year]});delete s.pointers[year];}
  this.save(s);
 });}
 query(access,year,learner,{cumulative=false}={}){return this.locked(()=>{
  if(!access||access.role!=='synthetic-reader'||['schoolId','cohortId','subject'].some(k=>access[k]!==this.scope[k])||!Array.isArray(access.years)||!Array.isArray(access.classes)||!this.rosterIndex.byLearner.has(learner)||!this.years.includes(year))fail('Unauthorised synthetic query.');
  const required=cumulative?this.years.filter(y=>y<=year):[year];
  if(required.some(y=>!access.years.includes(y))||(this.rosterIndex.byLearner.get(learner)||[]).some(e=>required.includes(e.year)&&!access.classes.includes(e.classCode)))fail('Unauthorised historical scope.');
  const s=this.state(),job=s.pointers[year];if(!job)fail('Year not committed.');
  const meta=this.metadata(year,job);if(meta.prior!==(s.pointers[year-1]||null))fail('Invalid summary lineage.');
  const record=this.readProfile(year,job,learner,cumulative?'closing':'annual');
  if(!record)return null;if(Object.keys(record.classes).some(cl=>!access.classes.includes(cl)))fail('Unauthorised historical class.');
  return {year,learnerId:learner,kind:cumulative?'cumulative':'annual',record};
 });}
}
module.exports={SheetsCohortStore};
