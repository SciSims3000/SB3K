const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const c=vm.createContext({});for(const id of ['builder-model','library-model'])vm.runInContext(extract(id),c);
const B=vm.runInContext('Builder',c),L=vm.runInContext('ActivityLibrary',c);
function fixture(){const a=B.normaliseIdentity(JSON.parse(fs.readFileSync('activities/demo-science-7-1.json','utf8')));B.setType(a.questions[0],'short_answer');a.questions[0].answers=['Cell membrane','Plasma membrane'];return a}
test('short answers validate alternatives, reject normalized duplicates, blank or oversized keys',()=>{
 const a=fixture(),q=a.questions[0];assert.equal(B.validate(a).length,0);assert.ok(!('options' in q));assert.ok(!('answer' in q));
 for(const keys of [[],[''],['Earth',' EARTH '],['a  b','a b'],['x'.repeat(201)],Array.from({length:11},(_,i)=>String(i))]){q.answers=keys;assert.ok(B.validate(a).length)}
 q.answers=['Earth'];assert.equal(B.validate(a).length,0);
 B.setType(q,'multi_select');assert.equal(q.options.length,4);assert.equal(q.answers.length,0);B.setType(q,'mcq');assert.equal(q.answer,'');
});
test('short answers round trip library, generator and publishing; excluded from MCQ positions',()=>{
 const a=fixture();assert.ok(L.draftShape(a));assert.equal(JSON.stringify(B.parse(B.serialise(a))),JSON.stringify(a));
 const review=B.reviewBank(a);assert.equal(review.invalidAnswers.length,0);assert.equal(review.distribution.reduce((n,g)=>n+g.indices.length,0),a.questions.length-1);
 const {activity}=B.generateQuiz(a,{id:'generated-short',title:'Short quiz',count:a.questions.length},()=>0.3);
 const targetPath='activities/'+activity.activityId+'.json',p=require('../teacher/publishing/publish.cjs').plan(process.cwd(),{schema:1,status:'pending-review',activity:JSON.parse(JSON.stringify(activity)),manifestEntry:{id:activity.activityId,title:activity.title,subject:activity.subject,yearLevel:activity.yearLevel,path:targetPath},targetPath});
 assert.ok(JSON.parse(p.files[targetPath]).questions.some(q=>q.type==='short_answer'));
});
test('editor changes accepted answers and short-answer preview checks variants',()=>{
 const els=new Map(),stored=new Map();function el(id){if(!els.has(id))els.set(id,{value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]}});return els.get(id)}
 const ctx=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),ctx);
 vm.runInContext('replace('+JSON.stringify(fixture())+')',ctx);assert.match(el('editor').innerHTML,/data-q="accepted"/);
 el('editor').events.input({target:{dataset:{q:'accepted'},value:'Earth\nThe Earth'}});
 const type=value=>el('preview').events.input({target:{dataset:{shortPreview:''},value}}),click=value=>el('preview').events.click({target:{closest:()=>({dataset:{preview:value}})}});
 type('  THE   EARTH ');click('submit');assert.match(el('preview').innerHTML,/Correct\./);
 click('reset');type('Mars');click('submit');assert.match(el('preview').innerHTML,/Not correct/);
});
