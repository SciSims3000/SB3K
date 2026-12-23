const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../teacher/analytics.js'),{makeDemoData,ACTIVITIES}=require('../teacher/demo-fixtures.js');
const data=makeDemoData(),model=A.completed(data),base={attempts:'latest'};
test('fixture is synthetic, all completed reports join exactly once, pending is excluded',()=>{
 assert.equal(model.accepted.length,data.submissions.length);assert.equal(model.excluded,0);assert.equal(model.pending,1);
 assert.ok(data.submissions.every(r=>/^\d{5}$/.test(r['Student ID'])&&r['Student Name']===''));
});
test('latest attempt policy retains one session per student, activity version and mode',()=>{
 const all=A.select(model,{attempts:'all'}),latest=A.select(model,base);
 assert.ok(all.attemptCount>latest.attemptCount);
 assert.equal(new Set(latest.rows.map(r=>JSON.stringify([A.identity(r),A.activityKey(r),r.Mode]))).size,latest.attemptCount);
 for(const r of latest.rows)assert.equal(r['Received Timestamp'],all.rows.filter(s=>A.identity(s)===A.identity(r)&&A.activityKey(s)===A.activityKey(r)&&s.Mode===r.Mode).map(s=>s['Received Timestamp']).sort().at(-1));
});
test('filters propagate to all aggregates and retain weighted mark proportions',()=>{
 const activity=JSON.stringify([ACTIVITIES[0].activityId,ACTIVITIES[0].version]),v=A.select(model,{...base,activity,className:'7A',mode:'homework'});
 assert.ok(v.attemptCount>0);assert.equal(v.classes.length,1);assert.equal(v.classes[0].name,'7A');assert.ok(v.rows.every(r=>r.Class==='7A'&&r.Mode==='homework'&&A.activityKey(r)===activity));
 assert.equal(v.percent,100*v.rows.reduce((s,r)=>s+r.Score,0)/v.rows.reduce((s,r)=>s+r['Total Marks'],0));
 assert.equal(v.questions.length,10);assert.equal(v.concepts.length,5);
 assert.ok(v.questions.every(q=>q.wrong===q.timeouts+q.answers.reduce((n,a)=>n+a.count,0)));
 assert.ok(v.concepts.every((c,i)=>i===0||c.percent>=v.concepts[i-1].percent));
});
test('duplicates, partial reports, missing receipts and still-pending summaries are excluded',()=>{
 for(const mutate of [
 d=>d.submissions.push({...d.submissions[0]}),
 d=>d.responses.splice(0,1),
 d=>d.receipts.splice(0,1),
 d=>d.queue[0].State='PENDING',
 d=>d.curriculum.splice(0,1),
 d=>d.responses[0]['Marks Awarded']=100,
 ]){const d=makeDemoData();const id=d.submissions[0]['Session ID'];mutate(d);const m=A.completed(d);assert.ok(!m.accepted.some(r=>r['Session ID']===id));assert.ok(m.excluded>0);}
});
test('empty selection yields no invented zero percent',()=>{const v=A.select(model,{...base,className:'No class'});assert.equal(v.percent,null);assert.equal(v.attemptCount,0);assert.equal(v.questions.length,0);});
test('all activity view keeps question IDs from separate activities distinct',()=>{const v=A.select(model,base);assert.equal(v.questions.length,16);assert.equal(v.classes.length,3);});
test('CSV uses filtered attempts, escapes formulas and preserves leading zero IDs as text convention',()=>{
 const v=A.select(model,{...base,className:'7B'});assert.equal(A.csv(v.rows).split('\r\n').length,v.attemptCount+1);
 const c=A.csv([{'Class':'=1+1','Student ID':'00001','Activity Title':'A,"B"'}]);assert.ok(c.includes('"\'=1+1"'));assert.ok(c.includes('"\'00001"'));assert.ok(c.includes('"A,""B"""'));
});
test('dashboard renders filters, handles empty results and opens inspection dialogs',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
 const els=new Map();
 function el(id){if(!els.has(id))els.set(id,{id,value:id==='attempts'?'latest':'',innerHTML:'',textContent:'',events:{},replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';},addEventListener(k,v){this.events[k]=v;},showModal(){this.open=true;},close(){this.open=false;}});return els.get(id);}
 const context=vm.createContext({console,document:{getElementById:el},Option:function(text,value){this.text=text;this.value=value;},Intl,Date});
 for(const file of ['analytics.js','demo-fixtures.js','dashboard.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../teacher',file),'utf8'),context,{filename:file});
 assert.match(el('metrics').innerHTML,/Students with results/);assert.match(el('timing').innerHTML,/validated timed responses/);assert.match(el('difficulty').innerHTML,/Hard/);assert.match(el('questions').innerHTML,/data-question="0"/);assert.match(el('students').innerHTML,/90001/);assert.match(el('students').innerHTML,/Revision &amp; attempts/);
 el('class').value='7B';el('class').events.change();assert.match(el('students').innerHTML,/90101/);assert.doesNotMatch(el('students').innerHTML,/90001/);
 assert.match(el('progress').innerHTML,/7B/);assert.doesNotMatch(el('progress').innerHTML,/7A/);assert.match(el('progress').innerHTML,/data-progress="0"/);
 el('progress').events.click({target:{closest:()=>({dataset:{progress:'0'}})}});assert.equal(el('detail').open,true);assert.match(el('detailBody').innerHTML,/Earlier/);assert.match(el('detailBody').innerHTML,/Later/);assert.doesNotMatch(el('detailBody').innerHTML,/90001/);el('close').events.click();
 assert.match(el('interventions').innerHTML,/7B/);assert.doesNotMatch(el('interventions').innerHTML,/7A/);assert.match(el('interventions').innerHTML,/data-intervention="0"/);
 el('interventions').events.click({target:{closest:()=>({dataset:{intervention:'0'}})}});assert.equal(el('detail').open,true);assert.match(el('detailTitle').textContent,/7B/);assert.match(el('detailBody').innerHTML,/Student code/);assert.doesNotMatch(el('detailBody').innerHTML,/90001/);assert.match(el('detailBody').innerHTML,/id="revision-tags"/);el('close').events.click();
 el('questions').events.click({target:{closest:()=>({dataset:{question:'0'}})}});assert.equal(el('detail').open,true);assert.match(el('detailBody').innerHTML,/Correct answer/);
 el('close').events.click();assert.equal(el('detail').open,false);
 el('students').events.click({target:{closest:()=>({dataset:{student:'0'}})}});assert.match(el('detailBody').innerHTML,/Curriculum breakdown/);assert.match(el('detailBody').innerHTML,/Suggested revision plan/);assert.match(el('detailBody').innerHTML,/Progress over time/);assert.match(el('detailBody').innerHTML,/Limited evidence/);
 el('search').value='not-a-demo-student';el('search').events.input();assert.match(el('students').innerHTML,/No students/);
 el('class').value='No class';el('class').events.change();assert.equal(el('export').disabled,true);assert.match(el('questions').innerHTML,/No questions/);assert.match(el('interventions').innerHTML,/No intervention groups/);assert.match(el('progress').innerHTML,/No comparable ordered pairs/);
 el('reset').events.click();assert.equal(el('export').disabled,false);
});

test('timing only includes validated metadata and excludes timeout from median and distractors',()=>{
 const d=makeDemoData(),first=d.submissions[0],id=first['Session ID'];first['Timer Mode']='normal';
 const q=d.responses.filter(r=>r['Session ID']===id);
 for(const r of q){delete r['Time Limit (Seconds)'];delete r['Response Time (Milliseconds)'];delete r['Timed Out?'];}
 const wrong=q.find(r=>r['Correct?']==='No'), [a,b,c]=q.filter(r=>r!==wrong);
 const timed=(r,ms,out='No')=>Object.assign(r,{'Time Limit (Seconds)':30,'Response Time (Milliseconds)':ms,'Timed Out?':out});
 timed(wrong,30000,'Yes');wrong['Selected Answer']='[Time expired]';
 timed(a,2000);timed(b,6000);timed(c,30000); // invalid: non-timeout at deadline
 const v=A.select(A.completed({...d,submissions:[first]}),{attempts:'all'});
 assert.equal(v.timing.timedCount,3);assert.equal(v.timing.timeouts,1);assert.equal(v.timing.medianMs,4000);
 assert.equal(v.timing.unrecorded,q.length-3);assert.equal(v.timing.timeoutRate,100/3);
 const item=v.questions.find(r=>r.id===wrong['Question ID']);assert.equal(item.wrong,1);assert.equal(item.otherWrong,0);assert.equal(item.answers.length,0);assert.equal(item.medianMs,null);
 assert.equal(v.timingByMode[0].mode,'normal');assert.equal(v.timingByMode[0].medianMs,4000);
 assert.equal(A.timing({...a,'Response Time (Milliseconds)':'2000'},'normal'),null);
 assert.equal(A.timing(a,'turbo'),null);assert.equal(A.timing(a,''),null);
 assert.equal(A.timing({...wrong,'Selected Answer':'Earth'},'normal'),null);
});
test('difficulty weighted marks reconcile to total and legacy records remain visible',()=>{
 const v=A.select(model,base);assert.equal(v.difficulties.reduce((a,d)=>a+d.earned,0),v.earned);assert.equal(v.difficulties.reduce((a,d)=>a+d.available,0),v.available);
 assert.ok(v.difficulties.some(d=>d.level==='unspecified'));assert.ok(v.timingByMode.some(d=>d.mode==='turbo'));
 const d=makeDemoData();for(const r of d.submissions)delete r['Timer Mode'];for(const r of d.responses)for(const k of ['Question Difficulty','Time Limit (Seconds)','Response Time (Milliseconds)','Timed Out?'])delete r[k];
 const legacy=A.select(A.completed(d),base);assert.equal(legacy.earned,v.earned);assert.equal(legacy.timing.timedCount,0);assert.equal(legacy.timing.timeoutRate,null);assert.equal(legacy.timing.medianMs,null);
 assert.equal(legacy.difficulties.length,1);assert.equal(legacy.difficulties[0].level,'unspecified');
});

function planFixture(){
 const d={submissions:[],curriculum:[],responses:[],receipts:[],queue:[]};
 function add(id,cl,code,day,marks,mode='practice',version='1'){
  const base={'Session ID':id,'Activity ID':'revision','Activity Version':version,'Activity Title':'Revision',Mode:mode,Class:cl,'Student ID':code,'Student Name':'','Received Timestamp':'2026-12-'+day+'T00:00:00Z'};
  const total=marks.reduce((a,m)=>a+m[2],0),score=marks.reduce((a,m)=>a+m[1],0);
  d.submissions.push({...base,'Submitted Successfully':'Yes','Questions Attempted':1,'Curriculum Outcomes':marks.length,Score:score,'Total Marks':total||1});
  d.responses.push({...base,'Question Number':1,'Question ID':'q','Question Text':'Question','Correct?':score===total?'Yes':'No','Marks Awarded':score,'Marks Available':total||1});
  d.curriculum.push(...marks.map(([tag,earned,available])=>({...base,'Curriculum ID':tag,'Curriculum Name':'Concept '+tag,'Marks Awarded':earned,'Marks Available':available})));
  d.receipts.push({'Session ID':id});d.queue.push({'Session ID':id,State:'DONE'});
 }
 add('old','A','00001','01',[['X',3,4],['Y',1,2]]);
 add('latest','A','00001','02',[['X',0,2],['Y',1,2],['Z',3,4],['W',1,5],['V',0,1]]);
 add('other','B','00001','03',[['X',5,5]]);
 add('different','A','00002','03',[['X',4,4]]);
 add('practice','A','00001','03',[['X',1,2]],'homework');
 add('untagged','A','00003','03',[]);
 return d;
}
test('revision priorities are weighted, ordered, capped at three and use only filtered attempts',()=>{
 const m=A.completed(planFixture()),v=A.select(m,{className:'A',mode:'practice',attempts:'latest'}),s=v.students.find(s=>s.id==='00001'),p=s.revision;
 assert.equal(p.coveredAttempts,1);assert.equal(p.flagged,4);
 assert.deepEqual(p.focus.map(c=>c.id),['X','V','W']);assert.ok(p.focus.every(c=>c.priority==='review'&&c.limited));
 assert.equal(p.concepts.find(c=>c.id==='Y').priority,'consolidate');assert.equal(p.concepts.find(c=>c.id==='Z').priority,'maintain');
 const all=A.select(m,{className:'A',mode:'practice',attempts:'all'}).students.find(s=>s.id==='00001').revision;
 const x=all.concepts.find(c=>c.id==='X');assert.equal(x.percent,50);assert.equal(x.attempts,2);assert.equal(x.priority,'consolidate');assert.equal(x.limited,false);
 const byClass=A.select(m,{className:'B',attempts:'all'}).students[0].revision;assert.equal(byClass.concepts[0].percent,100);assert.equal(byClass.flagged,0);
 assert.equal(v.students.find(s=>s.id==='00003').revision.concepts.length,0);
 const homework=A.select(m,{className:'A',mode:'homework',attempts:'all'}).students[0].revision;assert.equal(homework.concepts[0].percent,50);
});
test('missing, inconsistent or invalid curriculum rows do not create zero mark recommendations',()=>{
 const d=planFixture(),r=d.curriculum.find(r=>r['Session ID']==='latest'&&r['Curriculum ID']==='X');r['Class']='B';
 const y=d.curriculum.find(r=>r['Session ID']==='latest'&&r['Curriculum ID']==='Y');y['Marks Awarded']='';
 const z=d.curriculum.find(r=>r['Session ID']==='latest'&&r['Curriculum ID']==='Z');z['Marks Available']=999;
 const p=A.select(A.completed(d),{className:'A',mode:'practice',attempts:'latest'}).students.find(s=>s.id==='00001').revision;
 assert.equal(p.invalidRows,3);assert.ok(!p.concepts.some(c=>['X','Y','Z'].includes(c.id)));assert.equal(p.coveredAttempts,1);
});
test('excluded pending and incomplete attempts never feed individual revision evidence',()=>{
 const d=planFixture();d.queue.find(r=>r['Session ID']==='latest').State='PENDING';
 const p=A.select(A.completed(d),{className:'A',mode:'practice',attempts:'latest'}).students.find(s=>s.id==='00001').revision;
 assert.equal(p.attemptCount,1);assert.equal(p.concepts.find(c=>c.id==='X').percent,75);assert.equal(p.flagged,1);
});

test('revision handoff contains only requested curriculum IDs and no student identity fields',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),els=new Map();
 function el(id){if(!els.has(id))els.set(id,{value:id==='attempts'?'latest':'',innerHTML:'',textContent:'',addEventListener(){},replaceChildren(...children){this.value=children[0]?.value||''}});return els.get(id)}
 const c=vm.createContext({document:{getElementById:el},Option:function(text,value){this.text=text;this.value=value;},Intl,Date});
 for(const file of ['analytics.js','demo-fixtures.js','dashboard.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../teacher',file),'utf8'),c);
 const plan={focus:[{id:'SCI-7.1.1',name:'Nature of science',priority:'review',percent:25,earned:1,available:4,attempts:1,limited:true},{id:'SCI-7.1.3',name:'Space science',priority:'consolidate',percent:50,earned:1,available:2,attempts:1,limited:true}],concepts:[],flagged:2,coveredAttempts:1,attemptCount:1,invalidRows:0,timeouts:0,timedCount:0,studentId:'00001',className:'TEST',session:'private'};
 const rendered=vm.runInContext('revisionHtml('+JSON.stringify(plan)+')',c);
 const target=rendered.match(/<textarea id="revision-tags"[^>]*>([^<]+)<\/textarea>/)[1].replaceAll('&quot;','"');
 assert.deepEqual(JSON.parse(target),['SCI-7.1.1','SCI-7.1.3']);
 assert.ok(!target.includes('00001')&&!target.includes('TEST')&&!target.includes('private'));
 const empty=vm.runInContext('revisionHtml({focus:[],concepts:[],flagged:0,coveredAttempts:0,attemptCount:1,invalidRows:0,timeouts:0,timedCount:0})',c);assert.doesNotMatch(empty,/id="revision-tags"/);
});

