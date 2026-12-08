import dotenv from 'dotenv';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __indexDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config();
dotenv.config({ path: path.resolve(__indexDir, '../.env') });
import QRCode from 'qrcode';
import {
  db,
  initDatabase,
  getSchoolSettings,
  updateSchoolSettings,
  checkHoliday,
  getRolePermissions,
  updateRolePermissions,
} from './db.js';
import {
  sendAutomatedWhatsApp,
  broadcastWhatsAppToStudents,
  isRealWhatsAppStatus,
  validateWebhookUrl,
  buildUpiLink,
  buildWaMeUrl,
  normalizePhone,
} from './whatsapp.js';
import {
  autoResumeWaWebIfConfigured,
  disconnectWaWebSession,
  getWaWebStatus,
  startWaWebSession,
} from './waWebManager.js';
import { streamFeeReceiptPdf, streamReportCardPdf } from './pdf.js';
import { runScheduledFeeReminders, startDailyFeeScheduler } from './scheduler.js';
import {
  attachAuth,
  requireAuth,
  requireRole,
  createSession,
  deleteSession,
  setSessionCookie,
  clearSessionCookie,
  teacherCanAccessClass,
  getParentChildren,
  sanitizeStudent,
  invalidateUserSessions,
  invalidateParentSessions,
  SESSION_COOKIE_NAME,
  parseCookies,
} from './auth.js';
import { hashPassword, verifyPassword, phoneLast10 } from './password.js';
import {
  getFirebaseStatus,
  restoreFromFirestoreIfEmpty,
  syncAllToFirestore,
  syncRecordToFirestore,
  deleteRecordFromFirestore,
} from './firebase.js';
import { ensureVapidKeys, sendPushNotification } from './push.js';

await initDatabase();
await restoreFromFirestoreIfEmpty();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4000);
const isProduction = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
if (!isProduction) {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
  allowedOrigins.add(`http://localhost:${PORT}`);
  allowedOrigins.add(`http://127.0.0.1:${PORT}`);
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (allowedOrigins.has(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1536kb' }));

// CSRF protection for cookie-authenticated state-changing requests
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const origin = req.headers.origin;
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const reqHost = req.get('host');
    if (originHost !== reqHost && !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME] && !req.headers['x-requested-with']) {
    return res.status(403).json({ error: 'Missing required CSRF verification header.' });
  }
  next();
});

app.use(attachAuth);

function createRateLimiter({ windowMs, max, keyFn, message }) {
  const hits = new Map();
  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, arr] of hits.entries()) {
      const fresh = arr.filter((ts) => ts > cutoff);
      if (fresh.length === 0) hits.delete(k);
      else hits.set(k, fresh);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  cleanupTimer.unref?.();

  return (req, res, next) => {
    const key = keyFn ? keyFn(req) : req.ip || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= max) {
      return res.status(429).json({ error: message || 'Too many requests. Please try again later.' });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const loginIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyFn: (req) => `ip:${req.ip}`,
  message: 'Too many login attempts from this IP. Please wait 15 minutes.',
});

const loginAccountLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: (req) =>
    `acc:${req.ip}:${String(req.body?.role || '')}:${String(req.body?.identifier || '').trim().toLowerCase()}`,
  message: 'Too many failed login attempts for this account. Please wait 15 minutes.',
});

const otpRequestLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyFn: (req) => `otp-req:${req.ip}`,
  message: 'Too many OTP requests. Please wait 15 minutes before trying again.',
});

const otpResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyFn: (req) => `otp-rst:${req.ip}`,
  message: 'Too many password reset attempts. Please wait 15 minutes.',
});

const admissionLimiter = createRateLimiter({
  windowMs: 30 * 60 * 1000,
  max: 5,
  keyFn: (req) => `adm:${req.ip}`,
  message: 'Too many admission submissions from this device. Please try again later.',
});

function getPortalUrl(req) {
  const envUrl = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  const host = req?.get?.('host') || '';
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1')) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    return `${proto}://${host}`;
  }
  return 'https://svn-public-school.onrender.com';
}

async function buildPublicConfig() {
  const s = await getSchoolSettings();
  const parentPerm = await getRolePermissions('parent');
  return {
    schoolName: s.school_name,
    schoolTagline: s.school_tagline,
    schoolPhone: s.school_phone,
    campusAddress: s.campus_address || 'Suras • svnpublic.school',
    academicYear: s.academic_year || '2026–27',
    heroBadge: s.hero_badge || 'Admissions Open • Session 2026–27',
    heroTitle: s.hero_title || s.school_name,
    heroSubtitle: s.hero_subtitle || 'Suras • Smart Automated Campus',
    heroDescription:
      s.hero_description ||
      'A smart school website & CRM that handles admissions, UPI fee receipts, 10 AM absentee alerts, homework, and role-based parent & teacher portals.',
    admissionsOpen: Boolean(s.admissions_open ?? 1) && Boolean(parentPerm.allowOnlineAdmission),
    showPublicResultLookup: false,
    showHolidaysPublic: Boolean(parentPerm.showHolidays),
    showNoticesPublic: Boolean(parentPerm.showNotices),
    principalName: s.principal_name || 'Dr. Mahendra Pratap Singh',
    principalMessage:
      s.principal_message ||
      'At SVN Public School, we blend strong moral values, disciplined academics, and modern digital tools so every child learns with confidence and parents stay connected effortlessly.',
    affiliationInfo: s.affiliation_info || 'Recognized Senior Secondary • Nursery to Class 10',
    establishedYear: s.established_year || '2009',
    schoolTimings: s.school_timings || '08:00 AM – 02:00 PM (Mon–Sat)',
    googleMapUrl: s.google_map_url || 'https://maps.google.com/?q=Suras+Rajasthan',
  };
}

// Health & Mode Check (WhatsApp connection details restricted to authenticated staff)
app.get('/api/health', async (req, res) => {
  const settings = await getSchoolSettings();
  const isStaff = req.auth?.authenticated && (req.auth.role === 'admin' || req.auth.role === 'teacher');
  if (!isStaff) {
    return res.json({
      ok: true,
      school: settings?.school_name || 'SVN Public School',
    });
  }
  const waWebStatus = getWaWebStatus();
  const waWebConfigured = settings?.whatsapp_mode === 'wa_web';
  const cloudConfigured =
    settings?.whatsapp_mode === 'cloud_api' &&
    Boolean(settings?.whatsapp_token?.trim() && settings?.whatsapp_phone_number_id?.trim());
  const webhookConfigured =
    settings?.whatsapp_mode === 'webhook' &&
    Boolean(settings?.whatsapp_webhook_url?.trim());
  res.json({
    ok: true,
    school: settings?.school_name || 'SVN Public School',
    whatsappMode: waWebConfigured ? 'wa_web' : cloudConfigured ? 'cloud_api' : webhookConfigured ? 'webhook' : 'simulator',
    waWebConnected: waWebStatus.status === 'connected',
    waWebStatus: waWebStatus.status,
    waWebPhone: waWebStatus.connectedPhone || '',
  });
});

// ============================
// CRM AUTHENTICATION & PORTAL BOOTSTRAP
// ============================
app.get('/api/auth/me', async (req, res) => {
  const publicConfig = await buildPublicConfig();
  if (!req.auth?.authenticated) {
    return res.json({
      authenticated: false,
      role: 'guest',
      user: null,
      permissions: await getRolePermissions('parent'),
      children: [],
      publicConfig,
    });
  }
  return res.json({
    authenticated: true,
    role: req.auth.role,
    user: req.auth.user,
    permissions: req.auth.permissions,
    children: req.auth.children || [],
    publicConfig,
  });
});

app.post('/api/auth/login', loginIpLimiter, loginAccountLimiter, async (req, res) => {
  const { role = 'admin', identifier = '', secret = '' } = req.body || {};
  const cleanId = String(identifier).trim();
  const cleanSecret = String(secret).trim();

  if (!cleanId || !cleanSecret) {
    return res.status(400).json({ error: 'Please enter both your login ID and password.' });
  }

  if (role === 'admin' || role === 'teacher') {
    const idDigits = phoneLast10(cleanId);
    const allRoleUsers = await db.prepare('SELECT * FROM users WHERE role = ?').all(role);
    const matched = allRoleUsers.find(
      (u) =>
        u.username.toLowerCase() === cleanId.toLowerCase() ||
        (idDigits.length === 10 && phoneLast10(u.phone) === idDigits)
    );

    if (!matched || !verifyPassword(cleanSecret, matched.password_hash)) {
      return res.status(401).json({
        error:
          role === 'admin'
            ? 'Invalid admin username or password.'
            : 'Invalid teacher username/phone or password.',
      });
    }
    if (!matched.is_active) {
      return res.status(403).json({ error: 'Your account has been deactivated by the school admin.' });
    }

    const { token } = await createSession({ role: matched.role, userId: matched.id });
    setSessionCookie(res, token, req);

    return res.json({
      ok: true,
      role: matched.role,
      user: {
        id: matched.id,
        username: matched.username,
        fullName: matched.full_name,
        role: matched.role,
        phone: matched.phone,
        assignedClassesText: matched.assigned_classes,
        subject: matched.subject,
      },
      permissions: matched.role === 'admin' ? { isAdmin: true } : await getRolePermissions('teacher'),
    });
  }

  if (role === 'parent') {
    const parentPerms = await getRolePermissions('parent');
    const allStudents = await db.prepare('SELECT * FROM students ORDER BY class_name ASC, CAST(roll_no AS INTEGER) ASC').all();
    const byUsername = allStudents.filter(
      (s) => s.parent_username && s.parent_username.trim().toLowerCase() === cleanId.toLowerCase()
    );
    const phone10 = phoneLast10(cleanId);
    const byPhone =
      byUsername.length === 0 && phone10.length === 10
        ? allStudents.filter((s) => phoneLast10(s.parent_whatsapp) === phone10)
        : [];

    const candidates = byUsername.length > 0 ? byUsername : byPhone;
    const matchedByUsername = byUsername.length > 0;

    if (candidates.length === 0) {
      return res.status(401).json({
        error: 'No student found with this Parent Username or 10-digit WhatsApp number.',
      });
    }

    const verifyParentSecret = (st) => {
      if (st.parent_password_hash && st.parent_password_hash.trim() !== '') {
        return verifyPassword(cleanSecret, st.parent_password_hash);
      }
      if (st.parent_pin && st.parent_pin.trim() !== '') {
        return st.parent_pin.trim() === cleanSecret;
      }
      if (parentPerms.allowRollNoParentLogin) {
        return st.roll_no.toLowerCase() === cleanSecret.toLowerCase();
      }
      return false;
    };

    const verifiedChildren = candidates.filter(verifyParentSecret);

    if (verifiedChildren.length === 0) {
      const anyConfigured = candidates.some(
        (st) => Boolean(st.parent_password_hash?.trim() || st.parent_pin?.trim())
      );
      if (!anyConfigured && !parentPerms.allowRollNoParentLogin) {
        return res.status(401).json({
          error:
            'Parent password is not set for this account yet. Use "Forgot Password" with your registered mobile number or ask School Admin.',
        });
      }
      return res.status(401).json({
        error: 'Incorrect Parent Username/Mobile or Password.',
      });
    }

    const primaryChild = verifiedChildren[0];
    const resolvedPhone10 = phoneLast10(primaryChild.parent_whatsapp);
    const sessionParentUsername = matchedByUsername ? primaryChild.parent_username.trim() : '';
    const sessionStudentId =
      !matchedByUsername && verifiedChildren.length === 1 && candidates.length > 1
        ? primaryChild.id
        : null;

    const scopedChildren = (
      matchedByUsername
        ? verifiedChildren
        : sessionStudentId
          ? [primaryChild]
          : verifiedChildren
    ).map(sanitizeStudent);

    const { token } = await createSession({
      role: 'parent',
      parentPhone: resolvedPhone10,
      parentName: primaryChild.parent_name,
      parentStudentId: sessionStudentId,
      parentUsername: sessionParentUsername,
    });
    setSessionCookie(res, token, req);

    return res.json({
      ok: true,
      role: 'parent',
      user: {
        id: `parent-${sessionParentUsername || resolvedPhone10}`,
        username: sessionParentUsername,
        fullName: primaryChild.parent_name,
        role: 'parent',
        phone: primaryChild.parent_whatsapp,
        childrenCount: scopedChildren.length,
      },
      children: scopedChildren,
      permissions: parentPerms,
    });
  }

  return res.status(400).json({ error: 'Unsupported login role.' });
});

app.post('/api/auth/parent-forgot-password/request', otpRequestLimiter, async (req, res) => {
  const { mobile = '' } = req.body || {};
  const phone10 = phoneLast10(mobile);
  if (phone10.length !== 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit registered parent mobile number.' });
  }

  const matched = await getParentChildren(phone10);
  const maskedPhone = `+91 ••••••${phone10.slice(-4)}`;
  if (matched.length === 0) {
    // Generic response prevents mobile number enumeration
    return res.json({
      ok: true,
      maskedPhone,
      expiresInMinutes: 10,
    });
  }

  const latestReset = await db
    .prepare('SELECT created_at FROM parent_password_resets WHERE phone_last10 = ? ORDER BY id DESC LIMIT 1')
    .get(phone10);
  if (latestReset && Date.now() - new Date(latestReset.created_at).getTime() < 60_000) {
    return res.status(429).json({
      error: 'Please wait 60 seconds before requesting another OTP.',
    });
  }

  const recentCount = await db
    .prepare('SELECT COUNT(*) AS cnt FROM parent_password_resets WHERE phone_last10 = ? AND created_at > ?')
    .get(phone10, new Date(Date.now() - 15 * 60 * 1000).toISOString()).cnt;
  if (recentCount >= 3) {
    return res.status(429).json({
      error: 'Too many OTP requests for this mobile number. Please wait 15 minutes.',
    });
  }

  const otp = crypto.randomInt(100000, 999999).toString();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

  await db.prepare('UPDATE parent_password_resets SET used = 1 WHERE phone_last10 = ? AND used = 0').run(phone10);
  await db.prepare(
    `INSERT INTO parent_password_resets (phone_last10, otp_hash, expires_at, attempts, used, created_at)
     VALUES (?, ?, ?, 0, 0, ?)`
  ).run(phone10, hashPassword(otp), expiresAt, now.toISOString());

  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const waLog = await sendAutomatedWhatsApp({
    recipientName: matched[0].parent_name,
    recipientPhone: matched[0].parent_whatsapp,
    category: 'notice',
    title: 'Parent Portal Password Reset OTP',
    messageText: `Namaste ${matched[0].parent_name}! Your ${schoolName} Parent Portal password reset OTP is ${otp}. Valid for 10 minutes. Do not share this code with anyone.`,
    actionLabel: 'OTP Verification',
    actionPayload: `OTP-${phone10.slice(-4)}`,
  });

  return res.json({
    ok: true,
    maskedPhone,
    deliveryMode: waLog.delivery_mode,
    expiresInMinutes: 10,
  });
});

