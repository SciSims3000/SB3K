// Run from the repository root: node --test tests/receiver.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = readFileSync('apps-script/Code.gs','utf8');
const manifest = JSON.parse(readFileSync('activities/manifest.json','utf8'));
const activities = manifest.activities.map(a=>JSON.parse(readFileSync(a.path,'utf8')));
function mockReceiver(environment="production",targetId="synthetic-sheet"){
  const sheets = new Map();
  const state = {locked:false, failSheet:null, failLock:false};
  class Sheet {
    constructor(name){this.name=name;this.rows=[];this.maxRows=1000;this.maxColumns=26;this.formats=new Map()}
    getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length))}
    getLastRow(){return this.rows.length}
    getMaxRows(){return this.maxRows}
    getMaxColumns(){return this.maxColumns}
    insertColumnsAfter(_,n){this.maxColumns+=n}
    insertRowsAfter(_,n){this.maxRows+=n}
    setFrozenRows(){}
    getRange(row,col,height=1,width=1){
      const sheet=this;
      if(col+width-1>sheet.maxColumns||row+height-1>sheet.maxRows)throw Error("Range exceeds grid");
      return {
        getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>sheet.rows[row+i-1]?.[col+j-1]??'')),
        getValue:()=>sheet.rows[row-1]?.[col-1]??'',
        setValues(values){
          if(state.failSheet===sheet.name && row>1){state.failSheet=null;throw Error('injected write failure')}
          values.forEach((line,i)=>line.forEach((v,j)=>{(sheet.rows[row+i-1]??=[])[col+j-1]=typeof v==="string"&&/^0[0-9]+$/.test(v)&&sheet.formats.get((row+i)+":"+(col+j))!=="@"?Number(v):v}));return this
        },
        setFontWeight(){return this},
        setNumberFormat(format){for(let i=0;i<height;i++)for(let j=0;j<width;j++)sheet.formats.set((row+i)+":"+(col+j),format);return this},
        createTextFinder(value){return {matchEntireCell(){return this},matchCase(){return this},findAll(){return Array.from({length:height},(_,i)=>row+i).filter(r=>sheet.rows[r-1]?.[col-1]===value).map(r=>({getRow:()=>r}))}}}
      }
    }
  }
  const ss={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s}};
  const context=vm.createContext({
    console:{error(){},warn(){}},
    SpreadsheetApp:{openById:id=>{assert.equal(id,targetId);return ss},flush(){}},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>({SB3K_ENVIRONMENT:environment,SB3K_SPREADSHEET_ID:targetId})[key]??null})},
    LockService:{getScriptLock:()=>({waitLock(){if(state.failLock||state.locked)throw Error('busy');state.locked=true},releaseLock(){state.locked=false}})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:value=>({setMimeType(){return value}})},
    Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,value)=>Array.from(crypto.createHash('sha256').update(value).digest())}
  });
  vm.runInContext(source,context);
  return {state,sheets,post:packet=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(packet)}})),get:()=>JSON.parse(context.doGet()),count:name=>(sheets.get(name)?.getLastRow()??1)-1};
}
function packet(activity, index=1){
  const id='SB3K-20261221-'+index.toString(16).padStart(24,'0').toUpperCase();
  const curriculum=new Map();
  const responses=activity.questions.map((q,i)=>{
    const correct=i%3!==0;
    for(const tag of q.curriculum){
      const c=curriculum.get(tag.id)||{id:tag.id,name:tag.name,marksAwarded:0,marksAvailable:0,correctQuestions:0,totalQuestions:0};
      c.marksAwarded+=correct?q.marks:0;c.marksAvailable+=q.marks;c.correctQuestions+=Number(correct);c.totalQuestions++;
      curriculum.set(tag.id,c)
    }
    return {sessionId:id,questionNumber:i+1,questionId:q.id,questionText:q.question,selectedAnswer:correct?q.answer:q.options.find(o=>o!==q.answer),correctAnswer:q.answer,isCorrect:correct,marksAwarded:correct?q.marks:0,marksAvailable:q.marks,curriculum:q.curriculum}
  });
  const score=responses.reduce((s,r)=>s+r.marksAwarded,0),totalMarks=responses.reduce((s,r)=>s+r.marksAvailable,0),correct=responses.filter(r=>r.isCorrect).length;
  return {schemaVersion:'1.1',platformVersion:'0.4.9',session:{id},activity:{id:activity.activityId,mode:'practice'},student:{studentId:'01234',name:'Synthetic Test',className:'TEST',identificationMethod:'studentId'},responses,curriculumResults:[...curriculum.values()].map(c=>({...c,percentage:Math.round(100*c.marksAwarded/c.marksAvailable)})),result:{score,totalMarks,percentage:Math.round(100*score/totalMarks),questionsCorrect:correct,questionsIncorrect:responses.length-correct,questionsAttempted:responses.length,curriculumOutcomes:curriculum.size}};
}
test('all seven activities and 506 questions produce accepted packets',()=>{
  const r=mockReceiver();let total=0;
  activities.forEach((a,i)=>{const p=packet(a,i+1);total+=p.responses.length;assert.equal(r.post(p).saved,true,a.activityId)});
  assert.equal(total,506);assert.equal(r.count('Submissions'),7);assert.equal(r.count('Question Responses'),506);assert.equal(r.get().submissionProtocol,1)
});
test('identical retries, including reordered object keys, are idempotent',()=>{
  const r=mockReceiver(),p=packet(activities[0]);
  assert.equal(r.post(p).saved,true);assert.equal(r.post(Object.fromEntries(Object.entries(p).reverse())).saved,true);
  assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),p.responses.length);assert.equal(r.count('Curriculum Results'),p.curriculumResults.length);assert.equal(r.count('Submission Receipts'),1)
});
for(const sheet of ['Curriculum Results','Question Responses','Submissions'])test('recover interrupted '+sheet+' write',()=>{
  const r=mockReceiver(),p=packet(activities[0]);r.state.failSheet=sheet;
  assert.equal(r.post(p).success,false);assert.equal(r.post(p).saved,true);assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),p.responses.length);assert.equal(r.count('Curriculum Results'),p.curriculumResults.length)
});
test('changed payload cannot write under a reserved session, including after interruption',()=>{
  const r=mockReceiver(),p=packet(activities[0]);r.state.failSheet='Question Responses';
  assert.equal(r.post(p).success,false);const altered=structuredClone(p);altered.student.name='Other Synthetic';
  assert.equal(r.post(altered).success,false);assert.equal(r.count('Submissions'),0);assert.equal(r.post(p).saved,true);assert.equal(r.post(altered).success,false)
});
for(const [label,mutate] of [
  ['missing responses',p=>delete p.responses],['forged score',p=>p.result.score++],['duplicate question',p=>p.responses[1].questionId=p.responses[0].questionId],['mismatched session',p=>p.responses[0].sessionId='wrong'],['wrong curriculum totals',p=>p.curriculumResults[0].percentage++],['invalid homework ID',p=>{p.activity.mode='homework';p.student.studentId='123'}],['missing identity',p=>p.student.studentId=''],['incorrect marking',p=>p.responses[0].isCorrect=true]
])test('reject '+label+' before any writes',()=>{
  const r=mockReceiver(),p=packet(activities[0]);mutate(p);assert.equal(r.post(p).success,false);assert.equal(r.sheets.size,0)
});
test('lock failure can be retried',()=>{const r=mockReceiver(),p=packet(activities[0]);r.state.failLock=true;assert.equal(r.post(p).success,false);assert.equal(r.sheets.size,0);r.state.failLock=false;assert.equal(r.post(p).saved,true)});
test('formula-like text is escaped',()=>{const r=mockReceiver(),p=packet(activities[0]);p.student.name='=1+1';assert.equal(r.post(p).saved,true);const s=r.sheets.get('Submissions');assert.equal(s.rows[1][s.rows[0].indexOf('Student Name')],"'=1+1")});

