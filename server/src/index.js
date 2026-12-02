import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { db, initDatabase, getSchoolSettings, updateSchoolSettings, checkHoliday } from './db.js';
import { sendAutomatedWhatsApp, buildUpiLink, buildWaMeUrl, normalizePhone } from './whatsapp.js';
import { streamFeeReceiptPdf, streamReportCardPdf } from './pdf.js';
import { runScheduledFeeReminders, startDailyFeeScheduler } from './scheduler.js';

initDatabase();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

// Health & Mode Check
app.get('/api/health', (_req, res) => {
  const settings = getSchoolSettings();
  const cloudConfigured =
    settings?.whatsapp_mode === 'cloud_api' &&
    Boolean(settings?.whatsapp_token?.trim() && settings?.whatsapp_phone_number_id?.trim());
  res.json({
    ok: true,
    school: settings?.school_name || 'SVN Public School',
    whatsappMode: cloudConfigured ? 'cloud_api' : 'simulator',
    upiVpa: settings?.upi_vpa || 'svnpublicschool@upi',
    upiPayeeName: settings?.upi_payee_name || 'SVN Public School',
  });
});

// ============================
// SCHOOL SETTINGS (UPI & WHATSAPP)
// ============================
app.get('/api/settings', async (_req, res) => {
  const s = getSchoolSettings();
  const sampleUpiLink = buildUpiLink({
    amount: 2500,
    studentName: 'Sample Student',
    billingMonth: 'Tuition Fee',
    invoiceId: 'TEST',
  });
  const testQrDataUrl = await QRCode.toDataURL(sampleUpiLink, { width: 180, margin: 1 });
  const rawToken = s.whatsapp_token || '';
  const maskedToken = rawToken ? `${'•'.repeat(Math.max(4, rawToken.length - 4))}${rawToken.slice(-4)}` : '';

  res.json({
    schoolName: s.school_name,
    schoolTagline: s.school_tagline,
    schoolPhone: s.school_phone,
    upiVpa: s.upi_vpa,
    upiPayeeName: s.upi_payee_name,
    whatsappMode: s.whatsapp_mode,
    whatsappPhoneNumberId: s.whatsapp_phone_number_id,
    hasWhatsappToken: Boolean(rawToken),
    maskedWhatsappToken: maskedToken,
    autoFeeReminderEnabled: Boolean(s.auto_fee_reminder_enabled),
    autoFeeReminderTime: s.auto_fee_reminder_time || '09:00',
    feeReminderDaysBefore: s.fee_reminder_days_before ?? 3,
    feeReminderRepeatDays: s.fee_reminder_repeat_days ?? 5,
    skipRemindersOnHoliday: Boolean(s.skip_reminders_on_holiday),
    lastFeeSchedulerDate: s.last_fee_scheduler_date || '',
    lastFeeSchedulerSummary: s.last_fee_scheduler_summary || '',
    whatsappUseTemplates: Boolean(s.whatsapp_use_templates),
    whatsappTemplateFee: s.whatsapp_template_fee || 'fee_reminder_upi',
    whatsappTemplateAbsent: s.whatsapp_template_absent || 'absent_alert',
    whatsappTemplateAdmission: s.whatsapp_template_admission || 'admission_confirm',
    whatsappTemplateNotice: s.whatsapp_template_notice || 'school_notice',
    updatedAt: s.updated_at,
    sampleUpiLink,
    testQrDataUrl,
  });
});

app.put('/api/settings', async (req, res) => {
  const {
    schoolName,
    schoolTagline,
    schoolPhone,
    upiVpa,
    upiPayeeName,
    whatsappMode,
    whatsappPhoneNumberId,
    whatsappToken,
    clearWhatsappToken,
    autoFeeReminderEnabled,
    autoFeeReminderTime,
    feeReminderDaysBefore,
    feeReminderRepeatDays,
    skipRemindersOnHoliday,
    whatsappUseTemplates,
    whatsappTemplateFee,
    whatsappTemplateAbsent,
    whatsappTemplateAdmission,
    whatsappTemplateNotice,
  } = req.body || {};

  if (upiVpa !== undefined && upiVpa.trim() && !upiVpa.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid UPI ID (example: school@oksbi or 9876543210@ybl).' });
  }

  if (clearWhatsappToken) {
    db.prepare("UPDATE school_settings SET whatsapp_token = '' WHERE id = 1").run();
  }

  const updated = updateSchoolSettings({
    schoolName,
    schoolTagline,
    schoolPhone,
    upiVpa,
    upiPayeeName,
    whatsappMode,
    whatsappPhoneNumberId,
    whatsappToken,
    autoFeeReminderEnabled,
    autoFeeReminderTime,
    feeReminderDaysBefore,
    feeReminderRepeatDays,
    skipRemindersOnHoliday,
    whatsappUseTemplates,
    whatsappTemplateFee,
    whatsappTemplateAbsent,
    whatsappTemplateAdmission,
    whatsappTemplateNotice,
  });

  const sampleUpiLink = buildUpiLink({
    amount: 2500,
    studentName: 'Sample Student',
    billingMonth: 'Tuition Fee',
    invoiceId: 'TEST',
  });
  const testQrDataUrl = await QRCode.toDataURL(sampleUpiLink, { width: 180, margin: 1 });

  res.json({
    ok: true,
    settings: {
      schoolName: updated.school_name,
      schoolTagline: updated.school_tagline,
      schoolPhone: updated.school_phone,
      upiVpa: updated.upi_vpa,
      upiPayeeName: updated.upi_payee_name,
      whatsappMode: updated.whatsapp_mode,
      whatsappPhoneNumberId: updated.whatsapp_phone_number_id,
      hasWhatsappToken: Boolean(updated.whatsapp_token),
      autoFeeReminderEnabled: Boolean(updated.auto_fee_reminder_enabled),
      autoFeeReminderTime: updated.auto_fee_reminder_time,
      feeReminderDaysBefore: updated.fee_reminder_days_before,
      feeReminderRepeatDays: updated.fee_reminder_repeat_days,
      skipRemindersOnHoliday: Boolean(updated.skip_reminders_on_holiday),
      whatsappUseTemplates: Boolean(updated.whatsapp_use_templates),
      sampleUpiLink,
      testQrDataUrl,
    },
  });
});

