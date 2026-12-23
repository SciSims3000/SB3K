const SUBMISSIONS_SHEET = "Submissions";
const CURRICULUM_SHEET = "Curriculum Results";
const RESPONSES_SHEET = "Question Responses";
const RECEIPTS_SHEET = "Submission Receipts";
const RECEIPT_HEADERS = ["Session ID", "Packet Digest"];

const SUBMISSION_HEADERS = [
  "Received Timestamp",
  "Session ID",
  "Session Started",
  "Session Completed",
  "Duration (Seconds)",
  "Activity ID",
  "Activity Title",
  "Subject",
  "Year Level",
  "Topic",
  "Activity Version",
  "Mode",
  "Student ID",
  "Student Name",
  "Class",
  "Identification Method",
  "Score",
  "Total Marks",
  "Percentage",
  "Performance",
  "Pass/Fail",
  "Questions Correct",
  "Questions Incorrect",
  "Questions Attempted",
  "Curriculum Outcomes",
  "Browser",
  "Platform",
  "Screen Resolution",
  "Submitted Successfully",
  "Revision Difficulty",
  "Revision Length",
  "Questions Shown",
  "Timer Mode",
  "Timed Out Questions"
];

const CURRICULUM_HEADERS = [
  "Received Timestamp",
  "Session ID",
  "Activity ID",
  "Activity Title",
  "Activity Version",
  "Mode",
  "Student ID",
  "Student Name",
  "Class",
  "Curriculum ID",
  "Curriculum Name",
  "Marks Awarded",
  "Marks Available",
  "Questions Correct",
  "Questions Attempted",
  "Percentage"
];

const RESPONSE_HEADERS = [
  "Received Timestamp",
  "Session ID",
  "Activity ID",
  "Activity Title",
  "Activity Version",
  "Mode",
  "Student ID",
  "Student Name",
  "Class",
  "Question Number",
  "Question ID",
  "Question Text",
  "Selected Answer",
  "Correct Answer",
  "Correct?",
  "Marks Awarded",
  "Marks Available",
  "Curriculum IDs",
  "Curriculum Names",
  "Question Difficulty",
  "Time Limit (Seconds)",
  "Response Time (Milliseconds)",
  "Timed Out?"
];

// The queue is an append-only intake journal. A row is never deleted or sorted.
// Packet chunks are cleared only after all reporting rows have been flushed.
const RECEIVER_VERSION = "0.3.20";
const QUEUE_SHEET = "Submission Queue";
const QUEUE_CHUNK_SIZE = 30000;
const QUEUE_CHUNKS = 35;
const QUEUE_HEADERS = ["Session ID", "Packet Digest", "State", "Received Timestamp",
  "Completed Timestamp", "Attempts", "Last Error",
  ...Array.from({length: QUEUE_CHUNKS}, (_, i) => "Packet " + (i + 1))];
// Mixed-bank synthetic fixtures use a separate immutable registry and report tables.
const MIXED_SNAPSHOT_SHEET = "Mixed Attempt Snapshots";
const MIXED_SNAPSHOT_HEADERS = ["Snapshot ID", "Snapshot Digest", ...Array.from({length: QUEUE_CHUNKS}, (_, i) => "Snapshot " + (i + 1))];
const MIXED_READY = "SB3K_MIXED_SYNTHETIC_READY";
const MIXED_SUBMISSION_SHEET = "Mixed Submissions";
const MIXED_CURRICULUM_SHEET = "Mixed Curriculum Results";
const MIXED_RESPONSE_SHEET = "Mixed Question Responses";
const MIXED_SUBMISSION_HEADERS = SUBMISSION_HEADERS.concat(["Packet Schema", "Session Kind", "Snapshot ID", "Publication ID", "Schedule Revision", "As Of Date", "Content Scope", "Requested Weights", "Actual Allocation", "Requested Count", "Selection Shortfall"]);
const MIXED_CURRICULUM_HEADERS = CURRICULUM_HEADERS.concat(["Packet Schema", "Snapshot ID"]);
const MIXED_RESPONSE_HEADERS = RESPONSE_HEADERS.concat(["Packet Schema", "Snapshot ID", "Source Bank ID", "Source Bank Version", "Source Question ID", "Release Date", "Allocation Category"]);
const MIXED_CATEGORIES = ["current","earlier","previous","personal"];
const QUEUE_HEARTBEAT = "SB3K_QUEUE_HEARTBEAT";
const QUEUE_WORKER = "SB3K_QUEUE_WORKER_VERSION";
const QUEUE_TRIGGER = "SB3K_QUEUE_TRIGGER_ID";
const QUEUE_MAX_HEARTBEAT_AGE = 5 * 60 * 1000;

function receiverConfig() {
  const properties = PropertiesService.getScriptProperties();
  const targetId = properties.getProperty("SB3K_SPREADSHEET_ID");
  const environment = properties.getProperty("SB3K_ENVIRONMENT");
  const heartbeat = Number(properties.getProperty(QUEUE_HEARTBEAT));
  const configured = Boolean(targetId && ["staging", "production"].includes(environment));
  return {properties, targetId, environment, configured,
    queueReady: configured && Boolean(properties.getProperty(QUEUE_TRIGGER)) && properties.getProperty(QUEUE_WORKER) === RECEIVER_VERSION &&
      heartbeat > 0 && Date.now() - heartbeat >= 0 && Date.now() - heartbeat <= QUEUE_MAX_HEARTBEAT_AGE};
}

function doGet() {
  const config = receiverConfig();
  return createJsonResponse({
    success: true, service: "SB3K Results Receiver", version: RECEIVER_VERSION,
    environment: config.environment || "unconfigured", configured: config.configured,
    submissionProtocol: 2, identityProtocol: "five-digit-v1", shortAnswerProtocol: 1, numericAnswerProtocol: 1, timedAnswerProtocol: 1, queueReady: config.queueReady,
    ...(config.environment === "staging" && config.queueReady && config.properties.getProperty(MIXED_READY) === "1" ? {mixedBankProtocol: 1} : {}),
    message: config.queueReady ? "The SB3K intake queue is ready." : "The SB3K intake queue is not ready.",
    timestamp: new Date().toISOString()
  });
}

