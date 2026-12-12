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

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// GDG on Campus BPPIMT — Google Sheets Sync Script
// Paste this into Extensions > Apps Script in your Google Sheet
// Deploy as Web App -> Execute as: Me -> Who has access: Anyone

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = data.action || "addRsvp";

    if (action === "addRsvp") {
      var sheet = getOrCreateSheet(ss, "RSVPs", [
        "Ticket ID", "Event ID", "Event Title", "Name", "Email",
        "Responses JSON", "Attended", "Checked In At", "Checked In By", "Submitted At", "Is Test"
      ]);
      var r = data.rsvp;
      sheet.appendRow([
        r.ticketId, r.eventId, r.eventTitle, r.name, r.email,
        JSON.stringify(r.responses || {}), r.attended ? "YES" : "NO",
        r.checkedInAt || "", r.checkedInBy || "", r.submittedAt, r.isTest ? "TEST" : "LIVE"
      ]);
      return jsonOut({ success: true });
    }

    if (action === "markAttendance") {
      var rsvpSheet = ss.getSheetByName("RSVPs");
      if (!rsvpSheet) return jsonOut({ success: false, error: "RSVPs sheet not found" });
      var rows = rsvpSheet.getDataRange().getValues();
      for (var i = 1; i < rows.length; i++) {
        if (String(rows[i][0]).trim() === String(data.ticketId).trim()) {
          rsvpSheet.getRange(i + 1, 7).setValue("YES");
          rsvpSheet.getRange(i + 1, 8).setValue(data.checkedInAt || new Date().toISOString());
          rsvpSheet.getRange(i + 1, 9).setValue(data.checkedInBy || "Admin");
          return jsonOut({ success: true });
        }
      }
      return jsonOut({ success: false, error: "Ticket not found" });
    }

    if (action === "deleteRsvp") {
      var delSheet = ss.getSheetByName("RSVPs");
      if (!delSheet) return jsonOut({ success: true });
      var delRows = delSheet.getDataRange().getValues();
      for (var j = delRows.length - 1; j >= 1; j--) {
        if (String(delRows[j][0]).trim() === String(data.ticketId).trim()) {
          delSheet.deleteRow(j + 1);
        }
      }
      return jsonOut({ success: true });
    }

    if (action === "saveEvent") {
      var evSheet = getOrCreateSheet(ss, "Events", [
        "Event ID", "Title", "Date", "Time", "Location", "Status", "Tag", "Updated At", "Event JSON"
      ]);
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
      return jsonOut({ success: true });
    }

    if (action === "deleteEvent") {
      var delEvSheet = ss.getSheetByName("Events");
      if (!delEvSheet) return jsonOut({ success: true });
      var delEvRows = delEvSheet.getDataRange().getValues();
      for (var m = delEvRows.length - 1; m >= 1; m--) {
        if (String(delEvRows[m][0]).trim() === String(data.eventId).trim()) {
          delEvSheet.deleteRow(m + 1);
        }
      }
      return jsonOut({ success: true });
    }

    return jsonOut({ success: true });
  } catch (err) {
    return jsonOut({ success: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : "";
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === "getEvents") {
      var evSheet = ss.getSheetByName("Events");
      if (!evSheet) return jsonOut({ success: true, events: [] });
      var rows = evSheet.getDataRange().getValues();
      var events = [];
      for (var i = 1; i < rows.length; i++) {
        var rawJson = rows[i][8];
        if (rawJson) {
          try {
            events.push(JSON.parse(String(rawJson)));
          } catch (parseErr) {}
        }
      }
      return jsonOut({ success: true, events: events });
    }

    if (action === "getRsvps") {
      var rsvpSheet = ss.getSheetByName("RSVPs");
      if (!rsvpSheet) return jsonOut({ success: true, rsvps: [] });
      var rRows = rsvpSheet.getDataRange().getValues();
      var rsvps = [];
      for (var j = 1; j < rRows.length; j++) {
        var r = rRows[j];
        if (!r[0]) continue;
        var parsedResp = {};
        try { parsedResp = JSON.parse(String(r[5] || "{}")); } catch (e2) {}
        rsvps.push({
          ticketId: String(r[0]),
          eventId: String(r[1]),
          eventTitle: String(r[2]),
          name: String(r[3]),
          email: String(r[4]),
          responses: parsedResp,
          attended: String(r[6]).toUpperCase() === "YES",
          checkedInAt: r[7] ? String(r[7]) : undefined,
          checkedInBy: r[8] ? String(r[8]) : undefined,
          submittedAt: String(r[9] || ""),
          isTest: String(r[10]).toUpperCase() === "TEST"
        });
      }
      return jsonOut({ success: true, rsvps: rsvps });
    }

    return jsonOut({ ok: true, service: "GDG BPPIMT Sheet Sync" });
  } catch (err) {
    return jsonOut({ success: false, error: String(err) });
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
}`;
