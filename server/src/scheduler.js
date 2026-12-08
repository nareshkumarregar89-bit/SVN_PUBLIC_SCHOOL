import { db, getSchoolSettings, checkHoliday, pruneExpiredAuthRecords } from './db.js';
import { syncRecordToFirestore } from './firebase.js';
import { buildUpiLink, sendAutomatedWhatsApp } from './whatsapp.js';
import { sendPushNotification } from './push.js';

function getLocalTodayAndHHMM() {
  const now = new Date();
  const tz = process.env.SCHOOL_TIMEZONE || 'Asia/Kolkata';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  const hh = get('hour') === '24' ? '00' : get('hour');
  return { today: `${get('year')}-${get('month')}-${get('day')}`, hhmm: `${hh}:${get('minute')}` };
}

/**
 * Evaluates pending fee invoices against due-date window and anti-spam cooldown,
 * skipping holidays when configured, and dispatches WhatsApp UPI reminders.
 */
export async function runScheduledFeeReminders({ force = false, ignoreCooldown = false } = {}) {
  const settings = await getSchoolSettings();
  const { today } = getLocalTodayAndHHMM();

  if (!force && !settings.auto_fee_reminder_enabled) {
    return { skipped: true, reason: 'Scheduler disabled in settings.', sentCount: 0, skippedCooldownCount: 0 };
  }

  const holidayInfo = await checkHoliday(today);
  if (settings.skip_reminders_on_holiday && holidayInfo.isHoliday && !force) {
    const summary = `${today}: Skipped (${holidayInfo.reason})`;
    await db.prepare(
      'UPDATE school_settings SET last_fee_scheduler_date = ?, last_fee_scheduler_summary = ? WHERE id = 1'
    ).run(today, summary);
    const updatedSettings = await getSchoolSettings();
    if (updatedSettings) await syncRecordToFirestore('school_settings', 1, updatedSettings);
    return {
      skipped: true,
      holidayBlocked: true,
      holidayInfo,
      reason: `Skipped today because of holiday: ${holidayInfo.reason}`,
      sentCount: 0,
      skippedCooldownCount: 0,
    };
  }

  const daysBefore = Number(settings.fee_reminder_days_before ?? 3);
  const repeatDays = Math.max(1, Number(settings.fee_reminder_repeat_days ?? 5));

  const pendingInvoices = await db
    .prepare(
      `SELECT f.*, s.roll_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f
       JOIN students s ON s.id = f.student_id
       WHERE f.status = 'pending'`
    )
    .all();

  const todayMs = new Date(`${today}T00:00:00Z`).getTime();
  const logs = [];
  let skippedNotDueYet = 0;
  let skippedCooldownCount = 0;

  for (const inv of pendingInvoices) {
    const dueMs = new Date(`${inv.due_date}T00:00:00Z`).getTime();
    const daysUntilDue = Math.round((dueMs - todayMs) / 86400000);

    // Only remind if due within `daysBefore` days, due today, or overdue
    if (daysUntilDue > daysBefore) {
      skippedNotDueYet++;
      continue;
    }

    // Anti-spam cooldown check
    if (!ignoreCooldown && inv.last_reminded_at) {
      const lastDate = inv.last_reminded_at.slice(0, 10);
      const lastMs = new Date(`${lastDate}T00:00:00Z`).getTime();
      const daysSinceLast = Math.floor((todayMs - lastMs) / 86400000);
      if (daysSinceLast < repeatDays) {
        skippedCooldownCount++;
        continue;
      }
    }

    const upiLink = await buildUpiLink({
      amount: inv.amount,
      studentName: inv.student_name,
      billingMonth: inv.billing_month,
      invoiceId: inv.id,
    });

    const dueLabel =
      daysUntilDue < 0
        ? `Overdue by ${Math.abs(daysUntilDue)} day(s)`
        : daysUntilDue === 0
          ? 'Due TODAY'
          : `Due in ${daysUntilDue} day(s) (${inv.due_date})`;

    await db.prepare('UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      inv.id
    );
    const updatedInv = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(inv.id);
    if (updatedInv) void syncRecordToFirestore('fee_invoices', inv.id, updatedInv);

    const waLog = await sendAutomatedWhatsApp({
      recipientName: inv.parent_name,
      recipientPhone: inv.parent_whatsapp,
      category: 'fee_reminder',
      title: 'Auto Fee Reminder',
      messageText: `Namaste ${inv.parent_name}! ${inv.student_name} (${inv.class_name}-${inv.section}) ki ${inv.billing_month} fees ₹${inv.amount.toLocaleString('en-IN')} ${dueLabel}. Pay instantly via UPI link below.`,
      actionLabel: `Pay ₹${inv.amount.toLocaleString('en-IN')} via UPI`,
      actionPayload: upiLink,
      templateName: settings.whatsapp_template_fee || 'fee_reminder_upi',
      templateParams: [
        inv.parent_name,
        inv.student_name,
        inv.billing_month,
        `₹${inv.amount.toLocaleString('en-IN')}`,
        inv.due_date,
        upiLink,
      ],
    });
    void sendPushNotification({
      title: `Fee Reminder: ${inv.student_name}`,
      body: `${inv.billing_month} fees ₹${inv.amount.toLocaleString('en-IN')} (${dueLabel}).`,
      url: '/',
      studentId: inv.student_id,
      tag: `fee-${inv.id}`,
    });
    logs.push(waLog);
  }

  const summary = `${today}: Sent ${logs.length} reminder(s), ${skippedCooldownCount} in cooldown, ${skippedNotDueYet} not yet due`;
  await db.prepare(
    'UPDATE school_settings SET last_fee_scheduler_date = ?, last_fee_scheduler_summary = ? WHERE id = 1'
  ).run(today, summary);
  const updatedSettings = await getSchoolSettings();
  if (updatedSettings) await syncRecordToFirestore('school_settings', 1, updatedSettings);

  return {
    skipped: false,
    sentCount: logs.length,
    skippedCooldownCount,
    skippedNotDueYet,
    summary,
    whatsappLogs: logs,
  };
}

let schedulerTimer = null;
let isSchedulerRunning = false;

/**
 * Starts the daily background timer checking every 60 seconds whether it is time
 * to automatically dispatch due fee reminders.
 */
export function startDailyFeeScheduler() {
  if (schedulerTimer) return schedulerTimer;

  const tick = async () => {
    if (isSchedulerRunning) return;
    isSchedulerRunning = true;
    try {
      await pruneExpiredAuthRecords();
      const settings = await getSchoolSettings();
      if (!settings?.auto_fee_reminder_enabled) return;

      const { today, hhmm } = getLocalTodayAndHHMM();
      if (settings.last_fee_scheduler_date === today) return;

      const targetTime = settings.auto_fee_reminder_time || '09:00';
      if (hhmm >= targetTime) {
        const result = await runScheduledFeeReminders({ force: false });
        console.log('[FeeScheduler]', result.summary || result.reason);
      }
    } catch (err) {
      console.error('[FeeScheduler] error:', err.message);
    } finally {
      isSchedulerRunning = false;
    }
  };

  schedulerTimer = setInterval(tick, 60_000);
  // Also run once 15s after boot (after WA Web auto-resumes) so no admin login is needed
  setTimeout(() => {
    void tick();
  }, 15_000);
  return schedulerTimer;
}
