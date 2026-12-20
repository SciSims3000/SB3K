// Run from the repository root: node --test tests/receiver.test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = readFileSync('apps-script/Code.gs','utf8');
const manifest = JSON.parse(readFileSync('activities/manifest.json','utf8'));
const activities = manifest.activities.map(a=>JSON.parse(readFileSync(a.path,'utf8')));
function mockReceiver(){
  const sheets = new Map();
  const state = {locked:false, failSheet:null, failLock:false};
  class Sheet {
    constructor(name){this.name=name;this.rows=[];this.maxRows=1000}
    getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length))}
    getLastRow(){return this.rows.length}
    getMaxRows(){return this.maxRows}
    insertRowsAfter(_,n){this.maxRows+=n}
    setFrozenRows(){}
    getRange(row,col,height=1,width=1){
      const sheet=this;
      return {
        getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>sheet.rows[row+i-1]?.[col+j-1]??'')),
        getValue:()=>sheet.rows[row-1]?.[col-1]??'',
        setValues(values){
          if(state.failSheet===sheet.name && row>1){state.failSheet=null;throw Error('injected write failure')}
          values.forEach((line,i)=>line.forEach((v,j)=>{(sheet.rows[row+i-1]??=[])[col+j-1]=v}));return this
        },
        setFontWeight(){return this},
        createTextFinder(value){return {matchEntireCell(){return this},matchCase(){return this},findAll(){return Array.from({length:height},(_,i)=>row+i).filter(r=>sheet.rows[r-1]?.[col-1]===value).map(r=>({getRow:()=>r}))}}}
      }
    }
  }
  const ss={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s}};
  const context=vm.createContext({
    console:{error(){},warn(){}},
    SpreadsheetApp:{getActiveSpreadsheet:()=>ss,flush(){}},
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
