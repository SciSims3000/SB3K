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
  const state = {locked:false, workerLocked:false, failSheet:null, failLock:false, failFlush:false, flushCount:0, failFlushAt:null, writes:[]};
  const props={SB3K_ENVIRONMENT:environment,SB3K_SPREADSHEET_ID:targetId};
  const triggers=[];
  class Sheet {
    constructor(name){this.name=name;this.rows=[];this.maxRows=1000;this.maxColumns=26;this.formats=new Map()}
    getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length))}
    getLastRow(){return this.rows.length}
    getMaxRows(){return this.maxRows}
    getMaxColumns(){return this.maxColumns}
    insertColumnsAfter(_,n){this.maxColumns+=n}
    insertRowsAfter(_,n){this.maxRows+=n}
    setFrozenRows(){}
    appendRow(values){const row=this.getLastRow()+1;if(row>this.maxRows)this.maxRows=row;this.getRange(row,1,1,values.length).setValues([values]);return this}
    getRange(row,col,height=1,width=1){
      const sheet=this;
      if(row==="A2:A"){row=2;col=1;height=sheet.maxRows-1;width=1}
      if(col+width-1>sheet.maxColumns||row+height-1>sheet.maxRows)throw Error("Range exceeds grid");
      return {
        getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>sheet.rows[row+i-1]?.[col+j-1]??'')),
        getValue:()=>sheet.rows[row-1]?.[col-1]??'',
        setValues(values){
          if(state.failSheet===sheet.name && row>1){state.failSheet=null;throw Error('injected write failure')}
          state.writes.push({sheet:sheet.name,row,height});
          values.forEach((line,i)=>line.forEach((v,j)=>{(sheet.rows[row+i-1]??=[])[col+j-1]=typeof v==="string"&&/^(?:0[0-9]+|[0-9]+\.[0-9]+)$/.test(v)&&sheet.formats.get((row+i)+":"+(col+j))!=="@"?Number(v):v}));return this
        },
        setFontWeight(){return this},
        setNumberFormat(format){for(let i=0;i<height;i++)for(let j=0;j<width;j++)sheet.formats.set((row+i)+":"+(col+j),format);return this},
        createTextFinder(value){return {matchEntireCell(){return this},matchCase(){return this},findAll(){return Array.from({length:height},(_,i)=>row+i).filter(r=>sheet.rows[r-1]?.[col-1]===value).map(r=>({getRow:()=>r}))}}}
      }
    }
  }
  const ss={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s}};
  const context=vm.createContext({
    console:{error(){},warn(){},info(){}},
    SpreadsheetApp:{openById:id=>{assert.equal(id,targetId);return ss},flush(){state.flushCount++;if(state.failFlush||state.flushCount===state.failFlushAt){state.failFlush=false;throw Error("injected uncertain flush")}}},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]??null,setProperty:(k,v)=>{props[k]=v}})},
    ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased(){return this},everyMinutes(){return this},create(){const t={getHandlerFunction:()=>name,getUniqueId:()=>"owner-trigger"};triggers.push(t);return t}})},
    LockService:{getScriptLock:()=>({tryLock(){if(state.failLock||state.locked)return false;state.locked=true;return true},waitLock(){if(state.failLock||state.locked)throw Error('busy');state.locked=true},releaseLock(){state.locked=false}}),getUserLock:()=>({tryLock(){if(state.workerLocked)return false;state.workerLocked=true;return true},releaseLock(){state.workerLocked=false}})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:value=>({setMimeType(){return value}})},
    Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,value)=>Array.from(crypto.createHash('sha256').update(value).digest())}
  });
  vm.runInContext(source,context);
  const process=()=>context.processSubmissionQueue();
  if(targetId){context.setupQueueWorker();process()}
  const enqueue=packet=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(packet)}}));
  return {state,sheets,props,triggers,context,enqueue,process,post:packet=>{const ack=enqueue(packet);if(ack.saved)process();return ack},get:()=>JSON.parse(context.doGet()),count:name=>(sheets.get(name)?.getLastRow()??1)-1};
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
  return {schemaVersion:'1.1',platformVersion:'0.4.9',session:{id},activity:{id:activity.activityId,mode:'practice'},student:{studentId:'00012',name:'',className:'TEST',identificationMethod:'studentId'},responses,curriculumResults:[...curriculum.values()].map(c=>({...c,percentage:Math.round(100*c.marksAwarded/c.marksAvailable)})),result:{score,totalMarks,percentage:Math.round(100*score/totalMarks),questionsCorrect:correct,questionsIncorrect:responses.length-correct,questionsAttempted:responses.length,curriculumOutcomes:curriculum.size}};
}
test('all seven activities and 556 questions produce accepted packets',()=>{
  const r=mockReceiver();let total=0;
  activities.forEach((a,i)=>{const p=packet(a,i+1);total+=p.responses.length;assert.equal(r.post(p).saved,true,a.activityId)});
  assert.equal(total,556);assert.equal(r.count('Submissions'),7);assert.equal(r.count('Question Responses'),556);assert.equal(r.get().submissionProtocol,2)
});
test('identical retries, including reordered object keys, are idempotent',()=>{
  const r=mockReceiver(),p=packet(activities[0]);
  assert.equal(r.post(p).saved,true);assert.equal(r.post(Object.fromEntries(Object.entries(p).reverse())).saved,true);
  assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),p.responses.length);assert.equal(r.count('Curriculum Results'),p.curriculumResults.length);assert.equal(r.count('Submission Receipts'),1)
});
for(const sheet of ['Curriculum Results','Question Responses','Submissions'])test('recover interrupted '+sheet+' write',()=>{
  const r=mockReceiver(),p=packet(activities[0]);r.state.failSheet=sheet;
  assert.equal(r.enqueue(p).saved,true);assert.equal(r.process().failed,1);assert.equal(r.post(p).saved,true);assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),p.responses.length);assert.equal(r.count('Curriculum Results'),p.curriculumResults.length)
});
test('changed payload cannot write under a reserved session, including after interruption',()=>{
  const r=mockReceiver(),p=packet(activities[0]);r.state.failSheet='Question Responses';
  assert.equal(r.enqueue(p).saved,true);assert.equal(r.process().failed,1);const altered=structuredClone(p);altered.student.name='Other Synthetic';
  assert.equal(r.post(altered).success,false);assert.equal(r.count('Submissions'),0);assert.equal(r.post(p).saved,true);assert.equal(r.post(altered).success,false)
});
for(const [label,mutate] of [
  ['missing responses',p=>delete p.responses],['forged score',p=>p.result.score++],['duplicate question',p=>p.responses[1].questionId=p.responses[0].questionId],['mismatched session',p=>p.responses[0].sessionId='wrong'],['wrong curriculum totals',p=>p.curriculumResults[0].percentage++],['invalid homework ID',p=>{p.activity.mode='homework';p.student.studentId='123'}],['missing identity',p=>p.student.studentId=''],['incorrect marking',p=>p.responses[0].isCorrect=true]
])test('reject '+label+' before any writes',()=>{
  const r=mockReceiver(),p=packet(activities[0]);mutate(p);assert.equal(r.post(p).success,false);assert.equal(r.count("Submission Queue"),0);assert.equal(r.count("Submissions"),0)
});
test('lock failure can be retried',()=>{const r=mockReceiver(),p=packet(activities[0]);r.state.failLock=true;assert.equal(r.post(p).success,false);assert.equal(r.count("Submission Queue"),0);assert.equal(r.count("Submissions"),0);r.state.failLock=false;assert.equal(r.post(p).saved,true)});
test('formula-like text is escaped',()=>{const r=mockReceiver(),p=packet(activities[0]);p.responses[0].selectedAnswer='=1+1';assert.equal(r.post(p).saved,true);const s=r.sheets.get('Question Responses');assert.equal(s.rows[1][s.rows[0].indexOf('Selected Answer')],"'=1+1")});

test('fresh 26-column sheet expands for the 34-column submissions schema',()=>{
  const r=mockReceiver();assert.equal(r.post(packet(activities[0])).saved,true);
  const s=r.sheets.get('Submissions');assert.equal(s.getMaxColumns(),34);assert.equal(s.rows[0].length,34)
});
test('schema expansion preserves a blank column and existing data',()=>{
  const r=mockReceiver();assert.equal(r.post(packet(activities[0])).saved,true);
  const s=r.sheets.get('Submissions');const idx=s.rows[0].indexOf('Revision Length');
  s.rows[0][idx]='';s.rows[1][idx]='preserve me';
  assert.equal(r.post(packet(activities[0],2)).saved,true);
  assert.equal(s.rows[1][idx],'preserve me');assert.equal(s.rows[0][idx],'');
  assert.equal(s.rows[0].at(-1),'Revision Length');assert.equal(s.rows[0].length,35)
});

// Exercise the unmodified production client in a minimal browser double. No HTTP
// request can reach the live endpoint: all fetches are intercepted here.
function clientHarness(receiver, activity, {homework=false, ackLoss=false, stored, local, difficulty='progressive', length='10', studentCode='00012', assignmentURL,revisionMode='custom',revisionTopic='',revisionTimer='normal',rememberRevision=false,previewURL,scope='continuous',mixedDifficulty='any',mixedCount='20',clock={now:Date.now()}}={}) {
  const elements=new Map(), listeners=new Map(), sent=[], requested=[];
  const storage=map=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)});
  const tab=stored??new Map(), browser=local??new Map();
  function element(){
    const classes=new Set(), handlers=new Map();
    return {value:'',textContent:'',get innerHTML(){return this._html||''},set innerHTML(v){this._html=v;this.children=[]},style:{},children:[],disabled:false,
      classList:{add:(...v)=>v.forEach(x=>classes.add(x)),remove:(...v)=>v.forEach(x=>classes.delete(x)),contains:x=>classes.has(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
      addEventListener:(name,fn)=>handlers.set(name,fn),removeEventListener:name=>handlers.delete(name),click(){if(!this.disabled)return handlers.get('click')?.()},typeText(value){if(!this.disabled){this.value=value;handlers.get('input')?.()}},
      appendChild(child){this.children.push(child);child.parentNode=this;return child},replaceChildren(){this.children=[]},setAttribute(){},focus(){},select(){}};
  }
  const get=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
  const doc={getElementById:id=>id==='shortAnswerInput'?get('answerArea').children.find(e=>e.id===id)||get(id):get(id),querySelector:()=>null,querySelectorAll:s=>s==='.answer-button'?get('answerArea').children.filter(e=>e.classList.contains('answer-button')):[],createElement:element,createTextNode:element};
  const state={ackLoss,protocol:2,shortProtocol:1,numericProtocol:1,timedProtocol:1};
  const timers=new Map();let timerId=0;
  class FakeDate extends Date{constructor(...args){super(...(args.length?args:[clock.now]))}static now(){return clock.now}}
  const context=vm.createContext({Date:FakeDate,document:doc,window:{SB3K_STAGING_CONFIG:{resultsEndpoint:'https://script.google.com/macros/s/synthetic/exec'},screen:{width:1280,height:800},addEventListener:(n,fn)=>listeners.set(n,fn),setTimeout:(fn,ms)=>{const id=++timerId;timers.set(id,{fn,ms,due:clock.now+ms});return id},clearTimeout:id=>timers.delete(id)},
    location:{search:previewURL?new URL(previewURL).search:assignmentURL?new URL(assignmentURL).search:'?activity='+activity.activityId+(homework?'&mode=homework&class=TEST':''),href:previewURL||assignmentURL||'https://example.invalid/'},
    navigator:{userAgent:'Chrome/Test',platform:'Synthetic'},crypto:crypto.webcrypto,TextEncoder,URLSearchParams,URL,AbortSignal,structuredClone,
    sessionStorage:storage(tab),localStorage:storage(browser),console:{log(){},error(){}},
    fetch:async (url,options)=>{
      requested.push(url);let body;
      if(url==='activities/manifest.json')body=manifest;
      else if(url.startsWith('activities/'))body=previewURL?structuredClone(activities.find(a=>'activities/'+a.activityId+'.json'===url)):activity;
      else if(options?.method==='POST'){
        const p=JSON.parse(options.body);sent.push(p);body=receiver.post(p);
        if(state.ackLoss){state.ackLoss=false;throw Error('synthetic lost acknowledgement')}
      }else if(url.includes('?sb3k=protocol'))body={...receiver.get(),submissionProtocol:state.protocol,shortAnswerProtocol:state.shortProtocol,numericAnswerProtocol:state.numericProtocol,timedAnswerProtocol:state.timedProtocol};
      else throw Error('Unexpected fetch '+url);
      return {ok:true,json:async()=>structuredClone(body)};
    }});
  if(previewURL)for(const file of ['scheduler.js','retrieval.js','student-preview.js'])vm.runInContext(readFileSync('teacher/scheduler/'+file,'utf8'),context);
  vm.runInContext(readFileSync('script.js','utf8'),context);
  const run=code=>vm.runInContext(code,context);
  return {state,tab,browser,run,get,sent,requested,timers,clock,advance(ms){clock.now+=ms;for(const [id,t] of [...timers])if(t.due<=clock.now&&timers.delete(id))t.fn()},async settle(){await new Promise(resolve=>setImmediate(resolve))},async begin(){
    await this.settle();get('studentId').value=studentCode;get('studentClass').value='TEST';get('revisionDifficulty').value=difficulty;get('revisionLength').value=length;get('revisionMode').value=revisionMode;get('revisionTopic').value=revisionTopic;get('revisionTimer').value=revisionTimer;get('rememberRevision').checked=rememberRevision;get('mixedScope').value=scope;get('mixedDifficulty').value=mixedDifficulty;get('mixedCount').value=mixedCount;
    await run('startActivity()');
  },async finish(){
    const n=run('activityQuestions.length');assert.ok(n>0);
    for(let i=0;i<n;i++)run(`selectedAnswer = activityQuestions[currentQuestionIndex].${i%2?'answer':'options.find(o=>o!==activityQuestions[currentQuestionIndex].answer)'}; submitAnswer(); nextQuestion()`);
    await this.settle();return n;
  }};
}
test('real quiz client generates accepted packets for each activity',async()=>{
  const receiver=mockReceiver('staging');let questions=0;
  for(const a of activities){const c=clientHarness(receiver,a);await c.begin();questions+=await c.finish();assert.equal(c.run('submissionConfirmed'),true,a.activityId);assert.equal(c.sent.length,1);assert.equal(c.sent[0].result.questionsAttempted,c.sent[0].responses.length)}
  assert.equal(receiver.count('Submissions'),7);assert.equal(receiver.count('Question Responses'),questions)
});
test('real client retries a lost acknowledgement without duplicate rows',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0],{homework:true,ackLoss:true});await c.begin();const n=await c.finish();
  assert.equal(c.run('submissionConfirmed'),false);assert.equal(r.count('Submissions'),1);assert.equal(c.get('tryAgainButton').disabled,true);
  await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true);
  assert.deepEqual(c.sent[0],c.sent[1]);assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),n)
});
test('real client refuses to send when the receiver protocol is unavailable',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0]);c.state.protocol=0;await c.begin();await c.finish();
  assert.equal(c.sent.length,0);assert.equal(c.run('submissionConfirmed'),false);c.state.protocol=2;await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true)
});
test('real client resumes a pending result after new-tab recovery',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0],{homework:true,ackLoss:true});await c.begin();const n=await c.finish();
  const fresh=clientHarness(r,activities[0],{homework:true,local:c.browser});await fresh.begin();await fresh.settle();
  assert.equal(fresh.run('submissionConfirmed'),true);assert.deepEqual(fresh.sent[0],c.sent[0]);assert.equal(r.count('Question Responses'),n);assert.equal(r.count('Submissions'),1)
});

