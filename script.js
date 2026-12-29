// Stabilisation branch: no production receiver or credential is bundled.
const RESULTS_ENDPOINT = window.SB3K_STAGING_CONFIG?.resultsEndpoint || "";
const PLATFORM_VERSION = "0.5.8";
const IDENTITY_PROTOCOL = "five-digit-v1";
const validCode = value => typeof value === "string" && /^[0-9]{5}$/.test(value);
const validClass = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9 ._&+\/-]{0,39}$/.test(value) && /[A-Za-z]/.test(value) && value === value.trim();
const validStagingIdentity = student => validCode(student?.studentId) && /^000[0-9]{2}$/.test(student.studentId) && student.className === "TEST" && student.name === "" && student.identificationMethod === "studentId";

const REVISION_LEVELS = ["easy", "standard", "hard"];
let revisionDifficulty = "standard";
let revisionLength = "10";
let revisionMode = "custom";
let revisionTopic = "";
let revisionTimerMode = null;
let rememberRevision = false;
let revisionPlanKind = "";
const PERSONALISATION_DAYS = 30;
const PERSONALISATION_LIMIT = 5;
const REVIEW_INTERVALS = Object.freeze([1, 3, 7, 14]);
const DAY_MS = 86400000;
const REVISION_MODES = ["custom", "quick", "focus", "mixed", "progressive", "timed", "recommended", "spaced"];

function studentRevisionEnabled() {
    return Boolean(activity) && !assignedClass && activity.mode !== "homework" && supportsDifficulty();
}

// Use the finer bank-specific tags when available; otherwise use syllabus tags.
function revisionTags(question) {
    const tags = (question.curriculum ?? []).filter(tag => tag?.id && tag?.name);
    const specific = tags.filter(tag => !/^SCI-\d+\./.test(tag.id));
    return specific.length ? specific : tags;
}
function revisionTopicChoices() {
    const choices = new Map();
    for (const question of activity.questions) {
        for (const tag of revisionTags(question)) choices.set(tag.id, tag.name);
    }
    return [...choices].sort((a,b) => a[1].localeCompare(b[1]));
}
function personalisationEnabled() {
    return studentRevisionEnabled() && activity.settings?.showFinalScore !== false
        && activity.settings?.feedback?.onResultsScreen !== false;
}
function renderRevisionMenu() {
    const enabled = studentRevisionEnabled();
    document.getElementById("studentRevisionMenu").classList.toggle("hidden", !enabled);
    if (!enabled) return;
    const mode = document.getElementById("revisionMode");
    const topic = document.getElementById("revisionTopic");
    const timing = document.getElementById("revisionTimer");
    mode.value = revisionMode;
    timing.value = revisionTimerMode ?? "normal";
    document.getElementById("rememberRevision").checked = rememberRevision;
    document.getElementById("rememberRevisionOptions").classList.toggle("hidden", !personalisationEnabled());
    topic.replaceChildren();
    for (const [id, name] of revisionTopicChoices()) {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = name;
        topic.appendChild(option);
    }
    topic.value = revisionTopic || revisionTopicChoices()[0]?.[0] || "";
    updateRevisionControls();
}
function updateRevisionControls() {
    if (!studentRevisionEnabled()) return;
    const mode = document.getElementById("revisionMode").value || "custom";
    const difficulty = document.getElementById("revisionDifficulty");
    const length = document.getElementById("revisionLength");
    const quick = mode === "quick", progressive = mode === "progressive";
    document.getElementById("revisionTopicOptions").classList.toggle("hidden", mode !== "focus");
    document.getElementById("revisionTimerOptions").classList.toggle("hidden", mode !== "timed");
    difficulty.disabled = quick || progressive;
    length.disabled = quick;
    if (quick) { difficulty.value = "standard"; length.value = "10"; }
    if (progressive) difficulty.value = "progressive";
    document.getElementById("revisionModeHelp").textContent = ({
        custom:"Choose your difficulty and number of questions.",
        recommended:"Practise topics that need more work, with a mix of other questions. If there is no usable remembered progress, you get mixed revision. Tick the checkbox to remember this attempt. Choose 10 or 20 for targeted practice; All questions uses the full eligible pool.",
        spaced:"Revisit topics when they are due, with varied practice in between. Remember this attempt to update the schedule. Choose 10 or 20 questions for targeted practice.",
        quick:"Ten standard questions, without a timer.",
        focus:"Practise a single topic at your chosen difficulty. If fewer questions are available, you will receive the available questions.",
        mixed:"Draw questions from as many topics in this bank as possible.",
        progressive:"Start easy, then work up to harder questions.",
        timed:"Practise answering before the timer runs out."
    })[mode] ?? "";
    const seconds = mode === "timed" ? TIMER_MODES[document.getElementById("revisionTimer").value] : mode === "custom" ? TIMER_MODES[activity.settings?.timerMode] : 0;
    document.getElementById("timerInstructions").textContent = seconds ? "Each question has "+seconds+" seconds. Time continues if you leave or refresh the page." : "Untimed revision.";
}

function revisionFamily(question) {
    return (question.question ?? "").toLowerCase().replace(/\b\d+(?:\.\d+)?\b/g, "#").replace(/\s+/g, " ").trim()
        + "|" + (question.image?.src ?? "");
}

function supportsDifficulty() {
    return activity.settings?.fixedQuestionSet !== true && REVISION_LEVELS.every(level =>
        activity.questions.some(question => question.difficulty === level));
}

let activity = null;
let activityQuestions = [];

let currentQuestionIndex = 0;
let selectedAnswer = null;
const TIMER_MODES = Object.freeze({untimed:0,normal:30,turbo:15,insane:5});
let questionDeadline = null;
let questionTimer = null;
let timerGeneration = 0;
function timerMode(){return revisionTimerMode ?? activity?.settings?.timerMode ?? "untimed"}
function timerLimit(){return TIMER_MODES[timerMode()]??0}
function stopQuestionTimer(){
    timerGeneration++;
    if(questionTimer!==null)window.clearTimeout(questionTimer);
    questionTimer=null;
    document.getElementById("questionTimer").classList.add("hidden");
}
function armQuestionTimer(){
    stopQuestionTimer();
    const limit=timerLimit();
    if(!limit||studentResponses[currentQuestionIndex])return;
    if(!Number.isFinite(questionDeadline))questionDeadline=Date.now()+limit*1000;
    saveSession();
    const generation=timerGeneration,index=currentQuestionIndex,id=sessionId;
    const el=document.getElementById("questionTimer");el.classList.remove("hidden");
    function tick(){
        if(generation!==timerGeneration||index!==currentQuestionIndex||id!==sessionId||studentResponses[index])return;
        const remaining=questionDeadline-Date.now(), seconds=Math.max(0,Math.ceil(remaining/1000));
        el.textContent="Time remaining: "+seconds+" s";
        el.setAttribute("data-urgent",String(seconds<=Math.min(5,limit/3)));
        if(remaining<=0){questionTimer=null;submitAnswer();return}
        questionTimer=window.setTimeout(tick,Math.min(250,remaining));
    }
    tick();
}
let score = 0;

let sessionId = "";
let sessionStartedAt = "";
let sessionCompletedAt = "";

let finalResultPacket = null;
let submissionInProgress = false;
let submissionConfirmed = false;
let submissionReportingPending = false;
let submissionRetryTimer = null;
let automaticRetryCount = 0;
const MAX_AUTOMATIC_RETRIES = 5;
const LEGACY_SESSION_KEY = "sb3k-code-session-v2";
const DEFAULT_ACTIVITY_ID = "demo-science-7-1";
const activityParams = new URLSearchParams(location.search);
const mixedPreview = activityParams.get("preview") === "continuous";
const invalidPreviewLink = mixedPreview && ["activity","mode","class"].some(key=>activityParams.has(key));
let mixedPreviewBanks = null;
let mixedSnapshot = null;
let mixedRemember = false;
let selectedActivityId = mixedPreview ? "mixed-bank-practice" : activityParams.get("activity");
const assignedClass = !mixedPreview && selectedActivityId && activityParams.get("mode") === "homework"
    ? (activityParams.get("class") ?? "").trim()
    : "";
let sessionStorageKey;
let homeworkKey;
let identifyingStudent = false;

function getSessionStorageKey() {
    return LEGACY_SESSION_KEY + ":" + selectedActivityId +
        (assignedClass ? ":homework:" + encodeURIComponent(assignedClass) : "");
}

const student = {
    studentId: "",
    name: "",
    className: "",
    identificationMethod: ""
};

let studentResponses = [];

/* ===== PLATFORM VERSION ===== */

updateVisiblePlatformVersion();

function updateVisiblePlatformVersion() {
    const versionElement =
        document.querySelector(
            ".footer-text strong"
        );

    if (versionElement) {
        versionElement.textContent =
            "StudyBuddy 3000 Prototype v" +
            PLATFORM_VERSION;
    }

    console.log(
        "SB3K Prototype v" +
        PLATFORM_VERSION
    );
}

/* ===== ACTIVITY LOADING ===== */

async function loadActivity() {
    try {
        if (mixedPreview) {
            if(invalidPreviewLink) throw Error("Invalid preview link.");
            sessionStorageKey = getSessionStorageKey() + ":synthetic-preview";
            if (restoreSession()) return;
            await loadMixedPreviewBanks();
            activity = emptyMixedPreviewActivity();
            renderActivityHeading();
            return;
        }
        const manifest = await fetchJson("activities/manifest.json");
        const entries = manifest.activities;
        const entry = selectedActivityId === null
            ? entries[0]
            : entries.find(item => item.id === selectedActivityId);

        renderActivityPicker(entries, entry);
        if (!entry) throw new Error("This activity is unavailable.");

        selectedActivityId = entry.id;
        sessionStorageKey = getSessionStorageKey();
        if (restoreSession()) return;

        const data = await fetchJson(entry.path);
        if (data.activityId !== entry.id) {
            throw new Error("Activity ID does not match the manifest.");
        }
        if(data.settings?.timerMode!==undefined&&!Object.prototype.hasOwnProperty.call(TIMER_MODES,data.settings.timerMode))throw Error("Unsupported timer mode");
        checkQuestionTypes(data);
        activity = assignedClass ? { ...data, mode: "homework" } : data;
        renderActivityHeading();
    } catch (error) {
        selectedActivityId ??= DEFAULT_ACTIVITY_ID;
        sessionStorageKey ??= getSessionStorageKey();
        if (!invalidPreviewLink && !activity && restoreSession()) return;

        document.getElementById("activityTitle").textContent = "Activity unavailable";
        document.getElementById("activityInfo").textContent =
            "Choose another activity or refresh to try again.";
        console.error("Activity loading error:", error);
    }
}

