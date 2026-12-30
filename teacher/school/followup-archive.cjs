'use strict';
// Trusted adapter; never accepts student-provided marks or makes an ordinary
// attempt from intervention evidence. Exports only verified completed records.
const {factsFor}=require('./analytics.cjs'),{verifyFollowup}=require('./followup.cjs');
const {digest,interventionFor,addInterventionProfile}=require('../cohort/model.cjs');
function toArchiveFollowup(f,parent,receipt,banks){
 const evidence=verifyFollowup(f,parent,receipt,banks);
 if(!evidence)return null;
 const [bankId,bankVersion,sectionId,sectionName]=JSON.parse(evidence.groupKey);
 const responses=factsFor({...receipt,questions:f.items.length,earned:f.submission.earned,available:f.submission.available},f,banks);
 if(!responses)return null;
 return {sourceReceiptDigest:digest({id:f.id,parentId:f.parentId,learnerId:f.learnerId,classId:f.classId,date:f.date,groupKey:f.groupKey,responses}),bankId,bankVersion,sectionId,sectionName,responses};
}
function liveFollowupSummary({results,attempts,followups,banks}){
 const result={},parents=new Map(attempts.map(a=>[a.id,a]));
 for(const r of results){
  const matches=followups.filter(f=>f.parentId===r.id);
  if(matches.length!==1||!matches[0].submission)continue;
  const parent=parents.get(r.id),followup=toArchiveFollowup(matches[0],parent,r,banks);
  if(!followup)continue;
  const responses=factsFor(r,parent,banks);
  addInterventionProfile(result,interventionFor({responses,followup}));
 }
 return result.followup||null;
}
module.exports={toArchiveFollowup,liveFollowupSummary};