test('unconfigured web app refuses to write',()=>{
  const r=mockReceiver('staging','');assert.equal(r.post(packet(activities[0])).success,false);assert.equal(r.count("Submission Queue"),0);assert.equal(r.count("Submissions"),0);assert.equal(r.get().configured,false)
});
test('staging rejects non-synthetic identity before writing',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.student.name='Not Synthetic';assert.equal(r.post(p).success,false);assert.equal(r.count("Submission Queue"),0);assert.equal(r.count("Submissions"),0);assert.equal(r.get().environment,'staging');
  p.student.name='';assert.equal(r.post(p).saved,true)
});
test('staging accepts reserved anonymous homework test ID',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.activity.mode='homework';p.student.name='';p.student.studentId='00000';assert.equal(r.post(p).saved,true)
});

test('leading-zero student IDs and numeric-looking answer strings remain text in every reporting sheet',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.student.studentId='00012';
  // The first response is incorrect; its marks remain unchanged.
  p.responses[0].selectedAnswer='00001';p.responses[0].correctAnswer='00002';
  assert.equal(r.post(p).saved,true);
  for(const name of ['Submissions','Question Responses','Curriculum Results']){
    const s=r.sheets.get(name);const col=s.rows[0].indexOf('Student ID');
    assert.equal(s.rows[1][col],'00012');assert.equal(s.formats.get('2:'+(col+1)),'@')
  }
  const s=r.sheets.get('Question Responses');assert.equal(s.rows[1][s.rows[0].indexOf('Selected Answer')],'00001');assert.equal(s.rows[1][s.rows[0].indexOf('Correct Answer')],'00002')
});

test('durable intake acknowledges before reporting; worker lock does not block intake',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);
  r.state.workerLocked=true;
  const ack=r.enqueue(p);assert.equal(ack.saved,true);assert.equal(ack.queueAccepted,true);assert.equal(ack.reportingPending,true);
  assert.equal(r.count('Submission Queue'),1);assert.equal(r.count('Submissions'),0);
  assert.equal(r.process().busy,true);r.state.workerLocked=false;
  assert.equal(r.process().processed,1);
  assert.equal(r.count('Submissions'),1);assert.equal(r.count('Question Responses'),10);
  const row=r.sheets.get('Submission Queue').rows[1];assert.equal(row[2],'DONE');assert.ok(row.slice(7).every(v=>v===''));
  assert.equal(r.enqueue(p).reportingPending,false);assert.equal(r.count('Submission Queue'),1)
});
test('30 distinct queued packets drain in bounded batches, retaining exactly one report each',()=>{
  const r=mockReceiver('staging');
  for(let i=1;i<=30;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  assert.equal(r.count('Submission Queue'),30);assert.equal(r.count('Submissions'),0);
  assert.equal(r.process().processed,20);assert.equal(r.process().processed,10);
  assert.equal(r.count('Submissions'),30);assert.equal(r.count('Curriculum Results'),150);
  assert.equal(r.count('Question Responses'),300);assert.equal(r.count('Submission Receipts'),30);
  assert.equal(r.process().processed,0)
});
test('identical retry is accepted both before and after processing; changed packet never acknowledged',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);assert.equal(r.enqueue(p).saved,true);
  assert.equal(r.enqueue(p).reportingPending,true);
  const other=structuredClone(p);other.student.name='Synthetic Changed';
  assert.equal(r.enqueue(other).success,false);assert.equal(r.process().processed,1);
  assert.equal(r.enqueue(p).reportingPending,false);assert.equal(r.enqueue(other).success,false);
  assert.equal(r.count('Submission Queue'),1);assert.equal(r.count('Submissions'),1)
});
test('intake write failure never acknowledged; uncertain flush recovered idempotently',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);r.state.failSheet='Submission Queue';
  assert.equal(r.enqueue(p).success,false);assert.equal(r.count('Submission Queue'),0);
  r.state.failFlush=true;assert.equal(r.enqueue(p).success,false);assert.equal(r.count('Submission Queue'),1);
  assert.equal(r.enqueue(p).saved,true);assert.equal(r.process().processed,1);assert.equal(r.count('Submission Queue'),1)
});
test('stale worker heartbeat and missing trigger fail closed',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);r.props.SB3K_QUEUE_HEARTBEAT=String(Date.now()-600000);
  assert.equal(r.get().queueReady,false);assert.equal(r.enqueue(p).success,false);
  r.process();assert.equal(r.get().queueReady,true);delete r.props.SB3K_QUEUE_TRIGGER_ID;
  assert.equal(r.get().queueReady,false);assert.equal(r.enqueue(p).success,false);assert.equal(r.count('Submission Queue'),0)
});
test('worker failure retains packet; fresh packets are prioritised on next pass',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);assert.equal(r.enqueue(p).saved,true);
  r.state.failSheet='Question Responses';assert.equal(r.process().failed,1);
  const row=r.sheets.get('Submission Queue').rows[1];assert.equal(row[2],'PENDING');assert.equal(row[5],1);assert.ok(row[7].startsWith('~'));
  assert.equal(r.enqueue(packet(activities[0],2)).saved,true);assert.equal(r.process().processed,2);
  const rows=r.sheets.get('Submissions').rows;assert.equal(rows[1][1],packet(activities[0],2).session.id);assert.equal(rows[2][1],p.session.id)
});
test('queued payload tampering is not materialised or cleared',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);assert.equal(r.enqueue(p).saved,true);
  const row=r.sheets.get('Submission Queue').rows[1];row[7]=row[7].replace('00012','00013');
  assert.equal(r.process().failed,1);assert.equal(r.count('Submissions'),0);assert.equal(row[2],'PENDING');assert.ok(row[7].includes('00013'))
});
test('large Unicode payload round-trips through bounded text chunks',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);p.responses[0].questionText='x'.repeat(29999)+'🚀'.repeat(32000);
  assert.equal(r.enqueue(p).saved,true);const row=r.sheets.get('Submission Queue').rows[1];
  assert.ok(row.slice(7).every(v=>v.length<=30001));
  assert.equal(r.process().processed,1);const responses=r.sheets.get('Question Responses').rows;
  assert.equal(responses[1][responses[0].indexOf('Question Text')],p.responses[0].questionText)
});
test('legacy receipt conflict rejected before queue acknowledgement',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);assert.equal(r.post(p).saved,true);
  // Model previously materialised protocol 1 receipt without a queue row.
  r.sheets.get('Submission Queue').rows.length=1;
  const changed=structuredClone(p);changed.student.name='Synthetic Changed';
  assert.equal(r.enqueue(changed).success,false);assert.equal(r.count('Submission Queue'),0);
  assert.equal(r.enqueue(p).saved,true);assert.equal(r.process().processed,1);assert.equal(r.count('Submissions'),1)
});
test('owner trigger setup is idempotent and mismatched trigger event rejected',()=>{
  const r=mockReceiver('staging');r.context.setupQueueWorker();assert.equal(r.triggers.length,1);
  assert.throws(()=>r.context.processSubmissionQueue({triggerUid:'other'}),/Unregistered/);
  assert.equal(r.context.processSubmissionQueue({triggerUid:'owner-trigger'}).processed,0)
});
test('client distinguishes durable queue receipt from completed reporting and preserves on reload',async()=>{
  const r=mockReceiver('staging');r.post=r.enqueue;
  const c=clientHarness(r,activities[0]);await c.begin();await c.finish();
  assert.equal(c.run('submissionConfirmed'),true);assert.equal(c.run('submissionReportingPending'),true);
  assert.equal(c.get('submissionStatusTitle').textContent,'Results received');assert.equal(r.count('Submissions'),0);
  const fresh=clientHarness(r,activities[0],{stored:c.tab});await fresh.settle();
  assert.equal(fresh.get('submissionStatusTitle').textContent,'Results received');assert.equal(fresh.sent.length,0);
  assert.equal(r.process().processed,1)
});
test('client schedules bounded jittered retries with the identical packet',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0]);r.state.failLock=true;await c.begin();await c.finish();
  const first=c.sent[0];assert.equal(c.run('automaticRetryCount'),1);
  for(let i=0;i<5;i++){
    const retry=c.timers.get(c.run('submissionRetryTimer'));assert.ok(retry);
    assert.ok(retry.ms>=Math.min(30000,3000*2**i)&&retry.ms<=3*Math.min(30000,3000*2**i));
    retry.fn();await c.settle();
  }
  assert.equal(c.run('automaticRetryCount'),5);assert.equal(c.run('submissionRetryTimer'),null);
  assert.equal(c.sent.length,6);for(const p of c.sent)assert.deepEqual(p,first);
  r.state.failLock=false;await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true);
  assert.equal(r.count('Submissions'),1)
});
test('client will not POST when protocol 2 queue is unready',async()=>{
  const r=mockReceiver('staging');r.props.SB3K_QUEUE_HEARTBEAT='0';
  const c=clientHarness(r,activities[0]);await c.begin();await c.finish();assert.equal(c.sent.length,0);
  assert.equal(c.run('submissionConfirmed'),false);r.process();await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.run('submissionConfirmed'),true)
});
test('staging client refuses legacy protocol 1 receiver',async()=>{const r=mockReceiver('staging'),c=clientHarness(r,activities[0]);c.state.protocol=1;await c.begin();await c.finish();assert.equal(c.sent.length,0);assert.equal(c.run('submissionConfirmed'),false)});
test('staging client refuses production receiver even when ready',async()=>{const r=mockReceiver('production'),c=clientHarness(r,activities[0]);await c.begin();await c.finish();assert.equal(c.sent.length,0);assert.equal(c.run('submissionConfirmed'),false)});
test('five-digit code and class strictly required in practice and homework; no name fallback',()=>{for(const mutate of [p=>p.student.studentId='1234',p=>p.student.studentId=12,p=>p.student.name='Synthetic Student',p=>p.student.className='',p=>p.student.identificationMethod='nameAndClass',p=>p.student.studentId='12345']){const r=mockReceiver('staging'),p=packet(activities[0]);mutate(p);assert.equal(r.post(p).success,false);assert.equal(r.count('Submission Queue'),0)}});

