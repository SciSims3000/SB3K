'use strict';
// School-wide authorisation reference. Server-only. No deployment or real records.
const crypto=require('node:crypto'),S=require('../scheduler/scheduler.js'),R=require('../scheduler/retrieval.js'),{activity,calendar}=require('./questions.cjs'),{parseBank,template}=require('./bank-import.cjs');
const {demoSources,digest:sourceDigest}=require('./sheet-sources.cjs');
const {project,factsFor}=require('./analytics.cjs');
const {gapGroups,verifyFollowup}=require('./followup.cjs');
const {liveFollowupSummary}=require('./followup-archive.cjs');
const {projectClass}=require('./retrieval-report.cjs');
const clone=x=>JSON.parse(JSON.stringify(x));
const shuffle=xs=>{const a=[...xs];for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
const deny=()=>{throw Error('Access denied.');};
const invalid=m=>{throw Error(m);};
const day=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const within=(r,d)=>r.from<=d&&d<=r.to;
const key=(...xs)=>JSON.stringify(xs);
const issuer='https://accounts.google.com';
const domain='school.example.invalid';
const account=(id,kind)=>({id,kind,issuer,sub:'fixture-'+id,email:id+'@'+domain,active:true});
const subjects=['science','maths','pe','history','music','tas'];
function fixture(){
 const classes=[['SciL','science'],['MthL','maths'],['PEL','pe'],['HisL','history'],['MusLa','music'],['MusLb','music'],['TASLa','tas'],['TASLb','tas']].map(([id,subject])=>({id,subject,year:2027,cohort:'SYNTH-2027'}));
 const accounts=[...classes.map(c=>account('teacher-'+c.id,'staff')),account('head-science','staff'),account('administrator','staff'),account('student-a','student'),account('student-b','student'),account('unassigned','staff')];
 const period={from:'2027-01-01',to:'2027-12-31'};
 const grants=[...classes.map(c=>({accountId:'teacher-'+c.id,role:'teacher',classId:c.id,...period})),{accountId:'head-science',role:'head',subject:'science',...period},{accountId:'administrator',role:'admin',...period}];
 const learners=[{id:'SYNTH-A',accountId:'student-a',code:'10001',cohort:'SYNTH-2027'},{id:'SYNTH-B',accountId:'student-b',code:'10002',cohort:'SYNTH-2027'}];
 const enrolments=learners.flatMap((l,i)=>classes.filter(c=>!['music','tas'].includes(c.subject)||c.id.endsWith(i?'b':'a')).map(c=>({learnerId:l.id,classId:c.id,...period})));
 const banks=subjects.map(subject=>({id:'SYNTH-BANK-'+subject,subject,cohort:'SYNTH-2027',version:'1.0',sections:['intro','extension']}));
 return {school:'SYNTH-SCHOOL',revision:1,accounts,classes,grants,learners,enrolments,banks,plans:[],results:[],audit:[]};
}
function validate(s){
 if(s.school!=='SYNTH-SCHOOL')invalid('Only fictional school data is supported.');
 const unique=(a,f)=>{const m=new Set();for(const v of a){const k=f(v);if(m.has(k))invalid('Duplicate registry key.');m.add(k);}};
 unique(s.accounts,a=>a.id);unique(s.accounts,a=>key(a.issuer,a.sub));unique(s.classes,c=>c.id);unique(s.learners,l=>l.id);unique(s.learners,l=>l.accountId);unique(s.learners,l=>l.code);unique(s.banks,b=>key(b.id,b.version));
 for(const a of s.accounts)if(a.issuer!==issuer||!a.sub.startsWith('fixture-')||!a.email.endsWith('@'+domain)||!['staff','student'].includes(a.kind)||typeof a.active!=='boolean')invalid('Only fictional accounts are supported.');
 for(const c of s.classes)if(!subjects.includes(c.subject)||c.cohort!=='SYNTH-2027'||(!Number.isInteger(c.year)||c.year<2027||c.year>2032))invalid('Invalid fictional class.');
 for(const l of s.learners)if(!/^\d{5}$/.test(l.code)||!s.accounts.some(a=>a.id===l.accountId&&a.kind==='student'))invalid('Invalid learner.');
 for(const g of s.grants){
  if(!s.accounts.some(a=>a.id===g.accountId&&a.kind==='staff')||!day(g.from)||!day(g.to)||g.from>g.to||!['teacher','head','admin'].includes(g.role))invalid('Invalid grant.');
  if(g.role==='teacher'&&!s.classes.some(c=>c.id===g.classId)||g.role==='head'&&!subjects.includes(g.subject))invalid('Invalid grant scope.');
 }
 for(const e of s.enrolments){const c=s.classes.find(c=>c.id===e.classId),l=s.learners.find(l=>l.id===e.learnerId);if(!c||!l||c.cohort!==l.cohort||!day(e.from)||!day(e.to)||e.from>e.to||+e.from.slice(0,4)!==c.year||+e.to.slice(0,4)!==c.year)invalid('Invalid enrolment.');}
 for(const [i,e] of s.enrolments.entries())for(const f of s.enrolments.slice(i+1))if(e.learnerId===f.learnerId&&s.classes.find(c=>c.id===e.classId).subject===s.classes.find(c=>c.id===f.classId).subject&&e.from<=f.to&&f.from<=e.to)invalid('Overlapping enrolment within subject.');
 return s;
}
class SchoolAccess{
 #state; #sessions=new WeakMap(); #generation=new Map(); #verify; #today; #persist; #archive;
 constructor(state, {verify, today=()=> '2027-02-10', persist=()=>{}, archive=null}){
  if(typeof verify!=='function')invalid('Trusted server identity verifier required.');
  this.#state=validate(clone(state));this.#verify=verify;this.#today=today;this.#persist=persist;this.#archive=archive;
 }
 #commit(next){validate(next);this.#persist(clone(next),clone(this.#state));this.#state=next;}
 #date(){const d=this.#today();if(!day(d))invalid('Invalid server date.');return d;}
 // Caller supplies opaque identity proof, not a trusted email, role or account ID.
 // verify is a trusted server dependency, NEVER populated from an HTTP request.
 async signIn(proof,challenge){
  const verified=await this.#verify(proof,challenge);
  if(!verified||verified.iss!==issuer||verified.hd!==domain||verified.email_verified!==true||typeof verified.sub!=='string')deny();
  const a=this.#state.accounts.find(a=>a.issuer===verified.iss&&a.sub===verified.sub&&a.active);
  if(!a)deny();
  const session=Object.freeze({});this.#sessions.set(session,{id:a.id,generation:this.#generation.get(a.id)||0});return session;
 }
 signOut(session){this.#sessions.delete(session);}
 #account(session){const entry=this.#sessions.get(session),a=this.#state.accounts.find(a=>a.id===entry?.id&&a.active);if(!a||entry.generation!==(this.#generation.get(a.id)||0))deny();return a;}
 #grants(a){return this.#state.grants.filter(g=>g.accountId===a.id&&within(g,this.#date()));}
 #classes(a){const g=this.#grants(a);return this.#state.classes.filter(c=>g.some(g=>g.role==='teacher'&&g.classId===c.id||g.role==='head'&&g.subject===c.subject));}
 #class(a,id){const c=this.#classes(a).find(c=>c.id===id);if(!c)deny();return c;}
 #learner(a){const l=this.#state.learners.find(l=>l.accountId===a.id);if(a.kind!=='student'||!l)deny();return l;}
 #current(l){return this.#state.enrolments.filter(e=>e.learnerId===l.id&&within(e,this.#date())).map(e=>this.#state.classes.find(c=>c.id===e.classId));}
 #admin(a){if(!this.#grants(a).some(g=>g.role==='admin'))deny();}
 home(session){
  const a=this.#account(session);
  if(a.kind==='student'){const l=this.#learner(a);return clone({kind:'student',code:l.code,classes:this.#current(l)});}
  const classes=this.#classes(a);return clone({kind:'staff',classes,admin:this.#grants(a).some(g=>g.role==='admin')});
 }
 library(session){const a=this.#account(session),sub=new Set(this.#classes(a).map(c=>c.subject));if(a.kind!=='staff'||!sub.size)deny();return clone(this.#state.banks.filter(b=>sub.has(b.subject)));}
 teacherWorkspace(session){
  const a=this.#account(session),classes=this.#classes(a);if(!classes.length)deny();
  return clone({date:this.#date(),classes:classes.map(c=>({...c,plan:this.#state.plans.find(p=>p.classId===c.id)||{classId:c.id,revision:0,rows:[]},report:this.report(session,c.id),roster:this.classRoster(session,c.id)})),banks:this.library(session).map(b=>{const x=activity(b);return {id:b.id,subject:b.subject,version:b.version,title:x.title,questions:x.questions.length,sections:[...S.catalog([x]).get(b.id).topics].map(([id,name])=>({id,name})),owner:b.owner||null,sourceId:b.sourceId||null,canEdit:b.owner===a.id&&!b.sourceId};}),template,sheetSources:this.listSheetSources(session)});
 }
 listSheetSources(session){
  const a=this.#account(session),sub=new Set(this.#classes(a).map(c=>c.subject));
  return clone(demoSources.filter(s=>sub.has(s.subject)).map(s=>({id:s.id,subject:s.subject,title:s.title,enabled:!(this.#state.disabledSheetSources||[]).includes(s.id),latestVersion:this.#state.banks.filter(b=>b.sourceId===s.id).at(-1)?.version||null})));
 }
 sheetSource(session,id){
  const a=this.#account(session),source=demoSources.find(s=>s.id===id);
  if(!source||!this.#classes(a).some(c=>c.subject===source.subject)||(this.#state.disabledSheetSources||[]).includes(id))deny();
  const latest=this.#state.banks.filter(b=>b.sourceId===id).at(-1);
  return {source:clone(source),latestVersion:latest?.version||null,latestDigest:latest?.sourceDigest||null,registryRevision:this.#state.revision};
 }
 setSheetSource(session,{sourceId,enabled,expected}){
  const a=this.#account(session);this.#admin(a);
  if(expected!==this.#state.revision)invalid('Registry changed; refresh.');
  if(!demoSources.some(s=>s.id===sourceId)||typeof enabled!=='boolean')invalid('Invalid registered source.');
  const next=clone(this.#state),disabled=new Set(next.disabledSheetSources||[]);if(enabled)disabled.delete(sourceId);else disabled.add(sourceId);next.disabledSheetSources=[...disabled];next.revision++;
  next.audit.push({actor:a.id,target:sourceId,action:enabled?'enable-sheet-source':'disable-sheet-source',date:this.#date(),revision:next.revision});this.#commit(next);return {revision:next.revision};
 }
 // Trusted SheetPublisher calls after preview and re-read. No direct HTTP route.
 publishSheetEdition(session,{sourceId,expected,registryRevision,text,sourceRevision}){
  const a=this.#account(session),access=this.sheetSource(session,sourceId),source=access.source;
  if(access.registryRevision!==registryRevision||access.latestVersion!==expected)invalid('Source permissions or edition changed; preview again.');
  const p=parseBank(text);if(p.errors.length)invalid(p.errors.join(' '));
  const hash=sourceDigest({title:source.title,questions:p.questions}),id='SYNTH-SHEET-BANK-'+source.subject;
  if(access.latestDigest===hash)return {id,version:access.latestVersion,unchanged:true};
  const next=clone(this.#state);if(next.banks.length>=150)invalid('Synthetic bank limit.');
  const version=(next.banks.filter(b=>b.sourceId===sourceId).length+1)+'.0';
  next.banks.push({id,subject:source.subject,cohort:'SYNTH-2027',version,title:source.title,owner:null,sourceId,sourceRevision,sourceDigest:hash,sections:[...new Set(p.questions.map(q=>q.curriculum[0].id))],questions:p.questions});
  next.audit.push({actor:a.id,target:sourceId,action:'publish-sheet-edition-'+version,date:this.#date(),revision:next.revision});this.#commit(next);return {id,version,unchanged:false};
 }
 validateBank(session,{subject,text}){
  const a=this.#account(session);if(!this.#classes(a).some(c=>c.subject===subject))deny();
  const p=parseBank(text);return {errors:p.errors,questions:p.questions.length,sections:[...new Set(p.questions.map(q=>q.curriculum[0].name))]};
 }
 publishBank(session,{subject,title,text,bankId=null,expectedVersion=null}){
  const a=this.#account(session);if(!this.#classes(a).some(c=>c.subject===subject))deny();
  const p=parseBank(text);if(p.errors.length)invalid(p.errors.join(' '));if(typeof title!=='string'||!title.trim()||title.length>120)invalid('Enter a bank title.');
  const next=clone(this.#state);if(next.banks.length>=150)invalid('Synthetic bank limit.');
  let id=bankId,version='1.0';if(id){const versions=next.banks.filter(b=>b.id===id),last=versions.at(-1);if(!last||last.owner!==a.id||last.subject!==subject)deny();if(last.version!==expectedVersion)invalid('Bank changed; refresh.');version=(versions.length+1)+'.0';}else{id='SYNTH-BANK-'+crypto.randomUUID();if(expectedVersion!==null)invalid('New bank cannot have an expected edition.');}
  const b={id,subject,cohort:'SYNTH-2027',version,title:title.trim(),owner:a.id,sections:[...new Set(p.questions.map(q=>q.curriculum[0].id))],questions:p.questions};
  next.banks.push(b);next.audit.push({actor:a.id,target:id,action:'publish-bank-'+version,date:this.#date(),revision:next.revision});this.#commit(next);return {id,version};
 }
 copyBank(session,{bankId,version}){
  const b=this.library(session).find(b=>b.id===bankId&&b.version===version);if(!b)deny();const x=activity(b),quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  return {title:x.title,text:[template.split('\n')[0],...x.questions.map(q=>[q.id,q.curriculum[0].id,q.curriculum[0].name,q.question,...q.options,'ABCD'[q.options.indexOf(q.answer)],q.marks,q.difficulty,q.feedback].map(quote).join('\t'))].join('\n')};
 }
 #schedule(plan){
  const pins=new Map();for(const r of plan.rows){if(pins.has(r.bankId)&&pins.get(r.bankId)!==r.version)invalid('One pinned edition per bank and class.');pins.set(r.bankId,r.version);}
  const banks=[...pins].map(([id,v])=>activity(this.#state.banks.find(b=>b.id===id&&b.version===v)));
  return {banks,plan:{schema:1,revision:Math.max(1,plan.revision),groups:[{code:'TEST',yearLevel:'Year 7',weeks:calendar,releases:plan.rows.map(r=>({bankId:r.bankId,bankVersion:r.version,topicId:r.section,date:r.date,status:r.status||'released',continuous:r.continuous??true}))}]}};
 }
 #candidate(session,{classId,bankId,version,section,date,expected,status='released',continuous=true,replaceBank=false}){
  const a=this.#account(session),c=this.#class(a,classId),b=this.#state.banks.find(b=>b.id===bankId&&b.version===version&&b.subject===c.subject&&b.cohort===c.cohort);
  if(!b||!b.sections.includes(section)||!day(date)||+date.slice(0,4)!==c.year)invalid('Invalid subject release.');
  const prev=this.#state.plans.find(p=>p.classId===classId),revision=prev?.revision||0;
  if(expected!==revision)invalid('Class plan changed; refresh.');
  if(!S.statuses.includes(status)||typeof continuous!=='boolean')invalid('Invalid release status.');
  let rows=prev?.rows||[];if(rows.some(r=>r.bankId===bankId&&r.version!==version)){if(replaceBank!==true)invalid('Edition pinned. Explicitly replace its existing class release rows.');rows=rows.filter(r=>r.bankId!==bankId);}
  const plan={classId,revision:revision+1,rows:[...rows.filter(r=>!(r.bankId===bankId&&r.section===section)),{bankId,version,section,date,status,continuous}]};
  const check=this.#schedule(plan);S.eligibility(check.plan,check.banks,'TEST',this.#date());return plan;
 }
 previewRelease(session,input){const plan=this.#candidate(session,input),s=this.#schedule(plan),e=S.eligibility(s.plan,s.banks,'TEST',this.#date());return {plan,available:e.counts.available,continuous:e.counts.continuous};}
 release(session,input){
  const plan=this.#candidate(session,input),classId=plan.classId;
  const next=clone(this.#state);next.plans=next.plans.filter(p=>p.classId!==classId).concat(plan);next.audit.push({actor:this.#account(session).id,target:classId,action:'release-plan-'+plan.revision,date:this.#date(),revision:next.revision});this.#commit(next);return clone(plan);
 }
 studentReleases(session,classId){
  const l=this.#learner(this.#account(session));if(!this.#current(l).some(c=>c.id===classId))deny();
  return clone((this.#state.plans.find(p=>p.classId===classId)?.rows||[]).filter(r=>r.date<=this.#date()&&['scheduled','released'].includes(r.status||'released')));
 }
 studentWorkspace(session){
  const l=this.#learner(this.#account(session));return clone({code:l.code,date:this.#date(),classes:this.#current(l).map(c=>{const s=this.#schedule(this.#state.plans.find(p=>p.classId===c.id)||{revision:0,rows:[]});const e=S.eligibility(s.plan,s.banks,'TEST',this.#date());return {...c,available:e.counts.available,continuous:e.counts.continuous};}),history:this.myHistory(session)});
 }
 startPractice(session,{classId,scope='continuous',count=10}){
  const l=this.#learner(this.#account(session)),c=this.#current(l).find(c=>c.id===classId);if(!c)deny();
  if(!['continuous','week','fortnight','term','year','all'].includes(scope)||!Number.isSafeInteger(count)||count<1||count>30)invalid('Choose a practice mode and 1–30 questions.');
  const plan=this.#state.plans.find(p=>p.classId===classId)||{revision:0,rows:[]},s=this.#schedule(plan),selection=R.select(s.plan,s.banks,{group:'TEST',asOf:this.#date(),scope,count});if(!selection.questions.length)invalid('No questions released for this class and mode.');
  const next=clone(this.#state);next.attempts??=[];if(next.attempts.length>=2000)invalid('Synthetic attempt limit.');
  const id='SYNTH-'+crypto.randomUUID(),items=selection.questions.map(x=>({key:x.key,question:x.question.question,options:shuffle(x.question.options),answer:x.question.answer,feedback:x.question.feedback,marks:x.question.marks}));
  next.attempts.push({id,learnerId:l.id,classId,date:this.#date(),planRevision:plan.revision,items});this.#commit(next);
  return {id,classId,items:items.map(({answer,feedback,...q})=>q)};
 }
 submitPractice(session,{id,answers}){
  const l=this.#learner(this.#account(session)),a=(this.#state.attempts||[]).find(x=>x.id===id&&x.learnerId===l.id);if(!a)deny();
  if(!Array.isArray(answers)||answers.length!==a.items.length||answers.some((x,i)=>typeof x!=='string'||!a.items[i].options.includes(x)))invalid('Answer every question using a listed option.');
  if(a.submission){if(JSON.stringify(a.submission.answers)!==JSON.stringify(answers))invalid('Receipt conflict.');return {...clone(a.submission.feedback),retry:true};}
  if(a.date!==this.#date()||!this.#current(l).some(c=>c.id===a.classId))invalid('Enrolment or date changed. Start again.');
  const feedback={questions:a.items.length,earned:a.items.reduce((n,q,i)=>n+(q.answer===answers[i]?q.marks:0),0),available:a.items.reduce((n,q)=>n+q.marks,0),items:a.items.map((q,i)=>({correct:answers[i]===q.answer,answer:q.answer,feedback:q.feedback}))};
  const next=clone(this.#state),c=next.classes.find(c=>c.id===a.classId);next.attempts.find(x=>x.id===id).submission={answers,feedback};next.results.push({id,learnerId:l.id,classId:a.classId,subject:c.subject,date:a.date,questions:feedback.questions,earned:feedback.earned,available:feedback.available});this.#commit(next);return {...feedback,retry:false};
 }
 // A separate same-day, parent-bound intervention. No client-supplied marks,
 // question IDs, teacher identity or class. Only fresh released question IDs.
 #followupContext(session,parentId){
  const l=this.#learner(this.#account(session)),parent=(this.#state.attempts||[]).find(a=>a.id===parentId&&a.learnerId===l.id&&a.submission);
  if(!parent||parent.date!==this.#date()||!this.#current(l).some(c=>c.id===parent.classId))deny();
  const receipts=this.#state.results.filter(r=>r.id===parent.id&&r.learnerId===l.id&&r.classId===parent.classId);
  if(receipts.length!==1)deny();
  const receipt=receipts[0],facts=factsFor(receipt,parent,this.#state.banks);
  if(!facts)deny();
  const plan=this.#state.plans.find(p=>p.classId===parent.classId)||{revision:0,rows:[]},s=this.#schedule(plan);
  const eligible=S.eligibility(s.plan,s.banks,'TEST',this.#date()).questions,seen=new Set(parent.items.map(i=>i.key));
  const groups=gapGroups(facts).map(g=>({...g,candidates:eligible.filter(e=>e.bankId===g.bankId&&e.bankVersion===g.version&&e.topicIds.includes(g.section)&&!seen.has(R.key(e.bankId,e.bankVersion,e.questionId))).map(e=>{const bank=s.banks.find(b=>b.activityId===e.bankId&&b.version===e.bankVersion);return {key:R.key(e.bankId,e.bankVersion,e.questionId),q:bank.questions.find(q=>q.id===e.questionId)};})}));
  const existing=(this.#state.followups||[]).find(f=>f.parentId===parent.id);
  return {l,parent,receipt,groups,existing};
 }
 startFollowup(session,input){
  if(!input||typeof input.parentId!=='string'||Object.keys(input).some(k=>k!=='parentId'))deny();
  const {l,parent,groups,existing}=this.#followupContext(session,input.parentId);
  if(existing?.submission)return {available:false,reason:'Follow-up already completed.'};
  if(existing){
   const allowed=groups.find(g=>g.key===existing.groupKey);
   if(!allowed||existing.items.some(q=>!allowed.candidates.some(c=>c.key===q.key)))return {available:false,reason:'The follow-up is no longer released.'};
   return {available:true,id:existing.id,classId:parent.classId,section:allowed.name,items:existing.items.map(({answer,feedback,...q})=>q)};
  }
  const g=groups.find(g=>g.candidates.length);
  if(!g)return {available:false,reason:'No fresh released questions match a substantial gap in this attempt.'};
  const next=clone(this.#state);next.followups??=[];if(next.followups.length>=2000)invalid('Synthetic follow-up limit.');
  const items=shuffle(g.candidates).slice(0,3).map(({key,q})=>({key,question:q.question,options:shuffle(q.options),answer:q.answer,marks:q.marks,feedback:q.feedback}));
  const id='SYNTH-FOLLOWUP-'+crypto.randomUUID();next.followups.push({id,parentId:parent.id,learnerId:l.id,classId:parent.classId,date:parent.date,groupKey:g.key,items});this.#commit(next);
  return {available:true,id,classId:parent.classId,section:g.name,items:items.map(({answer,feedback,...q})=>q)};
 }
 submitFollowup(session,input){
  if(!input||typeof input.id!=='string'||Object.keys(input).some(k=>!['id','answers'].includes(k)))deny();
  const l=this.#learner(this.#account(session)),f=(this.#state.followups||[]).find(f=>f.id===input.id&&f.learnerId===l.id);if(!f)deny();
  const {parent,receipt,groups}=this.#followupContext(session,f.parentId),answers=input.answers;
  if(!Array.isArray(answers)||answers.length!==f.items.length||answers.some((x,i)=>typeof x!=='string'||!f.items[i].options.includes(x)))invalid('Answer every follow-up question using a listed option.');
  const feedback=()=>({questions:f.items.length,earned:f.items.reduce((n,q,i)=>n+(q.answer===answers[i]?q.marks:0),0),available:f.items.reduce((n,q)=>n+q.marks,0),items:f.items.map((q,i)=>({correct:answers[i]===q.answer,answer:q.answer,feedback:q.feedback}))});
  if(f.submission){if(JSON.stringify(f.submission.answers)!==JSON.stringify(answers))invalid('Follow-up receipt conflict.');return {...feedback(),retry:true};}
  const g=groups.find(g=>g.key===f.groupKey);if(!g||f.items.some(q=>!g.candidates.some(c=>c.key===q.key)))invalid('Follow-up is no longer released.');
  const report=feedback(),completed={...f,submission:{answers,earned:report.earned,available:report.available}};
  if(!verifyFollowup(completed,parent,receipt,this.#state.banks))invalid('Follow-up evidence could not be verified.');
  const next=clone(this.#state);next.followups[next.followups.findIndex(x=>x.id===f.id)]=completed;this.#commit(next);
  return {...report,retry:false};
 }
 // Only trusted verified receipt ingestion may call this; not a student HTTP endpoint.
 // Demonstrates class-at-attempt attribution, not scoring/receipt authenticity.
 ingestVerified({id,learnerId,classId,date,questions,earned,available}){
  const e=this.#state.enrolments.find(e=>e.learnerId===learnerId&&e.classId===classId&&within(e,date));
  if(!e||!day(date)||date>this.#date()||typeof id!=='string'||!id.startsWith('SYNTH-')||![questions,earned,available].every(Number.isSafeInteger)||questions<1||earned<0||available<1||earned>available)invalid('Invalid verified fixture receipt.');
  const c=this.#state.classes.find(c=>c.id===classId),r={id,learnerId,classId,subject:c.subject,date,questions,earned,available};
  const old=this.#state.results.find(x=>x.id===id);if(old){if(JSON.stringify(old)!==JSON.stringify(r))invalid('Receipt conflict.');return {retry:true};}
  const next=clone(this.#state);next.results.push(r);this.#commit(next);return {retry:false};
 }
 classRoster(session,classId){
  this.#class(this.#account(session),classId);const date=this.#date(),members=this.#state.enrolments.filter(e=>e.classId===classId&&e.from<=date);
  return clone([...new Set(members.map(e=>e.learnerId))].map(id=>({code:this.#state.learners.find(l=>l.id===id).code,current:members.some(e=>e.learnerId===id&&within(e,date))})).sort((a,b)=>a.code.localeCompare(b.code)));
 }
 studentProfile(session,{classId,code,scope='class'}){
  const a=this.#account(session),cls=this.#class(a,classId),date=this.#date();
  if(typeof code!=='string'||!/^\d{5}$/.test(code)||!['class','subject'].includes(scope))deny();
  const learner=this.#state.learners.find(l=>l.code===code);
  if(!learner||!this.#state.enrolments.some(e=>e.learnerId===learner.id&&e.classId===classId&&e.from<=date))deny();
  const classes=this.#classes(a).filter(c=>c.subject===cls.subject&&c.cohort===cls.cohort&&(scope==='subject'||c.id===classId));
  const allowed=new Set(classes.map(c=>c.id)),enrolments=this.#state.enrolments.filter(e=>e.learnerId===learner.id&&allowed.has(e.classId)&&e.from<=date).map(({classId,from,to})=>({classId,from,to}));
  const results=this.#state.results.filter(r=>r.learnerId===learner.id&&allowed.has(r.classId)&&r.subject===cls.subject&&r.date<=date),ids=new Set(results.map(r=>r.id));
  const attempts=(this.#state.attempts||[]).filter(x=>ids.has(x.id)&&x.learnerId===learner.id&&allowed.has(x.classId));
  const live=project({learner,subject:cls.subject,classes,enrolments,results,attempts,banks:this.#state.banks.filter(b=>b.subject===cls.subject),asOf:date});
  live.followup=liveFollowupSummary({results,attempts,followups:(this.#state.followups||[]).filter(f=>ids.has(f.parentId)&&allowed.has(f.classId)&&f.learnerId===learner.id),banks:this.#state.banks.filter(b=>b.subject===cls.subject&&b.cohort===cls.cohort)});
  const archive=scope==='subject'&&this.#archive?this.#archive.profile({schoolId:this.#state.school,cohort:cls.cohort,subject:cls.subject,actorId:a.id,learnerId:learner.id,asOf:date,live}):null;
  return clone({...live,archive,scope,selectedClass:classId,coverageLabel:scope==='class'?'Selected class only':'Authorised classes in this subject only'});
 }
 retrievalReport(session,input){
  const a=this.#account(session);
  if(a.kind!=='staff'||!input||typeof input.classId!=='string'||Object.keys(input).some(k=>k!=='classId'))deny();
  const cls=this.#class(a,input.classId),asOf=this.#date();
  const enrolments=this.#state.enrolments.filter(e=>e.classId===cls.id&&e.from<=asOf);
  const learners=this.#state.learners.filter(l=>enrolments.some(e=>e.learnerId===l.id)).map(l=>({id:l.id,code:l.code,current:enrolments.some(e=>e.learnerId===l.id&&within(e,asOf))}));
  const results=this.#state.results.filter(r=>r.classId===cls.id&&r.subject===cls.subject&&r.date<=asOf&&enrolments.some(e=>e.learnerId===r.learnerId&&within(e,r.date)));
  const ids=new Set(results.map(r=>r.id)),attempts=(this.#state.attempts||[]).filter(a=>ids.has(a.id)&&a.classId===cls.id);
  return clone(projectClass({classId:cls.id,subject:cls.subject,asOf,learners,results,attempts,followups:(this.#state.followups||[]).filter(f=>ids.has(f.parentId)&&f.classId===cls.id),banks:this.#state.banks.filter(b=>b.subject===cls.subject&&b.cohort===cls.cohort)}));
 }
 report(session,classId){this.#class(this.#account(session),classId);return clone(this.#state.results.filter(r=>r.classId===classId).map(({learnerId,...r})=>({...r,code:this.#state.learners.find(l=>l.id===learnerId).code})));}
 myHistory(session){const l=this.#learner(this.#account(session));return clone(this.#state.results.filter(r=>r.learnerId===l.id).map(({learnerId,...r})=>r));}
 registry(session){
  this.#admin(this.#account(session));
  return clone({...this.staffRegister(session),classes:this.#state.classes,subjects,learners:this.#state.learners.map(({id,code,cohort})=>({id,code,cohort})),enrolments:this.#state.enrolments,audit:this.#state.audit.slice(-100).reverse(),sheetSources:demoSources.map(s=>({id:s.id,title:s.title,subject:s.subject,enabled:!(this.#state.disabledSheetSources||[]).includes(s.id)})),date:this.#date()});
 }
 addClass(session,{id,subject,expected}){
  const a=this.#account(session);this.#admin(a);
  if(expected!==this.#state.revision)invalid('Registry changed; refresh.');
  if(typeof id!=='string'||!/^SYNTH-[A-Za-z0-9-]{1,30}$/.test(id)||!subjects.includes(subject)||this.#state.classes.some(c=>c.id.toLowerCase()===id.toLowerCase()))invalid('Use a unique SYNTH- class code and a listed subject.');
  const next=clone(this.#state);next.classes.push({id,subject,year:2027,cohort:'SYNTH-2027'});next.revision++;
  next.audit.push({actor:a.id,target:id,action:'add-class',date:this.#date(),revision:next.revision});this.#commit(next);return {revision:next.revision};
 }
 transferStudent(session,{learnerId,fromClass,toClass,effective,expected}){
  const a=this.#account(session);this.#admin(a);
  if(expected!==this.#state.revision)invalid('Registry changed; refresh.');
  const c=this.#state.classes.find(c=>c.id===fromClass),t=this.#state.classes.find(c=>c.id===toClass);
  if(!c||!t||c.id===t.id||c.subject!==t.subject||c.year!==t.year||c.cohort!==t.cohort||!day(effective)||effective<=this.#date())invalid('Choose a future date and a different class in the same subject.');
  const next=clone(this.#state),e=next.enrolments.find(x=>x.learnerId===learnerId&&x.classId===fromClass&&within(x,effective));
  if(!e||effective<=e.from||next.results.some(r=>r.learnerId===learnerId&&r.classId===fromClass&&r.date>=effective))invalid('No transferable enrolment.');
  const end=e.to;e.to=new Date(Date.parse(effective+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  next.enrolments.push({learnerId,classId:toClass,from:effective,to:end});next.revision++;
  next.audit.push({actor:a.id,target:learnerId,action:'schedule-class-transfer',date:this.#date(),revision:next.revision});this.#commit(next);return {revision:next.revision};
 }
 staffRegister(session){this.#admin(this.#account(session));return clone({revision:this.#state.revision,staff:this.#state.accounts.filter(a=>a.kind==='staff').map(({id,email,active})=>({id,email,active})),grants:this.#state.grants});}
 setStaffActive(session,{accountId,expected,active}){
  const a=this.#account(session);this.#admin(a);
  const target=this.#state.accounts.find(x=>x.id===accountId&&x.kind==='staff');
  if(!target||a.id===accountId||this.#state.grants.some(g=>g.accountId===accountId&&g.role==='admin'))deny();
  if(expected!==this.#state.revision)invalid('Permissions changed; refresh.');
  if(typeof active!=='boolean')invalid('Invalid account status.');
  const next=clone(this.#state);next.accounts.find(x=>x.id===accountId).active=active;next.revision++;
  next.audit.push({actor:a.id,target:accountId,action:active?'restore-staff':'disable-staff',date:this.#date(),revision:next.revision});this.#commit(next);
  // Invalidate previously issued sessions permanently on account deactivation
  // using a per-account generation counter, checked in #account.
  if(!active)this.#generation.set(accountId,(this.#generation.get(accountId)||0)+1);
  return {revision:this.#state.revision};
 }
 setTeachingGrants(session,{accountId,expected,grants}){
  const a=this.#account(session);this.#admin(a);if(a.id===accountId||!this.#state.accounts.some(x=>x.id===accountId&&x.kind==='staff')||this.#state.grants.some(g=>g.accountId===accountId&&g.role==='admin'))deny();
  if(expected!==this.#state.revision)invalid('Permissions changed; refresh.');
  if(!Array.isArray(grants)||grants.some(g=>!['teacher','head'].includes(g.role)||Object.keys(g).some(k=>!['role','classId','subject','from','to'].includes(k))))invalid('Invalid teaching grants.');
  const next=clone(this.#state);
  // Preserve administrator grants; this interface cannot grant or remove admins.
  next.grants=next.grants.filter(g=>g.accountId!==accountId||g.role==='admin').concat(grants.map(g=>({...g,accountId})));
  next.revision++;next.audit.push({actor:a.id,target:accountId,action:'replace-teaching-grants',date:this.#date(),revision:next.revision});this.#commit(next);return {revision:next.revision};
 }
}
module.exports={SchoolAccess,fixture,validate,issuer,domain};
