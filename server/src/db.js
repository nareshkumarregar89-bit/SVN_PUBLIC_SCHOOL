import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { hashPassword } from './password.js';

export const DEFAULT_TEACHER_PERMISSIONS = {
  viewAllClasses: false,
  viewStudents: true,
  addEditStudents: false,
  markAttendance: true,
  sendAbsentWhatsapp: true,
  manageHomework: true,
  manageTimetable: true,
  reviewLeaves: true,
  viewTransport: true,
  viewFees: false,
  collectFees: false,
  viewResults: true,
  editResults: true,
  viewHolidays: true,
  manageHolidays: false,
  viewNotices: true,
  broadcastNotices: false,
  viewAdmissions: false,
  viewWhatsappLogs: false,
};

export const DEFAULT_PARENT_PERMISSIONS = {
  showAttendance: true,
  showHomework: true,
  showTimetable: true,
  allowLeaveRequests: true,
  showTransport: true,
  showFees: true,
  showResults: true,
  showNotices: true,
  showHolidays: true,
  showWhatsappHistory: true,
  allowOnlineAdmission: true,
  showPublicResultLookup: false,
  allowRollNoParentLogin: false,
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'svn_school.db');
const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
export const isTursoRemote = Boolean(tursoUrl);

const client = createClient(
  tursoUrl
    ? { url: tursoUrl, authToken: tursoToken || undefined }
    : { url: pathToFileURL(dbPath).href }
);

export const db = {
  async exec(sql) {
    await client.executeMultiple(sql);
  },
  prepare(sql) {
    return {
      async get(...args) {
        const res = await client.execute({ sql, args });
        return res.rows[0] ? { ...res.rows[0] } : undefined;
      },
      async all(...args) {
        const res = await client.execute({ sql, args });
        return res.rows.map((r) => ({ ...r }));
      },
      async run(...args) {
        const res = await client.execute({ sql, args });
        return {
          changes: res.rowsAffected ?? 0,
          lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : undefined,
        };
      },
    };
  },
};

