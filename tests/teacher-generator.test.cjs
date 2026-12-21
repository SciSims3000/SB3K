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
