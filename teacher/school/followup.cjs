'use strict';
// Dedicated, server-issued intervention ledger. Ordinary attempts and archive
// receipts remain unchanged; a follow-up can never become a retention attempt.
const {factsFor}=require('./analytics.cjs');
const gapGroups=facts=>{
 const groups=new Map();
 for(const q of facts||[])for(const c of q.concepts){
  const key=JSON.stringify([q.bankId,q.bankVersion,c.id,c.name]);
  if(!groups.has(key))groups.set(key,{key,bankId:q.bankId,version:q.bankVersion,section:c.id,name:c.name,total:0,misses:0});
  const g=groups.get(key);g.total++;g.misses+=Number(q.marksEarned!==q.marksAvailable);
 }
 return [...groups.values()].filter(g=>g.misses>=2&&g.misses/g.total>.25).sort((a,b)=>b.misses/b.total-a.misses/a.total||b.misses-a.misses||a.key.localeCompare(b.key));
};
function verifyFollowup(f,parent,receipt,banks){
 if(!f||!parent||!receipt||f.parentId!==parent.id||f.learnerId!==parent.learnerId||f.classId!==parent.classId||f.date!==parent.date||!f.submission||!Array.isArray(f.items)||f.items.length<1||f.items.length>3)return null;
 const original=factsFor(receipt,parent,banks);
 const group=gapGroups(original).find(g=>g.key===f.groupKey);
 if(!group)return null;
 const result={...receipt,questions:f.items.length,earned:f.submission.earned,available:f.submission.available};
 const facts=factsFor(result,f,banks);
 const parentKeys=new Set(parent.items.map(q=>q.key));
 if(!facts||f.items.some(q=>parentKeys.has(q.key))||facts.some(q=>q.bankId!==group.bankId||q.bankVersion!==group.version||!q.concepts.some(c=>c.id===group.section&&c.name===group.name)))return null;
 return {groupKey:group.key,date:f.date,correct:facts.filter(q=>q.marksEarned===q.marksAvailable).length,total:facts.length};
}
module.exports={gapGroups,verifyFollowup};
