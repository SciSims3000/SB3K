/* Separate owner-only synthetic longitudinal project. Never install in intake receiver. */
function cohortConfig_(){
 const p=PropertiesService.getScriptProperties(),owner=String(p.getProperty('SB3K_COHORT_OWNER')||'').trim().toLowerCase();
 const active=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase(),effective=String(Session.getEffectiveUser().getEmail()||'').trim().toLowerCase();
 if(!owner||active!==owner||effective!==owner||p.getProperty('SB3K_COHORT_ENVIRONMENT')!=='synthetic')throw Error('Unauthorised.');
 const ids=JSON.parse(p.getProperty('SB3K_COHORT_BOOKS')||'null'),years=Array.from({length:6},(_,i)=>2027+i),keys=['index',...years.map(String)];
 if(!ids||Object.keys(ids).length!==7||keys.some(k=>typeof ids[k]!=='string'||!/^[-_A-Za-z0-9]{20,}$/.test(ids[k]))||new Set(Object.values(ids)).size!==7)throw Error('Invalid restricted workbook mapping.');
 const books={};
 for(const k of keys){const b=SpreadsheetApp.openById(ids[k]);if(b.getName()!=='SB3K SYNTHETIC COHORT '+k)throw Error('Wrong workbook title.');books[k]=b;}
 return {io:new CohortSheetsIO(books,LockService.getScriptLock(),()=>SpreadsheetApp.flush()),books,years};
}
function cohortService_(){
 const cfg=cohortConfig_(),store=new CohortRuntime.SheetsCohortStore(cfg.io);
 const grant={...store.scope,role:'synthetic-reader',years:store.years,classes:[...new Set(store.roster.enrolments.map(e=>e.classCode))]};
 return CohortRuntime.createDashboardService(store,grant);
}
function doGet(){try{cohortConfig_();return HtmlService.createHtmlOutputFromFile('Dashboard').setTitle('SB3K | Synthetic longitudinal dashboard');}catch(e){return HtmlService.createHtmlOutput('<p>Teacher reporting unavailable.</p>');}}
function getCohortCatalogue(){try{return cohortService_().catalogue()}catch(e){throw Error('Teacher reporting unavailable.');}}
function getCohortProfile(code,year){try{return cohortService_().profile(code,year)}catch(e){throw Error('No authorised fictional profile available.');}}
// Admin functions are not callable by google.script.run. Explicit editor execution only.
function provisionSyntheticCohort_(){
 const cfg=cohortConfig_(),f=CohortRuntime.fixture({count:12});
 cfg.io.locked(()=>{
  const tabs={index:['Config',...cfg.years.map(y=>'Routes-'+y)]};
  for(const y of cfg.years)tabs[y]=['Versions','Profiles',...f.partitions.filter(p=>p.year===y).map(p=>'Raw-'+p.id)];
  for(const [book,names] of Object.entries(tabs))for(const name of names){
   const b=cfg.books[book];let s=b.getSheetByName(name);
   if(s){if(s.getRange(1,1).getValue()!=='SB3K synthetic records v1'||s.getMaxColumns()<cfg.io.width)throw Error('Existing tab is not a cohort tab.');continue;}
   s=b.insertSheet(name);if(s.getMaxColumns()<cfg.io.width)s.insertColumnsAfter(s.getMaxColumns(),cfg.io.width-s.getMaxColumns());
   s.getRange(1,1).setValue('SB3K synthetic records v1');
  }
  SpreadsheetApp.flush();
 });
 CohortRuntime.SheetsCohortStore.initialise(cfg.io,f.roster,f.partitions);
}
// Run one fictional year at a time in the editor, after provisioning. Safe duplicate retries.
// Six wrappers intentionally private and synthetic only; no caller-controlled workbook or data.
function seedYear7_(){seedSyntheticYear_(2027);}
function seedYear8_(){seedSyntheticYear_(2028);}
function seedYear9_(){seedSyntheticYear_(2029);}
function seedYear10_(){seedSyntheticYear_(2030);}
function seedYear11_(){seedSyntheticYear_(2031);}
function seedYear12_(){seedSyntheticYear_(2032);}
function seedSyntheticYear_(year){
 const cfg=cohortConfig_(),store=new CohortRuntime.SheetsCohortStore(cfg.io),f=CohortRuntime.fixture({count:12});
 if(!cfg.years.includes(year)||store.rosterDigest!==CohortRuntime.digest(f.roster))throw Error('Only exact fictional roster allowed.');
 for(const [n,md] of ['02-10','08-15'].entries())for(let i=0;i<12;i++){
  const e=f.event(i,year,year+'-'+md,n);store.accept('SYNTH-'+year+'-H'+(n+1),CohortRuntime.fixtureEnvelope(e));
 }
 if(store.pointers.has(year))return;
 for(const p of store.yearPartitions(year))store.reconcile(p.id);
 store.commit(store.prepare(year),year);
}

// Optional single fictional follow-up example; run BEFORE seedYear7_ on a new
// synthetic cohort. It never changes previously accepted legacy receipts.
function seedFollowupExample_(){
 const cfg=cohortConfig_(),store=new CohortRuntime.SheetsCohortStore(cfg.io),f=CohortRuntime.fixture({count:12});
 if(store.rosterDigest!==CohortRuntime.digest(f.roster))throw Error('Only exact fictional roster allowed.');
 const event=CohortRuntime.followupFixture(f,2027);
 return store.accept('SYNTH-2027-H1',CohortRuntime.fixtureEnvelope(event));
}
