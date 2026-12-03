import crypto from 'node:crypto';

/**
 * Hashes a plain-text password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Constant-time verification of a plain-text password against a stored scrypt hash.
 */
export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

/**
 * Normalizes a phone number to its last 10 digits for reliable parent matching.
 */
export function phoneLast10(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}