async function loadMixedPreviewBanks(){
    if(mixedPreviewBanks)return mixedPreviewBanks;
    const model=globalThis.SB3KMixedPreview;
    if(!model)throw Error("Preview model unavailable.");
    const banks=await Promise.all(model.sources.map(s=>fetchJson("activities/"+s.id+".json")));
    model.plan(banks); // fail closed if a pinned bank changed
    mixedPreviewBanks=banks;
    return banks;
}
function emptyMixedPreviewActivity(){
    return {activityId:"mixed-bank-practice",title:"Continuous Retrieval",subject:"Science",yearLevel:"Year 7",topic:"Fictional release schedule",mode:"practice",version:"2.0",settings:{fixedQuestionSet:true},questions:[]};
}
async function startMixedPreview(code,group,errorBox){
    if(invalidPreviewLink || group!=="TEST" || !/^000[0-9]{2}$/.test(code))return;
    identifyingStudent=true;
    try{
        const banks=await loadMixedPreviewBanks(), model=globalThis.SB3KMixedPreview;
        const options={scope:document.getElementById("mixedScope").value||"continuous",
            difficulty:document.getElementById("mixedDifficulty").value||"any",
            count:Number(document.getElementById("mixedCount").value||20)};
        const useResourcePilot=document.getElementById("resourcePilot")?.checked===true;
        const date=document.getElementById("mixedDate").value||model.asOf;
        if(!model.dates.includes(date))throw Error("Choose a valid fictional date.");
        const pilot=globalThis.SB3KResourcePilot,personal=globalThis.SB3KPersonalRetrieval;
        const ctx=pilot.context(model.plan(banks),banks,model.group,date);
        const consent=document.getElementById("mixedRemember")?.checked===true;
        options.asOf=date;
        if(consent){
            const profile=personal.read(sessionStorage,code);
            const plan=personal.due(profile,ctx);
            if(plan.state.lastDate&&date<plan.state.lastDate)throw Error("Choose a date on or after your last remembered fictional practice.");
            options.questionTargets=plan.keys;options.exposure=plan.exposure;
        }
        const chosen=useResourcePilot?pilot.selectPilot(ctx,model.publicationId):model.select(banks,options);
        const nextActivity=model.activity(chosen,banks);
        if(useResourcePilot){nextActivity.resourcePilot=true;nextActivity.title="7.1 Resource Pilot";}
        checkQuestionTypes(nextActivity);
        resetQuizState();
        mixedRemember=consent;
        Object.assign(student,{studentId:code,name:"",className:"TEST",identificationMethod:"studentId"});
        activity=nextActivity;
        document.getElementById("activityTitle").textContent=activity.title;
        homeworkKey=null;rememberRevision=false;revisionMode="custom";revisionTimerMode=null;
        createNewSession();
        mixedSnapshot=model.snapshot(chosen,sessionId,code);
        activityQuestions=cloneData(activity.questions);
        saveSession();
        errorBox.textContent="";
        document.getElementById("studentEntry").classList.add("hidden");
        document.getElementById("resultsArea").classList.add("hidden");
        document.getElementById("questionArea").classList.remove("hidden");
        showQuestion(0);
    }catch(error){errorBox.textContent=error.message||"The fictional publication is unavailable.";}
    finally{identifyingStudent=false;}
}
function renderMixedPreviewSummary(){
    const section=document.getElementById("mixedPreviewSummary");
    section.classList.toggle("hidden",!mixedPreview);
    if(!mixedPreview||!mixedSnapshot)return;
    const selection=mixedSnapshot.selection,model=globalThis.SB3KMixedPreview;
    const shortfall=selection.requested-activityQuestions.length;
    document.getElementById("mixedSummaryContext").textContent=(activity.resourcePilot?"7.1 resource pilot":model.scopeLabels[selection.scope])+" • "+activityQuestions.length+" questions"+(shortfall?" ("+shortfall+" fewer than requested)":"")+" • Fictional schedule, "+selection.asOf.split("-").reverse().join("/");
    const list=document.getElementById("mixedAllocation");list.replaceChildren();
    for(const category of Object.keys(model.labels)){
        const responses=studentResponses.filter(r=>r.source.category===category);
        const li=document.createElement("li"),label=document.createElement("span"),value=document.createElement("strong");
        label.textContent=model.labels[category];value.textContent=responses.length?responses.filter(r=>r.isCorrect).length+" / "+responses.length+" correct":"No questions";
        li.appendChild(label);li.appendChild(value);list.appendChild(li);
    }
}
function showPreviewCompleted(){
    cancelSubmissionRetry();
    document.getElementById("tryAgainButton").disabled=false;
    document.getElementById("returnStartButton").disabled=false;
    document.getElementById("retrySubmissionButton").classList.add("hidden");
    setSubmissionStatus("success","Preview complete","This fictional attempt has not been sent to Google Sheets or a teacher. Choose new revision to practise again.");
}
async function fetchJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error("Activity request failed: " + response.status);
    return response.json();
}

function renderActivityPicker(entries, entry) {
    const picker = document.getElementById("activityPicker");
    const select = document.getElementById("activitySelect");

    for (const item of entries) {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = [item.title, item.subject, item.yearLevel]
            .filter(Boolean)
            .join(" • ");
        select.appendChild(option);
    }

    select.value = entry?.id ?? "";
    picker.classList.toggle("hidden", Boolean(assignedClass));
    const builder = document.getElementById("homeworkLinkBuilder");
    builder.classList.toggle("hidden", Boolean(assignedClass) || !entry);
    if (!assignedClass && entry) {
        builder.addEventListener("submit", event => {
            event.preventDefault();
            const className = document.getElementById("homeworkClass").value.trim();
            if (className !== "TEST") return;

            const url = new URL(location.href);
            url.search = new URLSearchParams({ activity: entry.id, mode: "homework", class: className });
            url.hash = "";
            const output = document.getElementById("homeworkLink");
            output.value = url.href;
            output.classList.remove("hidden");
            output.focus();
            output.select();
        });
    }
    select.addEventListener("change", () => {
        const url = new URL(location.href);
        url.searchParams.set("activity", select.value);
        location.assign(url);
    });
}

function renderActivityHeading() {
    document.getElementById("mixedPreviewOptions").classList.toggle("hidden",!mixedPreview);
    if(mixedPreview){
        document.getElementById("activityPicker").classList.add("hidden");
        document.getElementById("homeworkLinkBuilder").classList.add("hidden");
        document.getElementById("studentClass").value="TEST";
        document.getElementById("studentClass").readOnly=true;
        document.getElementById("tryAgainButton").textContent="Choose new revision";
        updateResourcePilotControls();
    }
    document.getElementById("revisionOptions").classList.toggle("hidden", !supportsDifficulty());
    document.getElementById("revisionDifficulty").value = revisionDifficulty;
    document.getElementById("revisionLength").value = revisionLength;
    const idInput = document.getElementById("studentId");
    idInput.inputMode = "numeric";
    idInput.required = true;
    const classInput = document.getElementById("studentClass");
    classInput.required = true;
    classInput.readOnly = mixedPreview || Boolean(assignedClass);
    if (assignedClass) classInput.value = assignedClass;
    document.getElementById("entryHelp").textContent = "Enter your five-digit code and class. Staging accepts only fictional TEST codes 00000–00099. Use the same code and class to resume.";

    document.getElementById("activityTitle").textContent = activity.title;
    document.getElementById("activityInfo").textContent =
        activity.subject + " • " + activity.yearLevel + " • " + activity.topic +
        (assignedClass ? " • Homework • " + assignedClass : "") + (timerLimit() ? " • "+timerMode()[0].toUpperCase()+timerMode().slice(1)+" • "+timerLimit()+" s per question" : "");
    document.getElementById("timerInstructions").textContent=timerLimit()?"Each question has "+timerLimit()+" seconds. Time continues if you leave or refresh the page. Unsubmitted answers earn zero marks.":"Untimed activity.";
    renderRevisionMenu();
}

function updateResourcePilotControls(){
    const checked=document.getElementById("resourcePilot")?.checked===true;
    for(const id of ["mixedScope","mixedDifficulty","mixedCount"]){
        document.getElementById(id).disabled=checked;
    }
}
document.getElementById("resourcePilot")?.addEventListener("change",updateResourcePilotControls);
function clearSyntheticRetrievalHistory(){
    if(!mixedPreview)return;
    try{
        globalThis.SB3KPersonalRetrieval.clear(sessionStorage);
        mixedRemember=false;
        document.getElementById("mixedRemember").checked=false;
        document.getElementById("personalRetrievalSummary").classList.add("hidden");
        document.getElementById("personalRetrievalCards").replaceChildren();
        document.getElementById("syntheticHistoryEntryStatus").textContent="Fictional retrieval history cleared.";
        if(sessionId)saveSession();
        if(!document.getElementById("resultsArea").classList.contains("hidden"))renderResourcePilotResults(true);
    }catch{document.getElementById("syntheticHistoryEntryStatus").textContent="History could not be cleared; close this tab to end the preview.";}
}
document.getElementById("clearSyntheticHistory")?.addEventListener("click",clearSyntheticRetrievalHistory);
document.getElementById("clearSyntheticHistoryResults")?.addEventListener("click",clearSyntheticRetrievalHistory);

/* ===== EVENT LISTENERS ===== */

document
    .getElementById("startButton")
    .addEventListener(
        "click",
        startActivity
    );

document
    .getElementById("tryAgainButton")
    .addEventListener(
        "click",
        tryAgain
    );

document
    .getElementById("returnStartButton")
    .addEventListener(
        "click",
        returnToStart
    );

document.getElementById("clearRevisionHistory").addEventListener("click", clearRevisionHistory);
for (const id of ["revisionMode", "revisionTimer"]) {
    document.getElementById(id).addEventListener("change", updateRevisionControls);
}

/* ===== STUDENT ENTRY ===== */

