import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'svn_school.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_no TEXT UNIQUE NOT NULL,
      student_name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      parent_name TEXT NOT NULL,
      parent_whatsapp TEXT NOT NULL,
      dob TEXT,
      previous_school TEXT,
      status TEXT NOT NULL DEFAULT 'Submitted',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roll_no TEXT UNIQUE NOT NULL,
      admission_no TEXT UNIQUE NOT NULL,
      student_name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      section TEXT NOT NULL,
      parent_name TEXT NOT NULL,
      parent_whatsapp TEXT NOT NULL,
      monthly_fee INTEGER NOT NULL DEFAULT 2500
    );

    CREATE TABLE IF NOT EXISTS fee_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      billing_month TEXT NOT NULL,
      due_date TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      upi_txn_ref TEXT,
      receipt_no TEXT,
      paid_at TEXT,
      reminder_count INTEGER NOT NULL DEFAULT 0,
      last_reminded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('P', 'A')),
      reason TEXT DEFAULT '',
      marked_at TEXT NOT NULL,
      alert_sent INTEGER NOT NULL DEFAULT 0,
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      exam_name TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      subjects_json TEXT NOT NULL,
      total_marks INTEGER NOT NULL,
      max_marks INTEGER NOT NULL,
      percentage REAL NOT NULL,
      grade TEXT NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      audience TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'WhatsApp + Portal',
      recipients_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_name TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message_text TEXT NOT NULL,
      action_label TEXT,
      action_payload TEXT,
      attachment_name TEXT,
      attachment_url TEXT,
      delivery_mode TEXT NOT NULL DEFAULT 'simulated',
      provider_status TEXT NOT NULL DEFAULT 'delivered',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      school_name TEXT NOT NULL DEFAULT 'SVN Public School',
      school_tagline TEXT NOT NULL DEFAULT 'Affiliated Senior Secondary School',
      school_phone TEXT NOT NULL DEFAULT '+91 98765 43210',
      upi_vpa TEXT NOT NULL DEFAULT 'svnpublicschool@upi',
      upi_payee_name TEXT NOT NULL DEFAULT 'SVN Public School',
      whatsapp_mode TEXT NOT NULL DEFAULT 'simulator',
      whatsapp_phone_number_id TEXT NOT NULL DEFAULT '',
      whatsapp_token TEXT NOT NULL DEFAULT '',
      sunday_holiday_enabled INTEGER NOT NULL DEFAULT 1,
      auto_fee_reminder_enabled INTEGER NOT NULL DEFAULT 1,
      auto_fee_reminder_time TEXT NOT NULL DEFAULT '09:00',
      fee_reminder_days_before INTEGER NOT NULL DEFAULT 3,
      fee_reminder_repeat_days INTEGER NOT NULL DEFAULT 5,
      skip_reminders_on_holiday INTEGER NOT NULL DEFAULT 1,
      last_fee_scheduler_date TEXT DEFAULT '',
      last_fee_scheduler_summary TEXT DEFAULT '',
      whatsapp_use_templates INTEGER NOT NULL DEFAULT 0,
      whatsapp_template_fee TEXT NOT NULL DEFAULT 'fee_reminder_upi',
      whatsapp_template_absent TEXT NOT NULL DEFAULT 'absent_alert',
      whatsapp_template_admission TEXT NOT NULL DEFAULT 'admission_confirm',
      whatsapp_template_notice TEXT NOT NULL DEFAULT 'school_notice',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'festival',
      created_at TEXT NOT NULL
    );
  `);

  // Ensure reason column exists on older SQLite databases
  const attCols = db.prepare('PRAGMA table_info(attendance)').all();
  if (!attCols.some((c) => c.name === 'reason')) {
    db.exec("ALTER TABLE attendance ADD COLUMN reason TEXT DEFAULT ''");
  }

  // Ensure newer settings columns exist on older SQLite databases BEFORE seeding settings
  const setCols = db.prepare('PRAGMA table_info(school_settings)').all();
  const existingSetCols = new Set(setCols.map((c) => c.name));
  const missingMigrations = [
    ['sunday_holiday_enabled', 'INTEGER NOT NULL DEFAULT 1'],
    ['auto_fee_reminder_enabled', 'INTEGER NOT NULL DEFAULT 1'],
    ['auto_fee_reminder_time', "TEXT NOT NULL DEFAULT '09:00'"],
    ['fee_reminder_days_before', 'INTEGER NOT NULL DEFAULT 3'],
    ['fee_reminder_repeat_days', 'INTEGER NOT NULL DEFAULT 5'],
    ['skip_reminders_on_holiday', 'INTEGER NOT NULL DEFAULT 1'],
    ['last_fee_scheduler_date', "TEXT DEFAULT ''"],
    ['last_fee_scheduler_summary', "TEXT DEFAULT ''"],
    ['whatsapp_use_templates', 'INTEGER NOT NULL DEFAULT 0'],
    ['whatsapp_template_fee', "TEXT NOT NULL DEFAULT 'fee_reminder_upi'"],
    ['whatsapp_template_absent', "TEXT NOT NULL DEFAULT 'absent_alert'"],
    ['whatsapp_template_admission', "TEXT NOT NULL DEFAULT 'admission_confirm'"],
    ['whatsapp_template_notice', "TEXT NOT NULL DEFAULT 'school_notice'"],
  ];
  for (const [col, def] of missingMigrations) {
    if (!existingSetCols.has(col)) {
      db.exec(`ALTER TABLE school_settings ADD COLUMN ${col} ${def}`);
    }
  }

  db.prepare(`
    INSERT OR IGNORE INTO school_settings (
      id, school_name, school_tagline, school_phone, upi_vpa, upi_payee_name,
      whatsapp_mode, whatsapp_phone_number_id, whatsapp_token, sunday_holiday_enabled, updated_at
    ) VALUES (1, 'SVN Public School', 'Affiliated Senior Secondary School', '+91 98765 43210', ?, ?, 'simulator', ?, ?, 1, ?)
  `).run(
    process.env.UPI_VPA || 'svnpublicschool@upi',
    process.env.UPI_PAYEE_NAME || 'SVN Public School',
    process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    process.env.WHATSAPP_TOKEN || '',
    new Date().toISOString()
  );

  const holidayCount = db.prepare('SELECT COUNT(*) AS cnt FROM holidays').get().cnt;
  if (holidayCount === 0) {
    const insertHoliday = db.prepare(
      'INSERT OR IGNORE INTO holidays (date, title, type, created_at) VALUES (?, ?, ?, ?)'
    );
    const nowIso = new Date().toISOString();
    insertHoliday.run('2026-12-25', 'Christmas Day', 'festival', nowIso);
    insertHoliday.run('2027-01-01', 'New Year Holiday', 'vacation', nowIso);
    insertHoliday.run('2027-01-26', 'Republic Day', 'festival', nowIso);
  }

  const count = db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;
  if (count === 0) {
    seedInitialData();
  }
}

export function checkHoliday(dateStr) {
  if (!dateStr) return { isHoliday: false, reason: null, kind: null };

  const custom = db.prepare('SELECT * FROM holidays WHERE date = ?').get(dateStr);
  if (custom) {
    return {
      isHoliday: true,
      reason: `${custom.title} (${custom.type === 'festival' ? 'Festival Holiday' : 'School Holiday'})`,
      title: custom.title,
      kind: custom.type,
      holidayId: custom.id,
    };
  }

  const settings = getSchoolSettings();
  const sundayEnabled = settings?.sunday_holiday_enabled !== 0;
  if (sundayEnabled) {
    const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    if (day === 0) {
      return {
        isHoliday: true,
        reason: 'Sunday (Weekly School Holiday)',
        title: 'Sunday Off',
        kind: 'sunday',
        holidayId: null,
      };
    }
  }

  return { isHoliday: false, reason: null, title: null, kind: null };
}

export function getSchoolSettings() {
  return db.prepare('SELECT * FROM school_settings WHERE id = 1').get();
}

export function updateSchoolSettings(patch) {
  const current = getSchoolSettings();
  const next = {
    school_name: patch.schoolName?.trim() || current.school_name,
    school_tagline: patch.schoolTagline?.trim() || current.school_tagline,
    school_phone: patch.schoolPhone?.trim() || current.school_phone,
    upi_vpa: patch.upiVpa?.trim() || current.upi_vpa,
    upi_payee_name: patch.upiPayeeName?.trim() || current.upi_payee_name,
    whatsapp_mode:
      patch.whatsappMode === 'cloud_api' || patch.whatsappMode === 'simulator'
        ? patch.whatsappMode
        : current.whatsapp_mode,
    whatsapp_phone_number_id:
      patch.whatsappPhoneNumberId !== undefined
        ? String(patch.whatsappPhoneNumberId).trim()
        : current.whatsapp_phone_number_id,
    whatsapp_token:
      patch.whatsappToken !== undefined && String(patch.whatsappToken).trim() !== ''
        ? String(patch.whatsappToken).trim()
        : current.whatsapp_token,
    auto_fee_reminder_enabled:
      patch.autoFeeReminderEnabled !== undefined
        ? patch.autoFeeReminderEnabled
          ? 1
          : 0
        : current.auto_fee_reminder_enabled,
    auto_fee_reminder_time:
      patch.autoFeeReminderTime?.trim() || current.auto_fee_reminder_time,
    fee_reminder_days_before:
      patch.feeReminderDaysBefore !== undefined
        ? Math.max(0, Math.min(30, Number(patch.feeReminderDaysBefore)))
        : current.fee_reminder_days_before,
    fee_reminder_repeat_days:
      patch.feeReminderRepeatDays !== undefined
        ? Math.max(1, Math.min(30, Number(patch.feeReminderRepeatDays)))
        : current.fee_reminder_repeat_days,
    skip_reminders_on_holiday:
      patch.skipRemindersOnHoliday !== undefined
        ? patch.skipRemindersOnHoliday
          ? 1
          : 0
        : current.skip_reminders_on_holiday,
    whatsapp_use_templates:
      patch.whatsappUseTemplates !== undefined
        ? patch.whatsappUseTemplates
          ? 1
          : 0
        : current.whatsapp_use_templates,
    whatsapp_template_fee: patch.whatsappTemplateFee?.trim() || current.whatsapp_template_fee,
    whatsapp_template_absent: patch.whatsappTemplateAbsent?.trim() || current.whatsapp_template_absent,
    whatsapp_template_admission: patch.whatsappTemplateAdmission?.trim() || current.whatsapp_template_admission,
    whatsapp_template_notice: patch.whatsappTemplateNotice?.trim() || current.whatsapp_template_notice,
    updated_at: new Date().toISOString(),
  };

  db.prepare(`
    UPDATE school_settings
    SET school_name = ?, school_tagline = ?, school_phone = ?,
        upi_vpa = ?, upi_payee_name = ?, whatsapp_mode = ?,
        whatsapp_phone_number_id = ?, whatsapp_token = ?,
        auto_fee_reminder_enabled = ?, auto_fee_reminder_time = ?,
        fee_reminder_days_before = ?, fee_reminder_repeat_days = ?,
        skip_reminders_on_holiday = ?, whatsapp_use_templates = ?,
        whatsapp_template_fee = ?, whatsapp_template_absent = ?,
        whatsapp_template_admission = ?, whatsapp_template_notice = ?,
        updated_at = ?
    WHERE id = 1
  `).run(
    next.school_name,
    next.school_tagline,
    next.school_phone,
    next.upi_vpa,
    next.upi_payee_name,
    next.whatsapp_mode,
    next.whatsapp_phone_number_id,
    next.whatsapp_token,
    next.auto_fee_reminder_enabled,
    next.auto_fee_reminder_time,
    next.fee_reminder_days_before,
    next.fee_reminder_repeat_days,
    next.skip_reminders_on_holiday,
    next.whatsapp_use_templates,
    next.whatsapp_template_fee,
    next.whatsapp_template_absent,
    next.whatsapp_template_admission,
    next.whatsapp_template_notice,
    next.updated_at
  );

  return getSchoolSettings();
}

function seedInitialData() {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);

  const studentsSeed = [
    ['1041', 'SVN-0101', 'Aanya Gupta', 'Class 5', 'A', 'Rajesh Gupta', '+91 98112 45001', 2500],
    ['1042', 'SVN-0102', 'Aarav Sharma', 'Class 5', 'A', 'Vivek Sharma', '+91 98765 43210', 2500],
    ['1043', 'SVN-0103', 'Ishaan Roy', 'Class 5', 'A', 'Anirban Roy', '+91 98220 11223', 2500],
    ['1044', 'SVN-0104', 'Meera Das', 'Class 5', 'A', 'Sunita Das', '+91 98330 44556', 2500],
    ['1045', 'SVN-0105', 'Rohan Paul', 'Class 5', 'A', 'Deepak Paul', '+91 98440 77889', 2500],
    ['1046', 'SVN-0106', 'Sara Khan', 'Class 5', 'A', 'Imran Khan', '+91 98550 99001', 2500],
    ['1081', 'SVN-0118', 'Kabir Verma', 'Class 8', 'A', 'Manoj Verma', '+91 98100 22334', 3200],
    ['1082', 'SVN-0119', 'Ananya Nair', 'Class 8', 'A', 'Priya Nair', '+91 98210 55667', 3200],
    ['1101', 'SVN-0130', 'Devansh Patel', 'Class 10', 'A', 'Ramesh Patel', '+91 98980 12345', 3800],
    ['1102', 'SVN-0131', 'Riya Joshi', 'Class 10', 'A', 'Kavita Joshi', '+91 98700 67890', 3800],
  ];

  const insertStudent = db.prepare(
    `INSERT INTO students (roll_no, admission_no, student_name, class_name, section, parent_name, parent_whatsapp, monthly_fee)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const s of studentsSeed) {
    insertStudent.run(...s);
  }

  const allStudents = db.prepare('SELECT * FROM students ORDER BY id').all();

  const insertFee = db.prepare(
    `INSERT INTO fee_invoices (student_id, billing_month, due_date, amount, status, upi_txn_ref, receipt_no, paid_at, reminder_count, last_reminded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const st of allStudents) {
    const isPaidSample = ['1041', '1043', '1081', '1101'].includes(st.roll_no);
    if (isPaidSample) {
      insertFee.run(
        st.id,
        'December 2026',
        '2026-12-10',
        st.monthly_fee,
        'paid',
        `UPI${st.roll_no}88412`,
        `REC-SVN-${st.roll_no}-DEC`,
        '2026-12-01T09:15:00.000Z',
        1,
        '2026-12-01T08:00:00.000Z'
      );
    } else {
      insertFee.run(
        st.id,
        'December 2026',
        '2026-12-10',
        st.monthly_fee,
        'pending',
        null,
        null,
        null,
        st.roll_no === '1042' ? 1 : 0,
        st.roll_no === '1042' ? '2026-12-01T09:00:00.000Z' : null
      );
    }
  }

  const insertAttendance = db.prepare(
    `INSERT INTO attendance (student_id, date, status, marked_at, alert_sent)
     VALUES (?, ?, ?, ?, ?)`
  );

  for (const st of allStudents) {
    if (st.class_name === 'Class 5') {
      const status = st.roll_no === '1042' ? 'A' : 'P';
      insertAttendance.run(st.id, todayStr, status, `${todayStr}T09:40:00.000Z`, 0);
    }
  }

  const resultPresets = {
    '1041': [
      { subject: 'English', marks: 94, max: 100, grade: 'A+' },
      { subject: 'Mathematics', marks: 91, max: 100, grade: 'A+' },
      { subject: 'Science', marks: 88, max: 100, grade: 'A' },
      { subject: 'Hindi', marks: 90, max: 100, grade: 'A+' },
    ],
    '1042': [
      { subject: 'English', marks: 92, max: 100, grade: 'A+' },
      { subject: 'Mathematics', marks: 95, max: 100, grade: 'A+' },
      { subject: 'Science', marks: 90, max: 100, grade: 'A+' },
      { subject: 'Hindi', marks: 87, max: 100, grade: 'A' },
    ],
    '1043': [
      { subject: 'English', marks: 84, max: 100, grade: 'A' },
      { subject: 'Mathematics', marks: 89, max: 100, grade: 'A' },
      { subject: 'Science', marks: 86, max: 100, grade: 'A' },
      { subject: 'Hindi', marks: 81, max: 100, grade: 'A' },
    ],
    '1044': [
      { subject: 'English', marks: 96, max: 100, grade: 'A+' },
      { subject: 'Mathematics', marks: 92, max: 100, grade: 'A+' },
      { subject: 'Science', marks: 94, max: 100, grade: 'A+' },
      { subject: 'Hindi', marks: 91, max: 100, grade: 'A+' },
    ],
    '1045': [
      { subject: 'English', marks: 78, max: 100, grade: 'B+' },
      { subject: 'Mathematics', marks: 82, max: 100, grade: 'A' },
      { subject: 'Science', marks: 79, max: 100, grade: 'B+' },
      { subject: 'Hindi', marks: 77, max: 100, grade: 'B+' },
    ],
    '1046': [
      { subject: 'English', marks: 89, max: 100, grade: 'A' },
      { subject: 'Mathematics', marks: 85, max: 100, grade: 'A' },
      { subject: 'Science', marks: 88, max: 100, grade: 'A' },
      { subject: 'Hindi', marks: 86, max: 100, grade: 'A' },
    ],
  };

  const insertResult = db.prepare(
    `INSERT INTO exam_results (student_id, exam_name, academic_year, subjects_json, total_marks, max_marks, percentage, grade, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const st of allStudents) {
    const subjects = resultPresets[st.roll_no] || [
      { subject: 'English', marks: 86, max: 100, grade: 'A' },
      { subject: 'Mathematics', marks: 88, max: 100, grade: 'A' },
      { subject: 'Science', marks: 84, max: 100, grade: 'A' },
      { subject: 'Social Studies', marks: 85, max: 100, grade: 'A' },
    ];
    const total = subjects.reduce((sum, item) => sum + item.marks, 0);
    const max = subjects.reduce((sum, item) => sum + item.max, 0);
    const pct = Math.round((total / max) * 1000) / 10;
    const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : 'B';
    insertResult.run(st.id, 'Annual Examination', '2026', JSON.stringify(subjects), total, max, pct, grade, 'PASS');
  }

  const insertAdmission = db.prepare(
    `INSERT INTO admissions (application_no, student_name, class_name, parent_name, parent_whatsapp, dob, previous_school, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAdmission.run('SVN-0145', 'Vihaan Mehta', 'Class 3', 'Sandeep Mehta', '+91 98111 33445', '2018-04-14', 'Little Steps Academy', 'Verified', '2026-11-28T10:15:00.000Z');
  insertAdmission.run('SVN-0146', 'Myra Kapoor', 'Class 6', 'Neha Kapoor', '+91 98222 77881', '2015-08-22', 'Sunrise Public School', 'Submitted', '2026-11-30T14:20:00.000Z');

  const insertNotice = db.prepare(
    `INSERT INTO notices (title, body, audience, channel, recipients_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertNotice.run(
    'Admissions Open for Session 2026–27',
    'Online admissions are now open for Nursery to Class 10. Submit the form on the portal for instant WhatsApp confirmation and application number.',
    'All Parents',
    'WhatsApp + Portal',
    allStudents.length,
    '2026-11-25T08:30:00.000Z'
  );
  insertNotice.run(
    'Parent-Teacher Meeting & Fee Schedule',
    'December tuition fee is due by 10 Dec 2026. Parents can pay directly via the UPI link received on WhatsApp and download instant PDF receipts.',
    'All Parents',
    'WhatsApp + Portal',
    allStudents.length,
    '2026-12-01T08:00:00.000Z'
  );

  const insertWa = db.prepare(
    `INSERT INTO whatsapp_logs (recipient_name, recipient_phone, category, title, message_text, action_label, action_payload, attachment_name, attachment_url, delivery_mode, provider_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertWa.run(
    'Vivek Sharma',
    '+91 98765 43210',
    'fee_reminder',
    'Auto Fee Reminder',
    'Namaste! Aarav Sharma ki December fees ₹2,500 due hai (Due Date: 10 Dec 2026). Pay instantly using the UPI button below.',
    'Pay ₹2,500 via UPI',
    'upi://pay?pa=svnpublicschool@upi&pn=SVN%20Public%20School&am=2500&cu=INR&tn=Fee%20Aarav%20Sharma',
    null,
    null,
    'simulated',
    'delivered',
    '2026-12-01T09:00:00.000Z'
  );
  insertWa.run(
    'Rajesh Gupta',
    '+91 98112 45001',
    'fee_receipt',
    'Auto Fee Receipt',
    'Thank you! Payment of ₹2,500 received for Aanya Gupta (December 2026). Official PDF receipt attached.',
    'Download Receipt',
    '/api/fees/1/receipt.pdf',
    'Fee_Receipt_Dec_1041.pdf',
    '/api/fees/1/receipt.pdf',
    'simulated',
    'delivered',
    '2026-12-01T09:15:00.000Z'
  );
}
