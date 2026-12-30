'use strict';
const $=id=>document.getElementById(id),content=$('content'),status=$('status');
let registry=null,home=null,workspace=null,tab='Staff access',selected=null,busy=false;
const names={science:'Science',maths:'Mathematics',pe:'PDHPE',history:'History',music:'Music',tas:'TAS'};
const date=s=>s?s.split('-').reverse().join('/'):'';
function el(tag,attrs={},...children){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else if(k==='onclick')n.addEventListener('click',v);else if(k==='onchange')n.addEventListener('change',v);else if(k==='disabled')n.disabled=v;else n.setAttribute(k,v);}for(const c of children.flat(Infinity))if(c!==null&&c!==undefined)n.append(c instanceof Node?c:document.createTextNode(String(c)));return n;}
const button=(label,action,cls='')=>el('button',{type:'button',class:cls,onclick:action,disabled:busy},label);
const panel=(title,...body)=>el('section',{class:'panel'},el('h2',{},title),body);
const field=(label,node)=>el('label',{class:'field'},label,node);
function select(options){return el('select',{},options.map(([v,t])=>el('option',{value:v},t)));}
function msg(text,error=false){status.textContent=text;status.className=error?'error':'';}
async function api(path,data){const res=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const p=await res.json();if(!res.ok)throw Error(p.error);return p;}
async function load(){home=await api('home');registry=home.admin?await api('registry'):null;workspace=home.kind==='student'?await api('student-workspace'):!registry&&home.classes.length?await api('teacher-workspace'):null;render();}
async function mutate(path,data){if(busy)return;busy=true;render();try{await api(path,{...data,expected:registry.revision});await load();msg('Saved to the fictional registry.');}catch(e){msg(e.message,true);try{await load();}catch{}}finally{busy=false;render();}}
function table(headers,rows){return el('div',{class:'table-wrap'},el('table',{},el('thead',{},el('tr',{},headers.map(x=>el('th',{},x)))),el('tbody',{},rows.map(r=>el('tr',{},r.map(x=>el('td',{},x)))))));}
function render(){
 content.replaceChildren();if(!home){content.append(el('h1',{},'School workspace'),el('p',{},'Choose a fictional profile to get started.'));return;}
 if(!registry&&workspace){renderWorkspace();return;}
 if(!registry){content.append(el('h1',{},home.kind==='student'?'My subjects · '+home.code:'My classes'),el('p',{},'This profile has no administrator access.'),el('div',{class:'grid'},home.classes.map(c=>el('div',{class:'card'},el('h3',{},c.id),names[c.subject]))));if(!home.classes.length)content.append(el('p',{},'No classes assigned.'));return;}
 content.append(el('h1',{},'School workspace'),el('p',{},'Manage staff access, class structures and student enrolments · '+date(registry.date)),
 el('div',{class:'cards'},[['Active staff',registry.staff.filter(s=>s.active).length],['Subjects',registry.subjects.length],['Classes',registry.classes.length],['Students',registry.learners.length]].map(([label,value])=>el('div',{class:'card'},el('b',{},value),label))),
 el('nav',{class:'tabs','aria-label':'Administration'},['Staff access','Subjects & classes','Student enrolments','Sheet sources','Audit history'].map(t=>button(t,()=>{tab=t;render();},tab===t?'selected':''))));
 if(registry.archiveDemo){content.append(panel('Read-only six-year demonstration',el('p',{},'Switch to head-science, then Student summaries and authorised subject history to inspect the fictional cohort. Administrative changes are disabled.')));return;}
 if(tab==='Staff access')staff();if(tab==='Subjects & classes')classes();if(tab==='Student enrolments')enrolments();if(tab==='Sheet sources')sheetSources();if(tab==='Audit history')audit();
}
function staff(){
 const grants=id=>registry.grants.filter(g=>g.accountId===id);
 const protectedAdmin=id=>grants(id).some(g=>g.role==='admin');
 const describe=g=>g.role==='admin'?'Permissions administrator':g.role==='head'?'Head · '+names[g.subject]:'Class · '+g.classId;
 const list=table(['Staff profile','Assigned access','Status','Manage'],registry.staff.map(s=>[el('strong',{},s.id),grants(s.id).map(describe).join(', ')||'Not assigned',el('span',{class:'badge'+(s.active?'':' off')},s.active?'Active':'Disabled'),protectedAdmin(s.id)?'Protected':button('Manage access',()=>{selected=s.id;render();},'secondary')]));
 content.append(panel('Staff permissions',el('p',{},'Permissions control what a signed-in teacher can access. Administrator status alone does not grant student results.'),list));
 const s=registry.staff.find(x=>x.id===selected);if(!s||protectedAdmin(s.id))return;
 const current=grants(s.id).filter(g=>g.role!=='admin'),strip=({accountId,...g})=>g;
 const role=select([['teacher','Class teacher'],['head','Head teacher']]),scope=select(registry.classes.map(c=>[c.id,c.id+' · '+names[c.subject]]));role.addEventListener('change',()=>{scope.replaceChildren(...(role.value==='teacher'?registry.classes.map(c=>[c.id,c.id+' · '+names[c.subject]]):registry.subjects.map(x=>[x,names[x]])).map(([v,t])=>el('option',{value:v},t)));});
 const from=el('input',{type:'date',value:'2027-01-01'}),to=el('input',{type:'date',value:'2027-12-31'});
 content.append(panel('Manage '+s.id,el('div',{class:'row between'},el('span',{class:'subtle'},s.email),button(s.active?'Disable account':'Restore account',()=>{if(confirm((s.active?'Disable':'Restore')+' this fictional account?'))mutate('staff-active',{accountId:s.id,active:!s.active});},s.active?'danger':'secondary')),
 current.length?current.map((g,i)=>el('div',{class:'grant'},el('div',{},el('strong',{},describe(g)),el('div',{class:'subtle'},date(g.from)+' – '+date(g.to))),button('Remove',()=>{if(confirm('Remove this assignment?'))mutate('grants',{accountId:s.id,grants:current.filter((_,j)=>i!==j).map(strip)});},'danger'))):el('p',{},'No teaching assignments.'),
 el('div',{class:'editor'},el('h3',{},'Add teaching assignment'),el('div',{class:'grid'},field('Role',role),field('Class or subject',scope),field('Starts',from),field('Ends',to)),el('p',{},'Existing assignments are retained.'),button('Add assignment',()=>{const next={role:role.value,[role.value==='teacher'?'classId':'subject']:scope.value,from:from.value,to:to.value};if(current.some(g=>JSON.stringify(strip(g))===JSON.stringify(next)))return msg('Assignment already exists.',true);mutate('grants',{accountId:s.id,grants:[...current.map(strip),next]});}))));
}
function classes(){
 content.append(panel('Subject libraries',el('div',{class:'grid'},registry.subjects.map(s=>el('div',{class:'card'},el('h3',{},names[s]),el('p',{},registry.classes.filter(c=>c.subject===s).map(c=>c.id).join(', ')||'No classes'))))));
 const code=el('input',{placeholder:'MusicC',maxlength:'30'}),subject=select(registry.subjects.map(s=>[s,names[s]]));
 content.append(panel('Create a fictional class',el('p',{},'The existing subject catalogue is fixed in this prototype. New class codes receive a SYNTH- prefix.'),el('div',{class:'grid'},field('Class code',code),field('Subject',subject)),el('p',{},'2027 · Year 7 cohort'),button('Create class',()=>mutate('classes',{id:'SYNTH-'+code.value.trim(),subject:subject.value}))));
}
function enrolments(){
 for(const l of registry.learners){
  const rows=registry.enrolments.filter(e=>e.learnerId===l.id);
  content.append(panel('Student '+l.code,table(['Subject','Class','From','To'],rows.map(e=>[names[registry.classes.find(c=>c.id===e.classId).subject],e.classId,date(e.from),date(e.to)]))));
 }
 const learner=select(registry.learners.map(l=>[l.id,l.code])),from=select([]),to=select([]),effective=el('input',{type:'date',value:'2027-07-01',min:'2027-02-11',max:'2027-12-31'});
 const refreshTo=()=>{const s=registry.classes.find(c=>c.id===from.value)?.subject;to.replaceChildren(...registry.classes.filter(c=>c.subject===s&&c.id!==from.value).map(c=>el('option',{value:c.id},c.id)));};
 const refresh=()=>{from.replaceChildren(...registry.enrolments.filter(e=>e.learnerId===learner.value&&e.from<=effective.value&&effective.value<=e.to).map(e=>el('option',{value:e.classId},e.classId)));refreshTo();};
 learner.addEventListener('change',refresh);effective.addEventListener('change',refresh);from.addEventListener('change',refreshTo);refresh();
 content.append(panel('Schedule class change',el('p',{},'Moves the student within one subject. Other subjects and earlier records remain unchanged.'),el('div',{class:'grid'},field('Student',learner),field('Effective date',effective),field('Current class on that date',from),field('New class',to)),el('p',{},'Review the new class and date before saving.'),button('Schedule transfer',()=>{if(!to.value)return msg('Choose another class within the same subject.',true);if(confirm('Schedule this fictional class transfer?'))mutate('transfer',{learnerId:learner.value,fromClass:from.value,toClass:to.value,effective:effective.value});})));
}
function sheetSources(){
 content.append(panel('Registered subject spreadsheets',el('p',{},'One approved source per subject in this fictional preview. Disable importing without removing editions already published. Real school source IDs will be configured after approval.'),table(['Source','Subject','Status','Manage'],registry.sheetSources.map(s=>[s.title,names[s.subject],el('span',{class:'badge'+(s.enabled?'':' off')},s.enabled?'Enabled':'Disabled'),button(s.enabled?'Disable import':'Enable import',()=>{if(confirm((s.enabled?'Disable':'Enable')+' this fictional spreadsheet source?'))mutate('sheet-source-toggle',{sourceId:s.id,enabled:!s.enabled});},s.enabled?'danger':'secondary')]))));
}
function audit(){content.append(panel('Recent registry changes',registry.audit.length?table(['Revision','Date','Actor','Action','Target'],registry.audit.map(a=>[a.revision,date(a.date),a.actor,a.action,a.target])):el('p',{},'No changes yet.')));}
$('login').addEventListener('click',async()=>{try{await api('demo-login',{profile:$('profile').value});selected=null;resetWorkspace();await load();msg('Fictional profile switched.');}catch(e){msg(e.message,true);}});
(async()=>{try{const profiles=await api('profiles');$('profile').replaceChildren(...profiles.map(p=>el('option',{value:p.id},p.id)));$('profile').value='administrator';try{await load();}catch{render();}}catch(e){msg(e.message,true);}})();
