(function(root){
'use strict';
function mount({accepted=[],meta={},privateStage=false,sample=[]}={}){
 const R=root.SB3KRoster,$=id=>document.getElementById('roster-'+id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let roster=[],reports=accepted,snapshot=meta,current=null;
 const status=(id,s)=>$(id).textContent=s;
 function classChoices(){const selected=$('class').value,classes=[...new Set(roster.map(r=>r.classCode))];$('class').innerHTML=classes.length?classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join(''):'<option value="">Import a roster first</option>';$('class').value=classes.includes(selected)?selected:classes[0]||'';}
 function quizChoices(){const selected=$('activity').value;const entries=new Map();for(const r of reports){if(r.Mode!=='homework'||!r['Activity ID']||!r['Activity Version'])continue;const key=JSON.stringify([r['Activity ID'],r['Activity Version']]);entries.set(key,(r['Activity Title']||r['Activity ID'])+' · v'+r['Activity Version']);}const keys=[...entries.keys()];$('activity').innerHTML=[...entries.entries()].map(([k,t])=>'<option value="'+esc(k)+'">'+esc(t)+'</option>').join('')+'<option value="manual">Enter activity ID and version</option>';$('activity').value=keys.includes(selected)||selected==='manual'?selected:keys[0]||'manual';}
 function selection(){return $('activity').value==='manual'?[$('custom-id').value.trim(),$('custom-version').value.trim()]:JSON.parse($('activity').value)}
 function metric(label,value){return '<div class="roster-metric"><span>'+label+'</span><strong>'+value+'</strong></div>'}
 function render(){const manual=$('activity').value==='manual';$('custom-id-row').hidden=!manual;$('custom-version-row').hidden=!manual;current=null;$('copy').disabled=true;
 try{if(!$('class').value)throw Error('Import a synthetic class roster to calculate completion.');const [activityId,version]=selection();const v=R.track(roster,reports,{className:$('class').value,activityId,version,since:$('since').value,privateStage});current=v;
 $('metrics').innerHTML=metric('Enrolled codes',v.total)+metric('Completed',v.completed)+metric('No verified completion',v.outstanding);
 const filter=$('filter').value,rows=v.rows.filter(r=>filter==='all'||(filter==='completed'?r.complete:!r.complete));
 $('rows').innerHTML=rows.map(r=>'<tr><td><strong>'+esc(r.id)+'</strong></td><td class="'+(r.complete?'roster-complete':'roster-outstanding')+'">'+(r.complete?'Completed':'No verified completion')+'</td><td>'+r.attempts+'</td><td>'+(r.percent===null?'—':Math.round(r.percent)+'%')+'</td></tr>').join('')||'<tr><td colspan="4">No matching codes.</td></tr>';
 status('report-status',(v.percent===null?'No roster denominator':Math.round(v.percent)+'% verified completion')+' · '+v.unmatched+' unmatched or invalid reports in selection · '+v.invalidDates+' invalid receipt dates · '+(snapshot.pending||0)+' pending globally (excluded)'+(snapshot.asOf?' · Snapshot '+new Date(snapshot.asOf).toLocaleString('en-AU',{timeZone:'Australia/Sydney'}):''));$('copy').disabled=!v.outstanding;
 }catch(e){$('metrics').innerHTML=metric('Enrolled codes','—')+metric('Completed','—')+metric('No verified completion','—');$('rows').innerHTML='<tr><td colspan="4">No completion report.</td></tr>';status('report-status',e.message)}
 }
 function importRows(rows){const replace=$('replace').checked;if(replace&&roster.length&&!confirm('Replace the roster for the imported classes?'))return;roster=R.merge(roster,rows,replace);classChoices();render();status('import-status',rows.length+' fictional class-code memberships imported. '+roster.length+' memberships in memory.');}
 $('import').onclick=()=>{if(!$('confirm').checked){status('import-status','Confirm that the CSV contains synthetic codes only.');return}$('file').click()};
 $('file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{if(!$('confirm').checked)throw Error('Confirm synthetic-only import.');if(f.size>1000000)throw Error('CSV exceeds 1 MB.');importRows(R.parseCSV(await f.text(),{defaultClass:$('default-class').value.trim(),privateStage}));}catch(err){status('import-status','Import rejected: '+err.message)}finally{e.target.value=''}});
 $('sample').onclick=()=>{const rows=sample.length?sample:[{id:'00000',classCode:'TEST'},{id:'00001',classCode:'TEST'},{id:'00002',classCode:'TEST'}];importRows(rows)};
 $('clear').onclick=()=>{if(roster.length&&!confirm('Clear all class codes from this page?'))return;roster=[];classChoices();render();status('import-status','Roster cleared.')};
 $('template').onclick=()=>{const blob=new Blob(['ZipGrade ID,Class\r\n00000,TEST\r\n00001,TEST\r\n00002,TEST\r\n'],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SB3K-synthetic-zipgrade-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 $('copy').onclick=async()=>{if(!current)return;try{await navigator.clipboard.writeText(current.rows.filter(r=>!r.complete).map(r=>r.id).join('\n'));status('copy-status','Copied outstanding codes.')}catch(e){status('copy-status','Clipboard unavailable; select codes in the table manually.')}};
 for(const id of ['class','activity','filter','since','custom-id','custom-version'])$(id).addEventListener('input',render);
 classChoices();quizChoices();render();
 return {setReports(next,nextMeta){reports=next;snapshot=nextMeta;quizChoices();render()}};
}
root.SB3KRosterPanel={mount};
})(typeof globalThis!=='undefined'?globalThis:this);