app.post('/api/auth/parent-forgot-password/reset', otpResetLimiter, async (req, res) => {
  const { mobile = '', otp = '', newPassword = '' } = req.body || {};
  const phone10 = phoneLast10(mobile);
  const cleanOtp = String(otp).trim();
  const cleanPassword = String(newPassword).trim();

  if (phone10.length !== 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit registered mobile number.' });
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ error: 'Please enter the 6-digit OTP.' });
  }
  if (cleanPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const matched = await getParentChildren(phone10);
  if (matched.length === 0) {
    return res.status(400).json({ error: 'Invalid or expired OTP.' });
  }

  const resetRow = await db
    .prepare(
      `SELECT * FROM parent_password_resets
       WHERE phone_last10 = ? AND used = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(phone10);

  if (!resetRow) {
    return res.status(400).json({ error: 'No active OTP found. Please request a new OTP.' });
  }
  if (new Date(resetRow.expires_at) < new Date()) {
    await db.prepare('UPDATE parent_password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
    return res.status(400).json({ error: 'This OTP has expired. Please request a new OTP.' });
  }
  if (resetRow.attempts >= 5) {
    await db.prepare('UPDATE parent_password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
    return res.status(400).json({ error: 'Too many incorrect OTP attempts. Please request a new OTP.' });
  }

  if (!verifyPassword(cleanOtp, resetRow.otp_hash)) {
    await db.prepare('UPDATE parent_password_resets SET attempts = attempts + 1 WHERE id = ?').run(resetRow.id);
    return res.status(400).json({ error: 'Invalid OTP. Please check the 6-digit code and try again.' });
  }

  await db.prepare('UPDATE parent_password_resets SET used = 1 WHERE id = ?').run(resetRow.id);

  const newHash = hashPassword(cleanPassword);
  const updateStmt = db.prepare(
    "UPDATE students SET parent_password_hash = ?, parent_pin = '' WHERE id = ?"
  );
  for (const st of matched) {
    updateStmt.run(newHash, st.id);
    await invalidateParentSessions({
      studentId: st.id,
      phone10,
      username: st.parent_username || '',
    });
  }

  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  await sendAutomatedWhatsApp({
    recipientName: matched[0].parent_name,
    recipientPhone: matched[0].parent_whatsapp,
    category: 'notice',
    title: 'Parent Password Updated',
    messageText: `Namaste ${matched[0].parent_name}! Your ${schoolName} Parent Portal password has been reset successfully. You can now sign in with your registered mobile number or username.`,
    actionLabel: 'Password Reset Confirmed',
    actionPayload: `RESET-${phone10.slice(-4)}`,
  });

  return res.json({
    ok: true,
    accounts: matched.map((st) => ({
      studentName: st.student_name,
      rollNo: st.roll_no,
      parentUsername: st.parent_username || '',
    })),
  });
});

app.post('/api/auth/logout', async (req, res) => {
  if (req.auth?.token) {
    await deleteSession(req.auth.token);
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

app.post('/api/auth/change-password', requireRole('admin', 'teacher'), async (req, res) => {
  const { currentPassword = '', newPassword = '' } = req.body || {};
  if (String(newPassword).trim().length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.user.id);
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword.trim()), user.id);
  await invalidateUserSessions(user.id, req.auth.token);
  res.json({ ok: true });
});

// Public non-sensitive portal data
app.get('/api/public/portal', async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const publicConfig = await buildPublicConfig();
  const isAuthenticated = Boolean(req.auth?.authenticated && req.auth.role !== 'guest');

  const notices =
    isAuthenticated && publicConfig.showNoticesPublic
      ? await db.prepare("SELECT * FROM notices WHERE audience = 'All Parents' ORDER BY id DESC LIMIT 10").all()
      : [];
  const holidays = publicConfig.showHolidaysPublic
    ? await db.prepare('SELECT * FROM holidays ORDER BY date ASC').all()
    : [];
  const feeStructures = isAuthenticated
    ? await db.prepare('SELECT * FROM fee_structures ORDER BY id ASC').all()
    : [];
  const galleryItems = await db.prepare('SELECT * FROM gallery_items ORDER BY id DESC LIMIT 12').all();
  const teachersShowcase = await db
    .prepare("SELECT id, full_name, subject, assigned_classes FROM users WHERE role = 'teacher' AND is_active = 1 ORDER BY id ASC")
    .all();
  const transportRoutes = isAuthenticated
    ? await db.prepare('SELECT id, route_name, stops_text, monthly_fee FROM transport_routes ORDER BY id ASC').all()
    : [];

  let campusStats = null;
  if (isAuthenticated) {
    const classStrengthRows = await db
      .prepare(
        `SELECT class_name,
                COUNT(*) AS count,
                SUM(CASE WHEN LOWER(gender) = 'boy' THEN 1 ELSE 0 END) AS boys,
                SUM(CASE WHEN LOWER(gender) = 'girl' THEN 1 ELSE 0 END) AS girls
         FROM students
         GROUP BY class_name`
      )
      .all();
    const classOrder = ['Nursery', 'LKG', 'KG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    const classStrengths = [...classStrengthRows].sort((a, b) => {
      const ia = classOrder.indexOf(a.class_name);
      const ib = classOrder.indexOf(b.class_name);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
    const totalStudentsCount = classStrengths.reduce((acc, r) => acc + Number(r.count || 0), 0);
    const totalBoysCount = classStrengths.reduce((acc, r) => acc + Number(r.boys || 0), 0);
    const totalGirlsCount = classStrengths.reduce((acc, r) => acc + Number(r.girls || 0), 0);
    campusStats = {
      totalStudents: totalStudentsCount,
      totalClasses: classStrengths.length,
      boys: totalBoysCount,
      girls: totalGirlsCount,
      classStrengths,
    };
  }

  res.json({
    publicConfig,
    notices,
    holidays,
    feeStructures,
    galleryItems,
    teachersShowcase,
    transportRoutes,
    todayHoliday: await checkHoliday(today),
    campusStats,
  });
});

// ============================
// CRM ADMIN: USERS & PERMISSIONS MATRIX
// ============================
app.get('/api/crm/users', requireRole('admin'), async (_req, res) => {
  const rows = await db
    .prepare(
      `SELECT id, username, full_name, role, phone, assigned_classes, subject, is_active, created_at
       FROM users ORDER BY role ASC, id ASC`
    )
    .all();
  res.json(rows);
});

app.post('/api/crm/users', requireRole('admin'), async (req, res) => {
  const {
    username,
    fullName,
    role = 'teacher',
    phone = '',
    assignedClasses = 'Class 5',
    subject = '',
    password,
    isActive = true,
  } = req.body || {};

  if (!username?.trim() || !fullName?.trim() || !password?.trim()) {
    return res.status(400).json({ error: 'Username, full name, and password are required.' });
  }
  if (!['admin', 'teacher'].includes(role)) {
    return res.status(400).json({ error: 'Role must be admin or teacher.' });
  }
  if (password.trim().length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const dup = await db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(username.trim());
  if (dup) {
    return res.status(409).json({ error: `Username "${username.trim()}" already exists.` });
  }

  const nowIso = new Date().toISOString();
  const info = await db
    .prepare(
      `INSERT INTO users (username, full_name, role, phone, assigned_classes, subject, password_hash, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      username.trim(),
      fullName.trim(),
      role,
      phone.trim() ? normalizePhone(phone) : '',
      role === 'admin' ? 'All' : assignedClasses.trim() || 'All',
      subject.trim(),
      hashPassword(password.trim()),
      isActive ? 1 : 0,
      nowIso
    );

  const created = await db
    .prepare(
      'SELECT id, username, full_name, role, phone, assigned_classes, subject, is_active, created_at FROM users WHERE id = ?'
    )
    .get(info.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/crm/users/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });

  const { fullName, phone, assignedClasses, subject, isActive, password, role } = req.body || {};
  const nextRole = role === 'admin' || role === 'teacher' ? role : existing.role;

  // Prevent deactivating last active admin
  if (existing.role === 'admin' && isActive === false) {
    const activeAdmins = (await db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1").get())?.cnt ?? 0;
    if (activeAdmins <= 1) {
      return res.status(400).json({ error: 'At least one active Admin account must remain.' });
    }
  }

  const cleanNewPw = password ? String(password).trim() : '';
  if (cleanNewPw && cleanNewPw.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const nextHash = cleanNewPw ? hashPassword(cleanNewPw) : existing.password_hash;

  await db.prepare(
    `UPDATE users
     SET full_name = ?, role = ?, phone = ?, assigned_classes = ?, subject = ?, is_active = ?, password_hash = ?
     WHERE id = ?`
  ).run(
    fullName?.trim() || existing.full_name,
    nextRole,
    phone !== undefined ? (phone.trim() ? normalizePhone(phone) : '') : existing.phone,
    nextRole === 'admin' ? 'All' : assignedClasses?.trim() || existing.assigned_classes,
    subject !== undefined ? subject.trim() : existing.subject,
    isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active,
    nextHash,
    existing.id
  );

  if (isActive === false || cleanNewPw) {
    await invalidateUserSessions(existing.id, cleanNewPw && existing.id === req.auth.user.id ? req.auth.token : '');
  }

  const updated = await db
    .prepare(
      'SELECT id, username, full_name, role, phone, assigned_classes, subject, is_active, created_at FROM users WHERE id = ?'
    )
    .get(existing.id);
  res.json(updated);
});

app.delete('/api/crm/users/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });
  if (existing.id === req.auth.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own logged-in Admin account.' });
  }
  if (existing.role === 'admin') {
    const adminCount = (await db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'").get())?.cnt ?? 0;
    if (adminCount <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last Admin account.' });
    }
  }
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').run(existing.id);
  await db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

app.get('/api/crm/permissions', requireRole('admin'), async (_req, res) => {
  res.json({
    teacher: await getRolePermissions('teacher'),
    parent: await getRolePermissions('parent'),
  });
});

app.put('/api/crm/permissions/:role', requireRole('admin'), async (req, res) => {
  const { role } = req.params;
  if (role !== 'teacher' && role !== 'parent') {
    return res.status(400).json({ error: 'Role must be teacher or parent.' });
  }
  const updated = await updateRolePermissions(role, req.body || {});
  res.json({ ok: true, role, permissions: updated });
});

// ============================
// SCHOOL SETTINGS (ADMIN ONLY)
// ============================
app.get('/api/settings', requireRole('admin'), async (_req, res) => {
  const s = await getSchoolSettings();
  const sampleUpiLink = await buildUpiLink({
    amount: 2500,
    studentName: 'Sample Student',
    billingMonth: 'Tuition Fee',
    invoiceId: 'TEST',
  });
  const testQrDataUrl = await QRCode.toDataURL(sampleUpiLink, { width: 180, margin: 1 });
  const rawToken = s.whatsapp_token || '';
  const maskedToken = rawToken ? `••••••••${rawToken.slice(-6)}` : '';
  const rawWebhookSecret = s.whatsapp_webhook_secret || '';
  const maskedWebhookSecret = rawWebhookSecret ? `••••••••${rawWebhookSecret.slice(-4)}` : '';

  res.json({
    schoolName: s.school_name,
    schoolTagline: s.school_tagline,
    schoolPhone: s.school_phone,
    campusAddress: s.campus_address || 'Suras • svnpublic.school',
    academicYear: s.academic_year || '2026–27',
    heroBadge: s.hero_badge || 'Admissions Open • Session 2026–27',
    heroTitle: s.hero_title || s.school_name,
    heroSubtitle: s.hero_subtitle || 'Suras • Smart Automated Campus',
    heroDescription: s.hero_description || '',
    admissionsOpen: Boolean(s.admissions_open ?? 1),
    principalName: s.principal_name || 'Dr. Mahendra Pratap Singh',
    principalMessage: s.principal_message || '',
    affiliationInfo: s.affiliation_info || 'Recognized Senior Secondary • Nursery to Class 10',
    establishedYear: s.established_year || '2009',
    schoolTimings: s.school_timings || '08:00 AM – 02:00 PM (Mon–Sat)',
    googleMapUrl: s.google_map_url || 'https://maps.google.com/?q=Suras+Rajasthan',
    upiVpa: s.upi_vpa,
    upiPayeeName: s.upi_payee_name,
    whatsappMode: s.whatsapp_mode,
    whatsappPhoneNumberId: s.whatsapp_phone_number_id,
    hasWhatsappToken: Boolean(rawToken),
    maskedWhatsappToken: maskedToken,
    whatsappWebhookUrl: s.whatsapp_webhook_url || '',
    hasWhatsappWebhookSecret: Boolean(rawWebhookSecret),
    maskedWhatsappWebhookSecret: maskedWebhookSecret,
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

app.put('/api/settings', requireRole('admin'), async (req, res) => {
  const { upiVpa, whatsappWebhookUrl, googleMapUrl, clearWhatsappToken, clearWhatsappWebhookSecret } = req.body || {};

  if (upiVpa !== undefined && upiVpa.trim() && !upiVpa.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid UPI ID (example: school@oksbi or 9876543210@ybl).' });
  }

  if (whatsappWebhookUrl !== undefined && String(whatsappWebhookUrl).trim() !== '') {
    const check = await validateWebhookUrl(whatsappWebhookUrl, { resolveDns: true });
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }
  }

  if (googleMapUrl !== undefined && String(googleMapUrl).trim() !== '') {
    try {
      const parsedMap = new URL(String(googleMapUrl).trim());
      if (parsedMap.protocol !== 'https:' && parsedMap.protocol !== 'http:') {
        return res.status(400).json({ error: 'Google Map URL must start with https:// or http://.' });
      }
    } catch {
      return res.status(400).json({ error: 'Please enter a valid Google Map URL.' });
    }
  }

  if (clearWhatsappToken) {
    await db.prepare("UPDATE school_settings SET whatsapp_token = '' WHERE id = 1").run();
  }
  if (clearWhatsappWebhookSecret) {
    await db.prepare("UPDATE school_settings SET whatsapp_webhook_secret = '' WHERE id = 1").run();
  }

  const updated = await updateSchoolSettings(req.body || {});
  void syncRecordToFirestore('school_settings', 1, updated);

  const sampleUpiLink = await buildUpiLink({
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
      campusAddress: updated.campus_address,
      academicYear: updated.academic_year,
      heroBadge: updated.hero_badge,
      heroTitle: updated.hero_title,
      heroSubtitle: updated.hero_subtitle,
      heroDescription: updated.hero_description,
      admissionsOpen: Boolean(updated.admissions_open),
      upiVpa: updated.upi_vpa,
      upiPayeeName: updated.upi_payee_name,
      whatsappMode: updated.whatsapp_mode,
      whatsappPhoneNumberId: updated.whatsapp_phone_number_id,
      hasWhatsappToken: Boolean(updated.whatsapp_token),
      whatsappWebhookUrl: updated.whatsapp_webhook_url || '',
      hasWhatsappWebhookSecret: Boolean(updated.whatsapp_webhook_secret),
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

app.get('/api/firebase/status', requireRole('admin'), (_req, res) => {
  res.json(getFirebaseStatus());
});

app.post('/api/firebase/sync', requireRole('admin'), async (_req, res) => {
  const result = await syncAllToFirestore();
  if (!result.ok) {
    return res.status(400).json(result);
  }
  res.json(result);
});

app.get('/api/push/vapid-public-key', async (_req, res) => {
  const keys = await ensureVapidKeys();
  res.json({ publicKey: keys.publicKey });
});

app.post('/api/push/subscribe', async (req, res) => {
  const { subscription } = req.body || {};
  const endpoint = String(subscription?.endpoint || '').trim();
  if (!endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ error: 'Invalid push subscription.' });
  }

  const role = req.auth?.authenticated ? req.auth.role : 'guest';
  const userId = req.auth?.user?.id || null;
  const studentIdsJson = JSON.stringify(req.auth?.childIds || []);
  const nowIso = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, subscription_json, role, user_id, student_ids_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET
         subscription_json = excluded.subscription_json,
         role = excluded.role,
         user_id = excluded.user_id,
         student_ids_json = excluded.student_ids_json`
    )
    .run(endpoint, JSON.stringify(subscription), role, userId, studentIdsJson, nowIso);

  const saved = await db.prepare('SELECT * FROM push_subscriptions WHERE endpoint = ?').get(endpoint);
  if (saved) void syncRecordToFirestore('push_subscriptions', saved.id, saved);
  res.json({ ok: true });
});

app.post('/api/push/unsubscribe', async (req, res) => {
  const endpoint = String(req.body?.endpoint || '').trim();
  if (!endpoint) return res.json({ ok: true });
  const existing = await db.prepare('SELECT id FROM push_subscriptions WHERE endpoint = ?').get(endpoint);
  if (existing) {
    await db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(existing.id);
    void deleteRecordFromFirestore('push_subscriptions', existing.id);
  }
  res.json({ ok: true });
});

app.post('/api/settings/test-whatsapp', requireRole('admin'), async (req, res) => {
  const { phone, recipientName = 'Parent Test', useHelloWorld = false } = req.body || {};
  if (!phone || String(phone).replace(/\D/g, '').length < 10) {
    return res.status(400).json({ error: 'Enter a valid 10-digit WhatsApp number to test.' });
  }
  const settings = await getSchoolSettings();
  const waLog = await sendAutomatedWhatsApp({
    recipientName,
    recipientPhone: phone,
    category: 'notice',
    title: useHelloWorld ? 'Meta hello_world Template Test' : 'WhatsApp Integration Test',
    messageText: `Namaste! Yeh ${settings.school_name} ke automated portal se ek test WhatsApp message hai. Configured UPI ID: ${settings.upi_vpa}`,
    actionLabel: 'Test Verified',
    actionPayload: 'TEST-OK',
    templateName: useHelloWorld ? 'hello_world' : settings?.whatsapp_template_notice || 'school_notice',
    templateParams: useHelloWorld
      ? []
      : ['Integration Test', `WhatsApp portal active for ${settings.school_name}`, settings.school_name],
    templateLang: useHelloWorld ? 'en_US' : null,
    forceTemplate: Boolean(useHelloWorld),
  });
  res.json({ ok: true, whatsappLog: waLog });
});

// Role-Aware Overview Stats
app.get('/api/overview', async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const todayHoliday = await checkHoliday(today);
  const noticesCount = (await db.prepare('SELECT COUNT(*) AS cnt FROM notices').get())?.cnt ?? 0;

  if (!req.auth?.authenticated) {
    return res.json({
      role: 'guest',
      noticesCount,
      todayHoliday,
    });
  }

  if (req.auth.role === 'parent') {
    const childIds = req.auth.childIds || [];
    const placeholders = childIds.map(() => '?').join(',');
    const pendingFees = childIds.length
      ? await db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'pending' AND student_id IN (${placeholders})`
        )
        .get(...childIds)
      : { cnt: 0, total: 0 };
    const absentCount = childIds.length
      ? ((await db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM attendance WHERE status = 'A' AND student_id IN (${placeholders})`
        )
        .get(...childIds))?.cnt ?? 0)
      : 0;
    return res.json({
      role: 'parent',
      childrenCount: childIds.length,
      pendingFeesCount: pendingFees.cnt,
      pendingFeesAmount: pendingFees.total,
      absentCount,
      noticesCount,
      todayHoliday,
    });
  }

  if (req.auth.role === 'teacher') {
    const allStudents = await db.prepare('SELECT * FROM students').all();
    const scopedStudents = allStudents.filter((st) => teacherCanAccessClass(req.auth, st.class_name));
    const scopedIds = scopedStudents.map((s) => s.id);
    const placeholders = scopedIds.map(() => '?').join(',');
    const absentToday = scopedIds.length
      ? ((await db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM attendance WHERE date = ? AND status = 'A' AND student_id IN (${placeholders})`
        )
        .get(today, ...scopedIds))?.cnt ?? 0)
      : 0;

    let pendingFeesCount = 0;
    let pendingFeesAmount = 0;
    if (req.auth.permissions?.viewFees && scopedIds.length) {
      const pf = await db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'pending' AND student_id IN (${placeholders})`
        )
        .get(...scopedIds);
      pendingFeesCount = pf.cnt;
      pendingFeesAmount = pf.total;
    }

    return res.json({
      role: 'teacher',
      totalStudents: scopedStudents.length,
      absentToday,
      pendingFeesCount,
      pendingFeesAmount,
      noticesCount,
      todayHoliday,
    });
  }

  // Admin full overview
  const totalStudents = (await db.prepare('SELECT COUNT(*) AS cnt FROM students').get())?.cnt ?? 0;
  const totalTeachers = (await db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'teacher' AND is_active = 1").get())?.cnt ?? 0;
  const totalAdmissions = (await db.prepare('SELECT COUNT(*) AS cnt FROM admissions').get())?.cnt ?? 0;
  const pendingFees = await db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'pending'")
    .get();
  const paidFees = await db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM fee_invoices WHERE status = 'paid'")
    .get();
  const absentToday =
    (await db
      .prepare("SELECT COUNT(*) AS cnt FROM attendance WHERE date = ? AND status = 'A'")
      .get(today))?.cnt ?? 0;
  const whatsappCount = (await db.prepare('SELECT COUNT(*) AS cnt FROM whatsapp_logs').get())?.cnt ?? 0;

  res.json({
    role: 'admin',
    totalStudents,
    totalTeachers,
    totalAdmissions,
    pendingFeesCount: pendingFees.cnt,
    pendingFeesAmount: pendingFees.total,
    paidFeesCount: paidFees.cnt,
    paidFeesAmount: paidFees.total,
    absentToday,
    noticesCount,
    whatsappCount,
    todayHoliday,
  });
});

// ============================
// HOLIDAY CALENDAR & SUNDAY GUARD
// ============================
app.get('/api/holidays', async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewHolidays) {
    return res.status(403).json({ error: 'Holiday Calendar is hidden for Teachers by Admin.' });
  }
  if ((req.auth.role === 'parent' || req.auth.role === 'guest') && !req.auth.permissions?.showHolidays) {
    return res.status(403).json({ error: 'Holiday Calendar is currently hidden by School Admin.' });
  }

  const { month } = req.query;
  const settings = await getSchoolSettings();
  let rows;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    rows = await db.prepare('SELECT * FROM holidays WHERE date LIKE ? ORDER BY date ASC').all(`${month}%`);
  } else {
    rows = await db.prepare('SELECT * FROM holidays ORDER BY date ASC').all();
  }
  res.json({
    sundayHolidayEnabled: settings?.sunday_holiday_enabled !== 0,
    holidays: rows,
  });
});

app.get('/api/holidays/check', async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  res.json({ date, ...await checkHoliday(date) });
});

app.patch('/api/holidays/sunday-rule', requireAuth, async (req, res) => {
  if (req.auth.role !== 'admin' && !(req.auth.role === 'teacher' && req.auth.permissions?.manageHolidays)) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can change holiday rules.' });
  }
  const enabled = req.body?.enabled ? 1 : 0;
  await db.prepare('UPDATE school_settings SET sunday_holiday_enabled = ?, updated_at = ? WHERE id = 1').run(
    enabled,
    new Date().toISOString()
  );
  res.json({ sundayHolidayEnabled: Boolean(enabled) });
});

app.post('/api/holidays', requireAuth, async (req, res) => {
  if (req.auth.role !== 'admin' && !(req.auth.role === 'teacher' && req.auth.permissions?.manageHolidays)) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can add holidays.' });
  }

  const { startDate, endDate, title, type = 'festival', notifyParents = false } = req.body || {};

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
    const settings = await getSchoolSettings();
    const schoolName = settings?.school_name || 'SVN Public School';
    const rangeLabel = savedDates.length > 1 ? `${savedDates[0]} to ${savedDates[savedDates.length - 1]}` : savedDates[0];
    const students = await db.prepare('SELECT * FROM students').all();

    await db.prepare(
      `INSERT INTO notices (title, body, audience, channel, recipients_count, created_at)
       VALUES (?, ?, 'All Parents', 'WhatsApp + Portal', ?, ?)`
    ).run(
      `Holiday Notice: ${title.trim()}`,
      `School will remain closed on ${rangeLabel} on account of ${title.trim()}. No classes or attendance alerts on holiday dates.`,
      students.length,
      nowIso
    );

    const seenHolidayPhones = new Set();
    for (const st of students) {
      const p10 = phoneLast10(st.parent_whatsapp);
      if (p10 && seenHolidayPhones.has(p10)) continue;
      if (p10) seenHolidayPhones.add(p10);

      await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'notice',
        title: `Holiday Notice: ${title.trim()}`,
        messageText: `📢 ${title.trim()}\n${rangeLabel} ko ${schoolName} band rahega (Holiday). Sabhi parents dhyan dein.`,
        actionLabel: 'Holiday Calendar',
        actionPayload: rangeLabel,
        templateName: settings?.whatsapp_template_notice || 'school_notice',
        templateParams: [
          `Holiday Notice: ${title.trim()}`,
          `${rangeLabel} ko school band rahega (Holiday).`,
          schoolName,
        ],
      });
      broadcastCount++;
    }
  }

  res.status(201).json({ savedCount: savedDates.length, savedDates, broadcastCount });
});

app.delete('/api/holidays/:id', requireAuth, async (req, res) => {
  if (req.auth.role !== 'admin' && !(req.auth.role === 'teacher' && req.auth.permissions?.manageHolidays)) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can delete holidays.' });
  }
  const existing = await db.prepare('SELECT * FROM holidays WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Holiday not found.' });
  await db.prepare('DELETE FROM holidays WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ============================
// 01. ADMISSIONS AUTOMATION (CRM)
// ============================
app.get('/api/admissions', requireAuth, async (req, res) => {
  if (req.auth.role === 'admin' || (req.auth.role === 'teacher' && req.auth.permissions?.viewAdmissions)) {
    const rows = await db.prepare('SELECT * FROM admissions ORDER BY id DESC').all();
    return res.json(rows);
  }
  return res.status(403).json({ error: 'Only Admin or authorized staff can view admission applications.' });
});

app.post('/api/admissions', admissionLimiter, async (req, res) => {
  const publicConfig = await buildPublicConfig();
  if (req.auth.role !== 'admin' && !publicConfig.admissionsOpen) {
    return res.status(403).json({ error: 'Online admissions are currently closed by School Admin.' });
  }

  const { studentName, className, parentName, parentWhatsapp, dob, previousSchool } = req.body || {};

  if (!studentName?.trim() || !className?.trim() || !parentName?.trim() || !parentWhatsapp?.trim()) {
    return res.status(400).json({ error: 'Student name, class, parent name, and WhatsApp number are required.' });
  }

  const digits = String(resolvedPhoneRaw).replace(/\D/g, '');
  if (digits.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp mobile number.' });
  }

  const latest = await db.prepare('SELECT application_no FROM admissions ORDER BY id DESC LIMIT 1').get();
  let nextNum = 147;
  if (latest?.application_no) {
    const match = latest.application_no.match(/(\d+)$/);
    if (match) nextNum = Math.max(147, Number(match[1]) + 1);
  }
  const applicationNo = `SVN-${String(nextNum).padStart(4, '0')}`;
  const createdAt = new Date().toISOString();
  const normalizedPhone = normalizePhone(parentWhatsapp);

  const info = await db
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

  const admission = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('admissions', admission.id, admission);

  const settings = await getSchoolSettings();
  const waLog = await sendAutomatedWhatsApp({
    recipientName: parentName.trim(),
    recipientPhone: normalizedPhone,
    category: 'admission',
    title: 'Admission Form Confirmed',
    messageText: `Admission form mil gaya! ✅\nStudent: ${studentName.trim()}\nClass: ${className.trim()}\nApplication No: ${applicationNo}\n\nHamara admission desk document verification ke liye jald hi sampark karega.`,
    actionLabel: `App No: ${applicationNo}`,
    actionPayload: applicationNo,
    templateName: settings?.whatsapp_template_admission || 'admission_confirm',
    templateParams: [parentName.trim(), studentName.trim(), className.trim(), applicationNo],
  });

  res.status(201).json({ admission, whatsappLog: waLog });
});

app.put('/api/admissions/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });

  const { studentName, className, parentName, parentWhatsapp, dob, previousSchool, status } = req.body || {};
  await db.prepare(
    `UPDATE admissions
     SET student_name = ?, class_name = ?, parent_name = ?, parent_whatsapp = ?, dob = ?, previous_school = ?, status = ?
     WHERE id = ?`
  ).run(
    studentName?.trim() || existing.student_name,
    className?.trim() || existing.class_name,
    parentName?.trim() || existing.parent_name,
    parentWhatsapp ? normalizePhone(parentWhatsapp) : existing.parent_whatsapp,
    dob !== undefined ? dob?.trim() || null : existing.dob,
    previousSchool !== undefined ? previousSchool?.trim() || null : existing.previous_school,
    status || existing.status,
    existing.id
  );
  const updatedAdmission = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(existing.id);
  void syncRecordToFirestore('admissions', existing.id, updatedAdmission);
  res.json(updatedAdmission);
});

app.patch('/api/admissions/:id/status', requireRole('admin'), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const allowed = ['Submitted', 'Verified', 'Enrolled', 'Rejected'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid admission status.' });
  }

  const existing = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });

  await db.prepare('UPDATE admissions SET status = ? WHERE id = ?').run(status, id);
  const updated = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(id);
  void syncRecordToFirestore('admissions', updated.id, updated);

  const waLog = await sendAutomatedWhatsApp({
    recipientName: existing.parent_name,
    recipientPhone: existing.parent_whatsapp,
    category: 'admission',
    title: `Admission ${status}`,
    messageText: `Update for ${existing.student_name} (${existing.application_no}): Your admission status is now "${status}".`,
  });

  res.json({ admission: updated, whatsappLog: waLog });
});

app.post('/api/admissions/:id/enroll', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });

  const monthlyFee = Math.max(0, Number(req.body?.monthlyFee || 2500));
  const section = req.body?.section?.trim() || 'A';

  const maxRollRow = await db.prepare('SELECT MAX(CAST(roll_no AS INTEGER)) AS max_roll FROM students').get();
  const rollNo = req.body?.rollNo?.trim() || String((maxRollRow?.max_roll || 1102) + 1);

  const dup = await db
    .prepare('SELECT id FROM students WHERE roll_no = ? OR admission_no = ?')
    .get(rollNo, existing.application_no);
  if (dup) {
    return res.status(409).json({ error: `Student with Roll No ${rollNo} or Admission No ${existing.application_no} already exists.` });
  }

  const info = await db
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

  await db.prepare("UPDATE admissions SET status = 'Enrolled' WHERE id = ?").run(existing.id);

  const student = await db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('admissions', existing.id, { ...existing, status: 'Enrolled' });
  void syncRecordToFirestore('students', student.id, student);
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

app.delete('/api/admissions/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM admissions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Admission record not found.' });
  await db.prepare('DELETE FROM admissions WHERE id = ?').run(existing.id);
  void deleteRecordFromFirestore('admissions', existing.id);
  res.json({ ok: true });
});

// ============================
// STUDENTS DIRECTORY & MANAGEMENT
// ============================
app.get('/api/students', requireAuth, async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewStudents) {
    return res.status(403).json({ error: 'Students directory is hidden for Teachers by Admin.' });
  }

  const { className, search, gender, category } = req.query;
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
  if (gender && gender !== 'All') {
    query += ' AND LOWER(s.gender) = LOWER(?)';
    params.push(gender);
  }
  if (category && category !== 'All') {
    query += ' AND UPPER(s.category) = UPPER(?)';
    params.push(category);
  }
  if (search?.trim()) {
    const term = `%${search.trim()}%`;
    query += ` AND (
      s.student_name LIKE ? OR s.roll_no LIKE ? OR s.sr_no LIKE ? OR s.admission_no LIKE ?
      OR s.parent_name LIKE ? OR s.father_name LIKE ? OR s.mother_name LIKE ?
      OR s.parent_whatsapp LIKE ? OR s.father_mobile LIKE ? OR s.caste LIKE ? OR s.address LIKE ?
    )`;
    params.push(term, term, term, term, term, term, term, term, term, term, term);
  }
  query += ' ORDER BY s.class_name ASC, CAST(s.roll_no AS INTEGER) ASC';
  let rows = await db.prepare(query).all(...params);
  const classOrder = ['Nursery', 'LKG', 'KG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  rows.sort((a, b) => {
    const ia = classOrder.indexOf(a.class_name);
    const ib = classOrder.indexOf(b.class_name);
    if (ia !== ib) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return Number(a.roll_no || 0) - Number(b.roll_no || 0);
  });

  if (req.auth.role === 'teacher') {
    rows = rows.filter((r) => teacherCanAccessClass(req.auth, r.class_name));
  } else if (req.auth.role === 'parent') {
    const allowedIds = new Set(req.auth.childIds || []);
    rows = rows.filter((r) => allowedIds.has(r.id));
  }

  res.json(rows.map(sanitizeStudent));
});

app.post('/api/students', requireAuth, async (req, res) => {
  const canTeacherAdd = req.auth.role === 'teacher' && req.auth.permissions?.addEditStudents;
  if (req.auth.role !== 'admin' && !canTeacherAdd) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can add students.' });
  }

  const {
    srNo = '',
    studentName,
    rollNo,
    gender = '',
    dob = '',
    className,
    section = 'NA',
    category = '',
    caste = '',
    contactNo = '',
    fatherName = '',
    fatherMobile = '',
    fatherOccupation = '',
    motherName = '',
    motherMobile = '',
    motherOccupation = '',
    email = '',
    address = '',
    city = '',
    admissionDate = '',
    parentName,
    parentWhatsapp,
    monthlyFee = 2500,
    parentPin = '',
    parentUsername = '',
    parentPassword = '',
    sendCredentialsWhatsapp = false,
    createInitialFee = true,
    billingMonth = 'December 2026',
    dueDate = '2026-12-10',
  } = req.body || {};

  const resolvedParentName = (parentName || fatherName || motherName || '').trim();
  const resolvedPhoneRaw = (parentWhatsapp || contactNo || fatherMobile || motherMobile || '').trim();

  if (!studentName?.trim() || !className?.trim() || !resolvedParentName || !resolvedPhoneRaw) {
    return res.status(400).json({ error: 'Student name, class, parent/father name, and WhatsApp/contact number are required.' });
  }

  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, className.trim())) {
    return res.status(403).json({ error: `You can only add students to your assigned classes.` });
  }

  const digits = String(resolvedPhoneRaw).replace(/\D/g, '');
  if (digits.length < 10) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit WhatsApp number.' });
  }

  const isAdminUser = req.auth.role === 'admin';
  const cleanParentUsername = isAdminUser ? String(parentUsername || '').trim() : '';
  const cleanParentPassword = isAdminUser ? String(parentPassword || '').trim() : '';

  if (cleanParentUsername) {
    if (/\s/.test(cleanParentUsername)) {
      return res.status(400).json({ error: 'Parent Username cannot contain spaces.' });
    }
    const dupUsername = await db
      .prepare('SELECT id FROM students WHERE LOWER(parent_username) = LOWER(?)')
      .get(cleanParentUsername);
    if (dupUsername) {
      return res.status(409).json({ error: `Parent Username "${cleanParentUsername}" is already assigned to another student.` });
    }
    if (!cleanParentPassword && !String(parentPin || '').trim()) {
      return res.status(400).json({ error: 'Please enter a Parent Password (min 6 characters) along with the Parent Username.' });
    }
  }
  if (cleanParentPassword && cleanParentPassword.length < 6) {
    return res.status(400).json({ error: 'Parent Password must be at least 6 characters.' });
  }

  const maxRollRow = await db.prepare('SELECT MAX(CAST(roll_no AS INTEGER)) AS max_roll FROM students').get();
  const finalRoll = rollNo?.trim() || String((maxRollRow?.max_roll || 1102) + 1);
  const existingRoll = await db.prepare('SELECT id FROM students WHERE roll_no = ?').get(finalRoll);
  if (existingRoll) {
    return res.status(409).json({ error: `Roll Number ${finalRoll} already exists.` });
  }

  const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM students').get();
  const cleanSrNo = String(srNo || '').trim();
  const admissionNo = cleanSrNo || `SVN-${String(140 + countRow.cnt + 1).padStart(4, '0')}`;
  const normalizedPhone = normalizePhone(resolvedPhoneRaw);
  const feeAmount = Math.max(0, Number(monthlyFee) || 2500);
  const passwordHash = cleanParentPassword ? hashPassword(cleanParentPassword) : '';

  const info = await db
    .prepare(
      `INSERT INTO students (
         sr_no, roll_no, admission_no, student_name, gender, dob, class_name, section,
         category, caste, contact_no, father_name, father_mobile, father_occupation,
         mother_name, mother_mobile, mother_occupation, email, address, city, admission_date,
         parent_name, parent_whatsapp, monthly_fee, parent_pin, parent_username, parent_password_hash
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanSrNo,
      finalRoll,
      admissionNo,
      studentName.trim(),
      String(gender || '').trim(),
      String(dob || '').trim(),
      className.trim(),
      section.trim() || 'NA',
      String(category || '').trim(),
      String(caste || '').trim(),
      contactNo ? normalizePhone(contactNo) : normalizedPhone,
      (fatherName || resolvedParentName).trim(),
      fatherMobile ? normalizePhone(fatherMobile) : '',
      String(fatherOccupation || '').trim(),
      String(motherName || '').trim(),
      motherMobile ? normalizePhone(motherMobile) : '',
      String(motherOccupation || '').trim(),
      String(email || '').trim(),
      String(address || '').trim(),
      String(city || '').trim(),
      String(admissionDate || '').trim(),
      resolvedParentName,
      normalizedPhone,
      feeAmount,
      isAdminUser && !passwordHash ? String(parentPin || '').trim() : '',
      cleanParentUsername,
      passwordHash
    );

  const student = await db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('students', student.id, student);

  let createdInvoice = null;
  if (createInitialFee && feeAmount > 0 && isAdminUser) {
    const invInfo = await db
      .prepare(
        `INSERT INTO fee_invoices (student_id, billing_month, due_date, amount, status)
         VALUES (?, ?, ?, ?, 'pending')`
      )
      .run(student.id, billingMonth.trim() || 'December 2026', dueDate || '2026-12-10', feeAmount);
    createdInvoice = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(invInfo.lastInsertRowid);
    void syncRecordToFirestore('fee_invoices', createdInvoice.id, createdInvoice);
  }

  let whatsappLog = null;
  if (isAdminUser && sendCredentialsWhatsapp && (cleanParentUsername || cleanParentPassword)) {
    const settings = await getSchoolSettings();
    const schoolName = settings?.school_name || 'SVN Public School';
    const portalUrl = getPortalUrl(req);
    whatsappLog = await sendAutomatedWhatsApp({
      recipientName: student.parent_name,
      recipientPhone: student.parent_whatsapp,
      category: 'notice',
      title: 'Parent Portal Login Details',
      messageText: `Namaste ${student.parent_name}! ${schoolName} Parent Portal login details for ${student.student_name} (${student.class_name}-${student.section}):\nWebsite Link: ${portalUrl}\nUsername: ${cleanParentUsername || student.parent_whatsapp}\nPassword: ${cleanParentPassword}\n\nPlease keep these details private. You can reset your password anytime using your registered mobile number.`,
      actionLabel: 'Open Parent Portal',
      actionPayload: portalUrl,
    });
  }

  res.status(201).json({ student: sanitizeStudent(student), invoice: createdInvoice, whatsappLog });
});

app.put('/api/students/:id', requireAuth, async (req, res) => {
  const canTeacherEdit = req.auth.role === 'teacher' && req.auth.permissions?.addEditStudents;
  if (req.auth.role !== 'admin' && !canTeacherEdit) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can edit students.' });
  }

  const existing = await db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });

  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, existing.class_name)) {
    return res.status(403).json({ error: 'You cannot edit students outside your assigned classes.' });
  }

  const {
    srNo,
    rollNo,
    studentName,
    gender,
    dob,
    className,
    section,
    category,
    caste,
    contactNo,
    fatherName,
    fatherMobile,
    fatherOccupation,
    motherName,
    motherMobile,
    motherOccupation,
    email,
    address,
    city,
    admissionDate,
    parentName,
    parentWhatsapp,
    monthlyFee,
    parentPin,
    parentUsername,
    parentPassword,
    sendCredentialsWhatsapp = false,
  } = req.body || {};

  const isAdminUser = req.auth.role === 'admin';
  const normalizedPhone = parentWhatsapp ? normalizePhone(parentWhatsapp) : existing.parent_whatsapp;
  const nextRoll = isAdminUser && rollNo?.trim() ? rollNo.trim() : existing.roll_no;
  if (nextRoll !== existing.roll_no) {
    const dup = await db.prepare('SELECT id FROM students WHERE roll_no = ? AND id != ?').get(nextRoll, existing.id);
    if (dup) return res.status(409).json({ error: `Roll Number ${nextRoll} already exists.` });
  }

  let nextParentUsername = existing.parent_username || '';
  if (isAdminUser && parentUsername !== undefined) {
    const cleanU = String(parentUsername || '').trim();
    if (cleanU) {
      if (/\s/.test(cleanU)) {
        return res.status(400).json({ error: 'Parent Username cannot contain spaces.' });
      }
      const dupU = await db
        .prepare('SELECT id FROM students WHERE LOWER(parent_username) = LOWER(?) AND id != ?')
        .get(cleanU, existing.id);
      if (dupU) {
        return res.status(409).json({ error: `Parent Username "${cleanU}" is already assigned to another student.` });
      }
    }
    nextParentUsername = cleanU;
  }

  let nextPasswordHash = existing.parent_password_hash || '';
  let nextPin = existing.parent_pin || '';
  const cleanNewPw = isAdminUser && parentPassword !== undefined ? String(parentPassword || '').trim() : '';

  if (cleanNewPw) {
    if (cleanNewPw.length < 6) {
      return res.status(400).json({ error: 'Parent Password must be at least 6 characters.' });
    }
    nextPasswordHash = hashPassword(cleanNewPw);
    nextPin = '';
  } else if (isAdminUser && parentPin !== undefined) {
    nextPin = String(parentPin).trim();
  }

  if (isAdminUser && nextParentUsername && !nextPasswordHash && !nextPin) {
    return res.status(400).json({
      error: 'Please enter a Parent Password (min 6 characters) when assigning a Parent Username.',
    });
  }

  await db.prepare(
    `UPDATE students
     SET sr_no = ?, roll_no = ?, student_name = ?, gender = ?, dob = ?, class_name = ?, section = ?,
         category = ?, caste = ?, contact_no = ?, father_name = ?, father_mobile = ?, father_occupation = ?,
         mother_name = ?, mother_mobile = ?, mother_occupation = ?, email = ?, address = ?, city = ?, admission_date = ?,
         parent_name = ?, parent_whatsapp = ?, monthly_fee = ?, parent_pin = ?, parent_username = ?, parent_password_hash = ?
     WHERE id = ?`
  ).run(
    srNo !== undefined ? String(srNo).trim() : (existing.sr_no || ''),
    nextRoll,
    studentName?.trim() || existing.student_name,
    gender !== undefined ? String(gender).trim() : (existing.gender || ''),
    dob !== undefined ? String(dob).trim() : (existing.dob || ''),
    className?.trim() || existing.class_name,
    section?.trim() || existing.section,
    category !== undefined ? String(category).trim() : (existing.category || ''),
    caste !== undefined ? String(caste).trim() : (existing.caste || ''),
    contactNo !== undefined ? (contactNo ? normalizePhone(contactNo) : '') : (existing.contact_no || ''),
    fatherName !== undefined ? String(fatherName).trim() : (existing.father_name || ''),
    fatherMobile !== undefined ? (fatherMobile ? normalizePhone(fatherMobile) : '') : (existing.father_mobile || ''),
    fatherOccupation !== undefined ? String(fatherOccupation).trim() : (existing.father_occupation || ''),
    motherName !== undefined ? String(motherName).trim() : (existing.mother_name || ''),
    motherMobile !== undefined ? (motherMobile ? normalizePhone(motherMobile) : '') : (existing.mother_mobile || ''),
    motherOccupation !== undefined ? String(motherOccupation).trim() : (existing.mother_occupation || ''),
    email !== undefined ? String(email).trim() : (existing.email || ''),
    address !== undefined ? String(address).trim() : (existing.address || ''),
    city !== undefined ? String(city).trim() : (existing.city || ''),
    admissionDate !== undefined ? String(admissionDate).trim() : (existing.admission_date || ''),
    parentName?.trim() || fatherName?.trim() || existing.parent_name,
    normalizedPhone,
    isAdminUser && monthlyFee !== undefined ? Math.max(0, Number(monthlyFee)) : existing.monthly_fee,
    nextPin,
    nextParentUsername,
    nextPasswordHash,
    existing.id
  );

  if (
    isAdminUser &&
    (cleanNewPw ||
      nextParentUsername.toLowerCase() !== (existing.parent_username || '').toLowerCase() ||
      phoneLast10(normalizedPhone) !== phoneLast10(existing.parent_whatsapp))
  ) {
    await invalidateParentSessions({
      studentId: existing.id,
      phone10: phoneLast10(existing.parent_whatsapp),
      username: existing.parent_username || '',
    });
  }

  const updated = await db.prepare('SELECT * FROM students WHERE id = ?').get(existing.id);
  void syncRecordToFirestore('students', existing.id, updated);

  let whatsappLog = null;
  if (isAdminUser && sendCredentialsWhatsapp && (nextParentUsername || cleanNewPw)) {
    const settings = await getSchoolSettings();
    const schoolName = settings?.school_name || 'SVN Public School';
    const portalUrl = getPortalUrl(req);
    const pwLine = cleanNewPw
      ? `Password: ${cleanNewPw}`
      : 'Password: (Use your existing password or Forgot Password option)';
    whatsappLog = await sendAutomatedWhatsApp({
      recipientName: updated.parent_name,
      recipientPhone: updated.parent_whatsapp,
      category: 'notice',
      title: 'Parent Portal Login Details',
      messageText: `Namaste ${updated.parent_name}! ${schoolName} Parent Portal login details for ${updated.student_name} (${updated.class_name}-${updated.section}):\nWebsite Link: ${portalUrl}\nUsername: ${nextParentUsername || updated.parent_whatsapp}\n${pwLine}\n\nPlease keep these details private. You can reset your password anytime using your registered mobile number.`,
      actionLabel: 'Open Parent Portal',
      actionPayload: portalUrl,
    });
  }

  res.json({ ...sanitizeStudent(updated), whatsappLog });
});

app.delete('/api/students/:id', requireAuth, async (req, res) => {
  const canTeacherDelete = req.auth.role === 'teacher' && req.auth.permissions?.addEditStudents;
  if (req.auth.role !== 'admin' && !canTeacherDelete) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can delete students.' });
  }
  const existing = await db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Student not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, existing.class_name)) {
    return res.status(403).json({ error: 'You cannot delete students outside your assigned classes.' });
  }
  await db.prepare('DELETE FROM students WHERE id = ?').run(existing.id);
  void deleteRecordFromFirestore('students', existing.id);
  res.json({ ok: true });
});