function validateIdentity(packet, environment, historical = false) {
  if (environment === "staging") {
    const student = packet.student;
    const reservedCode = /^000[0-9]{2}$/.test(student.studentId) && student.name === "";
    const legacySynthetic = historical && /^Synthetic(?:\b|$)/i.test(student.name);
    if (student.className !== "TEST" || (!reservedCode && !legacySynthetic))
      throw new Error("Staging accepts synthetic TEST codes 00000–00099 only.");
  }
}
function validateCodeIdentity(student) {
  if (!student || Object.keys(student).some(k => !["studentId","name","className","identificationMethod"].includes(k)) || typeof student.studentId !== "string" || !/^\d{5}$/.test(student.studentId) ||
      student.name !== "" || student.identificationMethod !== "studentId" ||
      typeof student.className !== "string" || student.className !== student.className.trim() ||
      !/^[A-Za-z0-9][A-Za-z0-9 ._&+\/-]{0,39}$/.test(student.className) || !/[A-Za-z]/.test(student.className))
    throw new Error("Five-digit code and class required; names are not accepted.");
}

function packetDigest(packet) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, canonicalJson(packet), Utilities.Charset.UTF_8)
    .map(byte => (byte & 255).toString(16).padStart(2, "0")).join("");
}

function encodeQueuePacket(packet) {
  const serialized = JSON.stringify(packet);
  const chunks = [];
  for (let offset = 0; offset < serialized.length;) {
    let end = Math.min(offset + QUEUE_CHUNK_SIZE, serialized.length);
    // Do not split a UTF-16 surrogate pair across cells.
    if (end < serialized.length && /[\uD800-\uDBFF]/.test(serialized[end - 1])) end--;
    chunks.push("~" + serialized.slice(offset, end));
    offset = end;
  }
  if (chunks.length > QUEUE_CHUNKS) throw new Error("Result packet too large for queue.");
  return chunks.concat(Array(QUEUE_CHUNKS - chunks.length).fill(""));
}

function decodeQueuePacket(row) {
  const chunks = row.slice(7);
  if (chunks.some(v => typeof v !== "string" || (v && !v.startsWith("~"))))
    throw new Error("Malformed queue payload.");
  return JSON.parse(chunks.map(v => v.slice(1)).join(""));
}

function requireQueue(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(QUEUE_SHEET);
  if (!sheet || sheet.getLastColumn() !== QUEUE_HEADERS.length)
    throw new Error("Queue has not been initialised.");
  const headers = sheet.getRange(1, 1, 1, QUEUE_HEADERS.length).getValues()[0];
  if (headers.some((value, i) => value !== QUEUE_HEADERS[i]))
    throw new Error("Queue schema changed; repair it before accepting submissions.");
  return sheet;
}

function queueSessionRows(sheet, sessionId) {
  // Search the entire session column so no pre-lock row-count snapshot
  // can exclude a row just appended by another sender.
  return sheet.getRange("A2:A").createTextFinder(sessionId)
    .matchEntireCell(true).matchCase(true).findAll().map(cell => cell.getRow());
}

function queueAck(sessionId, pending) {
  return createJsonResponse({success: true, saved: true, queueAccepted: true,
    reportingPending: pending, sessionId,
    message: pending ? "SB3K results securely queued for reporting." : "SB3K reports are complete."});
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error("No submission data.");
    if (e.postData.contents.length > 1000000) throw new Error("Result packet too large.");
    const packet = JSON.parse(e.postData.contents);
    validatePacket(packet, true);
    const config = receiverConfig();
    if (!config.queueReady) throw new Error("Queue worker not ready.");
    if (isMixedPacket(packet) && config.environment !== "staging") throw Error("Mixed synthetic capability unavailable.");
    validateIdentity(packet, config.environment, true);
    const digest = packetDigest(packet);
    const chunks = encodeQueuePacket(packet);

    // The worker never holds the intake lock. Schema and legacy receipt
    // reads are deliberately outside it. Legacy receipts are immutable;
    // new receipts can only be created by the worker from an existing queue
    // row, which we re-read under the lock. Older writers must be disabled.
    const spreadsheet = SpreadsheetApp.openById(config.targetId);
    const queue = requireQueue(spreadsheet);
    const sessionId = packet.session.id;
    const receipts = spreadsheet.getSheetByName(RECEIPTS_SHEET);
    if (receipts) {
      const existing = findSessionRows(receipts, sessionId, "Packet Digest");
      if (existing.length && (existing.length !== 1 || existing[0] !== digest))
        throw new Error("Legacy receipt payload conflict.");
    }

    const waitingSince = Date.now();
    if (!lock.tryLock(12000)) {
      console.warn("SB3K intake busy; wait ms=" + (Date.now() - waitingSince));
      return createJsonResponse({success: false, retryable: true, code: "INTAKE_BUSY",
        message: "Intake is busy. Retry the same result."});
    }
    acquired = true;
    const lockedSince = Date.now();
    // No unprotected session index or cached results are trusted here.
    // The session lookup and append are one serialised operation.
    const matches = queueSessionRows(queue, sessionId);
    if (matches.length) {
      if (matches.length !== 1) throw new Error("Duplicate queue session.");
      const prior = queue.getRange(matches[0], 1, 1, 3).getValues()[0];
      if (prior[1] !== digest || !["PENDING", "DONE"].includes(prior[2]))
        throw new Error("Queue session payload conflict.");
      return queueAck(sessionId, prior[2] !== "DONE");
    }
    if (isMixedPacket(packet)) {
      if(config.properties.getProperty(MIXED_READY) !== "1") throw Error("Mixed synthetic capability unavailable.");
      validateMixedSnapshotMatch(packet, loadMixedSnapshot_(spreadsheet, packet.selection.snapshotId));
    }
    validateCodeIdentity(packet.student);
    if (!["practice","homework"].includes(packet.activity.mode)) throw new Error("Invalid activity mode.");
    validateIdentity(packet, config.environment);
    // Append to the contiguous queue; avoid repeated row-dimension calls.
    queue.appendRow([sessionId, digest, "PENDING", new Date(), "", 0, "", ...chunks]);
    SpreadsheetApp.flush(); // never acknowledge before the entire packet is durable
    console.info("SB3K intake timing ms: wait=" + (lockedSince - waitingSince) + " critical=" + (Date.now() - lockedSince));
    return queueAck(sessionId, true);
  } catch (error) {
    console.error("SB3K intake rejected or interrupted.");
    return createJsonResponse({success: false, message: "The submission could not be confirmed. Retry the same result."});
  } finally {
    if (acquired) lock.releaseLock();
  }
}

