const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../teacher/analytics.js');
function build(){
 const data={submissions:[],curriculum:[],responses:[],receipts:[],queue:[]};
 function add(id,receipt,items,{code='00012',className='TEST',bank='bank-a',version='1.0',scope='continuous',start,clock='receipt-proxy',legacy=false}={}){
  const received=new Date(receipt).toISOString(),common={'Session ID':id,'Activity ID':legacy?bank:'mixed-bank-practice','Activity Title':'Practice','Activity Version':legacy?version:'2.0',Mode:'practice','Timer Mode':'','Student ID':code,'Student Name':'',Class:className,'Received Timestamp':received,...(!legacy?{'Packet Schema':'2.0','Content Scope':scope,'Publication ID':'synthetic-1','Schedule Revision':1,'Revision Difficulty':'any','Requested Count':items.length,'Requested Weights':'{"current":50,"earlier":25,"previous":15,"personal":10}'}:{})};
  const totals=new Map();let score=0,total=0;
  for(const [i,q] of items.entries()){
   const tags=q.tags||['C'],earned=q.earned??1,available=q.available??1;
   score+=earned;total+=available;
   data.responses.push({...common,'Question Number':i+1,'Question ID':q.id,'Source Bank ID':bank,'Source Bank Version':version,'Source Question ID':q.id,'Question Text':q.text||q.id,'Correct?':earned===available?'Yes':'No','Selected Answer':q.timeout?'[Time expired]':'answer','Timed Out?':q.timeout?'Yes':'','Question Difficulty':q.difficulty||'standard','Marks Awarded':earned,'Marks Available':available,'Curriculum IDs':tags.join(', '),'Allocation Category':'previous'});
   for(const tag of tags){const c=totals.get(tag)||{...common,'Curriculum ID':tag,'Curriculum Name':'Concept '+tag,'Marks Awarded':0,'Marks Available':0};c['Marks Awarded']+=earned;c['Marks Available']+=available;totals.set(tag,c);}
  }
  data.curriculum.push(...totals.values());
  data.submissions.push({...common,Score:score,'Total Marks':total,'Questions Attempted':items.length,'Curriculum Outcomes':totals.size,'Submitted Successfully':'Yes','Lag Clock':clock,'Lag Start':new Date(start??Date.parse(received)-60000).toISOString(),'Lag Receipt':received});
  data.receipts.push({'Session ID':id});data.queue.push({'Session ID':id,State:'DONE'});
 }
 return {data,add};
}
test('same-attempt multiple questions share prior completed gap and never inflate unique question counts',()=>{
 const {data,add}=build();
 add('a','2027-02-01T00:00:00Z',[{id:'q1',text:'Find 10 N',tags:['C','D']},{id:'q2',text:'Find 20 N',tags:['C']}]);
 add('b','2027-02-15T00:00:00Z',[{id:'q3',text:'Find 30 N',tags:['C','D'],earned:2,available:2},{id:'q4',text:'Explain gravity',tags:['C'],difficulty:'hard',earned:0,available:1}]);
 const m=A.completed(data),v=A.select(m,{attempts:'latest'});
 assert.equal(v.lag.first,3);assert.equal(v.lag.known,3);assert.equal(v.lag.knownQuestions,2);
 const band=v.lag.bands.find(b=>b.band==='8–30');
 assert.equal(band.n,3);assert.equal(band.earned,4);assert.equal(band.available,5);assert.equal(band.percent,80);assert.equal(band.attempts,1);
 assert.equal(band.seen.n,2);assert.equal(band.differentStem.n,1);
 assert.equal(band.sameDifficulty.n,2);assert.equal(band.differentDifficulty.n,1);
 assert.equal(v.effort,4);assert.equal(v.lag.taggedQuestions,4);
 assert.ok(A.lagFacts(m).filter(f=>f.sessionId==='b').every(f=>f.days===14));
});
test('Sydney calendar-day gap, same-day and DST across UTC-date boundary',()=>{
 const {data,add}=build();
 add('a','2027-10-02T13:50:00Z',[{id:'q1'}]); // local 23:50 before DST
 add('b','2027-10-02T14:10:00Z',[{id:'q2'}]); // local 00:10 next day
 add('c','2027-10-02T17:30:00Z',[{id:'q3'}]); // local 04:30 same day, after DST starts
 const facts=A.lagFacts(A.completed(data));
 assert.equal(facts.find(f=>f.sessionId==='b').days,1);assert.equal(facts.find(f=>f.sessionId==='c').days,0);
});
test('unverified same code across class, bank or version is not merged; legacy is outside observed lag',()=>{
 const {data,add}=build();const item=[{id:'q1'}];
 add('a','2027-02-01T00:00:00Z',item);
 add('class','2027-02-03T00:00:00Z',item,{className:'TEST-B'});
 add('bank','2027-02-04T00:00:00Z',item,{bank:'bank-b'});
 add('edition','2027-02-05T00:00:00Z',item,{version:'1.1'});
 add('code','2027-02-06T00:00:00Z',item,{code:'00013'});
 add('legacy','2027-02-07T00:00:00Z',item,{legacy:true});
 add('repeat','2027-02-10T00:00:00Z',item);
 const v=A.select(A.completed(data),{attempts:'all'});
 assert.equal(v.lag.known,1);assert.equal(v.lag.first,5);assert.equal(v.lag.legacyQuestions,1);
 assert.equal(v.lag.bands.find(b=>b.band==='8–30').n,1);
});
test('overlapping or tied receipts conservatively leave affected concept timeline unknown',()=>{
 for(const tie of [true,false]){
  const {data,add}=build(),item=[{id:'q'}];
  add('a','2027-02-01T00:00:00Z',item);
  add('b',tie?'2027-02-01T00:00:00Z':'2027-02-01T00:00:30Z',item);
  add('c','2027-02-20T00:00:00Z',item);
  add('other','2027-02-25T00:00:00Z',item,{bank:'other'});
  const v=A.select(A.completed(data),{attempts:'all'});
  assert.equal(v.lag.overlap,3);assert.equal(v.lag.first,1);assert.equal(v.lag.known,0);
 }
});
test('timeout does not become an encounter and late arrivals recompute from complete history',()=>{
 const {data,add}=build();add('old','2027-02-01T00:00:00Z',[{id:'q'}]);
 add('latest','2027-02-20T00:00:00Z',[{id:'q'}]);
 let m=A.completed(data);assert.equal(A.lagFacts(m).find(f=>f.sessionId==='latest').days,19);
 add('timeout','2027-02-05T00:00:00Z',[{id:'q',timeout:true,earned:0}]);
 add('late-loaded','2027-02-15T00:00:00Z',[{id:'q2'}]);
 m=A.completed(data);assert.equal(A.lagFacts(m).find(f=>f.sessionId==='latest').days,5);
 assert.ok(A.lagFacts(m).every(f=>f.sessionId!=='timeout'));
});