app.post('/api/settings/test-whatsapp', async (req, res) => {
  const { phone, recipientName = 'Parent Test' } = req.body || {};
  if (!phone || String(phone).replace(/\D/g, '').length < 10) {
    return res.status(400).json({ error: 'Enter a valid 10-digit WhatsApp number to test.' });
  }
  const settings = getSchoolSettings();
  const waLog = await sendAutomatedWhatsApp({
    recipientName,
    recipientPhone: phone,
    category: 'notice',
    title: 'WhatsApp Integration Test',
    messageText: `Namaste! Yeh ${settings.school_name} ke automated portal se ek test WhatsApp message hai. Configured UPI ID: ${settings.upi_vpa}`,
    actionLabel: 'Test Verified',
    actionPayload: 'TEST-OK',
  });
  res.json({ ok: true, whatsappLog: waLog });
});

// Overview Stats
app.get('/api/overview', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const totalStudents = db.prepare('SELECT COUNT(*) AS cnt FROM students').get().cnt;
  const totalAdmissions = db.prepare('SELECT COUNT(*) AS cnt FROM admissions').get().cnt;
  const pendingFees = db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'pending'")
    .get();
  const paidFees = db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'paid'")
    .get();
  const absentToday = db
    .prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE date = ? AND status = 'A'")
    .get(today).cnt;
  const noticesCount = db.prepare('SELECT COUNT(*) AS cnt FROM notices').get().cnt;
  const whatsappCount = db.prepare('SELECT COUNT(*) AS cnt FROM whatsapp_logs').get().cnt;

  res.json({
    totalStudents,
    totalAdmissions,
    pendingFeesCount: pendingFees.cnt,
    pendingFeesAmount: pendingFees.total,
    paidFeesCount: paidFees.cnt,
    paidFeesAmount: paidFees.total,
    absentToday,
    noticesCount,
    whatsappCount,
    todayHoliday: checkHoliday(today),
  });
});

// ============================
// HOLIDAY CALENDAR & SUNDAY GUARD
// ============================
app.get('/api/holidays', (req, res) => {
  const { month } = req.query; // optional YYYY-MM
  const settings = getSchoolSettings();
  let rows;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    rows = db.prepare('SELECT * FROM holidays WHERE date LIKE ? ORDER BY date ASC').all(`${month}%`);
  } else {
    rows = db.prepare('SELECT * FROM holidays ORDER BY date ASC').all();
  }
  res.json({
    sundayHolidayEnabled: settings?.sunday_holiday_enabled !== 0,
    holidays: rows,
  });
});

app.get('/api/holidays/check', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  res.json({ date, ...checkHoliday(date) });
});

app.patch('/api/holidays/sunday-rule', (req, res) => {
  const enabled = req.body?.enabled ? 1 : 0;
  db.prepare('UPDATE school_settings SET sunday_holiday_enabled = ?, updated_at = ? WHERE id = 1').run(
    enabled,
    new Date().toISOString()
  );
  res.json({ sundayHolidayEnabled: Boolean(enabled) });
});

app.post('/api/holidays', async (req, res) => {
  const {
    startDate,
    endDate,
    title,
    type = 'festival',
    notifyParents = false,
  } = req.body || {};

  if (!startDate?.trim() || !title?.trim()) {
    return res.status(400).json({ error: 'Holiday date and festival/leave title are required.' });
  }

  const start = new Date(`${startDate.trim()}T00:00:00Z`);
  const end = endDate?.trim() ? new Date(`${endDate.trim()}T00:00:00Z`) : start;
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return res.status(400).json({ error: 'Invalid date or end date is before start date.' });
  }

  const diffDays = Math.round((end - start) / 86400000) + 1;
  if (diffDays > 60) {
    return res.status(400).json({ error: 'Holiday range cannot exceed 60 days at once.' });
  }

  const upsertHoliday = db.prepare(`
    INSERT INTO holidays (date, title, type, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET title = excluded.title, type = excluded.type
  `);

  const nowIso = new Date().toISOString();
  const savedDates = [];
  for (let i = 0; i < diffDays; i++) {
    const d = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    upsertHoliday.run(d, title.trim(), type, nowIso);
    savedDates.push(d);
  }

  let broadcastCount = 0;
  if (notifyParents) {
    const settings = getSchoolSettings();
    const schoolName = settings?.school_name || 'SVN Public School';
    const rangeLabel = savedDates.length > 1 ? `${savedDates[0]} to ${savedDates[savedDates.length - 1]}` : savedDates[0];
    const students = db.prepare('SELECT * FROM students').all();

    db.prepare(
      `INSERT INTO notices (title, body, audience, channel, recipients_count, created_at)
       VALUES (?, ?, 'All Parents', 'WhatsApp + Portal', ?, ?)`
    ).run(
      `Holiday Notice: ${title.trim()}`,
      `School will remain closed on ${rangeLabel} on account of ${title.trim()}. No classes or attendance alerts on holiday dates.`,
      students.length,
      nowIso
    );

    for (const st of students) {
      await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'notice',
        title: `Holiday Notice: ${title.trim()}`,
        messageText: `📢 ${title.trim()}\n${rangeLabel} ko ${schoolName} band rahega (Holiday). Sabhi parents dhyan dein.`,
        actionLabel: 'Holiday Calendar',
        actionPayload: rangeLabel,
      });
      broadcastCount++;
    }
  }

  res.status(201).json({ savedCount: savedDates.length, savedDates, broadcastCount });
});

