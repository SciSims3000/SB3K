'use strict';
// Explicitly fictional Year 12 read-only scenario, separate files from Year 7 sandbox.
const fs=require('node:fs'),path=require('node:path');
const {SchoolAccess,fixture,issuer,domain}=require('./access.cjs'),{RegistryStore}=require('./store.cjs'),{SqliteCohortStore}=require('../cohort/sqlite-store.cjs'),{fixtureEnvelope}=require('../cohort/model.cjs'),{ArchiveBridge,exportSchoolYear}=require('./archive-bridge.cjs');
const verify=async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true});
async function buildDemo(dir,{withFollowups=false}={}){
 const archivePath=path.join(dir,'science-archive.sqlite'),schoolPath=path.join(dir,'school-2032.sqlite'),sourcePath=path.join(dir,'school-2027.sqlite');
 if([archivePath,schoolPath,sourcePath].some(f=>fs.existsSync(f)))throw Error('Choose a new empty demo directory; existing records will not be replaced.');
 const scope={schoolId:'SYNTH-SCHOOL',cohortId:'SYNTH-2027',subject:'SYNTH-SCIENCE'};
 const classMap=[],enrolments=[],partitions=[],learners=[{schoolId:'SYNTH-A',archiveId:'SYNTH-ARCH-A',archiveCode:'90000'},{schoolId:'SYNTH-B',archiveId:'SYNTH-ARCH-B',archiveCode:'90001'}];
 for(let year=2027;year<=2032;year++){
  const schoolClassId=year===2027?'SciL':'Sci'+(7+year-2027)+'L',archiveClassCode='SYNTH-SCI-'+year+'-L';
  classMap.push({year,schoolClassId,archiveClassCode});
  for(const l of learners)enrolments.push({learnerId:l.archiveId,code:l.archiveCode,year,classCode:archiveClassCode,from:year+'-01-01',to:year+'-12-31'});
  partitions.push({id:'SYNTH-'+year+'-H1',year,from:year+'-01-01',to:year+'-06-30'},{id:'SYNTH-'+year+'-H2',year,from:year+'-07-01',to:year+'-12-31'});
 }
 const roster={schema:1,...scope,entryYear:2027,revision:1,enrolments};
 let store=SqliteCohortStore.create(archivePath,roster,partitions);
 const binding={schoolId:scope.schoolId,cohort:scope.cohortId,subject:'science',archiveSubject:scope.subject,rosterDigest:store.rosterDigest,learners,classes:classMap,grants:[{actorId:'head-science',from:'2032-01-01',to:'2032-12-31',classes:classMap.filter(c=>c.year<2032).map(({year,archiveClassCode})=>({year,archiveClassCode}))}]};
 // Genuine end-to-end fictional 2027 school practice -> persisted verified cohort receipts.
 const source=new RegistryStore(sourcePath);let day='2027-02-10';
 try{
  const app=new SchoolAccess(source.load(),{verify,today:()=>day,persist:(n,p)=>source.save(n,p)}),teacher=await app.signIn('teacher-SciL');
  app.release(teacher,{classId:'SciL',bankId:'SYNTH-BANK-science',version:'1.0',section:'intro',date:'2027-02-01',expected:0});
  for(const date of ['2027-02-10','2027-05-03','2027-07-19']){day=date;for(const l of ['student-a','student-b']){const s=await app.signIn(l),a=app.startPractice(s,{classId:'SciL',scope:'all'});app.submitPractice(s,{id:a.id,answers:a.items.map(q=>q.question.includes('DNA')?'Nucleus':'Cell membrane')});}}
  if(withFollowups){
   // Separate immutable fictional bank; don't change the older seed bank edition.
   const {headers,parseBank}=require('./bank-import.cjs');
   const questions=[
    ['Which structure contains most genetic material in a typical animal cell?','Nucleus','Cell membrane','Mitochondrion','Cell wall','The nucleus contains most of the cell’s DNA.'],
    ['Which structure regulates movement of substances into and out of a cell?','Cell membrane','Nucleus','Ribosome','Chloroplast','The cell membrane regulates exchange.'],
    ['Which organelle is a major site of aerobic respiration?','Mitochondrion','Nucleus','Cell wall','Vacuole','Mitochondria support aerobic respiration.'],
    ['Which structure provides rigid support around a plant cell?','Cell wall','Ribosome','Nucleolus','Cell membrane','The cell wall provides structural support.'],
    ['In which region of a cell do many chemical reactions occur?','Cytoplasm','Cell wall','Nucleolus','Outside the cell','Many metabolic reactions occur in the cytoplasm.']
   ];
   const text=[headers.join('\t'),...questions.map(([question,correct,b,c,d,feedback],i)=>['f'+i,'cell-parts','Cell parts',question,correct,b,c,d,'A','1','standard',feedback].join('\t'))].join('\n');
   const bank=app.publishBank(teacher,{subject:'science',title:'Fictional cell follow-up examples',text});
   app.release(teacher,{classId:'SciL',bankId:'SYNTH-BANK-science',version:'1.0',section:'intro',date:'2027-02-01',expected:1,status:'held'});
   app.release(teacher,{classId:'SciL',bankId:bank.id,version:bank.version,section:'cell-parts',date:'2027-02-01',expected:2});
   const answersById=new Map(parseBank(text).questions.map(q=>[q.id,q.answer]));
   day='2027-07-20';const student=await app.signIn('student-a'),run=app.startPractice(student,{classId:'SciL',scope:'all',count:2});
   app.submitPractice(student,{id:run.id,answers:run.items.map(q=>q.options.find(o=>o!==answersById.get(JSON.parse(q.key)[2])))});
   const f=app.startFollowup(student,{parentId:run.id});if(!f.available)throw Error('Fictional follow-up unavailable.');
   app.submitFollowup(student,{id:f.id,answers:f.items.map(q=>answersById.get(JSON.parse(q.key)[2]))});
  }
  exportSchoolYear(source.load(),store,binding,2027);
 }finally{source.close();}
 // Years 8–11 are explicit synthetic archive fixtures, not real school results.
 for(let year=2028;year<2032;year++)for(const [i,l] of learners.entries())for(let n=0;n<3;n++){
  const date=year+'-'+['02-12','05-12','08-12'][n],e={schema:1,...scope,sessionId:'SYNTH-DEMO-'+year+'-'+i+'-'+n,year,code:l.archiveCode,classCode:classMap.find(c=>c.year===year).archiveClassCode,received:date+'T02:00:00.000Z',start:date+'T01:58:00.000Z',clock:'receipt-proxy',responses:Array.from({length:10},(_,q)=>({ordinal:q+1,bankId:'fictional-science-foundations',bankVersion:'1.0',itemId:'q'+q,marksAvailable:1,marksEarned:(q+n+i+year)%5?1:0,answered:true,concepts:[{id:'foundations',name:'Fictional science foundations'}]}))};
  store.accept('SYNTH-'+year+'-H'+(n===2?2:1),fixtureEnvelope(e));
 }
 for(let year=2027;year<2032;year++){for(const p of store.yearPartitions(year))store.reconcile(p.id);store.commit(store.prepare(year));}
 store.close();store=new SqliteCohortStore(archivePath,{readOnly:true});
 const initial=fixture();for(const c of initial.classes){if(c.id==='SciL')c.id='Sci12L';c.year=2032;}
 for(const e of initial.enrolments){if(e.classId==='SciL')e.classId='Sci12L';e.from=e.from.replace('2027','2032');e.to=e.to.replace('2027','2032');}
 for(const g of initial.grants){if(g.classId==='SciL')g.classId='Sci12L';g.from=g.from.replace('2027','2032');g.to=g.to.replace('2027','2032');}
 // Explicit current-year aggregates in school preview; never add these into past archive.
 initial.results=[{id:'SYNTH-2032-A',learnerId:'SYNTH-A',classId:'Sci12L',subject:'science',date:'2032-02-10',questions:20,earned:16,available:20},{id:'SYNTH-2032-B',learnerId:'SYNTH-B',classId:'Sci12L',subject:'science',date:'2032-02-09',questions:15,earned:9,available:15}];
 const archive=new ArchiveBridge([{store,binding}]);return {schoolPath,archivePath,sourcePath,binding,store,archive,initial,today:()=> '2032-02-10'};
}
if(require.main===module){(async()=>{
 const dir=process.argv[2],port=Number(process.argv[3]||8770);if(!dir||!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a new demo directory and valid loopback port.');
 fs.mkdirSync(dir);const d=await buildDemo(dir,{withFollowups:process.argv.includes('--followup')});
 require('./server.cjs').createServer(d.schoolPath,port,{initialState:d.initial,today:d.today,archive:d.archive,readOnly:true,closeArchive:()=>d.store.close()}).listen(port,'127.0.0.1',()=>console.log('Fictional six-year archive preview: http://127.0.0.1:'+port));
 })().catch(e=>{console.error(e);process.exitCode=1;});}
module.exports={buildDemo};
