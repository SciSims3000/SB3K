'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {LIMITS,SCENARIOS,plan,reconciliationRows}=require('../teacher/cohort/capacity.cjs');
const {fixture}=require('../teacher/cohort/fixtures.cjs'),{fixtureEnvelope,digest}=require('../teacher/cohort/model.cjs');
const dir=path.resolve(__dirname,'../teacher/cohort'),source=fs.readFileSync(path.join(dir,'sheets/SheetsIO.gs'),'utf8');
const IO=vm.runInNewContext(source+'\nCohortSheetsIO'),io=new IO({},null,()=>{});
test('planner constants match the existing provider, not the proposed limits',()=>{
 assert.equal(io.width,LIMITS.width);assert.equal(io.maxRows,LIMITS.rows);assert.equal(io.chunk,LIMITS.chunk);
 assert.match(fs.readFileSync(path.join(dir,'sheets-store.cjs'),'utf8'),/batch\.length>1000/);
 assert.equal(reconciliationRows(1000),80000);assert.equal(reconciliationRows(1000,100),20000);assert.equal(reconciliationRows(0),0);
 assert.throws(()=>reconciliationRows(1001));assert.throws(()=>plan({...SCENARIOS.school,sessionsPerWeek:0}));
});
test('2000 students produce exact six-year school totals and expose current route limit',()=>{
 const p=plan(SCENARIOS.school);assert.equal(p.students,2000);assert.equal(p.annualReceipts,960000);assert.equal(p.annualAnswers,9600000);assert.equal(p.horizonReceipts,5760000);assert.equal(p.horizonAnswers,57600000);
 assert.equal(p.yearBooks,36);assert.equal(p.horizonYearBooks,216);assert.equal(p.burstReceipts,360);assert.equal(p.burstWritesMinimum,1080);
 assert.ok(p.cohorts.every(c=>!c.legacyManifestFits&&!c.legacyRouteFits&&c.legacyRawFits&&c.bookFitsPlanningBudget));
 assert.deepEqual(p.cohorts[0].termShardReceipts,[6680]);assert.equal(p.cohorts[0].segmentsPerTerm,7);
});
test('3000 student stress scenario splits term shards without dropping receipts',()=>{
 const p=plan(SCENARIOS.heavy);assert.equal(p.annualReceipts,2880000);assert.equal(p.annualAnswers,57600000);assert.equal(p.horizonAnswers,345600000);
 for(const c of p.cohorts){assert.deepEqual(c.termShardReceipts,[9990,5010]);assert.equal(c.termShardReceipts.reduce((a,b)=>a+b,0),15000);assert.ok(c.termShardReceipts.every(n=>n<=LIMITS.targetShardReceipts));assert.equal(c.segmentsPerTerm,16);assert.ok(c.bookFitsPlanningBudget);assert.equal(c.legacyRawFits,false);}
});
test('extreme uneven cohort explicitly exceeds planning book budget, no silent truncation',()=>{
 const p=plan({...SCENARIOS.heavy,cohorts:[5000]});assert.equal(p.cohorts[0].termShardReceipts.reduce((a,b)=>a+b,0),150000);assert.equal(p.cohorts[0].bookFitsPlanningBudget,false);
});
test('representative full term: 6680 distinct fictional receipts validate and round-trip through actual row encoder',()=>{
 const f=fixture({count:334}),seen=new Set();let answers=0,characters=0,maxCells=0;
 for(let serial=0;serial<20;serial++)for(let i=0;i<334;i++){
  const event=f.event(i,2027,'2027-03-01',serial,{questions:10});
  // Production-like digest-derived receipt ID (no real learner identifiers).
  event.sessionId='SYNTH-'+digest(event.sessionId).toUpperCase();
  const env=fixtureEnvelope(event),raw={event,receiptDigest:env.receiptDigest,learnerId:'SYNTH-L'+String(i).padStart(3,'0')};
  assert.ok(!seen.has(event.sessionId));seen.add(event.sessionId);
  const row=io.row(event.sessionId,raw),decoded=io.decode(row);
  assert.equal(decoded.key,event.sessionId);assert.equal(digest(decoded.value.event),env.receiptDigest);
  characters+=JSON.stringify(raw).length;maxCells=Math.max(maxCells,Number(row[1].slice(2)));answers+=decoded.value.event.responses.length;
 }
 assert.equal(seen.size,6680);assert.equal(answers,66800);assert.ok(characters>0);assert.ok(maxCells<=LIMITS.payloadChunks);
});
test('actual transport encodes 1000 long receipt identities but rejects unsegmented normal term manifest',()=>{
 const entries=Array.from({length:6680},(_,i)=>({session:'SYNTH-'+digest(['session',i]).toUpperCase(),partitionId:'SYNTH-2027-H1',digest:digest(['receipt',i])})).sort((a,b)=>a.session.localeCompare(b.session));
 function record(entries){const manifest={schema:1,year:2027,scope:{schoolId:'SYNTH-SCHOOL',cohortId:'SYNTH-2027',subject:'SYNTH-SCIENCE'},rosterDigest:digest('roster'),entries},status='PENDING';return {manifest,status,checksum:digest({manifest,status})};}
 const value=record(entries.slice(0,1000)),row=io.row('Transfer-2027',value);assert.equal(digest(io.decode(row).value),digest(value));
 assert.throws(()=>io.row('Transfer-2027',record(entries)),/Record exceeds safe transport width/);
});