// Run exactly once as the spreadsheet/script owner from the editor. The trigger
// must belong to that same owner; do not install it from multiple accounts.
function setupQueueWorker() {
  const config = receiverConfig();
  if (!config.configured) throw new Error("Receiver is not configured.");
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheet = SpreadsheetApp.openById(config.targetId);
    let queue = spreadsheet.getSheetByName(QUEUE_SHEET);
    if (!queue) {
      queue = spreadsheet.insertSheet(QUEUE_SHEET);
      if (queue.getMaxColumns() < QUEUE_HEADERS.length)
        queue.insertColumnsAfter(queue.getMaxColumns(), QUEUE_HEADERS.length - queue.getMaxColumns());
      queue.getRange(1, 1, 1, QUEUE_HEADERS.length).setValues([QUEUE_HEADERS]).setFontWeight("bold");
      queue.setFrozenRows(1);
    }
    requireQueue(spreadsheet);
    SpreadsheetApp.flush();
    const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "processSubmissionQueue");
    if (triggers.length > 1) throw new Error("Multiple queue workers; leave exactly one owner-owned trigger.");
    const registered = config.properties.getProperty(QUEUE_TRIGGER);
    if (registered && (!triggers.length || triggers[0].getUniqueId() !== registered))
      throw new Error("Registered queue trigger is missing or belongs to another account; inspect before repair.");
    const trigger = triggers[0] || ScriptApp.newTrigger("processSubmissionQueue").timeBased().everyMinutes(1).create();
    config.properties.setProperty(QUEUE_TRIGGER, trigger.getUniqueId());
    if (config.properties.getProperty(QUEUE_WORKER) !== RECEIVER_VERSION)
      config.properties.setProperty(QUEUE_HEARTBEAT, "0");
    config.properties.setProperty(QUEUE_WORKER, RECEIVER_VERSION);
    // Readiness is enabled only after the worker itself successfully runs.
  } finally {
    lock.releaseLock();
  }
}

// The owner-only trigger serialises itself with a user lock, independent of
// intake's script lock. Pending rows are immutable except for processing status.
function processSubmissionQueue(event) {
  const config = receiverConfig();
  if (!config.configured || config.properties.getProperty(QUEUE_WORKER) !== RECEIVER_VERSION)
    throw new Error("Queue worker is not configured.");
  if (!config.properties.getProperty(QUEUE_TRIGGER) ||
      (event && String(event.triggerUid) !== config.properties.getProperty(QUEUE_TRIGGER)))
    throw new Error("Unregistered queue trigger.");
  const lock = LockService.getUserLock();
  if (!lock.tryLock(0)) return {processed: 0, failed: 0, busy: true};
  let processed = 0, failed = 0;
  try {
    const spreadsheet = SpreadsheetApp.openById(config.targetId);
    const queue = requireQueue(spreadsheet);
    const stopAt = Date.now() + 45000;
    const count = queue.getLastRow() - 1;
    // Prioritise never-attempted entries so an older damaged packet cannot
    // indefinitely block new submissions. Failed packets remain recoverable.
    const pending = count > 0 ? queue.getRange(2, 3, count, 4).getValues()
      .map((row, i) => ({state: row[0], attempts: Number(row[3] || 0), index: i + 2}))
      .filter(row => row.state === "PENDING")
      .sort((a, b) => a.attempts - b.attempts || a.index - b.index)
      .map(row => row.index) : [];
    config.properties.setProperty(QUEUE_HEARTBEAT, String(Date.now()));
    // Small bounded batches amortise Sheets calls without extending the
    // worker's scheduling budget or holding the intake lock.
    batchLoop: for (let offset = 0; offset < Math.min(pending.length, 20); offset += 5) {
      if (Date.now() >= stopAt) break;
      const entries = [];
      for (const index of pending.slice(offset, offset + 5)) {
        const row = queue.getRange(index, 1, 1, QUEUE_HEADERS.length).getValues()[0];
        if (row[2] !== "PENDING") continue;
        try {
          const packet = decodeQueuePacket(row);
          validatePacket(packet, true);
          validateIdentity(packet, config.environment, true);
          if (isMixedPacket(packet)) {
            if(config.environment !== "staging") throw Error("Mixed synthetic environment required.");
            validateMixedSnapshotMatch(packet, loadMixedSnapshot_(spreadsheet, packet.selection.snapshotId));
          }
          if (packet.session.id !== row[0] || packetDigest(packet) !== row[1])
            throw new Error("Queue integrity check failed.");
          entries.push({index, row, packet});
        } catch (error) {
          markReportingFailure(queue, {index, row});
          failed++;
        }
      }
      if (!entries.length) continue;
      for (const kind of [false,true]) {
      const batch = entries.filter(entry => isMixedPacket(entry.packet) === kind);
      if (!batch.length) continue;
      let accepted = [];
      try {
        const plan = planReports(spreadsheet, batch, kind);
        accepted = plan.accepted;
        for (const entry of plan.rejected) {
          markReportingFailure(queue, entry);
          failed++;
        }
        if (!accepted.length) continue;
        // Each phase is separately durable. A retry re-reads the actual
        // keys from Sheets; no cached write state survives a failed batch.
        appendMappedRows(plan.receipts.sheet, plan.receiptRows, plan.receipts.headers);
        SpreadsheetApp.flush();
        appendMappedRows(plan.curriculum.sheet, plan.curriculumRows, plan.curriculum.headers);
        appendMappedRows(plan.responses.sheet, plan.responseRows, plan.responses.headers);
        SpreadsheetApp.flush();
        appendMappedRows(plan.submissions.sheet, plan.submissionRows, plan.submissions.headers);
        SpreadsheetApp.flush();
        completeQueueEntries(queue, accepted);
        processed += accepted.length;
      } catch (error) {
        // No uncertain write is retried inside the same invocation.
        // A later trigger reconstructs the plan from durable report keys.
        for (const entry of (accepted.length ? accepted : batch)) {
          if (markReportingFailure(queue, entry)) failed++;
          else processed++;
        }
        break batchLoop;
      }
      }
    }
    config.properties.setProperty(QUEUE_HEARTBEAT, String(Date.now()));
    return {processed, failed, busy: false};
  } finally {
    lock.releaseLock();
  }
}

function markReportingFailure(queue, entry) {
  // Never overwrite a possibly committed DONE row after an uncertain flush.
  if (queue.getRange(entry.index, 3).getValue() === "DONE") return false;
  queue.getRange(entry.index, 6, 1, 2).setValues([[Number(entry.row[5] || 0) + 1, "Reporting incomplete; retained for retry"]]);
  SpreadsheetApp.flush();
  console.error("SB3K queue reporting incomplete.");
  return true;
}

function completeQueueEntries(queue, entries) {
  // Group adjacent queue rows, without touching concurrent intake appends or
  // previously completed/skipped rows. The payload is cleared only here.
  const sorted = entries.slice().sort((a, b) => a.index - b.index);
  const completedAt = new Date();
  for (let i = 0; i < sorted.length;) {
    const first = sorted[i].index;
    const rows = [];
    do {
      const row = sorted[i++].row;
      rows.push([row[0], row[1], "DONE", row[3], completedAt, Number(row[5] || 0) + 1,
        "", ...Array(QUEUE_CHUNKS).fill("")]);
    } while (i < sorted.length && sorted[i].index === first + rows.length);
    queue.getRange(first, 1, rows.length, QUEUE_HEADERS.length).setValues(rows);
  }
  SpreadsheetApp.flush();
}

