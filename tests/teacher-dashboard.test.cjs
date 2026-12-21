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
 assert.ok(v.questions.every(q=>q.wrong===q.answers.reduce((n,a)=>n+a.count,0)));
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
 assert.match(el('metrics').innerHTML,/Students with results/);assert.match(el('questions').innerHTML,/data-question="0"/);assert.match(el('students').innerHTML,/90001/);
 el('class').value='7B';el('class').events.change();assert.match(el('students').innerHTML,/90101/);assert.doesNotMatch(el('students').innerHTML,/90001/);
 el('questions').events.click({target:{closest:()=>({dataset:{question:'0'}})}});assert.equal(el('detail').open,true);assert.match(el('detailBody').innerHTML,/Correct answer/);
 el('close').events.click();assert.equal(el('detail').open,false);
 el('students').events.click({target:{closest:()=>({dataset:{student:'0'}})}});assert.match(el('detailBody').innerHTML,/Curriculum breakdown/);
 el('search').value='not-a-demo-student';el('search').events.input();assert.match(el('students').innerHTML,/No students/);
 el('class').value='No class';el('class').events.change();assert.equal(el('export').disabled,true);assert.match(el('questions').innerHTML,/No questions/);
 el('reset').events.click();assert.equal(el('export').disabled,false);
});
