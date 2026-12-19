/* =================================================================
   SPIP Hack 2027: team codes, auto emails and the status lookup
   -----------------------------------------------------------------
   Lives inside the "SPIP Hack 2027 Pre-Hack Idea Submission Form
   (Responses)" Google Sheet (Extensions > Apps Script).
   Install it while signed in as hackathon@spip.in.th: every email
   is sent from the account that installs it.

   What it does
   1. Form submit: gives the team a 6-character code, writes it in
      "Team ID" on the Pre-Hack Registration tab and emails it to
      the team leader right away.
   2. Finance ticks "Paid" on the Payment tab. The script stamps
      "Verified At" (and "Checked By" if empty).
   3. Every morning at about 8 AM (Bangkok) it emails:
      - "payment confirmed" to teams with Paid ticked and an empty
        "Paid Email Sent", then writes the send time there;
      - the selection result to teams whose "Selection" is set and
        whose "Result Email Sent" is empty, once results are
        released (or straight away for the test teams).
      A team that has not paid never gets an email about payment.
   4. The website's Check status page asks this script (as a web
      app) for a team's status with the team code + the team
      leader's last name. It answers only "paid" and "selection".

   See README.md in this folder for the step-by-step setup.
   ================================================================= */

/* ▼▼▼ ★ SETTINGS: EDIT HERE ▼▼▼ */
const CONFIG = {
  REG_SHEET: "Pre-Hack Registration",
  PAY_SHEET: "Payment",
  SETTINGS_SHEET: "Settings",

  // Code style: "number" = 2-digit team number + 4 random hex (07B4E9 = 7th team),
  // "year" = "27" + 4 random hex, "random" = 6 random hex characters.
  CODE_STYLE: "random",

  SENDER_NAME: "SPIP Hack 2027",
  REPLY_TO: "hackathon@spip.in.th",
  STATUS_URL: "https://hackathon.spip.in.th/status.html",
  INSTAGRAM: "@spip.hack",

  // Wrong code / last-name tries allowed per team code in 10 minutes.
  MAX_TRIES: 8,
};

// Payment tab columns (1 = A). Must match the header row.
const PAY = {
  ID: 1, TEAM: 2, LEADER: 3, EMAIL: 4,
  PAID: 8, CHECKED_BY: 9, VERIFIED_AT: 10, PAID_SENT: 11, NOTES: 12,
  SELECTION: 13, RESULT_SENT: 14,
};
const SELECTED = "Selected";
const NOT_SELECTED = "Not selected";

/* =================================================================
   MENU AND ONE-TIME SETUP
   ================================================================= */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("SPIP Hack")
    .addItem("1. Run setup (once)", "setup")
    .addItem("Send due emails now", "sendDailyEmails")
    .addItem("Give codes to rows without one", "fillMissingCodes")
    .addItem("Resend team code for selected row", "resendCodeForActiveRow")
    .addToUi();
}

/** Adds the Selection columns, the Settings tab and the three triggers. Safe to run again. */
function setup() {
  const ss = SpreadsheetApp.getActive();

  // Payment tab: Selection (dropdown) and Result Email Sent.
  const pay = ss.getSheetByName(CONFIG.PAY_SHEET);
  if (!pay) throw new Error('No "' + CONFIG.PAY_SHEET + '" tab found.');
  pay.getRange(1, PAY.SELECTION, 1, 2).setValues([["Selection", "Result Email Sent"]]).setFontWeight("bold");
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList([SELECTED, NOT_SELECTED], true).setAllowInvalid(false).build();
  pay.getRange(2, PAY.SELECTION, pay.getMaxRows() - 1, 1).setDataValidation(rule);

  // Settings tab.
  let set = ss.getSheetByName(CONFIG.SETTINGS_SHEET);
  if (!set) {
    set = ss.insertSheet(CONFIG.SETTINGS_SHEET);
    set.getRange("A1:C3").setValues([
      ["Setting", "Value", "What it does"],
      ["Results released", false, "Tick when every team should see its selection result (page and email). Until then only the test teams below see theirs."],
      ["Test team IDs", "", "Team codes, separated by commas, that see their selection result straight away (for testing)."],
    ]);
    set.getRange("A1:C1").setFontWeight("bold");
    set.getRange("B2").insertCheckboxes();
    set.setColumnWidth(1, 160); set.setColumnWidth(2, 220); set.setColumnWidth(3, 560);
  }

  // Triggers (removes old copies first so nothing runs twice).
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("onFormSubmitTrigger").forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger("onEditTrigger").forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger("sendDailyEmails").timeBased().everyDays(1).atHour(8).create();

  SpreadsheetApp.getActive().toast("Setup done: Selection columns, Settings tab and triggers are ready.", "SPIP Hack", 8);
}

