/**
 * SB3K private teacher reporting service, v0.1.
 * Install as a SEPARATE Apps Script project, never in the intake receiver.
 * No write operations, no public API, no user-supplied spreadsheet ID.
 */
const REPORT_LIMITS = {submissions:5000,curriculum:25000,responses:50000,receipts:5000,queue:5000};
const STAGING_TITLE = 'SB3K STAGING — synthetic only';
const REPORT_SPECS = {
  submissions:{name:'Submissions',fields:['Received Timestamp','Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Score','Total Marks','Percentage','Questions Correct','Questions Incorrect','Questions Attempted','Curriculum Outcomes','Submitted Successfully'],optional:['Timer Mode']},
  curriculum:{name:'Curriculum Results',fields:['Session ID','Activity ID','Activity Version','Mode','Student ID','Student Name','Class','Curriculum ID','Curriculum Name','Marks Awarded','Marks Available']},
  responses:{name:'Question Responses',fields:['Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Question Number','Question ID','Question Text','Selected Answer','Correct Answer','Correct?','Marks Awarded','Marks Available'],optional:['Question Difficulty','Time Limit (Seconds)','Response Time (Milliseconds)','Timed Out?']},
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
function columnName_(n){
  let out='';while(n>0){n--;out=String.fromCharCode(65+n%26)+out;n=Math.floor(n/26);}return out;
}
function readProjected_(id,metadata,key){
  const spec=REPORT_SPECS[key], sheet=metadata.sheets.find(s=>s.properties.title===spec.name);
  if(!sheet)throw Error('Required report tab is missing.');
  const grid=sheet.properties.gridProperties;
  const width=key==='queue'?3:key==='receipts'?2:grid.columnCount;
  // Refuse oversized grids rather than silently truncating records.
  if(width<1||width>100||grid.rowCount<1||grid.rowCount>REPORT_LIMITS[key]+1)throw Error('Report exceeds private staging read limits.');
  const range="'"+spec.name+"'!A1:"+columnName_(width)+grid.rowCount;
  const values=Sheets.Spreadsheets.Values.get(id,range,{valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'}).values||[];
  const headers=(values[0]||[]).map(v=>String(v).trim());
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length||spec.fields.some(f=>!headers.includes(f)))throw Error('Report schema does not match.');
  const fields=[...spec.fields,...(spec.optional||[]).filter(f=>headers.includes(f))];
  const indices=fields.map(f=>headers.indexOf(f));
  return values.slice(1).filter(row=>row[headers.indexOf('Session ID')]).map(row=>Object.fromEntries(fields.map((f,i)=>{
    let v=row[indices[i]]??'';
    // Date serials represent local wall time in the spreadsheet timezone.
    if(f==='Received Timestamp'&&typeof v==='number'){
      const wall=new Date(Math.round((v-25569)*86400000)).toISOString().slice(0,19);
      v=Utilities.parseDate(wall,metadata.properties.timeZone,"yyyy-MM-dd'T'HH:mm:ss").toISOString();
    }
    return [f,v];
  })));
}
function grouped_(rows){
  const out=new Map();
  for(const r of rows){const id=String(r['Session ID']);if(!out.has(id))out.set(id,[]);out.get(id).push(r);}
  return out;
}
function testIdentity_(r){
  return r.Class==='TEST'&&typeof r['Student ID']==='string'&&/^\d{5}$/.test(r['Student ID'])&&(/^Synthetic(?:\b|$)/i.test(String(r['Student Name']||''))||(/^000\d{2}$/.test(r['Student ID'])&&!r['Student Name']));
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
    const codeOnly=r=>({...r,'Student Name':''});
    result.submissions.push(codeOnly(summary));result.curriculum.push(...c.map(codeOnly));result.responses.push(...p.map(codeOnly));
    // Do not send digests, raw packets, device identifiers or spreadsheet ID to browser.
    result.receipts.push({'Session ID':id});result.queue.push({'Session ID':id,State:'DONE'});
  }
  for(const id of indexes.submissions.keys())if(!indexes.queue.has(id))legacy++;
  return {...result,meta:{source:'private-staging',asOf:new Date().toISOString(),pending,rejected,legacy,completed:result.submissions.length}};
}
function getDashboardData(){
  const config=authorisedConfig_();
  const metadata=Sheets.Spreadsheets.get(config.id,{fields:'properties(title,timeZone),sheets(properties(title,gridProperties(rowCount,columnCount)))'});
  if(metadata.properties.title!==STAGING_TITLE)throw Error('Only the synthetic staging workbook is permitted.');
  // Read queue first: newly completed entries after this snapshot wait for next refresh.
  const raw={queue:readProjected_(config.id,metadata,'queue')};
  for(const k of ['submissions','receipts','curriculum','responses'])raw[k]=readProjected_(config.id,metadata,k);
  return projectCompleted_(raw);
}