// ============================
// 02. FEES, UPI & PDF RECEIPTS
// ============================
app.get('/api/fees', requireAuth, async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewFees) {
    return res.status(403).json({ error: 'Fees module is hidden for Teachers by Admin.' });
  }
  if (req.auth.role === 'parent' && !req.auth.permissions?.showFees) {
    return res.status(403).json({ error: 'Fee details are currently hidden for Parents by Admin.' });
  }

  const { status, search } = req.query;
  let query = `
    SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
    FROM fee_invoices f
    JOIN students s ON s.id = f.student_id
    WHERE 1=1
  `;
  const params = [];

  if (status === 'pending' || status === 'paid' || status === 'pending_verification') {
    query += ' AND f.status = ?';
    params.push(status);
  }
  if (search?.trim()) {
    const term = `%${search.trim()}%`;
    query += ' AND (s.student_name LIKE ? OR s.roll_no LIKE ? OR s.parent_name LIKE ?)';
    params.push(term, term, term);
  }
  query += ' ORDER BY f.status ASC, s.roll_no ASC';

  let rows = await db.prepare(query).all(...params);

  if (req.auth.role === 'teacher') {
    rows = rows.filter((r) => teacherCanAccessClass(req.auth, r.class_name));
  } else if (req.auth.role === 'parent') {
    const childSet = new Set(req.auth.childIds || []);
    rows = rows.filter((r) => childSet.has(r.student_id));
  }

  const enriched = await Promise.all(
    rows.map(async (row) => {
      const upiLink = await buildUpiLink({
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

app.post('/api/fees', requireRole('admin'), async (req, res) => {
  const {
    targetType = 'student',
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
    const st = await db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    if (!st) return res.status(404).json({ error: 'Selected student not found.' });
    targetStudents = [st];
  } else if (targetType === 'class') {
    if (!className?.trim()) return res.status(400).json({ error: 'Please select a class.' });
    targetStudents = await db.prepare('SELECT * FROM students WHERE class_name = ?').all(className.trim());
  } else {
    targetStudents = await db.prepare('SELECT * FROM students').all();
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

    const info = await insertInv.run(st.id, billingMonth.trim(), dueDate.trim(), finalAmount);
    const invId = info.lastInsertRowid;
    created.push(invId);
    const invRow = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(invId);
    if (invRow) void syncRecordToFirestore('fee_invoices', invId, invRow);

    if (sendWhatsappReminder) {
      const upiLink = await buildUpiLink({
        amount: finalAmount,
        studentName: st.student_name,
        billingMonth: billingMonth.trim(),
        invoiceId: invId,
      });
      await db.prepare('UPDATE fee_invoices SET reminder_count = 1, last_reminded_at = ? WHERE id = ?').run(
        new Date().toISOString(),
        invId
      );
      const settings = await getSchoolSettings();
      const waLog = await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'fee_reminder',
        title: 'New Fee Generated',
        messageText: `Namaste! ${st.student_name} ki ${billingMonth.trim()} fees ₹${finalAmount.toLocaleString('en-IN')} generate hui hai (Due: ${dueDate.trim()}). Pay via UPI link below.`,
        actionLabel: `Pay ₹${finalAmount.toLocaleString('en-IN')} via UPI`,
        actionPayload: upiLink,
        templateName: settings?.whatsapp_template_fee || 'fee_reminder_upi',
        templateParams: [
          st.parent_name,
          st.student_name,
          billingMonth.trim(),
          `₹${finalAmount.toLocaleString('en-IN')}`,
          dueDate.trim(),
          upiLink,
        ],
      });
      logs.push(waLog);
    }
    void sendPushNotification({
      title: `Absentee Alert: ${item.student_name}`,
      body: `${item.student_name} (${item.class_name}-${item.section}) aaj (${date}) absent hain.`,
      url: '/',
      studentId: item.id,
      tag: `absent-${item.id}-${date}`,
    });
  }

  res.status(201).json({ createdCount: created.length, latestLog: logs[0] || null });
});

app.put('/api/fees/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Fee invoice not found.' });
  const { billingMonth, dueDate, amount } = req.body || {};
  await db.prepare('UPDATE fee_invoices SET billing_month = ?, due_date = ?, amount = ? WHERE id = ?').run(
    billingMonth?.trim() || existing.billing_month,
    dueDate?.trim() || existing.due_date,
    amount !== undefined ? Math.max(1, Number(amount)) : existing.amount,
    existing.id
  );
  const updatedFee = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(existing.id);
  void syncRecordToFirestore('fee_invoices', existing.id, updatedFee);
  res.json(updatedFee);
});