app.delete('/api/holidays/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM holidays WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Holiday not found.' });
  db.prepare('DELETE FROM holidays WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ============================
// 01. ADMISSIONS AUTOMATION
// ============================
app.get('/api/admissions', (_req, res) => {
  const rows = db.prepare('SELECT * FROM admissions ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/admissions', async (req, res) => {
  const { studentName, className, parentName, parentWhatsapp, dob, previousSchool } = req.body || {};

  if (!studentName?.trim() || !className?.trim() || !parentName?.trim() || !parentWhatsapp?.trim()) {
    return res.status(400).json({ error: 'Student name, class, parent name, and WhatsApp number are required.' });
  }

  const digits = String(parentWhatsapp).replace(/\D/g, '');
  if (digits.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp mobile number.' });
  }

  // Generate sequential Application No like SVN-0147
  const latest = db.prepare('SELECT application_no FROM admissions ORDER BY id DESC LIMIT 1').get();
  let nextNum = 147;
  if (latest?.application_no) {
    const match = latest.application_no.match(/(\d+)$/);
    if (match) nextNum = Math.max(147, Number(match[1]) + 1);
  }
  const applicationNo = `SVN-${String(nextNum).padStart(4, '0')}`;
  const createdAt = new Date().toISOString();
  const normalizedPhone = normalizePhone(parentWhatsapp);

  const info = db
    .prepare(
      `INSERT INTO admissions (application_no, student_name, class_name, parent_name, parent_whatsapp, dob, previous_school, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', ?)`
    )
    .run(
      applicationNo,
      studentName.trim(),
      className.trim(),
      parentName.trim(),
      normalizedPhone,
      dob?.trim() || null,
      previousSchool?.trim() || null,
      createdAt
    );

  const admission = db.prepare('SELECT * FROM admissions WHERE id = ?').get(info.lastInsertRowid);

  // Instant automated WhatsApp confirmation
  const waLog = await sendAutomatedWhatsApp({
    recipientName: parentName.trim(),
    recipientPhone: normalizedPhone,
    category: 'admission',
    title: 'Admission Form Confirmed',
    messageText: `Admission form mil gaya! ✅\nStudent: ${studentName.trim()}\nClass: ${className.trim()}\nApplication No: ${applicationNo}\n\nHamara admission desk document verification ke liye jald hi sampark karega.`,
    actionLabel: `App No: ${applicationNo}`,
    actionPayload: applicationNo,
  });

  res.status(201).json({ admission, whatsappLog: waLog });
});

app.patch('/api/admissions/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const allowed = ['Submitted', 'Verified', 'Enrolled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid admission status.' });
  }

  const existing = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });

  db.prepare('UPDATE admissions SET status = ? WHERE id = ?').run(status, id);
  const updated = db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);

  const waLog = await sendAutomatedWhatsApp({
    recipientName: existing.parent_name,
    recipientPhone: existing.parent_whatsapp,
    category: 'admission',
    title: `Admission ${status}`,
    messageText: `Update for ${existing.student_name} (${existing.application_no}): Your admission status is now "${status}".`,
  });

  res.json({ admission: updated, whatsappLog: waLog });
});

