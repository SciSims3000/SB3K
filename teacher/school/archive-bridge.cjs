'use strict';
// Trusted, server-only mapping between school registry and an approved cohort provider.
// School five-digit codes are never used as archive identity or authorisation.
const {fixtureEnvelope,digest,bands,addInterventionProfile}=require('../cohort/model.cjs'),{factsFor}=require('./analytics.cjs'),{toArchiveFollowup}=require('./followup-archive.cjs');
const copy=x=>JSON.parse(JSON.stringify(x)),fail=m=>{throw Error(m)};
const validDay=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const values=r=>({attempts:r?.attempts||0,questions:r?.questions||0,earned:r?.earned||0,available:r?.available||0,percent:r?.available?Math.round(r.earned/r.available*1000)/10:null});
function validateBinding(store,binding){
 if(!binding||binding.schoolId!==store.scope.schoolId||binding.cohort!==store.scope.cohortId||binding.archiveSubject!==store.scope.subject||binding.rosterDigest!==store.rosterDigest||!Array.isArray(binding.learners)||!Array.isArray(binding.classes)||!Array.isArray(binding.grants))fail('Unapproved archive binding.');
 const unique=(xs,key)=>new Set(xs.map(key)).size===xs.length;
 if(!unique(binding.learners,x=>x.schoolId)||!unique(binding.learners,x=>x.archiveId)||!unique(binding.learners,x=>x.archiveCode)||!unique(binding.classes,x=>JSON.stringify([x.year,x.schoolClassId]))||!unique(binding.classes,x=>JSON.stringify([x.year,x.archiveClassCode])))fail('Ambiguous archive mapping.');
 for(const l of binding.learners){
  const records=store.rosterIndex.byLearner.get(l.archiveId);
  if(typeof l.schoolId!=='string'||!records?.length||records.some(e=>e.code!==l.archiveCode)||new Set((store.rosterIndex.byCode.get(l.archiveCode)||[]).map(e=>e.learnerId)).size!==1)fail('Unapproved learner mapping.');
 }
 for(const c of binding.classes)if(!store.years.includes(c.year)||!store.roster.enrolments.some(e=>e.year===c.year&&e.classCode===c.archiveClassCode))fail('Unapproved class mapping.');
 for(const g of binding.grants)if(typeof g.actorId!=='string'||!validDay(g.from)||!validDay(g.to)||g.from>g.to||!Array.isArray(g.classes)||g.classes.some(c=>!binding.classes.some(x=>x.year===c.year&&x.archiveClassCode===c.archiveClassCode)))fail('Invalid archive permission.');
 return copy(binding);
}
class ArchiveBridge{
 #sources;
 constructor(sources=[]){
  this.#sources=sources.map(({store,binding})=>({store,binding:validateBinding(store,binding)}));
  if(new Set(this.#sources.map(x=>JSON.stringify([x.binding.schoolId,x.binding.cohort,x.binding.subject]))).size!==this.#sources.length)fail('Duplicate archive source scope.');
 }
 profile({schoolId,cohort,subject,actorId,learnerId,asOf,live}){
  const source=this.#sources.find(x=>x.binding.schoolId===schoolId&&x.binding.cohort===cohort&&x.binding.subject===subject);
  if(!source||!validDay(asOf))return null;
  const {store,binding:b}=source,l=b.learners.find(x=>x.schoolId===learnerId),selectedYear=+asOf.slice(0,4);
  // No source grants => no archive disclosure, not even enrolment or source status.
  const grants=b.grants.filter(g=>g.actorId===actorId&&g.from<=asOf&&g.to>=asOf);
  if(!l||!grants.length||selectedYear<store.years[0]||selectedYear>store.years.at(-1))return null;
  const priorYears=store.years.filter(y=>y<selectedYear);if(!priorYears.length)return null;
  const permitted=new Set(grants.flatMap(g=>g.classes.map(c=>JSON.stringify([c.year,c.archiveClassCode]))));
  const run=()=>{
   const pointers=store.pointers,rows=[],approvedYears=[],approvedClassCodes=new Set();
   for(const year of priorYears){
    const enrolments=(store.rosterIndex.byLearner.get(l.archiveId)||[]).filter(e=>e.year===year);
    const unavailable={year,level:7+year-store.years[0],status:'unavailable'};
    // Deny the ENTIRE year if any enrolment is outside the authorised class-year pairs,
    // including where no attempts exist. Do this BEFORE calling the provider.
    if(!enrolments.length||enrolments.some(e=>!permitted.has(JSON.stringify([year,e.classCode]))||!b.classes.some(c=>c.year===year&&c.archiveClassCode===e.classCode))||!pointers.has(year)){rows.push(unavailable);continue;}
    const codes=[...new Set(enrolments.map(e=>e.classCode))],grant={role:'synthetic-reader',...store.scope,years:[year],classes:codes};
    const record=store.query(grant,year,l.archiveId)?.record;
    approvedYears.push(year);codes.forEach(c=>approvedClassCodes.add(c));
    rows.push({year,level:7+year-store.years[0],status:record?'verified':'no-evidence',...values(record),followup:record?.followup||null,classes:enrolments.map(e=>({classId:b.classes.find(c=>c.year===year&&c.archiveClassCode===e.classCode).schoolClassId,from:e.from,to:e.to}))});
   }
   let cumulative=null,combined=null,concepts=[],cumulativeFollowup=null,combinedFollowup=null;
   // Never sum a partial archive and call it lifetime evidence. Cumulative is only
   // permitted if all prior enrolments, years and committed pointers are covered.
   if(approvedYears.length===priorYears.length){
    const year=priorYears.at(-1),grant={role:'synthetic-reader',...store.scope,years:approvedYears,classes:[...approvedClassCodes]};
    const record=store.query(grant,year,l.archiveId,{cumulative:true})?.record;
    cumulative=values(record);cumulativeFollowup=record?.followup||null;
    concepts=Object.values(record?.concepts||{}).map(c=>({bankId:c.bankId,version:c.bankVersion,id:c.id,name:c.name,questions:c.questions,earned:c.earned,available:c.available,percent:c.available?Math.round(c.earned/c.available*1000)/10:null,unknownGapQuestions:c.lagUnknown,lag:bands.map(b=>({band:b,...c.lag[b],percent:c.lag[b].available?Math.round(c.lag[b].earned/c.lag[b].available*1000)/10:null}))}));
    // Current evidence and prior archive are disjoint by date. Do not double count
    // if the school workspace also contains historical attempts.
    if(live?.annual?.every(y=>y.year===selectedYear)&&live?.totals){
     const sum={};for(const k of ['attempts','questions','earned','available'])sum[k]=cumulative[k]+live.totals[k];combined=values(sum);
     const intervention={};addInterventionProfile(intervention,cumulativeFollowup);addInterventionProfile(intervention,live.followup);combinedFollowup=intervention.followup||null;
    }
   }
   return {fictionalOnly:true,entryYear:store.years[0],currentYear:selectedYear,years:rows,cumulative,combined,concepts,cumulativeFollowup,combinedFollowup,complete:approvedYears.length===priorYears.length};
  };
  return typeof store.withReadSnapshot==='function'?store.withReadSnapshot(run):run();
 }
}
// Offline writer adapter. Verify all source rows BEFORE writes. No aggregate-only
// rows can be transformed into item facts. Archive 'received' is a date anchor,
// explicitly clock unknown; no fabricated real receipt time or lag.
function prepareSchoolYearTransfer(state,store,binding,year){
 const b=validateBinding(store,binding);if(state.school!==b.schoolId||!store.years.includes(year))fail('Wrong school/year.');
 const rows=state.results.filter(r=>r.subject===b.subject&&+r.date.slice(0,4)===year),seen=new Set(),batch=[];
 const rowIds=new Set(rows.map(r=>r.id)),classIds=new Set(state.classes.filter(c=>c.subject===b.subject&&c.year===year&&c.cohort===b.cohort).map(c=>c.id));
 const candidates=(state.followups||[]).filter(f=>rowIds.has(f.parentId)||classIds.has(f.classId)&&f.submission);
 const completed=new Set();
 for(const f of candidates){if(!f.submission)continue;if(!rowIds.has(f.parentId)||completed.has(f.parentId)||typeof f.id!=='string'||!f.id.startsWith('SYNTH-FOLLOWUP-'))fail('Orphaned or duplicate completed follow-up.');completed.add(f.parentId);}
 const followupIds=candidates.filter(f=>f.submission).map(f=>f.id);if(new Set(followupIds).size!==followupIds.length)fail('Duplicate follow-up identity.');
 for(const r of rows){
  if(seen.has(r.id))fail('Duplicate school result.');seen.add(r.id);
  const learner=state.learners.find(l=>l.id===r.learnerId&&l.cohort===b.cohort),map=b.learners.find(l=>l.schoolId===r.learnerId),cls=state.classes.find(c=>c.id===r.classId&&c.year===year&&c.subject===b.subject&&c.cohort===b.cohort),cl=b.classes.find(c=>c.year===year&&c.schoolClassId===r.classId);
  if(!learner||!map||!cls||!cl||!state.enrolments.some(e=>e.learnerId===learner.id&&e.classId===cls.id&&e.from<=r.date&&e.to>=r.date)||!store.roster.enrolments.some(e=>e.learnerId===map.archiveId&&e.code===map.archiveCode&&e.classCode===cl.archiveClassCode&&e.from<=r.date&&e.to>=r.date))fail('Unmapped school receipt or enrolment.');
  const parent=(state.attempts||[]).find(a=>a.id===r.id),facts=factsFor(r,parent,state.banks);if(!facts)fail('Cannot archive aggregate-only or inconsistent school receipt.');
  const partition=store.yearPartitions(year).filter(p=>p.from<=r.date&&p.to>=r.date);if(partition.length!==1)fail('Ambiguous archive partition.');
  const e={schema:1,...store.scope,sessionId:'SYNTH-'+digest([state.school,b.cohort,b.subject,r.id]).toUpperCase(),sourceReceiptDigest:digest({result:r,facts}),year,code:map.archiveCode,classCode:cl.archiveClassCode,received:r.date+'T02:00:00.000Z',clock:'unknown',start:null,responses:facts};
  const matching=candidates.filter(f=>f.parentId===r.id);
  if(matching.length>1)fail('Duplicate parent follow-up.');
  if(matching[0]?.submission){
   const followup=toArchiveFollowup(matching[0],parent,r,state.banks);
   if(!followup)fail('Cannot archive inconsistent follow-up evidence.');
   e.followup=followup;
  }
  batch.push({partitionId:partition[0].id,envelope:fixtureEnvelope(e)});
 }
 if(batch.length>1000)fail('Archive export batch exceeds synthetic limit.');return batch;
}
function exportSchoolYear(state,store,binding,year){
 const batch=prepareSchoolYearTransfer(state,store,binding,year);
 // Persistent provider applies all new receipts in one transaction; retries idempotent.
 if(typeof store.acceptMany!=='function')fail('Transactional archive provider required.');
 if(!batch.length)return [];return store.acceptMany(batch);
}
// Sheets has no cross-workbook transaction. The provider freezes an immutable
// full-year manifest before any receipt and verifies all routes before sealing.
function exportSchoolYearToSheets(state,store,binding,year,limit=25){
 if(typeof store.transferYear!=='function')fail('Recoverable Sheets provider required.');
 return store.transferYear(year,prepareSchoolYearTransfer(state,store,binding,year),limit);
}
module.exports={ArchiveBridge,validateBinding,exportSchoolYear,exportSchoolYearToSheets};