async function startActivity() {
    if (identifyingStudent) return;
    const studentIdInput =
        document
            .getElementById("studentId")
            .value
            .trim();

    const classInput = assignedClass ||
        document
            .getElementById("studentClass")
            .value
            .trim();

    const errorBox =
        document.getElementById(
            "entryError"
        );

    if (!selectedActivityId || !sessionStorageKey) {
        errorBox.textContent =
            "Activity is still loading. Please wait a moment.";

        return;
    }

    if (!validCode(studentIdInput)) {
        errorBox.textContent = "Enter exactly five digits, including leading zeroes.";
        return;
    }
    if (!validClass(classInput)) {
        errorBox.textContent = "Enter a valid class code.";
        return;
    }
    if (!validStagingIdentity({studentId:studentIdInput,className:classInput,name:"",identificationMethod:"studentId"})) {
        errorBox.textContent = "Staging accepts only fictional TEST codes 00000–00099.";
        return;
    }

    if(mixedPreview) return startMixedPreview(studentIdInput,classInput,errorBox);

    identifyingStudent = true;
    try {
        const identity = [selectedActivityId, activity?.mode || "practice", studentIdInput, classInput];
        const digest = await crypto.subtle.digest("SHA-256",
            new TextEncoder().encode(JSON.stringify(identity)));
        homeworkKey = "sb3k-code-resume-v2:" + Array.from(new Uint8Array(digest),
            byte => byte.toString(16).padStart(2, "0")).join("");
    } catch {
        homeworkKey = null;
    } finally {
        identifyingStudent = false;
    }

    if (homeworkKey && restoreSession(homeworkKey)) return;
    if (!activity) {
        errorBox.textContent = "This activity needs a connection to start.";
        return;
    }

    student.studentId =
        studentIdInput;

    student.name = "";

    student.className =
        classInput;

    student.identificationMethod = "studentId";

    revisionDifficulty = document.getElementById("revisionDifficulty").value || "standard";
    revisionLength = document.getElementById("revisionLength").value || "10";
    revisionMode = "custom";
    revisionTopic = "";
    revisionTimerMode = null;
    rememberRevision = personalisationEnabled() && document.getElementById("rememberRevision").checked === true;
    revisionPlanKind = "";
    if (studentRevisionEnabled()) {
        const selectedMode = document.getElementById("revisionMode").value;
        revisionMode = REVISION_MODES.includes(selectedMode) ? selectedMode : "custom";
        if (revisionMode === "quick") { revisionDifficulty = "standard"; revisionLength = "10"; }
        if (revisionMode === "progressive") revisionDifficulty = "progressive";
        if (revisionMode === "focus") {
            revisionTopic = document.getElementById("revisionTopic").value;
            if (!revisionTopicChoices().some(([id]) => id === revisionTopic)) {
                errorBox.textContent = "Choose a topic to revise.";
                return;
            }
        }
        if (revisionMode === "timed") {
            const chosen = document.getElementById("revisionTimer").value;
            revisionTimerMode = ["normal", "turbo", "insane"].includes(chosen) ? chosen : "normal";
        } else if (revisionMode !== "custom") revisionTimerMode = "untimed";
    }
    resetQuizState();
    prepareActivityQuestions();
    if (!activityQuestions.length) {
        errorBox.textContent = "No questions match these choices. Try another topic or difficulty.";
        return;
    }
    createNewSession();
    saveSession();

    errorBox.textContent = "";

    document
        .getElementById("studentEntry")
        .classList.add("hidden");

    document
        .getElementById("resultsArea")
        .classList.add("hidden");

    document
        .getElementById("questionArea")
        .classList.remove("hidden");

    showQuestion(
        currentQuestionIndex
    );
}

/* ===== SESSION MANAGEMENT ===== */

function createNewSession() {
    sessionId =
        generateSessionId();

    sessionStartedAt =
        new Date().toISOString();

    sessionCompletedAt = "";
    finalResultPacket = null;
    submissionInProgress = false;
    submissionConfirmed = false;
    submissionReportingPending = false;
    automaticRetryCount = 0;
    cancelSubmissionRetry();

    console.log(
        "Session started:",
        sessionId
    );
}

function generateSessionId() {
    const datePart =
        new Date()
            .toISOString()
            .slice(0, 10)
            .replaceAll("-", "");

    const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();

    return (
        "SB3K-" +
        datePart +
        "-" +
        randomPart
    );
}

function saveSession() {
    try {
        const snapshot = JSON.stringify({
            activity,
            activityQuestions,
            ...(mixedPreview?{mixedSnapshot,mixedRemember}:{}),
            currentQuestionIndex,
            selectedAnswer,
            questionDeadline,
            score,
            sessionId,
            sessionStartedAt,
            sessionCompletedAt,
            student,
            studentResponses,
            finalResultPacket,
            submissionConfirmed,
            submissionReportingPending,
            homeworkKey,
            revisionDifficulty,
            revisionLength, revisionMode, revisionTopic, revisionTimerMode, rememberRevision, revisionPlanKind
        });
        sessionStorage.setItem(sessionStorageKey, snapshot);
        if (!assignedClass && selectedActivityId === DEFAULT_ACTIVITY_ID) {
            sessionStorage.removeItem(LEGACY_SESSION_KEY);
        }
        if (homeworkKey) {
            if (submissionConfirmed) {
                localStorage.removeItem(homeworkKey);
            } else {
                localStorage.setItem(homeworkKey, snapshot);
                return "browser";
            }
        }
    } catch {
        // Fall back to same-tab recovery if persistent storage is unavailable.
    }

    try {
        return sessionStorage.getItem(sessionStorageKey) ? "tab" : false;
    } catch {
        return false;
    }
}

function restoreSession(persistentKey) {
    let saved;
    try {
        const stored = sessionStorage.getItem(sessionStorageKey);
        const legacy = !assignedClass && selectedActivityId === DEFAULT_ACTIVITY_ID
            ? sessionStorage.getItem(LEGACY_SESSION_KEY)
            : null;
        saved = JSON.parse(persistentKey ? localStorage.getItem(persistentKey) : stored ?? legacy);
    } catch {
        return;
    }

    if (saved?.activity?.activityId !== selectedActivityId || !saved.sessionId || !validStagingIdentity(saved.student) || (assignedClass && saved.student.className !== assignedClass)) {
        return;
    }

    if(mixedPreview && (!saved.mixedSnapshot || saved.mixedSnapshot.sessionId!==saved.sessionId || saved.mixedSnapshot.studentCode!==saved.student.studentId || !Array.isArray(saved.activityQuestions) || saved.activityQuestions.length!==saved.mixedSnapshot.items?.length))return;
    if(!mixedPreview && saved.finalResultPacket?.schemaVersion==="2.0")return;
    mixedSnapshot=mixedPreview?saved.mixedSnapshot:null;
    mixedRemember=mixedPreview&&saved.mixedRemember===true;
    // Keep the original activity and shuffle order across content updates.
    ({
        activity, activityQuestions, currentQuestionIndex, selectedAnswer,
        score, sessionId, sessionStartedAt, sessionCompletedAt,
        studentResponses, finalResultPacket, submissionConfirmed
    } = saved);
    questionDeadline = Number.isFinite(saved.questionDeadline) ? saved.questionDeadline : null;
    submissionReportingPending = saved.submissionReportingPending === true;
    homeworkKey = mixedPreview?null:saved.homeworkKey ?? persistentKey;
    revisionDifficulty = saved.revisionDifficulty ?? "standard";
    revisionLength = saved.revisionLength ?? "10";
    revisionMode = studentRevisionEnabled() && REVISION_MODES.includes(saved.revisionMode) ? saved.revisionMode : "custom";
    revisionTopic = revisionMode === "focus" ? saved.revisionTopic ?? "" : "";
    revisionTimerMode = studentRevisionEnabled() && Object.hasOwn(TIMER_MODES, saved.revisionTimerMode) ? saved.revisionTimerMode : null;
    rememberRevision = personalisationEnabled() && saved.rememberRevision === true;
    revisionPlanKind = ["recommended", "spaced"].includes(revisionMode) && ["targeted", "mixed"].includes(saved.revisionPlanKind) ? saved.revisionPlanKind : "";
    Object.assign(student, saved.student);
    renderActivityHeading();
    saveSession();

    document.getElementById("studentEntry").classList.add("hidden");

    if (currentQuestionIndex >= activityQuestions.length) {
        showResults();
        return true;
    }

    const savedAnswer = selectedAnswer;
    document.getElementById("questionArea").classList.remove("hidden");
    showQuestion(currentQuestionIndex,true);
    document.querySelectorAll(".answer-button").forEach(button => {
        if (Array.isArray(savedAnswer) ? savedAnswer.includes(button.textContent) : button.textContent === savedAnswer) button.click();
    });

    if (isTyped(activityQuestions[currentQuestionIndex]) && typeof savedAnswer === "string") {
        selectedAnswer = savedAnswer;
        document.getElementById("shortAnswerInput").value = savedAnswer;
        saveSession();
    }
    const response = studentResponses[currentQuestionIndex];
    if (response) renderAnswerFeedback(activityQuestions[currentQuestionIndex], response.isCorrect);else armQuestionTimer();
    return true;
}

/* ===== QUIZ SETUP ===== */

function resetQuizState() {
    stopQuestionTimer();questionDeadline=null;
    currentQuestionIndex = 0;
    selectedAnswer = null;
    score = 0;

    activityQuestions = [];
    studentResponses = [];

    document.getElementById(
        "curriculumResults"
    ).innerHTML = "";

    document.getElementById(
        "revisionList"
    ).innerHTML = "";

    document
        .getElementById(
            "revisionSection"
        )
        .classList.add("hidden");

    resetSubmissionStatus();
}

function revisionExposure() {
    if (!homeworkKey) return {};
    try {
        return JSON.parse(localStorage.getItem(homeworkKey + ":exposure")) ?? {};
    } catch {
        return {};
    }
}

function recordRevisionExposure() {
    if (!homeworkKey || !supportsDifficulty()) return;

    try {
        const exposure = revisionExposure();
        if (exposure.lastSession === sessionId) return;

        const counts = exposure.counts ?? {};
        for (const question of activityQuestions) {
            counts[question.id] = (counts[question.id] ?? 0) + 1;
        }
        localStorage.setItem(homeworkKey + ":exposure", JSON.stringify({
            counts,
            lastSession: sessionId
        }));
    } catch {
        // Revision remains available if the browser cannot save history.
    }
}

// Browser-only, opt-in summaries. A five-digit code is an identifier, not authentication.
function readRevisionHistory() {
    if (!homeworkKey || !personalisationEnabled()) return [];
    try {
        const key = homeworkKey + ":topic-progress-v1";
        const stored = JSON.parse(localStorage.getItem(key));
        if (!Array.isArray(stored)) return [];
        const cutoff = Date.now() - PERSONALISATION_DAYS * 86400000;
        const valid = stored.filter(a => typeof a?.id === "string" && Number.isFinite(a.at)
            && a.at >= cutoff && a.at <= Date.now() && Array.isArray(a.topics));
        const seen = new Set();
        const recent = valid.sort((a,b) => b.at-a.at).filter(a => {
            if (seen.has(a.id)) return false;
            seen.add(a.id); return true;
        }).slice(0, PERSONALISATION_LIMIT);
        // Prune when accessed; browsers do not guarantee deletion while the site is closed.
        if (recent.length !== stored.length) {
            try {
                if (recent.length) localStorage.setItem(key, JSON.stringify(recent));
                else localStorage.removeItem(key);
            } catch { /* recommendations still use only unexpired evidence */ }
        }
        return recent;
    } catch { return []; }
}