app.post('/api/admissions/:id/enroll', async (req, res) => {
  const existing = db.prepare('SELECT * FROM admissions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });

  const monthlyFee = Math.max(0, Number(req.body?.monthlyFee || 2500));
  const section = req.body?.section?.trim() || 'A';

  // Generate next roll_no cleanly
  const maxRollRow = db.prepare('SELECT MAX(CAST(roll_no AS INTEGER)) AS max_roll FROM students').get();
  const rollNo = req.body?.rollNo?.trim() || String((maxRollRow?.max_roll || 1102) + 1);

  const dup = db
    .prepare('SELECT id FROM students WHERE roll_no = ? OR admission_no = ?')
    .get(rollNo, existing.application_no);
  if (dup) {
    return res.status(409).json({ error: `Student with Roll No ${rollNo} or Admission No ${existing.application_no} already exists.` });
  }

  const info = db
    .prepare(
      `INSERT INTO students (roll_no, admission_no, student_name, class_name, section, parent_name, parent_whatsapp, monthly_fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      rollNo,
      existing.application_no,
      existing.student_name,
      existing.class_name,
      section,
      existing.parent_name,
      existing.parent_whatsapp,
      monthlyFee
    );

  db.prepare("UPDATE admissions SET status = 'Enrolled' WHERE id = ?").run(existing.id);

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid);
  const waLog = await sendAutomatedWhatsApp({
    recipientName: student.parent_name,
    recipientPhone: student.parent_whatsapp,
    category: 'admission',
    title: 'Admission Enrolled',
    messageText: `Congratulations! ${student.student_name} is now officially enrolled in ${student.class_name}-${student.section}. Roll Number: ${student.roll_no}.`,
    actionLabel: `Roll No: ${student.roll_no}`,
    actionPayload: student.roll_no,
  });

  res.status(201).json({ student, whatsappLog: waLog });
});

// ============================
// STUDENTS DIRECTORY & MANAGEMENT
// ============================
app.get('/api/students', (req, res) => {
  const { className, search } = req.query;
  let query = `
    SELECT s.*,
      (SELECT COUNT(*) FROM fee_invoices f WHERE f.student_id = s.id AND f.status = 'pending') AS pending_invoices,
      (SELECT COALESCE(SUM(f.amount), 0) FROM fee_invoices f WHERE f.student_id = s.id AND f.status = 'pending') AS pending_amount
    FROM students s
    WHERE 1=1
  `;
  const params = [];
  if (className && className !== 'All') {
    query += ' AND s.class_name = ?';
    params.push(className);
  }
  if (search?.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (s.student_name LIKE ? OR s.roll_no LIKE ? OR s.parent_name LIKE ? OR s.parent_whatsapp LIKE ?)';
    params.push(term, term, term, term);
  }
  query += ' ORDER BY s.class_name ASC, CAST(s.roll_no AS INTEGER) ASC';
  const rows = db.prepare(query).all(...params);
  res.json(rows);
});

app.post('/api/students', (req, res) => {
  const {
    studentName,
    rollNo,
    className,
    section = 'A',
    parentName,
    parentWhatsapp,
    monthlyFee = 2500,
    createInitialFee = true,
    billingMonth = 'December 2026',
    dueDate = '2026-12-10',
  } = req.body || {};

  if (!studentName?.trim() || !className?.trim() || !parentName?.trim() || !parentWhatsapp?.trim()) {
    return res.status(400).json({ error: 'Student name, class, parent name, and WhatsApp number are required.' });
  }

  const digits = String(parentWhatsapp).replace(/\D/g, '');
  if (digits.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp number.' });
  }

  const maxRollRow = db.prepare('SELECT MAX(CAST(roll_no AS INTEGER)) AS max_roll FROM students').get();
  const finalRoll = rollNo?.trim() || String((maxRollRow?.max_roll || 1102) + 1);
  const existingRoll = db.prepare('SELECT id FROM students WHERE roll_no = ?').get(finalRoll);
  if (existingRoll) {
    return res.status(409).json({ error: `Roll Number ${finalRoll} already exists.` });
  }

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM students').get();
  const admissionNo = `SVN-${String(140 + countRow.cnt + 1).padStart(4, '0')}`;
  const normalizedPhone = normalizePhone(parentWhatsapp);
  const feeAmount = Math.max(0, Number(monthlyFee) || 2500);

  const info = db
    .prepare(
      `INSERT INTO students (roll_no, admission_no, student_name, class_name, section, parent_name, parent_whatsapp, monthly_fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      finalRoll,
      admissionNo,
      studentName.trim(),
      className.trim(),
      section.trim() || 'A',
      parentName.trim(),
      normalizedPhone,
      feeAmount
    );

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid);

  let createdInvoice = null;
  if (createInitialFee && feeAmount > 0) {
    const invInfo = db
      .prepare(
        `INSERT INTO fee_invoices (student_id, billing_month, due_date, amount, status)
         VALUES (?, ?, ?, ?, 'pending')`
      )
      .run(student.id, billingMonth.trim() || 'December 2026', dueDate || '2026-12-10', feeAmount);
    createdInvoice = db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(invInfo.lastInsertRowid);
  }

  res.status(201).json({ student, invoice: createdInvoice });
});

app.put('/api/students/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });

  const { studentName, className, section, parentName, parentWhatsapp, monthlyFee } = req.body || {};
  const normalizedPhone = parentWhatsapp ? normalizePhone(parentWhatsapp) : existing.parent_whatsapp;

  db.prepare(
    `UPDATE students
     SET student_name = ?, class_name = ?, section = ?, parent_name = ?, parent_whatsapp = ?, monthly_fee = ?
     WHERE id = ?`
  ).run(
    studentName?.trim() || existing.student_name,
    className?.trim() || existing.class_name,
    section?.trim() || existing.section,
    parentName?.trim() || existing.parent_name,
    normalizedPhone,
    monthlyFee !== undefined ? Math.max(0, Number(monthlyFee)) : existing.monthly_fee,
    existing.id
  );

  res.json(db.prepare('SELECT * FROM students WHERE id = ?').get(existing.id));
});

