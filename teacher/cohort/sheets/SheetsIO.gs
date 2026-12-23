/* Apps Script transport for explicitly configured fictional workbooks.
 * No network/public writer; requires one project lock and exclusive owner control.
 */
class CohortSheetsIO {
 constructor(books,lock,flush){
  this.books=books;this.lock=lock;this.flush=flush;this.width=34;this.chunk=20000;this.maxRows=20000;
 }
 locked(fn){if(!this.lock.tryLock(15000))throw Error('Cohort busy. Retry later.');try{return fn()}finally{this.lock.releaseLock();}}
 sheet(book,tab){
  const b=this.books[book],s=b&&b.getSheetByName(tab);
  if(!s||s.getMaxColumns()<this.width||s.getRange(1,1).getValue()!=='SB3K synthetic records v1')throw Error('Missing cohort tab or schema.');
  if(s.getLastRow()>this.maxRows+1)throw Error('Cohort table exceeds configured limit.');
  return s;
 }
 row(key,value){
  if(typeof key!=='string'||!/^[A-Za-z0-9:_-]{1,200}$/.test(key))throw Error('Invalid storage key.');
  const json=JSON.stringify(value),parts=[];
  // Split at UTF-16 boundaries without breaking surrogate pairs.
  for(let i=0;i<json.length;){let end=Math.min(json.length,i+this.chunk);if(end<json.length&&/[\uD800-\uDBFF]/.test(json[end-1]))end--;parts.push('J:'+json.slice(i,end));i=end;}
  if(parts.length>this.width-2)throw Error('Record exceeds safe transport width.');
  return ['K:'+key,'N:'+parts.length,...parts,...Array(this.width-2-parts.length).fill('')];
 }
 decode(row){
  if(typeof row[0]!=='string'||!row[0].startsWith('K:')||typeof row[1]!=='string'||!/^N:[1-9][0-9]*$/.test(row[1]))throw Error('Malformed stored record.');
  const n=Number(row[1].slice(2));if(n>this.width-2||row.slice(2,2+n).some(x=>typeof x!=='string'||!x.startsWith('J:'))||row.slice(2+n).some(x=>x!==''))throw Error('Incomplete stored record.');
  return {key:row[0].slice(2),value:JSON.parse(row.slice(2,2+n).map(x=>x.slice(2)).join(''))};
 }
 find(s,key){
  const last=s.getLastRow();if(last<2)return null;
  const positions=s.getRange(2,1,last-1,1).createTextFinder('K:'+key).matchEntireCell(true).matchCase(true).useRegularExpression(false).findAll();
  if(positions.length>1)throw Error('Duplicate record key.');
  return positions[0]?.getRow()||null;
 }
 get(book,tab,key){const s=this.sheet(book,tab),r=this.find(s,key);return r?this.decode(s.getRange(r,1,1,this.width).getValues()[0]).value:null;}
 list(book,tab){
  const s=this.sheet(book,tab),last=s.getLastRow(),out=[],seen=new Set();
  for(let row=2;row<=last;row+=100){
   const values=s.getRange(row,1,Math.min(100,last-row+1),this.width).getValues();
   for(const v of values){const r=this.decode(v);if(seen.has(r.key))throw Error('Duplicate record key.');seen.add(r.key);out.push(r);}
  }return out;
 }
 write(s,start,rows){
  if(start+rows.length-1>this.maxRows+1)throw Error('Cohort table capacity reached.');
  if(start+rows.length-1>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),start+rows.length-1-s.getMaxRows());
  const range=s.getRange(start,1,rows.length,this.width);
  range.setValues(rows);this.flush();
  const read=range.getValues();
  if(JSON.stringify(read)!==JSON.stringify(rows))throw Error('Write verification failed.');
 }
 put(book,tab,key,value){const s=this.sheet(book,tab),pos=this.find(s,key)||s.getLastRow()+1;this.write(s,pos,[this.row(key,value)]);}
 putImmutableMany(book,tab,entries){
  const s=this.sheet(book,tab),old=new Map(this.list(book,tab).map(r=>[r.key,r.value])),rows=[];
  for(const {key,value} of entries){if(old.has(key)){if(CohortRuntime.digest(old.get(key))!==CohortRuntime.digest(value))throw Error('Immutable record conflict.');}else{rows.push(this.row(key,value));old.set(key,value);}}
  for(let i=0;i<rows.length;i+=50)this.write(s,s.getLastRow()+1,rows.slice(i,i+50));
 }
}
