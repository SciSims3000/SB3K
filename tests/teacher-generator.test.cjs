const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const B=vm.runInNewContext(extract('builder-model')+';Builder');
const fixture=()=>JSON.parse(fs.readFileSync('activities/year7-cells-revision.json','utf8'));
const config=(overrides={})=>({id:'cells-generated',title:'Cells quiz',count:12,difficulty:'mixed',strategy:'coverage',tags:[],...overrides});
const plain=x=>JSON.parse(JSON.stringify(x));
test('generates exact distinct fixed-length set, preserving source and original question contents',()=>{
 const a=fixture(),before=JSON.stringify(a),{activity,report}=B.generateQuiz(a,config(),()=>0.3);
 assert.equal(JSON.stringify(a),before);assert.equal(activity.questions.length,12);assert.equal(new Set(activity.questions.map(q=>q.id)).size,12);
 assert.equal(activity.settings.fixedQuestionSet,true);assert.equal(activity.activityId,'cells-generated');assert.equal(activity.version,'1.0');
 for(const q of activity.questions)assert.deepEqual(plain(q),a.questions.find(x=>x.id===q.id));
 assert.equal(report.marks,activity.questions.reduce((s,q)=>s+q.marks,0));assert.ok(report.difficulty.easy>0&&report.difficulty.standard>0&&report.difficulty.hard>0);
 assert.equal(B.validate(activity).length,0);
});
test('filters by selected tags and difficulty and reports coverage gaps',()=>{
 const a=fixture(),tag=a.questions.find(q=>q.difficulty==='easy'&&q.curriculum.length).curriculum[0].id;
 const {activity,report}=B.generateQuiz(a,config({count:1,difficulty:'easy',tags:[tag]}),()=>0.3);
 assert.equal(activity.questions[0].difficulty,'easy');assert.ok(activity.questions[0].curriculum.some(t=>t.id===tag));assert.equal(report.tags[0].selected,1);
 const r=B.generateQuiz(a,config({count:1,difficulty:'any'}),()=>0.3).report;
 assert.ok(r.tags.some(t=>t.selected===0));
});
test('rejects invalid bank, duplicate ID, unavailable count and filter options',()=>{
 const a=fixture();for(const option of [{id:a.activityId},{count:0},{count:500},{title:''},{tags:['none']},{difficulty:'impossible'},{strategy:'invalid'}])assert.throws(()=>B.generateQuiz(a,config(option)));
 a.questions[0].answer='not an option';assert.throws(()=>B.generateQuiz(a,config()),/source bank/);
});
test('publishing dry run preserves fixed question set',()=>{
 const {plan}=require('../teacher/publishing/publish.cjs'),{activity:a}=B.generateQuiz(fixture(),config(),()=>0.3);
 const targetPath='activities/'+a.activityId+'.json',p=plan(process.cwd(),{schema:1,status:'pending-review',activity:plain(a),manifestEntry:{id:a.activityId,title:a.title,subject:a.subject,yearLevel:a.yearLevel,path:targetPath},targetPath});
 assert.equal(JSON.parse(p.files[targetPath]).settings.fixedQuestionSet,true);
});
test('generator dialog previews safely, saves separate new library entry and blocks stale settings',()=>{
 const els=new Map(),stored=new Map();let opened=null;
 function el(id){if(!els.has(id))els.set(id,{id,value:'',selectedOptions:[],textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]},showModal(){opened=id},close(){opened=null}});return els.get(id)}
 const a=fixture();a.questions[0].question='<script>test</script>';
 const c=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true,location:{search:'?view=generate'},URLSearchParams});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 assert.equal(opened,'generate-dialog');vm.runInContext('replace('+JSON.stringify(a)+')',c);el('generate-quiz').onclick();
 el('generate-count').value=String(a.questions.length);el('generate-preview-button').onclick();assert.equal(el('generate-save').disabled,false);assert.match(el('generate-preview').innerHTML,/&lt;script&gt;/);
 el('generate-count').value='12';el('generate-save').onclick();assert.match(el('generate-status').textContent,/changed/);
 el('generate-preview-button').onclick();const before=vm.runInContext('JSON.stringify(activity)',c);el('generate-save').onclick();assert.match(el('generate-status').textContent,/Saved as a new library activity/);
 assert.equal(vm.runInContext('JSON.stringify(activity)',c),before);assert.equal(vm.runInContext('readLibrary().entries.length',c),1);
 el('generate-preview-button').onclick();el('generate-save').onclick();assert.match(el('generate-status').textContent,/already exists/);
});

