/* Fictional, version-pinned student practice publication; no receiver access. */
(function(root,factory){
    if(typeof module==='object'&&module.exports)module.exports=factory(require('./retrieval.js'));
    else root.SB3KMixedPreview=factory(root.ContinuousRetrieval);
})(typeof globalThis!=='undefined'?globalThis:this,R=>{
    'use strict';
    const publicationId='synthetic-retrieval-demo-v1',asOf='2027-05-12',group='TEST';
    const sources=Object.freeze([
        {id:'year7-universe-revision',version:'1.2',date:'2027-02-01',topics:['SCI-7.1.1','SCI-7.1.2','SCI-7.1.3','SCI-7.1.4','SCI-7.1.5']},
        {id:'year7-forces-revision',version:'1.4',date:'2027-05-03',topics:['SCI-7.2.2','SCI-7.2.3','SCI-7.2.4','SCI-FORCES-BALANCE','SCI-FORCES-CONTACT','SCI-FORCES-GRAVITY']},
        {id:'year7-cells-revision',version:'1.3',date:'2027-05-10',topics:['SCI-7.3.3','year7-cells-revision-cell-structures','year7-cells-revision-microscopy','year7-cells-revision-working-scientifically'],held:['year7-cells-revision-classification']}
    ].map(s=>Object.freeze({...s,topics:Object.freeze(s.topics),held:Object.freeze(s.held||[])})));
    const dates=Object.freeze(['2027-05-12','2027-05-19','2027-05-26','2027-06-02','2027-06-09','2027-06-16','2027-06-23','2027-06-30']);
    const scopes=['continuous','week','fortnight','term','year','all'];
    const labels={current:'This week',earlier:'Earlier this term',previous:'Older learning',personal:'Personal targets'};
    const scopeLabels={continuous:'Continuous retrieval',week:'This week',fortnight:'This fortnight',term:'This term',year:'This year',all:'All released learning'};
    const clone=v=>JSON.parse(JSON.stringify(v));
    function plan(banks){
        if(!Array.isArray(banks)||banks.length!==sources.length||sources.some(s=>!banks.some(b=>b.activityId===s.id&&b.version===s.version)))
            throw Error('The fictional publication references a different question-bank version.');
        const weeks=[
            {year:2027,term:1,week:1,start:'2027-02-01',end:'2027-02-05'},
            {year:2027,term:2,week:1,start:'2027-05-03',end:'2027-05-07'},
            {year:2027,term:2,week:2,start:'2027-05-10',end:'2027-05-14'},
            ...dates.slice(1).map((d,i)=>{const mid=new Date(d+'T00:00:00Z'),day=n=>new Date(mid.valueOf()+n*86400000).toISOString().slice(0,10);return {year:2027,term:2,week:i+3,start:day(-2),end:day(2)}})
        ];
        const releases=sources.flatMap(s=>[...s.topics.map(topicId=>({topicId,status:'scheduled'})),...s.held.map(topicId=>({topicId,status:'held'}))].map(r=>({...r,bankId:s.id,bankVersion:s.version,date:s.date,continuous:true})));
        return {schema:1,revision:1,groups:[{code:group,yearLevel:'Year 7',weeks,releases}]};
    }
    function select(banks,opts,rng=Math.random){
        if(!scopes.includes(opts.scope)||!['any','easy','standard','hard'].includes(opts.difficulty)||![10,20].includes(opts.count))
            throw Error('Choose a valid scope, difficulty and length.');
        const date=opts.asOf??asOf;
        if(!dates.includes(date))throw Error('Choose a valid fictional practice date.');
        const schedule=plan(banks);
        // This first delivery path supports only untimed single-answer MCQ.
        const eligibleBanks=banks.map(b=>({...b,questions:b.questions.filter(q=>q.type==='mcq')}));
        const chosen=R.select(schedule,eligibleBanks,{group,asOf:date,scope:opts.scope,difficulty:opts.difficulty,count:opts.count,weights:R.defaults,targets:[],questionTargets:opts.scope==='continuous'?(opts.questionTargets??[]):[],exposure:opts.scope==='continuous'?(opts.exposure??{}):{}},rng);
        if(!chosen.questions.length)throw Error('No released questions match these choices.');
        return {...chosen,publicationId,weights:clone(R.defaults)};
    }
    function snapshot(chosen,sessionId,studentCode){
        if(!/^SB3K-\d{8}-[A-Z0-9]{1,40}$/.test(sessionId)||!/^000[0-9]{2}$/.test(studentCode))throw Error('Fictional session identity required.');
        return clone({schema:1,sessionId,studentCode,group,selection:{snapshotId:'preview-'+sessionId,publicationId:chosen.publicationId,scheduleRevision:chosen.scheduleRevision,asOf:chosen.asOf,scope:chosen.scope,difficulty:chosen.difficulty,requested:chosen.requested,weights:chosen.weights,actual:chosen.actual},
            items:chosen.questions.map(e=>({questionId:e.questionId,source:{bankId:e.bankId,bankVersion:e.bankVersion,releaseDate:e.releaseDate,category:e.category},questionText:e.question.question,options:e.question.options,correctAnswer:e.question.answer,marks:e.question.marks,difficulty:e.question.difficulty,curriculum:e.question.curriculum}))});
    }
    function activity(chosen,banks){
        const titles=new Map(banks.map(b=>[b.activityId,b.title]));
        return {activityId:'mixed-bank-practice',title:'Continuous Retrieval',subject:'Science',yearLevel:'Year 7',topic:'Cumulative revision',version:'2.0',mode:'practice',
            settings:{fixedQuestionSet:true,shuffleQuestions:false,shuffleOptions:false,allowBack:true,showFinalScore:true,feedback:{afterEachQuestion:true,onResultsScreen:true,showCorrectAnswers:true,showExplanations:true}},
            questions:chosen.questions.map(e=>({...clone(e.question),source:{bankId:e.bankId,bankVersion:e.bankVersion,releaseDate:e.releaseDate,category:e.category},sourceTitle:titles.get(e.bankId)}))};
    }
    return Object.freeze({publicationId,asOf,dates,group,sources,scopes,labels,scopeLabels,plan,select,snapshot,activity});
});
