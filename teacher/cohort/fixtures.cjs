/* Fictional-only roster and partition plan for offline tests. Never submit these codes. */
'use strict';
const {MemoryCohortStore,fixtureEnvelope,digest}=require('./model.cjs');
function fixture({count=240,entryYear=2027,cohortId='SYNTH-2027',schoolId='SYNTH-SCHOOL',subject='SYNTH-SCIENCE'}={}){
 const scope={schoolId,cohortId,subject},enrolments=[],partitions=[];
 const classOf=(i,y,second=false)=>'SYNTH-Y'+(7+y-entryYear)+'-'+(1+(i+(second?1:0))%8);
 for(let year=entryYear;year<entryYear+6;year++){
  partitions.push({id:'SYNTH-'+year+'-H1',year,from:year+'-01-01',to:year+'-06-30'},
    {id:'SYNTH-'+year+'-H2',year,from:year+'-07-01',to:year+'-12-31'});
  for(let i=0;i<count;i++){
   const common={learnerId:'SYNTH-L'+String(i).padStart(3,'0'),code:String(90000+i),year};
   enrolments.push({...common,classCode:classOf(i,year),from:year+'-01-01',to:year+'-06-30'},
     {...common,classCode:classOf(i,year,i%3===0),from:year+'-07-01',to:year+'-12-31'});
  }
 }
 const roster={schema:1,...scope,entryYear,revision:1,enrolments};
 const store=()=>new MemoryCohortStore(roster,partitions);
 function event(i,year,date,serial,{questions=20,bankVersion='1.0',clock='receipt-proxy',earnedOffset=0}={}){
  const mm=Number(date.slice(5,7)),second=mm>6;
  const received=date+'T02:00:00.000Z',start=date+'T01:58:00.000Z';
  const responses=Array.from({length:questions},(_,q)=>({ordinal:q+1,bankId:'science-foundations',bankVersion,itemId:'q'+(q+1),marksAvailable:1,marksEarned:(i+q+serial+earnedOffset)%5?1:0,answered:true,
    concepts:[{id:'concept-'+q%5,name:'Concept '+q%5},...(q%5===0?[{id:'shared',name:'Shared foundational idea'}]:[])]}));
  return {schema:1,...scope,sessionId:'SYNTH-'+cohortId.slice(6)+'-'+year+'-'+i+'-'+serial,year,code:String(90000+i),classCode:classOf(i,year,second&&i%3===0),received,clock,start,responses};
 }
 return {scope,roster,partitions,store,event,classOf};
}
// Separate optional test event. Existing fixture records and seed digests remain unchanged.
function followupFixture(f,year=2027){
 const e=f.event(0,year,year+'-03-02',99,{questions:2,clock:'unknown'});e.start=null;
 const tag={id:'cell-structure',name:'Cell structure'};
 const fact=(i,correct)=>({ordinal:i,bankId:'fictional-cell-parts',bankVersion:'1.0',itemId:'cell-'+i,marksAvailable:1,marksEarned:correct?1:0,answered:true,concepts:[tag]});
 e.responses=[fact(1,false),fact(2,false)];
 e.followup={sourceReceiptDigest:digest({parent:e.sessionId,kind:'fictional-followup'}),bankId:'fictional-cell-parts',bankVersion:'1.0',sectionId:tag.id,sectionName:tag.name,responses:[3,4,5].map((i,j)=>({...fact(i,true),ordinal:j+1}))};
 return e;
}
function simulate({students=240,sessionsPerYear=40,questions=20}={}){
 if(!Number.isInteger(students)||students<1||students>1000||!Number.isInteger(sessionsPerYear)||sessionsPerYear<2||sessionsPerYear>200)throw Error('Invalid simulation size.');
 const f=fixture({count:students}),s=f.store(),annual=[];
 for(const year of s.years){
  // Two half-year shards. Fictional teaching dates distributed through each half.
  for(let n=0;n<sessionsPerYear;n++){
   const month=1+Math.floor(n*12/sessionsPerYear),day=1+Math.floor(n*360/sessionsPerYear)%28;
   const date=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
   // Multiple sessions on a date, if any, have distinct receipt times.
   for(let i=0;i<students;i++){
    const e=f.event(i,year,date,n,{questions});
    const offset=(n%6)*3*3600000;e.received=new Date(Date.parse(e.received)+offset).toISOString();e.start=new Date(Date.parse(e.start)+offset).toISOString();
    // Keep Sydney dates in the specified shard: offset may cross local midnight.
    const local=require('./model.cjs').localDate(Date.parse(e.received));e.classCode=f.classOf(i,year,Number(local.slice(5,7))>6&&i%3===0);
    s.accept('SYNTH-'+year+'-H'+(Number(local.slice(5,7))>6?2:1),fixtureEnvelope(e));
   }
  }
  for(const p of s.yearPartitions(year))s.reconcile(p.id);
  const job=s.prepare(year);s.commit(job);
  const v=s.checkedVersion(job);annual.push({year,attempts:v.annualTotals.attempts,questions:v.annualTotals.questions,cumulativeQuestions:v.closingTotals.questions});
 }
 return {annual,index:s.index(),store:s,fixture:f};
}
module.exports={fixture,followupFixture,simulate};
