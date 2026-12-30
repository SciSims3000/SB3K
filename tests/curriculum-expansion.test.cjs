const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const manifest=JSON.parse(fs.readFileSync('activities/manifest.json'));
const banks=manifest.activities.map(e=>JSON.parse(fs.readFileSync(e.path)));
const html=fs.readFileSync('teacher/builder/index.html','utf8');
const B=vm.runInNewContext(html.split('<script id="builder-model">')[1].split('</script>')[0]+';Builder');
const areas=[['year7-forces-revision','SCI-7.2.2',121],['year7-forces-revision','SCI-7.2.3',131],['year7-cells-revision','SCI-7.3.3',121],['year7-mixtures-revision','SCI-7.4.2',121],['year7-mixtures-revision','SCI-7.4.5',131]];
test('all 17 framework codes represented; each new area has ten distinct graded questions and balanced positions',()=>{
 const questions=banks.flatMap(b=>b.questions),codes=new Set(questions.flatMap(q=>q.curriculum.map(t=>t.id)).filter(t=>/^SCI-7\.[1-4]\.\d$/.test(t)));
 assert.equal(questions.length,556);
 assert.deepEqual([...codes].sort(),[5,4,3,5].flatMap((n,i)=>Array.from({length:n},(_,j)=>'SCI-7.'+(i+1)+'.'+(j+1))).sort());
 const all=[],positions=[0,0,0,0];
 for(const [bank,tag,start] of areas){
  const a=banks.find(b=>b.activityId===bank),q=a.questions.slice(start-1,start+9);
  assert.equal(q.length,10);assert.equal(new Set(q.map(x=>x.question)).size,10);
  assert.equal(q.filter(x=>x.difficulty==='easy').length,3);
  assert.equal(q.filter(x=>x.difficulty==='standard').length,4);
  assert.equal(q.filter(x=>x.difficulty==='hard').length,3);
  for(const x of q){assert.equal(x.curriculum[0].id,tag);assert.equal(x.type,'mcq');assert.equal(x.marks,1);assert.equal(new Set(x.options).size,4);assert.ok(x.feedback.length>25);positions[x.options.indexOf(x.answer)]++;all.push(x.question)}
 }
 assert.equal(new Set(all).size,50);
 assert.deepEqual(positions,[13,12,13,12]);
});
test('teacher can generate an exact ten-question quiz for each new framework area',()=>{
 for(const [bank,tag] of areas){
  const a=banks.find(b=>b.activityId===bank);
  const {activity}=B.generateQuiz(a,{id:'topic-revision',title:'Topic revision',count:10,difficulty:'any',strategy:'coverage',tags:[tag],requireAllTags:true},()=>0.45);
  assert.equal(activity.questions.length,10);
  assert.ok(activity.questions.every(q=>q.curriculum.some(t=>t.id===tag)));
 }
});
