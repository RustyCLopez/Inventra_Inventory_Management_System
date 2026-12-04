const crypto = require('node:crypto');
function encrypt(plaintext, keyHex) {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
  cipher.setAAD(Buffer.from('inventra:supplier-notes:v1'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('hex'),
    cipher.getAuthTag().toString('hex'),
    ciphertext.toString('hex'),
  ].join(':');
}
function decrypt(envelope, keyHex) {
  if (!envelope) return '';
  const [version, iv, tag, ciphertext, extra] = envelope.split(':');
  if (
    version !== 'v1' ||
    extra !== undefined ||
    !/^[a-f\d]{24}$/i.test(iv || '') ||
    !/^[a-f\d]{32}$/i.test(tag || '') ||
    !/^(?:[a-f\d]{2})+$/i.test(ciphertext || '')
  )
    throw new Error('Invalid encrypted notes.');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    Buffer.from(keyHex, 'hex'),
    Buffer.from(iv, 'hex')
  );
  decipher.setAAD(Buffer.from('inventra:supplier-notes:v1'));
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}
module.exports = { encrypt, decrypt };
