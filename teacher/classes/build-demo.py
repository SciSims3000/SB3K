from pathlib import Path
p=Path(__file__).resolve().parent
panel=(p/'panel.html').read_text()
html='''<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SB3K · Class manager</title><style>body{margin:0;background:#eef4f7;font:15px/1.5 system-ui,sans-serif;color:#17334a}header{background:#102e4b;color:white;padding:18px max(20px,calc((100vw - 1400px)/2));display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}header h1{font-size:24px;margin:0}header a{color:white;margin-left:12px}main{max-width:1400px;margin:auto;padding:18px}*{box-sizing:border-box}'''+(p/'roster.css').read_text()+'''</style></head><body><header><h1>SB3K · Class manager</h1><nav><a href="../workspace/index.html">Teacher workspace</a><a href="../assignments/index.html">Assignments</a><a href="../index.html">Results dashboard (demo)</a></nav></header><main>'''+panel+'''</main><script src="../analytics.js"></script><script src="../demo-fixtures.js"></script><script src="roster.js"></script><script src="roster-ui.js"></script><script>
const demo=makeDemoData(),accepted=SB3KAnalytics.completed(demo).accepted.map(r=>({...r,Class:'TEST-'+r.Class,'Student ID':String(90000+Number(r.Class.slice(-1).charCodeAt(0)-65)*100+Number(r['Student ID'].slice(-2))).padStart(5,'0'),'Student Name':''}));
const sample=['7A','7B','7C'].flatMap((cl,ci)=>Array.from({length:20},(_,i)=>({classCode:'TEST-'+cl,id:String(90000+ci*100+i+1).padStart(5,'0')})));
SB3KRosterPanel.mount({accepted,sample,meta:{pending:1}});
</script></body></html>'''
(p/'index.html').write_text(html)
