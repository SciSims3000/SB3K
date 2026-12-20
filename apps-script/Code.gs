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
  "Questions Shown"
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
  "Question Difficulty"
];

function doGet() {
  return createJsonResponse({
    success: true,
    service: "SB3K Results Receiver",
    version: "0.3.11",
    environment: PropertiesService.getScriptProperties().getProperty("SB3K_ENVIRONMENT") || "unconfigured",
    configured: Boolean(PropertiesService.getScriptProperties().getProperty("SB3K_SPREADSHEET_ID")),
    submissionProtocol: 1,
    message: "The SB3K results receiver is running.",
    timestamp: new Date().toISOString()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  let acquired = false;

  try {
    lock.waitLock(10000);
    acquired = true;

    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("No submission data was received.");
    }

    if (e.postData.contents.length > 1000000) throw new Error("Result packet too large.");
    const packet = JSON.parse(e.postData.contents);

    validatePacket(packet);

    const properties = PropertiesService.getScriptProperties();
    const targetId = properties.getProperty("SB3K_SPREADSHEET_ID");
    const environment = properties.getProperty("SB3K_ENVIRONMENT");
    if (!targetId || !["staging", "production"].includes(environment)) {
      throw new Error("Receiver target is not configured.");
    }
    if (environment === "staging") {
      const student = packet.student;
      const syntheticName = /^Synthetic(?:\b|$)/i.test(student.name);
      const syntheticId = student.studentId === "00000" && !student.name;
      if (student.className !== "TEST" || (!syntheticName && !syntheticId)) {
        throw new Error("Staging accepts synthetic TEST identities only.");
      }
    }
    // A deployed web app has no active spreadsheet. Open the configured ID
    // rather than accepting any sheet ID supplied by the submitting client.
    const spreadsheet = SpreadsheetApp.openById(targetId);
    const receivedTimestamp = new Date();

    const submissionsSheet = getOrCreateSheet(
      spreadsheet,
      SUBMISSIONS_SHEET,
      SUBMISSION_HEADERS
    );

    const curriculumSheet = getOrCreateSheet(
      spreadsheet,
      CURRICULUM_SHEET,
      CURRICULUM_HEADERS
    );

    const responsesSheet = getOrCreateSheet(
      spreadsheet,
      RESPONSES_SHEET,
      RESPONSE_HEADERS
    );

    const sessionId = packet.session.id;

    // Reserve the session before writing any report rows. A retry must carry
    // the same payload, even if a previous attempt stopped halfway through.
    const receiptsSheet = getOrCreateSheet(spreadsheet, RECEIPTS_SHEET, RECEIPT_HEADERS);
    reserveSession(receiptsSheet, packet);
    SpreadsheetApp.flush();

    // Resume missing detail rows even for a legacy submission whose summary
    // was written before an interrupted request.
    appendCurriculumRows(curriculumSheet, packet, receivedTimestamp);
    appendResponseRows(responsesSheet, packet, receivedTimestamp);
    SpreadsheetApp.flush();

    if (findSessionRows(submissionsSheet, sessionId).length === 0) {
      appendSubmissionRow(submissionsSheet, packet, receivedTimestamp);
    }

    SpreadsheetApp.flush();

    return createJsonResponse({
      success: true,
      saved: true,
      sessionId: packet.session.id,
      message: "SB3K results saved successfully."
    });
  } catch (error) {
    console.error("SB3K submission rejected or interrupted.");

    return createJsonResponse({
      success: false,
      message: "The submission could not be saved. Verify the result and retry."
    });
  } finally {
    try {
      if (acquired) lock.releaseLock();
    } catch (error) {
      console.warn(
        "The script lock could not be released.",
        error
      );
    }
  }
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
    sheet.getRange(1, start, 1, missing.length).setValues([missing]);
  }
  sheet.getRange(1, 1, 1, sheet.getLastColumn()).setFontWeight("bold");
  sheet.setFrozenRows(1);
}

function reserveSession(sheet, packet) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, canonicalJson(packet), Utilities.Charset.UTF_8)
    .map(byte => (byte & 255).toString(16).padStart(2, "0")).join("");
  const existing = findSessionRows(sheet, packet.session.id, "Packet Digest");
  if (existing.length) {
    if (existing.length !== 1 || existing[0] !== digest)
      throw new Error("Session payload conflict.");
    return;
  }
  appendMappedRow(sheet, { "Session ID": packet.session.id, "Packet Digest": digest });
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

function appendSubmissionRow(
  sheet,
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

    "Submitted Successfully":
      "Yes"
  };

  appendMappedRow(
    sheet,
    rowData
  );
}

function appendCurriculumRows(
  sheet,
  packet,
  receivedTimestamp
) {
  const curriculumResults =
    Array.isArray(packet.curriculumResults)
      ? packet.curriculumResults
      : [];

  const savedKeys = new Set(findSessionRows(sheet, packet.session.id, "Curriculum ID"));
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

    rows.push(rowData);
  });
  appendMappedRows(sheet, rows);
}

function appendResponseRows(
  sheet,
  packet,
  receivedTimestamp
) {
  const responses =
    Array.isArray(packet.responses)
      ? packet.responses
      : [];

  const savedKeys = new Set(findSessionRows(sheet, packet.session.id, "Question Number"));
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

      "Curriculum Names":
        curriculumNames
    };

    rows.push(rowData);
  });
  appendMappedRows(sheet, rows);
}

function appendMappedRow(sheet, rowData) {
  appendMappedRows(sheet, [rowData]);
}

function appendMappedRows(sheet, records) {
  if (records.length === 0) return;

  const width = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, width).getValues()[0].map(value => String(value).trim());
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
  const textHeaders = new Set(["Student ID", "Student Name", "Class", "Selected Answer", "Correct Answer"]);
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

function validatePacket(packet) {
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
  if (!student || ![student.studentId, student.name, student.className].every(v => typeof v === "string" && v.length <= 200))
    fail("Invalid student details.");
  if (student.identificationMethod === "studentId" ? !text(student.studentId, 200) :
      student.identificationMethod !== "nameAndClass" || !text(student.name, 200) || !text(student.className, 200))
    fail("Missing student identification.");
  if (packet.activity.mode === "homework" && !/^\d{5}$/.test(student.studentId))
    fail("Invalid homework student ID.");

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
    if (row.questionNumber !== index + 1 || !text(row.questionId, 200) ||
        row.sessionId !== packet.session.id || typeof row.isCorrect !== "boolean" ||
        typeof row.selectedAnswer !== "string" || typeof row.correctAnswer !== "string" ||
        row.isCorrect !== (row.selectedAnswer === row.correctAnswer) ||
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