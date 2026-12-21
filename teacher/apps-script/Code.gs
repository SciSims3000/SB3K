/**
 * SB3K private teacher reporting service, v0.1.
 * Install as a SEPARATE Apps Script project, never in the intake receiver.
 * No write operations, no public API, no user-supplied spreadsheet ID.
 */
const REPORT_LIMITS = {submissions:5000,curriculum:25000,responses:50000,receipts:5000,queue:5000};
const STAGING_TITLE = 'SB3K STAGING — synthetic only';
const REPORT_SPECS = {
  submissions:{name:'Submissions',fields:['Received Timestamp','Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Score','Total Marks','Percentage','Questions Correct','Questions Incorrect','Questions Attempted','Curriculum Outcomes','Submitted Successfully']},
  curriculum:{name:'Curriculum Results',fields:['Session ID','Activity ID','Activity Version','Mode','Student ID','Student Name','Class','Curriculum ID','Curriculum Name','Marks Awarded','Marks Available']},
  responses:{name:'Question Responses',fields:['Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Question Number','Question ID','Question Text','Selected Answer','Correct Answer','Correct?','Marks Awarded','Marks Available']},
  receipts:{name:'Submission Receipts',fields:['Session ID','Packet Digest']},
  queue:{name:'Submission Queue',fields:['Session ID','Packet Digest','State']}
};
function authorisedConfig_() {
  const props=PropertiesService.getScriptProperties();
  const owner=String(props.getProperty('SB3K_TEACHER_EMAIL')||'').trim().toLowerCase();
  const active=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  const effective=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
  const id=String(props.getProperty('SB3K_REPORTING_SPREADSHEET_ID')||'').trim();
  // No active email, unauthorised identity or wrong environment: fail closed.
  if(!owner||active!==owner||effective!==owner||!id||props.getProperty('SB3K_REPORTING_ENVIRONMENT')!=='staging')
    throw Error('Teacher reporting is not authorised or configured.');
  return {id};
}
function doGet(){
  try {authorisedConfig_();return HtmlService.createHtmlOutputFromFile('Dashboard').setTitle('SB3K | Private staging teacher dashboard');}
  catch(e){return HtmlService.createHtmlOutput('<h2>Teacher reporting unavailable</h2><p>Sign in with the authorised staging owner account.</p>');}
}
function readProjected_(ss,key){
  const spec=REPORT_SPECS[key], sheet=ss.getSheetByName(spec.name);
  if(!sheet)throw Error('Required report tab is missing.');
  // Queue payloads are NEVER read: only its first three tracking columns.
  const width=key==='queue'?3:sheet.getLastColumn(),rowCount=sheet.getLastRow();
  if(width<1||width>100||rowCount<1||rowCount-1>REPORT_LIMITS[key])throw Error('Report exceeds private staging read limits.');
  const headers=sheet.getRange(1,1,1,width).getValues()[0].map(v=>String(v).trim());
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length||spec.fields.some(f=>!headers.includes(f)))throw Error('Report schema does not match.');
  const indices=spec.fields.map(f=>headers.indexOf(f));
  if(rowCount===1)return [];
  const rows=sheet.getRange(2,1,rowCount-1,width).getValues();
  return rows.filter(row=>row[headers.indexOf('Session ID')]).map(row=>Object.fromEntries(spec.fields.map((f,i)=>{
    const v=row[indices[i]];
    return [f,v instanceof Date?v.toISOString():v];
  })));
}
function grouped_(rows){
  const out=new Map();
  for(const r of rows){const id=String(r['Session ID']);if(!out.has(id))out.set(id,[]);out.get(id).push(r);}
  return out;
}
function testIdentity_(r){
  return r.Class==='TEST'&&(/^Synthetic(?:\b|$)/i.test(String(r['Student Name']||''))||(String(r['Student ID'])==='00000'&&!r['Student Name']));
}
function projectCompleted_(raw){
  const indexes=Object.fromEntries(Object.keys(raw).map(k=>[k,grouped_(raw[k])]));
  const result={submissions:[],curriculum:[],responses:[],receipts:[],queue:[]};
  let rejected=0,legacy=0,pending=0;
  const identityFields=['Session ID','Activity ID','Activity Version','Mode','Student ID','Student Name','Class'];
  const sum=(rows,key)=>rows.reduce((a,r)=>a+Number(r[key]),0);
  for(const [id,queued] of indexes.queue){
    if(queued.length!==1){rejected++;continue;}
    const q=queued[0];
    if(q.State==='PENDING'){pending++;continue;}
    const s=indexes.submissions.get(id)||[],r=indexes.receipts.get(id)||[],c=indexes.curriculum.get(id)||[],p=indexes.responses.get(id)||[];
    const summary=s[0];
    const consistent=row=>testIdentity_(row)&&identityFields.every(f=>String(row[f]??'')===String(summary[f]??''));
    if(q.State!=='DONE'||s.length!==1||r.length!==1||!/^[a-f0-9]{64}$/.test(String(q['Packet Digest']))||q['Packet Digest']!==r[0]['Packet Digest']||
      !testIdentity_(summary)||summary['Submitted Successfully']!=='Yes'||!Number.isSafeInteger(Number(summary['Questions Attempted']))||
      p.length!==Number(summary['Questions Attempted'])||c.length!==Number(summary['Curriculum Outcomes'])||p.length<1||
      !p.every(consistent)||!c.every(consistent)||new Set(p.map(x=>String(x['Question Number']))).size!==p.length||
      new Set(c.map(x=>String(x['Curriculum ID']))).size!==c.length||
      sum(p,'Marks Awarded')!==Number(summary.Score)||sum(p,'Marks Available')!==Number(summary['Total Marks'])||
      !p.every(x=>Number(x['Marks Available'])>0&&Number(x['Marks Awarded'])>=0&&Number(x['Marks Awarded'])<=Number(x['Marks Available']))){
      rejected++;continue;
    }
    result.submissions.push(summary);result.curriculum.push(...c);result.responses.push(...p);
    // Do not send digests, raw packets, device identifiers or spreadsheet ID to browser.
    result.receipts.push({'Session ID':id});result.queue.push({'Session ID':id,State:'DONE'});
  }
  for(const id of indexes.submissions.keys())if(!indexes.queue.has(id))legacy++;
  return {...result,meta:{source:'private-staging',asOf:new Date().toISOString(),pending,rejected,legacy,completed:result.submissions.length}};
}
function getDashboardData(){
  const config=authorisedConfig_();
  const ss=SpreadsheetApp.openById(config.id);
  if(ss.getName()!==STAGING_TITLE)throw Error('Only the synthetic staging workbook is permitted.');
  // Read queue first: newly completed entries after this snapshot wait for next refresh.
  const raw={queue:readProjected_(ss,'queue')};
  for(const k of ['submissions','receipts','curriculum','responses'])raw[k]=readProjected_(ss,k);
  return projectCompleted_(raw);
}
