const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../teacher/builder/index.html'),'utf8');
const extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const B=vm.runInNewContext(extract('builder-model')+';Builder');
const plain=x=>JSON.parse(JSON.stringify(x));
const header='Question,Option A,Option B,Correct';
const existing=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'../activities/demo-science-7-1.json'),'utf8'));
test('download template round trips with MCQ, true/false and mapped curriculum',()=>{
 const a=B.newActivity(),p=B.bulkPreview('\uFEFF'+B.bulkTemplate(),a);
 assert.equal(p.errors.length,0);assert.equal(p.questions.length,2);
 assert.equal(p.questions[0].question.answer,'Earth');
 assert.deepEqual(plain(p.questions[1].question.options),['True','False']);
 assert.equal(p.questions[1].question.answer,'True');
 assert.equal(p.questions[0].question.marks,1);assert.equal(p.questions[0].question.difficulty,'easy');
 assert.equal(p.questions[0].question.curriculum[0].id,'SCI-7.1.5');assert.equal(p.warnings.length,0);
});
test('quoted commas, quotes, multiline cells, blank rows and BOM preserve content and line labels',()=>{
 const csv='\uFEFF'+header+'\r\n"Which phrase, exactly?","A ""quote""","B",1\r\n\r\n"First line\r\nsecond line",Yes,No,B\r\n';
 const p=B.bulkPreview(csv,B.newActivity());
 assert.equal(p.errors.length,0);assert.deepEqual(plain(p.questions.map(x=>x.line)),[2,4]);
 assert.equal(p.questions[0].question.question,'Which phrase, exactly?');assert.equal(p.questions[0].question.answer,'A "quote"');
 assert.equal(p.questions[1].question.question,'First line\nsecond line');
});
test('spreadsheet TSV supports all six options, mixed correct positions, and multiple tags',()=>{
 const h=['Question','Option A','Option B','Option C','Option D','Option E','Option F','Correct','Marks','Difficulty','Feedback','Curriculum IDs','Curriculum Names'].join('\t');
 const raw=h+'\n'+['Choose one','A','B','C','D','E','F','6','3','Hard','Explanation','SCI-1 | SCI-2','Concept one | Concept two'].join('\t');
 const r=B.bulkPreview(raw,B.newActivity());assert.equal(r.errors.length,0);assert.equal(r.questions[0].question.answer,'F');assert.equal(r.questions[0].question.marks,3);assert.equal(r.questions[0].question.difficulty,'hard');assert.deepEqual(plain(r.questions[0].question.curriculum),[{id:'SCI-1',name:'Concept one'},{id:'SCI-2',name:'Concept two'}]);
});
test('preview is non-mutating and append preserves existing questions and metadata with unique IDs',()=>{
 const a=existing(),before=JSON.stringify(a),raw=header+'\nNew question,Yes,No,A\nAnother,Yes,No,B';
 const p=B.bulkPreview(raw,a);assert.equal(p.errors.length,0);assert.equal(JSON.stringify(a),before);
 const next=B.bulkApply(raw,a);assert.equal(JSON.stringify(a),before);assert.deepEqual(plain(next.questions.slice(0,a.questions.length)),a.questions);assert.equal(next.title,a.title);assert.equal(next.settings,a.settings);
 assert.equal(next.questions.length,a.questions.length+2);assert.equal(new Set(next.questions.map(q=>q.id)).size,next.questions.length);
 assert.equal(B.validate(next).length,0);
});
test('only an exactly pristine single starter is removed, not a partly edited question',()=>{
 const a=B.newActivity();a.questions=[B.newQuestion(a)];
 const input=header+'\nNew question,Yes,No,A';
 assert.equal(B.bulkPreview(input,a).removePlaceholder,true);assert.equal(B.bulkApply(input,a).questions.length,1);
 a.questions[0].feedback='Keep this note';assert.equal(B.bulkPreview(input,a).removePlaceholder,false);assert.equal(B.bulkApply(input,a).questions.length,2);
});
test('invalid rows block whole append, even if other questions are valid',()=>{
 const a=existing(),before=JSON.stringify(a);
 const invalid=[
  'Question,Option A,Option B,Correct,Unknown\nQ,A,B,A,x',
  'Question,Option A,Option B,Correct,Correct\nQ,A,B,A,B',
  'Question,Option A,Correct\nQ,A,A',
  header+'\nValid question,Yes,No,A\nBad question,Yes,No,C',
  header+'\nQ,A,a,A',
  header+'\n,A,B,A',
  'Question,Option A,Option B,Option C,Option D,Correct\nQ,A,B,,D,A',
  'Question,Option A,Option B,Correct,Marks\nQ,A,B,A,2.5',
  'Question,Option A,Option B,Correct,Difficulty\nQ,A,B,A,Extreme',
  'Question,Option A,Option B,Correct,Curriculum IDs,Curriculum Names\nQ,A,B,A,X|Y,One',
  'Question,Option A,Option B,Correct,Curriculum IDs,Curriculum Names\nQ,A,B,A,X|X,One|Two',
  header+'\n"Unclosed,A,B,A',
  header+'\n"Bad"extra,A,B,A',
  header+'\nQ,A,B,A,extra'
 ];
 for(const raw of invalid){const p=B.bulkPreview(raw,a);assert.ok(p.errors.length,raw);assert.throws(()=>B.bulkApply(raw,a),undefined,raw);assert.equal(JSON.stringify(a),before)}
});
test('missing optional values create advisory notes and duplicate text is flagged, not silently removed',()=>{
 const a=existing(),q=a.questions[0].question;
 const r=B.bulkPreview(header+'\n"'+q.replace(/"/g,'""')+'",Yes,No,A\n"'+q.replace(/"/g,'""')+'",No,Yes,B',a);
 assert.equal(r.errors.length,0);assert.equal(r.questions.length,2);assert.equal(r.warnings.filter(w=>w.message.includes('Repeated')).length,2);assert.equal(r.warnings.filter(w=>w.message.includes('curriculum')).length,2);
});
test('large bank limits are checked before writing: 500 maximum and one million characters',()=>{
 const a=B.newActivity(),raw=header+'\n'+Array.from({length:501},(_,i)=>'Q'+i+',A,B,A').join('\n');
 assert.ok(B.bulkPreview(raw,a).errors.length);assert.ok(B.bulkPreview('x'.repeat(1000001),a).errors.length);
 const r=B.bulkPreview(header+'\n'+Array.from({length:500},(_,i)=>'Q'+i+',A,B,A').join('\n'),a);assert.equal(r.errors.length,0);assert.equal(r.questions.length,500);
 const before=existing();assert.ok(B.bulkPreview(header+'\n'+Array.from({length:500},(_,i)=>'Q'+i+',A,B,A').join('\n'),before).errors.length);
});
test('dialog previews, blocks changed input, appends, escapes imported markup and downloads CSV',()=>{
 const els=new Map(),stored=new Map(),downloads=[];let open=false;
 function el(id){if(!els.has(id))els.set(id,{id,value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]},showModal(){open=true},close(){open=false},click(){downloads.push(this.download)}});return els.get(id)}
 const c=vm.createContext({document:{getElementById:el,createElement:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true,Blob:class{},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout:fn=>fn()});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 el('bulk-import').onclick();assert.equal(open,true);assert.equal(el('bulk-apply').disabled,true);
 el('bulk-template').onclick();assert.equal(downloads.at(-1),'SB3K-question-bank-template.csv');
 el('bulk-text').value=header+'\n"<script>alert(1)</script>",Yes,No,A';el('bulk-check').onclick();assert.equal(el('bulk-apply').disabled,false);assert.match(el('bulk-preview').innerHTML,/&lt;script&gt;/);assert.doesNotMatch(el('bulk-preview').innerHTML,/<script>/);
 el('bulk-text').value=header+'\nChanged,Yes,No,A';el('bulk-apply').onclick();assert.equal(open,true);assert.equal(el('bulk-apply').disabled,true);assert.match(el('bulk-status').textContent,/changed/);
 el('bulk-check').onclick();el('bulk-apply').onclick();assert.equal(open,false);assert.match(el('message').textContent,/Appended 1 question/);assert.match(el('editor').innerHTML,/Changed/);
 const draft=JSON.parse(stored.get('sb3k.quiz-editor.draft.v2')).activity;assert.equal(draft.questions.length,1);assert.equal(draft.questions[0].question,'Changed');
});
test('workspace import shortcut opens dialog; selecting a CSV file previews it without changing the draft',async()=>{
 const els=new Map(),stored=new Map();let opened=null;
 function el(id){if(!els.has(id))els.set(id,{id,value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]},showModal(){opened=id},close(){opened=null}});return els.get(id)}
 const c=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},location:{search:'?view=bulk'},URLSearchParams,confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 assert.equal(opened,'bulk-dialog');
 const raw=header+'\nFrom file,Yes,No,A',file={size:raw.length,text:async()=>raw};
 const change={target:{files:[file],value:'sample.csv'}};
 await el('bulk-file').events.change(change);
 assert.equal(el('bulk-text').value,raw);assert.equal(el('bulk-apply').disabled,false);assert.match(el('bulk-preview').innerHTML,/From file/);assert.equal(change.target.value,'');
 assert.equal(vm.runInContext('activity.questions[0].question',c),'');assert.equal(stored.size,0);
});
