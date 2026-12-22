'use strict';
const fail=m=>{throw Error(m)};
const headers=['Question ID','Section ID','Section name','Question','Option A','Option B','Option C','Option D','Correct option','Marks','Difficulty','Feedback'];
const template=headers.join('\t')+'\nq1\tcell-structure\tCell structure\tWhich structure contains most DNA?\tNucleus\tMembrane\tVacuole\tCell wall\tA\t1\tstandard\tThe nucleus contains most DNA.\nq2\tcell-structure\tCell structure\tWhich structure controls entry to the cell?\tNucleus\tMembrane\tVacuole\tCell wall\tB\t1\teasy\tThe membrane controls entry and exit.\nq3\tclassification\tClassification\tWhich group contains animals with backbones?\tFungi\tPlants\tInvertebrates\tVertebrates\tD\t1\tstandard\tVertebrates have backbones.';
function splitTable(text){
 if(typeof text!=='string'||text.length>2000000)fail('Paste a spreadsheet with at most 2 MB of text.');
 const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),delimiter=input.split('\n')[0].includes('\t')?'\t':',';
 const rows=[];let row=[],field='',quoted=false,closed=false;
 const cell=()=>{row.push(field);field='';closed=false};
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(quoted){if(c==='"'){if(input[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
  if(c===delimiter){cell();continue;}if(c==='\n'){cell();rows.push(row);row=[];continue;}
  if(closed)fail('Unexpected text after a quoted field.');
  if(c==='"'){if(field)fail('Quote must start a field.');quoted=true;}else field+=c;
 }
 if(quoted)fail('Unclosed quoted field.');if(field||row.length||closed){cell();rows.push(row);}
 return rows.filter(r=>r.some(v=>v.trim()));
}
const idRE=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
function parseBank(text){
 let rows;try{rows=splitTable(text)}catch(e){return {errors:[e.message],questions:[]}}
 if(!rows.length||rows[0].length!==headers.length||headers.some((h,i)=>rows[0][i].trim()!==h))return {errors:['Use the template column headings in the original order.'],questions:[]};
 if(rows.length<2||rows.length>501)return {errors:['Enter 1–500 questions.'],questions:[]};
 const questions=[],errors=[],ids=new Set(),sections=new Map();
 for(const [i,raw] of rows.slice(1).entries()){
  const prefix='Row '+(i+2)+': ',err=m=>errors.push(prefix+m);
  if(raw.length!==headers.length){err('Expected '+headers.length+' columns.');continue;}
  const [id,section,name,question,a,b,c,d,correct,marks,difficulty,feedback]=raw.map(v=>v.trim()),options=[a,b,c,d];
  if(!idRE.test(id)||ids.has(id))err('Question ID must be unique and contain only letters, numbers, hyphens or underscores.');ids.add(id);
  if(!idRE.test(section)||!name||name.length>200)err('Enter a valid section ID and section name.');
  if(sections.has(section)&&sections.get(section)!==name)err('Use the same name for each section ID.');sections.set(section,name);
  if(!question||question.length>2000||options.some(o=>!o||o.length>500)||new Set(options).size!==4)err('Enter a question and four distinct answers.');
  if(!/^[A-D]$/.test(correct))err('Correct option must be A, B, C or D.');
  if(!/^[1-9][0-9]?$/.test(marks))err('Marks must be a whole number from 1 to 99.');
  if(!['easy','standard','hard'].includes(difficulty))err('Difficulty must be easy, standard or hard.');
  if(feedback.length>2000)err('Feedback is too long.');
  if(raw.some(v=>/^[\s]*[=+@]/.test(v)))err('Formula-like cell content is not accepted. Enter plain text.');
  questions.push({id,type:'mcq',difficulty,curriculum:[{id:section,name}],question,options,answer:options['ABCD'.indexOf(correct)],marks:Number(marks),feedback});
 }
 return {errors,questions:errors.length?[]:questions};
}
module.exports={parseBank,template,headers};
