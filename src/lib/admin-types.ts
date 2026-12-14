import { DetailedEvent } from "@/data/all-events";

export type RsvpFieldType =
  | "text"
  | "email"
  | "tel"
  | "number"
  | "select"
  | "textarea"
  | "checkbox";

export interface RsvpField {
  id: string;
  label: string;
  type: RsvpFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[]; // Used when type === "select"
}

export interface RelayQuizQuestion {
  id: string;
  topic: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
}

export interface RelayRoundConfig {
  title: string;
  brief: string;
  hint?: string;
  durationMinutes?: number;
}

export interface RelayConfig {
  durationMinutes: number;
  round1: RelayRoundConfig;
  round2: RelayRoundConfig;
  round3: RelayRoundConfig;
  round4: RelayRoundConfig & {
    passScore: number;
    lockSeconds: number;
    questions: RelayQuizQuestion[];
  };
}

export const EVENT_SCHEDULE_FIELDS = [
  "registrationStartAt",
  "registrationEndAt",
  "phase1EndAt",
  "phase2EndAt",
  "competitionStartAt",
] as const;

export type EventScheduleField = (typeof EVENT_SCHEDULE_FIELDS)[number];

export interface AdminEvent extends DetailedEvent {
  registrationPaused?: boolean;
  thumbnailUrl?: string;
  thumbnailPosition?: string; // e.g. "50% 50%" or "50% 20%"
  thumbnailFit?: "cover" | "contain";
  rsvpEnabled?: boolean;
  rsvpFields?: RsvpField[];
  displayCap?: number;
  hardCap?: number;
  isRunDev?: boolean;
  rsvpPhase?: "registration" | "rsvp_open";
  relayConfig?: RelayConfig;
  sheetUrl?: string;
  createdBy?: string;
  createdAt?: string;
  isCustom?: boolean;
  deleteLocked?: boolean;
}

export interface RsvpSubmission {
  ticketId: string;
  eventId: string;
  eventTitle: string;
  name: string;
  email: string;
  responses: Record<string, string | boolean>;
  attended: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
  submittedAt: string;
  isTest?: boolean;
}

export interface AdminConfig {
  appsScriptUrl: string;
  googleSheetUrl: string;
}

export interface AdminStoreData {
  events: AdminEvent[];
  rsvps: RsvpSubmission[];
  config: AdminConfig;
}

