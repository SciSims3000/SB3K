/* Continuous retrieval prototype. Pure selection, never submits records. */
(function(root,factory){
    if(typeof module==='object'&&module.exports)module.exports=factory(require('./scheduler.js'));
    else root.ContinuousRetrieval=factory(root.ReleaseScheduler);
})(typeof globalThis!=='undefined'?globalThis:this,S=>{
    'use strict';
    const categories=['current','earlier','previous','personal'];
    const defaults=Object.freeze({current:50,earlier:25,previous:15,personal:10});
    const scopes=['continuous','week','fortnight','term','year','all','topic'];
    const difficulties=['any','easy','standard','hard'];
    const key=(bankId,version,questionId)=>JSON.stringify([bankId,version,questionId]);
    const topicKey=(bankId,version,topicId)=>JSON.stringify([bankId,version,topicId]);
    const empty=()=>Object.fromEntries(categories.map(c=>[c,0]));
    function weightsValid(w){
        return w&&Object.keys(w).length===4&&categories.every(c=>Number.isInteger(w[c])&&w[c]>=0&&w[c]<=100)
            &&categories.reduce((n,c)=>n+w[c],0)===100;
    }
    // Largest remainder, deterministic ties in default category order.
    function allocate(count,w,available=categories){
        if(!Number.isSafeInteger(count)||count<0||!weightsValid(w))throw Error('Invalid question count or weights (must total 100%).');
        const out=empty(),total=available.reduce((n,c)=>n+w[c],0);
        if(!total||!count)return out;
        const ranks=available.filter(c=>w[c]>0).map(c=>{
            const raw=count*w[c]/total;out[c]=Math.floor(raw);return {c,r:raw-out[c]};
        }).sort((a,b)=>b.r-a.r||categories.indexOf(a.c)-categories.indexOf(b.c));
        let remaining=count-categories.reduce((n,c)=>n+out[c],0);
        for(let i=0;i<remaining;i++)out[ranks[i%ranks.length].c]++;
        return out;
    }
    function family(q){
        return String(q.question??'').toLowerCase().replace(/\b\d+(?:\.\d+)?\b/g,'#').replace(/\s+/g,' ').trim()
            +'|'+String(q.image?.src??'');
    }
    function context(group,asOf){
        const week=S.teachingWeek(group,asOf);
        const sorted=[...group.weeks].sort((a,b)=>a.start.localeCompare(b.start));
        const term=week?sorted.filter(w=>w.year===week.year&&w.term===week.term):[];
        const prior=week?sorted.filter(w=>w.end<week.start).at(-1):null;
        return {week,termStart:term[0]?.start??null,termEnd:term.at(-1)?.end??null,prior};
    }
    function baseCategory(item,ctx){
        if(ctx.week && item.releaseDate>=ctx.week.start&&item.releaseDate<=ctx.week.end)return 'current';
        if(ctx.termStart&&item.releaseDate>=ctx.termStart&&item.releaseDate<=ctx.termEnd)return 'earlier';
        return 'previous';
    }
    function inScope(item,scope,ctx,asOf,topic){
        const d=item.releaseDate;
        switch(scope){
            case 'continuous':return item.continuous;
            case 'week':return Boolean(ctx.week&&d>=ctx.week.start&&d<=ctx.week.end);
            case 'fortnight':return Boolean(ctx.week&&((d>=ctx.week.start&&d<=ctx.week.end)||(ctx.prior&&d>=ctx.prior.start&&d<=ctx.prior.end)));
            case 'term':return Boolean(ctx.termStart&&d>=ctx.termStart&&d<=ctx.termEnd);
            case 'year':return d.slice(0,4)===asOf.slice(0,4);
            case 'all':return true;
            case 'topic':return Boolean(topic&&item.bankId===topic.bankId&&item.bankVersion===topic.bankVersion&&item.topicIds.includes(topic.topicId));
            default:return false;
        }
    }
    function clone(x){return JSON.parse(JSON.stringify(x))}
    function select(plan,banks,opts={},rng=Math.random){
        const {group:code,asOf,scope='continuous',difficulty='any',count=20,weights=defaults,targets=[],questionTargets=[],topic=null,exposure={}}=opts;
        if(!scopes.includes(scope)||!difficulties.includes(difficulty)||!(count==='all'||Number.isSafeInteger(count)&&count>=1&&count<=200)||!weightsValid(weights))
            throw Error('Invalid scope, difficulty, question count or weights (must total 100%).');
        if(!Array.isArray(targets)||!Array.isArray(questionTargets)||questionTargets.some(k=>typeof k!=='string'))throw Error('Invalid personal targets.');
        const exactTargets=new Set(questionTargets);
        const eligible=S.eligibility(plan,banks,code,asOf),g=plan.groups.find(x=>x.code===code),ctx=context(g,asOf);
        const index=S.catalog(banks),questionLookup=new Map();
        for(const {bank} of index.values())for(const q of bank.questions)questionLookup.set(key(bank.activityId,bank.version,q.id),q);
        if(scope==='topic'){
            const bank=index.get(topic?.bankId);
            if(!bank||bank.bank.version!==topic.bankVersion||!bank.topics.has(topic.topicId))throw Error('Choose a valid bank version and subsection.');
        }
        const targetSet=new Set(targets.filter(t=>t&&typeof t.bankId==='string'&&typeof t.bankVersion==='string'&&typeof t.topicId==='string')
            .map(t=>topicKey(t.bankId,t.bankVersion,t.topicId)));
        const candidates=eligible.questions.filter(e=>inScope(e,scope,ctx,asOf,topic)).map(e=>{
            const id=key(e.bankId,e.bankVersion,e.questionId),q=questionLookup.get(id);
            return {...e,key:id,question:q,base:baseCategory(e,ctx),personal:exactTargets.has(id)||e.topicIds.some(t=>targetSet.has(topicKey(e.bankId,e.bankVersion,t))),family:family(q),random:rng()};
        }).filter(e=>difficulty==='any'||e.question.difficulty===difficulty);
        const wanted=count==='all'?candidates.length:count;
        const used=new Set(),families=new Set(),usage=new Map(),chosen=[],actual=empty();
        const intended=scope==='continuous'&&count!=='all'?allocate(wanted,weights):null;
        const weighted=Boolean(intended);
        function available(c,unique){
            return candidates.filter(e=>!used.has(e.key)&&(!unique||!families.has(e.family))&&(c==='personal'?e.personal:c===null||e.base===c));
        }
        const exposureOf=e=>{const n=exposure[e.key];return Number.isFinite(n)&&n>=0?n:0};
        const topicUsage=e=>Math.min(...e.topicIds.map(t=>usage.get(topicKey(e.bankId,e.bankVersion,t))??0));
        function pick(c,unique){
            const pool=available(c,unique);
            if(!pool.length)return false;
            pool.sort((a,b)=>Number(families.has(a.family))-Number(families.has(b.family))
                ||topicUsage(a)-topicUsage(b)||exposureOf(a)-exposureOf(b)||a.random-b.random||a.key.localeCompare(b.key));
            const e=pool[0],category=c??e.base;
            used.add(e.key);families.add(e.family);actual[category]++;
            for(const t of e.topicIds){const k=topicKey(e.bankId,e.bankVersion,t);usage.set(k,(usage.get(k)||0)+1)}
            chosen.push({key:e.key,bankId:e.bankId,bankVersion:e.bankVersion,questionId:e.questionId,topicIds:clone(e.topicIds),
                releaseDate:e.releaseDate,releaseWeek:clone(e.releaseWeek),category,question:clone(e.question)});
            return true;
        }
        if(weighted){
            // Reserve personal slots before overlapping age categories consume them.
            const order=['personal','current','earlier','previous'];
            const active=categories.filter(c=>weights[c]>0&&available(c,false).length);
            const quota=allocate(wanted,weights,active);
            for(const c of order)for(let i=0;i<quota[c];i++)if(!pick(c,true))break;
            // Redistribute shortages proportionally to active categories with distinct families first.
            // A category explicitly weighted zero is not used for allocation.
            for(const unique of [true,false]){
                while(chosen.length<wanted){
                    const pools=categories.filter(c=>weights[c]>0&&available(c,unique).length);
                    if(!pools.length)break;
                    const remaining=allocate(wanted-chosen.length,weights,pools);
                    let progress=false;
                    for(const c of order)for(let i=0;i<remaining[c];i++){
                        if(!pick(c,unique))break;progress=true;
                    }
                    if(!progress)break;
                }
            }
        }else{
            for(const unique of [true,false])while(chosen.length<wanted&&pick(null,unique)){}
        }
        // Interleave categories and topic families, rather than showing a category block.
        // Randomised stable order, injectable for deterministic tests.
        for(let i=chosen.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(rng()*(i+1))));[chosen[i],chosen[j]]=[chosen[j],chosen[i]]}
        return {schema:1,scheduleRevision:eligible.scheduleRevision,group:code,asOf,scope,difficulty,requested:wanted,
            eligible:candidates.length,intended,actual,shortfall:Math.max(0,wanted-chosen.length),questions:chosen,
            uniqueFamilies:families.size,calendarWeek:clone(ctx.week)};
    }
    return Object.freeze({defaults,categories,scopes,difficulties,weightsValid,allocate,key,topicKey,family,select});
});
