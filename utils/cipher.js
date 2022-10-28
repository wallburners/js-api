import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

function crypt(message, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, secret, iv);
  const encrypted = Buffer.concat(
    [iv, cipher.update(message, 'utf8'), cipher.final(), cipher.getAuthTag()],
  );
  return encrypted.toString('base64url');
}

function decrypt(encrypted, secret) {
  const buf = Buffer.from(encrypted, 'base64url');
  const iv = buf.slice(0, 12);
  const authTag = buf.slice(-16);
  const decipher = crypto.createDecipheriv(ALGORITHM, secret, iv);
  decipher.setAuthTag(authTag);
  const cipheredMsg = buf.slice(12, -16);
  const clearBuf = Buffer.concat([
    decipher.update(cipheredMsg),
    decipher.final(),
  ]);
  return clearBuf.toString('utf8');
}

export default { crypt, decrypt };
