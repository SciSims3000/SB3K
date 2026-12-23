/* SB3K release scheduler v1. Pure eligibility model; no server access or student data. */
(function(root,factory){
    const model=factory();
    if(typeof module==='object'&&module.exports)module.exports=model;
    else root.ReleaseScheduler=model;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
    'use strict';
    const SCHEMA=1, ZONE='Australia/Sydney';
    const statuses=['scheduled','released','held','archived'];
    const groupCode=/^TEST(?:-[A-Z0-9]{1,12})?$/;
    const versionText=v=>typeof v==='string'&&v.length>0&&v.length<=40;
    const validDate=value=>{
        if(typeof value!=='string'||!/^20\d\d-\d\d-\d\d$/.test(value))return false;
        const date=new Date(value+'T00:00:00Z');
        return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
    };
    function today(now=new Date()){
        const parts=new Intl.DateTimeFormat('en-AU',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
        const part=type=>parts.find(p=>p.type===type).value;
        return part('year')+'-'+part('month')+'-'+part('day');
    }
    function questionTopics(q){
        const tags=(q.curriculum||[]).filter(t=>typeof t?.id==='string'&&t.id&&typeof t.name==='string'&&t.name);
        const specific=tags.filter(t=>!/^SCI-\d+\./.test(t.id));
        const picked=specific.length?specific:tags;
        return [...new Map(picked.map(t=>[t.id,{id:t.id,name:t.name}])).values()];
    }
    function catalog(banks){
        const index=new Map();
        for(const bank of banks){
            if(!bank?.activityId||!versionText(bank.version)||!Array.isArray(bank.questions)
               ||bank.mode!=='practice'||bank.settings?.fixedQuestionSet===true)continue;
            if(index.has(bank.activityId))throw Error('Duplicate bank '+bank.activityId);
            const topics=new Map(),ids=new Set();
            for(const q of bank.questions){
                if(typeof q.id!=='string'||!q.id||ids.has(q.id))throw Error('Missing or duplicate question ID in '+bank.activityId);
                ids.add(q.id);
                for(const t of questionTopics(q))topics.set(t.id,t.name);
            }
            index.set(bank.activityId,{bank,topics});
        }
        return index;
    }
    const blank=()=>({schema:SCHEMA,revision:1,groups:[]});
    const rowKey=r=>JSON.stringify([r.bankId,r.topicId]);
    const weekKey=w=>JSON.stringify([w.year,w.term,w.week]);
    function validate(plan,banks){
        const errors=[];
        if(!plan||plan.schema!==SCHEMA||!Number.isSafeInteger(plan.revision)||plan.revision<1||!Array.isArray(plan.groups))return ['Unsupported schedule format or revision.'];
        const index=catalog(banks),groups=new Set();
        for(const g of plan.groups){
            const label=String(g?.code||'group');
            if(!g||!groupCode.test(g.code)||groups.has(g.code)||g.yearLevel!=='Year 7'||!Array.isArray(g.weeks)||!Array.isArray(g.releases)){
                errors.push(label+': use unique synthetic TEST or TEST-A codes and Year 7 schedules.');continue;
            }
            groups.add(g.code);
            const seenWeeks=new Set(),validWeeks=[];
            for(const w of g.weeks){
                if(!w||!Number.isInteger(w.year)||w.year<2000||w.year>2099||!Number.isInteger(w.term)||w.term<1||w.term>4
                   ||!Number.isInteger(w.week)||w.week<1||w.week>20||!validDate(w.start)||!validDate(w.end)
                   ||w.start>w.end||+w.start.slice(0,4)!==w.year||+w.end.slice(0,4)!==w.year
                   ||seenWeeks.has(weekKey(w))){errors.push(label+': invalid or duplicate teaching week.');continue;}
                seenWeeks.add(weekKey(w));validWeeks.push(w);
            }
            validWeeks.sort((a,b)=>a.start.localeCompare(b.start));
            for(let i=1;i<validWeeks.length;i++){
                const a=validWeeks[i-1],b=validWeeks[i];
                if(a.end>=b.start)errors.push(label+': teaching weeks overlap.');
                if(a.year===b.year&&(a.term>b.term||a.term===b.term&&a.week>=b.week))errors.push(label+': term/week numbers do not follow date order.');
            }
            const seenRows=new Set();
            for(const r of g.releases){
                if(!r||!statuses.includes(r.status)||!validDate(r.date)||typeof r.continuous!=='boolean'||seenRows.has(rowKey(r))){
                    errors.push(label+': invalid or duplicate release row.');continue;
                }
                seenRows.add(rowKey(r));
                const entry=index.get(r.bankId);
                if(!entry||entry.bank.yearLevel!==g.yearLevel||!entry.topics.has(r.topicId)){
                    errors.push(label+': unknown or incompatible bank/subsection '+String(r.bankId)+' / '+String(r.topicId));continue;
                }
                if(r.bankVersion!==entry.bank.version)errors.push(label+': stale bank version for '+entry.bank.title+'; review before using its schedule.');
            }
        }
        return errors;
    }
    function teachingWeek(group,date){
        if(!validDate(date))throw Error('Invalid preview date.');
        return group.weeks.find(w=>w.start<=date&&w.end>=date)||null;
    }
    function eligibility(plan,banks,code,date){
        if(!validDate(date))throw Error('Invalid preview date.');
        const errors=validate(plan,banks);
        if(errors.length)throw Error(errors.join('\n'));
        const group=plan.groups.find(g=>g.code===code);
        if(!group)throw Error('Unknown synthetic class.');
        const rows=new Map(group.releases.map(r=>[rowKey(r),r]));
        const isReleased=r=>r&&['scheduled','released'].includes(r.status)&&r.date<=date;
        const questions=[];
        for(const {bank} of catalog(banks).values()){
            if(bank.yearLevel!==group.yearLevel)continue;
            for(const q of bank.questions){
                if(q.retired===true||q.archived===true||q.disabled===true)continue;
                const tags=questionTopics(q);
                const matching=tags.map(t=>rows.get(rowKey({bankId:bank.activityId,topicId:t.id})));
                // Fail closed for multi-topic questions: every fine-grained topic must be released.
                if(!tags.length||!matching.every(isReleased))continue;
                const releaseDate=matching.reduce((latest,r)=>r.date>latest?r.date:latest,'');
                questions.push({bankId:bank.activityId,bankVersion:bank.version,questionId:q.id,
                    topicIds:tags.map(t=>t.id),releaseDate,releaseWeek:teachingWeek(group,releaseDate),
                    continuous:matching.every(r=>r.continuous)});
            }
        }
        return {schema:SCHEMA,scheduleRevision:plan.revision,group:code,asOf:date,week:teachingWeek(group,date),
            questions,counts:{available:questions.length,continuous:questions.filter(q=>q.continuous).length}};
    }
    function rowStatus(row,date){
        if(!validDate(date))throw Error('Invalid preview date.');
        if(row.status==='held'||row.status==='archived')return row.status;
        return row.date<=date?'available':'not yet released';
    }
    return Object.freeze({SCHEMA,ZONE,statuses,validDate,today,questionTopics,catalog,blank,validate,teachingWeek,eligibility,rowStatus,rowKey,weekKey});
});