function recordRevisionHistory() {
    if (!rememberRevision || !homeworkKey || !personalisationEnabled()
        || studentResponses.length !== activityQuestions.length || !activityQuestions.length) return false;
    const completedAt = Date.parse(sessionCompletedAt);
    if (!Number.isFinite(completedAt) || completedAt < Date.now() - PERSONALISATION_DAYS * 86400000 || completedAt > Date.now()) return false;
    try {
        const history = readRevisionHistory();
        if (history.some(a => a.id === sessionId)) {
            saveSpacedSchedule(history);
            return true;
        }
        const topics = new Map();
        for (const response of studentResponses) {
            // Time pressure is not necessarily a knowledge gap.
            if (response.timedOut || !Number.isFinite(response.marksAvailable)
                || response.marksAvailable <= 0 || !Number.isFinite(response.marksAwarded)
                || response.marksAwarded < 0 || response.marksAwarded > response.marksAvailable) continue;
            const ids = new Set(revisionTags(response).map(t => t.id));
            for (const id of ids) {
                const topic = topics.get(id) ?? {id, earned:0, available:0, questions:0};
                topic.earned += response.marksAwarded;
                topic.available += response.marksAvailable;
                topic.questions++;
                topics.set(id, topic);
            }
        }
        if (!topics.size) return false;
        history.push({id:sessionId, at:completedAt, topics:[...topics.values()]});
        history.sort((a,b) => b.at-a.at);
        const recent = history.slice(0, PERSONALISATION_LIMIT);
        localStorage.setItem(homeworkKey + ":topic-progress-v1", JSON.stringify(recent));
        saveSpacedSchedule(recent);
        return true;
    } catch { return false; }
}

function recommendedTopics() {
    const known = new Set(revisionTopicChoices().map(([id]) => id));
    const evidence = new Map();
    for (const attempt of readRevisionHistory()) {
        const seen = new Set();
        for (const t of attempt.topics) {
            if (!known.has(t?.id) || seen.has(t.id) || !Number.isFinite(t.earned)
                || !Number.isFinite(t.available) || !Number.isSafeInteger(t.questions)
                || t.available <= 0 || t.earned < 0 || t.earned > t.available || t.questions <= 0) continue;
            seen.add(t.id);
            const topic = evidence.get(t.id) ?? {id:t.id, earned:0, available:0, questions:0};
            topic.earned += t.earned;
            topic.available += t.available;
            topic.questions += t.questions;
            evidence.set(t.id, topic);
        }
    }
    return [...evidence.values()].filter(t => t.questions >= 2 && t.available >= 3 && t.earned/t.available < .75)
        .sort((a,b) => a.earned/a.available - b.earned/b.available || b.available-a.available || a.id.localeCompare(b.id))
        .slice(0,3).map(t => t.id);
}

// Topic-level retrieval practice, derived from opted-in completed attempts.
function spacedSchedule(history = readRevisionHistory()) {
    if (!homeworkKey || !personalisationEnabled()) return [];
    const now = Date.now(), cutoff = now - PERSONALISATION_DAYS * DAY_MS;
    const known = new Set(revisionTopicChoices().map(([id]) => id));
    const states = new Map();
    try {
        const key = homeworkKey + ":topic-schedule-v1";
        const stored = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(stored)) {
            for (const s of stored) {
                if (!known.has(s?.id) || !Number.isInteger(s.stage) || s.stage < 0 || s.stage >= REVIEW_INTERVALS.length
                    || !Number.isFinite(s.reviewedAt) || s.reviewedAt < cutoff || s.reviewedAt > now
                    || !Number.isFinite(s.processedAt) || s.processedAt < s.reviewedAt || s.processedAt > now) continue;
                if (!states.has(s.id) || states.get(s.id).processedAt < s.processedAt)
                    states.set(s.id, {id:s.id,stage:s.stage,reviewedAt:s.reviewedAt,processedAt:s.processedAt});
            }
            if (states.size !== stored.length) {
                try {
                    if (states.size) localStorage.setItem(key, JSON.stringify([...states.values()]));
                    else localStorage.removeItem(key);
                } catch { /* expired or invalid states are still ignored */ }
            }
        }
    } catch { /* reconstruct from recent valid history when available */ }
    for (const a of [...history].sort((a,b) => a.at-b.at)) {
        if (!Number.isFinite(a.at) || a.at < cutoff || a.at > now || !Array.isArray(a.topics)) continue;
        const seen = new Set();
        for (const t of a.topics) {
            if (!known.has(t?.id) || seen.has(t.id) || !Number.isFinite(t.earned) || !Number.isFinite(t.available)
                || !Number.isSafeInteger(t.questions) || t.questions < 2 || t.available < 3
                || t.earned < 0 || t.earned > t.available) continue;
            seen.add(t.id);
            const previous = states.get(t.id);
            if (previous && a.at <= previous.processedAt) continue;
            const successful = t.earned/t.available >= .75;
            // Frequent same-day successes do not push a review further away.
            if (previous && successful && a.at < previous.reviewedAt + REVIEW_INTERVALS[previous.stage]*DAY_MS) {
                states.set(t.id, {...previous,processedAt:a.at});
                continue;
            }
            const stage = previous && successful
                ? Math.min(previous.stage+1, REVIEW_INTERVALS.length-1) : 0;
            states.set(t.id, {id:t.id,stage,reviewedAt:a.at,processedAt:a.at});
        }
    }
    return [...states.values()].map(s => ({...s,dueAt:s.reviewedAt+REVIEW_INTERVALS[s.stage]*DAY_MS}));
}

function saveSpacedSchedule(history) {
    if (!rememberRevision || !homeworkKey || !personalisationEnabled()) return;
    try {
        const states = spacedSchedule(history).map(({dueAt,...s}) => s);
        if (states.length) localStorage.setItem(homeworkKey + ":topic-schedule-v1", JSON.stringify(states));
    } catch { /* spaced practice can fall back to recent history */ }
}

function dueRevisionTopics() {
    return spacedSchedule().filter(s => s.dueAt <= Date.now())
        .sort((a,b) => a.dueAt-b.dueAt || a.id.localeCompare(b.id)).slice(0,3).map(s => s.id);
}

function clearRevisionHistory() {
    if (!homeworkKey || !personalisationEnabled() || currentQuestionIndex < activityQuestions.length) return;
    rememberRevision = false;
    document.getElementById("rememberRevision").checked = false;
    const status = document.getElementById("revisionHistoryStatus");
    try {
        localStorage.removeItem(homeworkKey + ":topic-progress-v1");
        localStorage.removeItem(homeworkKey + ":topic-schedule-v1");
        status.textContent = "Remembered topic progress cleared on this browser. Submitted results are unchanged.";
        document.getElementById("clearRevisionHistory").classList.add("hidden");
    } catch { status.textContent = "Could not clear remembered progress. Use your browser's site-data settings."; }
    saveSession();
}

function prepareActivityQuestions() {
    activityQuestions =
        cloneData(
            activity.questions
        );

    const useDifficulty = supportsDifficulty();
    if (useDifficulty) {
        const exposure = revisionExposure().counts ?? {};
        const levels = revisionDifficulty === "progressive"
            ? REVISION_LEVELS : [revisionDifficulty];
        const count = Number(revisionLength);
        const counts = revisionDifficulty === "progressive"
            ? [0.3 * count, 0.4 * count, 0.3 * count] : [count];
        const studentMenu = studentRevisionEnabled();
        const families = new Set(), topicCounts = new Map();
        const recommended = studentMenu && ["recommended", "spaced"].includes(revisionMode);
        const targets = new Set(recommended && personalisationEnabled()
            ? revisionMode === "spaced" ? dueRevisionTopics() : recommendedTopics() : []);
        const targeted = q => revisionTags(q).some(tag => targets.has(tag.id));
        revisionPlanKind = recommended ? "mixed" : "";
        const candidates = revisionMode === "focus" && studentMenu
            ? activityQuestions.filter(q => revisionTags(q).some(tag => tag.id === revisionTopic))
            : activityQuestions;
        activityQuestions = levels.flatMap((level, index) => {
            const pool = candidates.filter(question => question.difficulty === level);
            shuffleArray(pool);
            pool.sort((first, second) =>
                (exposure[first.id] ?? 0) - (exposure[second.id] ?? 0));
            const limit = revisionLength === "all" ? pool.length : Math.min(pool.length, counts[index]);
            if (!studentMenu) return pool.slice(0, limit);
            const chosen = [];
            const usage = q => {
                const tags = revisionTags(q);
                return tags.length ? Math.min(...tags.map(t => topicCounts.get(t.id) ?? 0)) : 0;
            };
            const targetLimit = Math.ceil(limit * .6);
            let targetCount = 0;
            while (chosen.length < limit) {
                const preferTarget = targetCount < targetLimit;
                const targetPriority = q => Number(targeted(q) !== preferTarget);
                pool.sort((a,b) => Number(families.has(revisionFamily(a))) - Number(families.has(revisionFamily(b)))
                    || (recommended && targets.size && revisionLength !== "all" ? targetPriority(a) - targetPriority(b) : 0)
                    || (revisionMode === "mixed" || recommended ? usage(a) - usage(b) : 0)
                    || (exposure[a.id] ?? 0) - (exposure[b.id] ?? 0));
                const q = pool.shift();
                chosen.push(q);
                if (recommended && targeted(q)) {
                    targetCount++;
                    if (revisionLength !== "all") revisionPlanKind = "targeted";
                }
                families.add(revisionFamily(q));
                for (const tag of revisionTags(q)) topicCounts.set(tag.id, (topicCounts.get(tag.id) ?? 0) + 1);
            }
            return chosen;
        });
    }

    const shuffleQuestions =
        activity.settings
            ?.shuffleQuestions === true;

    const shuffleOptions =
        activity.settings
            ?.shuffleOptions === true;

    if (shuffleQuestions && !useDifficulty) {
        shuffleArray(
            activityQuestions
        );
    }

    if (shuffleOptions) {
        activityQuestions.forEach(
            question => {
                if (
                    Array.isArray(
                        question.options
                    )
                ) {
                    shuffleArray(
                        question.options
                    );
                }
            }
        );
    }

    console.log(
        "Question order:",
        activityQuestions.map(
            question => question.id
        )
    );
}

function cloneData(data) {
    if (
        typeof structuredClone ===
        "function"
    ) {
        return structuredClone(
            data
        );
    }

    return JSON.parse(
        JSON.stringify(data)
    );
}

