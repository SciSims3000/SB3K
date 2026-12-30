/* Offline synthetic cohort journal and rollover reference model.
 * Not a live Sheets adapter, authentication service, or public API. */
'use strict';
const crypto=require('node:crypto');
const bands=['same-day','1–7','8–30','31–90','91+'];
const clone=v=>JSON.parse(JSON.stringify(v));
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const digest=v=>crypto.createHash('sha256').update(canonical(v)).digest('hex');
const fail=m=>{throw Error(m)};
const allowed=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const synthetic=v=>typeof v==='string'&&/^SYNTH-[A-Z0-9-]{1,80}$/.test(v);
const identifier=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(v);
const isoDay=v=>{if(typeof v!=='string'||!/^20\d\d-\d\d-\d\d$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;};
const instant=v=>{if(typeof v!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v))return null;const n=Date.parse(v);return Number.isFinite(n)&&new Date(n).toISOString()===v?n:null;};
const dateFmt=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'});
function localDate(ms){const p=Object.fromEntries(dateFmt.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;}
const dayNumber=d=>Date.parse(d+'T00:00:00Z')/86400000;
const lagBand=n=>n===0?bands[0]:n<=7?bands[1]:n<=30?bands[2]:n<=90?bands[3]:bands[4];
const keyOf=s=>JSON.stringify([s.schoolId,s.cohortId,s.subject]);
const inScope=(a,b)=>keyOf(a)===keyOf(b);
const totals=()=>({attempts:0,questions:0,answered:0,timeouts:0,earned:0,available:0});
const markTotals=()=>({questions:0,earned:0,available:0});
const addTotals=(a,b)=>{for(const k of Object.keys(totals()))a[k]+=b[k]||0;};
const addMarks=(a,b)=>{for(const k of Object.keys(markTotals()))a[k]+=b[k]||0;};
const conceptKey=(q,t)=>JSON.stringify([q.bankId,q.bankVersion,t.id,t.name]);
function emptyConcept(q,t){return {bankId:q.bankId,bankVersion:q.bankVersion,id:t.id,name:t.name,...markTotals(),lag:Object.fromEntries(bands.map(b=>[b,markTotals()])),lagUnknown:0,lastQualifying:null,lagBlocked:false};}
function validateRoster(r){
 if(!allowed(r,['schema','schoolId','cohortId','subject','entryYear','revision','enrolments'])||r.schema!==1||!synthetic(r.schoolId)||!synthetic(r.cohortId)||!synthetic(r.subject)||!Number.isInteger(r.entryYear)||r.entryYear<2000||r.entryYear>2094||!Number.isInteger(r.revision)||r.revision<1||!Array.isArray(r.enrolments)||!r.enrolments.length)fail('Invalid synthetic approved roster.');
 const byCode=new Map(),byLearner=new Map(),byYear=new Map();
 for(const e of r.enrolments){
  if(!allowed(e,['learnerId','code','classCode','year','from','to'])||!synthetic(e.learnerId)||typeof e.code!=='string'||!/^9[0-9]{4}$/.test(e.code)||!synthetic(e.classCode)||!Number.isInteger(e.year)||e.year<r.entryYear||e.year>r.entryYear+5||!isoDay(e.from)||!isoDay(e.to)||e.from>e.to||+e.from.slice(0,4)!==e.year||+e.to.slice(0,4)!==e.year)fail('Invalid fictional enrolment.');
  for(const [map,key] of [[byCode,e.code],[byLearner,e.learnerId],[byYear,e.year]]){if(!map.has(key))map.set(key,[]);map.get(key).push(e);}
 }
 for(const map of [byCode,byLearner])for(const g of map.values()){g.sort((a,b)=>a.from.localeCompare(b.from));for(let i=1;i<g.length;i++)if(g[i].from<=g[i-1].to)fail('Overlapping code or learner enrolment.');}
 return {byCode,byLearner,byYear};
}
function resolve(index,event,date){
 const match=(index.byCode.get(event.code)||[]).filter(e=>e.year===event.year&&e.classCode===event.classCode&&e.from<=date&&date<=e.to);
 if(match.length!==1)fail('No unique approved enrolment for this attempt.');
 return match[0].learnerId;
}
function validateEvent(e){
 if(!allowed(e,['schema','sessionId','sourceReceiptDigest','schoolId','cohortId','subject','year','code','classCode','received','clock','start','responses','followup'])||e.schema!==1||!synthetic(e.sessionId)||!synthetic(e.schoolId)||!synthetic(e.cohortId)||!synthetic(e.subject)||!Number.isInteger(e.year)||!/^9[0-9]{4}$/.test(e.code)||typeof e.code!=='string'||!synthetic(e.classCode)||instant(e.received)===null||+localDate(instant(e.received)).slice(0,4)!==e.year||!Array.isArray(e.responses)||e.responses.length<1||e.responses.length>500)fail('Invalid synthetic verified event.');
 if(e.sourceReceiptDigest!==undefined&&(typeof e.sourceReceiptDigest!=='string'||!/^[a-f0-9]{64}$/.test(e.sourceReceiptDigest)))fail('Invalid source receipt digest.');
 if(!['receipt-proxy','unknown'].includes(e.clock)||e.clock==='receipt-proxy'&&(instant(e.start)===null||instant(e.start)>instant(e.received)||instant(e.received)-instant(e.start)>4*3600000+300000))fail('Invalid retrieval chronology.');
 const seen=new Set();
 for(const [i,q] of e.responses.entries()){
  if(!allowed(q,['ordinal','bankId','bankVersion','itemId','marksAvailable','marksEarned','answered','concepts'])||q.ordinal!==i+1||!identifier(q.bankId)||!identifier(q.bankVersion)||!identifier(q.itemId)||!Number.isSafeInteger(q.marksAvailable)||q.marksAvailable<1||q.marksAvailable>1000||!Number.isSafeInteger(q.marksEarned)||![0,q.marksAvailable].includes(q.marksEarned)||typeof q.answered!=='boolean'||!q.answered&&q.marksEarned!==0||!Array.isArray(q.concepts)||!q.concepts.length)fail('Invalid verified response fact.');
  const item=JSON.stringify([q.bankId,q.bankVersion,q.itemId]);if(seen.has(item))fail('Duplicate item in attempt.');seen.add(item);
  const tags=new Set();for(const t of q.concepts){if(!allowed(t,['id','name'])||!identifier(t.id)||typeof t.name!=='string'||!t.name.trim()||t.name.length>200||tags.has(t.id))fail('Invalid response concept.');tags.add(t.id);}
 }
 if(Object.prototype.hasOwnProperty.call(e,'followup')){
  const f=e.followup;
  if(!allowed(f,['sourceReceiptDigest','bankId','bankVersion','sectionId','sectionName','responses'])||typeof f.sourceReceiptDigest!=='string'||!/^[a-f0-9]{64}$/.test(f.sourceReceiptDigest)||!identifier(f.bankId)||!identifier(f.bankVersion)||!identifier(f.sectionId)||typeof f.sectionName!=='string'||!f.sectionName.trim()||f.sectionName.length>200||!Array.isArray(f.responses)||f.responses.length<1||f.responses.length>3)fail('Invalid immediate follow-up.');
  // Reuse the response fact validator, with no nested intervention.
  const {followup,...parent}=e;validateEvent({...parent,responses:f.responses});
  const match=q=>q.bankId===f.bankId&&q.bankVersion===f.bankVersion&&q.concepts.some(t=>t.id===f.sectionId&&t.name===f.sectionName);
  const original=e.responses.filter(match),misses=original.filter(q=>q.answered&&q.marksEarned!==q.marksAvailable).length;
  if(original.some(q=>!q.answered)||misses<2||misses/original.length<=.25||f.responses.some(q=>!q.answered||!match(q)||seen.has(JSON.stringify([q.bankId,q.bankVersion,q.itemId]))))fail('Follow-up must match a substantial parent gap and fresh items.');
 }
}
function verifyEnvelope(envelope){
 if(!envelope||typeof envelope.receiptDigest!=='string'||!/^[a-f0-9]{64}$/.test(envelope.receiptDigest))fail('Missing synthetic receipt.');
 validateEvent(envelope.event);
 if(digest(envelope.event)!==envelope.receiptDigest)fail('Synthetic receipt conflict.');
}
// Only the offline fixture/verified adapter creates these envelopes. The digest
// checks integrity of fixture facts; it is NOT proof of student authentication.
function fixtureEnvelope(event){validateEvent(event);return {event,receiptDigest:digest(event)};}
function makeLearner(){return {...totals(),classes:Object.create(null),concepts:Object.create(null)};}
function factTotals(q){return {attempts:0,questions:1,answered:q.answered?1:0,timeouts:q.answered?0:1,earned:q.marksEarned,available:q.marksAvailable};}
// Optional additive evidence. Legacy records retain their exact old shape;
// absence is unrecorded coverage, never a zero score.
const interventionTotals=()=>({sessions:0,questions:0,correct:0,earned:0,available:0,parentQuestions:0,parentCorrect:0});
function addIntervention(a,b){for(const k of Object.keys(interventionTotals()))a[k]+=(b[k]||0);}
function addInterventionProfile(dest,src){
 if(!src)return;
 const target=dest.followup??={...interventionTotals(),concepts:Object.create(null)};
 addIntervention(target,src);
 for(const [key,entry] of Object.entries(src.concepts||{})){
  const row=target.concepts[key]??={bankId:entry.bankId,bankVersion:entry.bankVersion,id:entry.id,name:entry.name,...interventionTotals()};
  addIntervention(row,entry);
 }
}
function interventionFor(e){
 const f=e.followup;if(!f)return null;
 const original=e.responses.filter(q=>q.bankId===f.bankId&&q.bankVersion===f.bankVersion&&q.concepts.some(t=>t.id===f.sectionId&&t.name===f.sectionName));
 const v={sessions:1,questions:f.responses.length,correct:f.responses.filter(q=>q.marksEarned===q.marksAvailable).length,earned:f.responses.reduce((n,q)=>n+q.marksEarned,0),available:f.responses.reduce((n,q)=>n+q.marksAvailable,0),parentQuestions:original.length,parentCorrect:original.filter(q=>q.marksEarned===q.marksAvailable).length};
 const key=JSON.stringify([f.bankId,f.bankVersion,f.sectionId,f.sectionName]);
 return {...v,concepts:{[key]:{bankId:f.bankId,bankVersion:f.bankVersion,id:f.sectionId,name:f.sectionName,...v}}};
}
function computeDelta(events,opening){
 const delta=Object.create(null);
 for(const event of events){
  const e=event.event,learner=event.learnerId,d=delta[learner]??=makeLearner(),c=d.classes[e.classCode]??=totals();
  d.attempts++;c.attempts++;
  if(e.followup){const follow=interventionFor(e);addInterventionProfile(d,follow);addInterventionProfile(c,follow);}
  const perConcept=new Map();
  for(const q of e.responses){
   const t=factTotals(q);addTotals(d,t);addTotals(c,t);
   for(const tag of q.concepts){
    const key=conceptKey(q,tag);
    if(!d.concepts[key]){
     const previous=opening[learner]?.concepts?.[key];
     d.concepts[key]=emptyConcept(q,tag);
     if(previous){d.concepts[key].lastQualifying=previous.lastQualifying;d.concepts[key].lagBlocked=previous.lagBlocked;}
    }
    const v=d.concepts[key];addMarks(v,t);
    if(q.answered){if(!perConcept.has(key))perConcept.set(key,[]);perConcept.get(key).push(t);}
   }
  }
  for(const [key,observations] of perConcept){
   const v=d.concepts[key],prior=v.lastQualifying,valid=e.clock==='receipt-proxy';
   // The earlier year's last qualifying timestamp is an opening state, never new marks.
   if(!valid||prior&&instant(e.start)<=instant(prior))v.lagBlocked=true;
   if(!valid||v.lagBlocked||!prior)v.lagUnknown+=observations.length;
   else {
    const lag=dayNumber(localDate(instant(e.received)))-dayNumber(localDate(instant(prior)));
    for(const t of observations)addMarks(v.lag[lagBand(lag)],t);
   }
   if(valid&&!v.lagBlocked)v.lastQualifying=e.received;
  }
 }
 return delta;
}
function closeProfile(opening,delta){
 const out=clone(opening);
 for(const [id,d] of Object.entries(delta)){
  const v=out[id]??=makeLearner();addTotals(v,d);addInterventionProfile(v,d.followup);
  for(const [cl,t] of Object.entries(d.classes)){const dest=v.classes[cl]??=totals();addTotals(dest,t);addInterventionProfile(dest,t.followup);}
  for(const [key,c] of Object.entries(d.concepts)){
   if(!v.concepts[key])v.concepts[key]=emptyConcept({bankId:c.bankId,bankVersion:c.bankVersion},{id:c.id,name:c.name});
   const target=v.concepts[key];addMarks(target,c);for(const b of bands)addMarks(target.lag[b],c.lag[b]);
   target.lagUnknown+=c.lagUnknown;target.lastQualifying=c.lastQualifying;target.lagBlocked=c.lagBlocked;
  }
 }
 return out;
}
function summarise(profile){const t=totals();for(const v of Object.values(profile)){addTotals(t,v);if(v.followup)addIntervention(t.followup??=interventionTotals(),v.followup);}return t;}
// Deterministic reference adapter. An actual transactional/persistent provider is
// a future gate. Partition raw envelopes remain intact; pointers are versioned.
class MemoryCohortStore{
 constructor(roster,partitions){
  this.roster=clone(roster);this.rosterIndex=validateRoster(this.roster);this.rosterDigest=digest(this.roster);
  this.scope={schoolId:roster.schoolId,cohortId:roster.cohortId,subject:roster.subject};
  this.partitions=new Map();this.receipts=new Map();this.pointers=new Map();this.versions=new Map();this.journal=[];
  this.years=Array.from({length:6},(_,i)=>roster.entryYear+i);
  if(!Array.isArray(partitions)||!partitions.length)fail('Explicit partition plan required.');
  for(const p of partitions){
   if(!allowed(p,['id','year','from','to'])||!synthetic(p.id)||this.partitions.has(p.id)||!this.years.includes(p.year)||!isoDay(p.from)||!isoDay(p.to)||p.from>p.to||+p.from.slice(0,4)!==p.year||+p.to.slice(0,4)!==p.year)fail('Invalid partition plan.');
   this.partitions.set(p.id,{...clone(p),events:[],revision:0,sealed:false,pending:0});
  }
  for(const y of this.years){
   const ps=this.yearPartitions(y).sort((a,b)=>a.from.localeCompare(b.from));let covered=dayNumber(y+'-01-01')-1;
   for(const p of ps){if(dayNumber(p.from)>covered+1)fail('Missing planned dates.');covered=Math.max(covered,dayNumber(p.to));}
   if(covered!==dayNumber(y+'-12-31'))fail('Missing annual partition coverage.');
  }
 }
 yearPartitions(year){return [...this.partitions.values()].filter(p=>p.year===year);}
 accept(partitionId,envelope){
  verifyEnvelope(envelope);const e=envelope.event;
  if(!inScope(e,this.scope)||!this.years.includes(e.year))fail('Wrong cohort scope.');
  const prior=this.receipts.get(e.sessionId);
  if(prior){if(prior.digest!==envelope.receiptDigest)fail('Conflicting session receipt.');return {...prior,retry:true};}
  const p=this.partitions.get(partitionId),date=localDate(instant(e.received));
  if(!p||p.year!==e.year||date<p.from||date>p.to||p.sealed||this.pointers.has(e.year))fail('Incorrect or frozen partition.');
  const learnerId=resolve(this.rosterIndex,e,date);
  const stored={event:clone(e),learnerId,receiptDigest:envelope.receiptDigest};
  p.events.push(stored);p.revision++;
  const route={partitionId,digest:envelope.receiptDigest,learnerId,year:e.year};
  this.receipts.set(e.sessionId,route);return {...route,retry:false};
 }
 reconcile(partitionId,pending=0){
  const p=this.partitions.get(partitionId);
  if(!p||this.pointers.has(p.year)||!Number.isSafeInteger(pending)||pending<0)fail('Invalid reconciliation.');
  if(p.pending!==pending||p.sealed!==(pending===0)){p.pending=pending;p.sealed=pending===0;p.revision++;}
 }
 source(year){
  const ps=this.yearPartitions(year).sort((a,b)=>a.id.localeCompare(b.id));
  if(!ps.length||ps.some(p=>!p.sealed||p.pending))fail('Unreconciled or missing partition.');
  const seen=new Set();
  for(const p of ps)for(const v of p.events){
   const r=this.receipts.get(v.event.sessionId);
   if(seen.has(v.event.sessionId)||!r||r.partitionId!==p.id||r.digest!==v.receiptDigest||r.learnerId!==v.learnerId||digest(v.event)!==v.receiptDigest)fail('Source receipt reconciliation failed.');
   seen.add(v.event.sessionId);
  }
  if([...this.receipts.values()].filter(r=>r.year===year).length!==seen.size)fail('Missing accepted source event.');
  const manifests=ps.map(p=>({id:p.id,revision:p.revision,rows:p.events.length,receiptDigest:digest(p.events.map(e=>[e.event.sessionId,e.receiptDigest]).sort((a,b)=>a[0].localeCompare(b[0])))}));
  return {partitions:manifests,digest:digest(manifests)};
 }
 prepare(year){
  if(!this.years.includes(year))fail('Year outside cohort.');
  const prev=year===this.roster.entryYear?null:this.pointers.get(year-1);
  if(year!==this.roster.entryYear&&!prev)fail('Previous annual closing profile is not committed.');
  const source=this.source(year),job=digest({schema:1,scope:this.scope,year,source:source.digest,prior:prev,roster:this.rosterDigest});
  if(this.versions.has(job))return job;
  const opening=prev?this.checkedVersion(prev).closing:{};
  const events=this.yearPartitions(year).flatMap(p=>p.events).sort((a,b)=>a.event.received.localeCompare(b.event.received)||a.event.sessionId.localeCompare(b.event.sessionId));
  const annual=computeDelta(events,opening),closing=closeProfile(opening,annual);
  if(summarise(annual).attempts!==events.length)fail('Annual reconciliation failed.');
  const snapshot={schema:1,scope:clone(this.scope),year,job,prior:prev,rosterDigest:this.rosterDigest,source,annual,closing,annualTotals:summarise(annual),closingTotals:summarise(closing)};
  snapshot.checksum=digest(snapshot);this.versions.set(job,snapshot);this.journal.push({type:'PREPARED',year,job});return job;
 }
 checkedVersion(job){
  const v=this.versions.get(job);if(!v)fail('Unknown prepared job.');
  const {checksum,...rest}=v;if(digest(rest)!==checksum)fail('Prepared checksum mismatch.');return v;
 }
 commit(job){
  const v=this.checkedVersion(job);
  const previous=v.year===this.roster.entryYear?null:this.pointers.get(v.year-1);
  if(v.prior!==previous||this.source(v.year).digest!==v.source.digest||v.rosterDigest!==this.rosterDigest)fail('Stale prepared source or opening profile.');
  if(this.pointers.get(v.year)===job)return {job,retry:true};
  if(this.pointers.has(v.year))fail('Previous version must be explicitly reopened.');
  // Reference atomic pointer swap in one synchronous operation. No provider writes.
  this.pointers.set(v.year,job);this.journal.push({type:'COMMITTED',year:v.year,job});return {job,retry:false};
 }
 reopen(partitionId){
  const p=this.partitions.get(partitionId);if(!p||!this.pointers.has(p.year))fail('Only a committed year may be reopened for correction.');
  p.sealed=false;p.revision++;
  for(const year of this.years)if(year>=p.year&&this.pointers.has(year)){
   this.journal.push({type:'INVALIDATED',year,job:this.pointers.get(year)});this.pointers.delete(year);
  }
 }
 // Checkpoint/restart is deliberately simulated in memory; an actual durable
 // provider must implement the same invariants, locking and atomic publication.
 checkpoint(){
  const state={schema:1,roster:this.roster,partitions:[...this.partitions.values()],versions:[...this.versions],pointers:[...this.pointers],journal:this.journal};
  return clone({state,checksum:digest(state)});
 }
 static restore(checkpoint){
  if(!checkpoint||checkpoint.state?.schema!==1||digest(checkpoint.state)!==checkpoint.checksum)fail('Invalid checkpoint checksum.');
  const state=clone(checkpoint.state);
  const store=new MemoryCohortStore(state.roster,state.partitions.map(({id,year,from,to})=>({id,year,from,to})));
  for(const p of state.partitions){
   for(const v of p.events){
    const received=store.accept(p.id,{event:v.event,receiptDigest:v.receiptDigest});
    if(received.retry||received.learnerId!==v.learnerId)fail('Checkpoint receipt or enrolment conflict.');
   }
   const restored=store.partitions.get(p.id);
   if(!Number.isSafeInteger(p.revision)||p.revision<restored.revision||!Number.isSafeInteger(p.pending)||p.pending<0||typeof p.sealed!=='boolean'||p.sealed&&p.pending)fail('Invalid checkpoint partition state.');
   Object.assign(restored,{revision:p.revision,pending:p.pending,sealed:p.sealed});
  }
  store.versions=new Map(state.versions);
  if(store.versions.size!==state.versions.length)fail('Duplicate checkpoint version.');
  for(const [job,v] of store.versions){
   store.checkedVersion(job);if(job!==v.job||!inScope(v.scope,store.scope)||v.rosterDigest!==store.rosterDigest)fail('Invalid checkpoint version scope.');
  }
  const pointers=new Map(state.pointers);
  if(pointers.size!==state.pointers.length)fail('Duplicate checkpoint pointer.');
  for(const year of store.years)if(pointers.has(year))store.commit(pointers.get(year));
  if(store.pointers.size!==pointers.size||[...pointers].some(([y,v])=>store.pointers.get(y)!==v))fail('Invalid checkpoint pointer lineage.');
  store.journal=state.journal;return store;
 }
 index(){
  return this.years.map(year=>({year,yearLevel:7+year-this.roster.entryYear,committed:this.pointers.get(year)||null,partitions:this.yearPartitions(year).map(p=>({id:p.id,rows:p.events.length,sealed:p.sealed,pending:p.pending})),previousYear:year===this.roster.entryYear?null:year-1,previousClosing:this.pointers.get(year-1)||null,nextYear:year===this.roster.entryYear+5?null:year+1}));
 }
 // Access object is an explicitly supplied TEST grant, not authentication.
 // Refuse cumulative views unless all historical years/classes are permitted.
 query(access,year,learnerId,{cumulative=false}={}){
  if(!access||access.role!=='synthetic-reader'||!inScope(access,this.scope)||!Array.isArray(access.years)||!Array.isArray(access.classes)||!synthetic(learnerId))fail('Unauthorised synthetic query.');
  const required=cumulative?this.years.filter(y=>y<=year):[year];
  if(!required.every(y=>access.years.includes(y)))fail('Unauthorised historical year.');
  const pointer=this.pointers.get(year);if(!pointer)fail('Year is not committed.');
  const v=this.checkedVersion(pointer),record=(cumulative?v.closing:v.annual)[learnerId];
  if(!record)return null;
  if(Object.keys(record.classes).some(cl=>!access.classes.includes(cl)))fail('Unauthorised historical class.');
  return clone({year,learnerId,kind:cumulative?'cumulative':'annual',record});
 }
}
module.exports={MemoryCohortStore,validateRoster,fixtureEnvelope,digest,computeDelta,closeProfile,summarise,bands,localDate,interventionFor,addInterventionProfile};