app.delete('/api/students/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });
  db.prepare('DELETE FROM students WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ============================
// 02. FEES, UPI & PDF RECEIPTS
// ============================
app.get('/api/fees', async (req, res) => {
  const { status, search } = req.query;
  let query = `
    SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
    FROM fee_invoices f
    JOIN students s ON s.id = f.student_id
    WHERE 1=1
  `;
  const params = [];

  if (status === 'pending' || status === 'paid') {
    query += ' AND f.status = ?';
    params.push(status);
  }
  if (search?.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (s.student_name LIKE ? OR s.roll_no LIKE ? OR s.parent_name LIKE ?)';
    params.push(term, term, term);
  }
  query += ' ORDER BY f.status ASC, s.roll_no ASC';

  const rows = db.prepare(query).all(...params);
  const enriched = await Promise.all(
    rows.map(async (row) => {
      const upiLink = buildUpiLink({
        amount: row.amount,
        studentName: row.student_name,
        billingMonth: row.billing_month,
        invoiceId: row.id,
      });
      const qrDataUrl = row.status === 'pending' ? await QRCode.toDataURL(upiLink, { width: 180, margin: 1 }) : null;
      const waText =
        row.status === 'pending'
          ? `Namaste ${row.parent_name}! ${row.student_name} (${row.class_name}) ki ${row.billing_month} fees ₹${row.amount.toLocaleString('en-IN')} due hai (Due Date: ${row.due_date}).\n\nUPI Link se pay karein:\n${upiLink}`
          : `Thank you! ${row.student_name} ki ${row.billing_month} fees ₹${row.amount.toLocaleString('en-IN')} paid ho chuki hai. Receipt No: ${row.receipt_no}`;
      return {
        ...row,
        upiLink,
        qrDataUrl,
        waMeUrl: buildWaMeUrl(row.parent_whatsapp, waText),
      };
    })
  );

  res.json(enriched);
});

app.post('/api/fees', async (req, res) => {
  const {
    targetType = 'student', // 'student' | 'class' | 'all'
    studentId,
    className,
    billingMonth,
    dueDate,
    amount,
    useStudentMonthlyFee = false,
    sendWhatsappReminder = false,
  } = req.body || {};

  if (!billingMonth?.trim() || !dueDate?.trim()) {
    return res.status(400).json({ error: 'Billing month / fee title and due date are required.' });
  }

  let targetStudents = [];
  if (targetType === 'student') {
    const st = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    if (!st) return res.status(404).json({ error: 'Selected student not found.' });
    targetStudents = [st];
  } else if (targetType === 'class') {
    if (!className?.trim()) return res.status(400).json({ error: 'Please select a class.' });
    targetStudents = db.prepare('SELECT * FROM students WHERE class_name = ?').all(className.trim());
  } else {
    targetStudents = db.prepare('SELECT * FROM students').all();
  }

  if (targetStudents.length === 0) {
    return res.status(400).json({ error: 'No students matched the selected target.' });
  }

  const insertInv = db.prepare(
    `INSERT INTO fee_invoices (student_id, billing_month, due_date, amount, status)
     VALUES (?, ?, ?, ?, 'pending')`
  );

  const created = [];
  const logs = [];
  for (const st of targetStudents) {
    const finalAmount = useStudentMonthlyFee ? st.monthly_fee : Number(amount);
    if (!finalAmount || finalAmount <= 0) continue;

    const info = insertInv.run(st.id, billingMonth.trim(), dueDate.trim(), finalAmount);
    const invId = info.lastInsertRowid;
    created.push(invId);

    if (sendWhatsappReminder) {
      const upiLink = buildUpiLink({
        amount: finalAmount,
        studentName: st.student_name,
        billingMonth: billingMonth.trim(),
        invoiceId: invId,
      });
      db.prepare('UPDATE fee_invoices SET reminder_count = 1, last_reminded_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        invId
      );
      const waLog = await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'fee_reminder',
        title: 'New Fee Generated',
        messageText: `Namaste! ${st.student_name} ki ${billingMonth.trim()} fees ₹${finalAmount.toLocaleString('en-IN')} generate hui hai (Due: ${dueDate.trim()}). Pay via UPI link below.`,
        actionLabel: `Pay ₹${finalAmount.toLocaleString('en-IN')} via UPI`,
        actionPayload: upiLink,
      });
      logs.push(waLog);
    }
  }

  res.status(201).json({ createdCount: created.length, latestLog: logs[0] || null });
});