function shuffleArray(array) {
    for (
        let currentIndex =
            array.length - 1;

        currentIndex > 0;

        currentIndex--
    ) {
        const randomIndex =
            Math.floor(
                Math.random() *
                (currentIndex + 1)
            );

        [
            array[currentIndex],
            array[randomIndex]
        ] = [
            array[randomIndex],
            array[currentIndex]
        ];
    }

    return array;
}

/* ===== QUESTION ENGINE ===== */
// Canonical string representation keeps the existing receiver equality contract.
const isMulti = q => q.type === "multi_select";
const answerSet = values => JSON.stringify([...values].sort());
const isShort = q => q.type === "short_answer";
const isNumber = q => q.type === "number";
const isTyped = q => isShort(q)||isNumber(q);
// Numerical answers use up to 15 significant decimal digits, with inclusive absolute tolerance.
const significantDigits = text => text.split(/[eE]/)[0].replace(/[^0-9]/g,"").replace(/^0+|0+$/g,"").length;
const validNumber = n => typeof n==="number" && Number.isFinite(n) && (n===0 || (Math.abs(n)>=1e-300 && Math.abs(n)<=1e300)) && significantDigits(String(n))<=15;
function parseNumberAnswer(raw) {
    if (typeof raw!=="string" || raw.length>100) return null;
    const text=raw.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) || significantDigits(text)>15) return null;
    const n=Number(text);
    return validNumber(n) && (n!==0 || significantDigits(text)===0) ? n : null;
}
function decimalWithin(value, expected, tolerance) {
    if (!validNumber(value)||!validNumber(expected)||!validNumber(tolerance)||tolerance<0) return false;
    const parts = n => {
        const [mantissa,exponent="0"]=String(Math.abs(n)).split("e");
        return {digits:mantissa.replace(".",""),scale:Number(exponent)-(mantissa.split(".")[1]||"").length};
    };
    const p=[value,expected,tolerance].map(parts), scale=Math.min(...p.map(n=>n.scale));
    const strip=s=>s.replace(/^0+(?=\d)/,"");
    const [a,b,t]=p.map(n=>strip(n.digits+"0".repeat(n.scale-scale)));
    const cmp=(x,y)=>x.length-y.length || (x===y?0:x>y?1:-1);
    function arithmetic(x,y,add) {
        if(!add&&cmp(x,y)<0)[x,y]=[y,x];
        let carry=0,out="",i=x.length-1,j=y.length-1;
        while(i>=0||j>=0) {
            let n=(i>=0?Number(x[i--]):0)+(add?1:-1)*(j>=0?Number(y[j--]):0)+carry;
            carry=add?Math.floor(n/10):n<0?-1:0;
            out=String((n+10)%10)+out;
        }
        return strip((add&&carry?String(carry):"")+out);
    }
    return cmp(arithmetic(a,b,(value<0)!==(expected<0)),t)<=0;
}

const normalizeShort = v => v.normalize("NFC").trim().replace(/\s+/g," ").toLowerCase().normalize("NFC");
const validShortText = v => typeof v === "string" && v.length <= 200 && normalizeShort(v).length > 0 && normalizeShort(v).length <= 200;
const validShortKeys = a => Array.isArray(a) && a.length >= 1 && a.length <= 10 && a.every(validShortText) && new Set(a.map(normalizeShort)).size === a.length;
const correctOptions = q => isMulti(q) || isShort(q) ? q.answers : [q.answer];
const selectedOptions = () => Array.isArray(selectedAnswer) ? selectedAnswer : selectedAnswer === null ? [] : [selectedAnswer];
function checkQuestionTypes(data) {
    if (!Array.isArray(data.questions) || !data.questions.length) throw Error("No questions");
    for (const q of data.questions) {
        if (isNumber(q)) {
            if (!validNumber(q.answer)||!validNumber(q.tolerance)||q.tolerance<0||"options" in q||"answers" in q) throw Error("Invalid numerical answer: "+q.id);
            continue;
        }
        if (isShort(q)) {
            if (!validShortKeys(q.answers) || "options" in q || "answer" in q) throw Error("Invalid short answer: "+q.id);
            continue;
        }
        if (!["mcq","multi_select"].includes(q.type) || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 ||
            q.options.some(o=>typeof o!=="string"||!o.trim()) || new Set(q.options).size!==q.options.length ||
            (isMulti(q) ? !Array.isArray(q.answers)||q.answers.length<2||new Set(q.answers).size!==q.answers.length||q.answers.some(a=>!q.options.includes(a))||"answer" in q
                        : typeof q.answer!=="string"||!q.options.includes(q.answer)||"answers" in q)) throw Error("Invalid or unsupported question: "+q.id);
    }
}


function showQuestion(index,resuming=false) {
    const planStatus = document.getElementById("revisionPlanStatus");
    planStatus.classList.toggle("hidden", !["recommended", "spaced"].includes(revisionMode));
    planStatus.textContent = revisionMode === "spaced"
        ? revisionPlanKind === "targeted" ? "Spaced revision • due topics with general practice" : "Spaced revision • mixed practice"
        : revisionPlanKind === "targeted"
        ? "Recommended practice • targeted questions with general revision"
        : revisionMode === "recommended" ? "Recommended practice • mixed revision" : "";
    stopQuestionTimer();
    if(!resuming)questionDeadline=null;
    selectedAnswer = null;

    const question =
        activityQuestions[index];
    if(mixedPreview && question?.source){
        planStatus.classList.remove("hidden");
        planStatus.textContent=question.sourceTitle+" • "+globalThis.SB3KMixedPreview.labels[question.source.category];
    }

    const current =
        index + 1;

    const total =
        activityQuestions.length;

    const percent =
        Math.round(
            (current / total) * 100
        );

    document.getElementById(
        "questionProgress"
    ).textContent =
        "Question " +
        current +
        " of " +
        total;

    document.getElementById(
        "progressPercent"
    ).textContent =
        percent + "%";

    document.getElementById(
        "progressFill"
    ).style.width =
        percent + "%";

    document.getElementById(
        "questionText"
    ).textContent =
        question.question;

    const stimulus = document.getElementById("questionStimulus");
    stimulus.replaceChildren();
    if (question.image) {
        const image = document.createElement("img");
        image.alt = question.image.alt;
        image.addEventListener("error", () => {
            if (image.parentNode !== stimulus) return;
            stimulus.replaceChildren(document.createTextNode(question.image.alt));
        }, { once: true });
        stimulus.appendChild(image);
        image.src = question.image.src;

        if (question.image.caption) {
            const caption = document.createElement("figcaption");
            caption.textContent = question.image.caption;
            stimulus.appendChild(caption);
        }
    }

    const answerArea =
        document.getElementById(
            "answerArea"
        );

    answerArea.innerHTML = "";
    if (isMulti(question)) {
        const instruction = document.createElement("p");
        instruction.textContent = "Select all correct answers, then submit. All selections must be correct.";
        answerArea.appendChild(instruction);
    }

    if (isTyped(question)) {
        const label = document.createElement("label");
        label.textContent = isNumber(question) ? "Enter a number only (no units). Scientific notation is accepted." : "Type your answer (do not include personal details).";
        label.setAttribute("for","shortAnswerInput");
        answerArea.appendChild(label);
        const input = document.createElement("input");
        input.type = "text";
        input.id = "shortAnswerInput";
        input.maxLength = isNumber(question) ? 100 : 200;
        input.autocomplete = "off";
        input.style.width = "100%";
        input.style.fontSize = "1rem";
        input.style.padding = "12px";
        input.addEventListener("input",()=>{selectedAnswer=input.value;saveSession()});
        answerArea.appendChild(input);
    } else question.options.forEach(
        option => {
            const button =
                document.createElement(
                    "button"
                );

            button.type =
                "button";

            button.textContent =
                option;

            button.classList.add(
                "answer-button"
            );

            button.setAttribute("aria-pressed","false");
            button.addEventListener(
                "click",
                () => {
                    if (isMulti(question)) {
                        const previous = selectedOptions();
                        const on = !previous.includes(option);
                        selectedAnswer = on ? [...previous,option] : previous.filter(v=>v!==option);
                        button.classList.toggle("selected",on);
                        button.setAttribute("aria-pressed",String(on));
                        saveSession();
                        return;
                    }
                    selectedAnswer =
                        option;

                    document
                        .querySelectorAll(
                            ".answer-button"
                        )
                        .forEach(
                            answerButton => {
                                answerButton.setAttribute("aria-pressed","false");
                                answerButton
                                    .classList
                                    .remove(
                                        "selected"
                                    );
                            }
                        );

                    button.classList.add(
                        "selected"
                    );
                    button.setAttribute("aria-pressed","true");
                    saveSession();
                }
            );

            answerArea.appendChild(
                button
            );
        }
    );

    const submitButton =
        document.createElement(
            "button"
        );

    submitButton.type =
        "button";

    submitButton.textContent =
        "Submit Answer";

    submitButton.id =
        "submitAnswerButton";

    submitButton.addEventListener(
        "click",
        submitAnswer
    );

    answerArea.appendChild(
        submitButton
    );

    const feedbackBox =
        document.createElement(
            "div"
        );

    feedbackBox.id =
        "feedbackBox";

    feedbackBox.classList.add(
        "feedback-box",
        "hidden"
    );

    feedbackBox.setAttribute(
        "role",
        "status"
    );

    answerArea.appendChild(
        feedbackBox
    );
    const previous = document.getElementById("previousAnswersSection");
    const canReview = activity.settings?.allowBack !== false && index > 0;
    previous.classList.toggle("hidden", !canReview);
    previous.open = false;
    renderAnswerReview("previousAnswersList", canReview ? studentResponses.slice(0,index) : [],
        activity.settings?.feedback?.afterEachQuestion !== false);
    if(!resuming)armQuestionTimer();
}