/* =================================================================
   1. FORM SUBMIT: TEAM CODE + EMAIL
   ================================================================= */
function onFormSubmitTrigger(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.REG_SHEET) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const code = giveCode_(sheet, e.range.getRow());
    if (code) sendCodeEmail_(sheet, e.range.getRow());
  } finally {
    lock.releaseLock();
  }
}

/** Menu: gives a code (and sends the code email) to every response row that has none. */
function fillMissingCodes() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(CONFIG.REG_SHEET);
  const last = sheet.getLastRow();
  let n = 0;
  for (let r = 2; r <= last; r++) {
    if (!String(sheet.getRange(r, 2).getValue()).trim()) continue; // no Timestamp = empty row
    if (giveCode_(sheet, r)) { sendCodeEmail_(sheet, r); n++; }
  }
  SpreadsheetApp.getActive().toast(n + " team(s) got a code.", "SPIP Hack", 6);
}

/** Menu: resends the code email for the row selected on the Pre-Hack Registration tab. */
function resendCodeForActiveRow() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const row = sheet.getActiveRange().getRow();
  if (sheet.getName() !== CONFIG.REG_SHEET || row < 2) {
    SpreadsheetApp.getUi().alert('Select a team\'s row on the "' + CONFIG.REG_SHEET + '" tab first.');
    return;
  }
  giveCode_(sheet, row);
  sendCodeEmail_(sheet, row);
  SpreadsheetApp.getActive().toast("Code email sent again.", "SPIP Hack", 5);
}

/** Writes a new unique code into column A if it is empty. Returns the new code, or "" if it had one. */
function giveCode_(sheet, row) {
  const cell = sheet.getRange(row, 1);
  if (String(cell.getValue()).trim()) return "";
  const used = new Set(sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1)
    .getValues().map((v) => String(v[0]).trim().toUpperCase()).filter(String));
  let code;
  do { code = makeCode_(used.size + 1); } while (used.has(code));
  cell.setValue(code);
  SpreadsheetApp.flush();
  return code;
}

function makeCode_(teamNumber) {
  const hex = (n) => Array.from({ length: n }, () => "0123456789ABCDEF"[Math.floor(Math.random() * 16)]).join("");
  if (CONFIG.CODE_STYLE === "year") return "27" + hex(4);
  if (CONFIG.CODE_STYLE === "random") return hex(6);
  return String(Math.min(teamNumber, 99)).padStart(2, "0") + hex(4);
}

function sendCodeEmail_(sheet, row) {
  const t = readRegRow_(sheet, row);
  if (!t.email) throw new Error("Row " + row + " has no team leader email.");
  sendMail_(t.email, EMAILS.code, t);
}

/* =================================================================
   2. FINANCE TICKS "PAID": STAMP THE TIME
   ================================================================= */
function onEditTrigger(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.PAY_SHEET || e.range.getColumn() !== PAY.PAID || e.range.getRow() < 2) return;
  const row = e.range.getRow();
  if (e.range.getValue() === true) {
    const at = sheet.getRange(row, PAY.VERIFIED_AT);
    if (!at.getValue()) at.setValue(new Date());
    const by = sheet.getRange(row, PAY.CHECKED_BY);
    const who = e.user && e.user.getEmail ? e.user.getEmail() : "";
    if (!by.getValue() && who) by.setValue(who);
  }
}