test('fresh 26-column sheet expands for the 32-column submissions schema',()=>{
  const r=mockReceiver();assert.equal(r.post(packet(activities[0])).saved,true);
  const s=r.sheets.get('Submissions');assert.equal(s.getMaxColumns(),32);assert.equal(s.rows[0].length,32)
});
test('schema expansion preserves a blank column and existing data',()=>{
  const r=mockReceiver();assert.equal(r.post(packet(activities[0])).saved,true);
  const s=r.sheets.get('Submissions');const idx=s.rows[0].indexOf('Revision Length');
  s.rows[0][idx]='';s.rows[1][idx]='preserve me';
  assert.equal(r.post(packet(activities[0],2)).saved,true);
  assert.equal(s.rows[1][idx],'preserve me');assert.equal(s.rows[0][idx],'');
  assert.equal(s.rows[0].at(-1),'Revision Length');assert.equal(s.rows[0].length,33)
});

// Exercise the unmodified production client in a minimal browser double. No HTTP
// request can reach the live endpoint: all fetches are intercepted here.
function clientHarness(receiver, activity, {homework=false, ackLoss=false, stored, local, difficulty='progressive', length='10'}={}) {
  const elements=new Map(), listeners=new Map(), sent=[];
  const storage=map=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)});
  const tab=stored??new Map(), browser=local??new Map();
  function element(){
    const classes=new Set(), handlers=new Map();
    return {value:'',textContent:'',innerHTML:'',style:{},children:[],disabled:false,
      classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
      addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name),click(){if(!this.disabled)return handlers.get('click')?.()},
      appendChild(child){this.children.push(child);child.parentNode=this;return child},replaceChildren(){this.children=[]},setAttribute(){},focus(){},select(){}};
  }
  const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
  const doc={getElementById:get,querySelector:()=>null,querySelectorAll:()=>[],createElement:element,createTextNode:element};
  const state={ackLoss,protocol:1};
  const context=vm.createContext({document:doc,window:{screen:{width:1280,height:800},addEventListener:(n,fn)=>listeners.set(n,fn),setTimeout},
    location:{search:'?activity='+activity.activityId+(homework?'&mode=homework&class=TEST':''),href:'https://example.invalid/'},
    navigator:{userAgent:'Chrome/Test',platform:'Synthetic'},crypto:crypto.webcrypto,TextEncoder,URLSearchParams,URL,AbortSignal,structuredClone,
    sessionStorage:storage(tab),localStorage:storage(browser),console:{log(){},error(){}},
    fetch:async (url,options)=>{
      let body;
      if(url==='activities/manifest.json')body=manifest;
      else if(url.startsWith('activities/'))body=activity;
      else if(options?.method==='POST'){
        const p=JSON.parse(options.body);sent.push(p);body=receiver.post(p);
        if(state.ackLoss){state.ackLoss=false;throw Error('synthetic lost acknowledgement')}
      }else if(url.includes('?sb3k=protocol'))body={...receiver.get(),submissionProtocol:state.protocol};
      else throw Error('Unexpected fetch '+url);
      return {ok:true,json:async()=>structuredClone(body)};
    }});
  vm.runInContext(readFileSync('script.js','utf8'),context);
  const run=code=>vm.runInContext(code,context);
  return {state,tab,browser,run,get,sent,async settle(){await new Promise(resolve=>setImmediate(resolve))},async begin(){
    await this.settle();get('studentId').value='01234';get('studentName').value='Synthetic Client';get('studentClass').value='TEST';get('revisionDifficulty').value=difficulty;get('revisionLength').value=length;
    await run('startActivity()');
  },async finish(){
    const n=run('activityQuestions.length');assert.ok(n>0);
    for(let i=0;i<n;i++)run(`selectedAnswer = activityQuestions[currentQuestionIndex].${i%2?'answer':'options.find(o=>o!==activityQuestions[currentQuestionIndex].answer)'}; submitAnswer(); nextQuestion()`);
    await this.settle();return n;
  }};
}
test('real quiz client generates accepted packets for each activity',async()=>{
  const receiver=mockReceiver();let questions=0;
  for(const a of activities){const c=clientHarness(receiver,a);await c.begin();questions+=await c.finish();assert.equal(c.run('submissionConfirmed'),true,a.activityId);assert.equal(c.sent.length,1);assert.equal(c.sent[0].result.questionsAttempted,c.sent[0].responses.length)}
  assert.equal(receiver.count('Submissions'),7);assert.equal(receiver.count('Question Responses'),questions)
});
test('real client retries a lost acknowledgement without duplicate rows',async()=>{
  const r=mockReceiver(),c=clientHarness(r,activities[0],{homework:true,ackLoss:true});await c.begin();const n=await c.finish();
  assert.equal(c.run('submissionConfirmed'),false);assert.equal(r.count('Submissions'),1);assert.equal(c.get('tryAgainButton').disabled,true);
  await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true);
  assert.deepEqual(c.sent[0],c.sent[1]);assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),n)
});
test('real client refuses to send when the receiver protocol is unavailable',async()=>{
  const r=mockReceiver(),c=clientHarness(r,activities[0]);c.state.protocol=0;await c.begin();await c.finish();
  assert.equal(c.sent.length,0);assert.equal(c.run('submissionConfirmed'),false);c.state.protocol=1;await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true)
});
test('real client resumes a pending result after new-tab recovery',async()=>{
  const r=mockReceiver(),c=clientHarness(r,activities[0],{homework:true,ackLoss:true});await c.begin();const n=await c.finish();
  const fresh=clientHarness(r,activities[0],{homework:true,local:c.browser});await fresh.begin();await fresh.settle();
  assert.equal(fresh.run('submissionConfirmed'),true);assert.deepEqual(fresh.sent[0],c.sent[0]);assert.equal(r.count('Question Responses'),n);assert.equal(r.count('Submissions'),1)
});

