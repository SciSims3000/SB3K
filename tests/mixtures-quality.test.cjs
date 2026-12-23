const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const bank=JSON.parse(fs.readFileSync('activities/year7-mixtures-revision.json'));
const questions=bank.questions;
const stem=q=>q.question.toLowerCase().replace(/\b\d+(?:\.\d+)?\b/g,'#');
test('mixtures pilot retains question count, has >=70% distinct normalised stems and balanced stored answer positions',()=>{
 assert.equal(bank.version,'1.3');assert.equal(questions.length,140);
 assert.equal(new Set(questions.map(q=>q.id)).size,140);
 assert.ok(new Set(questions.map(stem)).size>=98);
 const pos=[0,0,0,0],levels={easy:0,standard:0,hard:0};
 for(const q of questions){assert.equal(q.options.length,4);assert.equal(new Set(q.options).size,4);
 const i=q.options.indexOf(q.answer);assert.ok(i>=0);pos[i]++;levels[q.difficulty]++;assert.ok(q.feedback.length>25)}
 assert.deepEqual(pos,[35,35,35,35]);assert.deepEqual(levels,{easy:46,standard:48,hard:46});
});
test('49 new question ids replace retired legacy ids without changing the 20 latest expansion entries',()=>{
 const retired=[13,14,15,16,17,18,19,20,29,30,31,32,33,34,35,36,53,54,55,56,57,58,59,60,69,70,71,72,73,74,41,42,81,82,93,94,95,96,97,98,99,100,109,110,111,112,113,114,115];
 const ids=new Set(questions.map(q=>q.id));
 for(const i of retired)assert.ok(!ids.has('q'+i));
 for(let i=141;i<=189;i++)assert.ok(ids.has('q'+i));
 for(let i=121;i<=140;i++)assert.equal(questions[i-1].id,'q'+i);
 assert.equal(questions.filter(q=>Number(q.id.slice(1))>140).length,49);
});
test('new mixtures reasoning and numerical answers round-trip through teacher generation',()=>{
 const html=fs.readFileSync('teacher/builder/index.html','utf8');
 const B=vm.runInNewContext(html.split('<script id="builder-model">')[1].split('</script>')[0]+';Builder');
 const parsed=B.parse(JSON.stringify(bank)); assert.equal(parsed.questions.length,140);
 const {activity}=B.generateQuiz(parsed,{id:'mixtures-quality-check',title:'Mixtures quality check',count:20,difficulty:'hard',strategy:'coverage',tags:['SCI-7.4.1','SCI-7.4.3','SCI-7.4.4'],requireAllTags:true},()=>0.43);
 assert.equal(activity.questions.length,20);assert.ok(activity.questions.every(q=>q.difficulty==='hard'));
 assert.equal(new Set(activity.questions.map(q=>q.id)).size,20);
});
