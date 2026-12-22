'use strict';
// School-wide authorisation reference. Server-only. No deployment or real records.
const clone=x=>JSON.parse(JSON.stringify(x));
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
 for(const c of s.classes)if(!subjects.includes(c.subject)||c.cohort!=='SYNTH-2027'||c.year!==2027)invalid('Invalid fictional class.');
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
 #state; #sessions=new WeakMap(); #generation=new Map(); #verify; #today; #persist;
 constructor(state, {verify, today=()=> '2027-02-10', persist=()=>{}}){
  if(typeof verify!=='function')invalid('Trusted server identity verifier required.');
  this.#state=validate(clone(state));this.#verify=verify;this.#today=today;this.#persist=persist;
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
 release(session,{classId,bankId,version,section,date,expected}){
  const a=this.#account(session),c=this.#class(a,classId),b=this.#state.banks.find(b=>b.id===bankId&&b.version===version&&b.subject===c.subject&&b.cohort===c.cohort);
  if(!b||!b.sections.includes(section)||!day(date)||+date.slice(0,4)!==c.year)invalid('Invalid subject release.');
  const prev=this.#state.plans.find(p=>p.classId===classId),revision=prev?.revision||0;
  if(expected!==revision)invalid('Class plan changed; refresh.');
  const plan={classId,revision:revision+1,rows:[...(prev?.rows||[]).filter(r=>!(r.bankId===bankId&&r.section===section)),{bankId,version,section,date}]};
  const next=clone(this.#state);next.plans=next.plans.filter(p=>p.classId!==classId).concat(plan);this.#commit(next);return clone(plan);
 }
 studentReleases(session,classId){
  const l=this.#learner(this.#account(session));if(!this.#current(l).some(c=>c.id===classId))deny();
  return clone((this.#state.plans.find(p=>p.classId===classId)?.rows||[]).filter(r=>r.date<=this.#date()));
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
 report(session,classId){this.#class(this.#account(session),classId);return clone(this.#state.results.filter(r=>r.classId===classId).map(({learnerId,...r})=>({...r,code:this.#state.learners.find(l=>l.id===learnerId).code})));}
 myHistory(session){const l=this.#learner(this.#account(session));return clone(this.#state.results.filter(r=>r.learnerId===l.id).map(({learnerId,...r})=>r));}
 registry(session){
  this.#admin(this.#account(session));
  return clone({...this.staffRegister(session),classes:this.#state.classes,subjects,learners:this.#state.learners.map(({id,code,cohort})=>({id,code,cohort})),enrolments:this.#state.enrolments,audit:this.#state.audit.slice(-100).reverse(),date:this.#date()});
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
