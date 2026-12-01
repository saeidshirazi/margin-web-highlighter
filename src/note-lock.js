const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const ITERATIONS = 600000;
const MAX_BYTES = 1000000;
const uuid = (value) =>
  typeof value === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
const encode = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
};
const decode = (text) => {
  if (
    typeof text !== 'string' ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(text)
  )
    throw new Error('Invalid encrypted note');
  return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
};
export function validateNoteVault(value) {
  if (
    !value ||
    value.format !== 'margin-note-vault' ||
    value.version !== 1 ||
    value.kdf !== 'PBKDF2-SHA256' ||
    value.iterations !== ITERATIONS ||
    !uuid(value.id) ||
    !Number.isSafeInteger(value.epoch) ||
    value.epoch < 1 ||
    typeof value.data !== 'string' ||
    value.data.length !== 64 ||
    typeof value.salt !== 'string' ||
    value.salt.length !== 24 ||
    typeof value.iv !== 'string' ||
    value.iv.length !== 16 ||
    decode(value.salt).length !== 16 ||
    decode(value.iv).length !== 12 ||
    decode(value.data).length !== 48
  )
    throw new Error('Invalid or unsupported note vault');
  return {
    format: value.format,
    version: 1,
    id: value.id,
    epoch: value.epoch,
    kdf: value.kdf,
    iterations: ITERATIONS,
    salt: value.salt,
    iv: value.iv,
    data: value.data,
  };
}
export function validateNoteLock(value) {
  if (
    !value ||
    value.format !== 'margin-locked-note' ||
    ![1, 2].includes(value.version) ||
    !uuid(value.id) ||
    typeof value.data !== 'string' ||
    value.data.length > Math.ceil((MAX_BYTES + 16) / 3) * 4 ||
    typeof value.iv !== 'string' ||
    value.iv.length !== 16 ||
    decode(value.iv).length !== 12 ||
    decode(value.data).length < 16
  )
    throw new Error('Invalid or unsupported locked note');
  return {
    format: value.format,
    version: value.version,
    id: value.id,
    vault: validateNoteVault(value.vault),
    iv: value.iv,
    data: value.data,
  };
}
async function derive(password, salt) {
  const raw = encoder.encode(password);
  let material;
  try {
    material = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
  } finally {
    raw.fill(0);
  }
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
const wrapAlgorithm = (vault) => ({
  name: 'AES-GCM',
  iv: decode(vault.iv),
  additionalData: encoder.encode(`margin-note-vault:v1:${vault.id}:${vault.epoch}`),
  tagLength: 128,
});
const noteAlgorithm = (lock) => ({
  name: 'AES-GCM',
  iv: decode(lock.iv),
  additionalData: encoder.encode(`margin-locked-note:v${lock.version}:${lock.vault.id}:${lock.id}`),
  tagLength: 128,
});
const checkPassword = (password) => {
  if (typeof password !== 'string' || password.length < 12 || password.length > 1024)
    throw new Error('Use a password or passphrase between 12 and 1,024 characters.');
};
async function wrap(raw, password, id = crypto.randomUUID(), epoch = Date.now()) {
  checkPassword(password);
  const vault = {
    format: 'margin-note-vault',
    version: 1,
    id,
    epoch,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: encode(crypto.getRandomValues(new Uint8Array(16))),
    iv: encode(crypto.getRandomValues(new Uint8Array(12))),
  };
  vault.data = encode(
    new Uint8Array(
      await crypto.subtle.encrypt(
        wrapAlgorithm(vault),
        await derive(password, decode(vault.salt)),
        raw,
      ),
    ),
  );
  return vault;
}
async function unwrap(vault, password) {
  validateNoteVault(vault);
  if (typeof password !== 'string' || !password || password.length > 1024)
    throw new Error('Enter the master password.');
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt(
        wrapAlgorithm(vault),
        await derive(password, decode(vault.salt)),
        decode(vault.data),
      ),
    );
  } catch {
    throw new Error('Incorrect master password or damaged note vault.');
  }
}
export async function createNoteVault(password) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  try {
    return await wrap(raw, password);
  } finally {
    raw.fill(0);
  }
}
export async function unlockNoteVault(vault, password) {
  const raw = await unwrap(vault, password);
  try {
    return await crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
      'encrypt',
      'decrypt',
    ]);
  } finally {
    raw.fill(0);
  }
}
export async function encryptNote(text, vault, key, version = 1) {
  if (![1, 2].includes(version)) throw new Error('Unsupported locked-note version');
  if (typeof text !== 'string') throw new Error('Invalid note text');
  const plaintext = encoder.encode(text);
  if (plaintext.length > MAX_BYTES) throw new Error('Locked notes can contain up to 1 MB of text.');
  const lock = {
    format: 'margin-locked-note',
    version,
    id: crypto.randomUUID(),
    vault: validateNoteVault(vault),
    iv: encode(crypto.getRandomValues(new Uint8Array(12))),
  };
  try {
    lock.data = encode(
      new Uint8Array(await crypto.subtle.encrypt(noteAlgorithm(lock), key, plaintext)),
    );
  } finally {
    plaintext.fill(0);
  }
  return lock;
}
export async function decryptNote(envelope, key) {
  const lock = validateNoteLock(envelope);
  let plaintext;
  try {
    plaintext = new Uint8Array(
      await crypto.subtle.decrypt(noteAlgorithm(lock), key, decode(lock.data)),
    );
    return decoder.decode(plaintext);
  } catch {
    throw new Error('The locked note is damaged or belongs to a different vault.');
  } finally {
    plaintext?.fill(0);
  }
}
export function privateNoteFields(record) {
  if ('question' in record && 'answer' in record)
    return { question: record.question || '', answer: record.answer || '' };
  if (record.pageId && record.anchor)
    return {
      note: record.note || '',
      text: record.text || '',
      anchor: record.anchor,
      originalText: record.originalText || '',
      repairHistory: record.repairHistory || [],
    };
  return record.type === 'note'
    ? {
        note: record.note || '',
        text: record.text || '',
        article: record.article || '',
        summary: record.summary || '',
        transcript: record.transcript || [],
      }
    : { note: record.note || '' };
}
export function erasePrivateFields(record) {
  const next = { ...record, note: '' };
  delete next.noteProtectionRemoved;
  if ('question' in record && 'answer' in record) {
    next.question = '';
    next.answer = '';
  }
  if (record.pageId && record.anchor) {
    next.text = '';
    next.anchor = {};
    delete next.originalText;
    delete next.repairHistory;
  }
  if (record.type === 'note')
    Object.assign(next, { text: '', article: '', summary: '', transcript: [] });
  return next;
}

export function encryptNoteFields(fields, vault, key) {
  return encryptNote(JSON.stringify(fields), vault, key, fields.anchor ? 2 : 1);
}