app.delete('/api/fees/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Fee invoice not found.' });
  if (existing.status === 'paid') {
    return res.status(400).json({ error: 'Paid invoices cannot be deleted.' });
  }
  await db.prepare('DELETE FROM fee_invoices WHERE id = ?').run(existing.id);
  void deleteRecordFromFirestore('fee_invoices', existing.id);
  res.json({ ok: true });
});

app.post('/api/fees/:id/remind', requireAuth, async (req, res) => {
  if (req.auth.role !== 'admin' && !(req.auth.role === 'teacher' && req.auth.permissions?.collectFees)) {
    return res.status(403).json({ error: 'Only Admin or authorized staff can send fee reminders.' });
  }

  const invoice = await db
    .prepare(
      `SELECT f.*, s.roll_no, s.student_name, s.class_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, invoice.class_name)) {
    return res.status(403).json({ error: 'Invoice belongs to a class outside your assignment.' });
  }
  if (invoice.status === 'paid') return res.status(400).json({ error: 'Fee is already paid.' });

  const upiLink = await buildUpiLink({
    amount: invoice.amount,
    studentName: invoice.student_name,
    billingMonth: invoice.billing_month,
    invoiceId: invoice.id,
  });

  const now = new Date().toISOString();
  await db.prepare('UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = ? WHERE id = ?').run(
    now,
    invoice.id
  );
  const updatedInv = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(invoice.id);
  if (updatedInv) void syncRecordToFirestore('fee_invoices', invoice.id, updatedInv);

  const settings = await getSchoolSettings();
  const waLog = await sendAutomatedWhatsApp({
    recipientName: invoice.parent_name,
    recipientPhone: invoice.parent_whatsapp,
    category: 'fee_reminder',
    title: 'Auto Fee Reminder',
    messageText: `Namaste! ${invoice.student_name} ki ${invoice.billing_month} fees ₹${invoice.amount.toLocaleString('en-IN')} due hai (Due: ${invoice.due_date}). Pay directly via UPI link.`,
    actionLabel: `Pay ₹${invoice.amount.toLocaleString('en-IN')} via UPI`,
    actionPayload: upiLink,
    templateName: settings?.whatsapp_template_fee || 'fee_reminder_upi',
    templateParams: [
      invoice.parent_name,
      invoice.student_name,
      invoice.billing_month,
      `₹${invoice.amount.toLocaleString('en-IN')}`,
      invoice.due_date,
      upiLink,
    ],
  });

  res.json({ ok: true, whatsappLog: waLog });
});

app.post('/api/fees/remind-due', requireRole('admin'), async (_req, res) => {
  const settings = await getSchoolSettings();
  const pending = await db
    .prepare(
      `SELECT f.*, s.student_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.status = 'pending'`
    )
    .all();

  const now = new Date().toISOString();
  const logs = [];
  for (const invoice of pending) {
    const upiLink = await buildUpiLink({
      amount: invoice.amount,
      studentName: invoice.student_name,
      billingMonth: invoice.billing_month,
      invoiceId: invoice.id,
    });
    await db.prepare('UPDATE fee_invoices SET reminder_count = reminder_count + 1, last_reminded_at = ? WHERE id = ?').run(
      now,
      invoice.id
    );
    const updatedInv = await db.prepare('SELECT * FROM fee_invoices WHERE id = ?').get(invoice.id);
    if (updatedInv) void syncRecordToFirestore('fee_invoices', invoice.id, updatedInv);
    const log = await sendAutomatedWhatsApp({
      recipientName: invoice.parent_name,
      recipientPhone: invoice.parent_whatsapp,
      category: 'fee_reminder',
      title: 'Scheduled Fee Reminder',
      messageText: `Namaste! ${invoice.student_name} ki ${invoice.billing_month} fees ₹${invoice.amount.toLocaleString('en-IN')} due hai. Tap below to pay via UPI.`,
      actionLabel: `Pay ₹${invoice.amount.toLocaleString('en-IN')} via UPI`,
      actionPayload: upiLink,
      templateName: settings?.whatsapp_template_fee || 'fee_reminder_upi',
      templateParams: [
        invoice.parent_name,
        invoice.student_name,
        invoice.billing_month,
        `₹${invoice.amount.toLocaleString('en-IN')}`,
        invoice.due_date,
        upiLink,
      ],
    });
    logs.push(log);
  }

  res.json({ count: logs.length, whatsappLogs: logs });
});

app.post('/api/fees/run-scheduler', requireRole('admin'), async (req, res) => {
  const ignoreCooldown = Boolean(req.body?.ignoreCooldown);
  const result = await runScheduledFeeReminders({ force: true, ignoreCooldown });
  res.json(result);
});

app.post('/api/fees/:id/pay', requireAuth, async (req, res) => {
  const invoice = await db
    .prepare(
      `SELECT f.*, s.roll_no, s.student_name, s.class_name, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });

  if (req.auth.role === 'teacher') {
    if (!req.auth.permissions?.collectFees || !teacherCanAccessClass(req.auth, invoice.class_name)) {
      return res.status(403).json({ error: 'You are not permitted to collect fees for this student.' });
    }
  } else if (req.auth.role === 'parent') {
    if (!req.auth.permissions?.showFees || !(req.auth.childIds || []).includes(invoice.student_id)) {
      return res.status(403).json({ error: 'You can only pay fees for your own child.' });
    }
  } else if (req.auth.role !== 'admin') {
    return res.status(403).json({ error: 'Unauthorized.' });
  }

  if (invoice.status === 'paid') return res.status(400).json({ error: 'Invoice already paid.' });

  // Parents cannot self-mark an invoice as paid; they submit a UTR reference for Admin verification.
  if (req.auth.role === 'parent') {
    const submittedRef = String(req.body?.upiTxnRef || '').trim();
    if (!/^[A-Za-z0-9._-]{6,40}$/.test(submittedRef)) {
      return res.status(400).json({
        error: 'Please enter a valid 6–40 character UPI Transaction / UTR Reference ID after completing payment.',
      });
    }

    await db.prepare(
      `UPDATE fee_invoices
       SET status = 'pending_verification', upi_txn_ref = ?
       WHERE id = ?`
    ).run(submittedRef, invoice.id);

    const updated = await db
      .prepare(
        `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
         FROM fee_invoices f JOIN students s ON s.id = f.student_id
         WHERE f.id = ?`
      )
      .get(invoice.id);

    return res.json({
      ok: true,
      pendingVerification: true,
      invoice: updated,
    });
  }

  const txnRef = req.body?.upiTxnRef?.trim() || invoice.upi_txn_ref || `UPI${Date.now().toString().slice(-8)}`;
  const receiptNo = `REC-SVN-${invoice.roll_no}-${String(invoice.id).padStart(3, '0')}`;
  const paidAt = new Date().toISOString();

  await db.prepare(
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

  const updated = await db
    .prepare(
      `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(invoice.id);
  void syncRecordToFirestore('fee_invoices', invoice.id, updated);

  res.json({ invoice: updated, whatsappLog: waLog });
});

app.get('/api/fees/:id/receipt.pdf', requireAuth, async (req, res) => {
  const row = await db
    .prepare(
      `SELECT f.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM fee_invoices f JOIN students s ON s.id = f.student_id
       WHERE f.id = ?`
    )
    .get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Receipt not found.' });
  if (row.status !== 'paid') {
    return res.status(400).json({ error: 'Official receipt PDF is only available after payment is verified and marked paid.' });
  }

  if (req.auth.role === 'teacher') {
    if (!req.auth.permissions?.viewFees || !teacherCanAccessClass(req.auth, row.class_name)) {
      return res.status(403).json({ error: 'Access denied to this fee receipt.' });
    }
  } else if (req.auth.role === 'parent') {
    if (!req.auth.permissions?.showFees || !(req.auth.childIds || []).includes(row.student_id)) {
      return res.status(403).json({ error: 'You can only download receipts for your own child.' });
    }
  }

  await streamFeeReceiptPdf(res, row, row);
});

// ============================
// 03. ATTENDANCE & 10 AM ALERTS
// ============================
app.get('/api/attendance/my-children', requireRole('parent'), async (req, res) => {
  if (!req.auth.permissions?.showAttendance) {
    return res.status(403).json({ error: 'Attendance view is hidden for Parents by School Admin.' });
  }
  const childIds = req.auth.childIds || [];
  if (childIds.length === 0) return res.json([]);
  const placeholders = childIds.map(() => '?').join(',');
  const rows = await db
    .prepare(
      `SELECT a.*, s.roll_no, s.student_name, s.class_name, s.section
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       WHERE a.student_id IN (${placeholders})
       ORDER BY a.date DESC, a.id DESC
       LIMIT 60`
    )
    .all(...childIds);
  res.json(rows);
});

app.get('/api/attendance', requireRole('admin', 'teacher'), async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const className = req.query.className || 'Class 5';

  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, className)) {
    return res.status(403).json({ error: `You are not assigned to ${className}.` });
  }

  const students = await db
    .prepare('SELECT * FROM students WHERE class_name = ? ORDER BY roll_no ASC')
    .all(className);

  const marks = await db.prepare('SELECT * FROM attendance WHERE date = ?').all(date);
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

  res.json({ date, className, holidayInfo: await checkHoliday(date), students: rows });
});

app.post('/api/attendance', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.markAttendance) {
    return res.status(403).json({ error: 'Attendance marking is disabled for Teachers by Admin.' });
  }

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

  let savedCount = 0;
  for (const r of records) {
    if (r.status !== 'P' && r.status !== 'A') continue;
    const st = await db.prepare('SELECT class_name FROM students WHERE id = ?').get(r.studentId);
    if (!st) continue;
    if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, st.class_name)) continue;
    await upsert.run(r.studentId, date, r.status, now);
    savedCount++;
  }

  res.json({ ok: true, savedCount, date });
});

app.post('/api/attendance/send-absent-alerts', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.sendAbsentWhatsapp) {
    return res.status(403).json({ error: 'Sending WhatsApp alerts is restricted to Admin.' });
  }

  const date = req.body?.date || new Date().toISOString().slice(0, 10);
  const className = req.body?.className;
  const holidayInfo = await checkHoliday(date);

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

  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const absenteeRows = await db.prepare(query).all(...params);
  const absentees = absenteeRows.filter((item) => teacherCanAccessClass(req.auth, item.class_name));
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
      templateName: settings?.whatsapp_template_absent || 'absent_alert',
      templateParams: [
        item.parent_name,
        item.student_name,
        `${item.class_name}-${item.section}`,
        date,
        schoolName,
      ],
    });
    await db.prepare('UPDATE attendance SET alert_sent = 1 WHERE id = ?').run(item.attendance_id);
    logs.push(waLog);
  }

  res.json({ alertedCount: logs.length, whatsappLogs: logs });
});

app.get('/api/attendance/absentees', requireRole('admin', 'teacher'), async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';

  const rawAbsentees = await db
    .prepare(
      `SELECT a.id AS attendance_id, a.date, a.reason, a.marked_at, a.alert_sent,
              s.id AS student_id, s.roll_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       WHERE a.date = ? AND a.status = 'A'
       ORDER BY s.class_name ASC, CAST(s.roll_no AS INTEGER) ASC`
    )
    .all(date);
  const rows = rawAbsentees
    .filter((row) => teacherCanAccessClass(req.auth, row.class_name))
    .map((row) => {
      const msg = `Namaste ${row.parent_name}, ${row.student_name} (${row.class_name}-${row.section}, Roll ${row.roll_no}) aaj (${date}) ${schoolName} me absent hain.${row.reason ? ` Note: ${row.reason}.` : ''
        } Sab theek hai? Kripya school office ko reply karein.`;
      return {
        ...row,
        waMeUrl: buildWaMeUrl(row.parent_whatsapp, msg),
      };
    });

  res.json({ date, holidayInfo: await checkHoliday(date), absentees: rows });
});

app.post('/api/attendance/mark-absent', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.markAttendance) {
    return res.status(403).json({ error: 'Attendance marking is disabled for Teachers by Admin.' });
  }

  const {
    date = new Date().toISOString().slice(0, 10),
    studentIds = [],
    rollNumbersText = '',
    reason = '',
    autoSendWhatsapp = true,
  } = req.body || {};

  const holidayInfo = await checkHoliday(date);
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
      const st = await db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
      if (st && teacherCanAccessClass(req.auth, st.class_name)) {
        targetStudentsMap.set(st.id, st);
      }
    }
  }

  if (rollNumbersText && rollNumbersText.trim()) {
    const tokens = rollNumbersText
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    for (const token of tokens) {
      const st = await db.prepare('SELECT * FROM students WHERE roll_no = ?').get(token);
      if (st && teacherCanAccessClass(req.auth, st.class_name)) {
        targetStudentsMap.set(st.id, st);
      } else {
        notFoundRolls.push(token);
      }
    }
  }

  const targetStudents = Array.from(targetStudentsMap.values());
  if (targetStudents.length === 0) {
    return res.status(400).json({
      error:
        notFoundRolls.length > 0
          ? `Roll number(s) not found or outside your class: ${notFoundRolls.join(', ')}`
          : 'Please select at least one absent student or enter Roll Number(s).',
    });
  }

  const shouldSendWhatsapp =
    Boolean(autoSendWhatsapp) &&
    (req.auth.role === 'admin' || Boolean(req.auth.permissions?.sendAbsentWhatsapp));

  const now = new Date().toISOString();
  const settings = await getSchoolSettings();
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
    await upsertAbsent.run(st.id, date, cleanReason, now, shouldSendWhatsapp ? 1 : 0);

    if (shouldSendWhatsapp) {
      const waLog = await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'attendance',
        title: 'Absentee Alert',
        messageText: `Namaste ${st.parent_name}, ${st.student_name} (${st.class_name}-${st.section}, Roll ${st.roll_no}) aaj (${date}) ${schoolName} nahi aaye hain.${cleanReason ? `\nNote: ${cleanReason}` : ''
          }\nSab theek hai? Kripya reply karein.`,
        actionLabel: 'Reply to School Office',
        actionPayload: `ATTENDANCE-${st.roll_no}-${date}`,
        templateName: settings?.whatsapp_template_absent || 'absent_alert',
        templateParams: [
          st.parent_name,
          st.student_name,
          `${st.class_name}-${st.section}`,
          date,
          schoolName,
        ],
      });
      logs.push(waLog);
    }
    void sendPushNotification({
      title: `Absentee Alert: ${item.student_name}`,
      body: `${item.student_name} (${item.class_name}-${item.section}) aaj (${date}) absent hain.`,
      url: '/',
      studentId: item.id,
      tag: `absent-${item.id}-${date}`,
    });
  }

  res.status(201).json({
    markedCount: targetStudents.length,
    alertedCount: logs.length,
    notFoundRolls,
    whatsappLogs: logs,
  });
});

app.post('/api/attendance/mark-present', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.markAttendance) {
    return res.status(403).json({ error: 'Attendance marking is disabled for Teachers by Admin.' });
  }
  const { studentId, date = new Date().toISOString().slice(0, 10) } = req.body || {};
  if (!studentId) return res.status(400).json({ error: 'studentId is required.' });
  const st = await db.prepare('SELECT class_name FROM students WHERE id = ?').get(studentId);
  if (!st || !teacherCanAccessClass(req.auth, st.class_name)) {
    return res.status(403).json({ error: 'Student is outside your assigned classes.' });
  }

  const now = new Date().toISOString();
  await db.prepare(`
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
app.get('/api/results', async (req, res) => {
  const rollNo = req.query.rollNo?.trim();

  if (req.auth.role === 'guest') {
    return res.status(401).json({ error: 'Please sign in as Parent or Staff to view exam results.' });
  } else if (req.auth.role === 'teacher' && !req.auth.permissions?.viewResults) {
    return res.status(403).json({ error: 'Results module is hidden for Teachers by Admin.' });
  } else if (req.auth.role === 'parent' && !req.auth.permissions?.showResults) {
    return res.status(403).json({ error: 'Exam results are currently hidden for Parents by Admin.' });
  }

  if (!rollNo) {
    const rawResults = await db
      .prepare(
        `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
         FROM exam_results r
         JOIN students s ON s.id = r.student_id
         ORDER BY CAST(s.roll_no AS INTEGER) ASC`
      )
      .all();
    let all = rawResults
      .map((row) => ({
        ...row,
        subjects: JSON.parse(row.subjects_json),
        pdfUrl: `/api/results/${encodeURIComponent(row.roll_no)}/report-card.pdf`,
      }));

    if (req.auth.role === 'teacher') {
      all = all.filter((row) => teacherCanAccessClass(req.auth, row.class_name));
    } else if (req.auth.role === 'parent') {
      const allowed = new Set(req.auth.childIds || []);
      all = all.filter((row) => allowed.has(row.student_id));
    }
    return res.json(all);
  }

  const row = await db
    .prepare(
      `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
       FROM exam_results r
       JOIN students s ON s.id = r.student_id
       WHERE s.roll_no = ?`
    )
    .get(rollNo);

  if (!row) {
    return res.status(404).json({ error: `No result found for Roll Number ${rollNo}.` });
  }

  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, row.class_name)) {
    return res.status(403).json({ error: 'This student belongs to another class.' });
  }
  if (req.auth.role === 'parent' && !(req.auth.childIds || []).includes(row.student_id)) {
    return res.status(403).json({ error: 'You can only view exam results for your own child.' });
  }

  res.json({
    ...row,
    subjects: JSON.parse(row.subjects_json),
    pdfUrl: `/api/results/${encodeURIComponent(row.roll_no)}/report-card.pdf`,
  });
});

app.put('/api/results/:studentId', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.editResults) {
    return res.status(403).json({ error: 'Editing exam results is disabled for Teachers by Admin.' });
  }

  const student = await db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.studentId);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, student.class_name)) {
    return res.status(403).json({ error: 'You cannot edit results outside your assigned classes.' });
  }

  const { examName = 'Annual Examination', academicYear = '2026', subjects = [] } = req.body || {};
  if (!Array.isArray(subjects) || subjects.length === 0) {
    return res.status(400).json({ error: 'Please include at least one subject with marks.' });
  }

  const normalizedSubjects = subjects
    .filter((s) => s.subject && String(s.subject).trim())
    .map((s) => {
      const max = Math.max(1, Number(s.max) || 100);
      const marks = Math.max(0, Math.min(max, Number(s.marks) || 0));
      const pct = (marks / max) * 100;
      const grade =
        s.grade?.trim() ||
        (pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 33 ? 'C' : 'F');
      return { subject: String(s.subject).trim(), marks, max, grade };
    });

  if (normalizedSubjects.length === 0) {
    return res.status(400).json({ error: 'Valid subject names are required.' });
  }

  const totalMarks = normalizedSubjects.reduce((sum, s) => sum + s.marks, 0);
  const maxMarks = normalizedSubjects.reduce((sum, s) => sum + s.max, 0);
  const percentage = Math.round((totalMarks / maxMarks) * 1000) / 10;
  const grade =
    percentage >= 90 ? 'A+' : percentage >= 80 ? 'A' : percentage >= 70 ? 'B+' : percentage >= 60 ? 'B' : percentage >= 33 ? 'C' : 'F';
  const status = req.body?.status?.trim() || (percentage >= 33 ? 'PASS' : 'NEEDS IMPROVEMENT');

  const existing = await db.prepare('SELECT id FROM exam_results WHERE student_id = ?').get(student.id);
  if (existing) {
    await db.prepare(
      `UPDATE exam_results
       SET exam_name = ?, academic_year = ?, subjects_json = ?, total_marks = ?, max_marks = ?, percentage = ?, grade = ?, status = ?
       WHERE id = ?`
    ).run(
      examName.trim(),
      academicYear.trim(),
      JSON.stringify(normalizedSubjects),
      totalMarks,
      maxMarks,
      percentage,
      grade,
      status,
      existing.id
    );
  } else {
    await db.prepare(
      `INSERT INTO exam_results (student_id, exam_name, academic_year, subjects_json, total_marks, max_marks, percentage, grade, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      student.id,
      examName.trim(),
      academicYear.trim(),
      JSON.stringify(normalizedSubjects),
      totalMarks,
      maxMarks,
      percentage,
      grade,
      status
    );
  }

  const saved = await db
    .prepare(
      `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
       FROM exam_results r JOIN students s ON s.id = r.student_id
       WHERE r.student_id = ?`
    )
    .get(student.id);

  res.json({
    ...saved,
    subjects: JSON.parse(saved.subjects_json),
    pdfUrl: `/api/results/${encodeURIComponent(saved.roll_no)}/report-card.pdf`,
  });
});

app.get('/api/results/:rollNo/report-card.pdf', async (req, res) => {
  const row = await db
    .prepare(
      `SELECT r.*, s.roll_no, s.admission_no, s.student_name, s.class_name, s.section, s.parent_name
       FROM exam_results r
       JOIN students s ON s.id = r.student_id
       WHERE s.roll_no = ?`
    )
    .get(req.params.rollNo);

  if (!row) return res.status(404).json({ error: 'Report card not found.' });

  if (!req.auth?.authenticated || req.auth.role === 'guest') {
    return res.status(401).json({ error: 'Please log in to download Report Card PDF.' });
  }
  if (req.auth.role === 'teacher' && (!req.auth.permissions?.viewResults || !teacherCanAccessClass(req.auth, row.class_name))) {
    return res.status(403).json({ error: 'Access denied to this report card.' });
  }
  if (req.auth.role === 'parent' && (!req.auth.permissions?.showResults || !(req.auth.childIds || []).includes(row.student_id))) {
    return res.status(403).json({ error: 'You can only download report cards for your own child.' });
  }

  await streamReportCardPdf(res, row, row);
});

// ============================
// 05. NOTICES & BROADCASTS
// ============================
app.get('/api/notices', requireAuth, async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewNotices) {
    return res.status(403).json({ error: 'Notices are hidden for Teachers by Admin.' });
  }
  if (req.auth.role === 'parent' && !req.auth.permissions?.showNotices) {
    return res.json([]);
  }

  const rows = await db.prepare('SELECT * FROM notices ORDER BY id DESC').all();

  if (req.auth.role === 'parent') {
    const childClasses = new Set((req.auth.children || []).map((c) => c.class_name));
    return res.json(rows.filter((n) => n.audience === 'All Parents' || childClasses.has(n.audience)));
  }

  res.json(rows);
});

app.post('/api/notices', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.broadcastNotices) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers can broadcast notices.' });
  }

  const {
    title,
    body,
    audience = 'All Parents',
    channel = 'WhatsApp + Portal',
    sendMode = 'individual_wa',
  } = req.body || {};
  if (!title?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Notice title and message body are required.' });
  }

  let targetStudents;
  if (audience === 'All Parents') {
    targetStudents = await db.prepare('SELECT * FROM students').all();
  } else {
    targetStudents = await db.prepare('SELECT * FROM students WHERE class_name = ?').all(audience);
  }

  const skipExternalDelivery = sendMode === 'group_safe';
  const effectiveChannel = skipExternalDelivery ? 'Portal + WA Group Share' : channel;

  const createdAt = new Date().toISOString();
  const info = await db
    .prepare(
      `INSERT INTO notices (title, body, audience, channel, recipients_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(title.trim(), body.trim(), audience, effectiveChannel, targetStudents.length, createdAt);

  const notice = await db.prepare('SELECT * FROM notices WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('notices', notice.id, notice);
  void sendPushNotification({
    title: `📢 ${title.trim()}`,
    body: body.trim(),
    url: '/',
    className: audience === 'All Parents' ? null : audience,
    tag: `notice-${notice.id}`,
  });

  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const formattedNotice = `📢 *${schoolName} — ${title.trim()}*\n_(Audience: ${audience})_\n\n${body.trim()}`;
  const batch = await broadcastWhatsAppToStudents({
    students: targetStudents,
    category: 'notice',
    title: `School Notice: ${title.trim()}`,
    messageText: `📢 ${title.trim()}\n${body.trim()}\n— ${schoolName}`,
    actionLabel: audience,
    actionPayload: `NOTICE-${notice.id}`,
    templateName: settings?.whatsapp_template_notice || 'school_notice',
    templateParams: [title.trim(), body.trim(), schoolName],
    skipExternalDelivery,
  });

  res.status(201).json({
    notice,
    broadcastCount: batch.logs.length,
    latestLog: batch.latestLog,
    deliveryStats: batch.deliveryStats,
    dispatchList: batch.dispatchList,
    groupShareUrl: `https://wa.me/?text=${encodeURIComponent(formattedNotice)}`,
  });
});

app.put('/api/notices/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM notices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Notice not found.' });
  const { title, body, audience } = req.body || {};
  await db.prepare('UPDATE notices SET title = ?, body = ?, audience = ? WHERE id = ?').run(
    title?.trim() || existing.title,
    body?.trim() || existing.body,
    audience?.trim() || existing.audience,
    existing.id
  );
  const updatedNotice = await db.prepare('SELECT * FROM notices WHERE id = ?').get(existing.id);
  void syncRecordToFirestore('notices', existing.id, updatedNotice);
  res.json(updatedNotice);
});