function submitAnswer() {
    const question =
        activityQuestions[
            currentQuestionIndex
        ];

    const feedbackBox =
        document.getElementById(
            "feedbackBox"
        );

    if (studentResponses[currentQuestionIndex]) return;
    const limit=timerLimit(), now=Date.now();
    const timedOut=limit>0&&Number.isFinite(questionDeadline)&&now>=questionDeadline;
    const responseTimeMs=limit>0?Math.max(0,Math.min(limit*1000, Math.round(now-(questionDeadline-limit*1000)))):undefined;

    if (!timedOut && (!selectedAnswer || (isShort(question) && !validShortText(selectedAnswer)) || (isNumber(question) && parseNumberAnswer(selectedAnswer)===null) || (isMulti(question) && (!Array.isArray(selectedAnswer) || !selectedAnswer.length || new Set(selectedAnswer).size !== selectedAnswer.length || selectedAnswer.some(a=>!question.options.includes(a)))))) {
        feedbackBox.textContent =
            isNumber(question) ? "Please enter a valid number without units (up to 15 significant digits)." : isShort(question) ? "Please enter an answer of 1–200 characters." : "Please select an answer before submitting.";

        feedbackBox.className =
            "feedback-box warning";

        feedbackBox.classList.remove(
            "hidden"
        );

        return;
    }

    stopQuestionTimer();
    if(timedOut){selectedAnswer=null;document.querySelectorAll(".answer-button").forEach(b=>{b.classList.remove("selected");b.setAttribute("aria-pressed","false")})}
    const submitted = timedOut ? "[Time expired]" : isNumber(question) ? JSON.stringify([parseNumberAnswer(selectedAnswer)]) : isShort(question) ? answerSet([normalizeShort(selectedAnswer)]) : isMulti(question) ? answerSet(selectedAnswer) : selectedAnswer;
    const expected = isNumber(question) ? JSON.stringify([question.answer,question.tolerance]) : isShort(question) ? answerSet(question.answers.map(normalizeShort)) : isMulti(question) ? answerSet(question.answers) : question.answer;
    const isCorrect = timedOut ? false : isNumber(question) ? decimalWithin(parseNumberAnswer(selectedAnswer),question.answer,question.tolerance) : isShort(question) ? question.answers.map(normalizeShort).includes(normalizeShort(selectedAnswer)) : submitted === expected;

    const marksAwarded =
        isCorrect
            ? question.marks
            : 0;

    if (isCorrect) {
        score +=
            question.marks;
    }

    studentResponses.push({
        sessionId:
            sessionId,

        questionNumber:
            currentQuestionIndex + 1,

        difficulty: question.difficulty,
        ...(mixedPreview?{source:cloneData(question.source)}:{}),
        ...(isTyped(question) ? {questionType:question.type} : {}),
        ...(limit ? {timeLimitSeconds:limit,responseTimeMs,timedOut} : {}),

        questionId:
            question.id,

        questionText:
            question.question,

        selectedAnswer:
            submitted,

        correctAnswer:
            expected,

        isCorrect:
            isCorrect,

        marksAwarded:
            marksAwarded,

        marksAvailable:
            question.marks,

        curriculum:
            question.curriculum || []
    });

    saveSession();
    renderAnswerFeedback(question, isCorrect);
}

function renderAnswerFeedback(question, isCorrect) {
    stopQuestionTimer();
    const timedOut=studentResponses[currentQuestionIndex]?.timedOut===true;
    const feedbackBox = document.getElementById("feedbackBox");
    const submitButton = document.getElementById("submitAnswerButton");
    if (isTyped(question)) document.getElementById("shortAnswerInput").disabled = true;

    const feedbackSettings =
        activity.settings
            ?.feedback || {};

    const showImmediateFeedback =
        feedbackSettings
            .afterEachQuestion !== false;

    const showCorrectAnswers =
        feedbackSettings
            .showCorrectAnswers !== false;

    const showExplanations =
        feedbackSettings
            .showExplanations !== false;

    document
        .querySelectorAll(
            ".answer-button"
        )
        .forEach(button => {
            button.disabled = true;

            if (
                !showImmediateFeedback
            ) {
                button.classList.remove(
                    "selected"
                );

                return;
            }

            if (
                showCorrectAnswers &&
                correctOptions(question).includes(button.textContent)
            ) {
                button.classList.add(
                    "correct-answer"
                );
            }

            if (
                selectedOptions().includes(button.textContent) &&
                !correctOptions(question).includes(button.textContent)
            ) {
                button.classList.add(
                    "incorrect-answer"
                );
            }
        });

    if (!showImmediateFeedback) {
        feedbackBox.textContent = "";

        feedbackBox.className =
            "feedback-box hidden";

        submitButton.disabled = true;

        submitButton.textContent =
            currentQuestionIndex ===
            activityQuestions.length - 1
                ? "Preparing Results..."
                : "Loading Next Question...";

        if(timedOut){feedbackBox.textContent="Time expired.";feedbackBox.className="feedback-box warning";feedbackBox.classList.remove("hidden")}
        const index=currentQuestionIndex,id=sessionId;
        window.setTimeout(()=>{if(index===currentQuestionIndex&&id===sessionId)nextQuestion()},timedOut?750:250);

        return;
    }

    if (isCorrect) {
        feedbackBox.innerHTML =
            "<strong>Correct!</strong>" +
            (
                showExplanations &&
                question.feedback
                    ? "<br>" +
                      escapeHtml(
                          question.feedback
                      )
                    : ""
            );

        feedbackBox.className =
            "feedback-box correct";
    } else {
        let feedbackHtml = timedOut ? "<strong>Time expired.</strong>" : "<strong>Not quite.</strong>";

        if (showCorrectAnswers) {
            feedbackHtml +=
                "<br>The correct answer is: <strong>" +
                escapeHtml(isNumber(question) ? String(question.answer)+(question.tolerance>0?" (±"+question.tolerance+")":"") : correctOptions(question).join("; ")) +
                "</strong>";
        }

        if (
            showExplanations &&
            question.feedback
        ) {
            feedbackHtml +=
                "<br>" +
                escapeHtml(
                    question.feedback
                );
        }

        feedbackBox.innerHTML =
            feedbackHtml;

        feedbackBox.className =
            "feedback-box incorrect";
    }

    feedbackBox.classList.remove(
        "hidden"
    );

    submitButton.textContent =
        currentQuestionIndex ===
        activityQuestions.length - 1
            ? "Show Results"
            : "Next Question";

    submitButton.removeEventListener(
        "click",
        submitAnswer
    );

    submitButton.addEventListener(
        "click",
        nextQuestion
    );
}

function nextQuestion() {
    if(!studentResponses[currentQuestionIndex])return;
    stopQuestionTimer();questionDeadline=null;
    currentQuestionIndex++;

    if (
        currentQuestionIndex >=
        activityQuestions.length
    ) {
        showResults();
        return;
    }

    selectedAnswer = null;
    saveSession();
    showQuestion(
        currentQuestionIndex
    );
}

/* ===== RESULTS ===== */

// Review is read-only: never changes question index, marks, selections or the timer.
function renderAnswerReview(listId, responses, showFeedback, showMarks = true) {
    const feedback = activity.settings?.feedback || {};
    const list = document.getElementById(listId);
    list.replaceChildren();
    for (const response of responses) {
        const question = activityQuestions[response.questionNumber - 1];
        if (!question || question.id !== response.questionId) continue;
        const item = document.createElement("li");
        const heading = document.createElement("strong");
        heading.textContent = "Question " + response.questionNumber + ": " + question.question;
        item.appendChild(heading);
        const line = value => {
            const p = document.createElement("p");
            p.textContent = value;
            item.appendChild(p);
        };
        if(mixedPreview && question.sourceTitle)line(question.sourceTitle+" • "+globalThis.SB3KMixedPreview.labels[question.source.category]);
        let submitted = response.selectedAnswer;
        if (!response.timedOut && (isTyped(question) || isMulti(question))) {
            try { submitted = JSON.parse(submitted).join("; "); } catch (_) {}
        }
        line(response.timedOut ? "Time expired." : "Your answer: " + submitted);
        if (showFeedback) {
            if (showMarks) line((response.isCorrect ? "Correct" : "Incorrect") +
                " • " + response.marksAwarded + "/" + response.marksAvailable);
            if (feedback.showCorrectAnswers !== false) {
                line("Correct answer: " + (isNumber(question)
                    ? String(question.answer) + (question.tolerance > 0 ? " (±" + question.tolerance + ")" : "")
                    : correctOptions(question).join("; ")));
            }
            if (feedback.showExplanations !== false && question.feedback) line(question.feedback);
        }
        list.appendChild(item);
    }
}

function showResults() {
    stopQuestionTimer();questionDeadline=null;
    const summary=document.getElementById("timerSummary");
    summary.textContent=timerLimit()?"Timed mode: "+timerMode()+" • "+studentResponses.filter(r=>r.timedOut).length+" timed out":"";
    summary.classList.toggle("hidden",!timerLimit());
    if (!finalResultPacket) recordRevisionExposure();
    sessionCompletedAt ||= new Date().toISOString();
    const remembered = recordRevisionHistory();
    const historyStatus = document.getElementById("revisionHistoryStatus");
    historyStatus.textContent = rememberRevision
        ? remembered ? "Topic progress remembered on this browser." : "Topic progress was not remembered."
        : "";
    const schedule = spacedSchedule();
    if (remembered && schedule.length) {
        const next = Math.min(...schedule.map(s => s.dueAt));
        const days = Math.ceil((next - Date.now()) / DAY_MS);
        historyStatus.textContent += days <= 0 ? " Some topics are due for spaced revision now."
            : " Next spaced review in about " + days + (days === 1 ? " day." : " days.");
    }
    document.getElementById("clearRevisionHistory").classList.toggle("hidden", readRevisionHistory().length === 0 && schedule.length === 0);

    document
        .getElementById(
            "questionArea"
        )
        .classList.add("hidden");

    document
        .getElementById(
            "resultsArea"
        )
        .classList.remove("hidden");

    const totalMarks =
        activityQuestions.reduce(
            (total, question) =>
                total +
                question.marks,
            0
        );

    const percentage =
        totalMarks > 0
            ? Math.round(
                (
                    score /
                    totalMarks
                ) * 100
            )
            : 0;

    const performanceMessage =
        getPerformanceMessage(
            percentage
        );

    const passingPercentage =
        Number(
            activity.settings
                ?.passingPercentage ?? 50
        );

    const passFail =
        percentage >=
        passingPercentage
            ? "Pass"
            : "Not Yet";

    const questionsCorrect =
        studentResponses.filter(
            response =>
                response.isCorrect
        ).length;

    const questionsAttempted =
        studentResponses.length;

    const questionsIncorrect =
        questionsAttempted -
        questionsCorrect;

    const displayName = student.studentId;
    const identificationText = student.studentId + " • " + student.className;

    document.getElementById(
        "resultsGreeting"
    ).textContent =
        "Well done, " +
        displayName +
        "!";

    document.getElementById(
        "resultIdentity"
    ).textContent =
        identificationText;

    document.getElementById(
        "resultSession"
    ).textContent =
        sessionId;

    const showScore = activity.settings?.showFinalScore !== false;
    document.getElementById(
        "resultScore"
    ).textContent =
        showScore ? score + " / " + totalMarks : "";

    document.getElementById(
        "resultPercentage"
    ).textContent =
        showScore ? percentage + "%" : "";

    document.getElementById(
        "resultPerformance"
    ).textContent =
        showScore ? performanceMessage : "";

    const curriculumResults =
        calculateCurriculumResults();

    const showReview = activity.settings?.feedback?.onResultsScreen !== false;
    for (const id of ["resultScoreCard", "resultPercentageCard", "resultPerformanceCard"]) {
        document.getElementById(id).classList.toggle("hidden", !showScore);
    }
    const showBreakdown = showScore && showReview;
    document.getElementById("curriculumResultsSection").classList.toggle("hidden", !showBreakdown);
    if (showBreakdown) {
        renderCurriculumResults(curriculumResults);
        renderRevisionSuggestions(curriculumResults);
    } else {
        document.getElementById("curriculumResults").replaceChildren();
        document.getElementById("revisionList").replaceChildren();
        document.getElementById("revisionSection").classList.add("hidden");
    }
    document.getElementById("resultReviewSection").classList.toggle("hidden", !showReview);
    renderAnswerReview("resultReviewList", showReview ? studentResponses : [], true, showScore);

    finalResultPacket ||=
        buildResultPacket({
            totalMarks:
                totalMarks,

            percentage:
                percentage,

            performance:
                performanceMessage,

            passFail:
                passFail,

            questionsCorrect:
                questionsCorrect,

            questionsIncorrect:
                questionsIncorrect,

            questionsAttempted:
                questionsAttempted,

            curriculumResults:
                curriculumResults
        });

    if(mixedPreview){
        renderMixedPreviewSummary();
        renderResourcePilotResults(showBreakdown);
        submissionConfirmed=true; // local completion only; never a receiver acknowledgement
        saveSession();
        showPreviewCompleted();
        return;
    }
    saveSession();

    if (submissionConfirmed) {
        showSubmissionConfirmed();
    } else {
        submitResultPacket(finalResultPacket);
    }
}

