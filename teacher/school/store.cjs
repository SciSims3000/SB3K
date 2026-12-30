'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),{fixture,validate}=require('./access.cjs');
const hash=s=>crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex');
class RegistryStore{
 constructor(file,initialState=null){
  if(!fs.existsSync(file)){fs.closeSync(fs.openSync(file,'wx',0o600));const db=new DatabaseSync(file);try{db.exec('CREATE TABLE registry (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, checksum TEXT NOT NULL)');const s=validate(initialState||fixture());db.prepare('INSERT INTO registry VALUES(1,?,?)').run(JSON.stringify(s),hash(s));}finally{db.close();}}
  this.db=new DatabaseSync(file);this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');this.load();
 }
 load(){const r=this.db.prepare('SELECT payload,checksum FROM registry WHERE id=1').get();if(!r)throw Error('Registry missing.');const state=JSON.parse(r.payload);if(hash(state)!==r.checksum)throw Error('Registry integrity check failed.');return validate(state);}
 save(next,prior){
  validate(next);const json=JSON.stringify(next);if(Buffer.byteLength(json)>5_000_000)throw Error('Synthetic registry limit reached.');
  this.db.exec('BEGIN IMMEDIATE');try{
   const current=this.load();if(hash(current)!==hash(prior))throw Error('Registry changed on disk; restart the preview.');
   const r=this.db.prepare('UPDATE registry SET payload=?,checksum=? WHERE id=1 AND checksum=?').run(json,hash(next),hash(prior));if(r.changes!==1)throw Error('Registry changed; restart.');
   this.db.exec('COMMIT');
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 close(){this.db.close();}
}
module.exports={RegistryStore};
