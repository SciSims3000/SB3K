'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {SchoolAccess,fixture,issuer,domain}=require('../teacher/school/access.cjs');
const {projectClass}=require('../teacher/school/retrieval-report.cjs');
const {activity}=require('../teacher/school/questions.cjs');
const setup=(state=fixture())=>{let date='2027-02-10';const app=new SchoolAccess(state,{today:()=>date,verify:async id=>({iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true})});return {app,login:id=>app.signIn(id),day:d=>date=d};};
const request={classId:'SciL'};
async function practice(x,teacher,student,right,classId='SciL'){
 const a=x.app.startPractice(student,{classId,scope:'all',count:2});
 const answers=a.items.map(q=>{const id=JSON.parse(q.key)[2],bank=activity(fixture().banks.find(b=>b.id===JSON.parse(q.key)[0])),answer=bank.questions.find(q=>q.id===id).answer;return right?q.options.find(o=>o===answer):q.options.find(o=>o!==answer);});
 return x.app.submitPractice(student,{id:a.id,answers});
}
const release=(app,s,classId='SciL',subject='science')=>app.release(s,{classId,bankId:'SYNTH-BANK-'+subject,version:'1.0',section:'intro',date:'2027-02-01',expected:0});
test('server-marked practice becomes a due review and qualifying delayed performance',async()=>{
 const x=setup(),{app,login,day}=x,t=await login('teacher-SciL'),s=await login('student-a');release(app,t);
 await practice(x,t,s,false);let r=app.retrievalReport(t,request);assert.equal(r.metrics.currentRoster,2);assert.equal(r.metrics.participants,1);assert.equal(r.metrics.questions,2);assert.equal(r.metrics.due,0);assert.equal(r.rows[1].attempts,0);assert.equal(r.rows[1].targets.length,0);assert.equal(r.immediateFollowupAvailable,false);
 let target=r.rows[0].targets[0];assert.equal(target.initial.correct,0);assert.equal(target.initial.total,2);assert.equal(target.immediate,null);assert.equal(target.due,'2027-02-17');
 day('2027-02-16');await practice(x,t,s,true);r=app.retrievalReport(t,request);assert.equal(r.metrics.checked,0);
 day('2027-02-17');assert.equal(app.retrievalReport(t,request).metrics.due,1);await practice(x,t,s,true);
 r=app.retrievalReport(t,request);assert.equal(r.metrics.checked,1);assert.equal(r.metrics.successful,1);assert.equal(r.rows[0].targets[0].due,'2027-03-03');
 day('2027-03-03');await practice(x,t,s,true);assert.equal(app.retrievalReport(t,request).rows[0].targets[0].interval,28);
 day('2027-03-31');await practice(x,t,s,false);r=app.retrievalReport(t,request);assert.equal(r.metrics.successful,0);assert.equal(r.rows[0].targets[0].interval,7);assert.equal(r.rows[0].targets[0].due,'2027-04-07');
});
test('each read enforces current class grant and cannot accept identity, date, or data from browser',async()=>{
 const {app,login}=setup(),t=await login('teacher-SciL'),head=await login('head-science'),admin=await login('administrator'),student=await login('student-a'),unassigned=await login('unassigned'),music=await login('teacher-MusLa');
 assert.equal(app.retrievalReport(head,request).classId,'SciL');
 for(const s of [admin,student,unassigned,music,{},null])assert.throws(()=>app.retrievalReport(s,request),/denied/);
 for(const bad of [{classId:'MusLa'},{classId:'SciL',date:'2027-01-01'},{classId:'SciL',accountId:'teacher-SciL'},{classId:'SciL',results:[]},null])assert.throws(()=>app.retrievalReport(t,bad),/denied/);
 app.setTeachingGrants(admin,{accountId:'teacher-SciL',expected:1,grants:[]});assert.throws(()=>app.retrievalReport(t,request),/denied/);
});
test('other-subject practice is never projected; no identifiers or answer content in output',async()=>{
 const x=setup(),{app,login}=x,t=await login('teacher-SciL'),m=await login('teacher-MusLa'),s=await login('student-a');release(app,t);release(app,m,'MusLa','music');await practice(x,m,s,false,'MusLa');
 let r=app.retrievalReport(t,request);assert.equal(r.metrics.attempts,0);assert.equal(r.sections.length,0);
 await practice(x,t,s,false);r=app.retrievalReport(t,request);assert.equal(r.metrics.attempts,1);const raw=JSON.stringify(r);for(const term of ['SYNTH-A','student-a','MusLa','Nucleus','Cell membrane','learnerId','sessionId','submission','answers','receipt'])assert.ok(!raw.includes(term),term);
 const other=app.retrievalReport(m,{classId:'MusLa'});assert.deepEqual(other.rows.map(r=>r.code),['10001']);assert.equal(other.metrics.attempts,1);
});
test('aggregate-only days invalidate a target without pretending to be intervention or failed recall',async()=>{
 const x=setup(),{app,login,day}=x,t=await login('teacher-SciL'),s=await login('student-a');release(app,t);await practice(x,t,s,false);day('2027-02-17');
 app.ingestVerified({id:'SYNTH-AGG',learnerId:'SYNTH-A',classId:'SciL',date:'2027-02-17',questions:5,earned:5,available:5});
 let r=app.retrievalReport(t,request);assert.equal(r.metrics.questions,7);assert.equal(r.metrics.verifiedAnswers,2);assert.equal(r.metrics.incomplete,1);assert.equal(r.metrics.checked,0);assert.equal(r.metrics.due,0);assert.equal(r.rows[0].targets[0].due,null);
 day('2027-02-18');await practice(x,t,s,true);assert.equal(app.retrievalReport(t,request).metrics.incomplete,1);
 day('2027-02-19');await practice(x,t,s,false);r=app.retrievalReport(t,request);assert.equal(r.metrics.incomplete,0);assert.equal(r.rows[0].targets[0].initial.date,'2027-02-19');
});
test('same-day multiple sessions are ambiguous even if both correct',async()=>{
 const x=setup(),{app,login,day}=x,t=await login('teacher-SciL'),s=await login('student-a');release(app,t);await practice(x,t,s,false);day('2027-02-17');await practice(x,t,s,true);await practice(x,t,s,true);
 const r=app.retrievalReport(t,request);assert.equal(r.metrics.ambiguousDays,1);assert.equal(r.metrics.checked,0);assert.equal(r.metrics.incomplete,1);assert.equal(r.metrics.questions,6);
});
test('former class members retain historical effort but not actionable totals; new class cannot see old history',async()=>{
 const state=fixture();state.classes.push({id:'SYNTH-SciB',subject:'science',year:2027,cohort:'SYNTH-2027'});const x=setup(state),{app,login,day}=x,t=await login('teacher-SciL'),h=await login('head-science'),s=await login('student-a'),admin=await login('administrator');release(app,t);await practice(x,t,s,false);
 app.transferStudent(admin,{learnerId:'SYNTH-A',fromClass:'SciL',toClass:'SYNTH-SciB',effective:'2027-02-15',expected:1});day('2027-02-17');
 const r=app.retrievalReport(t,request);assert.equal(r.metrics.currentRoster,1);assert.equal(r.metrics.formerRoster,1);assert.equal(r.metrics.due,0);assert.equal(r.rows[0].current,false);assert.equal(r.rows[0].attempts,1);
 assert.throws(()=>app.retrievalReport(t,{classId:'SYNTH-SciB'}),/denied/);assert.equal(app.retrievalReport(h,{classId:'SYNTH-SciB'}).rows[0].attempts,0);
});
test('partial delayed review requires distinct item IDs and bank editions are separate',()=>{
 const b=fixture().banks[0],b2={...b,version:'2.0'},qs=activity(b).questions,results=[],attempts=[];
 const add=(date,version,ids,right)=>{const id='SYNTH-'+results.length,items=ids.map(i=>({key:JSON.stringify([b.id,version,qs[i].id]),answer:qs[i].answer,marks:qs[i].marks})),answers=ids.map(i=>right?qs[i].answer:qs[i].options.find(o=>o!==qs[i].answer));results.push({id,learnerId:'SYNTH-A',classId:'SciL',subject:'science',date,questions:ids.length,earned:right?ids.length:0,available:ids.length});attempts.push({id,learnerId:'SYNTH-A',classId:'SciL',date,items,submission:{answers}});};
 const report=()=>projectClass({classId:'SciL',subject:'science',asOf:'2027-03-01',learners:[{id:'SYNTH-A',code:'10001',current:true}],results,attempts,banks:[b,b2]});
 add('2027-02-01','1.0',[0,1],false);add('2027-02-08','1.0',[0],true);add('2027-02-09','1.0',[0],true);add('2027-02-10','2.0',[0,1],true);let r=report();assert.equal(r.rows[0].targets[0].pending,1);assert.equal(r.metrics.checked,0);
 add('2027-02-11','1.0',[1],true);r=report();assert.equal(r.metrics.checked,1);assert.equal(r.metrics.successful,1);
});
test('revoked/expired staff sessions cannot retrieve cached or fresh reports',async()=>{
 const x=setup(),{app,login,day}=x,t=await login('teacher-SciL'),admin=await login('administrator');
 assert.equal(app.retrievalReport(t,request).metrics.currentRoster,2);
 app.setStaffActive(admin,{accountId:'teacher-SciL',expected:1,active:false});assert.throws(()=>app.retrievalReport(t,request),/denied/);
 app.setStaffActive(admin,{accountId:'teacher-SciL',expected:2,active:true});assert.throws(()=>app.retrievalReport(t,request),/denied/);
 const restored=await login('teacher-SciL');assert.equal(app.retrievalReport(restored,request).classId,'SciL');day('2028-01-01');assert.throws(()=>app.retrievalReport(restored,request),/denied/);
});
test('workspace script invokes scoped route and discards detached view responses',async()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const js=fs.readFileSync(path.join(__dirname,'../teacher/school/workspace.js'),'utf8'),calls=[],nodes=[];
 const make=(tag,...children)=>({tag,children,disabled:false,isConnected:true,replaceChildren(...c){this.children=c;}});
 let resolve;const api=(route,data)=>{calls.push({route,data});return new Promise(r=>resolve=r);};
 const ctx=vm.createContext({workspace:{classes:[{id:'SciL',subject:'science'}]},content:{append(...n){nodes.push(...n);}},api,el:(tag,attrs,...children)=>make(tag,...children),button:(label,click)=>({...make('button',label),click}),field:(label,node)=>make('field',label,node),panel:(title,...children)=>make('panel',title,...children),table:(heads,rows)=>make('table',heads,rows),date:s=>s,names:{},select:()=>({value:'SciL',addEventListener(){}})});
 vm.runInContext(js,ctx);vm.runInContext("teacherTab='Retrieval progress';teacherRetrieval()",ctx);
 const read=nodes[0].children.at(-1),body=nodes[1],pending=read.click();assert.equal(read.disabled,true);assert.equal(calls[0].route,'retrieval-report');assert.equal(JSON.stringify(calls[0].data),'{"classId":"SciL"}');
 body.isConnected=false;resolve({});await pending;assert.equal(read.disabled,false);assert.equal(body.children[0].children[0],'Loading authorised class evidence…');
});