function reportingIndex(spreadsheet, name, requiredHeaders, keyHeader, sessionIds) {
  const sheet = getOrCreateSheet(spreadsheet, name, requiredHeaders);
  const width = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(value => String(value).trim());
  const sessionColumn = headers.indexOf("Session ID") + 1;
  const keyColumn = headers.indexOf(keyHeader) + 1;
  const count = sheet.getLastRow() - 1;
  const keys = new Map([...sessionIds].map(id => [id, []]));
  // Avoid transferring an unbounded historical report table into memory.
  // For moderate sheets, two narrow column reads replace per-packet lookups.
  if (count > 10000) {
    for (const id of sessionIds) keys.set(id, findSessionRows(sheet, id, keyHeader));
  } else if (count > 0) {
    const sessions = sheet.getRange(2, sessionColumn, count, 1).getValues();
    const values = keyColumn === sessionColumn ? sessions : sheet.getRange(2, keyColumn, count, 1).getValues();
    for (let i = 0; i < count; i++) {
      const existing = keys.get(String(sessions[i][0]));
      if (existing) existing.push(String(values[i][0]));
    }
  }
  return {sheet, headers, keys};
}

function planReports(spreadsheet, entries, mixed = false) {
  const ids = new Set(entries.map(entry => entry.packet.session.id));
  const receipts = reportingIndex(spreadsheet, RECEIPTS_SHEET, RECEIPT_HEADERS, "Packet Digest", ids);
  const curriculum = reportingIndex(spreadsheet, mixed?MIXED_CURRICULUM_SHEET:CURRICULUM_SHEET, mixed?MIXED_CURRICULUM_HEADERS:CURRICULUM_HEADERS, "Curriculum ID", ids);
  const responses = reportingIndex(spreadsheet, mixed?MIXED_RESPONSE_SHEET:RESPONSES_SHEET, mixed?MIXED_RESPONSE_HEADERS:RESPONSE_HEADERS, "Question Number", ids);
  const submissions = reportingIndex(spreadsheet, mixed?MIXED_SUBMISSION_SHEET:SUBMISSIONS_SHEET, mixed?MIXED_SUBMISSION_HEADERS:SUBMISSION_HEADERS, "Session ID", ids);
  const plan = {receipts, curriculum, responses, submissions, accepted: [], rejected: [],
    receiptRows: [], curriculumRows: [], responseRows: [], submissionRows: []};
  const occurrences = new Map();
  for (const entry of entries) {
    const id = entry.packet.session.id;
    occurrences.set(id, (occurrences.get(id) || 0) + 1);
  }
  for (const entry of entries) {
    const {packet, row} = entry;
    const id = packet.session.id;
    const prior = receipts.keys.get(id);
    // Reject inconsistent existing state instead of silently completing it.
    const curr = curriculum.keys.get(id), resp = responses.keys.get(id);
    const summary = submissions.keys.get(id);
    const allowedCurr = new Set(packet.curriculumResults.map(result => String(result.id)));
    const allowedResp = new Set(packet.responses.map(result => String(result.questionNumber)));
    const validKeys = (keys, allowed) => new Set(keys).size === keys.length && keys.every(key => allowed.has(key));
    if (occurrences.get(id) !== 1 || prior.length > 1 || (prior.length && prior[0] !== row[1]) ||
        summary.length > 1 || !validKeys(curr, allowedCurr) || !validKeys(resp, allowedResp)) {
      plan.rejected.push(entry);
      continue;
    }
    const currRows = buildCurriculumRows(packet, row[3], new Set(curr));
    const respRows = buildResponseRows(packet, row[3], new Set(resp));
    if (!prior.length) plan.receiptRows.push({"Session ID": id, "Packet Digest": row[1]});
    plan.curriculumRows.push(...currRows);
    plan.responseRows.push(...respRows);
    if (!summary.length) plan.submissionRows.push(buildSubmissionRow(packet, row[3]));
    plan.accepted.push(entry);
  }
  return plan;
}

function getOrCreateSheet(
  spreadsheet,
  sheetName,
  requiredHeaders
) {
  let sheet =
    spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet =
      spreadsheet.insertSheet(sheetName);
  }

  ensureHeaders(
    sheet,
    requiredHeaders
  );

  return sheet;
}

function ensureHeaders(sheet, requiredHeaders) {
  const width = Math.max(sheet.getLastColumn(), 1);
  const existing = sheet.getRange(1, 1, 1, width).getValues()[0];
  const headers = existing.map(value => String(value).trim());
  const nonEmpty = headers.filter(Boolean);
  if (new Set(nonEmpty).size !== nonEmpty.length) {
    throw new Error("Duplicate sheet headers.");
  }
  const missing = requiredHeaders.filter(header => !headers.includes(header));
  if (missing.length) {
    // Keep existing column positions, including any intentionally blank columns.
    const start = nonEmpty.length ? width + 1 : 1;
    const requiredWidth = start + missing.length - 1;
    const extraColumns = requiredWidth - sheet.getMaxColumns();
    if (extraColumns > 0) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), extraColumns);
    }
    sheet.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
}

function canonicalJson(value) {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value !== null && typeof value === "object")
    return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  return JSON.stringify(value);
}

function findSessionRows(sheet, sessionId, keyHeader) {
  const width = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(value => String(value).trim());
  const sessionColumn = headers.indexOf("Session ID") + 1;
  const keyColumn = keyHeader ? headers.indexOf(keyHeader) + 1 : sessionColumn;
  const rowCount = sheet.getLastRow() - 1;

  if (!sessionColumn || !keyColumn) {
    throw new Error("Missing submission tracking column.");
  }
  if (rowCount === 0) return [];

  return sheet.getRange(2, sessionColumn, rowCount, 1)
    .createTextFinder(sessionId)
    .matchEntireCell(true)
    .matchCase(true)
    .findAll()
    .map(cell => String(sheet.getRange(cell.getRow(), keyColumn).getValue()));
}

