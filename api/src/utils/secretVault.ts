import crypto from 'crypto';

/**
 * Secret vault — encrypts sensitive credentials (payment gateway keys,
 * webhook secrets) before they are persisted to MongoDB.
 *
 * AES-256-GCM with a key derived from SECRET_VAULT_KEY (preferred) or
 * JWT_SECRET (fallback). Ciphertext format: `enc:v1:<iv>:<tag>:<data>` (base64).
 *
 * Plaintext values stored before encryption was introduced are returned
 * unchanged by decryptSecret, so older records keep working.
 */

const PREFIX = 'enc:v1:';

function getMasterKey(): Buffer {
  const source = process.env.SECRET_VAULT_KEY || process.env.JWT_SECRET;
  if (!source) {
    throw new Error('SECRET_VAULT_KEY or JWT_SECRET must be set to store encrypted secrets');
  }
  return crypto.createHash('sha256').update(source).digest();
}

export function encryptSecret(plain: string): string {
  if (!plain) return '';
  if (plain.startsWith(PREFIX)) return plain; // already encrypted
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getMasterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(PREFIX)) return stored; // legacy plaintext
  try {
    const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getMasterKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function isEncrypted(stored: string): boolean {
  return Boolean(stored && stored.startsWith(PREFIX));
}
