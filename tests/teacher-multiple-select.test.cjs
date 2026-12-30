const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const context=vm.createContext({});vm.runInContext(extract('builder-model'),context);vm.runInContext(extract('library-model'),context);
const B=vm.runInContext('Builder',context),L=vm.runInContext('ActivityLibrary',context);
function fixture(){const a=B.normaliseIdentity(JSON.parse(fs.readFileSync('activities/demo-science-7-1.json','utf8'))),q=a.questions[0];B.setType(q,'multi_select');q.answers=q.options.slice(0,2);return a}
test('multiple-select validates, preserves correct options when edited, and rejects ambiguous keys',()=>{
 const a=fixture(),q=a.questions[0];assert.equal(B.validate(a).length,0);assert.ok(!('answer' in q));
 B.setOption(q,0,'Revised');assert.ok(q.answers.includes('Revised'));assert.equal(B.validate(a).length,0);
 B.removeOption(q,0);assert.equal(q.answers.length,1);assert.ok(B.validate(a).length);
 q.answers=[q.options[0],q.options[0]];assert.ok(B.validate(a).length);
 q.answers=[q.options[0],'not an option'];assert.ok(B.validate(a).length);
 q.answers=q.options.slice(0,2);q.answer=q.options[0];assert.ok(B.validate(a).length);
});
test('multiple-select survives serialisation, library and quiz generation; review excludes single-answer position charts',()=>{
 const a=fixture();assert.equal(JSON.stringify(B.parse(B.serialise(a))),JSON.stringify(a));assert.ok(L.draftShape(a));
 const review=B.reviewBank(a);assert.equal(review.invalidAnswers.length,0);assert.equal(review.distribution.reduce((n,g)=>n+g.indices.length,0),a.questions.length-1);
 const {activity}=B.generateQuiz(a,{id:'generated-multi',title:'Generated multi',count:a.questions.length},()=>0.3);
 assert.ok(activity.questions.some(q=>q.type==='multi_select'&&q.answers.length===2));
 const targetPath='activities/'+activity.activityId+'.json',p=require('../teacher/publishing/publish.cjs').plan(process.cwd(),{schema:1,status:'pending-review',activity:JSON.parse(JSON.stringify(activity)),manifestEntry:{id:activity.activityId,title:activity.title,subject:activity.subject,yearLevel:activity.yearLevel,path:targetPath},targetPath});
 assert.ok(JSON.parse(p.files[targetPath]).questions.some(q=>q.type==='multi_select'));
});
test('editor supports selecting question type, multiple correct checkboxes, preview submission and reset',()=>{
 const elements=new Map(),storage=new Map();
 function el(id){if(!elements.has(id))elements.set(id,{value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]}});return elements.get(id)}
 const c=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 vm.runInContext('replace('+JSON.stringify(fixture())+')',c);
 assert.match(el('editor').innerHTML,/type="checkbox" name="correct"/);
 const click=value=>el('preview').events.click({target:{closest:()=>({dataset:{preview:value}})}});
 click('1');click('0');click('submit');assert.match(el('preview').innerHTML,/Correct\./);click('reset');click('0');click('submit');assert.match(el('preview').innerHTML,/Not correct/);
 el('editor').events.input({target:{dataset:{q:'type'},value:'mcq'}});assert.match(el('editor').innerHTML,/type="radio" name="correct"/);assert.equal(vm.runInContext('activity.questions[0].answer',c),'');
});
