const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const c=vm.createContext({});for(const id of ['builder-model','library-model'])vm.runInContext(extract(id),c);
const B=vm.runInContext('Builder',c),L=vm.runInContext('ActivityLibrary',c);
function fixture(){const a=B.normaliseIdentity(JSON.parse(fs.readFileSync('activities/demo-science-7-1.json','utf8')));B.setType(a.questions[0],'number');Object.assign(a.questions[0],{answer:9.8,tolerance:0.1});return a}
test('numerical schema validates finite values, defaults exact, and rejects invalid or ambiguous keys',()=>{
 const a=fixture(),q=a.questions[0];assert.equal(B.validate(a).length,0);assert.ok(!('options' in q));
 for(const [answer,tolerance] of [[NaN,0],[Infinity,0],[0,-1],[0,null],[0,Infinity],[1e301,0],[1e-301,0],[1234567890123456,0],['9.8',0]]){Object.assign(q,{answer,tolerance});assert.ok(B.validate(a).length)}
 Object.assign(q,{answer:0,tolerance:0});assert.equal(B.validate(a).length,0);
 B.setType(q,'short_answer');assert.equal(q.answers.length,0);assert.ok(!('tolerance' in q));assert.ok(!('answer' in q));
 B.setType(q,'number');assert.equal(q.answer,null);assert.equal(q.tolerance,0);
 B.setType(q,'mcq');assert.equal(q.options.length,4);assert.equal(q.answer,'');
});
test('number parsing and exact decimal tolerance handle boundaries, signed values, scientific notation and precision',()=>{
 for(const [raw,n] of [['0',0],[' -2.5 ',-2.5],['.1',0.1],['2.',2],['+9.8e-1',0.98],['1e-300',1e-300],['1e300',1e300],['1.2300000000000000000',1.23]])assert.equal(B.parseNumberAnswer(raw),n,raw);
 for(const raw of ['','   ','0x10','1,000','5 kg','NaN','Infinity','1e301','1e-301','1e-999','1234567890123456','1.000000000000001'])assert.equal(B.parseNumberAnswer(raw),null,raw);
 for(const [v,e,t,ok] of [[9.7,9.8,.1,true],[9.9,9.8,.1,true],[9.9000000000001,9.8,.1,false],[-9.7,-9.8,.1,true],[-.1,.1,.2,true],[-.1,.1,.19,false],[0,0,0,true],[.00001,0,0,false],[1.1e-30,1e-30,1e-31,true],[0,1e300,1e300,true],[-1e300,1e300,1e300,false]])assert.equal(B.decimalWithin(v,e,t),ok,[v,e,t].join(','));
});
test('numerical questions round trip through library, generation, review and publisher',()=>{
 const a=fixture();assert.ok(L.draftShape(a));assert.equal(JSON.stringify(B.parse(B.serialise(a))),JSON.stringify(a));
 const review=B.reviewBank(a);assert.equal(review.invalidAnswers.length,0);assert.equal(review.distribution.reduce((n,g)=>n+g.indices.length,0),a.questions.length-1);
 const {activity}=B.generateQuiz(a,{id:'generated-number',title:'Numerical quiz',count:a.questions.length},()=>0.3);
 const targetPath='activities/'+activity.activityId+'.json',p=require('../teacher/publishing/publish.cjs').plan(process.cwd(),{schema:1,status:'pending-review',activity:JSON.parse(JSON.stringify(activity)),manifestEntry:{id:activity.activityId,title:activity.title,subject:activity.subject,yearLevel:activity.yearLevel,path:targetPath},targetPath});
 assert.ok(JSON.parse(p.files[targetPath]).questions.some(q=>q.type==='number'&&q.tolerance===0.1));
});
test('numerical editor preserves zero, updates tolerance and previews typed answer',()=>{
 const els=new Map(),stored=new Map();function el(id){if(!els.has(id))els.set(id,{value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]}});return els.get(id)}
 const ctx=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),ctx);
 vm.runInContext('replace('+JSON.stringify(fixture())+')',ctx);assert.match(el('editor').innerHTML,/data-q="tolerance"/);
 const input=(q,value)=>el('editor').events.input({target:{dataset:{q},value}});
 input('answer','0');input('tolerance','0.01');assert.equal(vm.runInContext('activity.questions[0].answer',ctx),0);
 const type=value=>el('preview').events.input({target:{dataset:{shortPreview:''},value}}),click=value=>el('preview').events.click({target:{closest:()=>({dataset:{preview:value}})}});
 type('-0.01');click('submit');assert.match(el('preview').innerHTML,/Correct\./);
 click('reset');type('0.011');click('submit');assert.match(el('preview').innerHTML,/Not correct/);
});
