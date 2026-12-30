const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const S=require('../teacher/scheduler/scheduler.js'),R=require('../teacher/scheduler/retrieval.js');
const weeks=[
 {year:2027,term:1,week:1,start:'2027-02-01',end:'2027-02-05'},
 {year:2027,term:2,week:1,start:'2027-05-03',end:'2027-05-07'},
 {year:2027,term:2,week:2,start:'2027-05-10',end:'2027-05-14'}];
const bank=(id,topics,size=25)=>({activityId:id,version:'1',title:id,mode:'practice',yearLevel:'Year 7',questions:topics.flatMap(t=>Array.from({length:size},(_,i)=>({id:t+'!'+i,question:id+' '+t+' distinct stem '+String.fromCharCode(65+i),curriculum:[{id:t,name:t}],difficulty:i%2?'standard':'easy',answer:'Yes',options:['Yes','No']})))});
const old=bank('old',['a']),earlier=bank('earlier',['b']),current=bank('current',['c','held']),books=[old,earlier,current];
const release=(b,topicId,date,status='scheduled',continuous=true)=>({bankId:b.activityId,bankVersion:b.version,topicId,date,status,continuous});
const plan={schema:1,revision:7,groups:[{code:'TEST-A',yearLevel:'Year 7',weeks,releases:[
 release(old,'a','2027-02-01'),release(earlier,'b','2027-05-03'),release(current,'c','2027-05-10'),release(current,'held','2027-05-10','held')]}]};
