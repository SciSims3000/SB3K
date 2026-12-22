"""Build the private Apps Script HTML from the synthetic dashboard modules."""
from pathlib import Path
p=Path(__file__).resolve().parent.parent
html=(p/'index.html').read_text()
# The public workspace navigation does not belong on the private Apps Script origin.
html=html.replace('<a href="workspace/index.html" style="color:white;font-weight:700;text-decoration:underline">Teacher workspace</a>','')
html=html.replace('<link rel="stylesheet" href="dashboard.css">','<style>\n'+(p/'dashboard.css').read_text()+'\n'+(p/'classes/roster.css').read_text()+'\n#loading{max-width:1370px;margin:18px auto;padding:14px 24px;color:#34556e} main[hidden]{display:none}</style>')
html=html.replace('Synthetic demo · no real student data','Private staging · synthetic only')
html=html.replace('<main>','<div id="loading" role="status">Loading verified staging reports…</div><main hidden id="report">')
html=html.replace('↓ Export filtered attempts (.csv)','↓ Export filtered attempts (.csv)').replace('<button id="export"', '<button id="refresh" class="outline">Refresh data</button><button id="export"')
html=html.replace('SB3K teacher dashboard prototype v0.3 · Synthetic data only. No live reporting connection, student roster or authentication.','SB3K private staging dashboard v0.3 · Owner-only synthetic reporting. Code-only roster is in memory; not authorised for production.')
html=html.replace('<footer>',(p/'classes/panel.html').read_text()+'<footer>')
html=html.replace('<span>Selected activity</span>','<span>Selected filters</span>')
html=html.replace('<script src="analytics.js"></script><script src="demo-fixtures.js"></script><script src="dashboard.js"></script>','<script>\n'+(p/'analytics.js').read_text()+'\n'+(p/'classes/roster.js').read_text()+'\n'+(p/'classes/roster-ui.js').read_text()+'\n</script>\n<script>\n'+'''
function bootStaging(data){
'''+(p/'dashboard.js').read_text()
 .replace("'use strict';\nconst A=SB3KAnalytics,data=makeDemoData(),model=A.completed(data),$=id=>document.getElementById(id);","'use strict';\nconst A=SB3KAnalytics,$=id=>document.getElementById(id); let model=A.completed(data);")
 .replace("v[0].toUpperCase()+v.slice(1)", "v?v[0].toUpperCase()+v.slice(1):'(unspecified)'")
 .replace("const activityOptions=", "let activityOptions=")
 .replace("activityOptions[0][0]", "activityOptions[0]?.[0]||''")
 .replace("let view;","let view; let snapshot=data.meta;")
 .replace("model.pending+' demo attempt pending globally (excluded)'","snapshot.mixedCompleted+' verified mixed attempts globally · '+snapshot.pending+' queued globally (excluded) · '+snapshot.legacy+' legacy and '+snapshot.rejected+' inconsistent sessions excluded · Snapshot '+new Date(snapshot.asOf).toLocaleString('en-AU',{timeZone:'Australia/Sydney'})")
 .replace("SB3K-synthetic-filtered-attempts.csv","SB3K-private-staging-filtered-attempts.csv")
 + '''
const rosterPanel=SB3KRosterPanel.mount({accepted:model.accepted,meta:snapshot,privateStage:true});
$('loading').hidden=true;$('report').hidden=false;
$('refresh').addEventListener('click',()=>{
 $('refresh').disabled=true;$('loading').hidden=false;$('loading').textContent='Refreshing private staging reports…';
 google.script.run.withSuccessHandler(next=>{
  if(next.meta.source!=='private-staging'){fail('Unexpected report source');return;}
  model=A.completed(next);snapshot=next.meta;rosterPanel.setReports(model.accepted,snapshot);
  const selected=[$('activity').value,$('class').value,$('mode').value];
  activityOptions=[...new Map(model.accepted.map(r=>[A.activityKey(r),r['Activity Title']])).entries()];
  options($('activity'),activityOptions,'All activities');
  options($('class'),[...new Set(model.accepted.map(r=>r.Class))].sort().map(v=>[v,v]),'All classes');
  options($('mode'),[...new Set(model.accepted.map(r=>r.Mode))].sort().map(v=>[v,v?v[0].toUpperCase()+v.slice(1):'(unspecified)']),'All modes');
  ['activity','class','mode'].forEach((id,i)=>{if([...$(id).options].some(o=>o.value===selected[i]))$(id).value=selected[i];});render();$('loading').hidden=true;$('refresh').disabled=false;
 }).withFailureHandler(()=>{$('loading').textContent='Refresh failed. Showing the previous snapshot.';$('refresh').disabled=false;}).getDashboardData();
});
}
function fail(){document.getElementById('loading').textContent='Private staging reports could not be loaded. Check the owner account and staging configuration.';document.getElementById('report').hidden=true;}
google.script.run.withSuccessHandler(data=>{if(data?.meta?.source!=='private-staging'){fail();return;}bootStaging(data);}).withFailureHandler(fail).getDashboardData();
</script>
''')
(p/'apps-script/Dashboard.html').write_text(html)