test('unconfigured web app refuses to write',()=>{
  const r=mockReceiver('staging','');assert.equal(r.post(packet(activities[0])).success,false);assert.equal(r.sheets.size,0);assert.equal(r.get().configured,false)
});
test('staging rejects non-synthetic identity before writing',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.student.name='Not Synthetic';assert.equal(r.post(p).success,false);assert.equal(r.sheets.size,0);assert.equal(r.get().environment,'staging');
  p.student.name='Synthetic Student';assert.equal(r.post(p).saved,true)
});
test('staging accepts reserved anonymous homework test ID',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.activity.mode='homework';p.student.name='';p.student.studentId='00000';assert.equal(r.post(p).saved,true)
});

test('leading-zero student IDs and numeric-looking answer strings remain text in every reporting sheet',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.student.studentId='01234';
  // The first response is incorrect; its marks remain unchanged.
  p.responses[0].selectedAnswer='00001';p.responses[0].correctAnswer='00002';
  assert.equal(r.post(p).saved,true);
  for(const name of ['Submissions','Question Responses','Curriculum Results']){
    const s=r.sheets.get(name);const col=s.rows[0].indexOf('Student ID');
    assert.equal(s.rows[1][col],'01234');assert.equal(s.formats.get('2:'+(col+1)),'@')
  }
  const s=r.sheets.get('Question Responses');assert.equal(s.rows[1][s.rows[0].indexOf('Selected Answer')],'00001');assert.equal(s.rows[1][s.rows[0].indexOf('Correct Answer')],'00002')
});