function buildSubmissionRow(
  packet,
  receivedTimestamp
) {
  const rowData = {
    "Received Timestamp":
      receivedTimestamp,

    "Session ID":
      safeValue(packet.session?.id),

    "Session Started":
      safeValue(packet.session?.startedAt),

    "Session Completed":
      safeValue(packet.session?.completedAt),

    "Duration (Seconds)":
      safeValue(packet.session?.durationSeconds),

    "Activity ID":
      safeValue(packet.activity?.id),

    "Activity Title":
      safeValue(packet.activity?.title),

    "Subject":
      safeValue(packet.activity?.subject),

    "Year Level":
      safeValue(packet.activity?.yearLevel),

    "Topic":
      safeValue(packet.activity?.topic),

    "Activity Version":
      safeValue(packet.activity?.activityVersion),

    "Mode":
      safeValue(packet.activity?.mode),

    "Student ID":
      safeValue(packet.student?.studentId),

    "Student Name":
      safeValue(packet.student?.name),

    "Class":
      safeValue(packet.student?.className),

    "Identification Method":
      safeValue(
        packet.student?.identificationMethod
      ),

    "Score":
      safeValue(packet.result?.score),

    "Total Marks":
      safeValue(packet.result?.totalMarks),

    "Percentage":
      safeValue(packet.result?.percentage),

    "Performance":
      safeValue(packet.result?.performance),

    "Pass/Fail":
      safeValue(packet.result?.passFail),

    "Questions Correct":
      safeValue(
        packet.result?.questionsCorrect
      ),

    "Questions Incorrect":
      safeValue(
        packet.result?.questionsIncorrect
      ),

    "Questions Attempted":
      safeValue(
        packet.result?.questionsAttempted
      ),

    "Curriculum Outcomes":
      safeValue(
        packet.result?.curriculumOutcomes
      ),

    "Browser":
      safeValue(packet.device?.browser),

    "Platform":
      safeValue(packet.device?.platform),

    "Screen Resolution":
      safeValue(
        packet.device?.screenResolution
      ),

    "Revision Difficulty": safeValue(packet.revision?.difficulty),
    "Revision Length": safeValue(packet.revision?.length),
    "Questions Shown": safeValue(packet.revision?.questionsShown),
    "Timer Mode": safeValue(packet.activity?.timerMode),
    "Timed Out Questions": packet.activity?.timerMode ? packet.responses.filter(r=>r.timedOut).length : "",

    "Submitted Successfully":
      "Yes"
  };

  if (isMixedPacket(packet)) Object.assign(rowData, {
    "Packet Schema": packet.schemaVersion, "Session Kind": packet.session.kind,
    "Snapshot ID": packet.selection.snapshotId, "Publication ID": packet.selection.publicationId,
    "Schedule Revision": packet.selection.scheduleRevision, "As Of Date": packet.selection.asOf,
    "Content Scope": packet.selection.scope, "Requested Weights": JSON.stringify(packet.selection.weights),
    "Actual Allocation": JSON.stringify(packet.selection.actual), "Requested Count": packet.selection.requested,
    "Selection Shortfall": packet.selection.requested - packet.responses.length,
    "Revision Difficulty": packet.selection.difficulty, "Revision Length": packet.selection.requested, "Questions Shown": packet.responses.length
  });
  return rowData;
}

function buildCurriculumRows(
  packet,
  receivedTimestamp,
  savedKeys
) {
  const curriculumResults =
    Array.isArray(packet.curriculumResults)
      ? packet.curriculumResults
      : [];

  const rows = [];
  curriculumResults.forEach(result => {
    const key = String(result.id);
    if (savedKeys.has(key)) return;
    savedKeys.add(key);

    const rowData = {
      "Received Timestamp":
        receivedTimestamp,

      "Session ID":
        safeValue(packet.session?.id),

      "Activity ID":
        safeValue(packet.activity?.id),

      "Activity Title":
        safeValue(packet.activity?.title),

      "Activity Version":
        safeValue(
          packet.activity?.activityVersion
        ),

      "Mode":
        safeValue(packet.activity?.mode),

      "Student ID":
        safeValue(packet.student?.studentId),

      "Student Name":
        safeValue(packet.student?.name),

      "Class":
        safeValue(packet.student?.className),

      "Curriculum ID":
        safeValue(result.id),

      "Curriculum Name":
        safeValue(result.name),

      "Marks Awarded":
        safeValue(result.marksAwarded),

      "Marks Available":
        safeValue(result.marksAvailable),

      "Questions Correct":
        safeValue(result.correctQuestions),

      "Questions Attempted":
        safeValue(result.totalQuestions),

      "Percentage":
        safeValue(result.percentage)
    };

    if(isMixedPacket(packet)) Object.assign(rowData, {"Packet Schema":packet.schemaVersion,"Snapshot ID":packet.selection.snapshotId});
    rows.push(rowData);
  });
  return rows;
}

function buildResponseRows(
  packet,
  receivedTimestamp,
  savedKeys
) {
  const responses =
    Array.isArray(packet.responses)
      ? packet.responses
      : [];

  const rows = [];
  responses.forEach(response => {
    const key = String(response.questionNumber);
    if (savedKeys.has(key)) return;
    savedKeys.add(key);

    const curriculumItems =
      Array.isArray(response.curriculum)
        ? response.curriculum
        : [];

    const curriculumIds =
      curriculumItems
        .map(item => item.id)
        .filter(Boolean)
        .join(", ");

    const curriculumNames =
      curriculumItems
        .map(item => item.name)
        .filter(Boolean)
        .join(", ");

    const rowData = {
      "Received Timestamp":
        receivedTimestamp,

      "Session ID":
        safeValue(packet.session?.id),

      "Activity ID":
        safeValue(packet.activity?.id),

      "Activity Title":
        safeValue(packet.activity?.title),

      "Activity Version":
        safeValue(
          packet.activity?.activityVersion
        ),

      "Mode":
        safeValue(packet.activity?.mode),

      "Student ID":
        safeValue(packet.student?.studentId),

      "Student Name":
        safeValue(packet.student?.name),

      "Class":
        safeValue(packet.student?.className),

      "Question Number":
        safeValue(response.questionNumber),

      "Question ID":
        safeValue(response.questionId),

      "Question Text":
        safeValue(response.questionText),

      "Selected Answer":
        safeValue(response.selectedAnswer),

      "Correct Answer":
        safeValue(response.correctAnswer),

      "Correct?":
        response.isCorrect
          ? "Yes"
          : "No",

      "Marks Awarded":
        safeValue(response.marksAwarded),

      "Marks Available":
        safeValue(response.marksAvailable),

      "Curriculum IDs":
        curriculumIds,

      "Question Difficulty": safeValue(response.difficulty),
      "Time Limit (Seconds)": safeValue(response.timeLimitSeconds),
      "Response Time (Milliseconds)": safeValue(response.responseTimeMs),
      "Timed Out?": response.timedOut===undefined?"":response.timedOut?"Yes":"No",

      "Curriculum Names":
        curriculumNames
    };

    if(isMixedPacket(packet)) Object.assign(rowData, {
      "Packet Schema":packet.schemaVersion,"Snapshot ID":packet.selection.snapshotId,
      "Source Bank ID":response.source.bankId,"Source Bank Version":response.source.bankVersion,
      "Source Question ID":response.questionId,"Release Date":response.source.releaseDate,
      "Allocation Category":response.source.category
    });
    rows.push(rowData);
  });
  return rows;
}

