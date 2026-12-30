'use strict';
// Server-only projection. Call only with class-scoped, enrolment-checked records.
// Calendar dates, not authoritative timestamps. Explicit parent-bound
// intervention events are separate from ordinary practice and retention.
const {factsFor}=require('./analytics.cjs');
const {verifyFollowup}=require('./followup.cjs');
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const total=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
function learnerReport({code,current,results,attempts,followups,banks,asOf}){
 const days=new Map(),byId=new Map(attempts.map(a=>[a.id,a]));
 let verifiedAnswers=0,unavailableAttempts=0,ambiguousDays=0;
 const immediate=new Map();
 for(const r of results){
  const facts=factsFor(r,byId.get(r.id),banks);
  if(facts)verifiedAnswers+=facts.length;else unavailableAttempts++;
  if(!days.has(r.date))days.set(r.date,[]);
  days.get(r.date).push({facts,receipt:r});
  const matches=followups.filter(f=>f.parentId===r.id);
  if(matches.length===1){const evidence=verifyFollowup(matches[0],byId.get(r.id),r,banks);if(evidence)immediate.set(r.id,evidence);}

 }
 const targets=new Map();
 for(const [date,sets] of [...days].sort(([a],[b])=>a.localeCompare(b))){
  // No within-day order is known; aggregate-only days may hide additional practice.
  if(sets.length!==1||!sets[0].facts){
   if(sets.length>1)ambiguousDays++;
   for(const t of targets.values()){t.uncertain=true;t.pending.clear();}
   continue;
  }
  const sections=new Map();
  for(const q of sets[0].facts)for(const c of q.concepts){
   const k=JSON.stringify([q.bankId,q.bankVersion,c.id,c.name]);
   if(!sections.has(k))sections.set(k,{bankId:q.bankId,version:q.bankVersion,id:c.id,name:c.name,items:new Map()});
   sections.get(k).items.set(q.itemId,q.marksEarned===q.marksAvailable);
  }
  for(const [k,s] of sections){
   const values=[...s.items.values()],correct=values.filter(Boolean).length,misses=values.length-correct;
   const gap=misses>=2&&misses/values.length>.25;
   let t=targets.get(k);
   if(!t||t.uncertain){
    if(!gap)continue;
    // A fresh observed gap after an unknown day starts a new trustworthy cycle.
    const observed=immediate.get(sets[0].receipt.id);
    t={immediate:observed?.groupKey===k?{date:observed.date,correct:observed.correct,total:observed.total}:null,bankId:s.bankId,version:s.version,id:s.id,name:s.name,initial:{date,correct,total:values.length},latestDelayed:null,interval:7,due:addDays(date,7),pending:new Map(),uncertain:false};
    targets.set(k,t);continue;
   }
   if(date<t.due){
    if(gap){t.interval=7;t.due=addDays(date,7);t.pending.clear();}
    continue;
   }
   for(const [id,right] of s.items)if(!t.pending.has(id))t.pending.set(id,right);
   const checks=[...t.pending.values()];
   if(checks.length<2)continue;
   const passed=checks.every(Boolean);
   t.latestDelayed={date,correct:checks.filter(Boolean).length,total:checks.length};
   t.interval=passed?Math.min(28,t.interval*2):7;t.due=addDays(date,t.interval);t.pending.clear();
  }
 }
 const rows=[...targets.values()].map(({pending,uncertain,...t})=>({...t,
  pending:pending.size,uncertain,due:uncertain?null:t.due,
  status:uncertain?'Evidence incomplete':t.due<=asOf?(pending.size?'Partial delayed evidence':t.due===asOf?'Due today':'Overdue'):'Review scheduled',
  isDue:!uncertain&&t.due<=asOf}));
 return {code,current,attempts:results.length,questions:total(results,r=>r.questions),verifiedAnswers,unavailableAttempts,ambiguousDays,followupAttempts:immediate.size,followupAnswers:total([...immediate.values()],e=>e.total),targets:rows};
}
function projectClass({classId,subject,asOf,learners,results,attempts,followups=[],banks}){
 const rows=learners.map(l=>learnerReport({code:l.code,current:l.current,results:results.filter(r=>r.learnerId===l.id),attempts:attempts.filter(a=>a.learnerId===l.id),followups:followups.filter(f=>f.learnerId===l.id),banks,asOf})).sort((a,b)=>a.code.localeCompare(b.code));
 const active=rows.filter(r=>r.current),targets=active.flatMap(r=>r.targets);
 const sections=new Map();
 for(const r of active)for(const t of r.targets){
  const k=JSON.stringify([t.bankId,t.version,t.id,t.name]);
  if(!sections.has(k))sections.set(k,{bankId:t.bankId,version:t.version,id:t.id,name:t.name,dueCodes:[],targets:0,checked:0,successful:0,incomplete:0});
  const s=sections.get(k);s.targets++;if(t.isDue)s.dueCodes.push(r.code);if(t.uncertain)s.incomplete++;
  if(t.latestDelayed&&!t.uncertain){s.checked++;if(t.latestDelayed.correct===t.latestDelayed.total)s.successful++;}
 }
 return {classId,subject,asOf,scope:'selected-class',immediateFollowupAvailable:true,
  metrics:{currentRoster:active.length,formerRoster:rows.length-active.length,participants:active.filter(r=>r.attempts>0).length,
   attempts:total(active,r=>r.attempts),questions:total(active,r=>r.questions),verifiedAnswers:total(active,r=>r.verifiedAnswers),
   followupAttempts:total(active,r=>r.followupAttempts),followupAnswers:total(active,r=>r.followupAnswers),due:targets.filter(t=>t.isDue).length,dueLearners:active.filter(r=>r.targets.some(t=>t.isDue)).length,
   checked:targets.filter(t=>t.latestDelayed&&!t.uncertain).length,successful:targets.filter(t=>t.latestDelayed&&!t.uncertain&&t.latestDelayed.correct===t.latestDelayed.total).length,
   incomplete:targets.filter(t=>t.uncertain).length,unavailableAttempts:total(active,r=>r.unavailableAttempts),ambiguousDays:total(active,r=>r.ambiguousDays)},
  sections:[...sections.values()].sort((a,b)=>b.dueCodes.length-a.dueCodes.length||a.name.localeCompare(b.name)),rows};
}
module.exports={projectClass};
