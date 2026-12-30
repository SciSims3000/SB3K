'use strict';
// Trusted, read-only source configuration. Never accept a Drive ID/URL from a teacher request.
const {activity}=require('./questions.cjs'),{headers,parseBank}=require('./bank-import.cjs'),crypto=require('node:crypto');
const subjectNames={science:'Science',maths:'Mathematics',pe:'PDHPE',history:'History',music:'Music',tas:'TAS'};
const demoSources=Object.freeze(Object.entries(subjectNames).map(([subject,name])=>Object.freeze({id:'SYNTH-SHEET-'+subject,subject,title:'Year 7 '+name+' shared spreadsheet',fileId:'SYNTH-FILE-'+subject,driveId:'SYNTH-DRIVE',parentId:'SYNTH-FOLDER-'+subject,sheetId:0,tab:'Questions'})));
const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
function rowsToText(rows){
 if(!Array.isArray(rows)||rows.length>502)throw Error('Question table exceeds the template range.');
 const lines=[];let bytes=0;
 for(const [i,row] of rows.entries()){
  if(!Array.isArray(row)||row.length>13||row.some(c=>typeof c!=='string'&&typeof c!=='number'||typeof c==='number'&&!Number.isFinite(c)))throw Error('Invalid spreadsheet cell.');
  if(i>=501&&row.some(c=>String(c).trim())||row.length===13&&String(row[12]).trim())throw Error('Use at most 500 questions and exactly the 12 template columns.');
  if(i>=501)continue;
  const cols=Array.from({length:12},(_,j)=>row[j]??'');if(!cols.some(c=>String(c).trim()))continue;
  const line=cols.map((c,j)=>i===0?String(c):'"'+String(c).replace(/"/g,'""')+'"').join('\t');bytes+=Buffer.byteLength(line)+1;if(bytes>2_000_000)throw Error('Question table is too large.');
  lines.push(line);
 }
 return lines.join('\n');
}
function readSnapshot(source,response){
 if(!response||typeof response.revision!=='string'||!response.revision||response.revision.length>200)throw Error('Missing source revision.');
 const text=rowsToText(response.rows),p=parseBank(text);
 const contentDigest=p.errors.length?null:digest({title:source.title,questions:p.questions});
 return {text,revision:response.revision,digest:contentDigest,errors:p.errors,questions:p.questions};
}
// Deterministic synthetic source. Inject a different read function for tests.
async function demoRead(source){
 if(!demoSources.includes(source)&&!demoSources.some(s=>JSON.stringify(s)===JSON.stringify(source)))throw Error('Unregistered synthetic source.');
 const q=activity({id:'SYNTH-BANK-'+source.subject,subject:source.subject,version:'1.0'}).questions;
 return {revision:'fixture-1',rows:[headers,...q.map(q=>[q.id,q.curriculum[0].id,q.curriculum[0].name,q.question,...q.options,'ABCD'[q.options.indexOf(q.answer)],q.marks,q.difficulty,q.feedback])]};
}
// Integration adapter for an approved, preconfigured Google API client.
// This is never constructed by the fictional loopback server.
function googleRead({drive,sheets,approvedSources}){
 if(!Array.isArray(approvedSources)||!approvedSources.length||!drive?.files?.get||!sheets?.spreadsheets?.get)throw Error('Missing trusted Google source configuration.');
 const approved=new Map(approvedSources.map(s=>[s.id,Object.freeze({...s})]));
 if(approved.size!==approvedSources.length||[...approved.values()].some(s=>!s.id||!s.fileId||!s.driveId||!s.parentId||!s.tab||!Number.isSafeInteger(s.sheetId)||s.sheetId<0))throw Error('Invalid source allowlist.');
 return async function read(source){
  const s=approved.get(source.id);if(!s||JSON.stringify(s)!==JSON.stringify(source))throw Error('Source is not registered.');
  const meta=async()=>{
   const {data:m}=await drive.files.get({fileId:s.fileId,supportsAllDrives:true,fields:'id,mimeType,trashed,driveId,parents,version'});
   if(!m||m.id!==s.fileId||m.mimeType!=='application/vnd.google-apps.spreadsheet'||m.trashed!==false||m.driveId!==s.driveId||!Array.isArray(m.parents)||m.parents.length!==1||m.parents[0]!==s.parentId||typeof m.version!=='string'||!m.version)throw Error('Source is outside its approved location or unavailable.');
   return m.version;
  };
  try{
   const before=await meta();
   const {data:book}=await sheets.spreadsheets.get({spreadsheetId:s.fileId,ranges:["'"+s.tab.replace(/'/g,"''")+"'!A1:M502"],fields:'spreadsheetId,sheets(properties(sheetId,title,sheetType),data(startRow,startColumn,rowData(values(userEnteredValue,effectiveValue))) )'.replace(/ /g,'')});
   if(!book||book.spreadsheetId!==s.fileId||book.sheets?.length!==1)throw Error('Approved worksheet unavailable.');
   const sheet=book.sheets[0];if(sheet.properties?.sheetId!==s.sheetId||sheet.properties.title!==s.tab||sheet.properties.sheetType!=='GRID'||sheet.data?.length!==1)throw Error('Approved worksheet unavailable.');
   const grid=sheet.data[0];if((grid.startRow??0)!==0||(grid.startColumn??0)!==0||!Array.isArray(grid.rowData)||grid.rowData.length>502)throw Error('Invalid question range.');
   const rows=grid.rowData.map((r,i)=>{
    const values=r.values||[];if(!Array.isArray(values)||values.length>13)throw Error('Invalid question range.');
    return values.map((cell,j)=>{
     const u=cell.userEnteredValue,e=cell.effectiveValue;
     if(!u||!Object.keys(u).length){if(e&&Object.keys(e).length)throw Error('Computed cell at row '+(i+1)+', column '+(j+1)+'.');return '';}
     if(Object.hasOwn(u,'formulaValue')||Object.hasOwn(e||{},'errorValue'))throw Error('Formula or error at row '+(i+1)+', column '+(j+1)+'.');
     if(Object.hasOwn(u,'stringValue')&&typeof u.stringValue==='string')return u.stringValue;
     if(Object.hasOwn(u,'numberValue')&&Number.isFinite(u.numberValue))return u.numberValue;
     throw Error('Only plain text or numbers are supported.');
    });
   });
   const after=await meta();if(before!==after)throw Error('Spreadsheet changed during read; try again.');
   return {revision:after,rows};
  }catch(e){ // Don't expose upstream response/credentials in UI.
   if(e?.response||e?.code)throw Error('Approved spreadsheet could not be read. Ask the administrator to check access.');
   throw e;
  }
 };
}
class SheetPublisher{
 #reviews=new WeakMap();
 constructor(app,read=demoRead,{now=()=>Date.now()}={}){this.app=app;this.read=read;this.now=now;}
 async preview(session,{sourceId}){
  const access=this.app.sheetSource(session,sourceId),snapshot=readSnapshot(access.source,await this.read(access.source));
  const check=this.app.sheetSource(session,sourceId);if(check.registryRevision!==access.registryRevision||check.latestVersion!==access.latestVersion)throw Error('Source permissions or edition changed; preview again.');
  this.#reviews.delete(session);
  if(snapshot.errors.length)return {errors:snapshot.errors,questions:[],sourceId};
  const token=crypto.randomBytes(32).toString('hex');
  this.#reviews.set(session,{sourceId,token,stamp:snapshot.revision,digest:snapshot.digest,expected:access.latestVersion,registryRevision:access.registryRevision,expires:this.now()+600000});
  return {token,sourceId,sourceTitle:access.source.title,sourceRevision:snapshot.revision,latestVersion:access.latestVersion,unchanged:access.latestDigest===snapshot.digest,questions:snapshot.questions,errors:[]};
 }
 async publish(session,{sourceId,token}){
  const review=this.#reviews.get(session);
  if(!review||review.sourceId!==sourceId||review.token!==token||review.expires<=this.now())throw Error('Preview this source again before publishing.');
  // Consume before asynchronous refresh, preventing duplicate concurrent submissions.
  this.#reviews.delete(session);
  const a=this.app.sheetSource(session,sourceId);
  if(a.registryRevision!==review.registryRevision||a.latestVersion!==review.expected)throw Error('Source permissions or edition changed; preview again.');
  const snap=readSnapshot(a.source,await this.read(a.source));
  if(snap.errors.length||snap.revision!==review.stamp||snap.digest!==review.digest)throw Error('Spreadsheet changed since preview; review it again.');
  return this.app.publishSheetEdition(session,{sourceId,expected:review.expected,registryRevision:review.registryRevision,text:snap.text,sourceRevision:snap.revision});
 }
}
module.exports={demoSources,demoRead,googleRead,SheetPublisher,rowsToText,readSnapshot,digest};