test('busy intake returns retryable response without persisting or unlocking another sender',()=>{
  const r=mockReceiver('staging'),p=packet(activities[0]);
  r.state.locked=true;
  const busy=r.enqueue(p);assert.equal(busy.saved,undefined);assert.equal(busy.retryable,true);assert.equal(busy.code,'INTAKE_BUSY');
  assert.equal(r.count('Submission Queue'),0);assert.equal(r.state.locked,true);
  r.state.locked=false;assert.equal(r.enqueue(p).saved,true);assert.equal(r.state.locked,false);
});
test('append grows the queue at the grid boundary and preserves existing packets',()=>{
  const r=mockReceiver('staging'),q=r.sheets.get('Submission Queue');q.maxRows=2;
  assert.equal(r.enqueue(packet(activities[0],1)).saved,true);
  assert.equal(r.enqueue(packet(activities[0],2)).saved,true);
  assert.equal(q.maxRows,3);assert.equal(r.count('Submission Queue'),2);
  assert.equal(r.process().processed,2);
});
test('30 real client instances recover automatically from simulated initial contention, without changing packet',async()=>{
  const receiver=mockReceiver('staging');receiver.post=receiver.enqueue;
  const clients=Array.from({length:30},()=>clientHarness(receiver,activities[0]));
  await Promise.all(clients.map(c=>c.begin()));
  receiver.state.failLock=true;
  await Promise.all(clients.map(c=>c.finish()));
  assert.ok(clients.every(c=>!c.run('submissionConfirmed')&&c.sent.length===1));
  receiver.state.failLock=false;
  for(const c of clients){
    const timer=c.timers.get(c.run('submissionRetryTimer'));assert.ok(timer);
    timer.fn();await c.settle();assert.equal(c.run('submissionConfirmed'),true);assert.deepEqual(c.sent[0],c.sent[1]);
  }
  assert.equal(receiver.process().processed,20);assert.equal(receiver.process().processed,10);
  assert.equal(receiver.count('Submission Queue'),30);assert.equal(receiver.count('Submissions'),30);
  assert.equal(receiver.count('Curriculum Results'),150);assert.equal(receiver.count('Question Responses'),300);assert.equal(receiver.count('Submission Receipts'),30);
});

