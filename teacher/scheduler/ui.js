'use strict';
const S=ReleaseScheduler,$=id=>document.getElementById(id),KEY='sb3k.release-scheduler.v1';
let banks=[],index,plan=S.blank(),active='',dirty=false;
const copy=x=>JSON.parse(JSON.stringify(x));
function message(text,error=false){$('message').textContent=text;$('message').className=error?'error':''}
function option(value,label){const o=document.createElement('option');o.value=value;o.textContent=label;return o}
function addOptions(el,items,selected){el.replaceChildren(...items.map(([v,l])=>option(v,l)));if(items.some(([v])=>v===selected))el.value=selected}
function displayDate(d){return S.validDate(d)?d.split('-').reverse().join('/'):String(d||'')}
const group=()=>plan.groups.find(g=>g.code===active);
function cell(row,v){const td=document.createElement('td');td.textContent=v;row.append(td);return td}
function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b}
function row(body,values){const tr=document.createElement('tr');for(const v of values)cell(tr,v);body.append(tr);return tr}
function update(fn){fn();dirty=true;render();message('Unsaved local changes.')}
function refreshTopic(selected){const e=index.get($('bank').value);addOptions($('topic'),e?[...e.topics].sort((a,b)=>a[1].localeCompare(b[1])):[],selected)}
function render(){
    addOptions($('group'),plan.groups.map(g=>[g.code,g.code]),active);
    active=$('group').value;
    $('revision').textContent='Schedule revision '+plan.revision+(dirty?' · unsaved':'');
    const g=group();$('groupEditor').hidden=!g;
    $('weeks').replaceChildren();$('releases').replaceChildren();$('bankPreview').replaceChildren();
    if(!g)return;
    addOptions($('bank'),[...index].filter(([,e])=>e.bank.yearLevel===g.yearLevel).map(([id,e])=>[id,e.bank.title]),$('bank').value);
    refreshTopic($('topic').value);
    const asOf=$('asOf').value;
    for(const w of [...g.weeks].sort((a,b)=>String(a.start).localeCompare(String(b.start)))){
        const tr=row($('weeks'),[w.year,w.term,w.week,displayDate(w.start)+' – '+displayDate(w.end)]);
        const td=cell(tr,'');td.append(button('Edit',()=>{for(const k of ['year','term','week','start','end'])$(k).value=w[k]}),button('Remove',()=>update(()=>{g.weeks=g.weeks.filter(x=>x!==w)})));
    }
    for(const r of g.releases){
        const e=index.get(r.bankId);
        const tr=row($('releases'),[e?.bank.title||r.bankId,e?.topics.get(r.topicId)||r.topicId,displayDate(r.date),
            S.validDate(asOf)?S.rowStatus(r,asOf):r.status,r.continuous?'Included':'Excluded']);
        const td=cell(tr,'');
        td.append(button('Edit',()=>{$('bank').value=r.bankId;refreshTopic(r.topicId);$('releaseDate').value=r.date;$('status').value=r.status;$('continuous').value=r.continuous?'yes':'no';$('releaseDate').focus()}),
        button(r.status==='held'?'Resume schedule':'Hold',()=>update(()=>{r.status=r.status==='held'?'scheduled':'held'})),
        button('Remove',()=>update(()=>{g.releases=g.releases.filter(x=>x!==r)})));
    }
    const errors=S.validate(plan,banks);
    $('validation').textContent=errors.join('\n');$('preview').hidden=!!errors.length||!S.validDate(asOf);
    $('save').disabled=!!errors.length;$('export').disabled=!!errors.length;
    if($('preview').hidden){$('calendarStatus').textContent='Resolve validation errors or set a valid preview date.';return}
    const p=S.eligibility(plan,banks,g.code,asOf);
    $('calendarStatus').textContent=p.week?'Term '+p.week.term+', Week '+p.week.week+' · '+displayDate(asOf):displayDate(asOf)+' · outside configured teaching weeks (e.g. a break).';
    $('available').textContent=p.counts.available;$('eligible').textContent=p.counts.continuous;
    const counts=new Map();
    for(const q of p.questions){const n=counts.get(q.bankId)||[0,0];n[0]++;n[1]+=Number(q.continuous);counts.set(q.bankId,n)}
    $('bankCount').textContent=counts.size;
    for(const [id,n] of counts){const e=index.get(id);row($('bankPreview'),[e.bank.title+' (v'+e.bank.version+')',...n])}
}
function sample(){
    const weeks=[{year:2027,term:1,week:1,start:'2027-02-01',end:'2027-02-05'},{year:2027,term:1,week:2,start:'2027-02-08',end:'2027-02-12'},{year:2027,term:1,week:3,start:'2027-02-15',end:'2027-02-19'},{year:2027,term:2,week:1,start:'2027-05-03',end:'2027-05-07'}];
    const universe=index.get('year7-universe-revision'),forces=index.get('year7-forces-revision');
    if(!universe||!forces){message('Sample banks are unavailable.',true);return}
    const release=(e,id,date,status='scheduled')=>({bankId:e.bank.activityId,bankVersion:e.bank.version,topicId:id,date,status,continuous:true});
    const first=[...universe.topics.keys()].sort().slice(0,3);
    const releases=first.map((id,i)=>release(universe,id,weeks[i].start));
    releases.push(release(forces,[...forces.topics.keys()].sort()[0],weeks[3].start));
    plan={schema:S.SCHEMA,revision:plan.revision,groups:[{code:'TEST-A',yearLevel:'Year 7',weeks:copy(weeks),releases:copy(releases)},{code:'TEST-B',yearLevel:'Year 7',weeks:copy(weeks),releases:releases.map(r=>({...r,date:r.bankId===universe.bank.activityId?'2027-02-15':r.date}))}]};
    active='TEST-A';$('asOf').value='2027-02-10';dirty=true;render();message('Fictional example loaded. Save if you want to retain this draft.');
}
$('sample').addEventListener('click',()=>{if(!plan.groups.length||confirm('Replace the current local draft with the fictional example?'))sample()});
$('group').addEventListener('change',()=>{active=$('group').value;render()});
$('asOf').addEventListener('change',render);
$('bank').addEventListener('change',()=>refreshTopic());
$('groupForm').addEventListener('submit',e=>{e.preventDefault();const code=$('groupCode').value.trim().toUpperCase();
    if(!/^TEST(?:-[A-Z0-9]{1,12})?$/.test(code)||plan.groups.some(g=>g.code===code)){message('Use a unique fictional TEST or TEST-A class code.',true);return}
    update(()=>{plan.groups.push({code,yearLevel:'Year 7',weeks:[],releases:[]});active=code});$('groupCode').value='';
});
$('weekForm').addEventListener('submit',e=>{e.preventDefault();const g=group();if(!g)return;
    const w={year:Number($('year').value),term:Number($('term').value),week:Number($('week').value),start:$('start').value,end:$('end').value};
    update(()=>{g.weeks=g.weeks.filter(x=>S.weekKey(x)!==S.weekKey(w));g.weeks.push(w)});
});
$('releaseForm').addEventListener('submit',e=>{e.preventDefault();const g=group(),entry=index.get($('bank').value);if(!g||!entry)return;
    const r={bankId:entry.bank.activityId,bankVersion:entry.bank.version,topicId:$('topic').value,date:$('releaseDate').value,status:$('status').value,continuous:$('continuous').value==='yes'};
    update(()=>{g.releases=g.releases.filter(x=>S.rowKey(x)!==S.rowKey(r));g.releases.push(r)});
});
function validated(){const errors=S.validate(plan,banks);if(errors.length){message(errors.join('\n'),true);return false}return true}
$('save').addEventListener('click',()=>{if(!validated())return;
    try{const next={...plan,revision:plan.revision+Number(dirty)};localStorage.setItem(KEY,JSON.stringify(next));plan=next;dirty=false;render();message('Saved in this browser. Nothing has been published.')}catch{message('Local storage is unavailable. Export the draft instead.',true)}
});
$('export').addEventListener('click',()=>{if(!validated())return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)+'\n'],{type:'application/json'}));a.href=url;a.download='SB3K-synthetic-release-schedule.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Synthetic schedule exported (not published).')});
async function load(){
    $('asOf').value=S.today();
    try{
        const response=await fetch('../../activities/manifest.json');if(!response.ok)throw Error('Catalogue unavailable.');
        const manifest=await response.json();
        banks=await Promise.all(manifest.activities.map(async entry=>{
            if(!/^activities\/[a-z0-9-]+\.json$/.test(entry.path))throw Error('Invalid bank path.');
            const r=await fetch('../../'+entry.path);if(!r.ok)throw Error('Bank unavailable: '+entry.id);
            const a=await r.json();if(a.activityId!==entry.id)throw Error('Bank identity mismatch.');return a;
        }));
        index=S.catalog(banks);
        try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved?.schema===S.SCHEMA&&Number.isSafeInteger(saved.revision)&&Array.isArray(saved.groups)&&saved.groups.every(g=>g&&Array.isArray(g.weeks)&&Array.isArray(g.releases)&&g.weeks.every(w=>w&&typeof w.start==='string')&&g.releases.every(r=>r&&typeof r.bankId==='string'))){plan=saved;active=plan.groups[0]?.code||''}}
        catch{message('Saved schedule could not be loaded; start a new draft.',true)}
        $('loadStatus').textContent=index.size+' practice banks loaded.';$('editor').hidden=false;render();
    }catch(err){$('loadStatus').textContent=err.message+' Refresh to retry.';$('loadStatus').className='error'}
}
load();