/* =================================================================
   3. DAILY 8 AM EMAILS
   ================================================================= */
function sendDailyEmails() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const pay = SpreadsheetApp.getActive().getSheetByName(CONFIG.PAY_SHEET);
    const last = pay.getLastRow();
    if (last < 2) return;
    const rows = pay.getRange(2, 1, last - 1, PAY.RESULT_SENT).getValues();
    const s = readSettings_();
    let sent = 0;
    rows.forEach((v, i) => {
      const r = i + 2;
      const code = String(v[PAY.ID - 1]).trim().toUpperCase();
      const email = String(v[PAY.EMAIL - 1]).trim();
      if (!code || !email) return;
      const t = { code, team: v[PAY.TEAM - 1], leader: v[PAY.LEADER - 1], email };

      // Payment confirmed: only when Paid is ticked. Never a "not paid" email.
      if (v[PAY.PAID - 1] === true && !v[PAY.PAID_SENT - 1]) {
        sendMail_(email, EMAILS.paid, t);
        pay.getRange(r, PAY.PAID_SENT).setValue(new Date());
        SpreadsheetApp.flush(); // written right after each send, so no one gets it twice
        sent++;
      }

      // Selection result: only once results are released (or for a test team).
      const sel = v[PAY.SELECTION - 1];
      if ((sel === SELECTED || sel === NOT_SELECTED) && !v[PAY.RESULT_SENT - 1] && resultsVisible_(code, s)) {
        sendMail_(email, sel === SELECTED ? EMAILS.selected : EMAILS.notSelected, t);
        pay.getRange(r, PAY.RESULT_SENT).setValue(new Date());
        SpreadsheetApp.flush();
        sent++;
      }
    });
    console.log("Daily run: " + sent + " email(s) sent.");
  } finally {
    lock.releaseLock();
  }
}

/* =================================================================
   4. STATUS LOOKUP (web app for the website's Check status page)
   GET ?code=07B4E9&last=Smith  ->  {"ok":true,"paid":true,"selection":"pending"}
   ================================================================= */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const code = String(p.code || "").toUpperCase().replace(/[^0-9A-F]/g, "");
  const last = normName_(p.last);
  if (code.length !== 6 || last.length < 2) return json_({ ok: false, error: "missing" });

  const cache = CacheService.getScriptCache();
  const key = "tries_" + code;
  const tries = Number(cache.get(key) || 0);
  if (tries >= CONFIG.MAX_TRIES) return json_({ ok: false, error: "too_many" });

  const pay = SpreadsheetApp.getActive().getSheetByName(CONFIG.PAY_SHEET);
  const lastRow = pay.getLastRow();
  const rows = lastRow < 2 ? [] : pay.getRange(2, 1, lastRow - 1, PAY.RESULT_SENT).getValues();
  const v = rows.find((r) => String(r[PAY.ID - 1]).trim().toUpperCase() === code);
  const fullName = v ? normName_(v[PAY.LEADER - 1]) : "";

  if (!v || !fullName.endsWith(last)) {
    cache.put(key, String(tries + 1), 600);
    return json_({ ok: false, error: "not_found" });
  }

  const sel = v[PAY.SELECTION - 1];
  let selection = "pending";
  if (resultsVisible_(code, readSettings_())) {
    if (sel === SELECTED) selection = "selected";
    else if (sel === NOT_SELECTED) selection = "not_selected";
  }
  return json_({ ok: true, paid: v[PAY.PAID - 1] === true, selection });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* =================================================================
   HELPERS
   ================================================================= */
/** Lower-case English letters only, so "  Van Der-Berg " and "vanderberg" match. */
function normName_(s) {
  return String(s || "").toLowerCase().replace(/[^a-z]/g, "");
}