test('five-session reporting batch amortises writes and flushes',()=>{
  const r=mockReceiver('staging');
  for(let i=1;i<=5;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  const before=r.state.flushCount;r.state.writes=[];
  assert.equal(r.process().processed,5);
  assert.equal(r.state.flushCount-before,4);
  const writes=r.state.writes.filter(w=>w.row>1);
  assert.deepEqual(writes.map(w=>[w.sheet,w.height]),[
    ['Submission Receipts',5],['Curriculum Results',25],['Question Responses',50],['Submissions',5],['Submission Queue',5]
  ]);
});
for(const phase of [1,2,3,4])test('five-packet batch recovers uncertain flush at phase '+phase,()=>{
  const r=mockReceiver('staging');
  for(let i=1;i<=5;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  r.state.failFlushAt=r.state.flushCount+phase;r.process();
  r.process();
  const q=r.sheets.get('Submission Queue').rows.slice(1);
  assert.equal(q.length,5);assert.ok(q.every(row=>row[2]==='DONE'&&row.slice(7).every(v=>v==='')));
  for(const [name,count] of [['Submissions',5],['Submission Receipts',5],['Curriculum Results',25],['Question Responses',50]])assert.equal(r.count(name),count,name);
});
for(const target of ['Submission Receipts','Curriculum Results','Question Responses','Submissions','Submission Queue'])test('five-packet batch retains/replays safely after failed '+target+' write',()=>{
  const r=mockReceiver('staging');for(let i=1;i<=5;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  r.state.failSheet=target;r.process();
  assert.ok(r.sheets.get('Submission Queue').rows.slice(1).every(row=>row[2]==='PENDING'&&row[7]));
  assert.equal(r.process().processed,5);
  for(const [name,count] of [['Submissions',5],['Submission Receipts',5],['Curriculum Results',25],['Question Responses',50]])assert.equal(r.count(name),count,name);
});

test('a conflicting receipt in a batch does not block other valid packets',()=>{
  const r=mockReceiver('staging');assert.equal(r.post(packet(activities[0],9)).saved,true);
  for(let i=1;i<=5;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  r.sheets.get('Submission Receipts').appendRow([packet(activities[0],1).session.id,'wrong-digest']);
  const result=r.process();assert.equal(result.processed,4);assert.equal(result.failed,1);
  assert.equal(r.count('Submissions'),5);
  assert.equal(r.sheets.get('Submission Queue').rows[2][2],'PENDING');
});
test('nonadjacent queue completion leaves rejected packet intact',()=>{
  const r=mockReceiver('staging');for(let i=1;i<=5;i++)assert.equal(r.enqueue(packet(activities[0],i)).saved,true);
  const q=r.sheets.get('Submission Queue');q.rows[3][7]=q.rows[3][7].replace('00012','00013');
  const result=r.process();assert.equal(result.processed,4);assert.equal(result.failed,1);
  assert.deepEqual(q.rows.slice(1).map(row=>row[2]),['DONE','DONE','PENDING','DONE','DONE']);
  assert.ok(q.rows[3][7]);assert.equal(r.count('Submissions'),4);
});

test('immutable historical synthetic queued packet is processed and acknowledged but a new legacy identity is refused',()=>{const r=mockReceiver('staging'),p=packet(activities[0]);p.student.name='Synthetic Legacy';p.student.studentId='01234';assert.equal(r.enqueue(p).success,false);const digest=r.context.packetDigest(p),chunks=r.context.encodeQueuePacket(p);r.sheets.get('Submission Queue').appendRow([p.session.id,digest,'PENDING',new Date(),' ',0,'',...chunks]);assert.equal(r.process().processed,1);assert.equal(r.enqueue(p).saved,true);const different=structuredClone(p);different.session.id='SB3K-20261221-9999';for(const row of different.responses)row.sessionId=different.session.id;assert.equal(r.enqueue(different).success,false);});


test('exact numeric-looking activity versions remain distinct strings in all three Sheets reports',()=>{
  const r=mockReceiver('staging');
  for(const [i,version] of ['1.0','1.00','01.0'].entries()){
    const p=packet(activities[0],i+1);p.activity.activityVersion=version;
    assert.equal(r.enqueue(p).saved,true);
  }
  assert.equal(r.process().processed,3);
  for(const name of ['Submissions','Question Responses','Curriculum Results']){
    const sheet=r.sheets.get(name),col=sheet.rows[0].indexOf('Activity Version');
    assert.ok(col>=0);
    assert.deepEqual([...new Set(sheet.rows.slice(1).map(row=>row[col]))],['1.0','1.00','01.0']);
    for(let row=2;row<=sheet.getLastRow();row++)assert.equal(sheet.formats.get(row+':'+(col+1)),'@');
  }
});

test('assignment link to actual player, queued reports and exact-version homework roster reconcile together',async()=>{
  const receiver=mockReceiver('staging');receiver.post=receiver.enqueue;
  const a=activities[0],base='https://staging.example.org/SB3K/';
  const html=readFileSync('teacher/assignments/index.html','utf8');
  const model=html.split('<script id="assignment-model">')[1].split('</script>')[0];
  const A=vm.runInNewContext(model+';Assignments',{URL,URLSearchParams});
  const [assignment]=A.make({environment:'staging',base,entry:manifest.activities[0],activity:a,classes:'TEST',due:'',confirmed:true,time:'2026-12-21T00:00:00Z'});
  const link=A.studentLink(assignment.base,assignment.activityId,assignment.classCode);
  const version=a.version;
  assert.equal(assignment.version,version);
  assert.equal(new URL(link).searchParams.get('mode'),'homework');
  const rosterModule=require('../teacher/classes/roster.js'),analytics=require('../teacher/analytics.js');
  const codes=['00000','00001','00002','00003','00004'];
  const roster=rosterModule.parseCSV('ZipGrade ID,Class\n'+codes.map(id=>id+',TEST').join('\n'),{privateStage:true});
  const project=()=>{
    const raw={};
    for(const [key,name] of Object.entries({submissions:'Submissions',curriculum:'Curriculum Results',responses:'Question Responses',receipts:'Submission Receipts',queue:'Submission Queue'})){
      const sheet=receiver.sheets.get(name);
      raw[key]=sheet?sheet.rows.slice(1).map(row=>Object.fromEntries(sheet.rows[0].map((h,i)=>[h,row[i] instanceof Date?row[i].toISOString():row[i]??'']))):[];
    }
    const ctx=vm.createContext({raw:JSON.parse(JSON.stringify(raw))});
    vm.runInContext(readFileSync('teacher/apps-script/Code.gs','utf8'),ctx);
    return vm.runInContext('projectCompleted_(raw)',ctx);
  };
  const tracked=()=>rosterModule.track(roster,analytics.completed(project()).accepted,{className:'TEST',activityId:a.activityId,version,privateStage:true});
  for(const studentCode of ['00001','00002']){
    const c=clientHarness(receiver,a,{assignmentURL:link,studentCode});
    await c.begin();await c.finish();
    assert.equal(c.run('submissionConfirmed'),true);
    assert.equal(c.sent[0].activity.mode,'homework');assert.equal(c.sent[0].activity.activityVersion,version);
    assert.equal(c.sent[0].student.studentId,studentCode);
  }
  assert.equal(tracked().completed,0);assert.equal(project().meta.pending,2);
  assert.equal(receiver.process().processed,2);
  const otherVersion=structuredClone(a);otherVersion.version=version+'0';
  const different=clientHarness(receiver,otherVersion,{assignmentURL:link,studentCode:'00003'});
  await different.begin();await different.finish();
  const practice=clientHarness(receiver,a,{studentCode:'00004'});
  await practice.begin();await practice.finish();
  assert.equal(receiver.process().processed,2);
  const completion=tracked();assert.equal(completion.total,5);assert.equal(completion.completed,2);
  assert.deepEqual(completion.rows.filter(r=>r.complete).map(r=>r.id),['00001','00002']);
  assert.deepEqual(completion.rows.filter(r=>!r.complete).map(r=>r.id),['00000','00003','00004']);
  assert.equal(project().meta.completed,4);assert.equal(project().meta.pending,0);
});

test('fixed generated question set bypasses adaptive difficulty and sends all selected answers',async()=>{
  const a=structuredClone(activities.find(a=>a.questions.some(q=>q.difficulty==='easy')&&a.questions.some(q=>q.difficulty==='standard')&&a.questions.some(q=>q.difficulty==='hard')));
  a.questions=['easy','standard','hard'].flatMap(d=>a.questions.filter(q=>q.difficulty===d).slice(0,4));
  a.settings.fixedQuestionSet=true;
  const r=mockReceiver('staging'),c=clientHarness(r,a);await c.begin();
  assert.equal(c.run('supportsDifficulty()'),false);assert.equal(await c.finish(),12);
  assert.equal(c.sent[0].responses.length,12);assert.equal(c.run('submissionConfirmed'),true);
});

test('multiple-select buttons toggle, restore selection, grade exact set and preserve canonical reporting',async()=>{
 const a=structuredClone(activities[0]);a.settings.shuffleQuestions=false;a.settings.shuffleOptions=true;a.settings.feedback.afterEachQuestion=true;
 a.questions=Array.from({length:3},(_,i)=>({...a.questions[0],id:'multi-'+i,type:'multi_select',options:['B','A','C','D'],answers:['B','A'],marks:2}));
 for(const q of a.questions)delete q.answer;
 const r=mockReceiver('staging'),c=clientHarness(r,a,{homework:true});await c.begin();
 const click=(client,label)=>client.get('answerArea').children.find(e=>e.classList.contains('answer-button')&&e.textContent===label).click();
 c.run('submitAnswer()');assert.equal(c.run('studentResponses.length'),0);
 click(c,'B');click(c,'A');click(c,'B');assert.equal(c.run('JSON.stringify(selectedAnswer)'),'["A"]');
 click(c,'B');
 const resumed=clientHarness(r,a,{homework:true,local:c.browser});await resumed.begin();
 assert.equal(resumed.run('answerSet(selectedAnswer)'),'["A","B"]');
 resumed.run('submitAnswer()');assert.equal(resumed.run('score'),2);assert.equal(resumed.run('studentResponses[0].isCorrect'),true);
 resumed.run('nextQuestion()');click(resumed,'A');resumed.run('submitAnswer()');assert.equal(resumed.run('studentResponses[1].isCorrect'),false);
 resumed.run('nextQuestion()');click(resumed,'B');click(resumed,'C');click(resumed,'A');resumed.run('submitAnswer()');resumed.run('nextQuestion()');await resumed.settle();
 assert.equal(resumed.run('submissionConfirmed'),true);assert.equal(resumed.sent[0].responses[0].correctAnswer,'["A","B"]');
 assert.equal(resumed.sent[0].responses[0].selectedAnswer,'["A","B"]');assert.equal(resumed.sent[0].responses[2].selectedAnswer,'["A","B","C"]');
 assert.equal(resumed.sent[0].result.score,2);assert.equal(r.count('Question Responses'),3);
});
test('invalid multiple-select question cannot be started',async()=>{
 const a=structuredClone(activities[0]);a.questions[0].type='multi_select';a.questions[0].answers=['bad','bad'];delete a.questions[0].answer;
 const c=clientHarness(mockReceiver('staging'),a);await c.settle();assert.equal(c.run('activity'),null);assert.equal(c.get('activityTitle').textContent,'Activity unavailable');
});

test('short answer restores typed text, accepts alternatives ignoring case and whitespace, and gates older receivers',async()=>{
 const a=structuredClone(activities[0]);a.settings.shuffleQuestions=false;a.settings.feedback.afterEachQuestion=true;
 a.questions=Array.from({length:3},(_,i)=>({...a.questions[0],id:'short-'+i,type:'short_answer',answers:['Cell membrane','Plasma membrane'],marks:2}));
 for(const q of a.questions){delete q.answer;delete q.options}
 const r=mockReceiver('staging'),c=clientHarness(r,a,{homework:true});await c.begin();
 const type=(client,value)=>client.get('answerArea').children.find(e=>e.id==='shortAnswerInput').typeText(value);
 type(c,'   ');c.run('submitAnswer()');assert.equal(c.run('studentResponses.length'),0);
 type(c,'  PLASMA   MEMBRANE  ');
 const resumed=clientHarness(r,a,{homework:true,local:c.browser});await resumed.begin();
 const input=resumed.get('answerArea').children.find(e=>e.id==='shortAnswerInput');assert.equal(input.value,'  PLASMA   MEMBRANE  ');
 resumed.run('submitAnswer()');assert.equal(input.disabled,true);assert.equal(resumed.run('score'),2);
 resumed.run('nextQuestion()');type(resumed,'Cell membrane');resumed.run('submitAnswer()');assert.equal(resumed.run('score'),4);
 resumed.run('nextQuestion()');type(resumed,'=1+1');resumed.run('submitAnswer()');resumed.state.shortProtocol=0;resumed.run('nextQuestion()');await resumed.settle();
 assert.equal(resumed.sent.length,0);assert.equal(resumed.run('submissionConfirmed'),false);assert.ok(resumed.run('finalResultPacket'));
 resumed.state.shortProtocol=1;await resumed.run('submitResultPacket(finalResultPacket)');
 assert.equal(resumed.run('submissionConfirmed'),true);const p=resumed.sent[0];
 assert.equal(p.responses[0].selectedAnswer,'["plasma membrane"]');assert.equal(p.responses[0].correctAnswer,'["cell membrane","plasma membrane"]');
 assert.equal(p.responses[2].selectedAnswer,'["=1+1"]');assert.equal(p.result.score,4);assert.equal(r.count('Question Responses'),3);
 assert.equal(r.post(p).saved,true);assert.equal(r.count('Question Responses'),3);
 const sheet=r.sheets.get('Question Responses'),col=sheet.rows[0].indexOf('Selected Answer');assert.ok(sheet.rows.some(row=>row[col]==='["=1+1"]'));
});
test('receiver rejects malformed or contradictory short answers before writing',()=>{
 for(const [selected,expected,questionType] of [
 ['["a"]','["a"]','short_answer'], // row was marked false, actual match true
 ['["x"]','["b","a"]','short_answer'], // noncanonical list
 ['["X"]','["a","b"]','short_answer'], // nonnormalized response
 ['["x","y"]','["a"]','short_answer'],
 ['["x"]','["a","a"]','short_answer'],
 ['x','["a"]','short_answer'],
 ['x','a','unsupported']
 ]){const r=mockReceiver('staging'),p=packet(activities[0]);Object.assign(p.responses[0],{selectedAnswer:selected,correctAnswer:expected,questionType});assert.equal(r.post(p).success,false);assert.equal(r.count('Submission Queue'),0)}
});

test('numerical answers use inclusive decimal tolerance, survive resume and wait for compatible receiver',async()=>{
 const a=structuredClone(activities[0]);a.settings.shuffleQuestions=false;a.settings.feedback.afterEachQuestion=true;
 a.questions=Array.from({length:4},(_,i)=>({...a.questions[0],id:'number-'+i,type:'number',answer:i===3?0:9.8,tolerance:i===3?0:0.1,marks:2}));
 for(const q of a.questions)delete q.options;
 const r=mockReceiver('staging'),c=clientHarness(r,a,{homework:true});await c.begin();
 const type=(client,value)=>client.get('answerArea').children.find(e=>e.id==='shortAnswerInput').typeText(value);
 for(const v of ['','9.8 m/s','NaN','0x10','1e999','1e-999','1,2']){type(c,v);c.run('submitAnswer()');assert.equal(c.run('studentResponses.length'),0)}
 type(c,'9.7');const resumed=clientHarness(r,a,{homework:true,local:c.browser});await resumed.begin();
 assert.equal(resumed.get('answerArea').children.find(e=>e.id==='shortAnswerInput').value,'9.7');
 resumed.run('submitAnswer()');assert.equal(resumed.run('score'),2);
 resumed.run('nextQuestion()');type(resumed,'9.9e0');resumed.run('submitAnswer()');assert.equal(resumed.run('score'),4);
 resumed.run('nextQuestion()');type(resumed,'9.9000000000001');resumed.run('submitAnswer()');assert.equal(resumed.run('score'),4);
 resumed.run('nextQuestion()');type(resumed,'0');resumed.run('submitAnswer()');assert.equal(resumed.run('score'),6);
 resumed.state.numericProtocol=0;resumed.run('nextQuestion()');await resumed.settle();assert.equal(resumed.sent.length,0);
 resumed.state.numericProtocol=1;await resumed.run('submitResultPacket(finalResultPacket)');assert.equal(resumed.run('submissionConfirmed'),true);
 const p=resumed.sent[0];assert.equal(p.responses[0].selectedAnswer,'[9.7]');assert.equal(p.responses[0].correctAnswer,'[9.8,0.1]');assert.equal(p.result.score,6);
 assert.equal(r.count('Question Responses'),4);assert.equal(r.post(p).saved,true);assert.equal(r.count('Question Responses'),4);
});
test('receiver rejects false numeric marks, malformed values and negative tolerance',()=>{
 for(const [selected,expected] of [['[9.7]','[9.8,0.1]'],['[9.9]','[9.8,0.1]'],['["9.7"]','[9.8,0.1]'],['[9.7]','[9.8,-0.1]'],['[null]','[9.8,0.1]'],['[9.7,9.8]','[9.8,0.1]'],['[9.7]','[9.8,0.1,0]'],['[1e999]','[9.8,0.1]'],['[9.70]','[0,0]']]){
  const r=mockReceiver('staging'),p=packet(activities[0]);Object.assign(p.responses[0],{questionType:'number',selectedAnswer:selected,correctAnswer:expected});
  assert.equal(r.post(p).success,false,selected+' '+expected);assert.equal(r.count('Submission Queue'),0)
 }
});

test('timer modes are 30/15/5 seconds; untimed remains unchanged',async()=>{
 for(const [mode,seconds] of [['untimed',0],['normal',30],['turbo',15],['insane',5]]){
  const a=structuredClone(activities[0]);a.settings.timerMode=mode;
  const c=clientHarness(mockReceiver('staging'),a);await c.begin();
  assert.equal(c.run('timerLimit()'),seconds);
  if(seconds){assert.equal(c.run('questionDeadline-Date.now()'),seconds*1000);assert.match(c.get('questionTimer').textContent,new RegExp(seconds+' s'))}
  else{assert.equal(c.run('questionDeadline'),null);assert.equal(c.timers.size,0)}
 }
});
test('timed mixed questions preserve deadline on resume, score expiry once, and retry older-receiver gate',async()=>{
 const a=structuredClone(activities[0]);a.settings.timerMode='turbo';a.settings.shuffleQuestions=false;a.settings.feedback.afterEachQuestion=true;
 const q=a.questions[0];a.questions=[{...q,id:'timed-mcq'},{...q,id:'timed-numeric',type:'number',answer:9.8,tolerance:.1},{...q,id:'timed-short',type:'short_answer',answers:['Earth']}];
 delete a.questions[1].options;delete a.questions[2].options;delete a.questions[2].answer;
 const r=mockReceiver('staging'),c=clientHarness(r,a,{homework:true});await c.begin();const deadline=c.run('questionDeadline');
 c.advance(5000);assert.match(c.get('questionTimer').textContent,/10 s/);
 const resumed=clientHarness(r,a,{homework:true,local:c.browser,clock:c.clock});await resumed.begin();assert.equal(resumed.run('questionDeadline'),deadline);assert.match(resumed.get('questionTimer').textContent,/10 s/);
 resumed.run('selectedAnswer=activityQuestions[0].answer;submitAnswer()');assert.equal(resumed.run('studentResponses[0].responseTimeMs'),5000);
 resumed.run('nextQuestion()');resumed.get('answerArea').children.find(e=>e.id==='shortAnswerInput').typeText('9.8');
 resumed.advance(15000);assert.equal(resumed.run('studentResponses[1].timedOut'),true);assert.equal(resumed.run('studentResponses[1].marksAwarded'),0);
 resumed.run('submitAnswer()');assert.equal(resumed.run('studentResponses.length'),2);assert.match(resumed.get('feedbackBox').innerHTML,/Time expired/);
 resumed.run('nextQuestion()');resumed.clock.now+=16000; // suspended tab: submit detects expired deadline even before timer callback
 resumed.get('answerArea').children.find(e=>e.id==='shortAnswerInput').typeText('Earth');resumed.run('submitAnswer()');assert.equal(resumed.run('studentResponses[2].timedOut'),true);
 resumed.state.timedProtocol=0;resumed.run('nextQuestion()');await resumed.settle();assert.equal(resumed.sent.length,0);assert.equal(resumed.run('submissionConfirmed'),false);
 resumed.state.timedProtocol=1;await resumed.run('submitResultPacket(finalResultPacket)');assert.equal(resumed.run('submissionConfirmed'),true);
 const p=resumed.sent[0];assert.equal(p.activity.timerMode,'turbo');assert.equal(p.responses[1].selectedAnswer,'[Time expired]');assert.equal(p.responses[1].responseTimeMs,15000);assert.equal(p.responses[2].responseTimeMs,15000);
 assert.equal(r.count('Question Responses'),3);assert.equal(r.post(p).saved,true);assert.equal(r.count('Question Responses'),3);
 const sheet=r.sheets.get('Submissions'),header=sheet.rows[0];assert.equal(sheet.rows[1][header.indexOf('Timer Mode')],'turbo');assert.equal(sheet.rows[1][header.indexOf('Timed Out Questions')],2);
 const details=r.sheets.get('Question Responses'),h=details.rows[0];assert.equal(details.rows[2][h.indexOf('Timed Out?')],'Yes');assert.equal(details.rows[2][h.indexOf('Response Time (Milliseconds)')],15000);
});
test('expired reload scores exactly one timeout and no-feedback advance does not double skip',async()=>{
 const a=structuredClone(activities[0]);a.settings.timerMode='insane';a.settings.shuffleQuestions=false;a.settings.feedback.afterEachQuestion=false;
 const r=mockReceiver('staging'),c=clientHarness(r,a,{homework:true});await c.begin();c.clock.now+=6000;
 const resumed=clientHarness(r,a,{homework:true,local:c.browser,clock:c.clock});await resumed.begin();
 assert.equal(resumed.run('studentResponses.length'),1);assert.equal(resumed.run('studentResponses[0].timedOut'),true);
 resumed.advance(750);assert.equal(resumed.run('currentQuestionIndex'),1);assert.equal(resumed.run('questionDeadline-Date.now()'),5000);
});
test('receiver rejects invalid or misleading timing metadata',()=>{
 for(const mutate of [
 p=>p.activity.timerMode='unknown',
 p=>p.responses[0].timeLimitSeconds=30,
 p=>p.responses[0].responseTimeMs=-1,
 p=>p.responses[0].responseTimeMs=15001,
 p=>p.responses[0].responseTimeMs=15000,
 p=>{p.responses[0].timedOut=true;p.responses[0].responseTimeMs=14000},
 p=>{p.responses[0].timedOut=true;p.responses[0].responseTimeMs=15000},
 p=>{delete p.activity.timerMode}
 ]){
  const r=mockReceiver('staging'),p=packet(activities[0]);p.activity.timerMode='turbo';p.responses.forEach(q=>Object.assign(q,{timeLimitSeconds:15,responseTimeMs:8000,timedOut:false}));mutate(p);assert.equal(r.post(p).success,false);assert.equal(r.count('Submission Queue'),0)
 }
});

test('allowBack exposes read-only submitted history without revealing deferred feedback',async()=>{
 const a=structuredClone(activities[0]);a.settings.shuffleQuestions=false;a.settings.allowBack=true;a.settings.feedback.afterEachQuestion=false;
 const c=clientHarness(mockReceiver('staging'),a);await c.begin();
 assert.ok(c.get('previousAnswersSection').classList.contains('hidden'));
 c.run('selectedAnswer=activityQuestions[0].answer;submitAnswer();nextQuestion()');
 assert.ok(!c.get('previousAnswersSection').classList.contains('hidden'));
 const items=c.get('previousAnswersList').children;
 assert.equal(items.length,1);assert.equal(items[0].children.length,2);
 assert.match(items[0].children[1].textContent,/Your answer:/);
 assert.equal(c.run('currentQuestionIndex'),1);assert.equal(c.run('studentResponses.length'),1);
 a.settings.allowBack=false;const blocked=clientHarness(mockReceiver('staging'),a);await blocked.begin();
 blocked.run('selectedAnswer=activityQuestions[0].answer;submitAnswer();nextQuestion()');
 assert.ok(blocked.get('previousAnswersSection').classList.contains('hidden'));
 assert.equal(blocked.get('previousAnswersList').children.length,0);
});
test('result feedback controls visibility without changing received marks',async()=>{
 for(const [score,review] of [[false,false],[true,false],[false,true],[true,true]]){
  const a=structuredClone(activities[0]);a.settings.showFinalScore=score;a.settings.feedback.onResultsScreen=review;
  a.settings.feedback.showCorrectAnswers=false;a.settings.feedback.showExplanations=false;
  const c=clientHarness(mockReceiver('staging'),a);await c.begin();const count=await c.finish();
  assert.equal(c.get('resultScoreCard').classList.contains('hidden'),!score);
  assert.equal(c.get('resultPercentageCard').classList.contains('hidden'),!score);
  assert.equal(c.get('resultPerformanceCard').classList.contains('hidden'),!score);
  assert.equal(c.get('curriculumResultsSection').classList.contains('hidden'),!(score&&review));
  assert.equal(c.get('resultReviewSection').classList.contains('hidden'),!review);
  assert.equal(c.get('resultReviewList').children.length,review?count:0);
  if(review)assert.equal(c.get('resultReviewList').children[0].children.length,score?3:2);
  assert.equal(c.sent[0].result.questionsAttempted,count);assert.equal(c.run('submissionConfirmed'),true);
 }
});
test('results review honours correct-answer and explanation flags independently',async()=>{
 for(const [answers,explanations] of [[false,true],[true,false],[true,true]]){
  const a=structuredClone(activities[0]);a.settings.feedback.onResultsScreen=true;a.settings.feedback.showCorrectAnswers=answers;a.settings.feedback.showExplanations=explanations;
  const c=clientHarness(mockReceiver('staging'),a);await c.begin();await c.finish();
  const lines=c.get('resultReviewList').children[0].children.map(x=>x.textContent);
  assert.equal(lines.some(x=>x.startsWith('Correct answer:')),answers);
  assert.equal(lines.includes(c.run('activityQuestions[0].feedback')),explanations);
 }
});
test('timed read-only history does not restart the current deadline',async()=>{
 const a=structuredClone(activities[0]);a.settings.timerMode='turbo';a.settings.allowBack=true;a.settings.feedback.afterEachQuestion=true;
 const c=clientHarness(mockReceiver('staging'),a);await c.begin();
 c.run('selectedAnswer=activityQuestions[0].answer;submitAnswer();nextQuestion()');
 const deadline=c.run('questionDeadline');c.get('previousAnswersSection').open=true;c.advance(1000);
 assert.equal(c.run('questionDeadline'),deadline);assert.equal(c.run('currentQuestionIndex'),1);
});

const cellsRevision = activities.find(a=>a.activityId === 'year7-cells-revision');
test('quick revision is ten standard untimed questions, even with other controls set',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'quick',difficulty:'hard',length:'20'});
 await c.begin();assert.equal(c.run('activityQuestions.length'),10);
 assert.equal(c.run('activityQuestions.every(q=>q.difficulty==="standard")'),true);
 assert.equal(c.run('timerLimit()'),0);
 await c.finish();assert.equal(c.run('submissionConfirmed'),true);
});
test('topic focus uses the fine-grained tags and restores the exact attempt',async()=>{
 const topic='year7-cells-revision-microscopy',r=mockReceiver('staging');
 const c=clientHarness(r,cellsRevision,{revisionMode:'focus',revisionTopic:topic,difficulty:'easy',length:'all'});
 await c.begin();assert.ok(c.run('activityQuestions.length')>0);
 assert.equal(c.run('activityQuestions.every(q=>q.difficulty==="easy" && revisionTags(q).some(t=>t.id===revisionTopic))'),true);
 const ids=c.run('JSON.stringify(activityQuestions.map(q=>q.id))');
 const resumed=clientHarness(r,cellsRevision,{stored:c.tab,local:c.browser});
 await resumed.settle();assert.equal(resumed.run('revisionMode'),'focus');assert.equal(resumed.run('revisionTopic'),topic);
 assert.equal(resumed.run('JSON.stringify(activityQuestions.map(q=>q.id))'),ids);
});
test('mixed revision samples multiple topics before repeating a family',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'mixed',difficulty:'standard',length:'10'});
 await c.begin();
 assert.equal(c.run('activityQuestions.length'),10);
 assert.ok(c.run('new Set(activityQuestions.flatMap(q=>revisionTags(q).map(t=>t.id))).size')>=4);
 assert.equal(c.run('new Set(activityQuestions.map(revisionFamily)).size'),10);
});
test('progressive revision enforces an increasing 3/4/3 challenge',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'progressive',difficulty:'hard',length:'10'});
 await c.begin();assert.equal(c.run('activityQuestions.map(q=>q.difficulty).join(",")'),'easy,easy,easy,standard,standard,standard,standard,hard,hard,hard');
});
test('student timed challenge resumes with its selected timer and sends a valid result',async()=>{
 const r=mockReceiver('staging'),c=clientHarness(r,cellsRevision,{revisionMode:'timed',revisionTimer:'turbo',difficulty:'standard'});
 await c.begin();assert.equal(c.run('timerLimit()'),15);
 const resumed=clientHarness(r,cellsRevision,{stored:c.tab,local:c.browser,clock:c.clock});
 await resumed.settle();assert.equal(resumed.run('timerLimit()'),15);
 await resumed.finish();assert.equal(resumed.run('submissionConfirmed'),true);assert.equal(resumed.sent[0].activity.timerMode,'turbo');
});
test('homework and fixed teacher assignments cannot be overridden by the student menu',async()=>{
 for(const fixed of [false,true]){
  const a=structuredClone(cellsRevision);a.settings.fixedQuestionSet=fixed;a.settings.timerMode='normal';
  const c=clientHarness(mockReceiver('staging'),a,{homework:!fixed,revisionMode:'timed',revisionTimer:'insane'});
  await c.begin();assert.equal(c.run('studentRevisionEnabled()'),false);assert.equal(c.run('timerLimit()'),30);
  if(fixed)assert.equal(c.run('activityQuestions.length'),a.questions.length);
 }
});

