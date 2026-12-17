// Run setup once from the Apps Script editor opened from your Google Sheet.
const HEADERS = ['Submitted (UTC)', 'Name', 'Mobile', 'Email', 'Inquiry type', 'Message'];
const TYPES = ['Project inquiry', 'Collaboration', 'General question', 'Other'];

function setup() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('Open Apps Script from your Google Sheet first.');
  let sheet = spreadsheet.getSheetByName('Inquiries');
  if (!sheet) sheet = spreadsheet.insertSheet('Inquiries');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const existing = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (existing.some((value, index) => value !== HEADERS[index])) {
      throw new Error('The Inquiries sheet has different headings. Rename it before running setup.');
    }
  }
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', spreadsheet.getId());
}

function reply(ok, message) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok, message: message}))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeCell(value) {
  // Prevent visitor text from being interpreted as a spreadsheet formula.
  return /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
}

function doPost(e) {
  let lock;
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 16000) return reply(false, 'Invalid inquiry.');
    const data = JSON.parse(raw);
    const limits = {name: 100, phone: 30, email: 254, type: 40, message: 3000};
    const fields = {};
    for (const key in limits) {
      if (typeof data[key] !== 'string' || !data[key].trim() || data[key].length > limits[key]) {
        return reply(false, 'Please complete all inquiry fields.');
      }
      fields[key] = data[key].trim();
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(fields[key])) return reply(false, 'Invalid characters.');
    }
    const digits = fields.phone.replace(/\D/g, '');
    if (!/^\+?[\d\s().-]+$/.test(fields.phone) || digits.length < 7 || digits.length > 15 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) || !TYPES.includes(fields.type)) {
      return reply(false, 'Please check your contact details and inquiry type.');
    }
    lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return reply(false, 'The service is busy. Please try again later.');
    const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (!id) return reply(false, 'The inquiry service is not configured.');
    const sheet = SpreadsheetApp.openById(id).getSheetByName('Inquiries');
    if (!sheet) return reply(false, 'The inquiry sheet is unavailable.');
    // A basic shared limit reduces accidental bursts. It is not bot protection.
    const cache = CacheService.getScriptCache();
    const minute = Math.floor(Date.now() / 60000);
    const key = 'inquiries-' + minute;
    const count = Number(cache.get(key) || 0);
    if (count >= 60) return reply(false, 'The service is busy. Please try again later.');
    const row = sheet.getLastRow() + 1;
    const values = [new Date().toISOString(), fields.name, fields.phone, fields.email, fields.type, fields.message];
    sheet.getRange(row, 1, 1, values.length).setNumberFormat('@').setValues([values.map(safeCell)]);
    SpreadsheetApp.flush();
    try { cache.put(key, String(count + 1), 120); } catch (ignored) { /* Row is already saved. */ }
    return reply(true, 'Your inquiry has been saved. Thank you!');
  } catch (error) {
    return reply(false, 'Could not save the inquiry. Please try again later.');
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}
