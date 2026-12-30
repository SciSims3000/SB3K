const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('teacher/builder/index.html','utf8'),extract=id=>html.split('<script id="'+id+'">')[1].split('</script>')[0];
const B=vm.runInNewContext(extract('builder-model')+';Builder');
const fixture=()=>JSON.parse(fs.readFileSync('activities/year7-cells-revision.json','utf8'));
const base={id:'preset-generated',title:'Preset generated'};
test('four presets generate exact counts, coverage defaults, untimed and immediate feedback without mutating source',()=>{
 const a=fixture();a.settings.timerMode='insane';a.settings.feedback.afterEachQuestion=false;const before=JSON.stringify(a);
 for(const [key,count] of [['quick-check',10],['lesson-review',20],['topic-revision',30],['extended-revision',50]]){
  const p=B.quizPreset(key);assert.equal(p.count,count);assert.equal(p.strategy,'coverage');
  const {activity,report}=B.generateQuiz(a,{...base,...p},()=>0.3);
  assert.equal(activity.questions.length,count);assert.equal(report.count,count);assert.equal(new Set(activity.questions.map(q=>q.id)).size,count);
  assert.equal(activity.settings.timerMode,'untimed');assert.equal(activity.settings.feedback.afterEachQuestion,true);assert.equal(activity.settings.feedback.showCorrectAnswers,true);assert.equal(activity.settings.feedback.showExplanations,true);
  assert.equal(JSON.stringify(a),before);
 }
 assert.throws(()=>B.quizPreset('constructor'));const p=B.quizPreset('quick-check');p.count=2;assert.equal(B.quizPreset('quick-check').count,10);
});
test('custom settings preserve originals by default, support timing/feedback overrides, reject invalid settings and insufficient banks',()=>{
 const a=fixture();a.settings.timerMode='normal';const before=JSON.stringify(a);
 const unchanged=B.generateQuiz(a,{...base,count:4},()=>0.3).activity;
 assert.equal(unchanged.settings.timerMode,'normal');assert.deepEqual(JSON.parse(JSON.stringify(unchanged.settings.feedback)),a.settings.feedback);
 const custom=B.generateQuiz(a,{...base,...B.quizPreset('quick-check'),count:6,timerMode:'turbo',feedbackMode:'withhold'},()=>0.3).activity;
 assert.equal(custom.questions.length,6);assert.equal(custom.settings.timerMode,'turbo');assert.equal(custom.settings.feedback.afterEachQuestion,false);
 assert.equal(JSON.stringify(a),before);
 assert.throws(()=>B.generateQuiz(a,{...base,count:1,timerMode:'unknown'}));assert.throws(()=>B.generateQuiz(a,{...base,count:1,feedbackMode:'unknown'}));
 a.questions=a.questions.slice(0,8);assert.throws(()=>B.generateQuiz(a,{...base,...B.quizPreset('quick-check')}),/Only 8 questions/);
});
test('preset dialog preserves selected tags, warns about small banks, updates preview and invalidates old candidate on custom change',()=>{
 const els=new Map(),stored=new Map();let opened=null;
 function el(id){if(!els.has(id))els.set(id,{id,value:'',selectedOptions:[],textContent:'',innerHTML:'',events:{},addEventListener(k,v){this.events[k]=v},querySelectorAll(){return[]},showModal(){opened=id},close(){opened=null}});return els.get(id)}
 const c=vm.createContext({document:{getElementById:el},localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},confirm:()=>true,location:{search:'?view=generate'},URLSearchParams});
 for(const id of ['builder-model','library-model','builder-ui'])vm.runInContext(extract(id),c);
 const a=fixture();vm.runInContext('replace('+JSON.stringify(a)+')',c);el('generate-quiz').onclick();assert.equal(opened,'generate-dialog');
 const choose=key=>{el('generate-preset').value=key;el('generate-preset').events.change()};
 const tag=a.questions.find(q=>q.curriculum.length).curriculum[0].id;el('generate-tags').selectedOptions=[{value:tag}];choose('quick-check');
 assert.equal(el('generate-tags').selectedOptions[0].value,tag);assert.equal(el('generate-count').value,'10');
 // Clear filters deliberately for the full-bank preview.
 el('generate-tags').selectedOptions=[];el('generate-preview-button').onclick();assert.equal(el('generate-save').disabled,false);assert.match(el('generate-preview').innerHTML,/Untimed/);
 el('generate-timer').value='normal';el('generate-timer').events.input();assert.equal(el('generate-save').disabled,true);assert.equal(el('generate-preset').value,'custom');
 el('generate-preview-button').onclick();assert.match(el('generate-preview').innerHTML,/30 s\/question; 5 min 0 s/);
 el('generate-save').onclick();assert.equal(vm.runInContext('readLibrary().entries[0].revisions[0].activity.settings.timerMode',c),'normal');
 assert.equal(vm.runInContext('JSON.stringify(activity)',c),JSON.stringify(a));
 const small={...a,questions:a.questions.slice(0,6)};vm.runInContext('replace('+JSON.stringify(small)+')',c);el('generate-quiz').onclick();choose('extended-revision');
 assert.equal(el('generate-count').value,'50');assert.match(el('generate-preset-note').textContent,/Only 6/);el('generate-preview-button').onclick();assert.equal(el('generate-save').disabled,true);assert.match(el('generate-status').textContent,/Only 6/);
});