app.delete('/api/notices/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM notices WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Notice not found.' });
  await db.prepare('DELETE FROM notices WHERE id = ?').run(existing.id);
  void deleteRecordFromFirestore('notices', existing.id);
  res.json({ ok: true });
});

// ============================
// WHATSAPP LOGS (ROLE-SCOPED)
// ============================
app.get('/api/whatsapp-logs', requireAuth, async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewWhatsappLogs) {
    return res.status(403).json({ error: 'WhatsApp logs are restricted by School Admin.' });
  }
  if (req.auth.role === 'parent' && !req.auth.permissions?.showWhatsappHistory) {
    return res.status(403).json({ error: 'WhatsApp history is hidden for Parents by Admin.' });
  }

  const limit = Math.min(100, Number(req.query.limit || 40));
  let rows = await db
    .prepare('SELECT * FROM whatsapp_logs ORDER BY id DESC LIMIT ?')
    .all(req.auth.role === 'parent' ? 200 : limit);

  if (req.auth.role === 'parent') {
    rows = rows.filter((r) => phoneLast10(r.recipient_phone) === req.auth.parentPhone).slice(0, limit);
  }

  const enriched = rows.map((row) => ({
    ...row,
    wa_me_url: buildWaMeUrl(row.recipient_phone, `${row.title}\n\n${row.message_text}`),
  }));
  res.json(enriched);
});

