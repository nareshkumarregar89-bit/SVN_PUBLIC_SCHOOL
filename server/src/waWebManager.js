import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeWASocket,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import { db } from './db.js';
import {
  clearWaSessionInFirestore,
  restoreWaSessionFromFirestore,
} from './firebase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '../data');
const sessionDir = path.join(dataDir, 'wa-session');

const silentLogger = {
  level: 'silent',
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
  fatal: () => {},
  child: () => silentLogger,
};

const state = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'qr' | 'connected' | 'error'
  qrDataUrl: '',
  connectedPhone: '',
  connectedName: '',
  lastError: '',
  lastConnectedAt: '',
};

let activeSocket = null;
let startingPromise = null;
let manualStop = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let backupTimer = null;

async function saveWaSessionToDb() {
  if (!fs.existsSync(sessionDir)) return false;
  try {
    const allFiles = fs.readdirSync(sessionDir).filter((f) => f.endsWith('.json'));
    if (allFiles.length === 0) return false;
    allFiles.sort((a, b) => (a === 'creds.json' ? -1 : b === 'creds.json' ? 1 : a.localeCompare(b)));

    const bundle = {};
    for (const file of allFiles) {
      bundle[file] = fs.readFileSync(path.join(sessionDir, file), 'utf8');
    }
    const gzBase64 = zlib.gzipSync(JSON.stringify(bundle)).toString('base64');
    await db
      .prepare(
        `INSERT INTO wa_session_store (id, gz_base64, file_count, updated_at)
         VALUES ('default', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           gz_base64 = excluded.gz_base64,
           file_count = excluded.file_count,
           updated_at = excluded.updated_at`
      )
      .run(gzBase64, allFiles.length, new Date().toISOString());
    return true;
  } catch (err) {
    console.warn('[WA-WEB] Failed to save session to DB:', err.message);
    return false;
  }
}

async function restoreWaSessionFromDb() {
  if (fs.existsSync(path.join(sessionDir, 'creds.json'))) return true;
  try {
    const row = await db.prepare("SELECT gz_base64 FROM wa_session_store WHERE id = 'default'").get();
    if (row?.gz_base64) {
      const jsonStr = zlib.gunzipSync(Buffer.from(row.gz_base64, 'base64')).toString('utf8');
      const filesMap = JSON.parse(jsonStr);
      fs.mkdirSync(sessionDir, { recursive: true });
      for (const [fileName, content] of Object.entries(filesMap)) {
        const safeName = path.basename(fileName);
        if (!safeName.endsWith('.json')) continue;
        fs.writeFileSync(path.join(sessionDir, safeName), String(content), 'utf8');
      }
      console.log('[WA-WEB] Restored WhatsApp session from Turso/SQLite DB.');
      return true;
    }
  } catch (err) {
    console.warn('[WA-WEB] Failed to restore session from DB:', err.message);
  }
  // Fallback: migrate once from Firestore if an older session exists there
  const restoredFromFs = await restoreWaSessionFromFirestore(sessionDir);
  if (restoredFromFs) {
    void saveWaSessionToDb();
  }
  return restoredFromFs;
}

async function clearWaSessionStorage() {
  try {
    await db.prepare("DELETE FROM wa_session_store WHERE id = 'default'").run();
  } catch {
    // ignore DB cleanup failure
  }
  void clearWaSessionInFirestore();
}

function scheduleWaSessionBackup() {
  if (backupTimer) return;
  backupTimer = setTimeout(() => {
    backupTimer = null;
    void saveWaSessionToDb();
  }, 90_000);
}

