/* Explicitly fictional teacher demonstration. No imported or real student records. */
(function(root,factory){
    const api=factory();
    if(typeof module==='object'&&module.exports)module.exports=api;
    else root.SB3KRetrievalProgressFixtures=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
    'use strict';
    const d=['2027-05-12','2027-05-19','2027-05-26','2027-06-02','2027-06-09'];
    function make(personal,publication,version){
        const roster=Array.from({length:12},(_,i)=>({code:String(i+1).padStart(5,'0'),classCode:i<6?'TEST-A':'TEST-B'}));
        const profile=(code,events)=>({...personal.initial(code),publication,bankVersion:version,events});
        const activity=(n,date,items)=>({kind:'activity',session:'SB3K-20270512-FIX'+n,date,items});
        const follow=(n,date,concept,items)=>({kind:'followup',session:'SB3K-20270512-FIX'+n,date,concept,items});
        const profiles=[
            profile('00001',[activity(1,d[0],[['q26',false],['q138',false],['q5',true]]),follow(1,d[0],'moon-phases',[['q125',true],['q49',true]]),activity(2,d[1],[['q26',true],['q138',true]]),activity(3,d[3],[['q125',true],['q49',true]])]),
            profile('00002',[activity(4,d[0],[['q28',false],['q29',false]]),follow(4,d[0],'eclipses',[['q43',true],['q148',false]]),activity(5,d[1],[['q28',true],['q29',false]]),activity(6,d[2],[['q43',true]])]),
            profile('00003',[activity(7,d[0],[['q4',false],['q24',false],['q34',true]])]),
            profile('00004',[activity(8,d[0],[['q5',true],['q9',true],['q39',true]]),activity(9,d[1],[['q6',true],['q128',true]])]),
            profile('00006',[activity(10,d[1],[['q22',false],['q25',false]]),follow(10,d[1],'data-analysis',[['q40',true],['q147',true]]),activity(11,d[2],[['q22',true],['q25',true]])]),
            profile('00007',[activity(12,d[2],[['q6',false],['q41',false]])]),
            profile('00008',[activity(13,d[0],[['q5',false],['q39',false],['q28',false],['q43',false]]),follow(13,d[0],'solar-models',[['q9',true]]),activity(14,d[1],[['q5',true],['q39',true],['q29',true],['q148',true]])]),
            profile('00009',[activity(15,d[0],[['q26',false]]),activity(16,d[1],[['q26',false],['q138',false]]),follow(16,d[1],'moon-phases',[['q125',true],['q49',false]])]),
            profile('00011',[activity(17,d[0],[['q22',false],['q40',false]]),activity(18,d[1],[['q25',true],['q147',true]]),activity(19,d[3],[['q22',false],['q40',false]])]),
            profile('00012',[activity(20,d[0],[])])
        ];
        // 00005 and 00010 are on the roster but have no recorded practice.
        return {roster,profiles};
    }
    return Object.freeze({make});
});
