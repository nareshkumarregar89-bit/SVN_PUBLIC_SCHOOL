import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { db } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let firestoreInstance = null;
let initAttempted = false;
let initError = null;
let configuredProjectId = null;
let lastSyncAt = null;
let lastSyncSummary = null;
let lastSyncError = null;
let quotaPausedUntil = 0;

function isQuotaError(err) {
  const msg = String(err?.message || '');
  return err?.code === 8 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded');
}

function loadCredentialConfig() {
  const jsonEnv = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (jsonEnv) {
    try {
      const parsed = JSON.parse(jsonEnv);
      if (parsed.private_key) {
        parsed.private_key = String(parsed.private_key).replace(/\\n/g, '\n');
      }
      return { serviceAccount: parsed, source: 'FIREBASE_SERVICE_ACCOUNT_JSON' };
    } catch (err) {
      throw new Error(`Invalid FIREBASE_SERVICE_ACCOUNT_JSON: ${err.message}`);
    }
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();
  if (projectId && clientEmail && privateKey) {
    return {
      serviceAccount: {
        project_id: projectId,
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, '\n'),
      },
      source: 'FIREBASE_ENV_VARS',
    };
  }

  const keyPath = (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  if (keyPath) {
    let resolved = path.resolve(keyPath);
    if (!fs.existsSync(resolved) && !path.isAbsolute(keyPath)) {
      resolved = path.resolve(__dirname, '..', keyPath);
    }
    if (!fs.existsSync(resolved)) {
      throw new Error(`Firebase service account file not found at: ${resolved}`);
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    const parsed = JSON.parse(raw);
    return { serviceAccount: parsed, source: 'FIREBASE_SERVICE_ACCOUNT_PATH' };
  }

  return null;
}

/**
 * Lazily initializes Firebase Admin & Firestore if credentials are configured.
 * Returns null without throwing when credentials are not yet provided so the
 * local SQLite/Turso server continues operating normally.
 */
export function getFirestore() {
  if (firestoreInstance) return firestoreInstance;
  if (initAttempted) return null;
  initAttempted = true;

  try {
    const cfg = loadCredentialConfig();
    if (!cfg) {
      return null;
    }

    const app =
      getApps().length === 0
        ? initializeApp({
            credential: cert(cfg.serviceAccount),
            projectId: cfg.serviceAccount.project_id,
          })
        : getApps()[0];

    configuredProjectId = cfg.serviceAccount.project_id || null;
    firestoreInstance = getAdminFirestore(app);
    firestoreInstance.settings({ ignoreUndefinedProperties: true });
    initError = null;
    console.log(`[FIREBASE] Firestore connected (project: ${configuredProjectId}, source: ${cfg.source})`);
    return firestoreInstance;
  } catch (err) {
    initError = err.message;
    console.warn(`[FIREBASE] Initialization skipped/failed: ${err.message}`);
    return null;
  }
}

export function getFirebaseStatus() {
  getFirestore();
  return {
    configured: Boolean(firestoreInstance),
    projectId: configuredProjectId,
    initError,
    lastSyncAt,
    lastSyncSummary,
    lastSyncError,
  };
}

function sanitizeForFirestore(collectionName, record) {
  if (!record || typeof record !== 'object') return record;
  const copy = { ...record };

  if (collectionName === 'students') {
    delete copy.parent_password_hash;
    delete copy.parent_pin;
  } else if (collectionName === 'school_settings') {
    delete copy.whatsapp_token;
    delete copy.whatsapp_webhook_secret;
  }

  copy._syncedAt = FieldValue.serverTimestamp();
  return copy;
}

/**
 * Non-blocking single-document upsert into Firestore.
 * Safe to call without awaiting on critical request paths.
 */
export async function syncRecordToFirestore(collectionName, docId, record) {
  const fsDb = getFirestore();
  if (!fsDb || docId === undefined || docId === null) return false;
  if (Date.now() < quotaPausedUntil) return false;
  try {
    const payload = sanitizeForFirestore(collectionName, record);
    await fsDb.collection(collectionName).doc(String(docId)).set(payload, { merge: true });
    lastSyncAt = new Date().toISOString();
    lastSyncError = null;
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      if (Date.now() >= quotaPausedUntil) {
        quotaPausedUntil = Date.now() + 30 * 60_000;
        console.warn('[FIREBASE] Firestore daily quota reached; pausing Firestore sync for 30 minutes.');
      }
    } else {
      lastSyncError = `${collectionName}/${docId}: ${err.message}`;
      console.warn(`[FIREBASE] Sync error (${collectionName}/${docId}):`, err.message);
    }
    return false;
  }
}

/**
 * Non-blocking single-document delete from Firestore.
 */
export async function deleteRecordFromFirestore(collectionName, docId) {
  const fsDb = getFirestore();
  if (!fsDb || docId === undefined || docId === null) return false;
  try {
    await fsDb.collection(collectionName).doc(String(docId)).delete();
    lastSyncAt = new Date().toISOString();
    lastSyncError = null;
    return true;
  } catch (err) {
    lastSyncError = `delete ${collectionName}/${docId}: ${err.message}`;
    console.warn(`[FIREBASE] Delete sync error (${collectionName}/${docId}):`, err.message);
    return false;
  }
}

const SYNC_TABLES = [
  { table: 'school_settings', collection: 'school_settings', idField: 'id' },
  { table: 'admissions', collection: 'admissions', idField: 'id' },
  { table: 'students', collection: 'students', idField: 'id' },
  { table: 'fee_invoices', collection: 'fee_invoices', idField: 'id' },
  { table: 'attendance', collection: 'attendance', idField: 'id' },
  { table: 'exam_results', collection: 'exam_results', idField: 'id' },
  { table: 'notices', collection: 'notices', idField: 'id' },
  { table: 'homework', collection: 'homework', idField: 'id' },
  { table: 'holidays', collection: 'holidays', idField: 'id' },
  { table: 'timetable', collection: 'timetable', idField: 'id' },
  { table: 'leave_requests', collection: 'leave_requests', idField: 'id' },
  { table: 'transport_routes', collection: 'transport_routes', idField: 'id' },
  { table: 'fee_structures', collection: 'fee_structures', idField: 'id' },
  { table: 'gallery_items', collection: 'gallery_items', idField: 'id' },
  { table: 'push_subscriptions', collection: 'push_subscriptions', idField: 'id' },
];

/**
 * Performs a full batch sync of all core school collections to Firestore.
 */
export async function syncAllToFirestore() {
  const fsDb = getFirestore();
  if (!fsDb) {
    return {
      ok: false,
      error: initError || 'Firebase credentials not configured. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY (or FIREBASE_SERVICE_ACCOUNT_JSON) to .env.',
    };
  }

  const counts = {};
  let totalDocs = 0;

  try {
    for (const { table, collection, idField } of SYNC_TABLES) {
      const rows = await db.prepare(`SELECT * FROM ${table}`).all();
      counts[collection] = rows.length;

      // Firestore batch limit is 500 writes; chunk at 450 for safety
      for (let i = 0; i < rows.length; i += 450) {
        const chunk = rows.slice(i, i + 450);
        const batch = fsDb.batch();
        for (const row of chunk) {
          const ref = fsDb.collection(collection).doc(String(row[idField]));
          batch.set(ref, sanitizeForFirestore(collection, row), { merge: true });
        }
        await batch.commit();
        totalDocs += chunk.length;
      }
    }

    lastSyncAt = new Date().toISOString();
    lastSyncSummary = { totalDocs, counts };
    lastSyncError = null;
    return { ok: true, projectId: configuredProjectId, totalDocs, counts, syncedAt: lastSyncAt };
  } catch (err) {
    lastSyncError = err.message;
    return { ok: false, error: err.message };
  }
}

const RESTORE_ORDER = [
  'school_settings',
  'users',
  'sessions',
  'fee_structures',
  'transport_routes',
  'holidays',
  'admissions',
  'students',
  'fee_invoices',
  'attendance',
  'exam_results',
  'notices',
  'homework',
  'timetable',
  'leave_requests',
  'gallery_items',
  'push_subscriptions',
];

/**
 * Automatically restores all collections from Firestore into SQLite on startup
 * if the local database is fresh/empty (e.g. after a Render Free Tier redeploy).
 */
export async function restoreFromFirestoreIfEmpty() {
  const fsDb = getFirestore();
  if (!fsDb) return { restored: false, reason: 'Firestore not configured' };

  try {
    const stCnt = (await db.prepare('SELECT COUNT(*) AS cnt FROM students').get())?.cnt ?? 0;
    const admCnt = (await db.prepare('SELECT COUNT(*) AS cnt FROM admissions').get())?.cnt ?? 0;
    const notCnt = (await db.prepare('SELECT COUNT(*) AS cnt FROM notices').get())?.cnt ?? 0;
    if (stCnt > 0 || admCnt > 0 || notCnt > 0) {
      return { restored: false, reason: 'Local database already has data' };
    }

    let restoredDocs = 0;
    for (const table of RESTORE_ORDER) {
      const snap = await fsDb.collection(table).get();
      if (snap.empty) continue;

      const colsInfo = await db.prepare(`PRAGMA table_info(${table})`).all();
      const validCols = new Set(colsInfo.map((c) => c.name));

      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const cols = Object.keys(data).filter((k) => validCols.has(k) && data[k] !== undefined);
        if (cols.length === 0) continue;

        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((k) => data[k]);
        await db
          .prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`)
          .run(...values);
        restoredDocs++;
      }
    }

    if (restoredDocs > 0) {
      console.log(`[FIREBASE] Auto-restored ${restoredDocs} documents from Firestore into local DB.`);
    }
    return { restored: restoredDocs > 0, restoredDocs };
  } catch (err) {
    console.warn('[FIREBASE] Auto-restore failed:', err.message);
    return { restored: false, error: err.message };
  }
}

/**
 * Backs up Baileys WhatsApp Web session files to Firestore as a single
 * gzipped bundle document (1 write instead of hundreds of per-key writes).
 */
export async function saveWaSessionToFirestore(sessionDir) {
  const fsDb = getFirestore();
  if (!fsDb || !fs.existsSync(sessionDir)) return false;
  if (Date.now() < quotaPausedUntil) return false;

  try {
    const allFiles = fs.readdirSync(sessionDir).filter((f) => f.endsWith('.json'));
    if (allFiles.length === 0) return false;

    // Put creds.json first so it is always included
    allFiles.sort((a, b) => (a === 'creds.json' ? -1 : b === 'creds.json' ? 1 : a.localeCompare(b)));

    const bundle = {};
    for (const file of allFiles) {
      const fullPath = path.join(sessionDir, file);
      bundle[file] = fs.readFileSync(fullPath, 'utf8');
    }

    let gzBase64 = zlib.gzipSync(JSON.stringify(bundle)).toString('base64');
    // Keep safely under Firestore's 1 MB document limit
    if (gzBase64.length > 850_000) {
      const minimal = {};
      if (bundle['creds.json']) minimal['creds.json'] = bundle['creds.json'];
      for (const file of allFiles) {
        if (file === 'creds.json' || file.startsWith('app-state-sync-version-') || file.startsWith('session-')) {
          minimal[file] = bundle[file];
        }
      }
      gzBase64 = zlib.gzipSync(JSON.stringify(minimal)).toString('base64');
    }

    await fsDb
      .collection('wa_auth_session')
      .doc('bundle')
      .set({ gzBase64, fileCount: Object.keys(bundle).length, updatedAt: FieldValue.serverTimestamp() });
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      if (Date.now() >= quotaPausedUntil) {
        quotaPausedUntil = Date.now() + 30 * 60_000;
        console.warn('[FIREBASE] Firestore daily quota reached; pausing WA session backup for 30 minutes.');
      }
    } else {
      console.warn('[FIREBASE] Failed to backup WA session:', err.message);
    }
    return false;
  }
}

/**
 * Restores Baileys WhatsApp Web session files from Firestore if missing locally.
 */
export async function restoreWaSessionFromFirestore(sessionDir) {
  const fsDb = getFirestore();
  if (!fsDb) return false;

  try {
    if (fs.existsSync(path.join(sessionDir, 'creds.json'))) {
      return true;
    }

    // Prefer single-document gzipped bundle
    const bundleDoc = await fsDb.collection('wa_auth_session').doc('bundle').get();
    if (bundleDoc.exists && bundleDoc.data()?.gzBase64) {
      const jsonStr = zlib.gunzipSync(Buffer.from(bundleDoc.data().gzBase64, 'base64')).toString('utf8');
      const filesMap = JSON.parse(jsonStr);
      fs.mkdirSync(sessionDir, { recursive: true });
      let count = 0;
      for (const [filename, content] of Object.entries(filesMap)) {
        if (typeof content !== 'string') continue;
        fs.writeFileSync(path.join(sessionDir, path.basename(filename)), content, 'utf8');
        count++;
      }
      if (count > 0) {
        console.log(`[FIREBASE] Restored ${count} WhatsApp Web session file(s) from Firestore bundle.`);
      }
      return fs.existsSync(path.join(sessionDir, 'creds.json'));
    }

    // Legacy fallback: individual per-file docs
    const snap = await fsDb.collection('wa_auth_session').get();
    if (snap.empty) return false;

    fs.mkdirSync(sessionDir, { recursive: true });
    let count = 0;
    for (const docSnap of snap.docs) {
      const { filename, content } = docSnap.data() || {};
      if (!filename || typeof content !== 'string') continue;
      const safeName = path.basename(filename);
      fs.writeFileSync(path.join(sessionDir, safeName), content, 'utf8');
      count++;
    }
    if (count > 0) {
      console.log(`[FIREBASE] Restored ${count} WhatsApp Web session file(s) from Firestore.`);
    }
    return fs.existsSync(path.join(sessionDir, 'creds.json'));
  } catch (err) {
    console.warn('[FIREBASE] Failed to restore WA session:', err.message);
    return false;
  }
}

/**
 * Clears saved WhatsApp Web session from Firestore on explicit logout/disconnect.
 */
export async function clearWaSessionInFirestore() {
  const fsDb = getFirestore();
  if (!fsDb) return false;
  try {
    const snap = await fsDb.collection('wa_auth_session').get();
    if (snap.empty) return true;
    const batch = fsDb.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    return true;
  } catch (err) {
    console.warn('[FIREBASE] Failed to clear WA session:', err.message);
    return false;
  }
}