const microscopyTopic = 'year7-cells-revision-microscopy';
async function rememberedMicroscopy(r,options={}) {
 const c=clientHarness(r,cellsRevision,{revisionMode:'focus',revisionTopic:microscopyTopic,difficulty:'standard',length:'all',rememberRevision:true,...options});
 await c.begin();await c.finish();return c;
}
test('recommended revision falls back to mixed practice without remembered evidence',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'recommended',difficulty:'standard'});
 await c.begin();assert.equal(c.run('revisionPlanKind'),'mixed');
 assert.equal(c.run('activityQuestions.length'),10);assert.equal(c.run('timerLimit()'),0);
 await c.finish();assert.equal(c.run('readRevisionHistory().length'),0);
 assert.equal([...c.browser.keys()].some(k=>k.endsWith(':topic-progress-v1')),false);
});
test('remembered low-scoring topic gets about 60 percent of recommended quiz, with general revision',async()=>{
 const r=mockReceiver('staging'),c=await rememberedMicroscopy(r);
 assert.equal(c.run('readRevisionHistory().length'),1);
 const evidence=JSON.parse(c.run('JSON.stringify(readRevisionHistory())'));
 assert.deepEqual(Object.keys(evidence[0]).sort(),['at','id','topics']);
 assert.deepEqual(Object.keys(evidence[0].topics[0]).sort(),['available','earned','id','questions']);
 assert.equal(evidence[0].topics[0].id,microscopyTopic);
 const next=clientHarness(r,cellsRevision,{local:c.browser,revisionMode:'recommended',difficulty:'standard'});
 await next.begin();assert.equal(next.run('revisionPlanKind'),'targeted');
 assert.equal(next.run('activityQuestions.filter(q=>revisionTags(q).some(t=>t.id==="year7-cells-revision-microscopy")).length'),6);
 assert.equal(next.run('activityQuestions.length'),10);await next.finish();
 assert.equal(next.run('submissionConfirmed'),true);
});
test('recommendation history does not cross student codes or activity banks',async()=>{
 const r=mockReceiver('staging'),c=await rememberedMicroscopy(r);
 const other=clientHarness(r,cellsRevision,{local:c.browser,studentCode:'00023',revisionMode:'recommended'});
 await other.begin();assert.equal(other.run('readRevisionHistory().length'),0);assert.equal(other.run('revisionPlanKind'),'mixed');
 const different=clientHarness(r,activities.find(a=>a.activityId==='year7-mixtures-revision'),{local:c.browser,revisionMode:'recommended'});
 await different.begin();assert.equal(different.run('readRevisionHistory().length'),0);
});
test('refresh preserves personalised set and applies completed evidence only once',async()=>{
 const r=mockReceiver('staging'),c=await rememberedMicroscopy(r);
 const resumed=clientHarness(r,cellsRevision,{stored:c.tab,local:c.browser,clock:c.clock});
 await resumed.settle();assert.equal(resumed.run('readRevisionHistory().length'),1);
 const next=clientHarness(r,cellsRevision,{local:c.browser,revisionMode:'recommended',difficulty:'standard',rememberRevision:true,clock:c.clock});
 await next.begin();const order=next.run('JSON.stringify(activityQuestions.map(q=>q.id))');
 const refresh=clientHarness(r,cellsRevision,{local:next.browser,stored:next.tab,clock:next.clock});
 await refresh.settle();assert.equal(refresh.run('revisionPlanKind'),'targeted');assert.equal(refresh.run('rememberRevision'),true);
 assert.equal(refresh.run('JSON.stringify(activityQuestions.map(q=>q.id))'),order);
 await refresh.finish();assert.equal(refresh.run('readRevisionHistory().length'),2);
});
test('clear remembered progress does not change submitted rows or recreate history on refresh',async()=>{
 const r=mockReceiver('staging'),c=await rememberedMicroscopy(r);
 const count=r.count('Submissions');assert.equal(c.run('readRevisionHistory().length'),1);
 c.get('clearRevisionHistory').click();assert.equal(c.run('readRevisionHistory().length'),0);
 assert.equal(r.count('Submissions'),count);assert.equal(c.run('rememberRevision'),false);
 const resumed=clientHarness(r,cellsRevision,{stored:c.tab,local:c.browser,clock:c.clock});
 await resumed.settle();assert.equal(resumed.run('readRevisionHistory().length'),0);
});
test('history expires, excludes invalid or too little evidence and retains only five attempts',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'recommended',difficulty:'standard'});await c.begin();
 const key=c.run('homeworkKey+":topic-progress-v1"'),now=c.clock.now,topic={id:microscopyTopic,earned:0,available:1,questions:1};
 c.browser.set(key,JSON.stringify([{id:'old',at:now-31*86400000,topics:[{...topic,available:5,questions:5}]},{id:'new',at:now,topics:[topic]}]));
 assert.equal(c.run('readRevisionHistory().length'),1);assert.equal(c.run('recommendedTopics().length'),0);
 c.browser.set(key,JSON.stringify(Array.from({length:8},(_,i)=>({id:String(i),at:now-i,topics:[{id:microscopyTopic,earned:0,available:3,questions:3}]}))));
 assert.equal(c.run('readRevisionHistory().length'),5);assert.equal(c.run('recommendedTopics()[0]'),microscopyTopic);
 c.browser.set(key,'not json');assert.equal(c.run('readRevisionHistory().length'),0);
});
test('fixed, homework and hidden-score practice do not save personalisation evidence',async()=>{
 for(const mode of ['fixed','homework','hidden']){
  const a=structuredClone(cellsRevision);a.settings.fixedQuestionSet=mode==='fixed';if(mode==='hidden')a.settings.showFinalScore=false;
  const c=clientHarness(mockReceiver('staging'),a,{homework:mode==='homework',rememberRevision:true,revisionMode:'recommended',difficulty:'standard'});
  await c.begin();assert.equal(c.run('rememberRevision'),false);await c.finish();
  assert.equal([...c.browser.keys()].some(k=>k.endsWith(':topic-progress-v1')),false);
 }
});
test('correct answers and timed-out answers alone do not generate weakness recommendations',async()=>{
 const r=mockReceiver('staging'),c=clientHarness(r,cellsRevision,{revisionMode:'timed',revisionTimer:'turbo',difficulty:'standard',rememberRevision:true});
 await c.begin();const total=c.run('activityQuestions.length');
 for(let i=0;i<total;i++){
   if(i%2){c.run('selectedAnswer=activityQuestions[currentQuestionIndex].answer;submitAnswer()');}
   else c.advance(16000);
   c.run('nextQuestion()');
 }
 await c.settle();assert.equal(c.run('studentResponses.filter(r=>r.timedOut).length'),5);
 const evidence=JSON.parse(c.run('JSON.stringify(readRevisionHistory())'));
 assert.ok(evidence.length);assert.ok(evidence[0].topics.every(t=>t.earned===t.available));
 assert.equal(c.run('recommendedTopics().length'),0);assert.equal(c.run('submissionConfirmed'),true);
});

