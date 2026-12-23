const {test}=require('node:test'),assert=require('node:assert/strict');
const P=require('../teacher/scheduler/student-preview.js');
const banks=P.sources.map(s=>require('../activities/'+s.id+'.json'));
const choose=(scope,difficulty='any')=>P.select(banks,{scope,difficulty,count:20},()=>0.5);
test('fictional publication has pinned versions, explicit hold and no real identities',()=>{
  const p=P.plan(banks);
  assert.equal(p.groups[0].code,'TEST');
  assert.equal(p.groups[0].releases.find(r=>r.topicId==='year7-cells-revision-classification').status,'held');
  const stale=structuredClone(banks);stale[0].version='9.9';assert.throws(()=>P.plan(stale),/different question-bank version/);
  assert.throws(()=>P.snapshot(choose('continuous'),'SB3K-20261223-A','12345'),/identity/);
});
test('all scope choices use only released MCQs and preserve source bank and date',()=>{
  const expected={week:['year7-cells-revision'],fortnight:['year7-cells-revision','year7-forces-revision'],term:['year7-cells-revision','year7-forces-revision'],year:null,all:null,continuous:null};
  for(const [scope,ids] of Object.entries(expected)){
    const out=choose(scope);
    assert.equal(out.questions.length,20);
    if(ids)assert.deepEqual([...new Set(out.questions.map(q=>q.bankId))].sort(),ids);
    assert.ok(out.questions.every(q=>q.question.type==='mcq'&&q.releaseDate<=P.asOf&&!q.topicIds.includes('year7-cells-revision-classification')));
    assert.equal(new Set(out.questions.map(q=>q.key)).size,20);
  }
  const hard=choose('continuous','hard');assert.ok(hard.questions.every(q=>q.question.difficulty==='hard'));
  assert.throws(()=>choose('unreleased'),/valid scope/);
});
test('preview snapshot and player preserve order, source versions and item answer keys',()=>{
  const chosen=choose('continuous'),snapshot=P.snapshot(chosen,'SB3K-20261223-ABC','00000'),activity=P.activity(chosen,banks);
  assert.equal(snapshot.selection.publicationId,P.publicationId);assert.equal(activity.settings.fixedQuestionSet,true);
  for(let i=0;i<20;i++){
    const q=activity.questions[i],s=snapshot.items[i];
    assert.equal(q.id,s.questionId);assert.deepEqual(q.source,s.source);assert.equal(q.answer,s.correctAnswer);
  }
  activity.questions[0].question='changed';assert.notEqual(snapshot.items[0].questionText,'changed');
});