// ============================
// LIVE WHATSAPP WEB (QR CONNECT) & DIRECT MESSAGING
// ============================
app.get('/api/whatsapp-web/status', requireRole('admin'), async (_req, res) => {
  res.json(getWaWebStatus());
});

app.post('/api/whatsapp-web/connect', requireRole('admin'), async (req, res) => {
  try {
    const resetAuth = Boolean(req.body?.resetAuth);
    const activateMode = req.body?.activateMode !== false;
    if (activateMode) {
      await updateSchoolSettings({ whatsappMode: 'wa_web' });
    }
    const status = await startWaWebSession({ resetAuth });
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to start WhatsApp Web session.' });
  }
});

app.post('/api/whatsapp-web/disconnect', requireRole('admin'), async (req, res) => {
  const clearAuth = req.body?.clearAuth !== false;
  const status = await disconnectWaWebSession({ clearAuth });
  res.json(status);
});

app.post('/api/whatsapp/send-custom', requireAuth, async (req, res) => {
  if (
    req.auth.role === 'parent' ||
    req.auth.role === 'guest' ||
    (req.auth.role === 'teacher' && !req.auth.permissions?.broadcastNotices)
  ) {
    return res.status(403).json({ error: 'Only Admin or authorized Teachers (with broadcast permission) can send custom WhatsApp messages.' });
  }

  const {
    targetType = 'all',
    className = '',
    studentId = null,
    phone = '',
    recipientName = 'Parent',
    category = 'notice',
    title = '',
    message = '',
  } = req.body || {};

  if (targetType === 'phone' && req.auth.role !== 'admin') {
    return res.status(403).json({ error: 'Sending messages to arbitrary external phone numbers is restricted to Admin.' });
  }

  if (!title.trim() || !message.trim()) {
    return res.status(400).json({ error: 'Subject/title and message text are required.' });
  }

  const settings = await getSchoolSettings();
  const schoolName = settings?.school_name || 'SVN Public School';
  const cleanTitle = title.trim();
  const formattedBody = `${message.trim()}\n— ${schoolName}`;

  if (targetType === 'phone') {
    if (String(phone).replace(/\D/g, '').length < 10) {
      return res.status(400).json({ error: 'Enter a valid 10-digit WhatsApp number.' });
    }
    const log = await sendAutomatedWhatsApp({
      recipientName: recipientName.trim() || 'Parent',
      recipientPhone: phone,
      category,
      title: cleanTitle,
      messageText: formattedBody,
      actionLabel: 'Direct Message',
      actionPayload: 'CUSTOM-WA',
    });
    const isSent = isRealWhatsAppStatus(log.provider_status);
    return res.json({
      ok: true,
      latestLog: log,
      deliveryStats: {
        total: 1,
        realSent: isSent ? 1 : 0,
        simulated: log.delivery_mode === 'simulated' ? 1 : 0,
        failed: !isSent && log.delivery_mode !== 'simulated' ? 1 : 0,
        mode: settings?.whatsapp_mode || 'simulator',
      },
      dispatchList: [
        {
          id: log.id,
          recipientName: log.recipient_name,
          recipientPhone: log.recipient_phone,
          deliveryMode: log.delivery_mode,
          providerStatus: log.provider_status,
          waMeUrl: log.wa_me_url,
        },
      ],
    });
  }

  let targetStudents = [];
  if (targetType === 'student' && studentId) {
    const st = await db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    if (!st) return res.status(404).json({ error: 'Student not found.' });
    targetStudents = [st];
  } else if (targetType === 'class' && className.trim()) {
    targetStudents = await db.prepare('SELECT * FROM students WHERE class_name = ?').all(className.trim());
  } else {
    targetStudents = await db.prepare('SELECT * FROM students').all();
  }

  if (req.auth.role === 'teacher') {
    targetStudents = targetStudents.filter((st) => teacherCanAccessClass(req.auth, st.class_name));
  }

  if (targetStudents.length === 0) {
    return res.status(400).json({ error: 'No matching students/parents found for the selected target.' });
  }

  const batch = await broadcastWhatsAppToStudents({
    students: targetStudents,
    category,
    title: cleanTitle,
    messageText: formattedBody,
    actionLabel: targetType === 'class' ? className : targetType === 'student' ? targetStudents[0].student_name : 'All Parents',
    actionPayload: 'CUSTOM-WA',
  });

  res.json({ ok: true, ...batch });
});

