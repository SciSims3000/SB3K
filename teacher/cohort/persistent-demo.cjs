/* Explicit fictional-only database creation, scale simulation and read-only web preview. */
'use strict';
const {SqliteCohortStore}=require('./sqlite-store.cjs'),{fixture}=require('./fixtures.cjs'),{fixtureEnvelope,localDate}=require('./model.cjs'),{createServer}=require('./dashboard-server.cjs'),{createDashboardService}=require('./dashboard-service.cjs');
const fs=require('node:fs');
function populate(file,{students=12,sessionsPerYear=4,questions=20,demo=false}={}){
 if(!Number.isInteger(students)||students<1||students>1000||!Number.isInteger(sessionsPerYear)||sessionsPerYear<2||sessionsPerYear>200)throw Error('Invalid fictional simulation size.');
 const f=fixture({count:students}),s=SqliteCohortStore.create(file,f.roster,f.partitions),annual=[];
 try{
  for(const year of s.years){
   for(let n=0;n<sessionsPerYear;n++){
    const md=demo?['02-10','03-03','08-15','11-20'][n]:String(1+Math.floor(n*12/sessionsPerYear)).padStart(2,'0')+'-'+String(1+Math.floor(n*360/sessionsPerYear)%28).padStart(2,'0');
    const batch=[];
    for(let i=0;i<students;i++){
     if(demo&&i===11&&year<2030)continue;
     const event=f.event(i,year,year+'-'+md,n,{questions});
     if(demo)for(const [j,q] of event.responses.entries())q.marksEarned=((i*3+j*7+n*11+year*13)%20)<(10+Math.min(7,year-2027)+n)?1:0;
     else{const offset=(n%6)*3*3600000;event.received=new Date(Date.parse(event.received)+offset).toISOString();event.start=new Date(Date.parse(event.start)+offset).toISOString();}
     const local=localDate(Date.parse(event.received)),half=Number(local.slice(5,7))>6?2:1;
     event.classCode=f.classOf(i,year,half===2&&i%3===0);
     batch.push({partitionId:'SYNTH-'+year+'-H'+half,envelope:fixtureEnvelope(event)});
    }
    s.acceptMany(batch);
   }
   for(const p of s.yearPartitions(year))s.reconcile(p.id);
   const job=s.prepare(year);s.commit(job);const v=s.checkedVersion(job);
   annual.push({year,attempts:v.annualTotals.attempts,questions:v.annualTotals.questions,cumulativeQuestions:v.closingTotals.questions});
  }
 }finally{s.close();}
 // Read persisted profiles through a separate read-only connection, after writer closes.
 const r=new SqliteCohortStore(file,{readOnly:true});
 try{
  const service=createDashboardService(r,{...r.scope,role:'synthetic-reader',years:r.years,classes:[...new Set(r.roster.enrolments.map(e=>e.classCode))]});
  const time=performance.now(),profile=service.profile('90000',r.years.at(-1)),queryMs=performance.now()-time;
  return {fictionalOnly:true,annual,profile:{questions:profile.cumulative.questions,years:profile.history.length},queryMs,bytes:fs.statSync(file).size};
 }finally{r.close();}
}
if(require.main===module){
 const [action,file]=process.argv.slice(2);
 if(!file||!['init','simulate','serve'].includes(action))throw Error('Usage: node teacher/cohort/persistent-demo.cjs init|simulate|serve NEW_OR_EXISTING_DB');
 if(action==='serve'){
  const s=new SqliteCohortStore(file,{readOnly:true}),port=Number(process.env.PORT||8768);
  const server=createServer(s);server.on('close',()=>s.close());server.listen(port,'127.0.0.1',()=>console.log('Persistent fictional dashboard: http://127.0.0.1:'+port));
 }else{
  const start=performance.now(),result=populate(file,action==='init'?{demo:true}:{students:240,sessionsPerYear:40});
  console.log(JSON.stringify({...result,elapsedMs:performance.now()-start},null,2));
 }
}
module.exports={populate};