function readSettings_() {
  const set = SpreadsheetApp.getActive().getSheetByName(CONFIG.SETTINGS_SHEET);
  if (!set) return { released: false, testIds: [] };
  return {
    released: set.getRange("B2").getValue() === true,
    testIds: String(set.getRange("B3").getValue()).toUpperCase().split(/[\s,]+/).filter(String),
  };
}

function resultsVisible_(code, s) {
  return s.released || s.testIds.indexOf(code) !== -1;
}

/**
 * Reads one response row. The form was edited several times, so some questions appear in
 * more than one column with the same title: take the first column that has a value.
 */
function readRegRow_(sheet, row) {
  const width = sheet.getLastColumn();
  const head = sheet.getRange(1, 1, 1, width).getValues()[0].map((h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const vals = sheet.getRange(row, 1, 1, width).getValues()[0];
  const pick = (...names) => {
    for (const n of names) {
      for (let i = 0; i < head.length; i++) {
        if (head[i] === n && String(vals[i]).trim()) return String(vals[i]).trim();
      }
    }
    return "";
  };
  return {
    code: String(vals[0]).trim(),
    team: pick("teamname"),
    leader: pick("teamleaderfullname"),
    email: pick("teamleadersemailaddress", "emailaddress"),
  };
}

function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Fills {team}, {leader}, {code}, {statusUrl} into a template and sends it. */
function sendMail_(to, tpl, t) {
  const fill = (s, html) => s
    .replace(/\{team\}/g, html ? esc_(t.team) : t.team)
    .replace(/\{leader\}/g, html ? esc_(t.leader) : t.leader)
    .replace(/\{code\}/g, t.code)
    .replace(/\{statusUrl\}/g, CONFIG.STATUS_URL)
    .replace(/\{instagram\}/g, CONFIG.INSTAGRAM);
  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e1e2f;max-width:560px">' +
    fill(tpl.en, true) +
    '<hr style="border:0;border-top:1px solid #ddd;margin:24px 0">' +
    fill(tpl.th, true) +
    '<p style="color:#777;font-size:13px;margin-top:28px">SPIP Hack 2027 · Satit Prasarnmit International Programme<br>' +
    'hackathon@spip.in.th · Instagram {instagram}</p></div>'.replace("{instagram}", esc_(CONFIG.INSTAGRAM));
  MailApp.sendEmail({
    to,
    subject: fill(tpl.subject, false),
    htmlBody: html,
    name: CONFIG.SENDER_NAME,
    replyTo: CONFIG.REPLY_TO,
  });
}

/* ▼▼▼ ★ EMAIL WORDING: EDIT HERE ▼▼▼
   {leader} team leader's name, {team} team name, {code} team code, {statusUrl} status page.
   Each email has an English part (en) and a Thai part (th), sent together in one email. */
const CODE_BOX = '<p style="font:700 26px/1.2 \'Courier New\',monospace;letter-spacing:4px;background:#1e1e2f;color:#23ffde;display:inline-block;padding:10px 18px;border-radius:8px">{code}</p>';

const EMAILS = {
  code: {
    subject: "SPIP Hack 2027: your team code {code} | รหัสทีมของคุณ",
    en:
      "<p>Hi {leader},</p>" +
      "<p>Thank you for submitting team <b>{team}</b>'s Pre-Hack idea to SPIP Hack 2027. Your team code is:</p>" +
      CODE_BOX +
      "<p>Please keep it safe. To check your team's payment and selection status, go to " +
      '<a href="{statusUrl}">{statusUrl}</a> and enter this code with the team leader\'s last name (in English).</p>' +
      "<p>We will check your payment slip and email you once your payment is confirmed.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอบคุณที่ส่งไอเดียรอบ Pre-Hack ของทีม <b>{team}</b> เข้าร่วม SPIP Hack 2027 รหัสทีมของคุณคือ</p>" +
      CODE_BOX +
      "<p>กรุณาเก็บรหัสนี้ไว้ หากต้องการตรวจสอบสถานะการชำระเงินและผลการคัดเลือก ให้เข้าไปที่ " +
      '<a href="{statusUrl}">{statusUrl}</a> แล้วกรอกรหัสนี้พร้อมนามสกุลของหัวหน้าทีม (ภาษาอังกฤษ)</p>' +
      "<p>ทีมงานจะตรวจสอบสลิปการโอนเงิน และแจ้งให้ทราบทางอีเมลเมื่อยืนยันการชำระเงินแล้ว</p>",
  },
  paid: {
    subject: "SPIP Hack 2027: payment confirmed for {team} | ยืนยันการชำระเงิน",
    en:
      "<p>Hi {leader},</p>" +
      "<p>We have received team <b>{team}</b>'s registration fee. Your Pre-Hack registration is now complete.</p>" +
      "<p>Pre-Hack ideas are judged from 15 to 21 February 2027, and the 15 finalist teams are announced on 21 February. " +
      'You can check your status any time at <a href="{statusUrl}">{statusUrl}</a> with team code <b>{code}</b>.</p>',
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ทีมงานได้รับค่าสมัครของทีม <b>{team}</b> เรียบร้อยแล้ว การลงทะเบียนรอบ Pre-Hack ของทีมเสร็จสมบูรณ์</p>" +
      "<p>การตัดสินรอบ Pre-Hack จะมีขึ้นระหว่างวันที่ 15 ถึง 21 กุมภาพันธ์ 2570 และจะประกาศ 15 ทีมที่ผ่านเข้ารอบสุดท้ายในวันที่ 21 กุมภาพันธ์ " +
      'ตรวจสอบสถานะได้ตลอดเวลาที่ <a href="{statusUrl}">{statusUrl}</a> ด้วยรหัสทีม <b>{code}</b></p>',
  },
  selected: {
    subject: "SPIP Hack 2027: {team} is a finalist! | ทีมของคุณผ่านเข้ารอบสุดท้าย",
    en:
      "<p>Hi {leader},</p>" +
      "<p>Congratulations! Team <b>{team}</b> has been selected as one of the 15 finalist teams of SPIP Hack 2027.</p>" +
      "<p>The Final takes place on-site at SPIP on 13 and 14 March 2027. We will email you the details of the finalist briefing soon.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอแสดงความยินดี! ทีม <b>{team}</b> ได้รับการคัดเลือกเป็น 1 ใน 15 ทีมที่ผ่านเข้ารอบสุดท้ายของ SPIP Hack 2027</p>" +
      "<p>รอบสุดท้ายจะจัดขึ้นที่ SPIP ในวันที่ 13 และ 14 มีนาคม 2570 ทีมงานจะแจ้งรายละเอียดการประชุมชี้แจงสำหรับทีมที่เข้ารอบทางอีเมลเร็ว ๆ นี้</p>",
  },
  notSelected: {
    subject: "SPIP Hack 2027: Pre-Hack result for {team} | ผลการคัดเลือกรอบ Pre-Hack",
    en:
      "<p>Hi {leader},</p>" +
      "<p>Thank you for taking part in the SPIP Hack 2027 Pre-Hack. After careful judging, team <b>{team}</b> was not selected for the Final this time.</p>" +
      "<p>We really enjoyed reading your idea, and we hope to see your team again. Follow {instagram} for future events.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอบคุณที่เข้าร่วมรอบ Pre-Hack ของ SPIP Hack 2027 หลังจากการพิจารณาอย่างรอบคอบ ทีม <b>{team}</b> ไม่ได้รับการคัดเลือกเข้ารอบสุดท้ายในครั้งนี้</p>" +
      "<p>ทีมงานชื่นชมไอเดียของทีมคุณ และหวังว่าจะได้พบกันอีกครั้ง ติดตามกิจกรรมต่อไปได้ที่ {instagram}</p>",
  },
};
