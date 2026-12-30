'use strict';
let teacherTab='Library',classChoice=null,bankEdit=null,attempt=null,feedback=null,profileCode=null,profileScope='class',profile=null,profileRequest=0;
function resetWorkspace(){teacherTab='Library';classChoice=null;bankEdit=null;attempt=null;feedback=null;profileCode=null;profileScope='class';profile=null;profileRequest++;}
const prettySubject=s=>names[s]||s;
function renderWorkspace(){if(home.kind==='student'){renderStudent();return;}
 if(workspace.archiveDemo&&!['Class progress','Student summaries'].includes(teacherTab))teacherTab='Class progress';
 content.append(el('h1',{},'Teacher workspace'),el('p',{},workspace.archiveDemo?'Read-only fictional Year 12 archive preview · '+date(workspace.date):'Shared subject banks · Independent class schedules · '+date(workspace.date)));
 content.append(el('nav',{class:'tabs','aria-label':'Teacher workspace'},(workspace.archiveDemo?['Class progress','Student summaries']:['Library','Release schedule','Class progress','Retrieval progress','Student summaries']).map(t=>button(t,()=>{teacherTab=t;render();},teacherTab===t?'selected':''))));
 if(teacherTab==='Library')teacherLibrary();else if(teacherTab==='Release schedule')teacherSchedule();else if(teacherTab==='Class progress')teacherProgress();else if(teacherTab==='Retrieval progress')teacherRetrieval();else teacherProfile();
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
function classSelect(){const c=select(workspace.classes.map(c=>[c.id,c.id+' · '+prettySubject(c.subject)]));c.value=classChoice||workspace.classes[0].id;c.addEventListener('change',()=>{classChoice=c.value;profileCode=null;profile=null;profileRequest++;render();});return c;}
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
const percent=v=>v===null||v===undefined?'—':v+'%';
const accuracy=v=>v==null?'—':el('div',{class:'accuracy'},el('meter',{min:'0',max:'100',value:String(v),'aria-label':'Marks accuracy '+v+'%'}),percent(v));
function teacherProgress(){
 const csel=classSelect(),c=workspace.classes.find(c=>c.id===csel.value),totals=new Map();
 for(const r of c.report){const v=totals.get(r.code)||{attempts:0,questions:0,earned:0,available:0};v.attempts++;v.questions+=r.questions;v.earned+=r.earned;v.available+=r.available;totals.set(r.code,v);}
 content.append(panel('Class progress',field('Class',csel),el('p',{},'Practice evidence for this class only. Students without practice are listed separately from low accuracy.'),c.roster.length?table(['Student','Enrolment','Attempts','Questions','Marks','Accuracy','Summary'],c.roster.map(({code,current})=>{const v=totals.get(code)||{attempts:0,questions:0,earned:0,available:0};return [code,current?'Current':'Former',v.attempts,v.questions,v.available?v.earned+' / '+v.available:'—',v.available?Math.round(v.earned/v.available*100)+'%':'—',button('View summary',()=>{profileCode=code;classChoice=c.id;profile=null;profileRequest++;teacherTab='Student summaries';render();},'secondary')]})):el('p',{},'No enrolled students.')));
}
function teacherRetrieval(){
 const csel=classSelect(),body=el('div',{'aria-live':'polite'}),c=workspace.classes.find(c=>c.id===csel.value);
 const read=button('Load retrieval report',async()=>{
  read.disabled=true;body.replaceChildren(el('p',{},'Loading authorised class evidence…'));
  try{const r=await api('retrieval-report',{classId:c.id});if(!body.isConnected||teacherTab!=='Retrieval progress')return;
   const m=r.metrics,ratio=(a,b)=>b?a+' / '+b:'—',evidence=e=>e?e.correct+' / '+e.total+' · '+date(e.date):'—';
   body.replaceChildren(panel('Retrieval progress · '+r.classId,el('p',{},'Current class members · As at '+date(r.asOf)),el('div',{class:'cards'},[['Participating',ratio(m.participants,m.currentRoster)],['Practice questions',m.questions],['Reviews due',m.due],['Successful delayed checks',ratio(m.successful,m.checked)]].map(([label,value])=>el('div',{class:'card'},el('b',{},value),label))),el('p',{},m.dueLearners+' learners with due reviews · '+m.verifiedAnswers+' verified practice answers · '+m.followupAnswers+' verified follow-up answers · '+m.incomplete+' incomplete targets')),
   panel('Concepts to revisit',r.sections.length?table(['Section','Bank / edition','Targets','Due codes','Delayed successful / checked','Incomplete'],r.sections.map(s=>[s.name,s.bankId+' · '+s.version,s.targets,s.dueCodes.join(', ')||'—',ratio(s.successful,s.checked),s.incomplete])):el('p',{},'No observed gaps have triggered a review.')),
   panel('Student retrieval summaries',r.rows.length?table(['Code','Enrolment','Attempts','Questions','Targets','Due','Details'],r.rows.map(s=>[s.code,s.current?'Current':'Former',s.attempts,s.questions,s.targets.length,s.current?s.targets.filter(t=>t.isDue).length:'—',el('details',{},el('summary',{},'View evidence'),s.targets.length?table(['Section / edition','Initial gap','Immediate follow-up','Latest delayed check','Next review','Status'],s.targets.map(t=>[t.name+' · '+t.version,evidence(t.initial),evidence(t.immediate),evidence(t.latestDelayed),t.due?date(t.due):'Unknown',t.status])):el('p',{},s.attempts?'No qualifying target recorded.':'No recorded practice.'),el('p',{},s.followupAnswers+' separate follow-up answers · '+s.unavailableAttempts+' aggregate-only or invalid attempts · '+s.ambiguousDays+' ambiguous practice days'))])):el('p',{},'No enrolled students.')),
   panel('Evidence limits',el('p',{},'Immediate follow-up uses fresh questions linked to the initial gap, never a delayed check. A delayed review requires two distinct version-matched items after the review becomes due. Calendar dates only; multiple sessions in a day or missing item facts make existing targets uncertain until a new observed gap. Former members are excluded from actionable totals. No practice is not a zero mark.')));
  }catch(e){if(body.isConnected)body.replaceChildren(el('p',{},e.message));}finally{read.disabled=false;}
 });
 content.append(panel('Class retrieval report',field('Class',csel),el('p',{},'Server-filtered, fictional class practice evidence. No direct spreadsheet access or student browser history.'),read),body);
}
function teacherProfile(){
 const csel=classSelect(),c=workspace.classes.find(c=>c.id===csel.value);
 const student=select(c.roster.map(x=>[x.code,x.code+(x.current?'':' (former class member)')]));if(profileCode&&c.roster.some(x=>x.code===profileCode))student.value=profileCode;
 const scope=select([['class','Selected class only'],['subject','All my authorised classes in this subject']]);scope.value=profileScope;
 const body=el('div',{'aria-live':'polite'});
 const clear=()=>{profile=null;profileRequest++;body.replaceChildren();};
 student.addEventListener('change',()=>{profileCode=student.value;clear();});scope.addEventListener('change',()=>{profileScope=scope.value;clear();});
 const read=button('View student summary',async()=>{
  const token=++profileRequest;profileCode=student.value;profileScope=scope.value;profile=null;body.replaceChildren(el('p',{},'Loading authorised evidence…'));
  try{const p=await api('student-profile',{classId:c.id,code:profileCode,scope:profileScope});if(token!==profileRequest||teacherTab!=='Student summaries'||!body.isConnected)return;profile=p;renderProfile(body,p);}catch(e){if(token===profileRequest&&body.isConnected)body.replaceChildren(el('p',{},e.message));}
 });read.disabled=!c.roster.length;
 content.append(panel('Individual student summary',el('div',{class:'grid'},field('Class',csel),field('Student code',student),field('Reporting scope',scope)),el('p',{},'Only evidence from classes you are authorised to access is included. Select authorised subject history to include approved annual archives.'),read),body);
 if(profile&&profile.selectedClass===c.id&&profile.code===student.value&&profile.scope===scope.value)renderProfile(body,profile);
}
function followupSummary(f){
 if(!f)return el('p',{},'No verified follow-up evidence recorded in this scope.');
 return el('div',{},el('div',{class:'cards'},[['Follow-up sessions',f.sessions],['Fresh follow-up answers',f.questions],['Initial gap answers correct',f.parentCorrect+' / '+f.parentQuestions],['Follow-up answers correct',f.correct+' / '+f.questions]].map(([label,value])=>el('div',{class:'card'},el('b',{},value),label))),Object.keys(f.concepts||{}).length?table(['Section / edition','Follow-ups','Initial correct / answered','Follow-up correct / answered'],Object.values(f.concepts).map(c=>[c.name+' · '+c.bankVersion,c.sessions,c.parentCorrect+' / '+c.parentQuestions,c.correct+' / '+c.questions])):null);
}
function renderProfile(body,p){
 const t=p.totals,cv=p.coverage,stats=[['Questions attempted',t.questions],['Practice sessions',t.attempts],['Active practice days',t.activeDays],['Marks accuracy',percent(t.percent)]];
 body.replaceChildren(
  panel('Student '+p.code+' · '+prettySubject(p.subject),el('p',{},p.coverageLabel+' · Last practice: '+(t.lastPractice?date(t.lastPractice):'No evidence')),el('div',{class:'cards'},stats.map(([label,value])=>el('div',{class:'card'},el('b',{},value),label))),el('p',{},cv.detailedAttempts+' sessions with question-level evidence · '+cv.aggregateOnlyAttempts+' aggregate-only sessions')),
  panel('Immediate follow-up',el('p',{},'Recorded same-day fresh questions after an observed gap; separate from ordinary practice and delayed recall. Different questions and small samples are not proof of improvement.'),followupSummary(p.followup)),
  panel('Annual summary',el('p',{},'Only recorded years are shown. Unavailable future or archived years are not counted as zero.'),table(['Year','Evidence','Sessions','Questions','Marks','Accuracy'],p.annual.map(y=>[y.year,y.status==='observed'?'Observed':'No evidence',y.attempts,y.questions,y.available?y.earned+' / '+y.available:'—',percent(y.percent)]))),
  panel('Class history',table(['Class','Enrolled from','Enrolled to'],p.classes.map(c=>[c.classId,date(c.from),date(c.to)])),p.classTotals.length?table(['Class at practice','Sessions','Questions','Accuracy'],p.classTotals.map(c=>[c.classId,c.attempts,c.questions,percent(c.percent)])):el('p',{},'No practice evidence.')),
  panel('Observed retrieval gaps',el('p',{},'Time since a previous recorded practice day on the same bank edition and section. This is observed practice performance, not a memory-decay prediction. Same-day ordering and incomplete evidence are not assumed.'),table(['Gap (days)','Question observations','Marks','Accuracy'],p.gaps.map(g=>[g.band,g.questions,g.available?g.earned+' / '+g.available:'—',accuracy(g.percent)])),el('p',{},cv.unknownGapQuestions+' section-question observations have an unknown or ambiguous gap.')),
  panel('Question bank sections',el('p',{},'Versions remain separate. Marks are shown only where question-level evidence is available.'),p.concepts.length?table(['Bank / edition','Section','Questions','Marks','Accuracy'],p.concepts.map(c=>[c.bankTitle+' · '+c.version,c.name,c.questions,c.earned+' / '+c.available,percent(c.percent)])):el('p',{},'No question-level evidence yet.')),
  panel('Practice over time',el('p',{},'Most recent '+p.daily.length+' observed days out of '+p.dayCount+'.'),p.daily.length?table(['Date','Sessions','Questions','Marks','Accuracy'],[...p.daily].reverse().map(d=>[date(d.date),d.attempts,d.questions,d.earned+' / '+d.available,accuracy(d.percent)])):el('p',{},'No completed practice.'))
 );
 if(p.archive){
  const a=p.archive,years=[...a.years,...p.annual.filter(y=>y.year===a.currentYear).map(y=>({...y,followup:p.annual.length===1?p.followup:null,level:7+y.year-a.entryYear,status:y.status==='observed'?'Current evidence':'No evidence'}))];
  const metrics=a.combined?el('div',{class:'cards'},[['Questions across authorised history',a.combined.questions],['Practice sessions',a.combined.attempts],['Marks accuracy',percent(a.combined.percent)]].map(([label,value])=>el('div',{class:'card'},el('b',{},value),label))):el('p',{},'Complete combined summary unavailable. Missing or unauthorised years are not treated as zero.');
  body.insertBefore(panel('Six-year cohort continuity',el('p',{},'Verified closed annual archives and current visible subject evidence. Archived and current retrieval indicators remain separate.'),metrics,table(['School year','Year level','Evidence','Attempts','Questions','Marks','Accuracy','Follow-up answers'],years.map(y=>[y.year,'Year '+y.level,y.status==='verified'?'Verified archive':y.status==='unavailable'?'Unavailable':y.status==='no-evidence'?'No evidence':y.status,y.attempts??'—',y.questions??'—',y.available?y.earned+' / '+y.available:'—',accuracy(y.percent),y.followup?y.followup.questions:'—'])),
   el('h3',{},'Immediate follow-up across authorised history'),el('p',{},'A dash means no recorded follow-up evidence or an unavailable year, not a zero mark. Ordinary question and delayed retrieval totals exclude interventions.'),a.complete?(a.combined?followupSummary(a.combinedFollowup):followupSummary(a.cumulativeFollowup)):el('p',{},'Complete cumulative follow-up evidence unavailable because an archive year is missing or unauthorised.'),
   el('h3',{},'Archived class history'),a.years.some(y=>y.classes?.length)?table(['Year','Class','From','To'],a.years.flatMap(y=>(y.classes||[]).map(c=>[y.year,c.classId,date(c.from),date(c.to)]))):el('p',{},'No authorised archived enrolments.'),
   a.concepts.length?el('details',{},el('summary',{},'Archived section performance and retrieval gaps'),table(['Section / edition','Questions','Marks','Accuracy','Observed gaps (days)'],a.concepts.map(c=>[c.name+' · '+c.version,c.questions,c.earned+' / '+c.available,percent(c.percent),c.lag.filter(g=>g.questions).map(g=>g.band+': '+g.questions+' obs, '+percent(g.percent)).join('; ')||'No qualifying gap']))) :null),body.children[1]);
 }else if(p.scope==='subject')body.insertBefore(panel('Annual archives',el('p',{},'No authorised archive history available for this profile.')),body.children[1]);
}
function renderStudent(){
 content.append(el('h1',{},'My revision · '+workspace.code),el('p',{},workspace.archiveDemo?'This fictional archive preview is read-only.':'Choose a subject and practise released questions.'));
 if(workspace.archiveDemo){content.append(panel('Current subject classes',table(['Subject','Class'],workspace.classes.map(c=>[prettySubject(c.subject),c.id]))));return;}
 if(attempt){
  if(feedback){content.append(panel(attempt.followup?'Follow-up complete':'Practice complete',el('h3',{},feedback.earned+' / '+feedback.available+' marks'),feedback.items.map((f,i)=>el('div',{class:'grant'},el('div',{},el('strong',{},(i+1)+'. '+(f.correct?'Correct':'Review this question')),el('p',{},attempt.items[i].question),el('p',{},'Answer: '+f.answer),f.feedback))),attempt.followup?el('p',{},'This same-day follow-up is recorded separately from delayed recall.'):button('Try fresh follow-up questions',async()=>{const parent=attempt;try{const f=await api('followup-start',{parentId:parent.id});if(attempt!==parent)return;if(!f.available){msg(f.reason);return;}attempt={...f,followup:true};feedback=null;render();msg('Fresh same-day follow-up.');}catch(e){if(attempt===parent)msg(e.message,true);}},'secondary'),button('Back to subjects',async()=>{attempt=null;feedback=null;await load();})));return;}
  const controls=attempt.items.map((q,i)=>{const choice=q.options.map(o=>el('label',{class:'choice'},el('input',{type:'radio',name:'q'+i,value:o}),o));return el('fieldset',{},el('legend',{},(i+1)+'. '+q.question),choice);});
  content.append(panel((attempt.followup?'Follow-up · '+attempt.section:'Practice')+' · '+attempt.classId,controls,button('Submit answers',async()=>{const answers=controls.map(x=>x.querySelector('input:checked')?.value);if(answers.some(a=>a===undefined))return msg('Answer every question before submitting.',true);try{const current=attempt,result=await api(current.followup?'followup-submit':'practice-submit',{id:current.id,answers});if(attempt!==current)return;feedback=result;render();msg(current.followup?'Follow-up saved.':'Practice saved.');}catch(e){msg(e.message,true);}}),button('Cancel practice',()=>{attempt=null;feedback=null;render();},'secondary')));return;
 }
 const scope=select([['continuous','Continuous retrieval'],['week','This week'],['fortnight','This fortnight'],['term','This term'],['year','This year'],['all','All released']]),count=select([['5','5 questions'],['10','10 questions'],['20','20 questions']]);
 content.append(panel('Choose revision mode',el('div',{class:'grid'},field('Mode',scope),field('Questions',count)),el('div',{class:'grid'},workspace.classes.map(c=>el('div',{class:'card'},el('h3',{},prettySubject(c.subject)),el('p',{},c.id+' · '+c.available+' available'),button('Start practice',async()=>{try{attempt=await api('practice-start',{classId:c.id,scope:scope.value,count:Number(count.value)});feedback=null;render();msg('');}catch(e){msg(e.message,true);}}))))));
 content.append(panel('My practice history',workspace.history.length?table(['Date','Subject','Class','Questions','Marks'],workspace.history.map(r=>[date(r.date),prettySubject(r.subject),r.classId,r.questions,r.earned+' / '+r.available])):el('p',{},'No completed practice yet.')));
}
