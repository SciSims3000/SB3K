const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../teacher/scheduler/resource-recommendations.js');
const M=require('../teacher/scheduler/student-preview.js');
const R=require('../teacher/scheduler/retrieval.js');
const banks=M.sources.map(s=>require('../activities/'+s.id+'.json'));
const ctx=()=>P.context(M.plan(banks),banks,M.group,M.asOf);
const materialise=(context,ids)=>ids.map(id=>{
    const e=context.byId.get(id);
    return {...e.question,source:{bankId:e.bankId,bankVersion:e.bankVersion,releaseDate:e.releaseDate,category:'previous'}};
});
const response=(q,right=false)=>({questionId:q.id,questionText:q.question,source:q.source,isCorrect:right,selectedAnswer:right?q.answer:q.options.find(a=>a!==q.answer)});
const rec=(context,ids,correct=[])=>{
    const qs=materialise(context,ids);
    return P.recommendations(context,qs,qs.map(q=>response(q,correct.includes(q.id))),{rng:()=>0.5});
};
test('reviewed IDs exist once, belong to the version-pinned bank and are MCQ',()=>{
    const c=ctx(),ids=P.concepts.flatMap(x=>x.questions);
    assert.equal(new Set(ids).size,ids.length);
    for(const id of ids)assert.equal(c.byId.get(id).question.type,'mcq');
});
test('pilot selection has two distinct questions per concept, all released, no duplicate IDs',()=>{
    const c=ctx(),chosen=P.selectPilot(c,M.publicationId,()=>0.4);
    assert.equal(chosen.questions.length,12);
    assert.equal(chosen.actual.previous,12);
    assert.equal(new Set(chosen.questions.map(q=>q.questionId)).size,12);
    for(const concept of P.concepts)assert.equal(chosen.questions.filter(q=>concept.questions.includes(q.questionId)).length,2);
    const snapshot=M.snapshot(chosen,'SB3K-20270512-ABC','00001');
    assert.equal(snapshot.items.length,12);
    assert.equal(snapshot.selection.requested,12);
});
test('lunar phases and eclipses route independently with same broad curriculum tag',()=>{
    const rs=rec(ctx(),['q26','q138','q28','q29']);
    assert.deepEqual(new Set(rs.map(r=>r.id)),new Set(['moon-phases','eclipses']));
    assert.match(rs.find(r=>r.id==='moon-phases').resource.url,/MoonPhaseLab/);
    assert.match(rs.find(r=>r.id==='eclipses').resource.url,/EclipseLab/);
});
test('single miss and no evidence are not a recommendation',()=>{
    assert.deepEqual(rec(ctx(),['q26']),[]);
    assert.deepEqual(rec(ctx(),[]),[]);
    assert.deepEqual(rec(ctx(),['q26','q138'],['q138']),[]);
});
test('correct responses are not a deficit; 75% is not flagged',()=>{
    assert.deepEqual(rec(ctx(),['q26','q138'],['q26','q138']),[]);
    assert.deepEqual(rec(ctx(),['q26','q125','q138','q49'],['q125','q138','q49']),[]);
});
test('duplicate responses and timed-out or unsubmitted responses do not count',()=>{
    const c=ctx(),qs=materialise(c,['q26','q138']);
    assert.deepEqual(P.recommendations(c,qs,[response(qs[0]),response(qs[0]),{...response(qs[1]),timedOut:true}]),[]);
    assert.deepEqual(P.recommendations(c,qs,[response(qs[0]),{...response(qs[1]),selectedAnswer:'[Time expired]'}]),[]);
});
test('wrong bank, stale version, invented stem, and unsampled responses ignored',()=>{
    const c=ctx(),qs=materialise(c,['q26','q138']);
    for(const source of [{...qs[1].source,bankVersion:'1.1'},{...qs[1].source,bankId:'year7-forces-revision'}]){
        assert.deepEqual(P.recommendations(c,qs,[response(qs[0]),{...response(qs[1]),source}]),[]);
    }
    assert.deepEqual(P.recommendations(c,qs,[response(qs[0]),{...response(qs[1]),questionText:'invented'}]),[]);
    assert.deepEqual(P.recommendations(c,qs.slice(0,1),qs.map(q=>response(q))),[]);
});
test('recomputes scoring from exact reviewed answer rather than reported flag',()=>{
    const c=ctx(),qs=materialise(c,['q26','q138']);
    assert.deepEqual(P.recommendations(c,qs,qs.map(q=>({...response(q,true),isCorrect:false}))),[]);
});
test('fresh follow-up excludes all seen IDs and stem families',()=>{
    const c=ctx(),qs=materialise(c,['q26','q138','q125']);
    const rs=P.recommendations(c,qs,[response(qs[0]),response(qs[1])],{rng:()=>0.2});
    assert.equal(rs.length,1);assert.deepEqual(rs[0].retry.map(q=>q.id),['q49']);
    assert.equal(rs[0].retry.some(q=>qs.some(s=>R.family(q)===R.family(s))),false);
});
test('no unseen practice is reported honestly',()=>{
    const rs=rec(ctx(),['q26','q138','q125','q49']);
    assert.equal(rs.length,1);assert.equal(rs[0].retry.length,0);
});
test('held broad release prevents recommendations and pilot questions',()=>{
    const schedule=M.plan(banks);schedule.groups[0].releases.find(r=>r.topicId==='SCI-7.1.3').status='held';
    const c=P.context(schedule,banks,M.group,M.asOf);
    const old=ctx(),qs=materialise(old,['q26','q138']);
    assert.deepEqual(P.recommendations(c,qs,qs.map(q=>response(q))),[]);
    assert.equal(P.selectPilot(c,M.publicationId).questions.some(q=>q.question.curriculum.some(t=>t.id==='SCI-7.1.3')),false);
});
test('held/absent/future fine release independently blocks recommendations',()=>{
    const old=ctx(),qs=materialise(old,['q26','q138']);
    for(const date of [undefined,'2028-01-01','held']){
        const releases={...P.unitReleases}; if(date===undefined)delete releases['7.1.8'];else releases['7.1.8']=date;
        const c=P.context(M.plan(banks),banks,M.group,M.asOf,releases);
        assert.deepEqual(P.recommendations(c,qs,qs.map(q=>response(q))),[]);
        assert.equal(P.selectPilot(c,M.publicationId).questions.some(q=>P.concepts.filter(c=>c.unit==='7.1.8').some(c=>c.questions.includes(q.questionId))),false);
    }
});
test('only TEST and exact bank version accepted',()=>{
    assert.throws(()=>P.context(M.plan(banks),banks,'7A',M.asOf),/fictional/);
    const stale=banks.map(b=>b.activityId===P.BANK?{...b,version:'1.3'}:b);
    assert.throws(()=>P.context(M.plan(banks),stale,M.group,M.asOf),/stale/);
});
test('cap recommendations, use public allowlisted links and no private document URLs',()=>{
    const c=ctx(),ids=P.concepts.flatMap(x=>x.questions.slice(0,2));
    const rs=rec(c,ids);
    assert.equal(rs.length,3);
    for(const r of rs)assert.match(r.resource.url,/^https:\/\/scisims3000\.github\.io\/SciSims\//);
    assert.doesNotMatch(JSON.stringify(rs),/docs\.google|drive\.google|script\.google/i);
});
test('normal mixed preview remains functional with all other release restrictions',()=>{
    const chosen=M.select(banks,{scope:'continuous',difficulty:'any',count:20},()=>0.4);
    assert.equal(chosen.questions.length,20);
    assert.equal(chosen.questions.some(q=>q.topicIds.includes('year7-cells-revision-classification')),false);
});

const UI=require('../teacher/scheduler/resource-preview-ui.js');
// Minimal DOM contract test: exercises actual render + click callbacks without a browser dependency.
class Node {
    constructor(doc,tag){this.ownerDocument=doc;this.tag=tag;this.children=[];this.textContent='';this.hidden=false;this.disabled=false;this.events={};this.attributes={};}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(){this.children=[]}
    setAttribute(k,v){this.attributes[k]=v}
    addEventListener(k,f){this.events[k]=f}
    click(){if(!this.disabled)this.events.click?.()}
    focus(){}
}
const doc={createElement(tag){return new Node(doc,tag)}};
const descendants=n=>[n,...n.children.flatMap(descendants)];
test('resource cards render safe links and fresh retry progresses exactly once per choice',()=>{
    const cards=doc.createElement('div'),status=doc.createElement('p');
    const rs=rec(ctx(),['q26','q138']);
    UI.render(cards,status,rs);
    const nodes=descendants(cards),a=nodes.find(n=>n.tag==='a');
    assert.match(a.href,/MoonPhaseLab/);assert.equal(a.rel,'noopener noreferrer');
    assert.match(status.textContent,/fictional preview/);
    const start=nodes.find(n=>n.tag==='button');start.click();assert.equal(start.disabled,true);
    const panel=nodes.find(n=>n.className==='resource-retry');
    for(let i=0;i<rs[0].retry.length;i++){
        const q=rs[0].retry[i],opts=panel.children.filter(n=>n.tag==='button');
        const next=opts.at(-1);assert.equal(next.hidden,true);
        const correct=opts.find(n=>n.textContent===q.answer);
        correct.click();correct.click();assert.equal(next.hidden,false);
        assert.ok(opts.slice(0,-1).every(b=>b.disabled));next.click();
    }
    assert.equal(panel.children[0].textContent,'Follow-up: '+rs[0].retry.length+' / '+rs[0].retry.length+' correct.');
});
test('no evidence and no fresh items render without broken links or retry controls',()=>{
    const cards=doc.createElement('div'),status=doc.createElement('p');
    UI.render(cards,status,[]);assert.equal(cards.children.length,0);assert.match(status.textContent,/not enough evidence/);
    UI.render(cards,status,rec(ctx(),['q26','q125','q138','q49']));
    assert.equal(descendants(cards).some(n=>n.tag==='button'),false);
    assert.ok(descendants(cards).some(n=>n.textContent.includes('No unseen questions')));
});
