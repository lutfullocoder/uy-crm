// Google Sheets ulash: ustunlarni moslash va Apps Script matni (komponentlar — pages/settings/SheetsSetup.tsx).

/** Jadval ustuni → CRM maydoni. Tartib saqlanishi uchun ro'yxat; backendga obyekt bo'lib ketadi. */
export type MapRow = { header: string; target: string }

export const BASE_TARGETS: { value: string; label: string }[] = [
  { value: 'phone', label: 'Telefon (majburiy)' },
  { value: 'name', label: 'Ism' },
  { value: 'comment', label: 'Izoh' },
  { value: 'telegram', label: 'Telegram username' },
  { value: 'utm_source', label: 'UTM source' },
  { value: 'utm_medium', label: 'UTM medium' },
  { value: 'utm_campaign', label: 'Kampaniya (UTM campaign)' },
  { value: 'skip', label: "O'tkazib yuborish" },
]

export const DEFAULT_MAP: MapRow[] = [
  { header: 'Telefon', target: 'phone' },
  { header: 'Ism', target: 'name' },
]

export function toRows(map: Record<string, string> | undefined | null): MapRow[] {
  const rows = Object.entries(map ?? {}).map(([header, target]) => ({ header, target }))
  return rows.length ? rows : DEFAULT_MAP
}

export function toMap(rows: MapRow[]): Record<string, string> {
  return Object.fromEntries(rows.filter((r) => r.header.trim() && r.target).map((r) => [r.header.trim(), r.target]))
}

/** Jadvalga qo'yiladigan Apps Script. URL ichida — maxfiy token; skript faqat yangi qatorlarni yuboradi. */
export function appsScript(url: string) {
  return `// Uy CRM: jadvaldagi yangi qatorlarni CRM'ga yuboradi.
// O'rnatish: Kengaytmalar → Apps Script → shu kodni qo'ying → saqlang → crmInstall ni bir marta ishga tushiring.
const CRM_URL = '${url}';
const SHEET_NAME = '';        // bo'sh — birinchi varaq
const SEND_EXISTING = false;  // true — o'rnatishda jadvaldagi eski qatorlar ham yuboriladi

function crmSync() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
    const props = PropertiesService.getDocumentProperties();
    const last = Number(props.getProperty('crm_last_row') || 1);
    const lastRow = sh.getLastRow();
    if (lastRow <= last) return;
    const values = sh.getRange(1, 1, lastRow, sh.getLastColumn()).getDisplayValues();
    const headers = values[0];
    for (let start = last; start < lastRow; start += 100) {
      const end = Math.min(start + 100, lastRow);
      const rows = [];
      for (let n = start; n < end; n++) {
        if (!values[n].some(String)) continue; // bo'sh qator
        const row = {};
        headers.forEach((h, j) => { if (h) row[h] = values[n][j]; });
        rows.push({ external_id: ss.getId() + ':' + sh.getSheetId() + ':' + (n + 1), row: row });
      }
      if (rows.length) {
        const res = UrlFetchApp.fetch(CRM_URL, {
          method: 'post', contentType: 'application/json', payload: JSON.stringify({ rows: rows }), muteHttpExceptions: true,
        });
        if (res.getResponseCode() !== 200) throw new Error('CRM javobi ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
      }
      props.setProperty('crm_last_row', String(end));
    }
  } finally {
    lock.releaseLock();
  }
}

function crmInstall() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'crmSync') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('crmSync').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('crmSync').forSpreadsheet(SpreadsheetApp.getActive()).onFormSubmit().create();
  const props = PropertiesService.getDocumentProperties();
  if (!SEND_EXISTING && !props.getProperty('crm_last_row')) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = SHEET_NAME ? ss.getSheetByName(SHEET_NAME) : ss.getSheets()[0];
    props.setProperty('crm_last_row', String(Math.max(sh.getLastRow(), 1)));
  }
  crmSync();
}
`
}

