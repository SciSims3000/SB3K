/* Teacher demo only. Fixed fictional fixture; no browser storage, network or real data path. */
(function(){
    'use strict';
    const M=globalThis.SB3KRetrievalProgress,A=globalThis.SB3KPersonalRetrieval,P=globalThis.SB3KResourcePilot,S=globalThis.SB3KMixedPreview;
    const data=globalThis.SB3KRetrievalProgressFixtures.make(A,S.publicationId,P.VERSION),$=id=>document.getElementById(id);
    const date=d=>d?d.split('-').reverse().join('/'):'—';
    const text=(tag,value,className)=>{const el=document.createElement(tag);el.textContent=value;if(className)el.className=className;return el};
    const opt=(value,label)=>{const o=text('option',label);o.value=value;return o};
    const cell=(row,value,className)=>{const t=text('td',value,className);row.append(t);return t};
    const empty=(body,cols,message)=>{const r=document.createElement('tr'),c=cell(r,message,'empty');c.colSpan=cols;body.append(r)};
    const metric=(label,value,detail)=>{const m=document.createElement('div');m.className='metric';m.append(text('span',label),text('strong',String(value)),text('small',detail));return m};
    let view;
    function targetCount(row){return row.targets.length}
    function dueCount(row){return row.targets.filter(t=>t.isDue).length}
    function checkedCount(row){return row.targets.filter(t=>t.delayed).length}
    function successCount(row){return row.targets.filter(t=>t.delayed&&t.delayed.correct===t.delayed.total).length}
    function render(){
        const query=$('codeFilter').value.trim();
        if(!/^\d{0,5}$/.test(query)){$('error').textContent='Enter up to five digits to find a fictional code.';$('error').hidden=false;return}
        try{view=M.project(data,{classCode:$('classFilter').value,asOf:$('dateFilter').value,query,dueOnly:$('dueOnly').checked});$('error').hidden=true}
        catch{$('error').textContent='The fictional report is unavailable. Reset the filters.';$('error').hidden=false;return}
        const m=view.metrics;
        $('scope').textContent=($('classFilter').value||'All fictional classes')+' · As at '+date(view.asOf)+' · '+m.roster+' rostered learners'+(m.unavailable?' · '+m.unavailable+' unavailable profiles':'')+'. Search and due-only affect the student table only.';
        $('metrics').replaceChildren(
            metric('Learners with practice',m.participants+' / '+m.roster,m.noAttempts+' with no recorded practice'),
            metric('Practice attempts',m.attempts,'Completed fictional sessions'),
            metric('Mapped answers',m.activityItems+m.followupItems,m.activityItems+' practice + '+m.followupItems+' immediate follow-up'),
            metric('Due reviews',m.due,m.dueLearners+' learners to revisit'),
            metric('Successful delayed checks',m.delayed?m.delayedSuccessful+' / '+m.delayed:'—',m.delayed?'Latest check per reviewed learner-concept':'No qualifying delayed evidence'));
        const concepts=$('concepts');concepts.replaceChildren();
        for(const c of view.concepts){
            const r=document.createElement('tr'),heading=cell(r,c.title);heading.append(text('small',c.unit));
            cell(r,String(c.targets));
            const due=cell(r,'');due.append(text('span',String(c.due),c.due?'flag':'neutral'));if(c.partial)due.append(text('small',c.partial+' partial'));
            cell(r,c.targets?c.immediate+' / '+c.targets:'—');
            cell(r,c.delayed?c.delayedSuccessful+' / '+c.delayed+' successful':'Not checked',c.delayed?'':'neutral');
            cell(r,c.dueCodes.length?c.dueCodes.join(', '):'—','codes');
            concepts.append(r);
        }
        const students=$('students');students.replaceChildren();
        if(!view.rows.length)empty(students,8,'No learners match the student filters.');
        for(const row of view.rows){
            const r=document.createElement('tr');
            cell(r,row.code,'codes');cell(r,row.classCode);
            cell(r,row.available?String(row.attempts):'Unavailable');
            cell(r,row.available?row.activityItems+' + '+row.followupItems:'—');
            cell(r,row.available?String(targetCount(row)):'—');
            const due=cell(r,row.available?String(dueCount(row)):'—');
            if(row.available&&dueCount(row)>0){due.replaceChildren(text('span',String(dueCount(row)),'flag'))}
            cell(r,!row.available||!checkedCount(row)?'—':successCount(row)+' / '+checkedCount(row)+' successful');
            const b=text('button','Inspect','textbtn');b.type='button';b.setAttribute('aria-label','Inspect student '+row.code);b.addEventListener('click',()=>detail(row));cell(r,'').append(b);
            students.append(r);
        }
        $('studentCount').textContent=view.rows.length+' displayed of '+m.roster+' fictional learners.';
        const classes=$('classes');classes.replaceChildren();
        for(const c of view.classComparison){
            const r=document.createElement('tr');cell(r,c.classCode);cell(r,c.participants+' / '+c.roster);cell(r,String(c.noAttempts)+(c.unavailable?' ('+c.unavailable+' unavailable)':''));
            cell(r,String(c.activityItems+c.followupItems));cell(r,String(c.dueLearners));cell(r,c.delayed?c.delayedSuccessful+' / '+c.delayed:'—');classes.append(r);
        }
    }
    function evidence(label,record){
        const s=document.createElement('section');s.append(text('h4',label));
        s.append(text('strong',record?record.correct+' / '+record.total:'—'));
        s.append(text('small',record?date(record.date):'No recorded check'));return s;
    }
    function detail(row){
        $('detailTitle').textContent='Student '+row.code;$('detailContext').textContent=row.classCode+' · '+date(view.asOf);
        const body=$('detailBody');body.replaceChildren();
        if(!row.available){body.append(text('p','This fictional profile is invalid or unavailable. No results have been inferred.'))}
        else{
            const tiles=document.createElement('div');tiles.className='detail-cards';
            for(const [label,value] of [['Practice attempts',row.attempts],['Mapped practice answers',row.activityItems],['Immediate follow-up answers',row.followupItems]]){
                const d=document.createElement('div');d.append(text('span',label),text('strong',String(value)));tiles.append(d);
            }
            body.append(tiles);
            if(!row.attempts)body.append(text('p','No practice has been recorded by the selected date. This is not a low score.'));
            else if(!row.targets.length)body.append(text('p',row.activityItems?'No substantial gap has triggered a reviewed concept target. This is not a mastery judgement.':'Practice is recorded, but none of its answers are mapped to the six reviewed concepts.'));
            for(const t of row.targets){
                const card=document.createElement('article');card.className='detail-target';card.append(text('h3',t.title+' · '+t.unit));
                card.append(text('p',t.status+' · Next review '+date(t.due),t.isDue?'flag':'good'));
                const e=document.createElement('div');e.className='evidence';e.append(evidence('Initial gap',t.initial),evidence('Immediate follow-up',t.immediate),evidence('Latest delayed review',t.delayed));card.append(e);
                if(t.pending)card.append(text('p',t.pending+' distinct delayed answer'+(t.pending===1?'':'s')+' pending; a qualifying delayed check needs at least two.'));
                body.append(card);
            }
            if(row.timeline.length){
                const section=document.createElement('section');section.className='timeline';section.append(text('h3','Recorded practice history'));
                const scroll=document.createElement('div');scroll.className='scroll';const table=document.createElement('table'),head=document.createElement('thead'),hr=document.createElement('tr');
                for(const h of ['Date','Context','Mapped correct / answered']){const th=text('th',h);th.scope='col';hr.append(th)}
                head.append(hr);table.append(head);const tbody=document.createElement('tbody');
                for(const e of row.timeline){const r=document.createElement('tr');cell(r,date(e.date));cell(r,e.kind==='followup'?'Immediate follow-up: '+e.concept:'Practice activity');cell(r,e.total?e.correct+' / '+e.total:'No mapped answers');tbody.append(r)}
                table.append(tbody);scroll.append(table);section.append(scroll);body.append(section);
            }
        }
        $('detail').showModal();
    }
    const start=M.project(data);
    $('classFilter').replaceChildren(opt('','All fictional classes'),...start.classes.map(c=>opt(c,c)));
    $('dateFilter').replaceChildren(...M.dates.map(d=>opt(d,date(d))));$('dateFilter').value=start.asOf;
    for(const id of ['classFilter','dateFilter','dueOnly'])$(id).addEventListener('change',render);
    $('codeFilter').addEventListener('input',render);
    $('reset').addEventListener('click',()=>{$('classFilter').value='';$('dateFilter').value=start.asOf;$('codeFilter').value='';$('dueOnly').checked=false;render()});
    $('close').addEventListener('click',()=>$('detail').close());
    render();
})();
