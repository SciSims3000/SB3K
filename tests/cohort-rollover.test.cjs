const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,simulate}=require('../teacher/cohort/fixtures.cjs');
const {MemoryCohortStore,fixtureEnvelope,digest,validateRoster}=require('../teacher/cohort/model.cjs');
function add(s,f,i,y,date,n,opts={}){const e=f.event(i,y,date,n,opts);return s.accept('SYNTH-'+y+'-H'+(Number(date.slice(5,7))>6?2:1),fixtureEnvelope(e));}
function seal(s,y){for(const p of s.yearPartitions(y))s.reconcile(p.id);}
function roll(s,y){seal(s,y);const job=s.prepare(y);s.commit(job);return s.checkedVersion(job);}
function grant(f,years,classes){return {role:'synthetic-reader',...f.scope,years,classes};}
test('approved fictional enrolments separate codes, scopes and effective class dates',()=>{
 const f=fixture({count:2}),s=f.store();const a=add(s,f,0,2027,'2027-05-01',1),b=add(s,f,0,2027,'2027-08-01',2);
 assert.equal(a.learnerId,b.learnerId);assert.notEqual(s.partitions.get(a.partitionId).events[0].event.classCode,s.partitions.get(b.partitionId).events[0].event.classCode);
 const wrong=f.event(0,2027,'2027-08-01',3);wrong.classCode=f.classOf(0,2027);assert.throws(()=>s.accept('SYNTH-2027-H2',fixtureEnvelope(wrong)),/enrolment/);
 const other=fixture({count:2,cohortId:'SYNTH-OTHER'});assert.throws(()=>s.accept('SYNTH-2027-H1',fixtureEnvelope(other.event(0,2027,'2027-05-01',4))),/scope/);
 assert.equal(add(other.store(),other,0,2027,'2027-05-01',4).learnerId,a.learnerId); // same internal ID string only meaningful within its own scope
 const bad=structuredClone(f.roster);bad.enrolments.push({...bad.enrolments[0],learnerId:'SYNTH-COLLISION'});assert.throws(()=>validateRoster(bad),/Overlapping/);
 const real=structuredClone(f.roster);real.enrolments[0].code='12345';assert.throws(()=>validateRoster(real),/fictional/);
});
test('code reassignment in a later year does not merge two learners',()=>{
 const f=fixture({count:1}),r=structuredClone(f.roster);
 for(const e of r.enrolments.filter(e=>e.year>2027))e.learnerId='SYNTH-NEW-LEARNER';
 const s=new MemoryCohortStore(r,f.partitions);add(s,f,0,2027,'2027-05-01',1);roll(s,2027);add(s,f,0,2028,'2028-05-01',1);
 const v=roll(s,2028);assert.equal(v.closing['SYNTH-L000'].attempts,1);assert.equal(v.closing['SYNTH-NEW-LEARNER'].attempts,1);
});
test('durable route reference rejects changed packet and preserves identical retry across shards and frozen year',()=>{
 const f=fixture({count:1}),s=f.store(),e=f.event(0,2027,'2027-05-01',1),env=fixtureEnvelope(e);
 const first=s.accept('SYNTH-2027-H1',env),retry=s.accept('SYNTH-2027-H2',env);
 assert.equal(first.partitionId,retry.partitionId);assert.equal(retry.retry,true);
 const changed=structuredClone(e);changed.responses[0].marksEarned=1-changed.responses[0].marksEarned;
 assert.throws(()=>s.accept('SYNTH-2027-H1',fixtureEnvelope(changed)),/Conflicting/);
 assert.throws(()=>s.accept('SYNTH-2027-H1',{event:changed,receiptDigest:env.receiptDigest}),/receipt conflict/);
 const v=roll(s,2027);assert.equal(v.annualTotals.attempts,1);
 assert.equal(s.accept('SYNTH-2027-H2',env).retry,true);
 assert.throws(()=>add(s,f,0,2027,'2027-05-03',3),/frozen/);
});
test('annual deltas weighted marks and prior retrieval state carry across years without double counting',()=>{
 const f=fixture({count:1}),s=f.store();
 add(s,f,0,2027,'2027-12-20',1);const y1=roll(s,2027);
 add(s,f,0,2028,'2028-02-01',1);const y2=roll(s,2028);
 assert.equal(y1.annualTotals.questions,20);assert.equal(y2.annualTotals.questions,20);assert.equal(y2.closingTotals.questions,40);
 assert.equal(y2.prior,y1.job);assert.equal(y2.closingTotals.earned,y1.annualTotals.earned+y2.annualTotals.earned);
 const d=y2.annual['SYNTH-L000'];assert.equal(Object.values(d.concepts).reduce((n,c)=>n+c.questions,0),24);
 assert.equal(Object.values(d.concepts).reduce((n,c)=>n+c.lag['31–90'].questions,0),24);
 assert.ok(Object.values(d.concepts).every(c=>c.lastQualifying==='2028-02-01T02:00:00.000Z'));
 assert.equal(s.commit(y2.job).retry,true);assert.equal(s.prepare(2028),y2.job);
 assert.equal(s.index()[1].previousClosing,y1.job);assert.equal(s.index().length,6);
});
test('pending partitions, wrong years, missing coverage and stale prepared versions fail closed',()=>{
 const f=fixture({count:1}),s=f.store();
 assert.throws(()=>new MemoryCohortStore(f.roster,f.partitions.slice(1)),/Missing/);
 assert.throws(()=>s.prepare(2028),/Previous annual/);
 s.reconcile('SYNTH-2027-H1',1);s.reconcile('SYNTH-2027-H2');assert.throws(()=>s.prepare(2027),/Unreconciled/);
 s.reconcile('SYNTH-2027-H1');const job=s.prepare(2027);
 s.reconcile('SYNTH-2027-H1',1);assert.throws(()=>s.commit(job),/Unreconciled/);
 s.reconcile('SYNTH-2027-H1');assert.throws(()=>s.commit(job),/Stale/);
 assert.notEqual(s.prepare(2027),job);
});
test('prepared checkpoint can be resumed, committed exactly once and rejects altered source',()=>{
 const f=fixture({count:1}),s=f.store();add(s,f,0,2027,'2027-02-01',1);seal(s,2027);const job=s.prepare(2027);
 const checkpoint=s.checkpoint(),restored=MemoryCohortStore.restore(checkpoint);
 assert.equal(restored.prepare(2027),job);assert.equal(restored.commit(job).retry,false);assert.equal(restored.commit(job).retry,true);
 const again=MemoryCohortStore.restore(restored.checkpoint());assert.equal(again.index()[0].committed,job);
 const damaged=structuredClone(checkpoint);damaged.state.partitions[0].events[0].event.responses[0].marksEarned=99;
 assert.throws(()=>MemoryCohortStore.restore(damaged),/checksum/);
 damaged.checksum=digest(damaged.state);assert.throws(()=>MemoryCohortStore.restore(damaged),/Invalid verified response|receipt conflict/);
});
test('late accepted evidence explicitly invalidates and regenerates downstream profiles, retaining version lineage',()=>{
 const f=fixture({count:1}),s=f.store();add(s,f,0,2027,'2027-05-01',1);const a=roll(s,2027);add(s,f,0,2028,'2028-02-01',1);const b=roll(s,2028);
 s.reopen('SYNTH-2027-H2');assert.equal(s.index()[0].committed,null);assert.equal(s.index()[1].committed,null);
 assert.throws(()=>s.prepare(2028),/Previous annual/);
 add(s,f,0,2027,'2027-12-20',2);const aa=roll(s,2027);const bb=roll(s,2028);
 assert.notEqual(aa.job,a.job);assert.notEqual(bb.job,b.job);assert.equal(bb.prior,aa.job);
 assert.equal(aa.annualTotals.questions,40);assert.equal(bb.annualTotals.questions,20);assert.equal(bb.closingTotals.questions,60);
 assert.equal(s.checkedVersion(b.job).closingTotals.questions,40);assert.ok(s.journal.filter(j=>j.type==='INVALIDATED').length===2);
});
test('only explicit grants can view cumulative years and all historical classes',()=>{
 const f=fixture({count:1}),s=f.store();
 add(s,f,0,2027,'2027-02-01',1);add(s,f,0,2027,'2027-08-01',2);roll(s,2027);
 add(s,f,0,2028,'2028-02-01',1);roll(s,2028);
 const cl1=f.classOf(0,2027),cl2=f.classOf(0,2027,true),cl3=f.classOf(0,2028),id='SYNTH-L000';
 assert.throws(()=>s.query(grant(f,[2027],[cl2]),2027,id),/historical class/);
 assert.throws(()=>s.query(grant(f,[2028],[cl1,cl2,cl3]),2028,id,{cumulative:true}),/historical year/);
 assert.throws(()=>s.query({...grant(f,[2027,2028],[cl1,cl2,cl3]),cohortId:'SYNTH-OTHER'},2028,id,{cumulative:true}),/Unauthorised/);
 const result=s.query(grant(f,[2027,2028],[cl1,cl2,cl3]),2028,id,{cumulative:true});assert.equal(result.record.questions,60);
 result.record.questions=0;assert.equal(s.query(grant(f,[2028],[cl3]),2028,id).record.questions,20);
});
test('unverified clock and timeout do not manufacture prior lag and source editions stay separate',()=>{
 const f=fixture({count:1}),s=f.store();add(s,f,0,2027,'2027-01-01',1,{clock:'unknown'});
 const e=f.event(0,2027,'2027-02-01',2);e.responses[0].answered=false;e.responses[0].marksEarned=0;s.accept('SYNTH-2027-H1',fixtureEnvelope(e));roll(s,2027);
 add(s,f,0,2028,'2028-02-01',1,{bankVersion:'2.0'});const c=roll(s,2028).closing['SYNTH-L000'];
 assert.equal(c.timeouts,1);assert.equal(c.answered,59);assert.equal(c.questions,60);
 assert.ok(Object.values(c.concepts).filter(x=>x.bankVersion==='1.0').every(x=>x.lagBlocked));
 assert.ok(Object.values(c.concepts).filter(x=>x.bankVersion==='2.0').every(x=>!x.lagBlocked&&x.lagUnknown===x.questions));
});
test('source deletion or duplicate event prevents rollover instead of silently losing evidence',()=>{
 const f=fixture({count:1}),s=f.store();add(s,f,0,2027,'2027-03-01',1);seal(s,2027);
 const p=s.partitions.get('SYNTH-2027-H1'),e=p.events.pop();assert.throws(()=>s.prepare(2027),/Missing accepted/);
 p.events.push(e,e);assert.throws(()=>s.prepare(2027),/reconciliation/);
});
test('six connected annual snapshots simulate 240 fictional students across twelve shards',()=>{
 const {annual,index}=simulate({students:240,sessionsPerYear:2,questions:20});
 assert.equal(index.length,6);assert.ok(index.every(x=>x.committed&&x.partitions.length===2&&x.partitions.every(p=>p.sealed)));
 assert.equal(annual[5].cumulativeQuestions,240*6*2*20);assert.ok(annual.every(a=>a.attempts===480&&a.questions===9600));
});
