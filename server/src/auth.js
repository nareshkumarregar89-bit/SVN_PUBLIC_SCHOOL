import crypto from 'node:crypto';
import { db, getRolePermissions } from './db.js';
import { phoneLast10 } from './password.js';
import { deleteRecordFromFirestore, syncRecordToFirestore } from './firebase.js';

export const SESSION_COOKIE_NAME = 'svn_session';
const SESSION_TTL_DAYS = 14;

export function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

export function extractSessionToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || '';
}

export function sanitizeStudent(row) {
  if (!row) return null;
  const { parent_password_hash, parent_pin, ...rest } = row;
  return {
    ...rest,
    parent_username: row.parent_username || '',
    has_parent_password: Boolean(parent_password_hash || parent_pin),
    has_legacy_pin: Boolean(!parent_password_hash && parent_pin),
  };
}

export async function createSession({
  role,
  userId = null,
  parentPhone = '',
  parentName = '',
  parentStudentId = null,
  parentUsername = '',
}) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_DAYS * 86400000);
  const createdAt = now.toISOString();
  const expiresAt = expires.toISOString();
  await db.prepare(
    `INSERT INTO sessions (token, role, user_id, parent_phone, parent_name, parent_student_id, parent_username, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    token,
    role,
    userId,
    parentPhone,
    parentName,
    parentStudentId,
    parentUsername,
    createdAt,
    expiresAt
  );
  void syncRecordToFirestore('sessions', token, {
    token,
    role,
    user_id: userId,
    parent_phone: parentPhone,
    parent_name: parentName,
    parent_student_id: parentStudentId,
    parent_username: parentUsername,
    created_at: createdAt,
    expires_at: expiresAt,
  });
  return { token, expires };
}

export async function deleteSession(token) {
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  void deleteRecordFromFirestore('sessions', token);
}

export function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

export function setSessionCookie(res, token, req = null) {
  const maxAge = SESSION_TTL_DAYS * 86400;
  const securePart = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${securePart}; Max-Age=${maxAge}`
  );
}

export function clearSessionCookie(res, req = null) {
  const securePart = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax${securePart}; Max-Age=0`
  );
}

export async function invalidateUserSessions(userId, exceptToken = '') {
  if (!userId) return;
  if (exceptToken) {
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, exceptToken);
  } else {
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}

export async function invalidateParentSessions({ studentId = null, phone10 = '', username = '' } = {}) {
  const clauses = [];
  const params = [];
  if (studentId) {
    clauses.push('parent_student_id = ?');
    params.push(studentId);
  }
  if (phone10) {
    clauses.push('parent_phone = ?');
    params.push(phone10);
  }
  if (username && username.trim()) {
    clauses.push("LOWER(parent_username) = LOWER(?)");
    params.push(username.trim());
  }
  if (clauses.length === 0) return;
  await db.prepare(`DELETE FROM sessions WHERE role = 'parent' AND (${clauses.join(' OR ')})`).run(...params);
}

export async function getParentChildren(parentPhone10, { parentUsername = '', parentStudentId = null } = {}) {
  const all = await db.prepare('SELECT * FROM students ORDER BY class_name ASC, CAST(roll_no AS INTEGER) ASC').all();
  if (parentUsername && parentUsername.trim() !== '') {
    const target = parentUsername.trim().toLowerCase();
    return all.filter((s) => (s.parent_username || '').trim().toLowerCase() === target);
  }
  if (parentStudentId) {
    return all.filter((s) => s.id === parentStudentId);
  }
  if (!parentPhone10) return [];
  return all.filter((s) => phoneLast10(s.parent_whatsapp) === parentPhone10);
}

export function parseAssignedClasses(assignedClassesStr) {
  if (!assignedClassesStr || assignedClassesStr.trim() === '' || assignedClassesStr.trim() === 'All') {
    return ['All'];
  }
  return assignedClassesStr
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

export function teacherCanAccessClass(auth, className) {
  if (!auth?.authenticated) return false;
  if (auth.role === 'admin') return true;
  if (auth.role !== 'teacher') return false;
  if (auth.permissions?.viewAllClasses) return true;
  const allowed = auth.assignedClasses || [];
  if (allowed.includes('All')) return true;
  return allowed.includes(className);
}

/**
 * Middleware: attaches `req.auth` for every incoming API request.
 * Never rejects by itself; downstream routes enforce authentication/permissions.
 */
export async function attachAuth(req, _res, next) {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      req.auth = { authenticated: false, role: 'guest', permissions: await getRolePermissions('parent') };
      return next();
    }

    const session = await db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!session || new Date(session.expires_at) < new Date()) {
      if (session) await deleteSession(token);
      req.auth = { authenticated: false, role: 'guest', permissions: await getRolePermissions('parent') };
      return next();
    }

    if (session.role === 'admin' || session.role === 'teacher') {
      const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id);
      if (!user || !user.is_active) {
        await deleteSession(token);
        req.auth = { authenticated: false, role: 'guest', permissions: await getRolePermissions('parent') };
        return next();
      }
      const assignedClasses = parseAssignedClasses(user.assigned_classes);
      const permissions =
        user.role === 'admin'
          ? { isAdmin: true }
          : await getRolePermissions('teacher');

      req.auth = {
        authenticated: true,
        token,
        role: user.role,
        user: {
          id: user.id,
          username: user.username,
          fullName: user.full_name,
          role: user.role,
          phone: user.phone,
          assignedClasses,
          assignedClassesText: user.assigned_classes,
          subject: user.subject,
        },
        assignedClasses,
        permissions,
      };
      return next();
    }

    if (session.role === 'parent') {
      const rawChildren = await getParentChildren(session.parent_phone, {
        parentUsername: session.parent_username || '',
        parentStudentId: session.parent_student_id || null,
      });
      if (rawChildren.length === 0) {
        await deleteSession(token);
        req.auth = { authenticated: false, role: 'guest', permissions: await getRolePermissions('parent') };
        return next();
      }
      const children = rawChildren.map(sanitizeStudent);
      const permissions = await getRolePermissions('parent');
      req.auth = {
        authenticated: true,
        token,
        role: 'parent',
        parentPhone: session.parent_phone,
        user: {
          id: `parent-${session.parent_username || session.parent_phone}`,
          username: session.parent_username || '',
          fullName: session.parent_name || children[0].parent_name,
          role: 'parent',
          phone: children[0].parent_whatsapp,
          childrenCount: children.length,
        },
        children,
        childIds: children.map((c) => c.id),
        permissions,
      };
      return next();
    }

    req.auth = { authenticated: false, role: 'guest', permissions: await getRolePermissions('parent') };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.auth?.authenticated) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth?.authenticated) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({ error: 'Access denied for your role.' });
    }
    return next();
  };
}
