const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const bank=JSON.parse(fs.readFileSync('activities/year7-cells-revision.json'));
const questions=bank.questions;
const stem=q=>q.question.toLowerCase().replace(/\b\d+(?:\.\d+)?\b/g,'#');
test('cells revision preserves bank count, improves diversity beyond 70%, and balances stored positions',()=>{
 assert.equal(bank.version,'1.3');assert.equal(questions.length,130);
 assert.equal(new Set(questions.map(q=>q.id)).size,130);
 assert.ok(new Set(questions.map(stem)).size>=103);
 const pos=[0,0,0,0],levels={easy:0,standard:0,hard:0};
 for(const q of questions){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);
 const i=q.options.indexOf(q.answer);assert.ok(i>=0);pos[i]++;levels[q.difficulty]++;assert.ok(q.feedback.length>25)}
 assert.deepEqual(pos,[33,32,33,32]);assert.deepEqual(levels,{easy:43,standard:44,hard:43});
});
test('47 replacements have fresh IDs, and all ten contextual expansion items remain',()=>{
 const retired=[20,21,22,23,24,29,30,31,32,33,34,35,36,60,61,62,63,64,69,70,71,72,73,74,75,76,81,82,83,84,89,90,91,92,100,101,102,103,104,109,110,111,112,113,114,115,116];
 const ids=new Set(questions.map(q=>q.id));
 for(const i of retired)assert.ok(!ids.has('q'+i));
 for(let i=131;i<=177;i++)assert.ok(ids.has('q'+i));
 for(let i=121;i<=130;i++)assert.equal(questions[i-1].id,'q'+i);
 assert.equal(questions.filter(q=>Number(q.id.slice(1))>130).length,47);
});
test('teacher generation can combine hard cell and classification questions',()=>{
 const html=fs.readFileSync('teacher/builder/index.html','utf8');
 const B=vm.runInNewContext(html.split('<script id="builder-model">')[1].split('</script>')[0]+';Builder');
 const parsed=B.parse(JSON.stringify(bank));assert.equal(parsed.questions.length,130);
 const {activity,report}=B.generateQuiz(parsed,{id:'cells-quality-check',title:'Cells quality check',count:12,difficulty:'hard',strategy:'coverage',tags:['SCI-7.3.1','SCI-7.3.2','SCI-7.3.3'],requireAllTags:true},()=>0.43);
 assert.equal(activity.questions.length,12);assert.ok(activity.questions.every(q=>q.difficulty==='hard'));
 assert.equal(new Set(activity.questions.map(q=>q.id)).size,12);assert.ok(report.tags.every(t=>t.selected>0));
});