async function spacedMicroscopy(r,{browser,clock,correct=true,remember=true,studentCode="00001"}={}) {
 const c=clientHarness(r,cellsRevision,{local:browser,clock,studentCode,revisionMode:'focus',revisionTopic:microscopyTopic,difficulty:'standard',length:'all',rememberRevision:remember});
 await c.begin();const total=c.run('activityQuestions.length');
 for(let i=0;i<total;i++)c.run(correct
  ? 'selectedAnswer=activityQuestions[currentQuestionIndex].answer;submitAnswer();nextQuestion()'
  : 'selectedAnswer=activityQuestions[currentQuestionIndex].options.find(o=>o!==activityQuestions[currentQuestionIndex].answer);submitAnswer();nextQuestion()');
 await c.settle();assert.equal(c.run('submissionConfirmed'),true);
 return c;
}
const oneDay=86400000;
const scheduleState=c=>JSON.parse(c.run('JSON.stringify(spacedSchedule().find(s=>s.id==="year7-cells-revision-microscopy")??null)'));
test('spaced revision schedules 1, 3, 7 and 14-day intervals after due successful reviews',async()=>{
 const r=mockReceiver('staging'),clock={now:Date.now()};
 let c=await spacedMicroscopy(r,{clock}),browser=c.browser;
 let state=scheduleState(c);assert.equal(state.stage,0);assert.equal(state.dueAt,clock.now+oneDay);
 assert.match(c.get('revisionHistoryStatus').textContent,/Next spaced review in about 1 day/);
 for(const [wait,next,stage] of [[1,3,1],[3,7,2],[7,14,3],[14,14,3]]){
  clock.now+=wait*oneDay;
  c=await spacedMicroscopy(r,{clock,browser});state=scheduleState(c);
  assert.equal(state.stage,stage);assert.equal(state.dueAt,clock.now+next*oneDay);
 }
});
test('spaced revision ignores early successful repetitions, survives the five-attempt history cap, resets on weakness',async()=>{
 const r=mockReceiver('staging'),clock={now:Date.now()};
 let c=await spacedMicroscopy(r,{clock}),browser=c.browser;
 clock.now+=oneDay;c=await spacedMicroscopy(r,{clock,browser});
 const due=scheduleState(c).dueAt;
 for(let i=0;i<7;i++){clock.now+=60000;c=await spacedMicroscopy(r,{clock,browser});}
 assert.equal(c.run('readRevisionHistory().length'),5);assert.equal(scheduleState(c).stage,1);assert.equal(scheduleState(c).dueAt,due);
 clock.now+=60000;c=await spacedMicroscopy(r,{clock,browser,correct:false});
 assert.equal(scheduleState(c).stage,0);assert.equal(scheduleState(c).dueAt,clock.now+oneDay);
});
test('spaced practice selects due topic with six targeted questions and falls back to mixed before due',async()=>{
 const r=mockReceiver('staging'),clock={now:Date.now()},first=await spacedMicroscopy(r,{clock});
 const opts={local:first.browser,clock,studentCode:'00001',revisionMode:'spaced',difficulty:'standard'};
 const early=clientHarness(r,cellsRevision,opts);await early.begin();
 assert.equal(early.run('revisionPlanKind'),'mixed');assert.equal(early.run('dueRevisionTopics().length'),0);
 await early.finish();
 clock.now+=oneDay;
 const due=clientHarness(r,cellsRevision,opts);await due.begin();
 assert.equal(due.run('revisionPlanKind'),'targeted');
 assert.equal(due.run('activityQuestions.filter(q=>revisionTags(q).some(t=>t.id==="year7-cells-revision-microscopy")).length'),6);
 assert.equal(due.run('activityQuestions.length'),10);assert.equal(due.run('timerLimit()'),0);
 const order=due.run('JSON.stringify(activityQuestions.map(q=>q.id))');
 const resumed=clientHarness(r,cellsRevision,{...opts,stored:due.tab});await resumed.settle();
 assert.equal(resumed.run('revisionMode'),'spaced');assert.equal(resumed.run('revisionPlanKind'),'targeted');
 assert.equal(resumed.run('JSON.stringify(activityQuestions.map(q=>q.id))'),order);
 await resumed.finish();assert.equal(resumed.run('submissionConfirmed'),true);
});
test('spaced schedule uses only opted-in evidence, expires, and clears without altering submissions',async()=>{
 const r=mockReceiver('staging'),clock={now:Date.now()},first=await spacedMicroscopy(r,{clock});
 assert.ok(scheduleState(first));assert.equal(first.run('spacedSchedule().length'),1);
 const n=r.count('Submissions');first.get('clearRevisionHistory').click();
 assert.equal(first.run('spacedSchedule().length'),0);assert.equal(r.count('Submissions'),n);
 const none=await spacedMicroscopy(r,{clock,browser:first.browser,remember:false});assert.equal(none.run('spacedSchedule().length'),0);
 clock.now+=oneDay;
 const c=await spacedMicroscopy(r,{clock,browser:first.browser});
 const different=clientHarness(r,cellsRevision,{clock,local:c.browser,studentCode:'00002',revisionMode:'spaced'});await different.begin();
 assert.equal(different.run('spacedSchedule().length'),0);
 clock.now+=31*oneDay;assert.equal(c.run('spacedSchedule().length'),0);
});
test('recent v0.5.6 evidence reconstructs initial schedule, invalid or sparse evidence does not schedule reviews',async()=>{
 const c=clientHarness(mockReceiver('staging'),cellsRevision,{revisionMode:'spaced'});await c.begin();
 const key=c.run('homeworkKey+":topic-progress-v1"'),now=c.clock.now;
 c.browser.set(key,JSON.stringify([{id:'old',at:now-oneDay,topics:[{id:microscopyTopic,earned:2,available:3,questions:3}]}]));
 assert.equal(c.run('dueRevisionTopics()[0]'),microscopyTopic);
 c.browser.set(key,JSON.stringify([{id:'new',at:now,topics:[{id:microscopyTopic,earned:1,available:1,questions:1}]}]));
 assert.equal(c.run('spacedSchedule().length'),0);
});

// Synthetic-only mixed schema: an owner-approved snapshot binds one attempt to
// a fixed ordered question set and the exact versions, eligibility and answer rules.
function mixedFixture(index=600){
  const banks=['year7-cells-revision','year7-forces-revision','year7-universe-revision'].map(id=>activities.find(a=>a.activityId===id));
  const categories=['current','earlier','previous'];
  const items=banks.map((b,i)=>{
    const q=b.questions.find(q=>q.id==='q1');
    assert.ok(q,b.activityId);
    return {questionId:q.id,source:{bankId:b.activityId,bankVersion:b.version,releaseDate:['2026-12-20','2026-12-13','2026-11-01'][i],category:categories[i]},questionText:q.question,options:q.options,correctAnswer:q.answer,marks:q.marks,difficulty:q.difficulty,curriculum:[...q.curriculum,{id:'framework:synthetic-shared',name:'Shared synthetic concept'}]};
  });
  const p=packet({activityId:'mixed-bank-practice',questions:items.map(q=>({id:q.questionId,question:q.questionText,answer:q.correctAnswer,options:q.options,marks:q.marks,curriculum:q.curriculum}))},index);
  p.schemaVersion='2.0';p.session.kind='mixed-bank-practice';p.activity.activityVersion='2.0';
  p.selection={snapshotId:'snapshot-'+index,publicationId:'synthetic-pub-1',scheduleRevision:3,asOf:'2026-12-22',scope:'continuous',difficulty:'any',requested:3,weights:{current:50,earlier:25,previous:15,personal:10},actual:{current:1,earlier:1,previous:1,personal:0}};
  p.responses.forEach((q,i)=>{q.source=items[i].source;q.difficulty=items[i].difficulty;});
  return {p,snapshot:structuredClone({schema:1,sessionId:p.session.id,group:'TEST',studentCode:p.student.studentId,selection:p.selection,items})};
}
function register(r,snapshot){return r.context.registerSyntheticMixedSnapshot_(snapshot)}
test('mixed capability is opt-in, staging only, and tied to an approved immutable snapshot',()=>{
  const r=mockReceiver('staging'),prod=mockReceiver(),{p,snapshot}=mixedFixture();
  assert.equal(r.get().mixedBankProtocol,undefined);assert.equal(r.enqueue(p).success,false);
  assert.throws(()=>register(prod,snapshot),/staging/);
  assert.equal(register(r,snapshot),snapshot.selection.snapshotId);
  assert.equal(register(r,snapshot),snapshot.selection.snapshotId);
  assert.equal(r.count('Mixed Attempt Snapshots'),1);assert.equal(r.get().mixedBankProtocol,1);
  assert.equal(r.get().submissionProtocol,2);
  assert.equal(prod.enqueue(p).success,false);
  const changed=structuredClone(snapshot);changed.items[0].questionText+=' changed';
  assert.throws(()=>register(r,changed),/conflict/);
});
test('three actual banks can share q1, and multi-tag marks count once in the session',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture();register(r,snapshot);
  assert.equal(new Set(p.responses.map(q=>q.questionId)).size,1);
  const legacy=packet(activities[0],601);assert.equal(r.enqueue(legacy).saved,true);
  const ack=r.enqueue(p);assert.equal(ack.saved,true);assert.equal(ack.reportingPending,true);
  assert.equal(r.process().processed,2);
  assert.equal(r.count('Submissions'),1);assert.equal(r.count('Mixed Submissions'),1);
  assert.equal(r.count('Mixed Question Responses'),3);assert.equal(r.count('Mixed Curriculum Results'),p.curriculumResults.length);
  assert.equal(r.count('Submission Receipts'),2);
  const s=r.sheets.get('Mixed Question Responses');
  for(let i=0;i<3;i++){
    const col=n=>s.rows[i+1][s.rows[0].indexOf(n)];
    assert.equal(col('Source Bank ID'),p.responses[i].source.bankId);
    assert.equal(col('Source Bank Version'),p.responses[i].source.bankVersion);
    assert.equal(col('Source Question ID'),'q1');assert.equal(col('Student ID'),'00012');assert.equal(col('Packet Schema'),'2.0');
  }
  const sum=r.sheets.get('Mixed Submissions');assert.equal(sum.rows[1][sum.rows[0].indexOf('Score')],p.result.score);
  assert.equal(r.enqueue(p).reportingPending,false);
  r.props.SB3K_MIXED_SYNTHETIC_READY='0';assert.equal(r.enqueue(p).saved,true);assert.equal(r.get().mixedBankProtocol,undefined);
  assert.equal(r.count('Mixed Submissions'),1);
});
for(const [label,mutate] of [
  ['unregistered snapshot',p=>p.selection.snapshotId='unknown'],
  ['forged source version',p=>p.responses[0].source.bankVersion='99.1'],
  ['duplicate composite',p=>{p.responses[1].source=structuredClone(p.responses[0].source);p.responses[1].source.category='earlier'}],
  ['forged answer key',p=>p.responses[0].correctAnswer='fabricated answer'],
  ['invalid selected option',p=>p.responses[0].selectedAnswer='fabricated response'],
  ['wrong release date',p=>p.responses[0].source.releaseDate='2026-12-23'],
  ['invalid date',p=>p.selection.asOf='2026-02-30'],
  ['wrong allocation',p=>{p.selection.actual.current=0;p.selection.actual.earlier=2}],
  ['changed publication',p=>p.selection.publicationId='different'],
  ['unsupported schema',p=>p.schemaVersion='3.0'],
  ['downgrade',p=>p.schemaVersion='1.1'],
  ['wrong code',p=>p.student.studentId='00013'],
  ['other group',p=>p.student.className='TEST-A'],
  ['reused snapshot for another session',p=>{p.session.id+='X';p.responses.forEach(r=>r.sessionId=p.session.id)}],
  ['timing metadata',p=>p.activity.timerMode='normal'],
  ['forged score',p=>p.result.score++],
  ['duplicate ordinal',p=>p.responses[1].questionNumber=1]
])test('mixed rejects '+label+' before queue intake',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture();register(r,snapshot);mutate(p);
  assert.equal(r.enqueue(p).success,false);assert.equal(r.count('Submission Queue'),0);
});
for(const name of ['Mixed Curriculum Results','Mixed Question Responses','Mixed Submissions'])test('mixed recovery after interrupted '+name+' write',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture();register(r,snapshot);
  assert.equal(r.enqueue(p).saved,true);r.state.failSheet=name;assert.equal(r.process().failed,1);
  assert.equal(r.enqueue(p).reportingPending,true);assert.equal(r.process().processed,1);
  assert.equal(r.count('Mixed Submissions'),1);assert.equal(r.count('Mixed Question Responses'),3);
  assert.equal(r.count('Mixed Curriculum Results'),p.curriculumResults.length);assert.equal(r.count('Submission Receipts'),1);
});
test('mixed snapshot corruption blocks pending report until restored',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture();register(r,snapshot);assert.equal(r.enqueue(p).saved,true);
  const row=r.sheets.get('Mixed Attempt Snapshots').rows[1],digest=row[1];row[1]='corrupted';
  assert.equal(r.process().failed,1);assert.equal(r.count('Mixed Submissions'),0);
  row[1]=digest;assert.equal(r.process().processed,1);assert.equal(r.enqueue(p).reportingPending,false);
  const altered=structuredClone(p);altered.responses[0].questionText+=' changed';assert.equal(r.enqueue(altered).success,false);
});
test('actual retrieval engine output can be approved and queued with release provenance',()=>{
  const S=require('../teacher/scheduler/scheduler.js'),R=require('../teacher/scheduler/retrieval.js');
  const banks=['year7-cells-revision','year7-forces-revision','year7-universe-revision'].map(id=>activities.find(a=>a.activityId===id));
  const weeks=[{year:2026,term:3,week:1,start:'2026-09-01',end:'2026-09-05'},
    {year:2026,term:4,week:1,start:'2026-12-07',end:'2026-12-11'},
    {year:2026,term:4,week:2,start:'2026-12-14',end:'2026-12-18'}];
  const releases=banks.flatMap((b,i)=>[...S.catalog([b]).get(b.activityId).topics.keys()].map(topicId=>({bankId:b.activityId,bankVersion:b.version,topicId,date:['2026-12-14','2026-12-07','2026-09-01'][i],status:'scheduled',continuous:true})));
  const group='TEST',asOf='2026-12-15',plan={schema:1,revision:3,groups:[{code:group,yearLevel:'Year 7',weeks,releases}]};
  const selected=R.select(plan,banks,{group,asOf,count:20},()=>0.5);
  assert.equal(selected.questions.length,20);assert.equal(new Set(selected.questions.map(q=>q.bankId)).size,3);
  const items=selected.questions.map(e=>({questionId:e.questionId,questionText:e.question.question,options:e.question.options,correctAnswer:e.question.answer,marks:e.question.marks,difficulty:e.question.difficulty,curriculum:e.question.curriculum,source:{bankId:e.bankId,bankVersion:e.bankVersion,releaseDate:e.releaseDate,category:e.category}}));
  const p=packet({activityId:'mixed-bank-practice',questions:items.map(q=>({id:q.questionId,question:q.questionText,answer:q.correctAnswer,options:q.options,marks:q.marks,curriculum:q.curriculum}))},620);
  p.schemaVersion='2.0';p.session.kind='mixed-bank-practice';p.activity.activityVersion='2.0';
  p.selection={snapshotId:'engine-620',publicationId:'synthetic-pub-1',scheduleRevision:selected.scheduleRevision,asOf,scope:selected.scope,difficulty:selected.difficulty,requested:selected.requested,weights:R.defaults,actual:selected.actual};
  p.responses.forEach((q,i)=>{q.source=items[i].source;q.difficulty=items[i].difficulty});
  const snap={schema:1,sessionId:p.session.id,group,studentCode:p.student.studentId,selection:p.selection,items};
  const r=mockReceiver('staging');register(r,snap);assert.equal(r.enqueue(p).saved,true);
  assert.equal(r.process().processed,1);assert.equal(r.count('Mixed Question Responses'),20);
});

