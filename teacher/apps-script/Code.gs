/**
 * SB3K private teacher reporting service, v0.3.
 * Install as a SEPARATE Apps Script project, never in the intake receiver.
 * No write operations, no public API, no user-supplied spreadsheet ID.
 */
const REPORT_LIMITS = {submissions:5000,curriculum:25000,responses:50000,receipts:5000,queue:5000,mixedSubmissions:5000,mixedCurriculum:25000,mixedResponses:50000};
const STAGING_TITLE = 'SB3K STAGING — synthetic only';
const REPORT_SPECS = {
  submissions:{name:'Submissions',fields:['Received Timestamp','Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Score','Total Marks','Percentage','Questions Correct','Questions Incorrect','Questions Attempted','Curriculum Outcomes','Submitted Successfully'],optional:['Timer Mode','Session Started','Session Completed','Duration (Seconds)']},
  curriculum:{name:'Curriculum Results',fields:['Session ID','Activity ID','Activity Version','Mode','Student ID','Student Name','Class','Curriculum ID','Curriculum Name','Marks Awarded','Marks Available']},
  responses:{name:'Question Responses',fields:['Session ID','Activity ID','Activity Title','Activity Version','Mode','Student ID','Student Name','Class','Question Number','Question ID','Question Text','Selected Answer','Correct Answer','Correct?','Marks Awarded','Marks Available'],optional:['Question Difficulty','Time Limit (Seconds)','Response Time (Milliseconds)','Timed Out?']},
  receipts:{name:'Submission Receipts',fields:['Session ID','Packet Digest']},
  queue:{name:'Submission Queue',fields:['Session ID','Packet Digest','State'],optional:['Received Timestamp']}
};
// These are separate report families sharing the queue and receipts. Never read
// the snapshot registry or queue payload; the receiver owns snapshot verification.
REPORT_SPECS.mixedSubmissions={name:'Mixed Submissions',fields:[...REPORT_SPECS.submissions.fields,'Timer Mode','Packet Schema','Session Kind','Snapshot ID','Publication ID','Schedule Revision','As Of Date','Content Scope','Requested Weights','Actual Allocation','Requested Count','Selection Shortfall','Revision Difficulty'],optional:['Session Started','Session Completed','Duration (Seconds)']};
REPORT_SPECS.mixedCurriculum={name:'Mixed Curriculum Results',fields:[...REPORT_SPECS.curriculum.fields,'Packet Schema','Snapshot ID','Questions Correct','Questions Attempted','Percentage']};
REPORT_SPECS.mixedResponses={name:'Mixed Question Responses',fields:[...REPORT_SPECS.responses.fields,'Question Difficulty','Time Limit (Seconds)','Response Time (Milliseconds)','Timed Out?','Curriculum IDs','Packet Schema','Snapshot ID','Source Bank ID','Source Bank Version','Source Question ID','Release Date','Allocation Category']};
const MIXED_CATEGORIES_=['current','earlier','previous','personal'];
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
  if(!sheet){if(key==='queue'||key==='receipts')throw Error('Required report tab is missing.');return [];}
  const grid=sheet.properties.gridProperties;
  const width=key==='queue'?4:key==='receipts'?2:grid.columnCount;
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
      try{const wall=new Date(Math.round((v-25569)*86400000)).toISOString().slice(0,23);
      v=Utilities.parseDate(wall,metadata.properties.timeZone,"yyyy-MM-dd'T'HH:mm:ss.SSS").toISOString();}catch(e){v='';}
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
function mixedDate_(v){
  if(typeof v!=='string'||!/^20\d\d-\d\d-\d\d$/.test(v))return false;
  const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;
}
function mixedIdentifier_(v,limit=120){return typeof v==='string'&&v.length<=limit&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(v);}
function allocation_(raw,total){
  try{
    if(typeof raw!=='string'||raw.length>1000)return null;
    const v=JSON.parse(raw);
    return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===4&&MIXED_CATEGORIES_.every(k=>Number.isSafeInteger(v[k])&&v[k]>=0)&&MIXED_CATEGORIES_.reduce((n,k)=>n+v[k],0)===total?v:null;
  }catch(e){return null;}
}
function mixedConsistent_(s,c,p){
  const strict=r=>r.Class==='TEST'&&typeof r['Student ID']==='string'&&/^000[0-9]{2}$/.test(r['Student ID'])&&r['Student Name']==='';
  const match=r=>strict(r)&&r['Packet Schema']==='2.0'&&r['Snapshot ID']===s['Snapshot ID'];
  const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  if(!match(s)||s['Activity ID']!=='mixed-bank-practice'||s['Activity Version']!=='2.0'||s.Mode!=='practice'||s['Session Kind']!=='mixed-bank-practice'||s['Timer Mode']!==''||
    !mixedIdentifier_(s['Snapshot ID'])||!mixedIdentifier_(s['Publication ID'])||!integer(s['Schedule Revision'],1,Number.MAX_SAFE_INTEGER)||
    !mixedDate_(s['As Of Date'])||!['continuous','week','fortnight','term','year','all','topic'].includes(s['Content Scope'])||
    !['any','easy','standard','hard'].includes(s['Revision Difficulty'])||!integer(s['Requested Count'],p.length,500)||
    s['Selection Shortfall']!==s['Requested Count']-p.length||!integer(p.length,1,500)||!integer(c.length,1,500)||
    s['Questions Attempted']!==p.length||s['Curriculum Outcomes']!==c.length||!Number.isFinite(s.Score)||!Number.isFinite(s['Total Marks'])||s.Score<0||s['Total Marks']<=0)return false;
  const weights=allocation_(s['Requested Weights'],100),actual=allocation_(s['Actual Allocation'],p.length);
  if(!weights||!actual||!c.every(match)||!p.every(match))return false;
  const seen=new Set(),ordinals=new Set(),counts=Object.fromEntries(MIXED_CATEGORIES_.map(k=>[k,0])),tags=new Map();
  let correct=0;
  for(const r of p){
    const key=JSON.stringify([r['Source Bank ID'],r['Source Bank Version'],r['Source Question ID']]);
    const category=r['Allocation Category'],earned=r['Marks Awarded'],available=r['Marks Available'],right=r['Correct?']==='Yes';
    if(!mixedIdentifier_(r['Source Bank ID'],100)||!mixedIdentifier_(r['Source Bank Version'],40)||!mixedIdentifier_(r['Source Question ID'],100)||r['Question ID']!==r['Source Question ID']||
      !mixedDate_(r['Release Date'])||r['Release Date']>s['As Of Date']||!MIXED_CATEGORIES_.includes(category)||seen.has(key)||
      !integer(r['Question Number'],1,p.length)||ordinals.has(r['Question Number'])||
      !['easy','standard','hard'].includes(r['Question Difficulty'])||(s['Revision Difficulty']!=='any'&&s['Revision Difficulty']!==r['Question Difficulty'])||
      r['Time Limit (Seconds)']!==''||r['Response Time (Milliseconds)']!==''||r['Timed Out?']!==''||
      !['Yes','No'].includes(r['Correct?'])||typeof r['Selected Answer']!=='string'||typeof r['Correct Answer']!=='string'||right!==(r['Selected Answer']===r['Correct Answer'])||
      !Number.isFinite(available)||available<=0||earned!==(right?available:0)||typeof r['Curriculum IDs']!=='string')return false;
    seen.add(key);ordinals.add(r['Question Number']);counts[category]++;correct+=Number(right);
    const ids=r['Curriculum IDs'].split(', ');
    if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!mixedIdentifier_(id,200)))return false;
    for(const id of ids){const t=tags.get(id)||{earned:0,available:0,correct:0,count:0};t.earned+=earned;t.available+=available;t.correct+=Number(right);t.count++;tags.set(id,t);}
  }
  if(MIXED_CATEGORIES_.some(k=>counts[k]!==actual[k])||tags.size!==c.length||s['Questions Correct']!==correct||
     s['Questions Incorrect']!==p.length-correct||s.Percentage!==Math.round(100*s.Score/s['Total Marks']))return false;
  return c.every(r=>{
    const t=tags.get(r['Curriculum ID']);
    return t&&typeof r['Curriculum Name']==='string'&&r['Curriculum Name'].trim()&&r['Marks Awarded']===t.earned&&r['Marks Available']===t.available&&
      r['Questions Correct']===t.correct&&r['Questions Attempted']===t.count&&r.Percentage===Math.round(100*t.earned/t.available);
  });
}
// A bounded receipt proxy, not authenticated client time or a measurement of recall.
// Missing/uncertain clock data never invalidates ordinary formative marks.
function isoTime_(v){
  if(typeof v!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v))return null;
  const n=Date.parse(v);return Number.isFinite(n)&&new Date(n).toISOString()===(v.includes('.')?v:v.replace(/Z$/,'.000Z'))?n:null;
}
function lagClock_(summary,queue){
  const received=isoTime_(queue['Received Timestamp']),reported=isoTime_(summary['Received Timestamp']);
  const start=isoTime_(summary['Session Started']),completed=isoTime_(summary['Session Completed']),duration=summary['Duration (Seconds)'];
  if(received===null||reported===null||received!==reported)return {'Lag Clock':'receipt-unverified'};
  if(start===null||completed===null||!Number.isSafeInteger(duration)||duration<0)return {'Lag Clock':'missing-client-time'};
  if(start>completed||completed>received||duration!==Math.round((completed-start)/1000)||completed-start>4*60*60*1000)
    return {'Lag Clock':'invalid-chronology'};
  if(received-completed>5*60*1000)return {'Lag Clock':'delayed-receipt'};
  return {'Lag Clock':'receipt-proxy','Lag Start':new Date(start).toISOString(),'Lag Receipt':new Date(received).toISOString()};
}
function projectCompleted_(raw){
  const indexes=Object.fromEntries(Object.keys(REPORT_SPECS).map(k=>[k,grouped_(raw[k]||[])]));
  const duplicateSnapshots=new Set(),snapshots=new Set();
  for(const row of raw.mixedSubmissions||[]){const id=row['Snapshot ID'];if(snapshots.has(id))duplicateSnapshots.add(id);snapshots.add(id);}
  const result={submissions:[],curriculum:[],responses:[],receipts:[],queue:[]};
  let rejected=0,legacy=0,pending=0,mixedCompleted=0;
  const identityFields=['Session ID','Activity ID','Activity Version','Mode','Student ID','Student Name','Class'];
  const sum=(rows,key)=>rows.reduce((a,r)=>a+Number(r[key]),0);
  for(const [id,queued] of indexes.queue){
    if(queued.length!==1){rejected++;continue;}
    const q=queued[0];
    if(q.State==='PENDING'){pending++;continue;}
    const oldS=indexes.submissions.get(id)||[],oldC=indexes.curriculum.get(id)||[],oldP=indexes.responses.get(id)||[];
    const mixedS=indexes.mixedSubmissions.get(id)||[],mixedC=indexes.mixedCurriculum.get(id)||[],mixedP=indexes.mixedResponses.get(id)||[];
    const mixed=Boolean(mixedS.length||mixedC.length||mixedP.length);
    if(mixed&&(oldS.length||oldC.length||oldP.length)){rejected++;continue;}
    const s=mixed?mixedS:oldS,c=mixed?mixedC:oldC,p=mixed?mixedP:oldP,r=indexes.receipts.get(id)||[];
    const summary=s[0];
    const consistent=row=>testIdentity_(row)&&identityFields.every(f=>String(row[f]??'')===String(summary[f]??''));
    if(q.State!=='DONE'||s.length!==1||r.length!==1||!/^[a-f0-9]{64}$/.test(String(q['Packet Digest']))||q['Packet Digest']!==r[0]['Packet Digest']||
      !testIdentity_(summary)||summary['Submitted Successfully']!=='Yes'||!Number.isSafeInteger(Number(summary['Questions Attempted']))||
      p.length!==Number(summary['Questions Attempted'])||c.length!==Number(summary['Curriculum Outcomes'])||p.length<1||
      !p.every(consistent)||!c.every(consistent)||new Set(p.map(x=>String(x['Question Number']))).size!==p.length||
      new Set(c.map(x=>String(x['Curriculum ID']))).size!==c.length||
      sum(p,'Marks Awarded')!==Number(summary.Score)||sum(p,'Marks Available')!==Number(summary['Total Marks'])||
      !p.every(x=>Number(x['Marks Available'])>0&&Number(x['Marks Awarded'])>=0&&Number(x['Marks Awarded'])<=Number(x['Marks Available']))||
      (mixed&&(duplicateSnapshots.has(summary['Snapshot ID'])||!mixedConsistent_(summary,c,p)))){
      rejected++;continue;
    }
    if(mixed)mixedCompleted++;
    const codeOnly=r=>({...r,'Student Name':''});
    const projected=codeOnly(summary);
    if(mixed)Object.assign(projected,lagClock_(summary,q));
    // Do not expose raw claimed timestamps or the duration just used for clock validation.
    for(const field of ['Session Started','Session Completed','Duration (Seconds)'])delete projected[field];
    result.submissions.push(projected);result.curriculum.push(...c.map(codeOnly));result.responses.push(...p.map(codeOnly));
    // Do not send digests, raw packets, device identifiers or spreadsheet ID to browser.
    result.receipts.push({'Session ID':id});result.queue.push({'Session ID':id,State:'DONE'});
  }
  for(const id of new Set([...indexes.submissions.keys(),...indexes.mixedSubmissions.keys()]))if(!indexes.queue.has(id))legacy++;
  return {...result,meta:{source:'private-staging',asOf:new Date().toISOString(),pending,rejected,legacy,mixedCompleted,completed:result.submissions.length}};
}
function getDashboardData(){
  const config=authorisedConfig_();
  const metadata=Sheets.Spreadsheets.get(config.id,{fields:'properties(title,timeZone),sheets(properties(title,gridProperties(rowCount,columnCount)))'});
  if(metadata.properties.title!==STAGING_TITLE)throw Error('Only the synthetic staging workbook is permitted.');
  // Read queue first: newly completed entries after this snapshot wait for next refresh.
  const raw={queue:readProjected_(config.id,metadata,'queue')};
  for(const k of ['submissions','receipts','curriculum','responses','mixedSubmissions','mixedCurriculum','mixedResponses'])raw[k]=readProjected_(config.id,metadata,k);
  return projectCompleted_(raw);
}
