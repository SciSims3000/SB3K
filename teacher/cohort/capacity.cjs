'use strict';
// Planning model only. No live records, no provisioning and no change to the synthetic provider.
const LIMITS=Object.freeze({width:34,rows:20000,manifest:1000,chunk:20000,payloadChunks:32,defaultBatch:25,initialRows:1000,scanBatch:100,planningBookCells:5000000,targetShardReceipts:10000});
const SCENARIOS=Object.freeze({
 pilot:{cohorts:[240],subjects:1,weeksPerTerm:10,sessionsPerWeek:1,questions:10,years:6,concurrentClasses:2,classSize:30},
 school:{cohorts:[334,334,333,333,333,333],subjects:6,weeksPerTerm:10,sessionsPerWeek:2,questions:10,years:6,concurrentClasses:12,classSize:30},
 heavy:{cohorts:[500,500,500,500,500,500],subjects:8,weeksPerTerm:10,sessionsPerWeek:3,questions:20,years:6,concurrentClasses:24,classSize:30}
});
function validInt(n,min,max){return Number.isSafeInteger(n)&&n>=min&&n<=max;}
function plan(s){
 if(!Array.isArray(s.cohorts)||!s.cohorts.length||s.cohorts.length>6||s.cohorts.some(n=>!validInt(n,1,5000))||!validInt(s.subjects,1,30)||!validInt(s.weeksPerTerm,1,13)||!validInt(s.sessionsPerWeek,1,20)||!validInt(s.questions,1,100)||!validInt(s.years,1,6)||!validInt(s.concurrentClasses,1,200)||!validInt(s.classSize,1,100))throw Error('Invalid planning scenario.');
 const termSessions=s.weeksPerTerm*s.sessionsPerWeek,annualSessions=4*termSessions;
 const rows=n=>Math.max(LIMITS.initialRows,n+1),cohorts=s.cohorts.map(learners=>{
  const annualReceipts=learners*annualSessions,termReceipts=learners*termSessions,halfReceipts=2*termReceipts;
  // Stable learner groups per term, not student-code ranges or an access control rule.
  const learnersPerShard=Math.floor(LIMITS.targetShardReceipts/termSessions),shards=[];
  for(let left=learners;left>0;left-=learnersPerShard){const count=Math.min(left,learnersPerShard);shards.push(count*termSessions);}
  // Proposed year-book: route + raw tab per term/group, two profile kinds per
  // learner for up to three retained versions, two initial-size metadata tabs.
  const rawRouteCells=4*2*shards.reduce((n,r)=>n+rows(r)*LIMITS.width,0);
  const summaryCells=(rows(learners*2*3)+2*LIMITS.initialRows)*LIMITS.width;
  return {learners,annualReceipts,termReceipts,halfReceipts,legacyManifestFits:annualReceipts<=LIMITS.manifest,legacyRouteFits:annualReceipts<=LIMITS.rows,legacyRawFits:halfReceipts<=LIMITS.rows,termShardReceipts:shards,segmentsPerTerm:shards.reduce((n,r)=>n+Math.ceil(r/LIMITS.manifest),0),rawRouteCells,summaryCells,estimatedBookCells:rawRouteCells+summaryCells,bookFitsPlanningBudget:rawRouteCells+summaryCells<=LIMITS.planningBookCells};
 });
 const students=s.cohorts.reduce((a,b)=>a+b,0),receipts=students*s.subjects*annualSessions,annualBooks=s.cohorts.length*s.subjects;
 return {students,annualSessionsPerSubject:annualSessions,annualReceipts:receipts,annualAnswers:receipts*s.questions,horizonReceipts:receipts*s.years,horizonAnswers:receipts*s.questions*s.years,yearBooks:annualBooks,horizonYearBooks:annualBooks*s.years,estimatedAnnualGridCells:cohorts.reduce((n,c)=>n+c.estimatedBookCells,0)*s.subjects,burstReceipts:s.concurrentClasses*s.classSize,burstWritesMinimum:s.concurrentClasses*s.classSize*3,cohorts};
}
// Exact lower bound for current per-call before/after reconciliation scans,
// for an initially empty manifest with no retries or raw orphans. Both route and
// raw rows are visited, not merely the number of API calls. Not service timing.
function reconciliationRows(receipts,batch=LIMITS.defaultBatch){
 if(!validInt(receipts,0,LIMITS.manifest)||!validInt(batch,1,100))throw Error('Invalid current manifest or batch.');
 let total=0;for(let done=0;done<receipts;){const after=Math.min(receipts,done+batch);total+=2*(done+after);done=after;}return total;
}
if(require.main===module){for(const [name,s] of Object.entries(SCENARIOS))console.log(name,JSON.stringify(plan(s)));console.log('Current 1000-receipt reconciliation row visits:',reconciliationRows(1000));}
module.exports={LIMITS,SCENARIOS,plan,reconciliationRows};
