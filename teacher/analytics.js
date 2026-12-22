/* Independent, read-only analytics for verified receiver report rows. */
(function(root){
'use strict';
const pct=(earned,available)=>available>0?100*earned/available:null;
const sum=(rows,k)=>rows.reduce((a,r)=>a+Number(r[k]||0),0);
const group=(rows,key)=>{const m=new Map();for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;};
const identity=r=>JSON.stringify([r['Class'],r['Student ID']]);
const codeIdentity=r=>typeof r['Student ID']==='string'&&/^\d{5}$/.test(r['Student ID'])&&typeof r.Class==='string'&&r.Class.trim()!=='';
const activityKey=r=>JSON.stringify([r['Activity ID'],r['Activity Version']||'']);
const session=r=>r['Session ID'];
const isMixed=r=>r['Packet Schema']==='2.0';
const categories=['current','earlier','previous','personal'];
const scopeLabels={continuous:'Continuous retrieval',week:'This week',fortnight:'This fortnight',term:'This term',year:'This year',all:'All released learning',topic:'Topic focus',legacy:'Single-bank / unknown scope'};
const weightsKey=r=>{try{const w=JSON.parse(r['Requested Weights']);return categories.map(k=>w[k]);}catch{return null;}};
const latestKey=r=>JSON.stringify([identity(r),activityKey(r),r.Mode,...(isMixed(r)?[r['Publication ID'],r['Schedule Revision'],r['Content Scope'],r['Revision Difficulty'],r['Requested Count'],weightsKey(r)]:[])]);
const questionKey=r=>isMixed(r)?JSON.stringify(['mixed',r['Source Bank ID'],r['Source Bank Version'],r['Source Question ID']]):JSON.stringify(['legacy',activityKey(r),r['Question ID']]);
function retrievalSummary(rows,model){
  const all=rows.flatMap(r=>model.responses.get(session(r))||[]);
  const byCategory=categories.map(category=>{
    const q=all.filter(r=>isMixed(r)&&r['Allocation Category']===category);
    const earned=sum(q,'Marks Awarded'),available=sum(q,'Marks Available');
    return {category,n:q.length,correct:q.filter(r=>r['Correct?']==='Yes').length,earned,available,percent:pct(earned,available)};
  });
  const known=byCategory.reduce((n,c)=>n+c.n,0);
  return {categories:byCategory,known,unknown:all.length-known,attempts:rows.filter(isMixed).length,total:all.length};
}
const chronological=(a,b)=>String(a['Received Timestamp']).localeCompare(String(b['Received Timestamp']))||String(session(a)).localeCompare(String(session(b)));
function completed(data){
  const summaries=group(data.submissions,session),receipts=group(data.receipts,session),curriculum=group(data.curriculum,session),responses=group(data.responses,session);
  const done=new Set(data.queue.filter(r=>r.State==='DONE').map(session));
  const queueIds=new Set(data.queue.map(session));
  const accepted=[];let excluded=0;
  for(const [id,rows] of summaries){
    const s=rows[0],c=curriculum.get(id)||[],q=responses.get(id)||[];
    const valid=codeIdentity(s)&&rows.length===1&&receipts.get(id)?.length===1&&(!queueIds.has(id)||done.has(id))&&
      s['Submitted Successfully']==='Yes'&&q.length===Number(s['Questions Attempted'])&&c.length===Number(s['Curriculum Outcomes'])&&
      new Set(q.map(r=>r['Question Number'])).size===q.length&&new Set(c.map(r=>r['Curriculum ID'])).size===c.length&&
      sum(q,'Marks Awarded')===Number(s.Score)&&sum(q,'Marks Available')===Number(s['Total Marks']);
    if(valid)accepted.push({...s,'Student Name':''});else excluded+=rows.length;
  }
  return {accepted,excluded,pending:data.queue.filter(r=>r.State==='PENDING').length,curriculum,responses};
}
const timerLimits={normal:30,turbo:15,insane:5};
const difficulty=r=>['easy','standard','hard'].includes(r['Question Difficulty'])?r['Question Difficulty']:'unspecified';
function timing(row,mode){
  const limit=timerLimits[mode],ms=row['Response Time (Milliseconds)'],out=row['Timed Out?'];
  if(!Number.isInteger(limit)||row['Time Limit (Seconds)']!==limit||!Number.isSafeInteger(ms)||ms<0)return null;
  if(out==='Yes'&&ms===limit*1000&&row['Correct?']==='No'&&row['Marks Awarded']===0&&row['Selected Answer']==='[Time expired]')return {mode,ms,timeout:true};
  if(out==='No'&&ms<limit*1000)return {mode,ms,timeout:false};
  return null;
}
function median(values){
  const a=values.slice().sort((a,b)=>a-b),i=Math.floor(a.length/2);
  return !a.length?null:a.length%2?a[i]:(a[i-1]+a[i])/2;
}
function validEvidence(c,r){
  const earned=c['Marks Awarded'],available=c['Marks Available'];
  return ['Curriculum ID','Curriculum Name'].every(k=>typeof c[k]==='string'&&c[k].trim())&&
        ['Session ID','Activity ID','Activity Version','Mode','Student ID','Class'].every(k=>String(c[k]??'')===String(r[k]??''))&&
        Number.isFinite(earned)&&Number.isFinite(available)&&available>0&&earned>=0&&earned<=available&&
        earned<=Number(r.Score)&&available<=Number(r['Total Marks']);
}
// A revision prompt is descriptive, not a prediction of mastery.
function revisionPlan(rows,model){
  const evidence=[],usable=new Set();
  let invalidRows=0,timeouts=0,timedCount=0;
  for(const r of rows){
    const id=session(r);
    for(const c of model.curriculum.get(id)||[]){
      if(!validEvidence(c,r)){invalidRows++;continue;}
      evidence.push(c);usable.add(id);
    }
    for(const q of model.responses.get(id)||[]){
      const t=timing(q,r['Timer Mode']);if(t){timedCount++;if(t.timeout)timeouts++;}
    }
  }
  const concepts=[...group(evidence,c=>JSON.stringify([c['Curriculum ID'],c['Curriculum Name']])).values()].map(g=>{
    const earned=sum(g,'Marks Awarded'),available=sum(g,'Marks Available'),percent=pct(earned,available),attempts=new Set(g.map(session)).size;
    return {id:g[0]['Curriculum ID'],name:g[0]['Curriculum Name'],earned,available,percent,attempts,
      limited:attempts<2||available<3,priority:percent<50?'review':percent<75?'consolidate':'maintain'};
  }).sort((a,b)=>a.percent-b.percent||b.available-a.available||a.id.localeCompare(b.id)||a.name.localeCompare(b.name));
  const flagged=concepts.filter(c=>c.priority!=='maintain');
  return {concepts,focus:flagged.slice(0,3),flagged:flagged.length,coveredAttempts:usable.size,attemptCount:rows.length,invalidRows,timeouts,timedCount};
}
// Group the already-filtered individual evidence, not raw sessions or the top-three cap.
function interventionGroups(students){
  const classes=new Map(),groups=new Map(),flaggedStudents=new Set();
  let withoutEvidence=0;
  for(const s of students){
    classes.set(s.className,(classes.get(s.className)||0)+1);
    if(!s.revision.concepts.length)withoutEvidence++;
    for(const c of s.revision.concepts){
      const key=JSON.stringify([s.className,c.id,c.name]);
      if(!groups.has(key))groups.set(key,{className:s.className,id:c.id,name:c.name,assessed:0,members:[]});
      const g=groups.get(key);g.assessed++;
      if(c.priority!=='maintain'){
        g.members.push({code:s.id,priority:c.priority,earned:c.earned,available:c.available,percent:c.percent,attempts:c.attempts,limited:c.limited});
        flaggedStudents.add(s.key);
      }
    }
  }
  const result=[...groups.values()].filter(g=>g.members.length).map(g=>{
    const members=g.members.sort((a,b)=>a.percent-b.percent||b.available-a.available||a.code.localeCompare(b.code));
    return {...g,members,flagged:members.length,revisit:members.filter(m=>m.priority==='review').length,consolidate:members.filter(m=>m.priority==='consolidate').length,limited:members.filter(m=>m.limited).length,unassessed:classes.get(g.className)-g.assessed};
  }).sort((a,b)=>a.className.localeCompare(b.className)||b.revisit-a.revisit||b.flagged-a.flagged||a.id.localeCompare(b.id)||a.name.localeCompare(b.name));
  return {groups:result,flaggedStudents:flaggedStudents.size,withoutEvidence,memberCount:result.reduce((n,g)=>n+g.flagged,0)};
}
// First and latest valid observations, not a claim of equivalent tests or causal improvement.
function progressHistory(rows,model){
  const histories=new Map(),pairs=[],identities=new Set();
  let undated=0,single=0,tied=0;
  for(const r of rows){
    const date=r['Received Timestamp'],ms=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(date)?Date.parse(date):NaN;
    const dated=Number.isFinite(ms)&&new Date(ms).toISOString()===(date.includes('.')?date:date.replace(/Z$/,'.000Z'));
    for(const c of model.curriculum.get(session(r))||[]){
      if(!validEvidence(c,r))continue;
      const key=JSON.stringify([identity(r),c['Curriculum ID'],c['Curriculum Name']]);
      if(!histories.has(key))histories.set(key,{className:r.Class,code:r['Student ID'],id:c['Curriculum ID'],name:c['Curriculum Name'],observations:[],unknownDate:false});
      const h=histories.get(key);
      if(!dated){undated++;h.unknownDate=true;continue;}
      const earned=c['Marks Awarded'],available=c['Marks Available'];
      h.observations.push({ms,date,activityId:r['Activity ID'],activity:r['Activity Title'],version:r['Activity Version']||'',mode:r.Mode,timer:r['Timer Mode']||'',mixed:isMixed(r),scope:r['Content Scope']||'',earned,available,percent:pct(earned,available)});
    }
  }
  let unorderable=0;
  for(const h of histories.values()){
    // If a valid observation is undated, do not claim the remaining endpoints are first/latest.
    if(h.unknownDate){unorderable++;continue;}
    const obs=h.observations.sort((a,b)=>a.ms-b.ms);
    if(obs.length<2){single++;continue;}
    const first=obs[0],last=obs.at(-1);
    if(first.ms===obs[1].ms||last.ms===obs.at(-2).ms){tied++;continue;}
    const context=!first.mixed&&!last.mixed&&['activityId','version','mode','timer','available'].every(k=>first[k]===last[k])?'same':'different';
    const difference=last.percent-first.percent,delta=Math.abs(difference)<1e-9?0:difference;
    pairs.push({className:h.className,code:h.code,id:h.id,name:h.name,first,last,context,delta,observations:obs.length,limited:first.available<3||last.available<3});
    identities.add(JSON.stringify([h.className,h.code]));
  }
  const mean=(g,fn)=>g.reduce((n,p)=>n+fn(p),0)/g.length;
  const groups=[...group(pairs,p=>JSON.stringify([p.className,p.id,p.name,p.context])).values()].map(g=>({
    className:g[0].className,id:g[0].id,name:g[0].name,context:g[0].context,n:g.length,first:mean(g,p=>p.first.percent),last:mean(g,p=>p.last.percent),delta:mean(g,p=>p.delta),
    higher:g.filter(p=>p.delta>0).length,lower:g.filter(p=>p.delta<0).length,unchanged:g.filter(p=>p.delta===0).length,limited:g.filter(p=>p.limited).length,
    members:g.sort((a,b)=>a.delta-b.delta||a.code.localeCompare(b.code))
  })).sort((a,b)=>a.className.localeCompare(b.className)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)||b.context.localeCompare(a.context));
  return {groups,pairCount:pairs.length,students:identities.size,single,tied,undated,unorderable};
}
function select(model,filters){
  const history=model.accepted.filter(r=>(!filters.className||r.Class===filters.className)&&(!filters.activity||activityKey(r)===filters.activity)&&(!filters.mode||r.Mode===filters.mode)&&(!filters.scope||(filters.scope==='legacy'?!isMixed(r):isMixed(r)&&r['Content Scope']===filters.scope)));
  let rows=history.slice();
  if(filters.attempts!=='all'){
    rows=[...group(rows,latestKey).values()].map(g=>g.slice().sort(chronological).at(-1));
  }
  rows.sort((a,b)=>chronological(b,a));
  const c=rows.flatMap(r=>model.curriculum.get(session(r))||[]),q=rows.flatMap(r=>model.responses.get(session(r))||[]);
  const modes=new Map(rows.map(r=>[session(r),r['Timer Mode']]));
  const measured=new Map(q.map(r=>[r,timing(r,modes.get(session(r)))]));
  const timedStats=g=>{
    const valid=g.map(r=>measured.get(r)).filter(Boolean),submitted=valid.filter(t=>!t.timeout),timeouts=valid.length-submitted.length;
    return {timedCount:valid.length,timeouts,timeoutRate:pct(timeouts,valid.length),unrecorded:g.length-valid.length,submittedTimed:submitted.length,medianMs:median(submitted.map(t=>t.ms))};
  };
  const aggregate=(g,earned='Marks Awarded',available='Marks Available')=>({earned:sum(g,earned),available:sum(g,available),percent:pct(sum(g,earned),sum(g,available))});
  const concepts=[...group(c,r=>JSON.stringify([r['Curriculum ID'],r['Curriculum Name']])).values()].map(g=>({id:g[0]['Curriculum ID'],name:g[0]['Curriculum Name'],attempts:new Set(g.map(session)).size,...aggregate(g)})).sort((a,b)=>a.percent-b.percent||a.name.localeCompare(b.name));
  const classes=[...group(rows,r=>r.Class).entries()].map(([name,g])=>({name,students:new Set(g.map(identity)).size,attempts:g.length,...aggregate(g,'Score','Total Marks')})).sort((a,b)=>a.name.localeCompare(b.name));
  const questions=[...group(q,questionKey).values()].map(g=>{
    const wrong=g.filter(r=>r['Correct?']==='No'),otherWrong=wrong.filter(r=>!measured.get(r)?.timeout),answers=[...group(otherWrong,r=>r['Selected Answer']).entries()].map(([answer,rs])=>({answer,count:rs.length})).sort((a,b)=>b.count-a.count||String(a.answer).localeCompare(String(b.answer)));
    return {activity:isMixed(g[0])?g[0]['Source Bank ID']+' · v'+g[0]['Source Bank Version']+' (mixed retrieval)':g[0]['Activity Title'],id:g[0]['Question ID'],question:g[0]['Question Text'],n:g.length,wrong:wrong.length,otherWrong:otherWrong.length,...timedStats(g),correctAnswer:g[0]['Correct Answer'],answers,...aggregate(g)};
  }).sort((a,b)=>a.percent-b.percent||b.n-a.n||a.id.localeCompare(b.id));
  const timingByMode=['normal','turbo','insane'].map(mode=>({mode,limit:timerLimits[mode],...timedStats(q.filter(r=>modes.get(session(r))===mode))})).filter(t=>t.timedCount||t.unrecorded);
  const difficulties=['easy','standard','hard','unspecified'].map(level=>{
    const g=q.filter(r=>difficulty(r)===level);return {level,n:g.length,...aggregate(g),...timedStats(g)};
  }).filter(d=>d.n);
  const historyByStudent=group(history,identity);
  const students=[...group(rows,identity).entries()].map(([key,g])=>({key,name:g[0]['Student ID'],className:g[0].Class,id:g[0]['Student ID'],attempts:g.length,latest:g[0]['Received Timestamp'],rows:g,effort:retrievalSummary(historyByStudent.get(key)||[],model).total,retrieval:retrievalSummary(g,model),revision:revisionPlan(g,model),...aggregate(g,'Score','Total Marks')})).sort((a,b)=>a.name.localeCompare(b.name)||a.className.localeCompare(b.className));
  return {rows,concepts,classes,questions,students,effort:retrievalSummary(history,model).total,retrieval:retrievalSummary(rows,model),interventions:interventionGroups(students),progress:progressHistory(history,model),timing:timedStats(q),timingByMode,difficulties,studentCount:students.length,attemptCount:rows.length,...aggregate(rows,'Score','Total Marks')};
}
function csv(rows){
  const fields=['Session ID','Received Timestamp','Activity ID','Activity Title','Activity Version','Mode','Student ID','Class','Score','Total Marks','Percentage','Packet Schema','Content Scope','Publication ID','Schedule Revision','As Of Date','Requested Count','Selection Shortfall'];
  const cell=x=>{let v=String(x??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(v)||/^\d{5}$/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
  return [fields.map(cell).join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n');
}
const api={completed,select,pct,identity,activityKey,session,csv,timing,retrievalSummary,scopeLabels,isMixed};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SB3KAnalytics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
