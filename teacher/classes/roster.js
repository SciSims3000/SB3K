/* Code-only roster matching. No storage, network requests or names. */
(function(root){
'use strict';
const code=v=>typeof v==='string'&&/^\d{5}$/.test(v);
const classCode=(v,privateStage=false)=>typeof v==='string'&&(privateStage?v==='TEST':/^TEST(?:-[A-Za-z0-9][A-Za-z0-9_-]{0,30})?$/.test(v));
const key=(c,id)=>JSON.stringify([c,id]);
function csvRows(text){
 if(typeof text!=='string'||text.length>1000000)throw Error('CSV is missing or exceeds the 1 MB limit.');
 text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],cell='',quoted=false,closed=false;
 function finishCell(){row.push(cell);cell='';closed=false}
 function finishRow(){finishCell();if(row.some(x=>x!==''))rows.push(row);row=[];if(rows.length>5001)throw Error('Roster limit: 5000 students.')}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
 if(c===','){finishCell();continue}
 if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finishRow();continue}
 if(closed)throw Error('Unexpected character after a quoted CSV field.');
 if(c==='"'){if(cell!=='')throw Error('Unexpected quote in CSV field.');quoted=true}else cell+=c;
 }
 if(quoted)throw Error('Unclosed quoted CSV field.');if(row.length||cell!==''||closed)finishRow();return rows
}
function parseCSV(text,{defaultClass='',privateStage=false}={}){
 const rows=csvRows(text);if(rows.length<2)throw Error('Include a header and at least one code.');
 const headers=rows.shift().map(v=>v.trim().toLowerCase().replace(/[ _-]+/g,''));
 const idNames=['zipgradeid','studentid','code','id'],classNames=['class','classname','classcode'];
 const idIndex=headers.findIndex(h=>idNames.includes(h)),classIndex=headers.findIndex(h=>classNames.includes(h));
 if(idIndex<0||headers.length!==(classIndex>=0?2:1)||headers.some(h=>!idNames.includes(h)&&!classNames.includes(h)))throw Error('Use a code-only CSV with ZipGrade ID and optional Class. Remove names, external IDs and all other columns before importing.');
 if(classIndex<0&&!classCode(defaultClass,privateStage))throw Error('Enter the synthetic class code for this file.');
 const seen=new Set(),out=[];
 rows.forEach((row,i)=>{if(row.length!==headers.length)throw Error('Row '+(i+2)+': wrong number of columns.');const id=row[idIndex].trim(),cl=classIndex<0?defaultClass:row[classIndex].trim();
 if(!code(id))throw Error('Row '+(i+2)+': ID must contain exactly five digits. Preserve leading zeroes.');if(!classCode(cl,privateStage))throw Error('Row '+(i+2)+': only synthetic TEST class codes are allowed.');const k=key(cl,id);if(seen.has(k))throw Error('Row '+(i+2)+': duplicate code in this class.');seen.add(k);out.push({id,classCode:cl})});return out
}
function merge(roster,incoming,replaceClass=false){const map=new Map(roster.map(r=>[key(r.classCode,r.id),r]));if(replaceClass){const classes=new Set(incoming.map(r=>r.classCode));for(const [k,r] of map)if(classes.has(r.classCode))map.delete(k)}for(const r of incoming)map.set(key(r.classCode,r.id),{id:r.id,classCode:r.classCode});return [...map.values()].sort((a,b)=>a.classCode.localeCompare(b.classCode)||a.id.localeCompare(b.id))}
function sydneyDate(value){const d=new Date(value);if(!Number.isFinite(d.getTime()))return null;const p=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);const get=k=>p.find(x=>x.type===k).value;return get('year')+'-'+get('month')+'-'+get('day')}
function track(roster,accepted,{className,activityId,version,since='',privateStage=false}){
 if(!classCode(className,privateStage)||typeof activityId!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(activityId)||typeof version!=='string'||!version.trim())throw Error('Choose a synthetic class, activity ID and version.');
 if(since&&(!/^\d{4}-\d{2}-\d{2}$/.test(since)||sydneyDate(since+'T12:00:00Z')!==since))throw Error('Invalid start date.');
 const enrolled=roster.filter(r=>r.classCode===className),ids=new Set(enrolled.map(r=>r.id)),matches=new Map();let unmatched=0,invalidDates=0;
 for(const r of accepted){if(r.Class!==className||r['Activity ID']!==activityId||r['Activity Version']!==version||r.Mode!=='homework'||r['Submitted Successfully']!=='Yes')continue;
 const day=sydneyDate(r['Received Timestamp']);if(!day){invalidDates++;continue}if(since&&day<since)continue;
 const id=r['Student ID'];if(!code(id)||!ids.has(id)){unmatched++;continue}
 const earned=Number(r.Score),available=Number(r['Total Marks']);if(!Number.isFinite(earned)||!Number.isFinite(available)||available<=0||earned<0||earned>available){unmatched++;continue}
 const v={id,received:r['Received Timestamp'],session:String(r['Session ID']),earned,available};if(!matches.has(id))matches.set(id,[]);matches.get(id).push(v);
 }
 const rows=enrolled.map(r=>{const found=matches.get(r.id)||[];const latest=found.slice().sort((a,b)=>Date.parse(b.received)-Date.parse(a.received)||b.session.localeCompare(a.session))[0];return {id:r.id,classCode:r.classCode,complete:!!latest,attempts:found.length,latest:latest?latest.received:null,percent:latest?100*latest.earned/latest.available:null}});
 const completed=rows.filter(r=>r.complete).length;return {rows,completed,outstanding:rows.length-completed,total:rows.length,unmatched,invalidDates,percent:rows.length?100*completed/rows.length:null}
}
const api={code,classCode,csvRows,parseCSV,merge,track,sydneyDate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SB3KRoster=api;
})(typeof globalThis!=='undefined'?globalThis:this);