export const DEFAULT_RSVP_FIELDS: RsvpField[] = [
  {
    id: "full_name",
    label: "Full Name",
    type: "text",
    required: true,
    placeholder: "e.g. Sayim Mullick",
  },
  {
    id: "email",
    label: "Email Address",
    type: "email",
    required: true,
    placeholder: "e.g. sayimmullick@gmail.com",
  },
  {
    id: "phone",
    label: "WhatsApp / Phone Number",
    type: "tel",
    required: true,
    placeholder: "e.g. 83919XXXXX",
  },
  {
    id: "department",
    label: "Department",
    type: "select",
    required: true,
    options: ["CSE", "IT", "ECE", "EE", "MCA", "BCA", "Other"],
  },
  {
    id: "year",
    label: "Academic Year",
    type: "select",
    required: true,
    options: ["1st Year", "2nd Year", "3rd Year", "4th Year", "Passout"],
  },
];

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `
// GDG on Campus BPPIMT — Google Sheets Sync Script (v3)
// Flat columns for RSVPs (readable/filterable) + Responses JSON kept at the END as backup.
// Paste into Extensions > Apps Script (replace everything)
// Deploy > Manage deployments > pencil (edit) > Version: "New version" > Deploy
// Execute as: Me   |   Who has access: Anyone

var SCRIPT_VERSION = "v3-2026-12-15";

// Flat, human-readable layout. Keep this order — headers are the contract.
var RSVP_HEADERS = [
  "Ticket ID",
  "Event ID",
  "Event Title",
  "Name",
  "Email",
  "Phone",
  "Department",
  "Year",
  "Roll No",
  "Team Name",
  "Team Lead",
  "Laptop Bringer",
  "Attended",
  "Checked In At",
  "Checked In By",
  "Submitted At",
  "Is Test",
  "Responses JSON"
];

var EVENT_HEADERS = [
  "Event ID", "Title", "Date", "Time", "Location", "Status", "Tag", "Updated At", "Event JSON"
];

/** Build one flat sheet row from an RSVP object. */
function rsvpToRow(r) {
  var resp = r.responses || {};
  var pick = function (v) {
    if (v === true) return "Yes";
    if (v === false) return "No";
    return v === undefined || v === null ? "" : String(v);
  };
  return [
    r.ticketId || "",
    r.eventId || "",
    r.eventTitle || "",
    r.name || "",
    r.email || "",
    pick(resp.phone),
    pick(resp.department),
    pick(resp.year),
    pick(resp.roll_no),
    pick(resp.team_name),
    pick(resp.team_lead),
    pick(resp.laptop_bringer),
    r.attended ? "YES" : "NO",
    r.checkedInAt || "",
    r.checkedInBy || "",
    r.submittedAt || "",
    r.isTest ? "TEST" : "LIVE",
    JSON.stringify(resp)
  ];
}

/** Build an RSVP object back from a flat sheet row (for getRsvps). */
function rowToRsvp(row, idx) {
  var col = function (name) {
    var i = idx[name];
    return i === undefined ? "" : row[i];
  };
  var resp = {};
  try {
    var raw = col("Responses JSON");
    resp = raw ? JSON.parse(String(raw)) : {};
  } catch (e) {
    resp = {};
  }
  // Flat columns win over the JSON backup so edits made in the sheet are respected.
  var setIf = function (key, headerName) {
    var v = col(headerName);
    if (v !== "" && v !== undefined && v !== null) resp[key] = String(v);
  };
  setIf("phone", "Phone");
  setIf("department", "Department");
  setIf("year", "Year");
  setIf("roll_no", "Roll No");
  setIf("team_name", "Team Name");
  setIf("team_lead", "Team Lead");
  setIf("laptop_bringer", "Laptop Bringer");

  return {
    ticketId: String(col("Ticket ID")),
    eventId: String(col("Event ID")),
    eventTitle: String(col("Event Title")),
    name: String(col("Name")),
    email: String(col("Email")),
    responses: resp,
    attended: String(col("Attended")).toUpperCase() === "YES",
    checkedInAt: col("Checked In At") ? String(col("Checked In At")) : undefined,
    checkedInBy: col("Checked In By") ? String(col("Checked In By")) : undefined,
    submittedAt: String(col("Submitted At")),
    isTest: String(col("Is Test")).toUpperCase() === "TEST"
  };
}

/** Map header name -> column index for the given sheet. */
function headerIndex(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return {};
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idx = {};
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i]).trim();
    if (h) idx[h] = i;
  }
  return idx;
}

/** Make sure the RSVPs sheet exists with the exact v3 headers. */
function ensureRsvpSheet(ss, forceHeaders) {
  var sheet = ss.getSheetByName("RSVPs");
  if (!sheet) {
    sheet = ss.insertSheet("RSVPs");
    sheet.getRange(1, 1, 1, RSVP_HEADERS.length).setValues([RSVP_HEADERS]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (forceHeaders) {
    sheet.getRange(1, 1, 1, RSVP_HEADERS.length).setValues([RSVP_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = data.action || "addRsvp";

    // ---------- ADD ONE RSVP ----------
    if (action === "addRsvp") {
      var sheet = ensureRsvpSheet(ss, false);
      sheet.appendRow(rsvpToRow(data.rsvp || {}));
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION });
    }

    // ---------- ADD MANY RSVPS (GForm / bulk import) ----------
    if (action === "addRsvpsBulk") {
      var rows = data.rsvps;
      if (!rows || !rows.length) {
        return jsonOut({ success: false, error: "rsvps array is empty", version: SCRIPT_VERSION });
      }
      var sheet2 = ensureRsvpSheet(ss, true);
      if (data.replaceAll === true) {
        var last = sheet2.getLastRow();
        if (last > 1) sheet2.deleteRows(2, last - 1);
      }
      var values = rows.map(rsvpToRow);
      sheet2.getRange(sheet2.getLastRow() + 1, 1, values.length, RSVP_HEADERS.length)
            .setValues(values);
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION, added: values.length });
    }

    // ---------- REWRITE EXISTING ROWS INTO THE FLAT LAYOUT ----------
    if (action === "rewriteRsvps") {
      var src = ss.getSheetByName("RSVPs");
      if (!src) return jsonOut({ success: true, version: SCRIPT_VERSION, rewritten: 0 });

      var idx = headerIndex(src);
      var lastRow = src.getLastRow();
      var records = [];
      if (lastRow > 1) {
        var dataRows = src.getRange(2, 1, lastRow - 1, src.getLastColumn()).getValues();
        for (var i = 0; i < dataRows.length; i++) {
          var r = dataRows[i];
          var isEmpty = true;
          for (var j = 0; j < r.length; j++) {
            if (String(r[j]).trim() !== "") { isEmpty = false; break; }
          }
          if (isEmpty) continue;
          records.push(rowToRsvp(r, idx));
        }
      }

      // Rebuild the sheet from scratch in the new layout — zero data loss
      // (every field either lands in its own column or stays in Responses JSON).
      var rebuilt = ss.insertSheet("RSVPs_v3_" + new Date().getTime());
      rebuilt.getRange(1, 1, 1, RSVP_HEADERS.length).setValues([RSVP_HEADERS]);
      rebuilt.setFrozenRows(1);
      if (records.length) {
        rebuilt.getRange(2, 1, records.length, RSVP_HEADERS.length)
               .setValues(records.map(rsvpToRow));
      }
      var oldName = src.getName();
      src.setName(oldName + "_old_" + new Date().getTime());
      rebuilt.setName("RSVPs");
      SpreadsheetApp.flush();
      return jsonOut({
        success: true,
        version: SCRIPT_VERSION,
        rewritten: records.length,
        backupSheet: oldName + "_old"
      });
    }

    // ---------- MARK ATTENDANCE (header-name based, order-proof) ----------
    if (action === "markAttendance") {
      var atSheet = ss.getSheetByName("RSVPs");
      if (!atSheet) return jsonOut({ success: false, error: "RSVPs sheet not found", version: SCRIPT_VERSION });
      var atIdx = headerIndex(atSheet);
      var atRows = atSheet.getDataRange().getValues();
      for (var a = 1; a < atRows.length; a++) {
        if (String(atRows[a][atIdx["Ticket ID"]]).trim() === String(data.ticketId).trim()) {
          atSheet.getRange(a + 1, atIdx["Attended"] + 1).setValue("YES");
          atSheet.getRange(a + 1, atIdx["Checked In At"] + 1)
                  .setValue(data.checkedInAt || new Date().toISOString());
          atSheet.getRange(a + 1, atIdx["Checked In By"] + 1)
                  .setValue(data.checkedInBy || "Admin");
          SpreadsheetApp.flush();
          return jsonOut({ success: true, version: SCRIPT_VERSION });
        }
      }
      return jsonOut({ success: false, error: "Ticket not found", version: SCRIPT_VERSION });
    }

    // ---------- DELETE ONE RSVP ----------
    if (action === "deleteRsvp") {
      var delSheet = ss.getSheetByName("RSVPs");
      if (!delSheet) return jsonOut({ success: true, version: SCRIPT_VERSION });
      var delIdx = headerIndex(delSheet);
      var delRows = delSheet.getDataRange().getValues();
      for (var d = delRows.length - 1; d >= 1; d--) {
        if (String(delRows[d][delIdx["Ticket ID"]]).trim() === String(data.ticketId).trim()) {
          delSheet.deleteRow(d + 1);
        }
      }
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION });
    }

    // ---------- CLEAR ALL RSVPS (keep header) ----------
    if (action === "clearRsvps") {
      var cSheet = ss.getSheetByName("RSVPs");
      if (!cSheet) return jsonOut({ success: true, version: SCRIPT_VERSION, removed: 0 });
      var cLast = cSheet.getLastRow();
      var removed = cLast > 1 ? cLast - 1 : 0;
      if (removed > 0) cSheet.deleteRows(2, removed);
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION, removed: removed });
    }

    // ---------- SAVE EVENT ----------
    if (action === "saveEvent") {
      var evSheet = getOrCreateSheet(ss, "Events", EVENT_HEADERS);
      var ev = data.event;
      var evJson = JSON.stringify(ev);
      var evRows = evSheet.getDataRange().getValues();
      var foundIdx = -1;
      for (var k = 1; k < evRows.length; k++) {
        if (String(evRows[k][0]).trim() === String(ev.id).trim()) {
          foundIdx = k + 1;
          break;
        }
      }
      var rowValues = [
        ev.id, ev.title, ev.displayDate, ev.time || "", ev.location,
        ev.status, ev.tag || "", new Date().toISOString(), evJson
      ];
      if (foundIdx > 0) {
        evSheet.getRange(foundIdx, 1, 1, rowValues.length).setValues([rowValues]);
      } else {
        evSheet.appendRow(rowValues);
      }
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION });
    }

    // ---------- DELETE EVENT ----------
    if (action === "deleteEvent") {
      var delEvSheet = ss.getSheetByName("Events");
      if (!delEvSheet) return jsonOut({ success: true, version: SCRIPT_VERSION });
      var delEvRows = delEvSheet.getDataRange().getValues();
      for (var m = delEvRows.length - 1; m >= 1; m--) {
        if (String(delEvRows[m][0]).trim() === String(data.eventId).trim()) {
          delEvSheet.deleteRow(m + 1);
        }
      }
      SpreadsheetApp.flush();
      return jsonOut({ success: true, version: SCRIPT_VERSION });
    }

    return jsonOut({ success: false, error: "Unknown action: " + action, version: SCRIPT_VERSION });
  } catch (err) {
    return jsonOut({ success: false, error: String(err), version: SCRIPT_VERSION });
  }
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "";
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // ---------- VERSION / HEALTH ----------
    if (action === "version" || action === "ping") {
      var vSheet = ss.getSheetByName("RSVPs");
      return jsonOut({
        success: true,
        version: SCRIPT_VERSION,
        rsvpCount: vSheet ? Math.max(0, vSheet.getLastRow() - 1) : 0,
        columns: vSheet ? vSheet.getLastColumn() : 0,
        spreadsheetName: ss.getName()
      });
    }

    // ---------- GET EVENTS ----------
    if (action === "getEvents") {
      var evSheet = ss.getSheetByName("Events");
      if (!evSheet) return jsonOut({ success: true, events: [], version: SCRIPT_VERSION });
      var rows = evSheet.getDataRange().getValues();
      var events = [];
      for (var i = 1; i < rows.length; i++) {
        var rawJson = rows[i][8];
        if (rawJson) {
          try { events.push(JSON.parse(String(rawJson))); } catch (pe) {}
        }
      }
      return jsonOut({ success: true, events: events, version: SCRIPT_VERSION });
    }

    // ---------- GET RSVPS ----------
    if (action === "getRsvps") {
      var rsvpSheet = ss.getSheetByName("RSVPs");
      if (!rsvpSheet) return jsonOut({ success: true, rsvps: [], version: SCRIPT_VERSION });
      var idx = headerIndex(rsvpSheet);
      var rRows = rsvpSheet.getDataRange().getValues();
      var list = [];
      for (var j = 1; j < rRows.length; j++) {
        var r = rRows[j];
        if (!r[idx["Ticket ID"]]) continue;
        list.push(rowToRsvp(r, idx));
      }
      return jsonOut({ success: true, rsvps: list, version: SCRIPT_VERSION });
    }

    return jsonOut({ ok: true, service: "GDG BPPIMT Sheet Sync", version: SCRIPT_VERSION });
  } catch (err) {
    return jsonOut({ success: false, error: String(err), version: SCRIPT_VERSION });
  }
}

function getOrCreateSheet(ss, name, headers) {
  var s = ss.getSheetByName(name);
  if (!s) {
    s = ss.insertSheet(name);
    s.appendRow(headers);
    s.setFrozenRows(1);
  }
  return s;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
