const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const universe=JSON.parse(fs.readFileSync('activities/year7-universe-revision.json'));
const forces=JSON.parse(fs.readFileSync('activities/year7-forces-revision.json'));
const stem=q=>q.question.toLowerCase().replace(/\b\d+(?:\.\d+)?\b/g,'#');
test('all four revision banks meet the initial 70% diversity target',()=>{
 for(const bank of [universe,forces,...['cells','mixtures'].map(n=>JSON.parse(fs.readFileSync('activities/year7-'+n+'-revision.json')))]){
  assert.ok(new Set(bank.questions.map(stem)).size/bank.questions.length>=.7,bank.activityId);
 }
});
test('universe and forces retain counts and difficulty, with new IDs and balanced answer positions',()=>{
 for(const [a,version,total,minimum,first,last,retired,expected] of [
 [universe,'1.2',120,89,121,156,[[55,66],[77,88],[103,114]],{easy:40,standard:40,hard:40}],
 [forces,'1.4',140,104,141,170,[[57,66],[79,88],[103,112]],{easy:46,standard:48,hard:46}]
 ]){
  assert.equal(a.version,version);assert.equal(a.questions.length,total);assert.equal(new Set(a.questions.map(stem)).size,minimum);
  const ids=new Set(a.questions.map(q=>q.id));assert.equal(ids.size,total);
  for(const [start,end] of retired)for(let i=start;i<=end;i++)assert.ok(!ids.has('q'+i));
  for(let i=first;i<=last;i++)assert.ok(ids.has('q'+i));
  const positions=[0,0,0,0],levels={easy:0,standard:0,hard:0};
  for(const q of a.questions){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);const i=q.options.indexOf(q.answer);assert.ok(i>=0);positions[i]++;levels[q.difficulty]++;assert.ok(q.feedback.trim().length>0);if(Number(q.id.slice(1))>=first)assert.ok(q.feedback.length>25)}
  assert.deepEqual(positions,Array(4).fill(total/4));assert.deepEqual(levels,expected);
 }
});
test('targeted revision supports every original 7.1 and 7.2 framework area',()=>{
 const html=fs.readFileSync('teacher/builder/index.html','utf8');
 const B=vm.runInNewContext(html.split('<script id="builder-model">')[1].split('</script>')[0]+';Builder');
 for(const [bank,prefix,areas] of [[universe,'SCI-7.1.',5],[forces,'SCI-7.2.',4]]){
  const tags=Array.from({length:areas},(_,i)=>prefix+(i+1));
  const {activity,report}=B.generateQuiz(bank,{id:'all-areas-revision',title:'All areas revision',count:20,difficulty:'any',strategy:'coverage',tags,requireAllTags:true},()=>0.43);
  assert.equal(activity.questions.length,20);assert.ok(report.tags.every(t=>t.selected>0));
 }
});