function formatJidPhone(jid) {
  const digits = String(jid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('91') && digits.length === 12) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

export function hasSavedWaSession() {
  return fs.existsSync(path.join(sessionDir, 'creds.json'));
}

export function getWaWebStatus() {
  return {
    status: state.status,
    qrDataUrl: state.qrDataUrl,
    connectedPhone: state.connectedPhone,
    connectedName: state.connectedName,
    lastError: state.lastError,
    lastConnectedAt: state.lastConnectedAt,
    hasSavedSession: hasSavedWaSession(),
  };
}

function clearSessionDir() {
  try {
    fs.rmSync(sessionDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup failures
  }
}

export async function disconnectWaWebSession({ clearAuth = true } = {}) {
  manualStop = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeSocket) {
    try {
      if (clearAuth && state.status === 'connected') {
        await activeSocket.logout().catch(() => {});
      }
      activeSocket.end(undefined);
    } catch {
      // ignore socket close errors
    }
    activeSocket = null;
  }
  if (clearAuth) {
    clearSessionDir();
    void clearWaSessionStorage();
  }
  state.status = 'disconnected';
  state.qrDataUrl = '';
  state.connectedPhone = '';
  state.connectedName = '';
  state.lastError = '';
  return getWaWebStatus();
}

export async function startWaWebSession({ resetAuth = false } = {}) {
  if (startingPromise) return startingPromise;
  if (state.status === 'connected' && activeSocket && !resetAuth) {
    return getWaWebStatus();
  }

  startingPromise = (async () => {
    manualStop = false;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (activeSocket) {
      try {
        activeSocket.end(undefined);
      } catch {
        // ignore
      }
      activeSocket = null;
    }
    if (resetAuth) {
      clearSessionDir();
      void clearWaSessionStorage();
    } else if (!hasSavedWaSession()) {
      await restoreWaSessionFromDb();
    }

    fs.mkdirSync(sessionDir, { recursive: true });
    state.status = 'connecting';
    state.qrDataUrl = '';
    state.lastError = '';

    const { state: authState, saveCreds } = await useMultiFileAuthState(sessionDir);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest?.version;
    } catch {
      version = undefined;
    }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: authState,
      logger: silentLogger,
      browser: Browsers.windows('Desktop'),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      shouldSyncHistoryMessage: () => false,
    });

    activeSocket = sock;
    sock.ev.on('creds.update', async () => {
      await saveCreds();
      scheduleWaSessionBackup();
    });

    sock.ev.on('connection.update', async (update) => {
      // Ignore stale socket events if replaced
      if (activeSocket !== sock) return;

      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrDataUrl = await QRCode.toDataURL(qr, { width: 240, margin: 1 });
          state.status = 'qr';
          state.lastError = '';
        } catch (err) {
          state.status = 'error';
          state.lastError = err.message;
        }
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        state.status = 'connected';
        state.qrDataUrl = '';
        state.lastError = '';
        state.connectedPhone = formatJidPhone(sock.user?.id);
        state.connectedName = sock.user?.name || 'Linked WhatsApp';
        state.lastConnectedAt = new Date().toISOString();
        void saveWaSessionToDb();
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errMessage = lastDisconnect?.error?.message || '';
        const loggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;

        activeSocket = null;

        if (manualStop || loggedOut) {
          if (loggedOut) {
            clearSessionDir();
            void clearWaSessionStorage();
            state.lastError = 'WhatsApp Web session was logged out from your phone. Scan QR again to reconnect.';
          } else {
            state.lastError = '';
          }
          state.status = 'disconnected';
          state.qrDataUrl = '';
          state.connectedPhone = '';
          state.connectedName = '';
          return;
        }

        // Baileys closes with 515 (restartRequired) immediately after QR pairing
        const shouldReconnect = reconnectAttempts < 6;
        if (shouldReconnect) {
          reconnectAttempts += 1;
          state.status = 'connecting';
          state.qrDataUrl = '';
          const delayMs = statusCode === DisconnectReason.restartRequired ? 500 : 2500;
          reconnectTimer = setTimeout(() => {
            startWaWebSession().catch(() => {});
          }, delayMs);
        } else {
          state.status = 'error';
          state.qrDataUrl = '';
          state.lastError = errMessage || `Connection closed (${statusCode || 'unknown'}). Click Connect to retry.`;
        }
      }
    });

    return getWaWebStatus();
  })();

  try {
    return await startingPromise;
  } finally {
    startingPromise = null;
  }
}

export async function sendWaWebContent(e164Digits, content) {
  if (state.status !== 'connected' || !activeSocket) {
    return {
      ok: false,
      providerStatus: 'wa_web_not_connected',
      error: 'Live WhatsApp Web is not connected. Open UPI & WA Settings and scan the QR code.',
    };
  }

  const cleanDigits = String(e164Digits || '').replace(/\D/g, '');
  if (cleanDigits.length < 10) {
    return {
      ok: false,
      providerStatus: 'wa_web_invalid_phone',
      error: 'Invalid recipient WhatsApp number.',
    };
  }

  try {
    const targetJid = `${cleanDigits}@s.whatsapp.net`;

    // Brief human-like typing pause before message delivery
    try {
      await activeSocket.sendPresenceUpdate('composing', targetJid);
      await new Promise((r) => setTimeout(r, 450));
    } catch {
      // ignore presence errors
    }

    const sent = await activeSocket.sendMessage(targetJid, content);

    try {
      await activeSocket.sendPresenceUpdate('paused', targetJid);
    } catch {
      // ignore presence errors
    }

    return {
      ok: true,
      providerStatus: 'wa_web_sent',
      messageId: sent?.key?.id || '',
    };
  } catch (err) {
    return {
      ok: false,
      providerStatus: `wa_web_error:${err.message || 'send_failed'}`,
      error: err.message || 'Failed to send via WhatsApp Web',
    };
  }
}

export async function sendWaWebText(e164Digits, messageText) {
  return sendWaWebContent(e164Digits, { text: messageText });
}

export async function autoResumeWaWebIfConfigured(whatsappMode) {
  if (whatsappMode !== 'wa_web') return;
  if (!hasSavedWaSession()) {
    await restoreWaSessionFromDb();
  }
  if (hasSavedWaSession()) {
    startWaWebSession().catch((err) => {
      state.status = 'error';
      state.lastError = err.message;
    });
  }
}
