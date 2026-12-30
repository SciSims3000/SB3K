const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const B=vm.runInNewContext(extract('builder-model')+';Builder'),fixture=()=>B.normaliseIdentity(JSON.parse(fs.readFileSync('activities/demo-science-7-1.json','utf8')));
test('timer mode optional, validates four choices, and preserves generator settings',()=>{
 const a=fixture();assert.equal(B.validate(a).length,0);
 for(const mode of ['untimed','normal','turbo','insane']){a.settings.timerMode=mode;assert.equal(B.validate(a).length,0);assert.equal(B.parse(B.serialise(a)).settings.timerMode,mode)}
 a.settings.timerMode='custom';assert.ok(B.validate(a).some(e=>/timer/.test(e.message)));
 a.settings.timerMode='turbo';
 const {activity}=B.generateQuiz(a,{id:'timed-generated',title:'Timed generated',count:3},()=>0.3);
 assert.equal(activity.settings.timerMode,'turbo');
 const targetPath='activities/'+activity.activityId+'.json',p=require('../teacher/publishing/publish.cjs').plan(process.cwd(),{schema:1,status:'pending-review',activity:JSON.parse(JSON.stringify(activity)),manifestEntry:{id:activity.activityId,title:activity.title,subject:activity.subject,yearLevel:activity.yearLevel,path:targetPath},targetPath});
 assert.equal(JSON.parse(p.files[targetPath]).settings.timerMode,'turbo');
});
test('editor timing dropdown saves choice to local draft',()=>{
 const els=new Map(),stored=new Map();function el(id){if(!els.has(id))els.set(id,{value:'',textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]}});return els.get(id)}
 const ctx=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),ctx);
 vm.runInContext('replace('+JSON.stringify(fixture())+')',ctx);assert.match(el('metadata').innerHTML,/Normal \(30 s\)/);assert.match(el('metadata').innerHTML,/Insane \(5 s\)/);
 el('metadata').events.input({target:{dataset:{field:'settings.timerMode'},value:'insane',type:'select-one'}});
 assert.equal(JSON.parse(stored.get('sb3k.quiz-editor.draft.v2')).activity.settings.timerMode,'insane');
});
