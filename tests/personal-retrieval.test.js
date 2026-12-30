const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../teacher/scheduler/student-preview.js');
const P=require('../teacher/scheduler/resource-recommendations.js');
const A=require('../teacher/scheduler/personal-retrieval.js');
const R=require('../teacher/scheduler/retrieval.js');
const banks=M.sources.map(s=>require('../activities/'+s.id+'.json'));
const context=(date=M.asOf,edit=null)=>{const plan=M.plan(banks);edit?.(plan);return P.context(plan,banks,M.group,date)};
const sid=n=>'SB3K-20270512-TEST'+n;
function attempt(profile,date,n,results,ctx=context(date)){
    const questions=results.map(([id])=>{const e=ctx.byId.get(id);return {...e.question,source:{bankId:e.bankId,bankVersion:e.bankVersion,releaseDate:e.releaseDate,category:'previous'}}});
    const responses=questions.map((q,i)=>({questionId:q.id,questionText:q.question,source:q.source,isCorrect:results[i][1],selectedAnswer:results[i][1]?q.answer:q.options.find(o=>o!==q.answer)}));
    return A.recordActivity(profile,ctx,sid(n),questions,responses);
}
const gap=()=>attempt(A.initial('00001'),M.asOf,1,[['q26',false],['q138',false]]);
const state=(p,date=M.asOf)=>A.derive(p,date).targets['moon-phases'];
test('two distinct misses schedule a 7-day review, no immediate personal target',()=>{
    const p=gap();assert.equal(state(p).due,'2027-05-19');assert.equal(state(p).initial.correct,0);
    assert.equal(A.due(p,context()).keys.length,0);
    assert.equal(A.due(p,context('2027-05-19')).keys.length,4);
});
test('one miss, all correct and no attempts do not establish a target',()=>{
    for(const items of [[],[['q26',false]],[['q26',true],['q138',true]]]){
        const p=attempt(A.initial('00001'),M.asOf,1,items);
        assert.equal(state(p),undefined);
    }
});
test('immediate follow-up is separate and cannot extend the interval',()=>{
    const p=gap(),ctx=context(),rec={id:'moon-phases',retry:['q125','q49'].map(id=>ctx.byId.get(id).question)};
    const updated=A.recordFollowup(p,ctx,sid(1),rec,rec.retry.map(q=>({id:q.id,selected:q.answer})));
    assert.equal(state(updated).immediate.correct,2);assert.equal(state(updated).delayed,null);assert.equal(state(updated).due,'2027-05-19');
    assert.equal(A.recordFollowup(updated,ctx,sid(1),rec,rec.retry.map(q=>({id:q.id,selected:q.answer}))),updated);
});
test('unissued or partial follow-up refused; no resource clicks enter the ledger',()=>{
    const p=gap(),ctx=context(),q=ctx.byId.get('q125').question;
    assert.throws(()=>A.recordFollowup(p,ctx,sid(1),{id:'moon-phases',retry:[q]},[]));
    assert.throws(()=>A.recordFollowup(p,ctx,sid(1),{id:'moon-phases',retry:[q]},[{id:'q49',selected:q.answer}]));
    assert.throws(()=>A.recordFollowup(p,ctx,sid(2),{id:'moon-phases',retry:[q]},[{id:q.id,selected:q.answer}]));
    assert.equal(p.events.length,1);
});
test('two correct delayed questions double interval; second successful cycle extends to 28 days',()=>{
    const p=attempt(gap(),'2027-05-19',2,[['q125',true],['q49',true]]);
    const t=state(p,'2027-05-19');assert.equal(t.delayed.correct,2);assert.equal(t.outcome,'retained-on-review');assert.equal(t.due,'2027-06-02');
    const p2=attempt(p,'2027-06-02',3,[['q26',true],['q138',true]]);
    assert.equal(state(p2,'2027-06-02').interval,28);assert.equal(state(p2,'2027-06-02').due,'2027-06-30');
});
test('two incorrect or mixed delayed responses reset 7-day interval',()=>{
    const p=attempt(gap(),'2027-05-19',2,[['q125',true],['q49',false]]);
    const t=state(p,'2027-05-19');assert.equal(t.outcome,'review-again');assert.equal(t.due,'2027-05-26');
    assert.equal(t.delayed.correct,1);
});
test('duplicate question across attempts is not two pieces of delayed evidence',()=>{
    let p=attempt(gap(),'2027-05-19',2,[['q125',true]]);
    assert.equal(state(p,'2027-05-19').outcome,'partial');assert.equal(state(p,'2027-05-19').delayed,null);
    assert.equal(A.due(p,context('2027-05-19')).keys.includes(R.key(P.BANK,P.VERSION,'q125')),false);
    p=attempt(p,'2027-05-19',3,[['q125',true]]);assert.equal(state(p,'2027-05-19').delayed,null);
    p=attempt(p,'2027-05-26',4,[['q49',true]]);
    assert.equal(state(p,'2027-05-26').delayed.total,2);assert.equal(state(p,'2027-05-26').due,'2027-06-09');
});
test('early practice never qualifies as delayed review and replay is idempotent',()=>{
    const p=gap(),q=attempt(p,M.asOf,2,[['q125',true],['q49',true]]);
    assert.equal(state(q).delayed,null);assert.equal(state(q).due,'2027-05-19');
    assert.equal(attempt(q,M.asOf,2,[['q125',false],['q49',false]]),q);
});
test('future evidence is excluded from earlier views and backward writes rejected',()=>{
    const p=attempt(gap(),'2027-05-19',2,[['q125',true],['q49',true]]);
    assert.equal(state(p,M.asOf).delayed,null);
    assert.throws(()=>attempt(p,M.asOf,3,[['q26',true]]),/date/);
});
test('due question targets only exact eligible concept, held fine/broad topics excluded',()=>{
    const p=gap(),date='2027-05-19',plan=M.plan(banks);
    const held=context(date,s=>s.groups[0].releases.find(r=>r.topicId==='SCI-7.1.3').status='held');
    assert.deepEqual(A.due(p,held).keys,[]);
    const noFine=P.context(plan,banks,'TEST',date,{'7.1.8':'2028-01-01'});
    assert.deepEqual(A.due(p,noFine).keys,[]);
    const due=A.due(p,context(date));
    const result=M.select(banks,{scope:'continuous',difficulty:'any',count:20,asOf:date,questionTargets:due.keys,exposure:due.exposure},()=>0.4);
    const targeted=result.questions.filter(q=>q.category==='personal');
    assert.ok(targeted.length>=2);
    assert.ok(targeted.every(q=>due.keys.includes(q.key)));
    assert.ok(targeted.some(q=>!['q26','q138'].includes(q.questionId)));
    assert.ok(result.questions.some(q=>q.category!=='personal'));
    assert.ok(!result.questions.some(q=>q.topicIds.includes('year7-cells-revision-classification')));
});
test('unconsented selection and noncontinuous scope contain no personal slots',()=>{
    const date='2027-05-19',due=A.due(gap(),context(date));
    for(const opts of [{scope:'continuous'},{scope:'all',questionTargets:due.keys}]){
        const r=M.select(banks,{...opts,asOf:date,count:20,difficulty:'any'},()=>0.4);
        assert.equal(r.actual.personal,0);
    }
});
test('each fictional code has isolated tab storage; clearing preserves unrelated keys',()=>{
    class Storage{constructor(){this.m=new Map()}get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}getItem(k){return this.m.get(k)??null}setItem(k,v){this.m.set(k,v)}removeItem(k){this.m.delete(k)}}
    const s=new Storage();s.setItem('other','keep');A.save(s,gap());
    assert.equal(state(A.read(s,'00001')).due,'2027-05-19');
    assert.equal(state(A.read(s,'00002')),undefined);
    assert.throws(()=>A.read(s,'12345'));
    A.clear(s);assert.equal(state(A.read(s,'00001')),undefined);assert.equal(s.getItem('other'),'keep');
});
test('invalid, incompatible history and dates are rejected',()=>{
    const p=gap();
    assert.equal(A.valid({...p,bankVersion:'1.3'},p.code),false);
    assert.equal(A.valid({...p,code:'00002'},'00001'),false);
    assert.equal(A.valid({...p,events:[{...p.events[0],items:[['q888',true]]}]},p.code),false);
    assert.throws(()=>M.select(banks,{scope:'continuous',difficulty:'any',count:20,asOf:'2027-12-01'}));
});
test('pilot UI marks finished follow-up exactly once and reports immediate-only saved evidence',()=>{
    const U=require('../teacher/scheduler/resource-preview-ui.js');
    class N{constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.textContent='';this.hidden=false;this.disabled=false;this.events={}}append(...n){this.children.push(...n)}replaceChildren(){this.children=[]}setAttribute(){}addEventListener(k,f){this.events[k]=f}focus(){}click(){if(!this.disabled)this.events.click?.()}}
    const doc={createElement:tag=>new N(doc,tag)},container=doc.createElement('div'),q=context().byId.get('q125').question;
    let calls=0;U.retryUI(container,[q],()=>0.4,answers=>{calls++;assert.deepEqual(answers,[{id:q.id,selected:q.answer}]);return true});
    const correct=container.children.find(n=>n.tag==='button'&&n.textContent===q.answer),next=container.children.at(-1);
    next.click();assert.equal(calls,0);correct.click();correct.click();next.click();next.click();assert.equal(calls,1);
    assert.match(container.children[1].textContent,/not delayed retention/);
});