const target={bankId:'old',bankVersion:'1',topicId:'a'};
const opts={group:'TEST-A',asOf:'2027-05-12',count:20,targets:[target]};
const run=(options={},p=plan,bs=books)=>R.select(p,bs,{...opts,...options},()=>0.5);
test('largest remainder allocation gives 10/5/3/2 and deterministic integer ties',()=>{
 assert.deepEqual(R.allocate(20,R.defaults),{current:10,earlier:5,previous:3,personal:2});
 assert.deepEqual(R.allocate(10,R.defaults),{current:5,earlier:3,previous:1,personal:1});
 assert.equal(R.weightsValid({current:50,earlier:25,previous:24,personal:0}),false);
 assert.throws(()=>R.allocate(20,{current:50,earlier:25,previous:15,personal:11}));
});
test('cross-bank continuous retrieval satisfies weighted quotas with personal overlap counted only once',()=>{
 const out=run();
 assert.deepEqual(out.actual,{current:10,earlier:5,previous:3,personal:2});
 assert.deepEqual(out.intended,out.actual);assert.equal(out.questions.length,20);
 assert.equal(new Set(out.questions.map(q=>q.key)).size,20);
 assert.equal(out.questions.filter(q=>q.bankId==='old').length,5);
 assert.ok(out.questions.every(q=>q.category!=='personal'||q.bankId==='old'));
 assert.equal(out.scheduleRevision,7);assert.equal(out.uniqueFamilies,20);
 assert.ok(out.questions.every(q=>!q.topicIds.includes('held')));
});
test('no personal evidence reallocates 10 percent using available age weights; no unreleased fallback',()=>{
 const out=run({targets:[]});
 assert.deepEqual(out.actual,{current:11,earlier:6,previous:3,personal:0});
 assert.equal(out.shortfall,0);
 const first=run({asOf:'2027-02-01',targets:[]});
 assert.deepEqual(first.actual,{current:20,earlier:0,previous:0,personal:0});
 assert.ok(first.questions.every(q=>q.bankId==='old'));
});
test('small pools reallocate shortfalls and explicitly report unavailable zero-weight categories',()=>{
 const small=bank('current',['c','held'],2),bs=[old,earlier,small];
 const out=run({},plan,bs);assert.equal(out.questions.length,20);assert.equal(out.actual.current,2);assert.equal(out.shortfall,0);
 const onlyCurrent=run({weights:{current:100,earlier:0,previous:0,personal:0}},plan,bs);
 assert.equal(onlyCurrent.questions.length,2);assert.equal(onlyCurrent.shortfall,18);
});
test('scopes are independent of difficulty, and no scope silently broadens when empty',()=>{
 const expected={week:['current'],fortnight:['current','earlier'],term:['current','earlier'],year:['current','earlier','old'],all:['current','earlier','old']};
 for(const [scope,ids] of Object.entries(expected)){
  const out=run({scope,count:'all',difficulty:'standard'});
  assert.deepEqual([...new Set(out.questions.map(q=>q.bankId))].sort(),ids.sort());
  assert.ok(out.questions.every(q=>q.question.difficulty==='standard'));
 }
 const out=run({scope:'topic',topic:target,count:'all'});assert.equal(out.questions.length,25);assert.ok(out.questions.every(q=>q.bankId==='old'));
 assert.throws(()=>run({scope:'topic',topic:{...target,bankVersion:'stale'}}),/valid bank version/);
 for(const scope of ['week','fortnight','term'])assert.equal(run({scope,asOf:'2027-04-05'}).questions.length,0);
 assert.equal(run({scope:'week',asOf:'2027-01-01'}).shortfall,20);
});
test('continuous opt-out affects only continuous scope; all eligible ignores weights',()=>{
 const p=structuredClone(plan);p.groups[0].releases[0].continuous=false;
 assert.equal(run({count:'all'},p).questions.length,50);
 assert.equal(run({scope:'all',count:'all'},p).questions.length,75);
 const all=run({count:'all',weights:{current:100,earlier:0,previous:0,personal:0}});
 assert.equal(all.questions.length,75);assert.equal(all.intended,null);
});
test('bank version and question ID compose globally distinct selection keys',()=>{
 const a=bank('a',['same'],4),b=bank('b',['same'],4),p={schema:1,revision:1,groups:[{code:'TEST-A',yearLevel:'Year 7',weeks,releases:[release(a,'same','2027-05-10'),release(b,'same','2027-05-10')]}]};
 const out=run({count:'all'},p,[a,b]);
 assert.equal(out.questions.length,8);assert.equal(new Set(out.questions.map(q=>q.key)).size,8);
 assert.equal(new Set(out.questions.map(q=>q.questionId)).size,4);
});
test('distinct numeric-normalised families preferred across banks before repeats',()=>{
 const a=bank('a',['a'],4),b=bank('b',['b'],4);
 a.questions[0].question='Find 15 N';a.questions[1].question='Find 50 N';b.questions[0].question='Find 25 N';
 const p={schema:1,revision:1,groups:[{code:'TEST-A',yearLevel:'Year 7',weeks,releases:[release(a,'a','2027-05-10'),release(b,'b','2027-05-10')]}]};
 const out=run({count:6,targets:[]},p,[a,b]);assert.equal(out.uniqueFamilies,6);
 const all=run({count:8,targets:[]},p,[a,b]);assert.equal(all.questions.length,8);assert.equal(all.uniqueFamilies,6);
});
test('selection snapshots preserve sources and actual class/date eligibility, reject incompatible schema and stale bank',()=>{
 const source=JSON.stringify(books),p=structuredClone(plan),before=JSON.stringify(p);
 const out=run({},p);assert.equal(JSON.stringify(p),before);assert.equal(JSON.stringify(books),source);
 const original=out.questions[0].question.question;out.questions[0].question.question='modified';assert.notEqual(books.flatMap(b=>b.questions).find(q=>q.question===original)?.question,'modified');
 p.groups[0].releases[0].bankVersion='stale';assert.throws(()=>run({},p),/stale bank version/);
 assert.throws(()=>run({}, {...plan,schema:99}),/Unsupported schedule/);
});
test('real revision banks work with teacher schedule and preserve the source activity/version context',()=>{
 const bs=JSON.parse(fs.readFileSync('activities/manifest.json','utf8')).activities.map(e=>JSON.parse(fs.readFileSync(e.path,'utf8')));
 const year7=bs.filter(b=>/revision$/.test(b.activityId));
 const p={schema:1,revision:1,groups:[{code:'TEST-A',yearLevel:'Year 7',weeks,releases:year7.flatMap((b,i)=>[...S.catalog([b]).get(b.activityId).topics.keys()].map(t=>release(b,t,weeks[Math.min(i,2)].start)))}]};
 const out=run({count:20,targets:[]},p,bs);
 assert.equal(out.questions.length,20);assert.ok(new Set(out.questions.map(q=>q.bankId)).size>=3);
 assert.ok(out.questions.every(q=>bs.some(b=>b.activityId===q.bankId&&b.version===q.bankVersion&&b.questions.some(item=>item.id===q.questionId))));
});
