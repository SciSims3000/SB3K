const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'teacher/workspace/index.html'),'utf8');
const extract=(h,id)=>h.split('<script id="'+id+'">')[1].split('</script>')[0];
const model=extract(html,'workspace-model'),ui=extract(html,'workspace-ui'),W=vm.runInNewContext(model+';Workspace',{URL});
const plain=v=>JSON.parse(JSON.stringify(v));
const storage=entries=>({getItem:k=>Object.hasOwn(entries,k)?JSON.stringify(entries[k]):null});
test('only the three authoring keys are read; local counts exclude archived entries',()=>{
 const accesses=[],store=storage({'sb3k.quiz-editor.draft.v2':{activity:{title:'Revision quiz',questions:[]}},'sb3k.activity-library.v1':{schema:1,entries:[{archived:false,revisions:[]},{archived:true,revisions:[]}]},'sb3k.assignment-manager.v1':[{archived:false},{archived:false},{archived:true}]});
 const out=W.summary({getItem:k=>{accesses.push(k);return store.getItem(k)}});
 assert.deepEqual(plain(out),{draft:'Revision quiz',library:1,assignments:2});
 assert.deepEqual(accesses,['sb3k.quiz-editor.draft.v2','sb3k.activity-library.v1','sb3k.assignment-manager.v1']);
});
test('empty, old and invalid storage are distinguished without modifying storage',()=>{
 assert.deepEqual(plain(W.summary(storage({}))),{draft:'No saved draft',library:0,assignments:0});
 assert.equal(W.summary(storage({'sb3k.quiz-editor.draft.v1':{title:'Old draft',questions:[]}})).draft,'Old draft');
 assert.deepEqual(plain(W.summary({getItem(){throw Error('blocked')}})),{draft:'Unavailable',library:null,assignments:null});
 assert.deepEqual(plain(W.summary(storage({'sb3k.quiz-editor.draft.v2':{},'sb3k.activity-library.v1':{schema:1,entries:[{}]},'sb3k.assignment-manager.v1':{}}))),{draft:'Unavailable',library:null,assignments:null});
});
test('private dashboard accepts only HTTPS Google Apps Script deployment URLs, no credentials or parameters',()=>{
 for(const x of ['https://script.google.com/macros/s/TEST_ID/exec','https://script.google.com/a/macros/example.edu/s/TEST-ID/exec'])assert.equal(W.dashboardURL(x),x);
 for(const x of ['http://script.google.com/macros/s/TEST_ID/exec','https://script.google.com.evil.example/macros/s/TEST_ID/exec','https://user:pw@script.google.com/macros/s/TEST_ID/exec','https://script.google.com/macros/s/TEST_ID/exec?x=1','https://script.google.com/macros/s/TEST_ID/exec#x','https://script.google.com/macros/s/TEST_ID/dev','javascript:alert(1)','https://script.google.com:444/macros/s/TEST_ID/exec','https://script.google.com/home/projects/123/edit'])assert.throws(()=>W.dashboardURL(x),x);
});
test('workspace opens the chosen URL only on submit, in a separate tab with no referrer',()=>{
 const elements=new Map(),opened=[],handlers={};function el(id){if(!elements.has(id))elements.set(id,{value:'',textContent:'',classList:{add(){},remove(){}},addEventListener(k,fn){handlers[k]=fn}});return elements.get(id)}
 const ctx=vm.createContext({URL,document:{getElementById:el,createElement:()=>({click(){opened.push({href:this.href,target:this.target,rel:this.rel})}})},localStorage:storage({'sb3k.quiz-editor.draft.v2':{activity:{title:'<b>Draft</b>',questions:[]}}}),window:{addEventListener(){}}});
 vm.runInContext(model,ctx);vm.runInContext(ui,ctx);
 assert.equal(el('draft').textContent,'<b>Draft</b>');assert.equal(opened.length,0);
 el('dashboard-url').value='https://example.com/';handlers.submit({preventDefault(){}});assert.equal(opened.length,0);
 el('dashboard-url').value='https://script.google.com/macros/s/TEST_ID/exec';handlers.submit({preventDefault(){}});
 assert.deepEqual(opened,[{href:'https://script.google.com/macros/s/TEST_ID/exec',target:'_blank',rel:'noopener noreferrer'}]);
});
test('workspace links resolve locally and all public tools link back; private dashboard has no public workspace link',()=>{
 for(const [,href] of html.matchAll(/href="([^"]+)"/g)){assert.ok(fs.existsSync(path.resolve(root,'teacher/workspace',href.split('?')[0])),href)}
 for(const f of ['teacher/index.html','teacher/builder/index.html','teacher/assignments/index.html','teacher/classes/index.html'])assert.match(fs.readFileSync(path.join(root,f),'utf8'),/href="(?:\.\.\/)?workspace\/index\.html"/,f);
 const privateHTML=fs.readFileSync(path.join(root,'teacher/apps-script/Dashboard.html'),'utf8');assert.doesNotMatch(privateHTML,/href="[^"]*workspace\/index\.html"/);
 assert.doesNotMatch(html,/fetch\(|google\.script\.run|localStorage\.setItem|sessionStorage/);
});
test('quiz editor deep links open only the requested existing dialog',()=>{
 const h=fs.readFileSync(path.join(root,'teacher/builder/index.html'),'utf8');
 for(const [search,expected] of [['?view=library','library-dialog'],['?view=review','review-dialog'],['?view=other',null]]){
  const els=new Map(),opened=[];function el(id){if(!els.has(id))els.set(id,{value:'',innerHTML:'',textContent:'',addEventListener(){},querySelectorAll(){return[]},showModal(){opened.push(id)}});return els.get(id)}
  const c=vm.createContext({document:{getElementById:el},localStorage:storage({}),location:{search},URLSearchParams,confirm:()=>true});
  for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(h,id),c);
  assert.deepEqual(opened,expected?[expected]:[]);
 }
});
