/* Pure projection of the synthetic personal-retrieval ledger. No storage, network or authentication. */
(function(root,factory){
    if(typeof module==='object'&&module.exports)module.exports=factory(require('../scheduler/personal-retrieval.js'),require('../scheduler/resource-recommendations.js'),require('../scheduler/student-preview.js'));
    else root.SB3KRetrievalProgress=factory(root.SB3KPersonalRetrieval,root.SB3KResourcePilot,root.SB3KMixedPreview);
})(typeof globalThis!=='undefined'?globalThis:this,(A,P,M)=>{
    'use strict';
    const concepts=P.concepts,dates=M.dates;
    const classPattern=/^TEST-[A-Z]$/;
    const sum=(rows,f)=>rows.reduce((n,row)=>n+f(row),0);
    function validate(data){
        if(!Array.isArray(data?.roster)||!Array.isArray(data?.profiles)||data.roster.length>100||data.profiles.length>100)throw Error('A bounded fictional roster and profiles are required.');
        const roster=new Map();
        for(const row of data.roster){
            if(!A.validCode(row?.code)||!classPattern.test(row?.classCode)||roster.has(row.code))throw Error('Invalid or duplicate fictional roster identity.');
            roster.set(row.code,row);
        }
        const profiles=new Map();
        for(const p of data.profiles){
            if(!A.validCode(p?.code)||!roster.has(p.code)||profiles.has(p.code))throw Error('Unregistered or duplicate fictional profile.');
            profiles.set(p.code,p);
        }
        return {roster,profiles};
    }
    function timeline(events){
        return events.map(e=>({date:e.date,kind:e.kind,concept:e.kind==='followup'?concepts.find(c=>c.id===e.concept)?.title:null,
            correct:e.items.filter(x=>x[1]).length,total:e.items.length}));
    }
    function targetRows(state,asOf){
        return concepts.filter(c=>state.targets[c.id]).map(c=>{
            const t=state.targets[c.id],due=t.due<=asOf,pending=Object.keys(t.pending).length;
            const status=due?(pending?'Partial delayed evidence':t.due===asOf?'Due today':'Overdue')
                :t.outcome==='retained-on-review'?'Successful delayed review'
                :t.outcome==='review-again'?'Further practice scheduled':'Review scheduled';
            return {id:c.id,title:c.title,unit:c.unit,initial:t.initial,immediate:t.immediate,delayed:t.delayed,
                due:t.due,isDue:due,pending,status,interval:t.interval};
        }).sort((a,b)=>Number(b.isDue)-Number(a.isDue)||a.due.localeCompare(b.due)||a.title.localeCompare(b.title));
    }
    function learner(row,profile,asOf){
        if(profile&&!A.valid(profile,row.code))return {...row,available:false,attempts:null,activityItems:null,followupItems:null,targets:[],timeline:[],lastDate:null};
        const events=(profile?.events??[]).filter(e=>e.date<=asOf),activities=events.filter(e=>e.kind==='activity'),followups=events.filter(e=>e.kind==='followup');
        const state=profile?A.derive(profile,asOf):{targets:{}};
        return {...row,available:true,attempts:activities.length,activityItems:sum(activities,e=>e.items.length),
            followupItems:sum(followups,e=>e.items.length),targets:targetRows(state,asOf),timeline:timeline(events),
            lastDate:events.at(-1)?.date??null};
    }
    function summary(rows){
        const usable=rows.filter(r=>r.available),targets=usable.flatMap(r=>r.targets);
        return {roster:rows.length,unavailable:rows.length-usable.length,participants:usable.filter(r=>r.attempts>0).length,
            noAttempts:usable.filter(r=>r.attempts===0).length,attempts:sum(usable,r=>r.attempts),
            activityItems:sum(usable,r=>r.activityItems),followupItems:sum(usable,r=>r.followupItems),
            scheduled:targets.length,due:targets.filter(t=>t.isDue).length,dueLearners:usable.filter(r=>r.targets.some(t=>t.isDue)).length,
            immediate:targets.filter(t=>t.immediate!==null).length,delayed:targets.filter(t=>t.delayed!==null).length,
            delayedSuccessful:targets.filter(t=>t.delayed&&t.delayed.correct===t.delayed.total).length,
            partial:targets.filter(t=>t.pending>0).length};
    }
    function project(data,{asOf=dates[3],classCode='',query='',dueOnly=false}={}){
        if(!dates.includes(asOf)||typeof classCode!=='string'||typeof query!=='string'||!/^\d{0,5}$/.test(query)||typeof dueOnly!=='boolean')throw Error('Invalid preview filters.');
        const {roster,profiles}=validate(data),classes=[...new Set([...roster.values()].map(r=>r.classCode))].sort();
        if(classCode&&!classes.includes(classCode))throw Error('Unknown fictional class.');
        const classRows=[...roster.values()].filter(r=>!classCode||r.classCode===classCode).map(r=>learner(r,profiles.get(r.code),asOf));
        const metrics=summary(classRows);
        const visible=classRows.filter(r=>(!query||r.code.includes(query))&&(!dueOnly||r.targets.some(t=>t.isDue)))
            .sort((a,b)=>a.code.localeCompare(b.code));
        const conceptRows=concepts.map(c=>{
            const matches=classRows.filter(r=>r.available).flatMap(r=>r.targets.filter(t=>t.id===c.id).map(t=>({...t,code:r.code})));
            return {id:c.id,title:c.title,unit:c.unit,targets:matches.length,due:matches.filter(t=>t.isDue).length,
                immediate:matches.filter(t=>t.immediate!==null).length,delayed:matches.filter(t=>t.delayed!==null).length,
                delayedSuccessful:matches.filter(t=>t.delayed&&t.delayed.correct===t.delayed.total).length,
                partial:matches.filter(t=>t.pending>0).length,
                dueCodes:matches.filter(t=>t.isDue).map(t=>t.code).sort()};
        }).sort((a,b)=>b.due-a.due||b.targets-a.targets||a.title.localeCompare(b.title));
        return {asOf,classes,metrics,rows:visible,concepts:conceptRows,
            classComparison:classes.filter(c=>!classCode||c===classCode).map(c=>({classCode:c,...summary(classRows.filter(r=>r.classCode===c))}))};
    }
    return Object.freeze({project,dates});
});