const previewURL='https://example.invalid/?preview=continuous';
test('student preview selects released mixed questions, produces a matching schema 2.0 packet, and never calls a receiver',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0],{previewURL});
  await c.begin();
  const snapshot=JSON.parse(c.run('JSON.stringify(mixedSnapshot)'));
  assert.equal(snapshot.items.length,20);
  assert.equal(new Set(snapshot.items.map(q=>q.source.bankId)).size,3);
  assert.equal(snapshot.selection.actual.personal,0);
  assert.equal(snapshot.selection.actual.current+snapshot.selection.actual.earlier+snapshot.selection.actual.previous,20);
  assert.ok(snapshot.items.every(q=>q.curriculum.every(t=>t.id!=='year7-cells-revision-classification')));
  assert.equal(c.get('studentClass').readOnly,true);
  await c.finish();
  assert.equal(c.sent.length,0);assert.ok(c.requested.every(url=>url.startsWith('activities/')));
  assert.equal(c.run('submissionConfirmed'),true);
  assert.equal(c.get('submissionStatusTitle').textContent,'Preview complete');
  assert.equal(c.get('mixedAllocation').children.length,4);
  const p=JSON.parse(c.run('JSON.stringify(finalResultPacket)'));
  assert.equal(p.schemaVersion,'2.0');assert.equal(p.revision,undefined);assert.equal(p.session.id,snapshot.sessionId);
  assert.equal(c.browser.size,0);
  // Explicit test-only owner provisioning validates the exact real player packet;
  // the browser does not know or call the provisioner.
  register(r,snapshot);assert.equal(r.enqueue(p).saved,true);assert.equal(r.process().processed,1);
  assert.equal(r.count('Mixed Question Responses'),20);assert.equal(r.count('Submissions'),0);
  await c.run('submitResultPacket(finalResultPacket)');assert.equal(c.sent.length,0);
});
test('preview scope filters and same-tab recovery preserve the exact session and selected order',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0],{previewURL,scope:'week',mixedCount:'10'});
  await c.begin();const original=c.run('JSON.stringify(mixedSnapshot)');
  assert.ok(c.run('activityQuestions.every(q=>q.source.bankId==="year7-cells-revision")'));
  c.run('selectedAnswer=activityQuestions[0].answer;submitAnswer();nextQuestion()');
  const resumed=clientHarness(r,activities[0],{previewURL,stored:c.tab,local:c.browser});await resumed.settle();
  assert.equal(resumed.run('JSON.stringify(mixedSnapshot)'),original);assert.equal(resumed.run('currentQuestionIndex'),1);
  for(let i=1;i<10;i++)resumed.run('selectedAnswer=activityQuestions[currentQuestionIndex].answer;submitAnswer();nextQuestion()');
  await resumed.settle();assert.equal(resumed.get('resultPercentage').textContent,'100%');
  assert.equal(resumed.sent.length,0);assert.equal(resumed.requested.length,0);
  const done=clientHarness(r,activities[0],{previewURL,stored:c.tab,local:c.browser});await done.settle();
  assert.equal(done.get('submissionStatusTitle').textContent,'Preview complete');
  done.run('tryAgain()');assert.equal(done.run('mixedSnapshot'),null);assert.equal(done.get('studentClass').value,'TEST');
  done.get('studentId').value='00012';done.get('mixedScope').value='term';done.get('mixedDifficulty').value='any';done.get('mixedCount').value='10';
  await done.run('startActivity()');assert.notEqual(done.run('JSON.stringify(mixedSnapshot)'),original);
  assert.ok(done.run('activityQuestions.every(q=>q.source.category!=="previous")'));
});
test('preview rejects a real-looking code and mixed homework links before selecting questions',async()=>{
  const r=mockReceiver('staging'),c=clientHarness(r,activities[0],{previewURL,studentCode:'12345'});
  await c.begin();assert.equal(c.run('mixedSnapshot'),null);assert.match(c.get('entryError').textContent,/fictional TEST/);
  const link=clientHarness(r,activities[0],{previewURL:previewURL+'&activity=year7-cells-revision&mode=homework&class=TEST'});
  await link.begin();assert.equal(link.run('mixedSnapshot'),null);assert.equal(link.sent.length,0);assert.equal(link.get('activityTitle').textContent,'Activity unavailable');
});