// This preview is deliberately local: no new results, identifiers or resource clicks reach the receiver.
async function renderResourcePilotResults(showBreakdown) {
    const section=document.getElementById("resourceRecommendations");
    const cards=document.getElementById("resourceCards"),status=document.getElementById("resourceStatus");
    cards.replaceChildren();section.classList.toggle("hidden",!mixedPreview||!showBreakdown);
    const personalSection=document.getElementById("personalRetrievalSummary");
    personalSection.classList.add("hidden");
    document.getElementById("personalRetrievalCards").replaceChildren();
    if(!mixedPreview||!showBreakdown)return;
    const attempt=sessionId,attemptActivity=activity;
    status.textContent="Checking your practice responses…";
    try{
        const banks=await loadMixedPreviewBanks(),model=globalThis.SB3KMixedPreview,pilot=globalThis.SB3KResourcePilot;
        if(sessionId!==attempt||activity!==attemptActivity||document.getElementById("resultsArea").classList.contains("hidden"))return;
        const ctx=pilot.context(model.plan(banks),banks,model.group,mixedSnapshot.selection.asOf);
        const recs=pilot.recommendations(ctx,activityQuestions,studentResponses);
        const personal=globalThis.SB3KPersonalRetrieval,code=student.studentId;
        let onComplete=null;
        if(mixedRemember){
            try{
                const profile=personal.recordActivity(personal.read(sessionStorage,code),ctx,attempt,activityQuestions,studentResponses);
                personal.save(sessionStorage,profile);
                renderPersonalRetrieval(profile,ctx);
                onComplete=(rec,answers)=>{
                    if(!mixedRemember||sessionId!==attempt||student.studentId!==code||activity!==attemptActivity||document.getElementById("resultsArea").classList.contains("hidden"))return false;
                    try{
                        const updated=personal.recordFollowup(personal.read(sessionStorage,code),ctx,attempt,rec,answers);
                        personal.save(sessionStorage,updated);renderPersonalRetrieval(updated,ctx);return true;
                    }catch{document.getElementById("personalRetrievalStatus").textContent="Follow-up could not be remembered.";return false}
                };
            }catch{
                personalSection.classList.remove("hidden");
                document.getElementById("personalRetrievalStatus").textContent="Fictional history could not be saved. Your activity result is unchanged.";
            }
        }
        globalThis.SB3KResourcePreviewUI.render(cards,status,recs,onComplete);
    }catch(error){
        if(sessionId===attempt&&activity===attemptActivity)status.textContent="Resource suggestions are unavailable. Your revision results are unchanged.";
    }
}

function renderPersonalRetrieval(profile,ctx){
    const section=document.getElementById("personalRetrievalSummary"),list=document.getElementById("personalRetrievalCards");
    const state=globalThis.SB3KPersonalRetrieval.derive(profile,ctx.eligible.asOf);
    const display=d=>d.split("-").reverse().join("/");
    list.replaceChildren();section.classList.remove("hidden");
    document.getElementById("personalRetrievalStatus").textContent="Fictional history saved in this tab. Immediate follow-up is not delayed retention. Select Continuous retrieval and a later fictional date with the same code and consent.";
    for(const c of ctx.concepts){
        const t=state.targets[c.id];if(!t)continue;
        const card=document.createElement("article");card.className="resource-rec";
        const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;card.appendChild(el);};
        add("h4",c.title);
        add("p","Initial practice: "+t.initial.correct+" / "+t.initial.total+" correct ("+display(t.initial.date)+").");
        if(t.immediate)add("p","Immediate follow-up: "+t.immediate.correct+" / "+t.immediate.total+" correct ("+display(t.immediate.date)+").");
        if(t.delayed)add("p","Delayed review: "+t.delayed.correct+" / "+t.delayed.total+" correct ("+display(t.delayed.date)+").");
        if(t.outcome==="partial")add("p","More distinct delayed questions are needed before drawing a conclusion.");
        if(t.outcome==="retained-on-review")add("p","Recall was successful in this delayed review; the next interval is longer.");
        if(t.outcome==="review-again")add("p","More practice suggested after the delayed review.");
        add("strong",(t.due<=ctx.eligible.asOf?"Review due: ":"Next review: ")+display(t.due));
        list.appendChild(card);
    }
    if(!list.children.length){const p=document.createElement("p");p.textContent="No concepts currently scheduled from the reviewed 7.1 questions.";list.appendChild(p);}
}

/* ===== GOOGLE SHEETS SUBMISSION ===== */

document.getElementById("retrySubmissionButton").addEventListener("click", () => {
    submitResultPacket(finalResultPacket);
});

let retryAfterReconnect = false;

window.addEventListener("online", () => {
    if (!finalResultPacket || submissionConfirmed) return;

    if (submissionInProgress) {
        retryAfterReconnect = true;
    } else {
        scheduleSubmissionRetry(finalResultPacket);
    }
});

function cancelSubmissionRetry() {
    if (submissionRetryTimer !== null) window.clearTimeout(submissionRetryTimer);
    submissionRetryTimer = null;
}

function scheduleSubmissionRetry(packet) {
    if (automaticRetryCount >= MAX_AUTOMATIC_RETRIES || submissionConfirmed ||
        submissionRetryTimer !== null || navigator.onLine === false) return false;
    const delay = Math.round(Math.min(30000, 3000 * 2 ** automaticRetryCount) * (1 + 2 * Math.random()));
    automaticRetryCount++;
    submissionRetryTimer = window.setTimeout(() => {
        submissionRetryTimer = null;
        if (finalResultPacket === packet && !submissionConfirmed)
            submitResultPacket(packet);
    }, delay);
    return true;
}

function showSubmissionConfirmed() {
    cancelSubmissionRetry();
    document.getElementById("tryAgainButton").disabled = false;
    document.getElementById("returnStartButton").disabled = false;
    setSubmissionStatus(
        "success",
        submissionReportingPending ? "Results received" : "Results sent",
        submissionReportingPending
            ? "Your results have been safely received. Teacher reports will update shortly."
            : "Your results have been saved to Google Sheets."
    );
}

async function submitResultPacket(packet) {
    if (mixedPreview || packet?.schemaVersion==="2.0" || submissionInProgress || submissionConfirmed || !packet) return;

    cancelSubmissionRetry();
    submissionInProgress = true;
    const retryButton = document.getElementById("retrySubmissionButton");
    retryButton.classList.add("hidden");
    document.getElementById("tryAgainButton").disabled = true;
    document.getElementById("returnStartButton").disabled = true;
    const saved = saveSession();

    setSubmissionStatus(
        "sending",
        "Sending results…",
        "Please keep this page open while your results are sent."
    );

    try {
        if (!RESULTS_ENDPOINT || !/^https:\/\/script\.google\.com\//.test(RESULTS_ENDPOINT) || !validStagingIdentity(packet.student)) {
            throw new Error("Staging receiver not configured or identity invalid");
        }
        const readiness = await fetch(RESULTS_ENDPOINT + "?sb3k=protocol", {
            cache: "no-store",
            signal: AbortSignal.timeout(10000)
        });
        const health = await readiness.json();
        const protocol = health.submissionProtocol;
        if (!readiness.ok || protocol !== 2 || !health.queueReady || health.environment !== "staging" || health.identityProtocol !== IDENTITY_PROTOCOL) {
            throw new Error("Acknowledged submissions are unavailable");
        }

        if (packet.responses.some(r=>r.questionType==="short_answer") && health.shortAnswerProtocol !== 1) {
            throw new Error("Receiver does not yet support short answers");
        }
        if (packet.responses.some(r=>r.questionType==="number") && health.numericAnswerProtocol !== 1) throw new Error("Receiver does not yet support numerical answers");
        if (packet.activity.timerMode && health.timedAnswerProtocol !== 1) throw new Error("Receiver does not yet support timed responses");
        const response = await fetch(RESULTS_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(packet),
            signal: AbortSignal.timeout(20000)
        });
        if (!response.ok) throw new Error("Submission response failed");

        const receipt = await response.json();
        if (receipt.saved !== true || receipt.sessionId !== packet.session.id ||
            (protocol === 2 && receipt.queueAccepted !== true)) {
            throw new Error("Submission was not acknowledged");
        }

        submissionReportingPending = receipt.reportingPending === true;
        submissionConfirmed = true;
        saveSession();
        showSubmissionConfirmed();
    } catch {
        const retryScheduled = scheduleSubmissionRetry(packet);
        const recovery = saved === "browser"
                ? "Results are saved in this browser. Retry now, or reopen this activity and enter the same student details."
                : saved
                ? "Your results are saved in this tab. Try sending again before closing it."
                : "Keep this page open and try sending again. Browser storage is unavailable.";
        setSubmissionStatus("error", "Results not yet confirmed", recovery +
            (retryScheduled ? " Automatic retry scheduled; keep this page open." : ""));
        retryButton.classList.remove("hidden");
    } finally {
        submissionInProgress = false;
        if (retryAfterReconnect) {
            retryAfterReconnect = false;
            if (!submissionConfirmed) scheduleSubmissionRetry(packet);
        }
    }
}

