'use strict';
// School workspace projection: scope must be filtered by SchoolAccess before calling.
// Reuse the cohort concept/mark reducer, but use date-only evidence conservatively.
const {computeDelta,bands}=require('../cohort/model.cjs'),{activity}=require('./questions.cjs');
const blank=()=>({attempts:0,questions:0,earned:0,available:0});
const pct=(earned,available)=>available?Math.round(1000*earned/available)/10:null;
const mark=()=>({questions:0,earned:0,available:0});
const add=(t,r)=>{t.attempts++;t.questions+=r.questions;t.earned+=r.earned;t.available+=r.available;};
const withPct=t=>({...t,percent:pct(t.earned,t.available)});
const dayNum=d=>Date.parse(d+'T00:00:00Z')/86400000;
const band=n=>n<=7?'1–7':n<=30?'8–30':n<=90?'31–90':'91+';
function factsFor(r,attempt,banks){
 if(!attempt||attempt.learnerId!==r.learnerId||attempt.classId!==r.classId||attempt.date!==r.date||!attempt.submission||!Array.isArray(attempt.items)||attempt.items.length!==r.questions||attempt.submission.answers?.length!==r.questions)return null;
 try{
  const seen=new Set();
  const facts=attempt.items.map((item,i)=>{
   const [bankId,bankVersion,itemId]=JSON.parse(item.key);
   if(seen.has(item.key))throw Error();seen.add(item.key);
   const b=banks.find(b=>b.id===bankId&&b.version===bankVersion&&b.subject===r.subject);
   if(!b)throw Error();
   const q=activity(b).questions.find(q=>q.id===itemId),answer=attempt.submission.answers[i];
   if(!q||q.answer!==item.answer||q.marks!==item.marks||!q.options.includes(answer)||!Array.isArray(q.curriculum)||!q.curriculum.length)throw Error();
   return {ordinal:i+1,bankId,bankVersion,itemId,marksAvailable:q.marks,marksEarned:answer===q.answer?q.marks:0,answered:true,concepts:q.curriculum};
  });
  if(facts.reduce((n,q)=>n+q.marksEarned,0)!==r.earned||facts.reduce((n,q)=>n+q.marksAvailable,0)!==r.available)return null;
  return facts;
 }catch{return null;}
}
function project({learner,subject,classes,enrolments,results,attempts,banks,asOf}){
 // All arrays supplied here have already been scoped to the learner and authorised classes.
 const ordered=[...results].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),total=blank(),byDay=new Map(),byClass=new Map(),byYear=new Map(),events=[],unknownDays=new Set(),observations=new Map();
 const attemptsById=new Map(attempts.map(a=>[a.id,a]));
 let detailed=0,aggregateOnly=0;
 for(const r of ordered){
  add(total,r);for(const [map,key] of [[byDay,r.date],[byClass,r.classId],[byYear,Number(r.date.slice(0,4))]]){if(!map.has(key))map.set(key,blank());add(map.get(key),r);}
  const facts=factsFor(r,attemptsById.get(r.id),banks);
  if(!facts){aggregateOnly++;unknownDays.add(r.date);continue;}
  detailed++;
  // Cohort reducer supplies consistent question totals and version-specific concepts.
  // No fake receipt/start timestamps: the school workspace only captures calendar dates.
  events.push({learnerId:learner.id,event:{classCode:r.classId,clock:'unknown',responses:facts}});
  for(const q of facts)for(const t of q.concepts){
   const k=JSON.stringify([q.bankId,q.bankVersion,t.id,t.name]);
   if(!observations.has(k))observations.set(k,new Map());
   const days=observations.get(k);if(!days.has(r.date))days.set(r.date,{ids:new Set(),totals:mark()});
   const d=days.get(r.date);d.ids.add(r.id);d.totals.questions++;d.totals.earned+=q.marksEarned;d.totals.available+=q.marksAvailable;
  }
 }
 const projected=computeDelta(events,{})[learner.id],concepts=[];
 // Date-only gap: one detailed attempt per concept on a distinct practice day.
 // Same-day ordering is unknown; multiple attempts on a day or aggregate-only
 // receipts between observations invalidate the gap. No cross-version merging.
 for(const [k,c] of Object.entries(projected?.concepts||{})){
  const lag=Object.fromEntries(bands.map(b=>[b,mark()]));let prior=null,unknown=0;
  for(const [date,obs] of observations.get(k)){
   const uncertain=!prior||obs.ids.size!==1||[...unknownDays].some(d=>d>=prior&&d<=date);
   if(uncertain)unknown+=obs.totals.questions;
   else{const b=band(dayNum(date)-dayNum(prior));for(const field of ['questions','earned','available'])lag[b][field]+=obs.totals[field];}
   prior=date;
  }
  const b=banks.find(b=>b.id===c.bankId&&b.version===c.bankVersion);
  concepts.push({bankId:c.bankId,bankTitle:b?activity(b).title:c.bankId,version:c.bankVersion,id:c.id,name:c.name,questions:c.questions,earned:c.earned,available:c.available,percent:pct(c.earned,c.available),unknownGapQuestions:unknown,lag:bands.filter(b=>b!=='same-day').map(b=>({band:b,...withPct(lag[b])}))});
 }
 const gapTotals=Object.fromEntries(bands.filter(b=>b!=='same-day').map(b=>[b,mark()]));let gapUnknown=0;
 for(const c of concepts){gapUnknown+=c.unknownGapQuestions;for(const b of c.lag)for(const f of ['questions','earned','available'])gapTotals[b.band][f]+=b[f];}
 return {code:learner.code,subject,asOf,totals:{...withPct(total),activeDays:byDay.size,lastPractice:ordered.at(-1)?.date||null},coverage:{detailedAttempts:detailed,aggregateOnlyAttempts:aggregateOnly,knownGapQuestions:Object.values(gapTotals).reduce((n,r)=>n+r.questions,0),unknownGapQuestions:gapUnknown},
  annual: [...new Set(enrolments.map(e=>classes.find(c=>c.id===e.classId).year))].sort((a,b)=>a-b).map(year=>({year,status:byYear.has(year)?'observed':'no-evidence',...withPct(byYear.get(year)||blank())})),
  classes:enrolments.map(e=>({...e,subject,year:classes.find(c=>c.id===e.classId).year})),classTotals:[...byClass].map(([classId,t])=>({classId,...withPct(t)})),
  daily:[...byDay].slice(-90).map(([date,t])=>({date,...withPct(t)})),dayCount:byDay.size,
  concepts:concepts.sort((a,b)=>a.name.localeCompare(b.name)||a.bankId.localeCompare(b.bankId)||a.version.localeCompare(b.version)),
  gaps:Object.entries(gapTotals).map(([band,v])=>({band,...withPct(v)}))};
}
module.exports={project,factsFor};
