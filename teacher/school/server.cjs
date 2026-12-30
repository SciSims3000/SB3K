'use strict';
// Loopback-only synthetic demonstration. Deliberately not an SSO server.
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {SchoolAccess,fixture,issuer,domain}=require('./access.cjs'),{RegistryStore}=require('./store.cjs');
function createServer(file,port=8770,{initialState=null,today,archive=null,readOnly=false,closeArchive=()=>{}}={}){
 const store=new RegistryStore(file,initialState),profiles=fixture().accounts.map(({id,kind})=>({id,kind}));
 const initial=store.load();let committed=JSON.stringify(initial);
 const app=new SchoolAccess(initial,{today,archive,verify:async id=>profiles.some(p=>p.id===id)?{iss:issuer,sub:'fixture-'+id,hd:domain,email_verified:true}:null,persist:(next,prior)=>{store.save(next,prior);committed=JSON.stringify(next);}});
 const sessions=new Map(),publisher=new (require('./sheet-sources.cjs').SheetPublisher)(app);
 const assets={'/':['admin.html','text/html; charset=utf-8'],'/admin.js':['admin.js','text/javascript; charset=utf-8'],'/admin.css':['admin.css','text/css; charset=utf-8'],'/workspace.js':['workspace.js','text/javascript; charset=utf-8']};
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
  const sid=(req.headers.cookie||'').match(/(?:^|;\s*)sb3k_demo=([a-f0-9]{64})(?:;|$)/)?.[1];
  const session=sessions.get(sid);
  try{
   const host='127.0.0.1:'+(server.address()?.port||port),origin='http://'+host;
   if(req.headers.host!==host)return reply(403,{error:'Loopback host required.'});
   if(req.method==='GET'&&Object.hasOwn(assets,req.url)){const [name,type]=assets[req.url];res.writeHead(200,{'Content-Type':type});return res.end(fs.readFileSync(path.join(__dirname,name)));}
   if(req.method==='GET'&&req.url==='/api/profiles')return reply(200,profiles);
   if(JSON.stringify(store.load())!==committed)return reply(409,{error:'Registry changed on disk; restart the preview.'});
   if(req.method==='POST'){
    if(req.headers.origin!==origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return reply(403,{error:'Same-origin JSON required.'});
    const chunks=[];let size=0;for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>2100000)return reply(413,{error:'Request too large.'});chunks.push(b);}const raw=Buffer.concat(chunks).toString('utf8');
    if(JSON.stringify(store.load())!==committed)return reply(409,{error:'Registry changed on disk; restart the preview.'});
    const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))return reply(400,{error:'Invalid request.'});
    if(req.url==='/api/demo-login'){
     const s=await app.signIn(data.profile);if(session)app.signOut(session.s);sessions.delete(sid);
     for(const [k,v] of sessions)if(v.expires<=Date.now())sessions.delete(k);
     if(sessions.size>=1000)return reply(503,{error:'Demo session capacity reached.'});
     const id=crypto.randomBytes(32).toString('hex');sessions.set(id,{s,expires:Date.now()+3600000});res.setHeader('Set-Cookie','sb3k_demo='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600');return reply(200,app.home(s));
    }
    if(!session||session.expires<=Date.now()){if(session){app.signOut(session.s);sessions.delete(sid);}return reply(401,{error:'Choose a fictional profile.'});}
    const s=session.s;
    if(req.url==='/api/logout'){app.signOut(s);sessions.delete(sid);res.setHeader('Set-Cookie','sb3k_demo=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return reply(200,{ok:true});}
    const actions={'/api/followup-start':()=>app.startFollowup(s,data),'/api/followup-submit':()=>app.submitFollowup(s,data),'/api/retrieval-report':()=>app.retrievalReport(s,data),'/api/student-profile':()=>app.studentProfile(s,data),'/api/sheet-source-toggle':()=>app.setSheetSource(s,data),'/api/sheet-preview':()=>publisher.preview(s,data),'/api/sheet-publish':()=>publisher.publish(s,data),'/api/grants':()=>app.setTeachingGrants(s,data),'/api/staff-active':()=>app.setStaffActive(s,data),'/api/classes':()=>app.addClass(s,data),'/api/transfer':()=>app.transferStudent(s,data),'/api/bank-validate':()=>app.validateBank(s,data),'/api/bank-publish':()=>app.publishBank(s,data),'/api/bank-copy':()=>app.copyBank(s,data),'/api/release-preview':()=>app.previewRelease(s,data),'/api/release-publish':()=>app.release(s,data),'/api/practice-start':()=>app.startPractice(s,data),'/api/practice-submit':()=>app.submitPractice(s,data)};
    if(Object.hasOwn(actions,req.url)){if(readOnly&&req.url!=='/api/student-profile')return reply(403,{error:'Six-year archive preview is read-only.'});return reply(200,await actions[req.url]());}
   }
   if(req.method==='GET'){
    if(!session||session.expires<=Date.now()){if(session){app.signOut(session.s);sessions.delete(sid);}return reply(401,{error:'Choose a fictional profile.'});}
    if(req.url==='/api/home')return reply(200,app.home(session.s));
    if(req.url==='/api/registry')return reply(200,{...app.registry(session.s),archiveDemo:readOnly});
    if(req.url==='/api/teacher-workspace')return reply(200,{...app.teacherWorkspace(session.s),archiveDemo:readOnly});
    if(req.url==='/api/student-workspace')return reply(200,{...app.studentWorkspace(session.s),archiveDemo:readOnly});
   }
   return reply(404,{error:'Not found.'});
  }catch(err){const message=err.message==='Access denied.'?'Access denied.':err instanceof SyntaxError?'Invalid JSON.':err.message;return reply(message==='Access denied.'?403:400,{error:message});}
 });
 server.on('close',()=>{store.close();closeArchive();});return server;
}
if(require.main===module){const port=Number(process.argv[3]||8770);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');const file=process.argv[2];if(!file)throw Error('Supply a private synthetic SQLite file path.');createServer(file,port).listen(port,'127.0.0.1',()=>console.log('Fictional SB3K admin preview: http://127.0.0.1:'+port));}
module.exports={createServer};
