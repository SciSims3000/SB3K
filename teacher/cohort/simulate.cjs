'use strict';
const {simulate}=require('./fixtures.cjs');
const full=process.argv.includes('--full');
const students=240,questions=20,sessionsPerYear=full?40:2;
const start=Date.now();
const result=simulate({students,questions,sessionsPerYear});
const planning=[1,2,5].map(sessionsPerWeek=>{
 const attempts=students*40*sessionsPerWeek;
 return {sessionsPerWeek,annualAttempts:attempts,annualQuestionRows:attempts*questions,sixYearQuestionRows:6*attempts*questions};
});
console.log(JSON.stringify({fictionalOnly:true,students,questions,sessionsPerYear,annual:result.annual,planning,elapsedMs:Date.now()-start},null,2));