// Pass actual receiver-written sheets through the private read-only service.
// No real Google API is contacted; the mock implements the exact projected reads.
function stagedTeacher(receiver){
  const headers=receiver.sheets;
  const reads=[];
  const ctx=vm.createContext({
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>({SB3K_TEACHER_EMAIL:'owner@example.test',SB3K_REPORTING_SPREADSHEET_ID:'synthetic-sheet',SB3K_REPORTING_ENVIRONMENT:'staging'})[k]})},
    Session:{getActiveUser:()=>({getEmail:()=>'owner@example.test'}),getEffectiveUser:()=>({getEmail:()=>'owner@example.test'})},
    Sheets:{Spreadsheets:{get:id=>{assert.equal(id,'synthetic-sheet');return {properties:{title:'SB3K STAGING — synthetic only',timeZone:'Australia/Sydney'},sheets:[...headers].map(([title,s])=>({properties:{title,gridProperties:{rowCount:s.getMaxRows(),columnCount:s.getMaxColumns()}}}))}},Values:{get:(id,range)=>{
      assert.equal(id,'synthetic-sheet');const [,title,col]=range.match(/^'([^']+)'!A1:([A-Z]+)\d+$/);
      const w=[...col].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0);reads.push([title,w]);
      return {values:headers.get(title).rows.map(row=>row.slice(0,w).map(v=>v instanceof Date?v.toISOString():v??''))};
    }}}}
  });
  vm.runInContext(readFileSync('teacher/apps-script/Code.gs','utf8'),ctx);
  return {read:()=>JSON.parse(vm.runInContext('JSON.stringify(getDashboardData())',ctx)),reads};
}
test('private teacher projection joins actual mixed and legacy receiver rows without reading snapshots or payloads',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture(811);
  register(r,snapshot);assert.equal(r.post(p).saved,true);
  const legacy=packet(activities[0],812);assert.equal(r.post(legacy).saved,true);
  const t=stagedTeacher(r),out=t.read();
  assert.equal(out.meta.completed,2);assert.equal(out.meta.mixedCompleted,1);assert.equal(out.meta.rejected,0);
  assert.equal(out.responses.length,3+legacy.responses.length);
  assert.ok(t.reads.every(([name,width])=>name!=='Mixed Attempt Snapshots'&&(name!=='Submission Queue'||width===4)));
  assert.ok(!JSON.stringify(out).includes('Packet Digest'));assert.ok(out.submissions.every(s=>s['Student Name']===''));
  const A=require('../teacher/analytics.js'),v=A.select(A.completed(out),{attempts:'all'});
  assert.equal(v.effort,3+legacy.responses.length);assert.equal(v.students[0].effort,v.effort);
  assert.equal(v.retrieval.known,3);assert.equal(v.retrieval.unknown,legacy.responses.length);
  assert.equal(v.questions.filter(q=>q.id==='q1'&&q.activity.includes('mixed retrieval')).length,3);
  assert.deepEqual(v.retrieval.categories.map(c=>c.n),[1,1,1,0]);
  assert.equal(v.retrieval.categories[3].percent,null);
  assert.equal(v.retrieval.categories.reduce((n,c)=>n+c.earned,0),p.result.score);
  const mixedOnly=A.select(A.completed(out),{attempts:'all',scope:'continuous'});assert.equal(mixedOnly.attemptCount,1);assert.equal(mixedOnly.effort,3);
  const oldOnly=A.select(A.completed(out),{attempts:'all',scope:'legacy'});assert.equal(oldOnly.attemptCount,1);assert.equal(oldOnly.retrieval.known,0);
});
test('private projection accepts mixed-only workbook and excludes incomplete queue records',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture(813);register(r,snapshot);assert.equal(r.enqueue(p).saved,true);
  // Initialise one verified receipt before reporting another still-pending attempt.
  assert.equal(r.process().processed,1);const next=mixedFixture(814);register(r,next.snapshot);assert.equal(r.enqueue(next.p).saved,true);
  const out=stagedTeacher(r).read();assert.equal(out.meta.completed,1);assert.equal(out.meta.pending,1);assert.equal(out.meta.mixedCompleted,1);
});
for(const [label,sheet,field,value] of [
 ['wrong category','Mixed Question Responses','Allocation Category','personal'],
 ['forged release date','Mixed Question Responses','Release Date','2027-05-01'],
 ['wrong snapshot','Mixed Question Responses','Snapshot ID','forged'],
 ['changed question key','Mixed Question Responses','Source Question ID','q99'],
 ['invalid schema','Mixed Submissions','Packet Schema','1.1'],
 ['inconsistent score','Mixed Curriculum Results','Marks Awarded',99],
 ['invalid weights','Mixed Submissions','Requested Weights','{}'],
 ['numeric bank version','Mixed Question Responses','Source Bank Version',1.3],
 ['unsupported timed field','Mixed Question Responses','Timed Out?','Yes']
])test('private projector excludes mixed '+label+' but retains legacy session',()=>{
  const r=mockReceiver('staging'),{p,snapshot}=mixedFixture(815);register(r,snapshot);r.post(p);r.post(packet(activities[0],816));
  const tab=r.sheets.get(sheet);tab.rows[1][tab.rows[0].indexOf(field)]=value;
  const out=stagedTeacher(r).read();assert.equal(out.meta.completed,1);assert.equal(out.meta.mixedCompleted,0);assert.equal(out.meta.rejected,1);
});
test('projection rejects cross-family session conflicts and duplicate snapshots',()=>{
  const r=mockReceiver('staging'),a=mixedFixture(817),b=mixedFixture(818);
  register(r,a.snapshot);register(r,b.snapshot);r.post(a.p);r.post(b.p);r.post(packet(activities[0],819));
  const tab=r.sheets.get('Mixed Submissions');tab.rows[2][tab.rows[0].indexOf('Snapshot ID')]=tab.rows[1][tab.rows[0].indexOf('Snapshot ID')];
  assert.equal(stagedTeacher(r).read().meta.mixedCompleted,0);
  const legacy=r.sheets.get('Submissions');legacy.rows[1][legacy.rows[0].indexOf('Session ID')]=a.p.session.id;
  assert.equal(stagedTeacher(r).read().meta.completed,0);
});
test('mixed latest context preserves different scopes and effort counts every completed attempt only once',()=>{
  const r=mockReceiver('staging');
  for(const [i,scope] of [[820,'continuous'],[821,'continuous'],[822,'term']]){
    const f=mixedFixture(i);f.p.selection.scope=f.snapshot.selection.scope=scope;
    register(r,f.snapshot);r.post(f.p);
    // Distinguish receipt times to exercise ordered progress.
    const s=r.sheets.get('Mixed Submissions');s.rows.at(-1)[s.rows[0].indexOf('Received Timestamp')]=new Date(Date.UTC(2026,11,i-810)).toISOString();
  }
  const A=require('../teacher/analytics.js'),v=A.select(A.completed(stagedTeacher(r).read()),{attempts:'latest'});
  assert.equal(v.attemptCount,2);assert.equal(v.effort,9);assert.equal(v.students[0].effort,9);assert.equal(v.retrieval.known,6);
  assert.ok(v.progress.pairCount>0);assert.ok(v.progress.groups.every(g=>g.context==='different'));
});
test('dashboard renders mixed category marks, effort, scope filter and source-aware student detail',()=>{
  const r=mockReceiver('staging'),f=mixedFixture(825);register(r,f.snapshot);r.post(f.p);r.post(packet(activities[0],826));
  const data=stagedTeacher(r).read(),els=new Map();
  function el(id){if(!els.has(id))els.set(id,{id,value:id==='attempts'?'all':'',innerHTML:'',textContent:'',events:{},replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';},addEventListener(k,v){this.events[k]=v;},showModal(){this.open=true;},close(){this.open=false;}});return els.get(id);}
  const ctx=vm.createContext({document:{getElementById:el},Option:function(text,value){this.text=text;this.value=value;},makeDemoData:()=>data,Intl,Date});
  for(const name of ['analytics.js','dashboard.js'])vm.runInContext(readFileSync('teacher/'+name,'utf8'),ctx);
  assert.match(el('retrieval').innerHTML,/Older learning/);assert.match(el('retrieval').innerHTML,/3<\/b> questions with verified/);
  assert.match(el('metrics').innerHTML,/Questions practised/);
  el('students').events.click({target:{closest:()=>({dataset:{student:'0'}})}});
  assert.match(el('detailBody').innerHTML,/Participation and retrieval/);assert.match(el('detailBody').innerHTML,/year7-cells-revision/);
  el('activity').value='';el('retrievalScope').value='legacy';el('retrievalScope').events.change();
  assert.match(el('retrieval').innerHTML,/No verified mixed-bank/);
  el('retrievalScope').value='continuous';el('retrievalScope').events.change();
  assert.match(el('retrieval').innerHTML,/0 without release context/);
});

function laggedMixed(r,index,receipt,{delay=30000,length=90000,scope='continuous',badDuration=false,missing=false,receiptMismatch=false}={}){
  const f=mixedFixture(index),ms=Date.parse(receipt),completed=ms-delay,start=completed-length;
  f.p.selection.scope=f.snapshot.selection.scope=scope;
  if(!missing)Object.assign(f.p.session,{startedAt:new Date(start).toISOString(),completedAt:new Date(completed).toISOString(),durationSeconds:Math.round(length/1000)+(badDuration?1:0)});
  register(r,f.snapshot);assert.equal(r.enqueue(f.p).saved,true);
  const queue=r.sheets.get('Submission Queue');queue.rows.at(-1)[3]=receipt;
  assert.equal(r.process().processed,1);
  if(receiptMismatch){const s=r.sheets.get('Mixed Submissions');s.rows.at(-1)[s.rows[0].indexOf('Received Timestamp')]=new Date(ms+1000).toISOString();}
  return f.p;
}
test('receiver report clock validates bounded receipt proxy, strips raw times and produces all five lag bands',()=>{
  const r=mockReceiver('staging'),dates=['2027-02-01T00:00:00.000Z','2027-02-01T01:00:00.000Z','2027-02-08T00:00:00.000Z','2027-02-22T00:00:00.000Z','2027-04-01T00:00:00.000Z','2027-07-20T00:00:00.000Z'];
  dates.forEach((d,i)=>laggedMixed(r,900+i,d,{scope:i===0?'week':'continuous'}));
  const stage=stagedTeacher(r),out=stage.read();assert.equal(out.meta.completed,6);assert.ok(out.submissions.every(s=>s['Lag Clock']==='receipt-proxy'&&s['Lag Receipt']&&s['Lag Start']));
  assert.ok(stage.reads.every(([name,width])=>name!=='Mixed Attempt Snapshots'&&(name!=='Submission Queue'||width===4)));
  assert.ok(out.submissions.every(s=>!('Session Started' in s)&&!('Session Completed' in s)&&!('Duration (Seconds)' in s)));
  const A=require('../teacher/analytics.js'),model=A.completed(out),all=A.select(model,{attempts:'latest',scope:'continuous'});
  assert.ok(all.lag.bands.every(b=>b.n>0));assert.equal(all.lag.knownQuestions,15);
  assert.equal(all.lag.bands[0].attempts,1); assert.equal(all.lag.bands.reduce((n,b)=>n+b.attempts,0),5);
  // Earlier week is outside the active scope but still a valid prior observation.
  assert.equal(all.lag.first,0);assert.equal(all.lag.unknown,0);assert.ok(all.lag.bands.every(b=>b.sameDifficulty.n===b.n&&b.seen.n===b.n));
  assert.equal(all.students[0].lag.knownQuestions,15);
});
for(const [label,opts,status] of [
 ['late',{delay:360000},'delayed-receipt'],['invalid duration',{badDuration:true},'invalid-chronology'],
 ['missing',{missing:true},'missing-client-time'],['mismatch',{receiptMismatch:true},'receipt-unverified'],
 ['future completion',{delay:-1},'invalid-chronology'],['overlong',{length:5*3600000},'invalid-chronology']
])test('uncertain '+label+' clock prevents invented chronology without excluding ordinary marks',()=>{
  const r=mockReceiver('staging');laggedMixed(r,920,'2027-02-01T00:00:00.000Z');laggedMixed(r,921,'2027-02-10T00:00:00.000Z',opts);laggedMixed(r,922,'2027-02-20T00:00:00.000Z');
  const out=stagedTeacher(r).read();assert.equal(out.meta.completed,3);assert.equal(out.submissions[1]['Lag Clock'],status);
  assert.equal(out.submissions[1]['Lag Receipt'],undefined);
  const A=require('../teacher/analytics.js'),v=A.select(A.completed(out),{attempts:'all'});
  assert.equal(v.lag.known,0);assert.ok(v.lag.uncertainClock>0);assert.equal(v.lag.totalFacts,v.lag.uncertainClock);assert.equal(v.effort,9);
});
test('teacher interface shows reliable gap bands and student concept source drill-down',()=>{
  const r=mockReceiver('staging');laggedMixed(r,930,'2027-02-01T00:00:00.000Z');laggedMixed(r,931,'2027-02-15T00:00:00.000Z');
  const data=stagedTeacher(r).read(),els=new Map();
  function el(id){if(!els.has(id))els.set(id,{id,value:id==='attempts'?'latest':'',innerHTML:'',textContent:'',events:{},replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';},addEventListener(k,v){this.events[k]=v;},showModal(){this.open=true;},close(){this.open=false;}});return els.get(id);}
  const ctx=vm.createContext({document:{getElementById:el},Option:function(text,value){this.text=text;this.value=value;},makeDemoData:()=>data,Intl,Date});
  for(const name of ['analytics.js','dashboard.js'])vm.runInContext(readFileSync('teacher/'+name,'utf8'),ctx);
  assert.match(el('delayedRetrieval').innerHTML,/8–30 days/);assert.match(el('delayedRetrieval').innerHTML,/3 distinct questions/);
  assert.match(el('delayedRetrieval').innerHTML,/limited evidence/);
  el('students').events.click({target:{closest:()=>({dataset:{student:'0'}})}});
  assert.match(el('detailBody').innerHTML,/Delayed retrieval evidence/);assert.match(el('detailBody').innerHTML,/Concept and source-bank breakdown/);
  assert.match(el('detailBody').innerHTML,/year7-universe-revision/);
});

test('verified receiver rows import across dated fictional class enrolments and feed a bounded longitudinal profile',t=>{
 const {fixture}=require('../teacher/cohort/fixtures.cjs'),{importMixedReports}=require('../teacher/cohort/report-adapter.cjs'),{createDashboardService}=require('../teacher/cohort/dashboard-service.cjs');
 const f=fixture({count:2}),store=f.store(),r=mockReceiver('staging');
 for(const [i,d] of ['2027-02-01','2027-08-01','2028-02-01'].entries())laggedMixed(r,970+i,d+'T00:00:00.000Z');
 const raw={};
 for(const [key,name] of Object.entries({submissions:'Submissions',curriculum:'Curriculum Results',responses:'Question Responses',receipts:'Submission Receipts',queue:'Submission Queue',mixedSubmissions:'Mixed Submissions',mixedCurriculum:'Mixed Curriculum Results',mixedResponses:'Mixed Question Responses'})){
  const sheet=r.sheets.get(name);raw[key]=sheet?sheet.rows.slice(1).map(row=>Object.fromEntries(sheet.rows[0].map((h,i)=>[h,row[i] instanceof Date?row[i].toISOString():row[i]??'']))):[];
 }
 const mappings=f.roster.enrolments.filter(e=>e.code==='90000').map(e=>({...e,sourceClass:'TEST',sourceCode:'00012'}));
 const first=importMixedReports(raw,store,mappings);assert.equal(first.accepted,3,JSON.stringify(first));assert.equal(first.retries,0);
 assert.equal(importMixedReports(raw,store,mappings).retries,3);
 const tampered=structuredClone(raw);tampered.mixedResponses[0]['Marks Awarded']=999;
 assert.equal(importMixedReports(tampered,f.store(),mappings).sourceRejected,1);
 const badDigest=structuredClone(raw);badDigest.receipts[0]['Packet Digest']='f'.repeat(64);badDigest.queue[0]['Packet Digest']='f'.repeat(64);
 assert.equal(importMixedReports(badDigest,store,mappings).excluded,1);
 assert.equal(importMixedReports(raw,f.store(),[]).excluded,3);
 for(const y of [2027,2028]){for(const p of store.yearPartitions(y))store.reconcile(p.id);store.commit(store.prepare(y));}
 const service=createDashboardService(store,{...store.scope,role:'synthetic-reader',years:store.years,classes:[...new Set(f.roster.enrolments.map(e=>e.classCode))]});
 const v=service.profile('90000',2028);assert.equal(v.cumulative.attempts,3);assert.equal(v.cumulative.questions,9);assert.equal(v.history[0].classes.length,2);
 assert.equal(v.history[1].questions,3);assert.ok(v.concepts.some(c=>c.lag.some(b=>b.questions>0)));
 assert.doesNotMatch(JSON.stringify(v),/Packet Digest|sourceReceiptDigest|Session ID|Question Text|00012|SYNTH-R-/);
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{SqliteCohortStore}=require('../teacher/cohort/sqlite-store.cjs');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sb3k-receiver-persist-')),file=path.join(dir,'cohort.sqlite');
 const durable=SqliteCohortStore.create(file,f.roster,f.partitions);
 try{
  assert.equal(importMixedReports(raw,durable,mappings).accepted,3);
  assert.equal(importMixedReports(raw,durable,mappings).retries,3);
  for(const y of [2027,2028]){for(const p of durable.yearPartitions(y))durable.reconcile(p.id);durable.commit(durable.prepare(y));}
 }finally{durable.close();}
 const reader=new SqliteCohortStore(file,{readOnly:true});
 try{
  const persisted=createDashboardService(reader,{...reader.scope,role:'synthetic-reader',years:reader.years,classes:[...new Set(f.roster.enrolments.map(e=>e.classCode))]}).profile('90000',2028);
  assert.deepEqual(persisted,v);
 }finally{reader.close();fs.rmSync(dir,{recursive:true,force:true});}
});
