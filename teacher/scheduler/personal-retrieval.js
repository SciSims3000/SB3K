/* Fictional, consented, same-tab retrieval history. No student data or receiver access. */
(function(root,factory){
    if(typeof module==='object'&&module.exports)module.exports=factory(require('./resource-recommendations.js'),require('./retrieval.js'),require('./student-preview.js'));
    else root.SB3KPersonalRetrieval=factory(root.SB3KResourcePilot,root.ContinuousRetrieval,root.SB3KMixedPreview);
})(typeof globalThis!=='undefined'?globalThis:this,(P,R,M)=>{
    'use strict';
    const BASE='sb3k-synthetic-retrieval-v1:', MAX_EVENTS=160;
    const validCode=code=>typeof code==='string'&&/^000[0-9]{2}$/.test(code);
    const validSession=id=>typeof id==='string'&&/^SB3K-\d{8}-[A-Z0-9]{1,40}$/.test(id);
    const byConcept=new Map(P.concepts.map(c=>[c.id,c]));
    const ids=new Set(P.concepts.flatMap(c=>c.questions));
    const clone=v=>JSON.parse(JSON.stringify(v));
    const addDays=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
    const initial=code=>({schema:1,publication:M.publicationId,bankVersion:P.VERSION,code,events:[]});
    function valid(profile,code){
        if(!validCode(code)||profile?.schema!==1||profile.code!==code||profile.publication!==M.publicationId||profile.bankVersion!==P.VERSION||!Array.isArray(profile.events)||profile.events.length>MAX_EVENTS)return false;
        const seen=new Set(),activities=new Map();let last='';
        for(const event of profile.events){
            if(!event||!validSession(event.session)||!M.dates.includes(event.date)||event.date<last||!['activity','followup'].includes(event.kind)||!Array.isArray(event.items)||event.items.length>ids.size)return false;
            const concept=event.kind==='followup'?byConcept.get(event.concept):null;
            const id=event.session+(event.kind==='followup'?'/'+event.concept:'');
            if(seen.has(id)||event.kind==='followup'&&(!concept||activities.get(event.session)!==event.date||event.items.length===0))return false;
            if(event.kind==='activity'){if(event.concept!==undefined)return false;activities.set(event.session,event.date)}
            const unique=new Set();
            for(const item of event.items){
                if(!Array.isArray(item)||item.length!==2||!ids.has(item[0])||typeof item[1]!=='boolean'||unique.has(item[0])||concept&&!concept.questions.includes(item[0]))return false;
                unique.add(item[0]);
            }
            seen.add(id);last=event.date;
        }
        return true;
    }
    function read(storage,code){
        if(!validCode(code))throw Error('Fictional learner code required.');
        const raw=storage.getItem(BASE+code);
        if(raw===null)return initial(code);
        let profile;try{profile=JSON.parse(raw)}catch{throw Error('Stored preview history is unreadable; clear it first.')}
        if(!valid(profile,code))throw Error('Stored preview history is invalid or incompatible; clear it first.');
        return profile;
    }
    function save(storage,profile){
        if(!valid(profile,profile?.code))throw Error('Invalid fictional retrieval history.');
        storage.setItem(BASE+profile.code,JSON.stringify(profile));
    }
    function clear(storage){
        // Clear all pilot histories from this tab, without touching unrelated SB3K keys.
        for(let i=storage.length-1;i>=0;i--){const k=storage.key(i);if(k?.startsWith(BASE))storage.removeItem(k)}
    }
    function append(profile,event){
        if(!valid(profile,profile?.code))throw Error('Invalid fictional retrieval history.');
        const match=profile.events.find(e=>e.session===event.session&&e.kind===event.kind&&e.concept===event.concept);
        if(match)return profile; // idempotent refresh/retry; first recorded evidence remains authoritative
        if(profile.events.length>=MAX_EVENTS)throw Error('Preview history is full; clear it to continue.');
        const next={...profile,events:[...profile.events,clone(event)]};
        if(!valid(next,profile.code))throw Error('Choose a date on or after the last recorded practice.');
        return next;
    }
    function recordActivity(profile,ctx,session,questions,responses){
        const observed=P.evidence(ctx,questions,responses);
        return append(profile,{kind:'activity',session,date:ctx.eligible.asOf,items:[...observed]});
    }
    function recordFollowup(profile,ctx,session,rec,answers){
        const c=ctx.concepts.find(x=>x.id===rec?.id);
        const original=profile.events.find(e=>e.session===session&&e.kind==='activity');
        const state=derive(profile,ctx.eligible.asOf);
        if(!c||!original||original.date!==ctx.eligible.asOf||!state.targets[c.id]||!Array.isArray(answers)||!Array.isArray(rec.retry)||!rec.retry.length||answers.length!==rec.retry.length)throw Error('Complete the issued follow-up for this attempt.');
        const seen=new Set(),items=[];
        for(const answer of answers){
            const q=rec.retry.find(q=>q.id===answer?.id),e=ctx.byId.get(answer?.id);
            if(!q||!e||q.question!==e.question.question||!c.questions.includes(q.id)||seen.has(q.id)||original.items.some(([id])=>id===q.id)||!e.question.options.includes(answer.selected))throw Error('Unrecognised follow-up answer.');
            seen.add(q.id);items.push([q.id,answer.selected===e.question.answer]);
        }
        return append(profile,{kind:'followup',session,date:ctx.eligible.asOf,concept:c.id,items});
    }
    function derive(profile,asOf){
        if(!valid(profile,profile?.code)||!M.dates.includes(asOf))throw Error('Invalid preview history or date.');
        const targets={},exposure={};
        for(const e of profile.events){
            if(e.date>asOf)break;
            for(const [id] of e.items){const k=R.key(P.BANK,P.VERSION,id);exposure[k]=(exposure[k]||0)+1}
            for(const c of P.concepts){
                const items=e.items.filter(([id])=>c.questions.includes(id));
                if(!items.length)continue;
                const correct=items.filter(x=>x[1]).length,misses=items.length-correct;
                const gap=misses>=2&&misses/items.length>0.25;
                let t=targets[c.id];
                if(e.kind==='followup'){
                    if(t&&e.concept===c.id)t.immediate={date:e.date,correct,total:items.length};
                    continue; // never evidence of retention
                }
                if(!t){
                    if(!gap)continue;
                    t=targets[c.id]={id:c.id,initial:{date:e.date,correct,total:items.length},immediate:null,delayed:null,interval:7,due:addDays(e.date,7),pending:{},outcome:'scheduled'};
                    continue;
                }
                if(e.date<t.due){
                    // A new substantial gap warrants a fresh short interval; an early correct answer does not prove retention.
                    if(gap){t.interval=7;t.due=addDays(e.date,7);t.pending={};t.outcome='scheduled';}
                    continue;
                }
                for(const [id,right] of items)if(!Object.hasOwn(t.pending,id))t.pending[id]=right;
                const checks=Object.values(t.pending);
                if(checks.length<2){t.outcome='partial';continue}
                const passed=checks.every(Boolean);
                t.delayed={date:e.date,correct:checks.filter(Boolean).length,total:checks.length};
                t.interval=passed?Math.min(28,t.interval*2):7;
                t.due=addDays(e.date,t.interval);t.pending={};t.outcome=passed?'retained-on-review':'review-again';
            }
        }
        return {targets,exposure,lastDate:profile.events.at(-1)?.date??null};
    }
    function due(profile,ctx){
        const state=derive(profile,ctx.eligible.asOf),keys=[],exposure={...state.exposure};
        for(const c of ctx.concepts){
            const t=state.targets[c.id];
            if(!t||t.due>ctx.eligible.asOf)continue;
            // Pending distinct items already observed in this cycle are excluded from personal slots.
            for(const id of c.questions)if(ctx.byId.has(id)&&!Object.hasOwn(t.pending,id))keys.push(R.key(P.BANK,P.VERSION,id));
        }
        return {keys,exposure,state};
    }
    return Object.freeze({BASE,MAX_EVENTS,validCode,valid,initial,read,save,clear,recordActivity,recordFollowup,derive,due});
});
