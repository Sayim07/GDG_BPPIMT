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

export interface AdminEvent extends DetailedEvent {
  thumbnailUrl?: string;
  thumbnailPosition?: string; // e.g. "50% 50%" or "50% 20%"
  thumbnailFit?: "cover" | "contain";
  rsvpEnabled?: boolean;
  rsvpFields?: RsvpField[];
  sheetUrl?: string;
  createdBy?: string;
  createdAt?: string;
  isCustom?: boolean;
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
    placeholder: "e.g. Soumya Kanrar",
  },
  {
    id: "email",
    label: "Email Address",
    type: "email",
    required: true,
    placeholder: "e.g. name@gmail.com",
  },
  {
    id: "phone",
    label: "WhatsApp / Phone Number",
    type: "tel",
    required: true,
    placeholder: "e.g. 9876543210",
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
        "Event ID", "Title", "Date", "Time", "Location", "Status", "Tag", "Updated At"
      ]);
      var ev = data.event;
      evSheet.appendRow([
        ev.id, ev.title, ev.displayDate, ev.time || "", ev.location,
        ev.status, ev.tag || "", new Date().toISOString()
      ]);
      return jsonOut({ success: true });
    }

    return jsonOut({ success: true });
  } catch (err) {
    return jsonOut({ success: false, error: String(err) });
  }
}

function doGet() {
  return jsonOut({ ok: true, service: "GDG BPPIMT Sheet Sync" });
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
