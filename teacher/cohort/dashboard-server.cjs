/* Loopback-only offline synthetic teacher dashboard, no external data source or writes. */
'use strict';
const {fixture}=require('./fixtures.cjs'),{fixtureEnvelope}=require('./model.cjs'),{createDashboardService}=require('./dashboard-service.cjs');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
function demoStore(){
 const f=fixture({count:12}),store=f.store();
 for(const year of store.years){
  for(const [n,md] of ['02-10','03-03','08-15','11-20'].entries())for(let i=0;i<12;i++){
   if(i===11&&year<2030)continue;
   const e=f.event(i,year,year+'-'+md,n,{questions:20});
   for(const [j,q] of e.responses.entries())q.marksEarned=((i*3+j*7+n*11+year*13)%20)<(10+Math.min(7,year-2027)+n)?1:0;
   store.accept('SYNTH-'+year+'-H'+(n<2?1:2),fixtureEnvelope(e));
  }
  for(const p of store.yearPartitions(year))store.reconcile(p.id);
  store.commit(store.prepare(year));
 }
 return store;
}
function createServer(store=demoStore()){
 const grant={...store.scope,role:'synthetic-reader',years:store.years,classes:[...new Set(store.roster.enrolments.map(e=>e.classCode))]};
 const service=createDashboardService(store,grant);
 const assets={'/':['index.html','text/html'],'/dashboard.js':['dashboard.js','text/javascript'],'/dashboard.css':['dashboard.css','text/css'],'/base.css':['../../dashboard.css','text/css']};
 return http.createServer((req,res)=>{
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
  const send=(status,body,type='application/json')=>{res.writeHead(status,{...headers,'Content-Type':type+'; charset=utf-8'});res.end(type==='application/json'?JSON.stringify(body):body)};
  // Reject non-loopback Host and cross-site requests; never publish this demo.
  if(!/^127\.0\.0\.1(?::\d+)?$/.test(req.headers.host||'')||req.headers['sec-fetch-site']&& !['same-origin','none'].includes(req.headers['sec-fetch-site']))return send(403,{error:'Unavailable'});
  if(req.method!=='GET')return send(405,{error:'Unavailable'});
  try{
   const u=new URL(req.url,'http://127.0.0.1');
   if(assets[u.pathname]&&!u.search){const [file,type]=assets[u.pathname];return send(200,fs.readFileSync(path.join(__dirname,'dashboard',file),'utf8'),type);}
   if(u.pathname==='/api/catalogue'&&!u.search)return send(200,service.catalogue());
   if(u.pathname==='/api/profile'&&u.searchParams.size===2&&u.searchParams.getAll('code').length===1&&u.searchParams.getAll('year').length===1&&/^20\d\d$/.test(u.searchParams.get('year')))return send(200,service.profile(u.searchParams.get('code'),Number(u.searchParams.get('year'))));
  }catch(e){return send(404,{error:'No authorised fictional profile available.'});}
  send(404,{error:'Unavailable'});
 });
}
if(require.main===module){const port=Number(process.env.PORT||8768);createServer().listen(port,'127.0.0.1',()=>console.log('Synthetic cohort dashboard: http://127.0.0.1:'+port));}
module.exports={demoStore,createServer};
