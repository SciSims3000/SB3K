'use strict';
const A=SB3KAnalytics,data=makeDemoData(),model=A.completed(data),$=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const seconds=ms=>ms===null?'—':(ms/1000).toFixed(1)+' s';
const percentage=v=>v===null?'—':Math.round(v)+'%';
const when=v=>new Intl.DateTimeFormat('en-AU',{dateStyle:'medium',timeZone:'Australia/Sydney'}).format(new Date(v));
function options(el,values,all){el.replaceChildren(new Option(all,''),...values.map(([v,t])=>new Option(t,v)));}
const activityOptions=[...new Map(model.accepted.map(r=>[A.activityKey(r),r['Activity Title']])).entries()];
options($('activity'),activityOptions,'All activities');options($('class'),[...new Set(model.accepted.map(r=>r.Class))].sort().map(v=>[v,v]),'All classes');options($('mode'),[...new Set(model.accepted.map(r=>r.Mode))].sort().map(v=>[v,v[0].toUpperCase()+v.slice(1)]),'All modes');
$('activity').value=activityOptions[0][0];
let view;
const empty=msg=>'<div class="empty">'+esc(msg)+'</div>';
function bar(label,num,sub){const w=num===null?0:Math.max(0,Math.min(100,num));return '<div class="barrow"><div class="barlabel"><div>'+esc(label)+'<small>'+esc(sub)+'</small></div><strong>'+percentage(num)+'</strong></div><div class="track" aria-hidden="true"><div class="fill '+(w<50?'low':w<75?'mid':'')+'" style="width:'+w+'%"></div></div></div>'}
function render(){
 view=A.select(model,{className:$('class').value,activity:$('activity').value,mode:$('mode').value,scope:$('retrievalScope').value,attempts:$('attempts').value});
 $('scope').textContent=view.attemptCount+' included completed attempts · '+($('attempts').value==='all'?'All attempts':'Latest completed attempt per student, activity version and context')+' · '+model.pending+' demo attempt pending globally (excluded)';
 const metric=(l,v,s)=>'<div class="metric"><span>'+esc(l)+'</span><strong>'+esc(v)+'</strong><small>'+esc(s)+'</small></div>';
 $('metrics').innerHTML=metric('Students with results',view.studentCount,'Unique student + class; no enrolment roster')+metric('Completed attempts',view.attemptCount,'In the selected filters')+metric('Questions practised',view.effort,'All matching completed history')+metric('Marks earned',percentage(view.percent),view.earned+' / '+view.available+' available marks')+metric('Concepts below 50%',view.concepts.filter(c=>c.percent!==null&&c.percent<50).length,'Suggested review signal, not a mastery grade');
 $('retrieval').innerHTML=retrievalHtml(view.retrieval);
 $('delayedRetrieval').innerHTML=lagHtml(view.lag);
 $('concepts').innerHTML=view.concepts.length?view.concepts.map(c=>bar(c.name,c.percent,c.id+' · '+c.earned+'/'+c.available+' marks · '+c.attempts+' attempts')).join(''):empty('No curriculum results in this selection.');
 $('classes').innerHTML=view.classes.length?view.classes.map(c=>bar(c.name,c.percent,c.students+' students · '+c.attempts+' attempts')).join(''):empty('No completed class results.');
 const least=view.concepts[0];$('focus').innerHTML=least?'<b>Start with '+esc(least.name)+'</b>'+percentage(least.percent)+' of available marks earned. Check incorrect answers and timeouts below before planning further teaching; time pressure can affect marks.':'<b>No review signal yet</b>Change the filters to see completed results.';
 const t=view.timing;
 $('timing').innerHTML='<p><b>'+t.timedCount+'</b> validated timed responses · '+t.unrecorded+' without validated timing</p>'+ (t.timedCount?'<p><b>'+t.timeouts+'</b> timeouts ('+percentage(t.timeoutRate)+')</p>':empty('No validated timed responses.'))+view.timingByMode.map(m=>bar(m.mode[0].toUpperCase()+m.mode.slice(1)+' ('+m.limit+' s)',m.timeoutRate,m.timeouts+'/'+m.timedCount+' timeouts · median '+seconds(m.medianMs)+' ('+m.submittedTimed+' submitted)'+(m.unrecorded?' · '+m.unrecorded+' unvalidated':''))).join('');
 $('difficulty').innerHTML=view.difficulties.length?view.difficulties.map(d=>bar(d.level[0].toUpperCase()+d.level.slice(1),d.percent,d.earned+'/'+d.available+' marks · '+d.n+' responses · '+(d.timedCount?d.timeouts+'/'+d.timedCount+' timed out':'no validated timing'))).join(''):empty('No responses in this selection.');
 $('questions').innerHTML=view.questions.length?view.questions.map((q,i)=>'<tr><td>'+esc(q.question)+'<small>'+esc(q.activity)+' · '+esc(q.id)+'</small></td><td><strong>'+percentage(q.percent)+'</strong><small>'+q.earned+'/'+q.available+' marks</small></td><td>'+q.otherWrong+' / '+q.n+'</td><td>'+(q.timedCount?q.timeouts+' / '+q.timedCount:'—')+'</td><td>'+seconds(q.medianMs)+'<small>'+q.submittedTimed+' timed submissions; mixed limits possible</small></td><td>'+ (q.answers[0]?esc(q.answers[0].answer)+'<small>'+q.answers[0].count+' responses</small>':'—')+'</td><td><button class="textbtn" data-question="'+i+'">Inspect</button></td></tr>').join(''):'<tr><td colspan="7">'+empty('No questions match these filters.')+'</td></tr>';
 renderInterventions();renderProgress();$('export').disabled=!view.rows.length;renderStudents();
}
const retrievalLabels={current:'This week',earlier:'Earlier this term',previous:'Older learning',personal:'Personal targets'};
function retrievalHtml(r){
 const coverage='<p><b>'+r.known+'</b> questions with verified release categories · '+r.unknown+' without release context · '+r.attempts+' mixed attempts</p>';
 return coverage+(r.known?r.categories.map(c=>bar(retrievalLabels[c.category],c.percent,c.n?c.n+' questions · '+c.correct+' correct · '+c.earned+'/'+c.available+' marks':'No questions in this category')).join(''):empty('No verified mixed-bank release evidence in this selection.'));
}
const lagLabels={'same-day':'Same day','1–7':'1–7 days','8–30':'8–30 days','31–90':'31–90 days','91+':'91+ days'};
function lagCell(a){return a.n?'<b>'+percentage(a.percent)+'</b><small>'+a.earned+'/'+a.available+' marks · '+a.n+' tagged responses'+(a.attempts<2||a.available<3?' · limited evidence':'')+'</small>':'—';}
function lagHtml(lag,showConcepts=false){
 const coverage='<p><b>'+lag.known+'</b> tagged responses with an observed gap ('+lag.knownQuestions+' distinct questions) · '+lag.first+' first observations · '+(lag.uncertainClock+lag.overlap)+' uncertain chronology · '+lag.legacyQuestions+' single-bank questions outside this measure</p>';
 const rows=lag.bands.map(b=>'<tr><td>'+esc(lagLabels[b.band])+'</td><td>'+lagCell(b)+'</td><td>'+b.attempts+'</td><td>'+lagCell(b.sameDifficulty)+'</td><td>'+lagCell(b.differentDifficulty)+'</td><td>'+lagCell(b.seen)+'</td><td>'+lagCell(b.differentStem)+'</td><td>'+lagCell(b.unknownStem)+'</td></tr>').join('');
 const table=lag.known?'<div class="scroll"><table><thead><tr><th>Observed gap</th><th>All marks</th><th>Attempts</th><th>Same<br>difficulty</th><th>Different<br>difficulty</th><th>Seen item /<br>stem</th><th>Different<br>stem</th><th>Unknown<br>stem</th></tr></thead><tbody>'+rows+'</tbody></table></div>':empty('No reliable repeat-concept gap in the matching mixed-bank history yet.');
 const concepts=showConcepts&&lag.concepts.length?'<details><summary>Concept and source-bank breakdown</summary>'+lag.concepts.map(c=>'<div class="detail-item"><h3>'+esc(c.name)+'</h3><p>'+esc(c.bank)+' · v'+esc(c.version)+' · '+c.unknown+' without a known gap</p>'+c.bands.filter(b=>b.n).map(b=>bar(lagLabels[b.band],b.percent,b.earned+'/'+b.available+' marks · '+b.n+' tagged responses')).join('')+'</div>').join('')+'</details>':'';
 return coverage+table+concepts+'<p class="note">All matching verified history, regardless of Attempts setting. Gaps use Sydney calendar dates at promptly received submissions, within the same class, code, source-bank version and tag. First, late or ambiguous encounters are not scored as delayed retrieval; a question may count for several tags. Same difficulty means that level occurred in the immediately prior concept attempt. Seen stem is a simple text heuristic, not proof of memory or transfer. Small samples are limited evidence. Scores across bands are descriptive and can involve different questions or learning conditions; they are not a forgetting curve.</p>';
}
function studentRetrieval(s){
 return '<section><h3>Participation and retrieval</h3><p><strong>'+s.effort+' questions practised</strong> across all matching completed attempts, including repeats. Category marks below use the selected attempts only.</p>'+retrievalHtml(s.retrieval)+'<p class="note">Release category is not elapsed time since a previous personal retrieval. These scores are descriptive; no inference of memory decay is made.</p></section>';
}
const focusLabel=c=>c.priority==='review'?'Revisit':'Consolidate';
function revisionSummary(p){
 if(!p.concepts.length)return 'No usable tag evidence';
 if(!p.focus.length)return 'No areas below 75%';
 const first=p.focus[0];return esc(focusLabel(first)+': '+first.name)+'<small>'+p.flagged+' flagged '+(p.flagged===1?'area':'areas')+(first.limited?' · limited evidence':'')+'</small>';
}
function tagHandoff(tagIds){
 return tagIds.length?'<div class="detail-item"><h3>Targeted revision quiz</h3><p>Copy only these curriculum tag IDs. In the quiz editor, open a suitable question bank, choose Generate quiz from bank and paste into Revision targets. Confirm matching tag names before generating.</p><label for="revision-tags">Curriculum tag IDs only</label><textarea id="revision-tags" readonly rows="2" style="box-sizing:border-box;width:100%;font:inherit;margin-top:6px" spellcheck="false">'+esc(JSON.stringify(tagIds))+'</textarea><p class="note">No student code, class, scores or attempt IDs are included. Nothing is transferred automatically.</p></div>':'';
}
function revisionHtml(p,progress=''){
 const evidence=p.coveredAttempts+' of '+p.attemptCount+' included attempts have usable curriculum marks.'+(p.invalidRows?' '+p.invalidRows+' invalid curriculum rows excluded from recommendations.':'');
 const items=p.focus.map(c=>'<div class="detail-item"><h3>'+esc(focusLabel(c)+': '+c.name)+'</h3>'+bar(c.id,c.percent,c.earned+'/'+c.available+' marks · '+c.attempts+' included '+(c.attempts===1?'attempt':'attempts')+(c.limited?' · limited evidence':''))+'<p>'+ (c.priority==='review'?'Review the key ideas with a worked example, then practise a few new questions with this tag.':'Use retrieval practice and explain the reasoning; then try new questions with this tag.')+'</p></div>').join('');
 const tagIds=[...new Set(p.focus.map(c=>c.id))];
 const handoff=tagHandoff(tagIds);
 const timeNote=p.timeouts?'<p class="note">'+p.timeouts+' recorded timeouts across '+p.timedCount+' validated timed responses in these attempts. Try untimed practice before interpreting weak scores; timeouts are not attributed to individual tags here.</p>':'';
 return '<section aria-label="Suggested revision plan"><h3>Suggested revision plan</h3><p>'+esc(evidence)+'</p><p class="note">Up to three lowest-scoring tagged areas: revisit below 50%; consolidate from 50% to below 75%. Limited evidence means fewer than two attempts or fewer than three available marks. These are review prompts, not mastery judgements.</p>'+ (items||empty(p.concepts.length?'No tagged areas below 75%. Continue spaced practice; untested concepts may still need review.':'No usable curriculum evidence. Complete a tagged activity before planning targeted revision.'))+(p.flagged>p.focus.length?'<details><summary>'+(p.flagged-p.focus.length)+' additional flagged areas</summary>'+p.concepts.filter(c=>c.priority!=='maintain').slice(p.focus.length).map(c=>bar(focusLabel(c)+': '+c.name,c.percent,c.id+' · '+c.earned+'/'+c.available+' marks · '+c.attempts+' attempts'+(c.limited?' · limited evidence':''))).join('')+'</details>':'')+timeNote+handoff+'</section>'+progress+'<h3>Included attempts</h3>';
}
function renderInterventions(){
 const i=view.interventions;
 $('interventionScope').textContent=i.groups.length+' suggested concept groups · '+i.flaggedStudents+' distinct student/class identities flagged · '+i.memberCount+' group memberships · '+i.withoutEvidence+' students without usable curriculum evidence in the selected results.';
 $('interventions').innerHTML=i.groups.length?i.groups.map((g,n)=>'<tr><td><b>'+esc(g.className)+'</b> · '+esc(g.name)+'<small>'+esc(g.id)+'</small></td><td>'+g.revisit+'</td><td>'+g.consolidate+'</td><td><b>'+g.flagged+' / '+g.assessed+'</b><small>'+g.unassessed+' without this tag’s evidence</small></td><td>'+g.limited+'</td><td><button class="textbtn" data-intervention="'+n+'">View group</button></td></tr>').join(''):'<tr><td colspan="6">'+empty('No intervention groups in the selected results.')+'</td></tr>';
}
function interventionHtml(g){
 const table=(priority,label,advice)=>{
  const members=g.members.filter(m=>m.priority===priority);
  return members.length?'<h3>'+label+' ('+members.length+')</h3><p>'+advice+'</p><div class="scroll"><table><thead><tr><th>Student code</th><th>Marks earned</th><th>Attempts</th><th>Evidence</th></tr></thead><tbody>'+members.map(m=>'<tr><td>'+esc(m.code)+'</td><td>'+percentage(m.percent)+'<small>'+m.earned+'/'+m.available+' marks</small></td><td>'+m.attempts+'</td><td>'+ (m.limited?'Limited evidence':'Multiple attempts and ≥3 marks')+'</td></tr>').join('')+'</tbody></table></div>':'';
 };
 return '<p>'+esc(g.id)+' · '+g.flagged+' flagged of '+g.assessed+' students with usable tag evidence; '+g.unassessed+' students with results but no usable evidence for this concept.</p>'+table('review','Revisit','Review the key idea with a worked example, then check understanding using new questions.')+table('consolidate','Consolidate','Use retrieval practice and ask students to explain their reasoning.')+'<p class="note">Limited evidence: fewer than two attempts or fewer than three available marks. Time pressure may affect marks; use untimed follow-up before drawing conclusions. Membership is a teaching suggestion, not a permanent ability group.</p>'+tagHandoff([g.id]);
}
const precisePct=v=>v.toFixed(1)+'%';
const pp=v=>(Math.abs(v)<0.05?'0.0':(v>0?'+':'')+v.toFixed(1))+' pp';
const contextLabel=c=>c==='same'?'Same reported context':'Different reported context';
function renderProgress(){
 const p=view.progress;
 $('progressScope').textContent=p.pairCount+' paired student–concept results · '+p.students+' distinct student/class identities · '+p.single+' single-observation histories · '+(p.tied+p.unorderable)+' histories excluded for unclear receipt order.';
 $('progress').innerHTML=p.groups.length?p.groups.map((g,n)=>'<tr><td><b>'+esc(g.className)+'</b> · '+esc(g.name)+'<small>'+esc(g.id)+'</small></td><td>'+contextLabel(g.context)+'</td><td>'+g.n+'</td><td>'+precisePct(g.first)+'</td><td>'+precisePct(g.last)+'</td><td><b>'+pp(g.delta)+'</b></td><td>'+g.higher+' / '+g.unchanged+' / '+g.lower+'</td><td>'+g.limited+'</td><td><button class="textbtn" data-progress="'+n+'">Inspect pairs</button></td></tr>').join(''):'<tr><td colspan="9">'+empty('No comparable ordered pairs in the selected history.')+'</td></tr>';
}
function endpoint(o){
 return '<b>'+precisePct(o.percent)+'</b><small>'+o.earned+'/'+o.available+' marks · '+esc(when(o.date))+'</small><small>'+esc(o.activity||o.activityId)+' · '+esc(o.version||'unspecified version')+' · '+esc(o.mode||'unspecified mode')+' · '+esc(o.timer||'timer not recorded')+(o.mixed?' · '+esc(A.scopeLabels[o.scope]||'unknown scope'):'')+'</small>';
}
function progressHtml(g){
 const rows=g.members.map(m=>'<tr><td>'+esc(m.code)+'</td><td>'+endpoint(m.first)+'</td><td>'+endpoint(m.last)+'</td><td><b>'+pp(m.delta)+'</b><small>'+m.observations+' observations'+(m.limited?' · limited evidence':'')+'</small></td></tr>').join('');
 return '<p>'+esc(g.id)+' · '+contextLabel(g.context)+' · '+g.n+' matched students. '+precisePct(g.first)+' to '+precisePct(g.last)+' (mean '+pp(g.delta)+').</p><div class="scroll"><table><thead><tr><th>Student code</th><th>Earlier</th><th>Later</th><th>Change</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="note">Limited evidence: fewer than three available marks at either endpoint. Dates refer to receipt order. Repeated questions, changed difficulty and time pressure can affect scores; a rise does not demonstrate intervention impact.</p>';
}
function studentProgress(s){
 const history=view.progress.groups.filter(g=>g.className===s.className).flatMap(g=>g.members.filter(m=>m.code===s.id));
 return '<h3>Progress over time</h3><p class="note">All matching verified history, regardless of Attempts setting. Scores are descriptive, not equivalent-test gains.</p>'+(history.length?'<div class="scroll"><table><thead><tr><th>Concept</th><th>Earlier</th><th>Later</th><th>Change</th></tr></thead><tbody>'+history.map(m=>'<tr><td>'+esc(m.name)+'<small>'+esc(m.id)+' · '+contextLabel(m.context)+'</small></td><td>'+endpoint(m.first)+'</td><td>'+endpoint(m.last)+'</td><td>'+pp(m.delta)+'<small>'+m.observations+' observations'+(m.limited?' · limited evidence':'')+'</small></td></tr>').join('')+'</tbody></table></div>':empty('No ordered pair of usable scores for this student in the selected history.'));
}
function renderStudents(){
 const term=$('search').value.trim().toLowerCase(),list=view.students.filter(s=>(s.id+' '+s.className).toLowerCase().includes(term));
 $('students').innerHTML=list.length?list.map(s=>'<tr><td><b>'+esc(s.id)+'</b></td><td>'+esc(s.className)+'</td><td>'+s.attempts+'</td><td>'+s.effort+'</td><td><strong>'+percentage(s.percent)+'</strong><small>'+s.earned+'/'+s.available+' marks</small></td><td>'+esc(when(s.latest))+'</td><td>'+revisionSummary(s.revision)+'</td><td><button class="textbtn" data-student="'+view.students.indexOf(s)+'">Revision &amp; attempts</button></td></tr>').join(''):'<tr><td colspan="8">'+empty('No students match this selection.')+'</td></tr>';
 $('studentCount').textContent=list.length+' of '+view.students.length+' students shown. Search affects only this table; CSV uses the report filters.';
}
function show(title,html){$('detailTitle').textContent=title;$('detailBody').innerHTML=html;$('detail').showModal();}
$('progress').addEventListener('click',ev=>{const b=ev.target.closest('[data-progress]');if(!b)return;const g=view.progress.groups[Number(b.dataset.progress)];if(g)show(g.className+' · '+g.name,progressHtml(g));});
$('interventions').addEventListener('click',ev=>{const b=ev.target.closest('[data-intervention]');if(!b)return;const g=view.interventions.groups[Number(b.dataset.intervention)];if(g)show(g.className+' · '+g.name,interventionHtml(g));});
$('questions').addEventListener('click',ev=>{const b=ev.target.closest('[data-question]');if(!b)return;const q=view.questions[Number(b.dataset.question)];show(q.question,'<p>'+esc(q.activity)+' · '+q.n+' responses · '+percentage(q.percent)+' marks earned</p><div class="detail-item"><h3>Correct answer</h3><p>'+esc(q.correctAnswer)+'</p></div><p>'+q.timeouts+' recorded timeouts · '+q.unrecorded+' without validated timing · median '+seconds(q.medianMs)+' (submitted timed answers, mixed limits possible)</p><h3>Other incorrect responses</h3>'+(q.answers.length?q.answers.map(a=>bar(a.answer,100*a.count/q.n,a.count+' of '+q.n+' responses')).join(''):empty('No other incorrect responses.')));});
$('students').addEventListener('click',ev=>{const b=ev.target.closest('[data-student]');if(!b)return;const s=view.students[Number(b.dataset.student)];show(s.name+' · '+s.className,studentRetrieval(s)+'<section><h3>Delayed retrieval evidence</h3>'+lagHtml(s.lag,true)+'</section>'+revisionHtml(s.revision,studentProgress(s))+s.rows.map(r=>'<div class="detail-item"><h3>'+esc(r['Activity Title'])+' · '+percentage(A.pct(r.Score,r['Total Marks']))+'</h3><p>'+esc(when(r['Received Timestamp']))+' · '+esc(r.Mode)+(A.isMixed(r)?' · '+esc(A.scopeLabels[r['Content Scope']]||'unknown scope')+' · '+esc(r['As Of Date']):'')+' · '+r.Score+'/'+r['Total Marks']+' marks</p><details><summary>Curriculum breakdown and incorrect responses</summary>'+ (model.curriculum.get(A.session(r))||[]).map(c=>bar(c['Curriculum Name'],A.pct(c['Marks Awarded'],c['Marks Available']),c['Marks Awarded']+'/'+c['Marks Available']+' marks')).join('')+ (model.responses.get(A.session(r))||[]).filter(q=>q['Correct?']==='No').map(q=>'<div class="detail-item"><b>'+esc(q['Question Text'])+'</b>'+(A.isMixed(q)?'<small>'+esc(q['Source Bank ID'])+' · v'+esc(q['Source Bank Version'])+' · '+esc(retrievalLabels[q['Allocation Category']])+'</small>':'')+'<p>'+(A.timing(q,r['Timer Mode'])?.timeout?'Timed out':'Selected: '+esc(q['Selected Answer']))+'<br>Correct: '+esc(q['Correct Answer'])+'</p></div>').join('')+'</details></div>').join(''));});
$('close').addEventListener('click',()=>$('detail').close());
for(const id of ['activity','class','mode','retrievalScope','attempts'])$(id).addEventListener('change',render);
$('search').addEventListener('input',renderStudents);
$('reset').addEventListener('click',()=>{$('activity').value=activityOptions[0][0];$('class').value='';$('mode').value='';$('retrievalScope').value='';$('attempts').value='latest';$('search').value='';render();});
$('export').addEventListener('click',()=>{const blob=new Blob(['\uFEFF',A.csv(view.rows)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SB3K-synthetic-filtered-attempts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
render();
