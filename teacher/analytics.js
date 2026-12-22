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
function select(model,filters){
  let rows=model.accepted.filter(r=>(!filters.className||r.Class===filters.className)&&(!filters.activity||activityKey(r)===filters.activity)&&(!filters.mode||r.Mode===filters.mode));
  if(filters.attempts!=='all'){
    rows=[...group(rows,r=>JSON.stringify([identity(r),activityKey(r),r.Mode])).values()].map(g=>g.slice().sort(chronological).at(-1));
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
  const questions=[...group(q,r=>JSON.stringify([activityKey(r),r['Question ID']])).values()].map(g=>{
    const wrong=g.filter(r=>r['Correct?']==='No'),otherWrong=wrong.filter(r=>!measured.get(r)?.timeout),answers=[...group(otherWrong,r=>r['Selected Answer']).entries()].map(([answer,rs])=>({answer,count:rs.length})).sort((a,b)=>b.count-a.count||String(a.answer).localeCompare(String(b.answer)));
    return {activity:g[0]['Activity Title'],id:g[0]['Question ID'],question:g[0]['Question Text'],n:g.length,wrong:wrong.length,otherWrong:otherWrong.length,...timedStats(g),correctAnswer:g[0]['Correct Answer'],answers,...aggregate(g)};
  }).sort((a,b)=>a.percent-b.percent||b.n-a.n||a.id.localeCompare(b.id));
  const timingByMode=['normal','turbo','insane'].map(mode=>({mode,limit:timerLimits[mode],...timedStats(q.filter(r=>modes.get(session(r))===mode))})).filter(t=>t.timedCount||t.unrecorded);
  const difficulties=['easy','standard','hard','unspecified'].map(level=>{
    const g=q.filter(r=>difficulty(r)===level);return {level,n:g.length,...aggregate(g),...timedStats(g)};
  }).filter(d=>d.n);
  const students=[...group(rows,identity).entries()].map(([key,g])=>({key,name:g[0]['Student ID'],className:g[0].Class,id:g[0]['Student ID'],attempts:g.length,latest:g[0]['Received Timestamp'],rows:g,...aggregate(g,'Score','Total Marks')})).sort((a,b)=>a.name.localeCompare(b.name)||a.className.localeCompare(b.className));
  return {rows,concepts,classes,questions,students,timing:timedStats(q),timingByMode,difficulties,studentCount:students.length,attemptCount:rows.length,...aggregate(rows,'Score','Total Marks')};
}
function csv(rows){
  const fields=['Session ID','Received Timestamp','Activity ID','Activity Title','Activity Version','Mode','Student ID','Class','Score','Total Marks','Percentage'];
  const cell=x=>{let v=String(x??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(v)||/^\d{5}$/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"';};
  return [fields.map(cell).join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n');
}
const api={completed,select,pct,identity,activityKey,session,csv,timing};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SB3KAnalytics=api;
})(typeof globalThis!=='undefined'?globalThis:this);