function appendMappedRows(sheet, records, headers) {
  if (records.length === 0) return;

  const width = headers.length;
  const rows = records.map(record => headers.map(header =>
    Object.prototype.hasOwnProperty.call(record, header)
      ? asCellValue(record[header])
      : ""
  ));

  const firstRow = sheet.getLastRow() + 1;
  const missingRows = firstRow + rows.length - 1 - sheet.getMaxRows();
  if (missingRows > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missingRows);
  // Sheets may coerce text such as "00000" or "01/02" to numbers or dates.
  // Apply plain-text formatting to new identity and answer cells before writing.
  const textHeaders = new Set(["Activity Version", "Student ID", "Student Name", "Class", "Selected Answer", "Correct Answer", "Packet Schema", "Source Bank Version", "As Of Date", "Release Date"]);
  for (let index = 0; index < headers.length;) {
    if (!textHeaders.has(headers[index])) { index++; continue; }
    const start = index;
    while (index < headers.length && textHeaders.has(headers[index])) index++;
    sheet.getRange(firstRow, start + 1, rows.length, index - start).setNumberFormat("@");
  }
  sheet.getRange(firstRow, 1, rows.length, width).setValues(rows);
}

function asCellValue(value) {
  return typeof value === "string" && value.startsWith("=") ? "'" + value : value;
}

// Short-answer strings are canonical JSON arrays; prefix "[" prevents spreadsheet formula interpretation.
function shortAnswerMatches(row) {
  const normal = v => v.normalize("NFC").trim().replace(/\s+/g," ").toLowerCase().normalize("NFC");
  const valid = v => typeof v === "string" && v.length <= 200 && v.length > 0 && v === normal(v);
  try {
    if (row.selectedAnswer.length > 1300 || row.correctAnswer.length > 13000) throw Error("length");
    const selected = JSON.parse(row.selectedAnswer), expected = JSON.parse(row.correctAnswer);
    if (!Array.isArray(selected) || selected.length !== 1 || !selected.every(valid) ||
        !Array.isArray(expected) || expected.length < 1 || expected.length > 10 || !expected.every(valid) ||
        new Set(expected).size !== expected.length || JSON.stringify(selected) !== row.selectedAnswer ||
        JSON.stringify([...expected].sort()) !== row.correctAnswer) throw Error("shape");
    return expected.includes(selected[0]);
  } catch { throw Error("Invalid short-answer response."); }
}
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