test('intervention groups use all flagged tags, class identity, unique students and correct evidence denominators',()=>{
 const d=planFixture();
 const score=(id,earned)=>{d.submissions.find(r=>r['Session ID']===id).Score=earned;d.responses.find(r=>r['Session ID']===id)['Marks Awarded']=earned;d.curriculum.find(r=>r['Session ID']===id)['Marks Awarded']=earned};
 score('different',2);score('other',0);
 const m=A.completed(d),v=A.select(m,{mode:'practice',attempts:'latest'}),i=v.interventions;
 const a=i.groups.find(g=>g.className==='A'&&g.id==='X'),b=i.groups.find(g=>g.className==='B'&&g.id==='X');
 assert.deepEqual(a.members.map(m=>m.code),['00001','00002']);assert.deepEqual([a.revisit,a.consolidate,a.flagged,a.assessed,a.unassessed,a.limited],[1,1,2,2,1,2]);
 assert.deepEqual(b.members.map(m=>m.code),['00001']);assert.equal(b.assessed,1);
 assert.ok(i.groups.some(g=>g.id==='Y'&&g.className==='A')); // Fourth individual priority, beyond the top-three handoff.
 assert.ok(!i.groups.some(g=>g.id==='Z'));assert.equal(i.flaggedStudents,3);assert.equal(i.memberCount,6);assert.equal(i.withoutEvidence,1);
 const latest=A.select(m,{className:'A',mode:'practice',attempts:'latest'}).interventions;
 const all=A.select(m,{className:'A',mode:'practice',attempts:'all'}).interventions;
 const x=all.groups.find(g=>g.id==='X');assert.equal(x.revisit,0);assert.equal(x.consolidate,2);assert.equal(x.assessed,2);assert.equal(x.members.find(m=>m.code==='00001').attempts,2);assert.equal(x.limited,1);
 assert.ok(latest.groups.every(g=>g.className==='A'));assert.equal(latest.flaggedStudents,2);
 assert.equal(A.select(m,{className:'Not a class'}).interventions.groups.length,0);
});
test('pending rows, invalid evidence, and tag name conflicts cannot inflate another group',()=>{
 const d=planFixture();d.queue.find(r=>r['Session ID']==='latest').State='PENDING';
 const g=A.select(A.completed(d),{className:'A',mode:'practice',attempts:'latest'}).interventions;
 assert.ok(!g.groups.some(r=>['V','W','X'].includes(r.id)));assert.equal(g.groups.find(r=>r.id==='Y').flagged,1);
 const d2=planFixture(),old=d2.curriculum.find(r=>r['Session ID']==='old'&&r['Curriculum ID']==='X');
 old['Curriculum Name']='Different definition';
 d2.curriculum.find(r=>r['Session ID']==='latest'&&r['Curriculum ID']==='Y')['Marks Available']=999;
 const g2=A.select(A.completed(d2),{className:'A',mode:'practice',attempts:'all'}).interventions;
 assert.equal(g2.groups.find(r=>r.id==='X'&&r.name==='Concept X').members[0].percent,0);
 assert.equal(g2.groups.find(r=>r.id==='Y').members[0].attempts,1); // Old valid evidence only.
 assert.ok(!g2.groups.some(r=>r.name==='Different definition')); // 75% is not flagged.
});