test('revision target matches exact existing tags, proposes a bounded count, rejects missing and ambiguous tags',()=>{
 const a=fixture(),tags=B.reviewBank(a).coverage.slice(0,3).map(t=>t.id),raw=JSON.stringify(tags),target=B.revisionTarget(a,raw);
 assert.deepEqual(plain(target.tags),plain(tags));assert.equal(target.count,Math.min(10,target.eligible));assert.ok(target.eligible>0);
 const result=B.generateQuiz(a,config({tags:target.tags,count:target.count,requireAllTags:true,difficulty:'any',timerMode:'untimed',feedbackMode:'immediate'}),()=>0.3);
 assert.ok(result.report.tags.every(t=>t.selected>0));assert.ok(result.activity.questions.every(q=>q.curriculum.some(t=>tags.includes(t.id))));
 assert.equal(result.activity.settings.timerMode,'untimed');assert.equal(result.activity.settings.feedback.afterEachQuestion,true);assert.ok(!('requireAllTags' in result.activity));
 for(const raw of ['','{}','[]','["missing"]','["a","a"]','[1]','[" a"]','["a","b","c","d"]',JSON.stringify({tags,studentId:'00001'})])assert.throws(()=>B.revisionTarget(a,raw));
 const duplicateName=JSON.parse(JSON.stringify(a)),tag=tags[0],q=duplicateName.questions.find(q=>q.curriculum.some(t=>t.id===tag));
 q.curriculum.find(t=>t.id===tag).name='Different name';
 assert.throws(()=>B.revisionTarget(duplicateName,JSON.stringify([tag])),/inconsistent/);
});
test('targeted generation rejects incomplete target coverage without falling back to the whole bank',()=>{
 const a=fixture(),tags=B.reviewBank(a).coverage.slice(0,3).map(t=>t.id);
 assert.throws(()=>B.generateQuiz(a,config({tags:[],requireAllTags:true,count:1})),/requires curriculum tags/);
 // Construct a deliberately disjoint fixture even when the source bank has overlapping tags.
 const first=plain(a.questions.find(q=>q.curriculum.some(t=>t.id==='SCI-7.3.1')));
 const second=plain(a.questions.find(q=>q.curriculum.some(t=>t.id==='SCI-7.3.2')));
 first.curriculum=first.curriculum.filter(t=>t.id==='SCI-7.3.1');
 second.curriculum=second.curriculum.filter(t=>t.id==='SCI-7.3.2');
 const bank={...a,questions:[first,second]};
 const target=bank.questions.map(q=>q.curriculum[0].id);
 assert.throws(()=>B.generateQuiz(bank,config({tags:target,count:1,requireAllTags:true,difficulty:'any'})),/cover every requested tag/);
 const ok=B.generateQuiz(bank,config({tags:target,count:2,requireAllTags:true,difficulty:'any'}));assert.equal(ok.report.tags.length,2);assert.ok(ok.report.tags.every(t=>t.selected===1));
});
test('revision handoff UI previews, invalidates changed or missing tags, saves only reviewed quiz content',()=>{
 const els=new Map(),stored=new Map();
 function el(id){if(!els.has(id)){
  const e={id,value:'',textContent:'',innerHTML:'',options:[],events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]},showModal(){},close(){}};
  Object.defineProperty(e,'selectedOptions',{get(){return this.options.filter(o=>o.selected)}});els.set(id,e);
 }return els.get(id)}
 const a=fixture(),c=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 vm.runInContext('replace('+JSON.stringify(a)+')',c);el('generate-quiz').onclick();
 const tags=B.reviewBank(a).coverage.slice(0,2).map(t=>t.id);
 el('generate-tags').options=B.reviewBank(a).coverage.map(t=>({value:t.id,selected:false}));
 const input=el('generate-revision-target');input.value=JSON.stringify(tags);input.events.input();el('generate-preview-button').onclick();assert.match(el('generate-status').textContent,/Apply the current revision targets/);
 el('generate-apply-target').onclick();assert.equal(el('generate-timer').value,'untimed');assert.equal(el('generate-feedback').value,'immediate');assert.match(el('generate-target-status').textContent,/matching questions/);
 assert.deepEqual(plain(el('generate-tags').selectedOptions.map(o=>o.value)),plain(tags));
 el('generate-preview-button').onclick();assert.equal(el('generate-save').disabled,false);assert.match(el('generate-preview').innerHTML,/Untimed/);
 el('generate-tags').options.find(o=>o.selected).selected=false;el('generate-tags').events.input();el('generate-preview-button').onclick();assert.match(el('generate-status').textContent,/differ from revision targets/);
 el('generate-apply-target').onclick();el('generate-preview-button').onclick();el('generate-save').onclick();assert.match(el('generate-status').textContent,/Saved as a new library activity/);
 const saved=plain(vm.runInContext('readLibrary().entries[0].revisions[0].activity',c));
 assert.ok(saved.questions.every(q=>q.curriculum.some(t=>tags.includes(t.id))));assert.ok(tags.every(t=>saved.questions.some(q=>q.curriculum.some(c=>c.id===t))));
 assert.ok(!('revisionTarget' in saved));assert.equal(vm.runInContext('JSON.stringify(activity)',c),JSON.stringify(a));
 input.value='["missing"]';input.events.input();el('generate-apply-target').onclick();assert.match(el('generate-target-status').textContent,/missing/);el('generate-preview-button').onclick();assert.equal(el('generate-save').disabled,true);
 el('generate-clear-target').onclick();assert.equal(input.value,'');assert.equal(el('generate-tags').selectedOptions.length,0);
});
