const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../teacher/builder/index.html'),'utf8');
const model=html.match(/<script id="builder-model">([\s\S]*?)<\/script>/)[1];
const ui=html.match(/<script id="builder-ui">([\s\S]*?)<\/script>/)[1];
const B=vm.runInNewContext(model+';Builder');
const plain=x=>JSON.parse(JSON.stringify(x));
const fixture=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'../activities/demo-science-7-1.json'),'utf8'));
test('all existing activities import and export losslessly',()=>{
 const files=fs.readdirSync(path.join(__dirname,'../activities')).filter(f=>f.endsWith('.json')&&f!=='manifest.json');
 let n=0;for(const f of files){const raw=fs.readFileSync(path.join(__dirname,'../activities',f),'utf8'),a=B.parse(raw);n+=a.questions.length;assert.deepEqual(JSON.parse(B.serialise(a)),JSON.parse(raw),f)}assert.equal(n,556);
});
test('new quiz is a draft, blank export blocked',()=>{const a=B.newActivity();a.questions.push(B.newQuestion(a));assert.ok(B.validate(a).length);assert.throws(()=>B.serialise(a));});
test('question duplicate is independent, id unique, reorder preserves answer',()=>{const a=fixture(),original=plain(a.questions[0]);let i=B.duplicate(a,0);assert.equal(i,1);assert.notEqual(a.questions[i].id,original.id);a.questions[i].curriculum[0].name='Changed';assert.deepEqual(a.questions[0],original);i=B.move(a,i,1);assert.equal(i,2);assert.equal(a.questions[i].answer,original.answer);assert.equal(new Set(a.questions.map(q=>q.id)).size,a.questions.length);});
test('editing answer option updates exact answer; deleting correct option clears it',()=>{const a=fixture(),q=a.questions[0],i=q.options.indexOf(q.answer);B.setOption(q,i,'Revised');assert.equal(q.answer,'Revised');assert.equal(B.validate(a).length,0);B.removeOption(q,i);assert.equal(q.answer,'');assert.ok(B.validate(a).some(e=>e.message.includes('correct answer')));});
test('true/false creates compatible MCQ and minimum 2 options',()=>{const a=fixture(),q=B.newQuestion(a,true);q.question='Earth has a moon.';q.answer='True';a.questions.push(q);B.removeOption(q,0);assert.deepEqual(plain(q.options),['True','False']);assert.equal(B.validate(a).length,0);});
test('duplicate options, IDs, unsupported types, incorrect marks, invalid tag and unsafe image rejected',()=>{for(const change of [a=>a.questions[0].options[0]=a.questions[0].options[1],a=>a.questions[0].id=a.questions[1].id,a=>a.questions[0].type='essay',a=>a.questions[0].marks=0,a=>a.questions[0].curriculum.push({id:'',name:''}),a=>a.questions[0].image={src:'javascript:alert(1)',alt:'Invalid'},a=>a.settings.passingPercentage=101]){const a=fixture();change(a);assert.ok(B.validate(a).length);assert.throws(()=>B.parse(JSON.stringify(a)));}});
test('unknown imported metadata and optional diagrams survive export',()=>{const a=fixture();a.custom={nested:['value']};a.questions[0].image={src:'activities/images/forces-balanced.png',alt:'Force arrows',caption:'Diagram'};a.questions[0].difficulty='hard';a.questions[0].custom='preserve';assert.deepEqual(JSON.parse(B.serialise(B.parse(JSON.stringify(a)))),a);});
test('UI loads, creates question, toggles preview and exports valid sample with fake DOM',()=>{const els=new Map(),storage=new Map(),downloads=[];function el(id){if(!els.has(id))els.set(id,{id,value:'',innerHTML:'',textContent:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return []},click(){downloads.push(this.download)}});return els.get(id)}const context=vm.createContext({document:{getElementById:el,createElement:el},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},confirm:()=>true,Blob:class{},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout:fn=>fn()});vm.runInContext(model,context);vm.runInContext(html.match(/<script id="library-model">([\s\S]*?)<\/script>/)[1],context);vm.runInContext(ui,context);assert.ok(el('export').disabled);el('sample').onclick();assert.match(el('questions').innerHTML,/purpose of science/);assert.equal(el('export').disabled,false);el('save-revision').onclick();assert.match(el('message').textContent,/Saved activity revision 1/);el('save-revision').onclick();assert.match(el('message').textContent,/No changes/);el('prepare').onclick();assert.equal(downloads.at(-1),'demo-science-7-1-draft-review.json');el('export').onclick();assert.equal(downloads.at(-1),'demo-science-7-1-draft.json');el('addtf').onclick();assert.match(el('editor').innerHTML,/True/);assert.equal(el('export').disabled,true);el('search').value='purpose';el('search').events.input();assert.match(el('questions').innerHTML,/purpose of science/);assert.doesNotMatch(el('questions').innerHTML,/Untitled question/);});

