import crypto from 'crypto';

export interface EncryptedBackupEnvelope {
  format: 'cakma-backup-enc-v1';
  alg: 'aes-256-gcm';
  salt: string;
  iv: string;
  authTag: string;
  sha256: string;
  ciphertext: string;
  createdAt: string;
}

function deriveBackupKey(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, 32);
}

export function encryptBackupPayload(plaintext: string | Buffer, passphrase: string): EncryptedBackupEnvelope {
  const cleanPass = String(passphrase || '').trim();
  if (cleanPass.length < 8) {
    throw new Error('Yedek şifreleme parolası en az 8 karakter olmalıdır.');
  }
  const dataBuf = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(String(plaintext), 'utf-8');
  const sha256 = crypto.createHash('sha256').update(dataBuf).digest('hex');
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveBackupKey(cleanPass, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(dataBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    format: 'cakma-backup-enc-v1',
    alg: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    sha256,
    ciphertext: encrypted.toString('base64'),
    createdAt: new Date().toISOString(),
  };
}

export function decryptBackupPayload(envelope: EncryptedBackupEnvelope, passphrase: string): Buffer {
  if (!envelope || envelope.format !== 'cakma-backup-enc-v1' || envelope.alg !== 'aes-256-gcm') {
    throw new Error('Geçersiz şifreli yedek biçimi.');
  }
  const cleanPass = String(passphrase || '').trim();
  if (!cleanPass) {
    throw new Error('Şifre çözme parolası gereklidir.');
  }
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const key = deriveBackupKey(cleanPass, salt);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const actualSha = crypto.createHash('sha256').update(decrypted).digest('hex');
  if (actualSha !== envelope.sha256) {
    throw new Error('Yedek bütünlük doğrulaması (SHA-256) başarısız.');
  }
  return decrypted;
}

export function verifyEncryptedBackup(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): { valid: boolean; sha256?: string; byteLength?: number; error?: string } {
  try {
    const buf = decryptBackupPayload(envelope, passphrase);
    return {
      valid: true,
      sha256: envelope.sha256,
      byteLength: buf.byteLength,
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Yedek doğrulanamadı.',
    };
  }
}