export async function initDatabase() {
  if (!isTursoRemote) {
    await db.exec('PRAGMA journal_mode = WAL;');
  }
  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec(`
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
      sr_no TEXT DEFAULT '',
      roll_no TEXT UNIQUE NOT NULL,
      admission_no TEXT UNIQUE NOT NULL,
      student_name TEXT NOT NULL,
      gender TEXT DEFAULT '',
      dob TEXT DEFAULT '',
      class_name TEXT NOT NULL,
      section TEXT NOT NULL,
      category TEXT DEFAULT '',
      caste TEXT DEFAULT '',
      contact_no TEXT DEFAULT '',
      father_name TEXT DEFAULT '',
      father_mobile TEXT DEFAULT '',
      father_occupation TEXT DEFAULT '',
      mother_name TEXT DEFAULT '',
      mother_mobile TEXT DEFAULT '',
      mother_occupation TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      city TEXT DEFAULT '',
      admission_date TEXT DEFAULT '',
      parent_name TEXT NOT NULL,
      parent_whatsapp TEXT NOT NULL,
      monthly_fee INTEGER NOT NULL DEFAULT 2500,
      parent_pin TEXT DEFAULT '',
      parent_username TEXT DEFAULT '',
      parent_password_hash TEXT DEFAULT ''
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

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'teacher')),
      phone TEXT DEFAULT '',
      assigned_classes TEXT DEFAULT 'All',
      subject TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'parent')),
      user_id INTEGER,
      parent_phone TEXT DEFAULT '',
      parent_name TEXT DEFAULT '',
      parent_student_id INTEGER,
      parent_username TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parent_password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone_last10 TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role TEXT PRIMARY KEY CHECK(role IN ('teacher', 'parent')),
      permissions_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_name TEXT NOT NULL,
      section TEXT NOT NULL DEFAULT 'A',
      subject TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      teacher_name TEXT NOT NULL DEFAULT 'Class Teacher',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_name TEXT NOT NULL,
      day_of_week TEXT NOT NULL,
      period_no INTEGER NOT NULL,
      time_slot TEXT NOT NULL,
      subject TEXT NOT NULL,
      teacher_name TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Approved', 'Rejected')),
      reviewed_by TEXT DEFAULT '',
      review_note TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transport_routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_name TEXT NOT NULL,
      vehicle_no TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      stops_text TEXT NOT NULL,
      monthly_fee INTEGER NOT NULL DEFAULT 600
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Campus',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT DEFAULT '',
      event_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fee_structures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      class_name TEXT UNIQUE NOT NULL,
      monthly_tuition INTEGER NOT NULL DEFAULT 2500,
      annual_charges INTEGER NOT NULL DEFAULT 3000,
      computer_lab_fee INTEGER NOT NULL DEFAULT 300,
      age_criteria TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS wa_session_store (
      id TEXT PRIMARY KEY,
      gz_base64 TEXT NOT NULL,
      file_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT UNIQUE NOT NULL,
      subscription_json TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'guest',
      user_id INTEGER,
      student_ids_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL
    );
  `);

  // Ensure reason column exists on older SQLite databases
  const attCols = await db.prepare('PRAGMA table_info(attendance)').all();
  if (!attCols.some((c) => c.name === 'reason')) {
    await db.exec("ALTER TABLE attendance ADD COLUMN reason TEXT DEFAULT ''");
  }

  // Ensure parent auth, transport & MIS profile columns exist on students table
  const stCols = await db.prepare('PRAGMA table_info(students)').all();
  const existingStCols = new Set(stCols.map((c) => c.name));
  const studentMigrations = [
    ['sr_no', "TEXT DEFAULT ''"],
    ['gender', "TEXT DEFAULT ''"],
    ['dob', "TEXT DEFAULT ''"],
    ['category', "TEXT DEFAULT ''"],
    ['caste', "TEXT DEFAULT ''"],
    ['contact_no', "TEXT DEFAULT ''"],
    ['father_name', "TEXT DEFAULT ''"],
    ['father_mobile', "TEXT DEFAULT ''"],
    ['father_occupation', "TEXT DEFAULT ''"],
    ['mother_name', "TEXT DEFAULT ''"],
    ['mother_mobile', "TEXT DEFAULT ''"],
    ['mother_occupation', "TEXT DEFAULT ''"],
    ['email', "TEXT DEFAULT ''"],
    ['address', "TEXT DEFAULT ''"],
    ['city', "TEXT DEFAULT ''"],
    ['admission_date', "TEXT DEFAULT ''"],
    ['parent_pin', "TEXT DEFAULT ''"],
    ['parent_username', "TEXT DEFAULT ''"],
    ['parent_password_hash', "TEXT DEFAULT ''"],
    ['transport_route_id', 'INTEGER DEFAULT NULL'],
  ];
  for (const [col, def] of studentMigrations) {
    if (!existingStCols.has(col)) {
      await db.exec(`ALTER TABLE students ADD COLUMN ${col} ${def}`);
    }
  }

  // Ensure parent session scoping columns exist on sessions table
  const sessCols = await db.prepare('PRAGMA table_info(sessions)').all();
  if (!sessCols.some((c) => c.name === 'parent_student_id')) {
    await db.exec('ALTER TABLE sessions ADD COLUMN parent_student_id INTEGER');
  }
  if (!sessCols.some((c) => c.name === 'parent_username')) {
    await db.exec("ALTER TABLE sessions ADD COLUMN parent_username TEXT DEFAULT ''");
  }

  // Ensure newer settings columns exist on older SQLite databases BEFORE seeding settings
  const setCols = await db.prepare('PRAGMA table_info(school_settings)').all();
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
    ['campus_address', "TEXT NOT NULL DEFAULT 'Suras • svnpublic.school'"],
    ['academic_year', "TEXT NOT NULL DEFAULT '2026–27'"],
    ['hero_badge', "TEXT NOT NULL DEFAULT 'Admissions Open • Session 2026–27'"],
    ['hero_title', "TEXT NOT NULL DEFAULT 'SVN Public School'"],
    ['hero_subtitle', "TEXT NOT NULL DEFAULT 'Suras • Smart Automated Campus'"],
    ['hero_description', "TEXT NOT NULL DEFAULT 'A smart school website & CRM that handles admissions, UPI fee receipts, 10 AM absentee alerts, PDF report cards, and role-based parent & teacher portals.'"],
    ['admissions_open', 'INTEGER NOT NULL DEFAULT 1'],
    ['whatsapp_webhook_url', "TEXT NOT NULL DEFAULT ''"],
    ['whatsapp_webhook_secret', "TEXT NOT NULL DEFAULT ''"],
    ['principal_name', "TEXT NOT NULL DEFAULT 'Dr. Mahendra Pratap Singh'"],
    ['principal_message', "TEXT NOT NULL DEFAULT 'At SVN Public School, we blend strong moral values, disciplined academics, and modern digital tools so every child learns with confidence and parents stay connected effortlessly.'"],
    ['affiliation_info', "TEXT NOT NULL DEFAULT 'Recognized Senior Secondary • Nursery to Class 10'"],
    ['established_year', "TEXT NOT NULL DEFAULT '2009'"],
    ['school_timings', "TEXT NOT NULL DEFAULT '08:00 AM – 02:00 PM (Mon–Sat)'"],
    ['google_map_url', "TEXT NOT NULL DEFAULT 'https://maps.google.com/?q=Suras+Rajasthan'"],
    ['vapid_public_key', "TEXT NOT NULL DEFAULT ''"],
    ['vapid_private_key', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [col, def] of missingMigrations) {
    if (!existingSetCols.has(col)) {
      await db.exec(`ALTER TABLE school_settings ADD COLUMN ${col} ${def}`);
    }
  }

  await db.prepare(`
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

  await seedCrmDefaults();
  await pruneExpiredAuthRecords();
}

export async function pruneExpiredAuthRecords() {
  const nowIso = new Date().toISOString();
  await db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso);
  await db.prepare('DELETE FROM parent_password_resets WHERE expires_at < ? OR used = 1').run(nowIso);
}

async function seedCrmDefaults() {
  const nowIso = new Date().toISOString();

  // Seed initial Admin ONLY if no admin exists on a brand-new database
  const adminCount = (await db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get()).cnt;
  if (adminCount === 0) {
    const envPass = (process.env.ADMIN_PASSCODE || '').trim();
    const initialPass = envPass || crypto.randomBytes(9).toString('base64url');
    await db.prepare(
      `INSERT INTO users (username, full_name, role, phone, assigned_classes, subject, password_hash, is_active, created_at)
       VALUES (?, ?, 'admin', ?, 'All', 'Principal & CRM Administrator', ?, 1, ?)`
    ).run('admin', 'School Principal (Admin)', '', hashPassword(initialPass), nowIso);
    if (!envPass) {
      console.log(`[SECURITY] Initial admin created -> username: admin | password: ${initialPass}`);
      console.log('[SECURITY] Please sign in and change this initial password immediately.');
    }
  }

  // Seed default role permissions
  await db.prepare(
    `INSERT OR IGNORE INTO role_permissions (role, permissions_json, updated_at)
     VALUES ('teacher', ?, ?)`
  ).run(JSON.stringify(DEFAULT_TEACHER_PERMISSIONS), nowIso);

  await db.prepare(
    `INSERT OR IGNORE INTO role_permissions (role, permissions_json, updated_at)
     VALUES ('parent', ?, ?)`
  ).run(JSON.stringify(DEFAULT_PARENT_PERMISSIONS), nowIso);

  await seedSchoolExtras();
}

async function seedSchoolExtras() {
  const feeStructCount = (await db.prepare('SELECT COUNT(*) AS cnt FROM fee_structures').get()).cnt;
  if (feeStructCount === 0) {
    const insFee = db.prepare(
      'INSERT OR IGNORE INTO fee_structures (class_name, monthly_tuition, annual_charges, computer_lab_fee, age_criteria) VALUES (?, ?, ?, ?, ?)'
    );
    const feeRows = [
      ['Nursery', 1500, 2000, 0, '3+ Years'],
      ['KG', 1700, 2200, 0, '4+ Years'],
      ['Class 1', 2000, 2500, 200, '5+ Years'],
      ['Class 2', 2100, 2500, 200, '6+ Years'],
      ['Class 3', 2200, 2800, 250, '7+ Years'],
      ['Class 4', 2300, 2800, 250, '8+ Years'],
      ['Class 5', 2500, 3000, 300, '9+ Years'],
      ['Class 6', 2800, 3200, 350, '10+ Years'],
      ['Class 7', 3000, 3200, 350, '11+ Years'],
      ['Class 8', 3200, 3500, 400, '12+ Years'],
      ['Class 9', 3500, 4000, 450, '13+ Years'],
      ['Class 10', 3800, 4200, 500, '14+ Years'],
    ];
    for (const r of feeRows) await insFee.run(...r);
  }
}

export async function getRolePermissions(role) {
  const row = await db.prepare('SELECT permissions_json FROM role_permissions WHERE role = ?').get(role);
  const defaults = role === 'teacher' ? DEFAULT_TEACHER_PERMISSIONS : DEFAULT_PARENT_PERMISSIONS;
  if (!row) return { ...defaults };
  try {
    return { ...defaults, ...JSON.parse(row.permissions_json) };
  } catch {
    return { ...defaults };
  }
}

export async function updateRolePermissions(role, patch) {
  const current = await getRolePermissions(role);
  const next = {};
  for (const key of Object.keys(current)) {
    next[key] = patch[key] !== undefined ? Boolean(patch[key]) : current[key];
  }
  const nowIso = new Date().toISOString();
  await db.prepare(
    `INSERT INTO role_permissions (role, permissions_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(role) DO UPDATE SET permissions_json = excluded.permissions_json, updated_at = excluded.updated_at`
  ).run(role, JSON.stringify(next), nowIso);
  return next;
}

export async function checkHoliday(dateStr) {
  if (!dateStr) return { isHoliday: false, reason: null, kind: null };

  const custom = await db.prepare('SELECT * FROM holidays WHERE date = ?').get(dateStr);
  if (custom) {
    return {
      isHoliday: true,
      reason: `${custom.title} (${custom.type === 'festival' ? 'Festival Holiday' : 'School Holiday'})`,
      title: custom.title,
      kind: custom.type,
      holidayId: custom.id,
    };
  }

  const settings = await getSchoolSettings();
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

export async function getSchoolSettings() {
  return db.prepare('SELECT * FROM school_settings WHERE id = 1').get();
}

export async function updateSchoolSettings(patch) {
  const current = await getSchoolSettings();
  const next = {
    school_name: patch.schoolName?.trim() || current.school_name,
    school_tagline: patch.schoolTagline?.trim() || current.school_tagline,
    school_phone: patch.schoolPhone?.trim() || current.school_phone,
    upi_vpa: patch.upiVpa?.trim() || current.upi_vpa,
    upi_payee_name: patch.upiPayeeName?.trim() || current.upi_payee_name,
    whatsapp_mode:
      patch.whatsappMode === 'cloud_api' ||
      patch.whatsappMode === 'simulator' ||
      patch.whatsappMode === 'webhook' ||
      patch.whatsappMode === 'wa_web'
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
    whatsapp_webhook_url:
      patch.whatsappWebhookUrl !== undefined
        ? String(patch.whatsappWebhookUrl).trim()
        : current.whatsapp_webhook_url || '',
    whatsapp_webhook_secret:
      patch.whatsappWebhookSecret !== undefined && String(patch.whatsappWebhookSecret).trim() !== ''
        ? String(patch.whatsappWebhookSecret).trim()
        : current.whatsapp_webhook_secret || '',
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
    campus_address: patch.campusAddress?.trim() || current.campus_address,
    academic_year: patch.academicYear?.trim() || current.academic_year,
    hero_badge: patch.heroBadge?.trim() || current.hero_badge,
    hero_title: patch.heroTitle?.trim() || current.hero_title,
    hero_subtitle: patch.heroSubtitle?.trim() || current.hero_subtitle,
    hero_description: patch.heroDescription?.trim() || current.hero_description,
    admissions_open:
      patch.admissionsOpen !== undefined
        ? patch.admissionsOpen
          ? 1
          : 0
        : current.admissions_open,
    principal_name: patch.principalName?.trim() || current.principal_name,
    principal_message: patch.principalMessage?.trim() || current.principal_message,
    affiliation_info: patch.affiliationInfo?.trim() || current.affiliation_info,
    established_year: patch.establishedYear?.trim() || current.established_year,
    school_timings: patch.schoolTimings?.trim() || current.school_timings,
    google_map_url: (() => {
      const raw = patch.googleMapUrl?.trim();
      if (!raw) return current.google_map_url;
      try {
        const u = new URL(raw);
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : current.google_map_url;
      } catch {
        return current.google_map_url;
      }
    })(),
    updated_at: new Date().toISOString(),
  };

  await db.prepare(`
    UPDATE school_settings
    SET school_name = ?, school_tagline = ?, school_phone = ?,
        upi_vpa = ?, upi_payee_name = ?, whatsapp_mode = ?,
        whatsapp_phone_number_id = ?, whatsapp_token = ?,
        auto_fee_reminder_enabled = ?, auto_fee_reminder_time = ?,
        fee_reminder_days_before = ?, fee_reminder_repeat_days = ?,
        skip_reminders_on_holiday = ?, whatsapp_use_templates = ?,
        whatsapp_template_fee = ?, whatsapp_template_absent = ?,
        whatsapp_template_admission = ?, whatsapp_template_notice = ?,
        campus_address = ?, academic_year = ?, hero_badge = ?,
        hero_title = ?, hero_subtitle = ?, hero_description = ?,
        admissions_open = ?, whatsapp_webhook_url = ?, whatsapp_webhook_secret = ?,
        principal_name = ?, principal_message = ?, affiliation_info = ?,
        established_year = ?, school_timings = ?, google_map_url = ?,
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
    next.campus_address,
    next.academic_year,
    next.hero_badge,
    next.hero_title,
    next.hero_subtitle,
    next.hero_description,
    next.admissions_open,
    next.whatsapp_webhook_url,
    next.whatsapp_webhook_secret,
    next.principal_name,
    next.principal_message,
    next.affiliation_info,
    next.established_year,
    next.school_timings,
    next.google_map_url,
    next.updated_at
  );

  return getSchoolSettings();
}
