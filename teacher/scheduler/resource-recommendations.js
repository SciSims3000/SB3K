/* Fictional 7.1 resource pilot. No private URLs, student identifiers, or receiver access. */
(function(root,factory){
    if(typeof module==='object'&&module.exports)module.exports=factory(require('./scheduler.js'),require('./retrieval.js'));
    else root.SB3KResourcePilot=factory(root.ReleaseScheduler,root.ContinuousRetrieval);
})(typeof globalThis!=='undefined'?globalThis:this,(S,R)=>{
    'use strict';
    const BANK='year7-universe-revision', VERSION='1.2';
    const BASE='https://scisims3000.github.io/SciSims/';
    // Exact question-ID review of the pinned bank, not inference from broad framework tags.
    // Resource IDs here identify public simulation candidates, not approved school resources.
    const concepts=Object.freeze([
        {id:'fair-testing',unit:'7.1.1',title:'Fair testing and variables',pages:'13–19',section:'Safety with chemicals; Balloon Rocket (written variables and reflection)',questions:['q4','q24','q34','q135','q146'],resource:{id:'pilot-variables',title:'Experimental Variables Sorter',path:'WorkingScientifically/Variables/',task:'Identify the changed, measured and controlled variables in new examples.'}},
        {id:'solar-models',unit:'7.1.6',title:'Solar System models and evidence',pages:'34–37',section:'Our Solar System: compare and explain',questions:['q5','q9','q39'],resource:{id:'pilot-solar-models',title:'Solar System Model Showdown',path:'EarthSims/SolarSystemShowdown/',task:'Compare Earth-centred and Sun-centred models using observations as evidence.'}},
        {id:'earth-motion',unit:'7.1.7',title:'Earth’s motion and observable patterns',pages:'38–41',section:'Rotation, revolution and prediction',questions:['q6','q41','q128','q139','q140','q144'],resource:{id:'pilot-earth-motion',title:'Earth in Motion',path:'EarthSims/EarthInMotion/',task:'Change rotation, date or tilt and explain the resulting pattern.'}},
        {id:'moon-phases',unit:'7.1.8',title:'Moonlight and lunar phases',pages:'42–45',section:'Phases of the Moon',questions:['q26','q125','q138','q49'],resource:{id:'pilot-moon-phases',title:'Moon Phase Laboratory',path:'EarthSims/MoonPhaseLab/',task:'Compare the view from Earth with the illuminated half of the Moon.'}},
        {id:'eclipses',unit:'7.1.8',title:'Solar and lunar eclipses',pages:'42–45',section:'Model both eclipses',questions:['q28','q29','q43','q148'],resource:{id:'pilot-eclipses',title:'Eclipse Laboratory',path:'EarthSims/EclipseLab/',task:'Change the alignment and orbital inclination; explain when each eclipse occurs.'}},
        {id:'data-analysis',unit:'7.1.19',title:'Recording and interpreting data',pages:'90–92',section:'Choosing representations and checking sources; Connected investigation 6',questions:['q22','q25','q40','q147'],resource:{id:'pilot-data',title:'Moon Phase Laboratory',path:'EarthSims/MoonPhaseLab/',task:'Record observations with units and identify a pattern. Use the workbook practice datasets to choose a graph.'}}
    ].map(c=>Object.freeze({...c,questions:Object.freeze(c.questions),resource:Object.freeze(c.resource)})));
    // Explicit fictional release-unit permission, in addition to the existing bank scheduler.
    const unitReleases=Object.freeze(Object.fromEntries(['7.1.1','7.1.6','7.1.7','7.1.8','7.1.19'].map(u=>[u,'2027-02-01'])));
    const key=(source,id)=>R.key(source.bankId,source.bankVersion,id);
    const clone=v=>JSON.parse(JSON.stringify(v));
    function context(schedule,banks,group,asOf,releases=unitReleases){
        if(group!=='TEST')throw Error('Resource pilot is restricted to fictional TEST practice.');
        const eligible=S.eligibility(schedule,banks,group,asOf);
        const bank=banks.find(b=>b.activityId===BANK&&b.version===VERSION);
        if(!bank)throw Error('Resource pilot requires the reviewed 7.1 bank version.');
        const bankQuestions=new Map(bank.questions.map(q=>[q.id,q]));
        const byId=new Map();
        for(const e of eligible.questions){
            if(e.bankId!==BANK||e.bankVersion!==VERSION)continue;
            const q=bankQuestions.get(e.questionId);
            if(q?.type==='mcq'&&Array.isArray(q.options)&&q.options.includes(q.answer))byId.set(q.id,{...e,question:q});
        }
        return {eligible,byId,concepts:concepts.filter(c=>Object.hasOwn(releases,c.unit)&&S.validDate(releases[c.unit])&&releases[c.unit]<=asOf)};
    }
    function shuffled(items,rng){
        const out=[...items];
        for(let i=out.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(rng()*(i+1))));[out[i],out[j]]=[out[j],out[i]]}
        return out;
    }
    function selectPilot(ctx,publicationId,rng=Math.random){
        // Two distinct questions per released concept, leaving unseen items for a retry.
        const candidates=ctx.concepts.flatMap(c=>shuffled(c.questions.filter(id=>ctx.byId.has(id)),rng).slice(0,2));
        const questions=shuffled(candidates,rng).map(id=>{
            const e=ctx.byId.get(id);
            return {...clone(e),key:R.key(e.bankId,e.bankVersion,e.questionId),category:'previous'};
        });
        if(!questions.length)throw Error('No released resource-pilot questions.');
        const actual={current:0,earlier:0,previous:questions.length,personal:0};
        return {publicationId,scheduleRevision:ctx.eligible.scheduleRevision,asOf:ctx.eligible.asOf,scope:'all',difficulty:'any',requested:ctx.concepts.length*2,actual,weights:clone(R.defaults),questions};
    }
    function evidence(ctx,questions,responses){
        if(!Array.isArray(questions)||!Array.isArray(responses))return new Map();
        const served=new Map(),allowed=new Set(ctx.concepts.flatMap(c=>c.questions));
        for(const q of questions){
            if(!q?.source||typeof q.id!=='string')continue;
            if(!allowed.has(q.id)||q.source.bankId!==BANK||q.source.bankVersion!==VERSION)continue;
            const e=ctx.byId.get(q.id);
            if(e&&q.question===e.question.question&&q.source.releaseDate===e.releaseDate)
                served.set(key(q.source,q.id),e);
        }
        const observed=new Map();
        for(const answer of responses){
            if(!answer?.source||answer.timedOut===true||answer.selectedAnswer==='[Time expired]'||typeof answer.isCorrect!=='boolean')continue;
            const id=key(answer.source,answer.questionId),e=served.get(id);
            if(!e||answer.questionText!==e.question.question||answer.source.releaseDate!==e.releaseDate||!e.question.options.includes(answer.selectedAnswer))continue;
            // Recompute correctness from the reviewed question, not a supplied percentage.
            if(!observed.has(e.questionId))observed.set(e.questionId,answer.selectedAnswer===e.question.answer);
        }
        return observed;
    }
    function recommendations(ctx,questions,responses,{limit=3,retryCount=5,rng=Math.random}={}){
        if(!Array.isArray(questions)||!Array.isArray(responses))return [];
        const observed=evidence(ctx,questions,responses);
        const seenFamilies=new Set(questions.filter(q=>q&&typeof q.question==='string').map(R.family));
        const ranked=[];
        for(const c of ctx.concepts){
            const evidence=c.questions.filter(id=>observed.has(id));
            const misses=evidence.filter(id=>!observed.get(id)).length;
            if(misses<2||misses/evidence.length<=0.25)continue;
            const families=new Set(seenFamilies);
            const retry=[];
            for(const id of shuffled(c.questions,rng)){
                const e=ctx.byId.get(id);
                if(!e||families.has(R.family(e.question)))continue;
                families.add(R.family(e.question));
                retry.push(clone(e.question));
                if(retry.length>=retryCount)break;
            }
            ranked.push({id:c.id,unit:c.unit,title:c.title,pages:c.pages,section:c.section,attempted:evidence.length,
                correct:evidence.length-misses,misses,resource:{id:c.resource.id,title:c.resource.title,url:BASE+c.resource.path,task:c.resource.task},retry});
        }
        return ranked.sort((a,b)=>b.misses/b.attempted-a.misses/a.attempted||b.misses-a.misses||a.id.localeCompare(b.id)).slice(0,limit);
    }
    return Object.freeze({BANK,VERSION,concepts,unitReleases,context,selectPilot,evidence,recommendations,shuffled});
});
