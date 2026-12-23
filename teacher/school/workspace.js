'use strict';
let teacherTab='Library',classChoice=null,bankEdit=null,attempt=null,feedback=null;
function resetWorkspace(){teacherTab='Library';classChoice=null;bankEdit=null;attempt=null;feedback=null;}
const prettySubject=s=>names[s]||s;
function renderWorkspace(){if(home.kind==='student'){renderStudent();return;}
 content.append(el('h1',{},'Teacher workspace'),el('p',{},'Shared subject banks · Independent class schedules · '+date(workspace.date)));
 content.append(el('nav',{class:'tabs','aria-label':'Teacher workspace'},['Library','Release schedule','Class progress'].map(t=>button(t,()=>{teacherTab=t;render();},teacherTab===t?'selected':''))));
 if(teacherTab==='Library')teacherLibrary();else if(teacherTab==='Release schedule')teacherSchedule();else teacherProgress();
}
function teacherLibrary(){
 const banks=workspace.banks;
 sheetImport();
 content.append(panel('Subject question library',el('p',{},'Published editions are shared with authorised teachers in the subject. Existing class releases keep their pinned edition.'),
 table(['Bank','Subject','Edition','Questions','Action'],banks.map(b=>[b.title,prettySubject(b.subject),b.version,b.questions,button(b.canEdit?'Edit new edition':'Copy into new bank',async()=>{try{const copy=await api('bank-copy',{bankId:b.id,version:b.version});bankEdit={subject:b.subject,title:copy.title+(b.canEdit?'':' (copy)'),text:copy.text,bankId:b.canEdit?b.id:null,expectedVersion:b.canEdit?b.version:null};render();}catch(e){msg(e.message,true);}},'secondary')]))));
 const subjects=[...new Set(workspace.classes.map(c=>c.subject))],subject=select(subjects.map(s=>[s,prettySubject(s)])),title=el('input',{placeholder:'Bank title',maxlength:'120'}),paste=el('textarea',{rows:'10',placeholder:'Paste the question rows and headings from your spreadsheet.'});
 if(bankEdit){subject.value=bankEdit.subject;subject.disabled=Boolean(bankEdit.bankId);title.value=bankEdit.title;paste.value=bankEdit.text;}
 const result=el('div',{class:'subtle','aria-live':'polite'}),publish=button('Publish shared edition',async()=>{if(!confirm('Publish this fictional bank edition to the subject library?'))return;try{const b=await api('bank-publish',payload());bankEdit=null;await load();msg('Published edition '+b.version+'. Existing release schedules are unchanged.');}catch(e){msg(e.message,true);}});publish.disabled=true;
 const payload=()=>({subject:subject.value,title:title.value,text:paste.value,bankId:bankEdit?.bankId||null,expectedVersion:bankEdit?.expectedVersion||null});
 for(const n of [subject,title,paste])n.addEventListener('input',()=>{publish.disabled=true;result.textContent='Validate after editing.';});
 content.append(panel(bankEdit?.bankId?'Publish a new edition':'Create a question bank',el('div',{class:'grid'},field('Subject',subject),field('Bank title',title)),el('p',{},'Paste the 12-column tab-separated or CSV template. Use only fictional content in this preview.'),button('Copy spreadsheet template',async()=>{try{await navigator.clipboard.writeText(workspace.template);msg('Template copied.');}catch{paste.value=workspace.template;msg('Template placed in editor.');}},'secondary'),field('Spreadsheet rows',paste),el('div',{class:'row'},button('Validate questions',async()=>{try{const v=await api('bank-validate',payload());result.textContent=v.errors.length?v.errors.join(' '):v.questions+' questions · '+v.sections.join(', ');publish.disabled=Boolean(v.errors.length)||!title.value.trim();}catch(e){result.textContent=e.message;publish.disabled=true;}},'secondary'),publish,button('Clear editor',()=>{bankEdit=null;render();},'secondary')),result));
}
function sheetImport(){
 const list=workspace.sheetSources||[];
 if(!list.length)return;
 const source=select(list.map(s=>[s.id,s.title+(s.enabled?'':' (disabled)')]));
 const review=el('div',{'aria-live':'polite'});let current=null;
 const publish=button('Publish reviewed sheet',async()=>{
  if(!current||!confirm('Publish this reviewed spreadsheet as a shared bank edition? Existing schedules will stay pinned.'))return;
  publish.disabled=true;try{const r=await api('sheet-publish',{sourceId:current.sourceId,token:current.token});await load();msg(r.unchanged?'No changes: the existing edition '+r.version+' is current.':'Shared spreadsheet edition '+r.version+' published.');}catch(e){review.replaceChildren(el('p',{},e.message));current=null;}
 });
 publish.disabled=true;
 const read=button('Read & review spreadsheet',async()=>{
  const selected=source.value;review.replaceChildren(el('p',{},'Reading the registered source…'));current=null;publish.disabled=true;read.disabled=true;
  try{const r=await api('sheet-preview',{sourceId:selected});if(source.value!==selected)return;
   if(r.errors.length){review.replaceChildren(el('p',{},'Please correct the spreadsheet before publishing.'),el('ul',{},r.errors.map(e=>el('li',{},e))));return;}
   current=r;review.replaceChildren(el('h3',{},r.questions.length+' questions ready to review'),el('p',{},r.unchanged?'Content matches the current edition.':r.latestVersion?'A new edition can be published.':'This will create the first shared spreadsheet edition.'),
    el('details',{},el('summary',{},'Review all questions and correct answers'),table(['Section','Question','Options','Correct answer','Feedback'],r.questions.map(q=>[q.curriculum[0].name,q.question,el('ul',{},q.options.map(o=>el('li',{},o))),q.answer,q.feedback]))));
   publish.disabled=false;
  }catch(e){review.replaceChildren(el('p',{},e.message));}finally{read.disabled=false;}
 },'secondary');
 source.addEventListener('change',()=>{current=null;publish.disabled=true;review.replaceChildren();});
 content.append(panel('Import shared Google spreadsheet',el('p',{},'No copy and paste required. Select your subject’s registered spreadsheet, review the questions, then publish a version. This preview uses simulated Google Sheets data.'),field('Registered spreadsheet',source),el('div',{class:'row'},read,publish),review));
}
function classSelect(){const c=select(workspace.classes.map(c=>[c.id,c.id+' · '+prettySubject(c.subject)]));c.value=classChoice||workspace.classes[0].id;c.addEventListener('change',()=>{classChoice=c.value;render();});return c;}
function teacherSchedule(){
 const csel=classSelect(),c=workspace.classes.find(c=>c.id===csel.value),plan=c.plan;
 const banks=workspace.banks.filter(b=>b.subject===c.subject),bank=select(banks.map((b,i)=>[String(i),b.title+' · '+b.version])),section=select([]);
 const sync=()=>section.replaceChildren(...(banks[Number(bank.value)]?.sections||[]).map(s=>el('option',{value:s.id},s.name)));bank.addEventListener('change',sync);sync();
 const releaseDate=el('input',{type:'date',value:workspace.date,min:'2027-01-01',max:'2027-12-31'}),releaseStatus=select([['scheduled','Scheduled'],['released','Released'],['held','Held'],['archived','Archived']]),continuous=el('input',{type:'checkbox',checked:''}),replace=el('input',{type:'checkbox'});
 const info=el('div',{class:'subtle','aria-live':'polite'}),payload=()=>{const b=banks[Number(bank.value)];return {classId:c.id,bankId:b.id,version:b.version,section:section.value,date:releaseDate.value,status:releaseStatus.value,continuous:continuous.checked,replaceBank:replace.checked,expected:plan.revision};};
 const publish=button('Publish class schedule',async()=>{if(!confirm('Publish this class release schedule?'))return;try{await api('release-publish',payload());await load();msg('Class schedule published.');}catch(e){msg(e.message,true);}});publish.disabled=true;
 for(const n of [bank,section,releaseDate,releaseStatus,continuous,replace])n.addEventListener('change',()=>{publish.disabled=true;info.textContent='Preview the updated release.';});
 content.append(panel('Class release schedule',field('Class',csel),el('p',{},'Plan revision '+plan.revision+' · Dates are based on the fictional teaching calendar.'),plan.rows.length?table(['Bank','Section','Date','Status','Continuous'],plan.rows.map(r=>[banks.find(b=>b.id===r.bankId&&b.version===r.version)?.title||r.bankId,r.section,date(r.date),r.status||'released',(r.continuous??true)?'Yes':'No'])):el('p',{},'No topics released yet.')));
 content.append(panel('Schedule a section',el('div',{class:'grid'},field('Published bank edition',bank),field('Section',section),field('Release date',releaseDate),field('Status',releaseStatus)),el('div',{class:'row'},el('label',{},continuous,' Include in continuous retrieval'),el('label',{},replace,' Replace pinned edition (removes old release rows for this bank)')),el('div',{class:'row'},button('Preview',async()=>{try{const p=await api('release-preview',payload());info.textContent=p.available+' available today · '+p.continuous+' in continuous retrieval';publish.disabled=false;}catch(e){info.textContent=e.message;publish.disabled=true;}},'secondary'),publish),info));
}
function teacherProgress(){
 const csel=classSelect(),c=workspace.classes.find(c=>c.id===csel.value),totals=new Map();for(const r of c.report){const v=totals.get(r.code)||{attempts:0,questions:0,earned:0,available:0};v.attempts++;v.questions+=r.questions;v.earned+=r.earned;v.available+=r.available;totals.set(r.code,v);}
 content.append(panel('Class progress',field('Class',csel),el('p',{},'Practice evidence for this class only, grouped by five-digit student code.'),totals.size?table(['Student','Attempts','Questions','Marks','Accuracy'],[...totals].map(([code,v])=>[code,v.attempts,v.questions,v.earned+' / '+v.available,Math.round(v.earned/v.available*100)+'%'])):el('p',{},'No practice attempts have been submitted for this class.')));
}
function renderStudent(){
 content.append(el('h1',{},'My revision · '+workspace.code),el('p',{},'Choose a subject and practise released questions.'));
 if(attempt){
  if(feedback){content.append(panel('Practice complete',el('h3',{},feedback.earned+' / '+feedback.available+' marks'),feedback.items.map((f,i)=>el('div',{class:'grant'},el('div',{},el('strong',{},(i+1)+'. '+(f.correct?'Correct':'Review this question')),el('p',{},attempt.items[i].question),el('p',{},'Answer: '+f.answer),f.feedback))),button('Back to subjects',async()=>{attempt=null;feedback=null;await load();})));return;}
  const controls=attempt.items.map((q,i)=>{const choice=q.options.map(o=>el('label',{class:'choice'},el('input',{type:'radio',name:'q'+i,value:o}),o));return el('fieldset',{},el('legend',{},(i+1)+'. '+q.question),choice);});
  content.append(panel('Practice · '+attempt.classId,controls,button('Submit answers',async()=>{const answers=controls.map(x=>x.querySelector('input:checked')?.value);if(answers.some(a=>a===undefined))return msg('Answer every question before submitting.',true);try{feedback=await api('practice-submit',{id:attempt.id,answers});render();msg('Practice saved.');}catch(e){msg(e.message,true);}}),button('Cancel practice',()=>{attempt=null;feedback=null;render();},'secondary')));return;
 }
 const scope=select([['continuous','Continuous retrieval'],['week','This week'],['fortnight','This fortnight'],['term','This term'],['year','This year'],['all','All released']]),count=select([['5','5 questions'],['10','10 questions'],['20','20 questions']]);
 content.append(panel('Choose revision mode',el('div',{class:'grid'},field('Mode',scope),field('Questions',count)),el('div',{class:'grid'},workspace.classes.map(c=>el('div',{class:'card'},el('h3',{},prettySubject(c.subject)),el('p',{},c.id+' · '+c.available+' available'),button('Start practice',async()=>{try{attempt=await api('practice-start',{classId:c.id,scope:scope.value,count:Number(count.value)});feedback=null;render();msg('');}catch(e){msg(e.message,true);}}))))));
 content.append(panel('My practice history',workspace.history.length?table(['Date','Subject','Class','Questions','Marks'],workspace.history.map(r=>[date(r.date),prettySubject(r.subject),r.classId,r.questions,r.earned+' / '+r.available])):el('p',{},'No completed practice yet.')));
}