function setSubmissionStatus(
    state,
    title,
    message
) {
    const statusBox =
        document.getElementById(
            "submissionStatus"
        );

    statusBox.className =
        "submission-status " +
        state;

    document.getElementById(
        "submissionStatusTitle"
    ).textContent =
        title;

    document.getElementById(
        "submissionStatusMessage"
    ).textContent =
        message;

    statusBox.classList.remove(
        "hidden"
    );
}

function resetSubmissionStatus() {
    const statusBox =
        document.getElementById(
            "submissionStatus"
        );

    statusBox.className =
        "submission-status hidden";

    document.getElementById(
        "submissionStatusTitle"
    ).textContent = "";

    document.getElementById(
        "submissionStatusMessage"
    ).textContent = "";
}

/* ===== RESULT PACKET ===== */

function buildResultPacket({
    totalMarks,
    percentage,
    performance,
    passFail,
    questionsCorrect,
    questionsIncorrect,
    questionsAttempted,
    curriculumResults
}) {
    return {
        schemaVersion:
            mixedPreview ? "2.0" : "1.1",
        ...(mixedPreview?{selection:cloneData(mixedSnapshot.selection)}:{}),

        platformVersion:
            PLATFORM_VERSION,

        session: {
            ...(mixedPreview?{kind:"mixed-bank-practice"}:{}),
            id:
                sessionId,

            startedAt:
                sessionStartedAt,

            completedAt:
                sessionCompletedAt,

            durationSeconds:
                calculateSessionDuration()
        },

        activity: {
            id:
                activity.activityId,

            title:
                activity.title,

            subject:
                activity.subject,

            yearLevel:
                activity.yearLevel,

            topic:
                activity.topic,

            activityVersion:
                activity.version,

            mode:
                activity.mode,
            ...(timerLimit()?{timerMode:timerMode()}: {})
        },

        student: {
            studentId:
                student.studentId,

            name:
                student.name,

            className:
                student.className,

            identificationMethod:
                student.identificationMethod
        },

        revision: !mixedPreview && supportsDifficulty() ? {
            difficulty: revisionDifficulty,
            length: revisionLength,
            questionsShown: activityQuestions.length
        } : undefined,

        result: {
            score:
                score,

            totalMarks:
                totalMarks,

            percentage:
                percentage,

            performance:
                performance,

            passFail:
                passFail,

            questionsCorrect:
                questionsCorrect,

            questionsIncorrect:
                questionsIncorrect,

            questionsAttempted:
                questionsAttempted,

            curriculumOutcomes:
                curriculumResults.length
        },

        device:
            getDeviceInformation(),

        curriculumResults:
            curriculumResults,

        responses:
            studentResponses
    };
}

function calculateSessionDuration() {
    if (
        !sessionStartedAt ||
        !sessionCompletedAt
    ) {
        return 0;
    }

    const startTime =
        new Date(
            sessionStartedAt
        ).getTime();

    const endTime =
        new Date(
            sessionCompletedAt
        ).getTime();

    return Math.max(
        0,
        Math.round(
            (
                endTime -
                startTime
            ) / 1000
        )
    );
}

function getDeviceInformation() {
    return {
        browser:
            getBrowserName(),

        platform:
            navigator.userAgentData
                ?.platform ||
            navigator.platform ||
            "Unknown",

        screenResolution:
            window.screen.width +
            " × " +
            window.screen.height
    };
}

function getBrowserName() {
    const userAgent =
        navigator.userAgent;

    if (
        userAgent.includes("Edg/")
    ) {
        return "Microsoft Edge";
    }

    if (
        userAgent.includes("Chrome/")
    ) {
        return "Google Chrome";
    }

    if (
        userAgent.includes("Firefox/")
    ) {
        return "Mozilla Firefox";
    }

    if (
        userAgent.includes("Safari/") &&
        !userAgent.includes("Chrome/")
    ) {
        return "Safari";
    }

    return "Other";
}

/* ===== CURRICULUM ANALYTICS ===== */

function calculateCurriculumResults() {
    const results = {};

    studentResponses.forEach(
        response => {
            response.curriculum.forEach(
                curriculumItem => {
                    const curriculumId =
                        curriculumItem.id;

                    if (
                        !results[
                            curriculumId
                        ]
                    ) {
                        results[
                            curriculumId
                        ] = {
                            id:
                                curriculumId,

                            name:
                                curriculumItem.name,

                            marksAwarded:
                                0,

                            marksAvailable:
                                0,

                            correctQuestions:
                                0,

                            totalQuestions:
                                0
                        };
                    }

                    results[
                        curriculumId
                    ].marksAwarded +=
                        response
                            .marksAwarded;

                    results[
                        curriculumId
                    ].marksAvailable +=
                        response
                            .marksAvailable;

                    results[
                        curriculumId
                    ].totalQuestions +=
                        1;

                    if (
                        response.isCorrect
                    ) {
                        results[
                            curriculumId
                        ].correctQuestions +=
                            1;
                    }
                }
            );
        }
    );

    return Object
        .values(results)
        .map(result => {
            const percentage =
                result.marksAvailable > 0
                    ? Math.round(
                        (
                            result.marksAwarded /
                            result.marksAvailable
                        ) * 100
                    )
                    : 0;

            return {
                ...result,
                percentage:
                    percentage
            };
        });
}

function renderCurriculumResults(
    results
) {
    const container =
        document.getElementById(
            "curriculumResults"
        );

    container.innerHTML = "";

    results.forEach(result => {
        const item =
            document.createElement(
                "article"
            );

        item.classList.add(
            "curriculum-result-item"
        );

        const headingRow =
            document.createElement(
                "div"
            );

        headingRow.classList.add(
            "curriculum-result-header"
        );

        const titleGroup =
            document.createElement(
                "div"
            );

        const name =
            document.createElement(
                "strong"
            );

        name.textContent =
            result.name;

        const code =
            document.createElement(
                "span"
            );

        code.classList.add(
            "curriculum-code"
        );

        code.textContent =
            result.id;

        titleGroup.appendChild(name);
        titleGroup.appendChild(code);

        const percentage =
            document.createElement(
                "strong"
            );

        percentage.classList.add(
            "curriculum-percentage"
        );

        percentage.textContent =
            result.percentage +
            "%";

        headingRow.appendChild(
            titleGroup
        );

        headingRow.appendChild(
            percentage
        );

        const detail =
            document.createElement(
                "p"
            );

        detail.classList.add(
            "curriculum-detail"
        );

        detail.textContent =
            result.correctQuestions +
            " of " +
            result.totalQuestions +
            " questions correct";

        const progressTrack =
            document.createElement(
                "div"
            );

        progressTrack.classList.add(
            "curriculum-progress-track"
        );

        const correctSection =
            document.createElement(
                "div"
            );

        correctSection.classList.add(
            "curriculum-progress-correct"
        );

        correctSection.style.width =
            result.percentage +
            "%";

        const incorrectSection =
            document.createElement(
                "div"
            );

        incorrectSection.classList.add(
            "curriculum-progress-incorrect"
        );

        incorrectSection.style.width =
            (
                100 -
                result.percentage
            ) + "%";

        progressTrack.appendChild(
            correctSection
        );

        progressTrack.appendChild(
            incorrectSection
        );

        item.appendChild(
            headingRow
        );

        item.appendChild(
            detail
        );

        item.appendChild(
            progressTrack
        );

        container.appendChild(
            item
        );
    });
}

function renderRevisionSuggestions(
    results
) {
    const revisionSection =
        document.getElementById(
            "revisionSection"
        );

    const revisionList =
        document.getElementById(
            "revisionList"
        );

    revisionList.innerHTML = "";

    const areasToRevise =
        results
            .filter(
                result =>
                    result.percentage <
                    75
            )
            .sort(
                (
                    first,
                    second
                ) =>
                    first.percentage -
                    second.percentage
            );

    if (
        areasToRevise.length === 0
    ) {
        revisionSection
            .classList
            .add("hidden");

        return;
    }

    areasToRevise.forEach(
        result => {
            const listItem =
                document.createElement(
                    "li"
                );

            listItem.innerHTML =
                "<strong>" +
                escapeHtml(
                    result.name
                ) +
                "</strong>" +
                " — " +
                result.percentage +
                "%";

            revisionList.appendChild(
                listItem
            );
        }
    );

    revisionSection
        .classList
        .remove("hidden");
}

/* ===== PERFORMANCE ===== */

function getPerformanceMessage(
    percentage
) {
    if (percentage >= 90) {
        return "Outstanding work";
    }

    if (percentage >= 75) {
        return "Great work";
    }

    if (percentage >= 50) {
        return "Good progress";
    }

    return "Keep practising";
}

/* ===== RESTART CONTROLS ===== */

function tryAgain() {
    if (!submissionConfirmed) return;
    if(mixedPreview){returnToStart();return;}
    resetQuizState();
    createNewSession();
    prepareActivityQuestions();
    saveSession();

    document
        .getElementById(
            "resultsArea"
        )
        .classList.add("hidden");

    document
        .getElementById(
            "questionArea"
        )
        .classList.remove("hidden");

    showQuestion(
        currentQuestionIndex
    );
}

function returnToStart() {
    if (!submissionConfirmed) return;

    try {
        sessionStorage.removeItem(sessionStorageKey);
        homeworkKey = null;
    } catch {
        // Storage can be disabled by the browser.
    }
    resetQuizState();
    if(mixedPreview){
        activity=emptyMixedPreviewActivity();mixedSnapshot=null;mixedRemember=false;
        document.getElementById("mixedRemember").checked=false;
        document.getElementById("resourcePilot").checked=false;
        updateResourcePilotControls();
        document.getElementById("activityTitle").textContent=activity.title;
    }

    sessionId = "";
    sessionStartedAt = "";
    sessionCompletedAt = "";
    finalResultPacket = null;
    submissionInProgress = false;

    rememberRevision = false;
    revisionPlanKind = "";
    document.getElementById("rememberRevision").checked = false;
    student.studentId = "";
    student.name = "";
    student.className = "";
    student.identificationMethod = "";

    document.getElementById(
        "studentId"
    ).value = "";

    document.getElementById(
        "studentClass"
    ).value = mixedPreview?"TEST":"";

    document.getElementById(
        "entryError"
    ).textContent = "";

    document
        .getElementById(
            "questionArea"
        )
        .classList.add("hidden");

    document
        .getElementById(
            "resultsArea"
        )
        .classList.add("hidden");

    document
        .getElementById(
            "studentEntry"
        )
        .classList.remove("hidden");
    updateRevisionControls();
}

/* ===== UTILITIES ===== */

function escapeHtml(value) {
    const element =
        document.createElement(
            "div"
        );

    element.textContent =
        value === undefined ||
        value === null
            ? ""
            : String(value);

    return element.innerHTML;
}


// Start only after all player helpers and state have been initialised.
loadActivity();