// ============================
// 06. HOMEWORK & DAILY DIARY
// ============================
app.get('/api/homework', requireAuth, async (req, res) => {
  if (req.auth.role === 'parent' && !req.auth.permissions?.showHomework) {
    return res.status(403).json({ error: 'Homework is hidden for Parents by School Admin.' });
  }
  const { className } = req.query;
  let rows = await db.prepare('SELECT * FROM homework ORDER BY due_date DESC, id DESC LIMIT 100').all();
  if (className && className !== 'All') {
    rows = rows.filter((r) => r.class_name === className);
  }
  if (req.auth.role === 'teacher') {
    rows = rows.filter((r) => teacherCanAccessClass(req.auth, r.class_name));
  } else if (req.auth.role === 'parent') {
    const childClasses = new Set((req.auth.children || []).map((c) => c.class_name));
    rows = rows.filter((r) => childClasses.has(r.class_name));
  }
  res.json(rows);
});

app.post('/api/homework', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.manageHomework) {
    return res.status(403).json({ error: 'Posting homework is disabled for Teachers by Admin.' });
  }
  const { className, section = 'A', subject, title, description, dueDate, notifyParents = false } = req.body || {};
  if (!className?.trim() || !subject?.trim() || !title?.trim() || !description?.trim() || !dueDate?.trim()) {
    return res.status(400).json({ error: 'Class, subject, title, description, and due date are required.' });
  }
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, className.trim())) {
    return res.status(403).json({ error: `You are not assigned to ${className}.` });
  }

  const nowIso = new Date().toISOString();
  const info = await db
    .prepare(
      `INSERT INTO homework (class_name, section, subject, title, description, due_date, teacher_name, created_by_user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      className.trim(),
      section.trim() || 'A',
      subject.trim(),
      title.trim(),
      description.trim(),
      dueDate.trim(),
      req.auth.user?.fullName || 'School Teacher',
      req.auth.user?.id || null,
      nowIso
    );

  const created = await db.prepare('SELECT * FROM homework WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('homework', created.id, created);
  void sendPushNotification({
    title: `📚 Homework: ${subject.trim()} (${className.trim()})`,
    body: `${title.trim()} — Due: ${dueDate.trim()}`,
    url: '/',
    className: className.trim(),
    tag: `homework-${created.id}`,
  });
  let notifiedCount = 0;

  if (notifyParents) {
    const settings = await getSchoolSettings();
    const schoolName = settings?.school_name || 'SVN Public School';
    const classStudents = await db.prepare('SELECT * FROM students WHERE class_name = ?').all(className.trim());
    const seen = new Set();
    for (const st of classStudents) {
      const p10 = phoneLast10(st.parent_whatsapp);
      if (p10 && seen.has(p10)) continue;
      if (p10) seen.add(p10);
      await sendAutomatedWhatsApp({
        recipientName: st.parent_name,
        recipientPhone: st.parent_whatsapp,
        category: 'notice',
        title: `Homework: ${subject.trim()} (${className.trim()})`,
        messageText: `📚 Today's Homework (${className.trim()}-${section.trim() || 'A'})\nSubject: ${subject.trim()}\nTopic: ${title.trim()}\n${description.trim()}\nDue: ${dueDate.trim()}`,
        templateName: settings?.whatsapp_template_notice || 'school_notice',
        templateParams: [
          `Homework: ${subject.trim()} (${className.trim()})`,
          `${title.trim()} — ${description.trim()} (Due: ${dueDate.trim()})`,
          schoolName,
        ],
      });
      notifiedCount++;
    }
  }

  res.status(201).json({ homework: created, notifiedCount });
});