app.delete('/api/fees/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Fee invoice not found.' });
  if (existing.status === 'paid') {
    return res.status(400).json({ error: 'Paid invoices cannot be deleted.' });
  }
  db.prepare('DELETE FROM fee_invoices WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

app.post('/api/fees/:id/remind', async (req, res) => {
  const invoice = db
    .prepare(
      `SELECT f.*, s.roll_no, s.student_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
  if (invoice.status === 'paid') return res.status(400).json({ error: 'Fee is already paid.' });

  const upiLink = buildUpiLink({
    amount: invoice.amount,
    studentName: invoice.student_name,
    billingMonth: invoice.billing_month,
    invoiceId: invoice.id,
  });

  const now = new Date().toISOString();
  db.prepare('UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = ? WHERE id = ?').run(
    now,
    invoice.id
  );

  const waLog = await sendAutomatedWhatsApp({
    recipientName: invoice.parent_name,
    recipientPhone: invoice.parent_whatsapp,
    category: 'fee_reminder',
    title: 'Auto Fee Reminder',
    messageText: `Namaste! ${invoice.student_name} ki ${invoice.billing_month} fees ₹${invoice.amount.toLocaleString('en-IN')} due hai (Due: ${invoice.due_date}). Pay directly via UPI link.`,
    actionLabel: `Pay ₹${invoice.amount.toLocaleString('en-IN')} via UPI`,
    actionPayload: upiLink,
  });

  res.json({ ok: true, whatsappLog: waLog });
});

app.post('/api/fees/remind-due', async (_req, res) => {
  const pending = db
    .prepare(
      `SELECT f.*, s.student_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.status = 'pending'`
    )
    .all();

  const now = new Date().toISOString();
  const logs = [];
  for (const invoice of pending) {
    const upiLink = buildUpiLink({
      amount: invoice.amount,
      studentName: invoice.student_name,
      billingMonth: invoice.billing_month,
      invoiceId: invoice.id,
    });
    db.prepare('UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = ? WHERE id = ?').run(
      now,
      invoice.id
    );
    const log = await sendAutomatedWhatsApp({
      recipientName: invoice.parent_name,
      recipientPhone: invoice.parent_whatsapp,
      category: 'fee_reminder',
      title: 'Scheduled Fee Reminder',
      messageText: `Namaste! ${invoice.student_name} ki ${invoice.billing_month} fees ₹${invoice.amount.toLocaleString('en-IN')} due hai. Tap below to pay via UPI.`,
      actionLabel: `Pay ₹${invoice.amount.toLocaleString('en-IN')} via UPI`,
      actionPayload: upiLink,
    });
    logs.push(log);
  }

  res.json({ count: logs.length, whatsappLogs: logs });
});

app.post('/api/fees/run-scheduler', async (req, res) => {
  const ignoreCooldown = Boolean(req.body?.ignoreCooldown);
  const result = await runScheduledFeeReminders({ force: true, ignoreCooldown });
  res.json(result);
});

app.post('/api/fees/:id/pay', async (req, res) => {
  const invoice = db
    .prepare(
      `SELECT f.*, s.roll_no, s.student_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
  if (invoice.status === 'paid') return res.status(400).json({ error: 'Invoice already paid.' });

  const txnRef = req.body?.upiTxnRef?.trim() || `UPI${Date.now().toString().slice(-8)}`;
  const receiptNo = `REC-SVN-${invoice.roll_no}-${String(invoice.id).padStart(3, '0')}`;
  const paidAt = new Date().toISOString();

  db.prepare(
    `UPDATE fee_invoices
     SET status = 'paid', upi_txn_ref = ?, receipt_no = ?, paid_at = ?
     WHERE id = ?`
  ).run(txnRef, receiptNo, paidAt, invoice.id);

  const receiptUrl = `/api/fees/${invoice.id}/receipt.pdf`;
  const waLog = await sendAutomatedWhatsApp({
    recipientName: invoice.parent_name,
    recipientPhone: invoice.parent_whatsapp,
    category: 'fee_receipt',
    title: 'Auto Fee Receipt',
    messageText: `Payment successful! ₹${invoice.amount.toLocaleString('en-IN')} received for ${invoice.student_name} (${invoice.billing_month}). Ref: ${txnRef}. Official PDF receipt attached.`,
    actionLabel: 'Download Receipt PDF',
    actionPayload: receiptUrl,
    attachmentName: `Fee_Receipt_${invoice.roll_no}.pdf`,
    attachmentUrl: receiptUrl,
  });

  const updated = db
    .prepare(
      `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(invoice.id);

  res.json({ invoice: updated, whatsappLog: waLog });
});

app.get('/api/fees/:id/receipt.pdf', (req, res) => {
  const row = db
    .prepare(
      `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Receipt not found.' });
  streamFeeReceiptPdf(res, row, row);
});

// ============================
// 03. ATTENDANCE & 10 AM ALERTS
// ============================
app.get('/api/attendance', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const className = req.query.className || 'Class 5';

  const students = db
    .prepare('SELECT * FROM students WHERE class_name = ? ORDER BY roll_no ASC')
    .all(className);

  const marks = db
    .prepare('SELECT * FROM attendance WHERE date = ?')
    .all(date);
  const markMap = new Map(marks.map((m) => [m.student_id, m]));

  const rows = students.map((st) => {
    const m = markMap.get(st.id);
    return {
      studentId: st.id,
      rollNo: st.roll_no,
      studentName: st.student_name,
      className: st.class_name,
      section: st.section,
      parentName: st.parent_name,
      parentWhatsapp: st.parent_whatsapp,
      status: m?.status || 'P',
      alertSent: Boolean(m?.alert_sent),
      markedAt: m?.marked_at || null,
    };
  });

  res.json({ date, className, holidayInfo: checkHoliday(date), students: rows });
});

app.post('/api/attendance', (req, res) => {
  const { date, records } = req.body || {};
  if (!date || !Array.isArray(records)) {
    return res.status(400).json({ error: 'Date and attendance records array are required.' });
  }

  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO attendance (student_id, date, status, marked_at, alert_sent)
    VALUES (?, ?, ?, ?, 0)
    ON CONFLICT(student_id, date) DO UPDATE SET
      status = excluded.status,
      marked_at = excluded.marked_at,
      alert_sent = CASE WHEN attendance.status != excluded.status THEN 0 ELSE attendance.alert_sent END
  `);

  for (const r of records) {
    if (r.status !== 'P' && r.status !== 'A') continue;
    upsert.run(r.studentId, date, r.status, now);
  }

  res.json({ ok: true, savedCount: records.length, date });
});

app.post('/api/attendance/send-absent-alerts', async (req, res) => {
  const date = req.body?.date || new Date().toISOString().slice(0, 10);
  const className = req.body?.className;
  const holidayInfo = checkHoliday(date);

  if (holidayInfo.isHoliday) {
    return res.json({
      holidayBlocked: true,
      holidayInfo,
      alertedCount: 0,
      whatsappLogs: [],
      message: `${date} ko "${holidayInfo.reason}" hai — is din koi bhi absentee WhatsApp message parents ko nahi jayega.`,
    });
  }

  let query = `
    SELECT a.id AS attendance_id, a.date, s.*
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    WHERE a.date = ? AND a.status = 'A' AND a.alert_sent = 0
  `;
  const params = [date];
  if (className) {
    query += ' AND s.class_name = ?';
    params.push(className);
  }

  const settings = getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const absentees = db.prepare(query).all(...params);
  const logs = [];

  for (const item of absentees) {
    const waLog = await sendAutomatedWhatsApp({
      recipientName: item.parent_name,
      recipientPhone: item.parent_whatsapp,
      category: 'attendance',
      title: 'Absentee Alert',
      messageText: `Namaste ${item.parent_name}, ${item.student_name} (${item.class_name}-${item.section}) aaj (${date}) ${schoolName} nahi aaye hain. Sab theek hai? Kripya reply karein.`,
      actionLabel: 'Reply to School Office',
      actionPayload: `ATTENDANCE-${item.roll_no}-${date}`,
    });
    db.prepare('UPDATE attendance SET alert_sent = 1 WHERE id = ?').run(item.attendance_id);
    logs.push(waLog);
  }

  res.json({ alertedCount: logs.length, whatsappLogs: logs });
});

// Exception-Only Attendance: List all absentees across classes for a date
app.get('/api/attendance/absentees', (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const settings = getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';

  const rows = db
    .prepare(
      `SELECT a.id AS attendance_id, a.date, a.reason, a.marked_at, a.alert_sent,
              s.id AS student_id, s.roll_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       WHERE a.date = ? AND a.status = 'A'
       ORDER BY s.class_name ASC, CAST(s.roll_no AS INTEGER) ASC`
    )
    .all(date)
    .map((row) => {
      const msg = `Namaste ${row.parent_name}, ${row.student_name} (${row.class_name}-${row.section}, Roll ${row.roll_no}) aaj (${date}) ${schoolName} me absent hain.${
        row.reason ? ` Note: ${row.reason}.` : ''
      } Sab theek hai? Kripya school office ko reply karein.`;
      return {
        ...row,
        waMeUrl: buildWaMeUrl(row.parent_whatsapp, msg),
      };
    });

  res.json({ date, holidayInfo: checkHoliday(date), absentees: rows });
});

// Exception-Only Attendance: Teacher enters ONLY absent students -> auto-sends WhatsApp to parents
app.post('/api/attendance/mark-absent', async (req, res) => {
  const {
    date = new Date().toISOString().slice(0, 10),
    studentIds = [],
    rollNumbersText = '',
    reason = '',
    autoSendWhatsapp = true,
  } = req.body || {};

  const holidayInfo = checkHoliday(date);
  if (holidayInfo.isHoliday) {
    return res.json({
      holidayBlocked: true,
      holidayInfo,
      markedCount: 0,
      alertedCount: 0,
      notFoundRolls: [],
      whatsappLogs: [],
      message: `${date} ko "${holidayInfo.reason}" hai — chhuti wale din kisi bhi bache ke parents ko absentee message nahi bheja jaata.`,
    });
  }

  const targetStudentsMap = new Map();
  const notFoundRolls = [];

  if (Array.isArray(studentIds) && studentIds.length > 0) {
    for (const sid of studentIds) {
      const st = db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
      if (st) targetStudentsMap.set(st.id, st);
    }
  }

  if (rollNumbersText && rollNumbersText.trim()) {
    const tokens = rollNumbersText
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (const token of tokens) {
      const st = db.prepare('SELECT * FROM students WHERE roll_no = ?').get(token);
      if (st) targetStudentsMap.set(st.id, st);
      else notFoundRolls.push(token);
    }
  }

  const targetStudents = Array.from(targetStudentsMap.values());
  if (targetStudents.length === 0) {
    return res.status(400).json({
      error:
        notFoundRolls.length > 0
          ? `Roll number(s) not found: ${notFoundRolls.join(', ')}`
          : 'Please select at least one absent student or enter Roll Number(s).',
    });
  }

  const now = new Date().toISOString();
  const settings = getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const cleanReason = String(reason || '').trim();

  const upsertAbsent = db.prepare(`
    INSERT INTO attendance (student_id, date, status, reason, marked_at, alert_sent)
    VALUES (?, ?, 'A', ?, ?, ?)
    ON CONFLICT(student_id, date) DO UPDATE SET
      status = 'A',
      reason = excluded.reason,
      marked_at = excluded.marked_at,
      alert_sent = CASE WHEN excluded.alert_sent = 1 THEN 1 ELSE attendance.alert_sent END
  `);

  const logs = [];
  for (const st of targetStudents) {
    upsertAbsent.run(st.id, date, cleanReason, now, autoSendWhatsapp ? 1 : 0);

    if (autoSendWhatsapp) {
      const waLog = await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'attendance',
        title: 'Absentee Alert',
        messageText: `Namaste ${st.parent_name}, ${st.student_name} (${st.class_name}-${st.section}, Roll ${st.roll_no}) aaj (${date}) ${schoolName} nahi aaye hain.${
          cleanReason ? `\nNote: ${cleanReason}` : ''
        }\nSab theek hai? Kripya reply karein.`,
        actionLabel: 'Reply to School Office',
        actionPayload: `ATTENDANCE-${st.roll_no}-${date}`,
      });
      logs.push(waLog);
    }
  }

  res.status(201).json({
    markedCount: targetStudents.length,
    alertedCount: logs.length,
    notFoundRolls,
    whatsappLogs: logs,
  });
});

// Undo / Mark a student Present
app.post('/api/attendance/mark-present', (req, res) => {
  const { studentId, date = new Date().toISOString().slice(0, 10) } = req.body || {};
  if (!studentId) return res.status(400).json({ error: 'studentId is required.' });
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO attendance (student_id, date, status, reason, marked_at, alert_sent)
    VALUES (?, ?, 'P', '', ?, 0)
    ON CONFLICT(student_id, date) DO UPDATE SET
      status = 'P',
      reason = '',
      marked_at = excluded.marked_at,
      alert_sent = 0
  `).run(studentId, date, now);

  res.json({ ok: true });
});

// ============================
// 04. RESULTS & REPORT CARD PDF
// ============================
app.get('/api/results', (req, res) => {
  const rollNo = req.query.rollNo?.trim();
  if (!rollNo) {
    const all = db
      .prepare(
        `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
         FROM exam_results r
         JOIN students s ON s.id = r.student_id
         ORDER BY s.roll_no ASC`
      )
      .all()
      .map((row) => ({ ...row, subjects: JSON.parse(row.subjects_json) }));
    return res.json(all);
  }

  const row = db
    .prepare(
      `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
       FROM exam_results r
       JOIN students s ON s.id = r.student_id
       WHERE s.roll_no = ?`
    )
    .get(rollNo);

  if (!row) {
    return res.status(404).json({ error: `No result found for Roll Number ${rollNo}. Try 1042 or 1041.` });
  }

  res.json({
    ...row,
    subjects: JSON.parse(row.subjects_json),
    pdfUrl: `/api/results/${encodeURIComponent(row.roll_no)}/report-card.pdf`,
  });
});

app.get('/api/results/:rollNo/report-card.pdf', (req, res) => {
  const row = db
    .prepare(
      `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
       FROM exam_results r
       JOIN students s ON s.id = r.student_id
       WHERE s.roll_no = ?`
    )
    .get(req.params.rollNo);

  if (!row) return res.status(404).json({ error: 'Report card not found.' });
  streamReportCardPdf(res, row, row);
});

// ============================
// 05. NOTICES & BROADCASTS
// ============================
app.get('/api/notices', (_req, res) => {
  const rows = db.prepare('SELECT * FROM notices ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/notices', async (req, res) => {
  const { title, body, audience = 'All Parents', channel = 'WhatsApp + Portal' } = req.body || {};
  if (!title?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Notice title and message body are required.' });
  }

  let targetStudents;
  if (audience === 'All Parents') {
    targetStudents = db.prepare('SELECT * FROM students').all();
  } else {
    targetStudents = db.prepare('SELECT * FROM students WHERE class_name = ?').all(audience);
  }

  const createdAt = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO notices (title, body, audience, channel, recipients_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(title.trim(), body.trim(), audience, channel, targetStudents.length, createdAt);

  const notice = db.prepare('SELECT * FROM notices WHERE id = ?').get(info.lastInsertRowid);

  // Broadcast summary + per-parent WhatsApp log
  const logs = [];
  for (const st of targetStudents) {
    const waLog = await sendAutomatedWhatsApp({
      recipientName: st.parent_name,
      recipientPhone: st.parent_whatsapp,
      category: 'notice',
      title: `School Notice: ${title.trim()}`,
      messageText: `📢 ${title.trim()}\n${body.trim()}\n— SVN Public School`,
      actionLabel: audience,
      actionPayload: `NOTICE-${notice.id}`,
    });
    logs.push(waLog);
  }

  res.status(201).json({ notice, broadcastCount: logs.length, latestLog: logs[0] || null });
});

// ============================
// WHATSAPP LOGS & ADMIN AUTH
// ============================
app.get('/api/whatsapp-logs', (req, res) => {
  const limit = Math.min(100, Number(req.query.limit || 40));
  const rows = db
    .prepare('SELECT * FROM whatsapp_logs ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((row) => ({
      ...row,
      wa_me_url: buildWaMeUrl(row.recipient_phone, `${row.title}\n\n${row.message_text}`),
    }));
  res.json(rows);
});

app.post('/api/admin/verify', (req, res) => {
  const expected = process.env.ADMIN_PASSCODE || 'svn2026';
  const provided = String(req.body?.passcode || '');
  if (provided === expected) {
    return res.json({ authorized: true });
  }
  return res.status(401).json({ authorized: false, error: 'Invalid office passcode. Hint: svn2026' });
});

// Serve built client in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`SVN Public School API & Portal running on:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  Network: http://${net.address}:${PORT}`);
      }
    }
  }
  startDailyFeeScheduler();
});