function numericAnswerMatches(row) {
  try {
    if(row.selectedAnswer.length>100||row.correctAnswer.length>100)throw Error("length");
    const selected=JSON.parse(row.selectedAnswer),expected=JSON.parse(row.correctAnswer);
    if(!Array.isArray(selected)||selected.length!==1||!Array.isArray(expected)||expected.length!==2||
       !selected.every(validNumber)||!expected.every(validNumber)||expected[1]<0||
       JSON.stringify(selected)!==row.selectedAnswer||JSON.stringify(expected)!==row.correctAnswer)throw Error("shape");
    return decimalWithin(selected[0],expected[0],expected[1]);
  } catch {throw Error("Invalid numerical response.");}
}
function responseMatches(row) {
  if(row.timedOut===true){
    if(row.selectedAnswer!=="[Time expired]")throw Error("Invalid timed-out response.");
    // Validate typed correct-answer keys even though there was no submitted answer.
    if(row.questionType==="number"){
      const key=JSON.parse(row.correctAnswer);
      if(!Array.isArray(key)||!numericAnswerMatches({...row,selectedAnswer:JSON.stringify([key[0]])}))throw Error("Invalid numerical timeout key.");
    }else if(row.questionType==="short_answer"){
      const key=JSON.parse(row.correctAnswer);
      if(!Array.isArray(key)||!shortAnswerMatches({...row,selectedAnswer:JSON.stringify([key[0]])}))throw Error("Invalid short-answer timeout key.");
    }
    return false;
  }
  return row.questionType==="number"?numericAnswerMatches(row):row.questionType==="short_answer"?shortAnswerMatches(row):row.selectedAnswer===row.correctAnswer;
}
// First mixed increment: untimed MCQ synthetic practice only. No public registry API.
function mixedId(v,limit=120){return typeof v==="string"&&v.length<=limit&&/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(v);}
function mixedDate(v){
  if(typeof v!=="string"||!/^20\d\d-\d\d-\d\d$/.test(v))return false;
  const date=new Date(v+"T00:00:00Z");return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===v;
}
function mixedCounts(o,total,max=500) {
  return o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===4&&
    MIXED_CATEGORIES.every(c=>Number.isSafeInteger(o[c])&&o[c]>=0&&o[c]<=max)&&
    MIXED_CATEGORIES.reduce((n,c)=>n+o[c],0)===total;
}
function mixedSelectionValid(s,size) {
  return s&&mixedId(s.snapshotId)&&mixedId(s.publicationId)&&Number.isSafeInteger(s.scheduleRevision)&&s.scheduleRevision>=1&&
    mixedDate(s.asOf)&&["continuous","week","fortnight","term","year","all","topic"].includes(s.scope)&&
    ["any","easy","standard","hard"].includes(s.difficulty)&&Number.isSafeInteger(s.requested)&&s.requested>=size&&s.requested<=500&&
    mixedCounts(s.weights,100,100)&&mixedCounts(s.actual,size);
}
function mixedSourceValid(source,asOf){
  return source&&mixedId(source.bankId,100)&&mixedId(source.bankVersion,40)&&mixedDate(source.releaseDate)&&
    source.releaseDate<=asOf&&MIXED_CATEGORIES.includes(source.category);
}
function mixedItemKey(source,questionId){return JSON.stringify([source.bankId,source.bankVersion,questionId]);}
function validateMixedPacket(p){
  const fail=()=>{throw Error("Invalid mixed synthetic packet.");};
  if(p?.session?.kind!=="mixed-bank-practice"||p?.activity?.mode!=="practice"||p.activity.id!=="mixed-bank-practice"||
     p.activity.activityVersion!=="2.0"||p.activity.timerMode!==undefined||p.revision!==undefined||
     !Array.isArray(p.responses)||p.responses.length<1||p.responses.length>500||
     !mixedSelectionValid(p.selection,p.responses.length))fail();
  validateCodeIdentity(p.student);
  if(p.student.className!=="TEST"||!/^000[0-9]{2}$/.test(p.student.studentId))fail();
  const seen=new Set(),actual=Object.fromEntries(MIXED_CATEGORIES.map(c=>[c,0]));
  for(const r of p.responses){
    if(!r||r.questionType!==undefined||!mixedId(r.questionId,100)||!mixedSourceValid(r.source,p.selection.asOf)||
      !["easy","standard","hard"].includes(r.difficulty)||
      (p.selection.difficulty!=="any"&&r.difficulty!==p.selection.difficulty))fail();
    const key=mixedItemKey(r.source,r.questionId);if(seen.has(key))fail();seen.add(key);actual[r.source.category]++;
  }
  if(canonicalJson(actual)!==canonicalJson(p.selection.actual))fail();
}
function validateMixedSnapshot_(snapshot){
  const fail=()=>{throw Error("Invalid mixed synthetic snapshot.");};
  if(!snapshot||snapshot.schema!==1||typeof snapshot.sessionId!=="string"||!/^SB3K-\d{8}-[A-Z0-9]{1,40}$/.test(snapshot.sessionId)||snapshot.group!=="TEST"||!/^000[0-9]{2}$/.test(snapshot.studentCode)||
     !Array.isArray(snapshot.items)||snapshot.items.length<1||snapshot.items.length>500||
     !mixedSelectionValid(snapshot.selection,snapshot.items.length))fail();
  const seen=new Set(),actual=Object.fromEntries(MIXED_CATEGORIES.map(c=>[c,0])),names=new Map();
  for(const q of snapshot.items){
    if(!q||!mixedId(q.questionId,100)||!mixedSourceValid(q.source,snapshot.selection.asOf)||
      typeof q.questionText!=="string"||!q.questionText.trim()||q.questionText.length>10000||
      !Array.isArray(q.options)||q.options.length<2||q.options.length>6||new Set(q.options).size!==q.options.length||
      q.options.some(t=>typeof t!=="string"||!t.trim()||t.length>2000)||!q.options.includes(q.correctAnswer)||
      !Number.isFinite(q.marks)||q.marks<=0||!["easy","standard","hard"].includes(q.difficulty)||
      (snapshot.selection.difficulty!=="any"&&snapshot.selection.difficulty!==q.difficulty)||
      !Array.isArray(q.curriculum)||!q.curriculum.length)fail();
    const key=mixedItemKey(q.source,q.questionId);if(seen.has(key))fail();seen.add(key);actual[q.source.category]++;
    const tags=new Set();
    for(const t of q.curriculum){
      if(!mixedId(t?.id,200)||typeof t.name!=="string"||!t.name.trim()||t.name.length>1000||tags.has(t.id)||
         (names.has(t.id)&&names.get(t.id)!==t.name))fail();
      tags.add(t.id);names.set(t.id,t.name);
    }
  }
  if(canonicalJson(actual)!==canonicalJson(snapshot.selection.actual))fail();
}
function validateMixedSnapshotMatch(p,snapshot){
  validateMixedSnapshot_(snapshot);
  if(p.session.id!==snapshot.sessionId||p.student.studentId!==snapshot.studentCode||p.student.className!==snapshot.group||
     canonicalJson(p.selection)!==canonicalJson(snapshot.selection)||p.responses.length!==snapshot.items.length)
    throw Error("Mixed attempt snapshot mismatch.");
  for(let i=0;i<snapshot.items.length;i++){
    const q=snapshot.items[i],r=p.responses[i];
    if(r.questionId!==q.questionId||canonicalJson(r.source)!==canonicalJson(q.source)||
       r.questionText!==q.questionText||r.correctAnswer!==q.correctAnswer||!q.options.includes(r.selectedAnswer)||
       r.marksAvailable!==q.marks||r.difficulty!==q.difficulty||canonicalJson(r.curriculum)!==canonicalJson(q.curriculum))
      throw Error("Mixed response does not match approved snapshot.");
  }
}
function requireMixedRegistry_(ss){
  const sheet=ss.getSheetByName(MIXED_SNAPSHOT_SHEET);
  if(!sheet||sheet.getLastColumn()!==MIXED_SNAPSHOT_HEADERS.length||
    sheet.getRange(1,1,1,MIXED_SNAPSHOT_HEADERS.length).getValues()[0].some((v,i)=>v!==MIXED_SNAPSHOT_HEADERS[i]))
    throw Error("Mixed snapshot registry unavailable.");
  return sheet;
}
function mixedRegistryRows_(sheet,id){
  return sheet.getRange("A2:A").createTextFinder(id).matchEntireCell(true).matchCase(true).findAll().map(r=>r.getRow());
}
function loadMixedSnapshot_(ss,id){
  const sheet=requireMixedRegistry_(ss),rows=mixedRegistryRows_(sheet,id);
  if(rows.length!==1)throw Error("Unknown or duplicate mixed snapshot.");
  const row=sheet.getRange(rows[0],1,1,MIXED_SNAPSHOT_HEADERS.length).getValues()[0],chunks=row.slice(2);
  if(chunks.some(v=>typeof v!=="string"||(v&&!v.startsWith("~"))))throw Error("Invalid mixed snapshot encoding.");
  const snapshot=JSON.parse(chunks.map(v=>v.slice(1)).join(""));
  if(snapshot.selection?.snapshotId!==id||packetDigest(snapshot)!==row[1])throw Error("Mixed snapshot integrity check failed.");
  return snapshot;
}
// Private editor/test provisioner; never a web route. Synthetic fixtures must be
// generated and reviewed from a trusted release snapshot, not supplied by a student.
function registerSyntheticMixedSnapshot_(snapshot){
  validateMixedSnapshot_(snapshot);
  const config=receiverConfig();
  if(config.environment!=="staging"||!config.queueReady)throw Error("Synthetic staging only.");
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(12000))throw Error("Mixed registry busy.");
  try{
    const ss=SpreadsheetApp.openById(config.targetId);
    if(!ss.getSheetByName(MIXED_SNAPSHOT_SHEET))getOrCreateSheet(ss,MIXED_SNAPSHOT_SHEET,MIXED_SNAPSHOT_HEADERS);
    const sheet=requireMixedRegistry_(ss),id=snapshot.selection.snapshotId,digest=packetDigest(snapshot);
    const rows=mixedRegistryRows_(sheet,id);
    if(rows.length){
      if(rows.length!==1||sheet.getRange(rows[0],2).getValue()!==digest||packetDigest(loadMixedSnapshot_(ss,id))!==digest)
        throw Error("Mixed snapshot conflict.");
    }else{
      sheet.appendRow([id,digest,...encodeQueuePacket(snapshot)]);
      SpreadsheetApp.flush();
    }
    config.properties.setProperty(MIXED_READY,"1");
    return id;
  }finally{lock.releaseLock();}
}
function isMixedPacket(packet) { return packet?.schemaVersion === "2.0"; }
function validatePacket(packet, historical = false) {
  if(isMixedPacket(packet)) {
    validateMixedPacket(packet);
    // Existing marking and aggregate checks, using ordinal placeholders only
    // for the legacy question-ID uniqueness check. Real composite IDs are validated separately.
    return validateLegacyPacket({...packet,responses:packet.responses.map(r=>({...r,questionId:"mixed-"+r.questionNumber}))},false);
  }
  if (packet?.schemaVersion !== undefined && packet.schemaVersion !== "1.1" && packet.schemaVersion !== "1.0") throw Error("Unsupported packet schema.");
  if(packet?.selection!==undefined||packet?.session?.kind==="mixed-bank-practice"||packet?.responses?.some?.(r=>r?.source!==undefined)) throw Error("Mixed metadata requires mixed schema.");
  return validateLegacyPacket(packet,historical);
}
function validateLegacyPacket(packet, historical = false) {
  const fail = message => { throw new Error(message); };
  const text = (value, limit = 1000) =>
    typeof value === "string" && value.trim().length > 0 && value.length <= limit;
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const marks = value => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const percent = (earned, available) => available ? Math.round(100 * earned / available) : 0;
  if (!packet || typeof packet !== "object" || Array.isArray(packet)) fail("Invalid result packet.");
  if (!text(packet.session?.id, 100) || !/^SB3K-\d{8}-[A-Z0-9]{1,40}$/.test(packet.session.id))
    fail("Invalid session ID.");
  if (!text(packet.activity?.id, 200)) fail("Invalid activity ID.");
  const student = packet.student;
  if (!historical) validateCodeIdentity(student);
  if (!student || ![student.studentId, student.name, student.className].every(v => typeof v === "string" && v.length <= 200))
    fail("Invalid student details.");
  if (student.identificationMethod === "studentId" ? !text(student.studentId, 200) :
      student.identificationMethod !== "nameAndClass" || !text(student.name, 200) || !text(student.className, 200))
    fail("Missing student identification.");
  if (packet.activity.mode === "homework" && !/^\d{5}$/.test(student.studentId))
    fail("Invalid homework student ID.");

  const timerLimits={normal:30,turbo:15,insane:5};
  if(packet.activity.timerMode!==undefined&&!Object.prototype.hasOwnProperty.call(timerLimits,packet.activity.timerMode))fail("Invalid timer mode.");
  const timerLimit=packet.activity.timerMode===undefined?0:timerLimits[packet.activity.timerMode];
  const responses = packet.responses;
  const curriculum = packet.curriculumResults;
  if (!Array.isArray(responses) || responses.length < 1 || responses.length > 500 ||
      !Array.isArray(curriculum) || curriculum.length > 500)
    fail("Invalid submission detail rows.");
  validateRowKeys(responses, "questionNumber");
  validateRowKeys(responses, "questionId");
  validateRowKeys(curriculum, "id");

  const calculated = new Map();
  let earned = 0, available = 0, correct = 0;
  for (const [index, row] of responses.entries()) {
    if(timerLimit ? (row.timeLimitSeconds!==timerLimit||typeof row.timedOut!=="boolean"||
      !Number.isSafeInteger(row.responseTimeMs)||row.responseTimeMs<0||row.responseTimeMs>timerLimit*1000||
      (row.timedOut ? row.responseTimeMs!==timerLimit*1000 : row.responseTimeMs>=timerLimit*1000))
      : (row.timeLimitSeconds!==undefined||row.responseTimeMs!==undefined||row.timedOut!==undefined))fail("Invalid response timing.");
    if (row.questionNumber !== index + 1 || !text(row.questionId, 200) ||
        row.sessionId !== packet.session.id || typeof row.isCorrect !== "boolean" ||
        typeof row.selectedAnswer !== "string" || typeof row.correctAnswer !== "string" ||
        (row.questionType !== undefined && !["short_answer","number"].includes(row.questionType)) ||
        row.isCorrect !== responseMatches(row) ||
        !marks(row.marksAvailable) || row.marksAvailable <= 0 ||
        row.marksAwarded !== (row.isCorrect ? row.marksAvailable : 0) ||
        !Array.isArray(row.curriculum))
      fail("Invalid question response.");
    validateRowKeys(row.curriculum, "id");
    earned += row.marksAwarded;
    available += row.marksAvailable;
    correct += Number(row.isCorrect);
    for (const tag of row.curriculum) {
      if (!text(tag.id, 200) || !text(tag.name, 1000)) fail("Invalid curriculum tag.");
      const result = calculated.get(tag.id) || { name: tag.name, earned: 0, available: 0, correct: 0, total: 0 };
      if (result.name !== tag.name) fail("Inconsistent curriculum name.");
      result.earned += row.marksAwarded;
      result.available += row.marksAvailable;
      result.correct += Number(row.isCorrect);
      result.total++;
      calculated.set(tag.id, result);
    }
  }
  const result = packet.result;
  if (!result || !count(result.questionsAttempted) ||
      result.questionsAttempted !== responses.length || result.questionsCorrect !== correct ||
      result.questionsIncorrect !== responses.length - correct ||
      result.score !== earned || result.totalMarks !== available ||
      result.percentage !== percent(earned, available) ||
      result.curriculumOutcomes !== calculated.size || curriculum.length !== calculated.size)
    fail("Result totals do not match responses.");
  for (const row of curriculum) {
    const expected = calculated.get(row.id);
    if (!expected || row.name !== expected.name || row.marksAwarded !== expected.earned ||
        row.marksAvailable !== expected.available || row.correctQuestions !== expected.correct ||
        row.totalQuestions !== expected.total || row.percentage !== percent(expected.earned, expected.available))
      fail("Curriculum totals do not match responses.");
  }
}

function validateRowKeys(rows, field) {
  if (!Array.isArray(rows)) throw new Error("Invalid submission detail rows.");
  const keys = rows.map(row => String(row?.[field] ?? ""));
  if (keys.some(key => !key.trim()) || new Set(keys).size !== keys.length) {
    throw new Error("Missing or duplicate submission detail key.");
  }
}

function safeValue(value) {
  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  return value;
}

function createJsonResponse(data) {
  return ContentService
    .createTextOutput(
      JSON.stringify(data)
    )
    .setMimeType(
      ContentService.MimeType.JSON
    );
}