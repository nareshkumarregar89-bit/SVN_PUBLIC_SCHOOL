import { createRequire } from 'node:module';
import { db, getSchoolSettings } from './db.js';
import { deleteRecordFromFirestore, syncRecordToFirestore } from './firebase.js';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

let cachedKeys = null;

/**
 * Ensures VAPID keys exist (from env, DB, or newly generated) and persists them
 * to school_settings + Firestore so mobile push subscriptions stay valid across restarts.
 */
export async function ensureVapidKeys() {
  if (cachedKeys?.publicKey && cachedKeys?.privateKey) {
    return cachedKeys;
  }

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    cachedKeys = { publicKey: envPub, privateKey: envPriv };
    return cachedKeys;
  }

  const settings = await getSchoolSettings();
  if (settings?.vapid_public_key && settings?.vapid_private_key) {
    cachedKeys = {
      publicKey: settings.vapid_public_key,
      privateKey: settings.vapid_private_key,
    };
    return cachedKeys;
  }

  const generated = webpush.generateVAPIDKeys();
  await db
    .prepare('UPDATE school_settings SET vapid_public_key = ?, vapid_private_key = ?, updated_at = ? WHERE id = 1')
    .run(generated.publicKey, generated.privateKey, new Date().toISOString());

  const updated = await getSchoolSettings();
  void syncRecordToFirestore('school_settings', 1, updated);

  cachedKeys = generated;
  return cachedKeys;
}

/**
 * Sends Web Push notifications to matching subscribed devices (Android, iOS PWA, Desktop).
 */
export async function sendPushNotification({
  title,
  body,
  url = '/',
  studentId = null,
  className = null,
  targetRoles = null,
  tag = 'svn-school-update',
}) {
  try {
    const keys = await ensureVapidKeys();
    webpush.setVapidDetails('mailto:office@svnpublic.school', keys.publicKey, keys.privateKey);

    const subs = await db.prepare('SELECT * FROM push_subscriptions').all();
    if (!subs.length) return { sent: 0, total: 0 };

    let classStudentIds = null;
    if (className && className !== 'All Parents') {
      const classRows = await db.prepare('SELECT id FROM students WHERE class_name = ?').all(className);
      classStudentIds = new Set(classRows.map((r) => Number(r.id)));
    }

    const payload = JSON.stringify({
      title: title || 'SVN Public School',
      body: body || 'New school update available.',
      url,
      tag,
      icon: '/logo.jpeg',
      badge: '/logo.jpeg',
    });

    let sent = 0;
    for (const row of subs) {
      if (Array.isArray(targetRoles) && targetRoles.length > 0 && !targetRoles.includes(row.role)) {
        continue;
      }

      if (studentId !== null) {
        if (row.role === 'parent') {
          let ids = [];
          try {
            ids = JSON.parse(row.student_ids_json || '[]').map(Number);
          } catch {
            ids = [];
          }
          if (!ids.includes(Number(studentId))) continue;
        } else if (row.role === 'guest') {
          continue;
        }
      } else if (classStudentIds && row.role === 'parent') {
        let ids = [];
        try {
          ids = JSON.parse(row.student_ids_json || '[]').map(Number);
        } catch {
          ids = [];
        }
        if (!ids.some((id) => classStudentIds.has(id))) continue;
      }

      let subscription;
      try {
        subscription = JSON.parse(row.subscription_json);
      } catch {
        continue;
      }

      try {
        await webpush.sendNotification(subscription, payload);
        sent++;
      } catch (err) {
        const statusCode = err?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await db.prepare('DELETE FROM push_subscriptions WHERE id = ?').run(row.id);
          void deleteRecordFromFirestore('push_subscriptions', row.id);
        }
      }
    }

    return { sent, total: subs.length };
  } catch (err) {
    console.warn('[PUSH] Dispatch error:', err.message);
    return { sent: 0, error: err.message };
  }
}