test('progress uses all matching history, separates contexts, and weights matched student percentages equally',()=>{
 const d=planFixture();
 function copy(id,newId,earned){
  for(const k of ['submissions','curriculum','responses','receipts','queue'])for(const row of d[k].filter(r=>r['Session ID']===id))d[k].push({...row,'Session ID':newId,...(['submissions','curriculum','responses'].includes(k)?{'Student ID':'00004'}:{})});
  const c=d.curriculum.filter(r=>r['Session ID']===newId);c.find(r=>r['Curriculum ID']==='X')['Marks Awarded']=earned;
  const score=c.reduce((a,r)=>a+r['Marks Awarded'],0);d.submissions.find(r=>r['Session ID']===newId).Score=score;d.responses.find(r=>r['Session ID']===newId)['Marks Awarded']=score;
 }
 copy('old','other-old',0);copy('latest','other-latest',2);
 const m=A.completed(d),f={className:'A',mode:'practice'},v=A.select(m,{...f,attempts:'latest'}),p=v.progress;
 assert.deepEqual(p,A.select(m,{...f,attempts:'all'}).progress);
 const x=p.groups.find(g=>g.id==='X'),y=p.groups.find(g=>g.id==='Y');
 assert.equal(x.context,'different');assert.equal(x.n,2);assert.equal(x.first,37.5);assert.equal(x.last,50);assert.equal(x.delta,12.5);assert.equal(x.higher,1);assert.equal(x.lower,1);assert.equal(x.limited,2);
 assert.equal(y.context,'same');assert.equal(y.unchanged,2);assert.equal(y.delta,0);assert.equal(p.pairCount,4);assert.equal(p.students,2);
 assert.ok(p.groups.every(g=>g.className==='A'));assert.ok(!p.groups.some(g=>g.id==='Z'));assert.equal(A.select(m,{className:'B'}).progress.pairCount,0);
 assert.equal(A.select(m,{className:'A',mode:'homework'}).progress.pairCount,0);
});
test('different activity/version and timer are labelled separately, and activity filter limits history',()=>{
 const d=planFixture();
 for(const k of ['submissions','curriculum','responses'])for(const r of d[k].filter(r=>r['Session ID']==='latest')){r['Activity ID']='targeted';r['Activity Version']='2';r['Activity Title']='Targeted practice';}
 const m=A.completed(d),p=A.select(m,{className:'A',mode:'practice'}).progress;
 const y=p.groups.find(g=>g.id==='Y');assert.equal(y.context,'different');assert.equal(y.members[0].last.activity,'Targeted practice');
 assert.equal(A.select(m,{className:'A',mode:'practice',activity:JSON.stringify(['revision','1'])}).progress.pairCount,0);
 const d2=planFixture();d2.submissions.find(r=>r['Session ID']==='latest')['Timer Mode']='turbo';
 assert.equal(A.select(A.completed(d2),{className:'A',mode:'practice'}).progress.groups.find(g=>g.id==='Y').context,'different');
});
test('progress excludes receipt-time ties, unknown dates, invalid evidence and pending attempts',()=>{
 const opts={className:'A',mode:'practice'};
 const a=planFixture();a.submissions.find(r=>r['Session ID']==='latest')['Received Timestamp']=a.submissions[0]['Received Timestamp'];
 const tied=A.select(A.completed(a),opts).progress;assert.equal(tied.pairCount,0);assert.equal(tied.tied,2);
 const b=planFixture();b.submissions.find(r=>r['Session ID']==='old')['Received Timestamp']='not dated';
 const undated=A.select(A.completed(b),opts).progress;assert.equal(undated.pairCount,0);assert.equal(undated.unorderable,2);
 const c=planFixture();c.curriculum.find(r=>r['Session ID']==='latest'&&r['Curriculum ID']==='X')['Marks Available']=999;
 assert.ok(!A.select(A.completed(c),opts).progress.groups.some(g=>g.id==='X'));
 const d=planFixture();d.queue.find(r=>r['Session ID']==='latest').State='PENDING';
 assert.equal(A.select(A.completed(d),opts).progress.pairCount,0);
 const e=planFixture();e.submissions.find(r=>r['Session ID']==='latest')['Received Timestamp']='2026-12-02T00:00:00.123Z';
 assert.equal(A.select(A.completed(e),opts).progress.pairCount,2);
});
