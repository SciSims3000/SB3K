/* Synthetic, read-only query boundary. Grants are injected server-side, not accepted from clients. */
'use strict';
const {bands}=require('./model.cjs');
const pct=(earned,available)=>available?100*earned/available:null;
const totals=r=>({attempts:r?.attempts||0,questions:r?.questions||0,answered:r?.answered||0,timeouts:r?.timeouts||0,earned:r?.earned||0,available:r?.available||0,percent:pct(r?.earned||0,r?.available||0)});
// Explicit projection: no parent receipt, item IDs, answers or digest crosses the UI boundary.
const followupCounts=f=>Object.fromEntries(['sessions','questions','correct','earned','available','parentQuestions','parentCorrect'].map(k=>[k,f[k]]));
function followupView(f){
 if(!f)return null;
 const concepts=Object.values(f.concepts||{}).map(c=>({bankId:c.bankId,bankVersion:c.bankVersion,id:c.id,name:c.name,...followupCounts(c)})).sort((a,b)=>a.name.localeCompare(b.name)||a.bankId.localeCompare(b.bankId)||a.bankVersion.localeCompare(b.bankVersion));
 if(concepts.length>500)throw Error('Unavailable');
 return {...followupCounts(f),concepts};
}
function createDashboardService(store,grant){
 const years=store.years.slice(),scope=store.scope;
 const permission=JSON.parse(JSON.stringify(grant));
 const requireScope=()=>{if(permission.role!=='synthetic-reader'||['schoolId','cohortId','subject'].some(k=>permission[k]!==scope[k])||!Array.isArray(permission.years)||!Array.isArray(permission.classes))throw Error('Unavailable');};
 function catalogue(){requireScope();return {fictionalOnly:true,years:years.filter(y=>permission.years.includes(y)).map(y=>({year:y,level:7+y-years[0]}))};}
 function readProfile(code,year){
  requireScope();if(typeof code!=='string'||!/^9\d{4}$/.test(code)||!years.includes(year)||!permission.years.includes(year))throw Error('Unavailable');
  // Resolve in selected year only; reused/ambiguous codes never merge.
  const matches=(store.rosterIndex.byCode.get(code)||[]).filter(e=>e.year===year);
  const ids=new Set(matches.map(e=>e.learnerId));
  if(ids.size!==1||matches.some(e=>!permission.classes.includes(e.classCode)))throw Error('Unavailable');
  const id=[...ids][0],required=years.filter(y=>y<=year);
  // Enrolment grants apply even where the learner has no evidence.
  const enrolments=(store.rosterIndex.byLearner.get(id)||[]).filter(e=>e.year<=year);
  if(required.some(y=>!permission.years.includes(y))||enrolments.some(e=>!permission.classes.includes(e.classCode)))throw Error('Unavailable');
  const history=required.map(y=>{
   if(!store.pointers.has(y))return {year:y,level:7+y-years[0],status:'unavailable'};
   const q=store.query(permission,y,id),r=q?.record;
   return {year:y,level:7+y-years[0],status:r?'verified':'no-evidence',...totals(r),followup:followupView(r?.followup),classes:Object.entries(r?.classes||{}).map(([classCode,t])=>({classCode,...totals(t),followup:followupView(t.followup)})),
    enrolments:enrolments.filter(e=>e.year===y).map(({classCode,from,to})=>({classCode,from,to}))};
  });
  const snapshot=store.pointers.get(year);
  if(!snapshot)return {fictionalOnly:true,code,year,history,status:'unavailable',cumulative:null,followup:null,concepts:[]};
  const r=store.query(permission,year,id,{cumulative:true})?.record;
  const concepts=Object.values(r?.concepts||{}).map(c=>({bankId:c.bankId,bankVersion:c.bankVersion,id:c.id,name:c.name,questions:c.questions,earned:c.earned,available:c.available,percent:pct(c.earned,c.available),lagUnknown:c.lagUnknown,lagBlocked:c.lagBlocked,
    lag:bands.map(b=>({band:b,...c.lag[b],percent:pct(c.lag[b].earned,c.lag[b].available)}))})).sort((a,b)=>a.name.localeCompare(b.name)||a.bankId.localeCompare(b.bankId)||a.bankVersion.localeCompare(b.bankVersion));
  if(concepts.length>500)throw Error('Unavailable'); // Provider pagination is a later gate.
  return {fictionalOnly:true,code,year,history,status:r?'verified':'no-evidence',cumulative:totals(r),followup:followupView(r?.followup),concepts,snapshot:snapshot.slice(0,12)};
 }
 const profile=(code,year)=>typeof store.withReadSnapshot==='function'?store.withReadSnapshot(()=>readProfile(code,year)):readProfile(code,year);
 return {catalogue,profile};
}
module.exports={createDashboardService};