app.delete('/api/homework/:id', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.manageHomework) {
    return res.status(403).json({ error: 'Deleting homework is disabled for Teachers.' });
  }
  const existing = await db.prepare('SELECT * FROM homework WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Homework not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, existing.class_name)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  await db.prepare('DELETE FROM homework WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ============================
// 07. CLASS TIMETABLE
// ============================
app.get('/api/timetable', requireAuth, async (req, res) => {
  if (req.auth.role === 'parent' && !req.auth.permissions?.showTimetable) {
    return res.status(403).json({ error: 'Timetable is hidden for Parents by School Admin.' });
  }
  const { className } = req.query;
  let rows = await db.prepare('SELECT * FROM timetable ORDER BY class_name ASC, day_of_week ASC, period_no ASC').all();
  if (className && className !== 'All') {
    rows = rows.filter((r) => r.class_name === className);
  }
  if (req.auth.role === 'teacher') {
    rows = rows.filter((r) => teacherCanAccessClass(req.auth, r.class_name));
  } else if (req.auth.role === 'parent') {
    const childClasses = new Set((req.auth.children || []).map((c) => c.class_name));
    rows = rows.filter((r) => childClasses.has(r.class_name));
  }
  res.json(rows);
});

app.post('/api/timetable', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.manageTimetable) {
    return res.status(403).json({ error: 'Editing timetable is disabled for Teachers.' });
  }
  const { className, dayOfWeek, periodNo = 1, timeSlot, subject, teacherName = '' } = req.body || {};
  if (!className?.trim() || !dayOfWeek?.trim() || !timeSlot?.trim() || !subject?.trim()) {
    return res.status(400).json({ error: 'Class, day, time slot, and subject are required.' });
  }
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, className.trim())) {
    return res.status(403).json({ error: 'You cannot edit timetable outside your assigned classes.' });
  }
  const info = await db
    .prepare(
      'INSERT INTO timetable (class_name, day_of_week, period_no, time_slot, subject, teacher_name) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(className.trim(), dayOfWeek.trim(), Number(periodNo) || 1, timeSlot.trim(), subject.trim(), teacherName.trim());
  res.status(201).json(await db.prepare('SELECT * FROM timetable WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/timetable/:id', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.manageTimetable) {
    return res.status(403).json({ error: 'Editing timetable is disabled for Teachers.' });
  }
  const existing = await db.prepare('SELECT * FROM timetable WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable entry not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, existing.class_name)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  await db.prepare('DELETE FROM timetable WHERE id = ?').run(existing.id);
  res.json({ ok: true });
});

// ============================
// 08. PARENT LEAVE REQUESTS
// ============================
app.get('/api/leaves', requireAuth, async (req, res) => {
  let rows = await db
    .prepare(
      `SELECT l.*, s.roll_no, s.student_name, s.class_name, s.section, s.parent_name, s.parent_whatsapp
       FROM leave_requests l
       JOIN students s ON s.id = l.student_id
       ORDER BY l.id DESC`
    )
    .all();

  if (req.auth.role === 'teacher') {
    if (!req.auth.permissions?.reviewLeaves) {
      return res.status(403).json({ error: 'Leave requests are hidden for Teachers by Admin.' });
    }
    rows = rows.filter((r) => teacherCanAccessClass(req.auth, r.class_name));
  } else if (req.auth.role === 'parent') {
    if (!req.auth.permissions?.allowLeaveRequests) {
      return res.status(403).json({ error: 'Leave requests are disabled for Parents by Admin.' });
    }
    const allowed = new Set(req.auth.childIds || []);
    rows = rows.filter((r) => allowed.has(r.student_id));
  }
  res.json(rows);
});

app.post('/api/leaves', requireAuth, async (req, res) => {
  if (req.auth.role === 'parent' && !req.auth.permissions?.allowLeaveRequests) {
    return res.status(403).json({ error: 'Leave requests are currently disabled by Admin.' });
  }
  const { studentId, fromDate, toDate, reason } = req.body || {};
  if (!studentId || !fromDate?.trim() || !toDate?.trim() || !reason?.trim()) {
    return res.status(400).json({ error: 'Student, from date, to date, and reason are required.' });
  }
  if (req.auth.role === 'parent' && !(req.auth.childIds || []).includes(Number(studentId))) {
    return res.status(403).json({ error: 'You can only submit leave requests for your own child.' });
  }
  const info = await db
    .prepare(
      `INSERT INTO leave_requests (student_id, from_date, to_date, reason, status, created_at)
       VALUES (?, ?, ?, ?, 'Pending', ?)`
    )
    .run(Number(studentId), fromDate.trim(), toDate.trim(), reason.trim(), new Date().toISOString());
  res.status(201).json(await db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(info.lastInsertRowid));
});

app.patch('/api/leaves/:id', requireRole('admin', 'teacher'), async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.reviewLeaves) {
    return res.status(403).json({ error: 'Reviewing leaves is disabled for Teachers.' });
  }
  const row = await db
    .prepare(
      `SELECT l.*, s.student_name, s.class_name, s.parent_name, s.parent_whatsapp
       FROM leave_requests l JOIN students s ON s.id = l.student_id
       WHERE l.id = ?`
    )
    .get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Leave request not found.' });
  if (req.auth.role === 'teacher' && !teacherCanAccessClass(req.auth, row.class_name)) {
    return res.status(403).json({ error: 'Student is outside your assigned classes.' });
  }
  const { status, reviewNote = '' } = req.body || {};
  if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  await db.prepare('UPDATE leave_requests SET status = ?, reviewed_by = ?, review_note = ? WHERE id = ?').run(
    status,
    req.auth.user?.fullName || 'School Office',
    reviewNote.trim(),
    row.id
  );
  if (status === 'Approved' || status === 'Rejected') {
    const settings = await getSchoolSettings();
    await sendAutomatedWhatsApp({
      recipientName: row.parent_name,
      recipientPhone: row.parent_whatsapp,
      category: 'notice',
      title: `Leave Request ${status}`,
      messageText: `Namaste ${row.parent_name}, ${row.student_name} ki leave application (${row.from_date} to ${row.to_date}) ${status} kar di gayi hai.${reviewNote.trim() ? `\nNote: ${reviewNote.trim()}` : ''}`,
      templateName: settings?.whatsapp_template_notice || 'school_notice',
      templateParams: [
        `Leave Request ${status}`,
        `${row.student_name} (${row.from_date} to ${row.to_date}) has been ${status}.`,
        settings?.school_name || 'SVN Public School',
      ],
    });
  }
  res.json({ ok: true });
});

// ============================
// 09. TRANSPORT ROUTES & ASSIGNMENT
// ============================
app.get('/api/transport', requireAuth, async (req, res) => {
  if (req.auth.role === 'teacher' && !req.auth.permissions?.viewTransport) {
    return res.status(403).json({ error: 'Transport details are hidden for Teachers by Admin.' });
  }
  if (req.auth.role === 'parent' && !req.auth.permissions?.showTransport) {
    return res.status(403).json({ error: 'Transport details are hidden for Parents by Admin.' });
  }
  const routes = await db.prepare('SELECT * FROM transport_routes ORDER BY id ASC').all();
  if (req.auth.role === 'parent') {
    const routeIds = new Set((req.auth.children || []).map((c) => c.transport_route_id).filter(Boolean));
    return res.json(routes.filter((r) => routeIds.has(r.id)));
  }
  const enriched = await Promise.all(
    routes.map(async (r) => ({
      ...r,
      studentCount: (await db.prepare('SELECT COUNT(*) AS cnt FROM students WHERE transport_route_id = ?').get(r.id))?.cnt ?? 0,
    }))
  );
  res.json(enriched);
});

app.post('/api/transport', requireRole('admin'), async (req, res) => {
  const { routeName, vehicleNo, driverName, driverPhone, stopsText, monthlyFee = 600 } = req.body || {};
  if (!routeName?.trim() || !vehicleNo?.trim() || !driverName?.trim() || !driverPhone?.trim() || !stopsText?.trim()) {
    return res.status(400).json({ error: 'All route fields are required.' });
  }
  const info = await db
    .prepare(
      'INSERT INTO transport_routes (route_name, vehicle_no, driver_name, driver_phone, stops_text, monthly_fee) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(routeName.trim(), vehicleNo.trim(), driverName.trim(), normalizePhone(driverPhone), stopsText.trim(), Math.max(0, Number(monthlyFee) || 0));
  res.status(201).json(await db.prepare('SELECT * FROM transport_routes WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/transport/:id', requireRole('admin'), async (req, res) => {
  await db.prepare('UPDATE students SET transport_route_id = NULL WHERE transport_route_id = ?').run(req.params.id);
  await db.prepare('DELETE FROM transport_routes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

app.patch('/api/students/:id/transport', requireRole('admin'), async (req, res) => {
  const { transportRouteId } = req.body || {};
  await db.prepare('UPDATE students SET transport_route_id = ? WHERE id = ?').run(
    transportRouteId ? Number(transportRouteId) : null,
    req.params.id
  );
  res.json({ ok: true });
});

// ============================
// 10. GALLERY, FEE STRUCTURE, PROMOTION & CERTIFICATES
// ============================
app.get('/api/gallery', async (_req, res) => {
  res.json(await db.prepare('SELECT * FROM gallery_items ORDER BY id DESC').all());
});

app.post('/api/gallery', requireRole('admin'), async (req, res) => {
  const { title, category = 'Campus', description = '', imageUrl = '', eventDate } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required.' });
  const cleanImg = String(imageUrl || '').trim();
  if (cleanImg) {
    const isRel = cleanImg.startsWith('/');
    const isDataImg = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(cleanImg);
    if (isDataImg) {
      if (cleanImg.length > 900_000) {
        return res.status(400).json({ error: 'Uploaded image is too large (max ~650 KB after compression).' });
      }
    } else if (!isRel) {
      try {
        const u = new URL(cleanImg);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') {
          return res.status(400).json({ error: 'Image URL must start with https://, http://, or /.' });
        }
      } catch {
        return res.status(400).json({ error: 'Please enter a valid image URL or upload an image file.' });
      }
    }
  }
  const info = await db
    .prepare(
      'INSERT INTO gallery_items (title, category, description, image_url, event_date, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(
      title.trim(),
      category.trim(),
      description.trim(),
      cleanImg,
      eventDate?.trim() || new Date().toISOString().slice(0, 10),
      new Date().toISOString()
    );
  const createdGallery = await db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(info.lastInsertRowid);
  void syncRecordToFirestore('gallery_items', createdGallery.id, createdGallery);
  res.status(201).json(createdGallery);
});

app.delete('/api/gallery/:id', requireRole('admin'), async (req, res) => {
  await db.prepare('DELETE FROM gallery_items WHERE id = ?').run(req.params.id);
  void deleteRecordFromFirestore('gallery_items', req.params.id);
  res.json({ ok: true });
});

app.get('/api/fee-structures', requireAuth, async (_req, res) => {
  res.json(await db.prepare('SELECT * FROM fee_structures ORDER BY id ASC').all());
});

app.put('/api/fee-structures/:id', requireRole('admin'), async (req, res) => {
  const existing = await db.prepare('SELECT * FROM fee_structures WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Fee structure row not found.' });
  const { monthlyTuition, annualCharges, computerLabFee, ageCriteria } = req.body || {};
  await db.prepare(
    'UPDATE fee_structures SET monthly_tuition = ?, annual_charges = ?, computer_lab_fee = ?, age_criteria = ? WHERE id = ?'
  ).run(
    monthlyTuition !== undefined ? Math.max(0, Number(monthlyTuition)) : existing.monthly_tuition,
    annualCharges !== undefined ? Math.max(0, Number(annualCharges)) : existing.annual_charges,
    computerLabFee !== undefined ? Math.max(0, Number(computerLabFee)) : existing.computer_lab_fee,
    ageCriteria !== undefined ? String(ageCriteria).trim() : existing.age_criteria,
    existing.id
  );
  res.json(await db.prepare('SELECT * FROM fee_structures WHERE id = ?').get(existing.id));
});

app.post('/api/crm/promote-students', requireRole('admin'), async (req, res) => {
  const { fromClass, toClass } = req.body || {};
  if (!fromClass?.trim() || !toClass?.trim() || fromClass === toClass) {
    return res.status(400).json({ error: 'Select distinct source and target classes.' });
  }
  const info = await db.prepare('UPDATE students SET class_name = ? WHERE class_name = ?').run(toClass.trim(), fromClass.trim());
  res.json({ ok: true, promotedCount: info.changes });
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
app.listen(PORT, HOST, async () => {
  console.log(`SVN Public School CRM & Portal running on:`);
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
  const bootSettings = await getSchoolSettings();
  void autoResumeWaWebIfConfigured(bootSettings?.whatsapp_mode);
});
