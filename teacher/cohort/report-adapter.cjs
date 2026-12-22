/* Offline trusted-side adapter for verified mixed report rows. No browser input or live Sheets access. */
'use strict';
const {fixtureEnvelope,localDate,digest}=require('./model.cjs');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../apps-script/Code.gs'),'utf8');
const projector=vm.runInNewContext(code+'\n;projectCompleted_;',{Date});
const iso=v=>new Date(v).toISOString();
// Explicit fixture-only mapping from TEST source identity & date to approved destination enrolment.
// Never infer that a staging code is a real learner, and never use a browser-projected report.
function importMixedReports(raw,store,mappings){
 if(!Array.isArray(mappings)||mappings.some(m=>m.sourceClass!=='TEST'||!/^000\d{2}$/.test(m.sourceCode)||!/^9\d{4}$/.test(m.code)||!/^SYNTH-/.test(m.classCode)||!/^20\d\d-\d\d-\d\d$/.test(m.from)||!/^20\d\d-\d\d-\d\d$/.test(m.to)||m.from>m.to))throw Error('Explicit fictional mapping required.');
 const report=projector(raw),accepted=[],excluded=[];
 const group=rows=>{const index=new Map();for(const r of rows){const id=r['Session ID'];if(!index.has(id))index.set(id,[]);index.get(id).push(r);}return index;};
 const receiptIndex=group(raw.receipts||[]),conceptIndex=group(report.curriculum),responseIndex=group(report.responses);
 for(const s of report.submissions){
  const id=s['Session ID'];
  if(s['Packet Schema']!=='2.0'){excluded.push({reason:'legacy-no-item-tag-mapping'});continue;}
  try{
   const received=iso(s['Received Timestamp']),date=localDate(Date.parse(received)),year=Number(date.slice(0,4));
   const matches=mappings.filter(m=>m.sourceCode===s['Student ID']&&m.sourceClass===s.Class&&m.from<=date&&m.to>=date);
   if(matches.length!==1)throw Error('No unique approved fixture mapping.');
   const m=matches[0],all=store.yearPartitions(year).filter(p=>p.from<=date&&p.to>=date);
   // Explicit routing needed if dates overlap; the reference adapter never guesses.
   if(all.length!==1)throw Error('No unique fixture partition.');
   const receipt=receiptIndex.get(id)[0]['Packet Digest'];
   const names=new Map((conceptIndex.get(id)||[]).map(r=>[r['Curriculum ID'],r['Curriculum Name']]));
   const responses=(responseIndex.get(id)||[]).sort((a,b)=>a['Question Number']-b['Question Number']).map(r=>({
    ordinal:r['Question Number'],bankId:r['Source Bank ID'],bankVersion:r['Source Bank Version'],itemId:r['Source Question ID'],
    marksAvailable:r['Marks Available'],marksEarned:r['Marks Awarded'],answered:true,
    concepts:r['Curriculum IDs'].split(', ').map(id=>({id,name:names.get(id)}))
   }));
   const event={schema:1,...store.scope,sessionId:'SYNTH-R-'+digest(id).slice(0,60).toUpperCase(),sourceReceiptDigest:receipt,year,code:m.code,classCode:m.classCode,received,clock:s['Lag Clock']==='receipt-proxy'?'receipt-proxy':'unknown',start:s['Lag Clock']==='receipt-proxy'?s['Lag Start']:null,responses};
   accepted.push(store.accept(all[0].id,fixtureEnvelope(event)));
  }catch(e){excluded.push({reason:e.message});}
 }
 return {accepted:accepted.length,retries:accepted.filter(r=>r.retry).length,excluded:excluded.length,sourceRejected:report.meta.rejected,sourcePending:report.meta.pending,sourceLegacy:report.meta.legacy,reasons:excluded.map(e=>e.reason)};
}
module.exports={importMixedReports};