test('legacy identity fields are migrated to required code and class with names disabled',()=>{const a=fixture();a.studentFields={studentId:{enabled:true,required:false},name:{enabled:true,requiredWithoutStudentId:true},class:{enabled:true,requiredWithoutStudentId:true}};const migrated=B.parse(JSON.stringify(a));assert.equal(migrated.studentFields.studentId.required,true);assert.equal(migrated.studentFields.class.required,true);assert.equal(migrated.studentFields.name.enabled,false);assert.throws(()=>B.serialise(a));});

test('bank review counts marks, overlapping tags, difficulty and answer positions without changing the draft',()=>{
 const a=B.newActivity();a.settings.shuffleOptions=false;a.settings.shuffleQuestions=false;
 const q=(id,question,options,answer,marks,curriculum,feedback,difficulty)=>({id,type:'mcq',question,options,answer,marks,curriculum,feedback,difficulty});
 a.questions=[
  q('a','What is evidence?',['A','B','C','D'],'B',2,[{id:'SCI-1',name:'Evidence'},{id:'SCI-2',name:'Investigation'}],'Explanation','easy'),
  q('b','  WHAT  is evidence?  ',['A','B','C','D'],'B',1,[{id:'SCI-1',name:'Different name'}],'','standard'),
  q('c','Third',['A','B','C','D'],'B',1,[],'Feedback','hard'),
  q('d','Fourth',['A','B','C','D'],'A',3,[{id:'SCI-2',name:'Investigation'}],'',''),
  q('e','Fifth',['True','False'],'False',1,[],'',''),
  q('f','Unresolved',['A','B'],'',0,[],'','')
 ];
 const before=JSON.stringify(a),r=plain(B.reviewBank(a));
 assert.equal(JSON.stringify(a),before);
 assert.equal(r.total,6);assert.equal(r.totalMarks,8);assert.equal(r.tagged,3);
 assert.deepEqual(r.coverage.map(x=>[x.id,x.indices.length,x.marks]),[['SCI-1',2,3],['SCI-2',2,5]]);
 assert.deepEqual(r.coverage[0].names,['Different name','Evidence']);
 assert.deepEqual(r.difficulty,{easy:1,standard:1,hard:1,unspecified:3});
 assert.deepEqual(r.duplicates,[[0,1]]);assert.deepEqual(r.untagged,[2,4,5]);assert.deepEqual(r.noFeedback,[1,3,4,5]);
 assert.deepEqual(r.invalidAnswers,[5]);assert.deepEqual(r.runs,[{position:2,indices:[0,1,2]}]);
 assert.deepEqual(r.distribution.map(g=>[g.options,g.counts,g.uneven]),[[2,[0,1],false],[4,[1,3,0,0],true]]);
});
test('existing example and all seven question banks can be reviewed safely',()=>{
 const files=fs.readdirSync(path.join(__dirname,'../activities')).filter(f=>f.endsWith('.json')&&f!=='manifest.json');
 for(const f of files){const a=JSON.parse(fs.readFileSync(path.join(__dirname,'../activities',f))),r=B.reviewBank(a);assert.equal(r.total,a.questions.length);assert.equal(r.invalidAnswers.length,0);assert.equal(r.totalMarks,a.questions.reduce((n,q)=>n+q.marks,0))}
 assert.equal(B.reviewBank(B.newActivity()).total,0);
});
test('bank review dialog renders actionable escaped checks; selecting a question returns to editor',()=>{
 const els=new Map(),storage=new Map();let opened=false,focused=false;
 function el(id){if(!els.has(id))els.set(id,{id,value:'',innerHTML:'',textContent:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return []},querySelector(){return {focus(){focused=true}}},showModal(){opened=true},close(){opened=false},scrollIntoView(){}});return els.get(id)}
 const c=vm.createContext({document:{getElementById:el,createElement:el},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},confirm:()=>true,Blob:class{},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout:fn=>fn()});
 vm.runInContext(model,c);vm.runInContext(html.match(/<script id="library-model">([\s\S]*?)<\/script>/)[1],c);vm.runInContext(ui,c);
 el('sample').onclick();
 vm.runInContext("activity.questions[0].curriculum[0].name='<script>alert(1)</script>'; activity.questions[1].feedback=''; activity.questions[0].question=activity.questions[1].question;",c);
 el('review-bank').onclick();assert.equal(opened,true);
 assert.match(el('review-content').innerHTML,/Curriculum coverage/);assert.match(el('review-content').innerHTML,/Repeated question text/);assert.match(el('review-content').innerHTML,/No explanation/);
 assert.match(el('review-content').innerHTML,/Options are shuffled/);assert.doesNotMatch(el('review-content').innerHTML,/<script>alert/);
 el('review-content').events.click({target:{closest:()=>({dataset:{reviewIndex:'1'}})}});assert.equal(opened,false);assert.equal(focused,true);assert.match(el('editor').innerHTML,/Question 2/);
});
