import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNoteVault,
  unlockNoteVault,
  encryptNote,
  decryptNote,
  validateNoteLock,
  validateNoteVault,
} from '../src/note-lock.js';
const password = 'a long unique test passphrase';

test('one master password unlocks multiple notes without storing passwords or extractable keys', async () => {
  const vault = await createNoteVault(password);
  const key = await unlockNoteVault(vault, password);
  const text = 'Private note: فارسی, 日本語, 🔒';
  const first = await encryptNote(text, vault, key);
  const second = await encryptNote('Another secret', vault, key);
  const restoredKey = await unlockNoteVault(vault, password);
  assert.equal(await decryptNote(first, restoredKey), text);
  assert.equal(await decryptNote(second, restoredKey), 'Another secret');
  assert.ok(!JSON.stringify(first).includes(password));
  assert.ok(!JSON.stringify(first).includes('Private note'));
  assert.equal(vault.iterations, 600000);
  await assert.rejects(crypto.subtle.exportKey('raw', key));
  await assert.rejects(unlockNoteVault(vault, 'wrong password'), /Incorrect master password/);
});

test('fresh note IVs and authentication reject ciphertext or vault tampering', async () => {
  const vault = await createNoteVault(password);
  const key = await unlockNoteVault(vault, password);
  const a = await encryptNote('same note', vault, key);
  const b = await encryptNote('same note', vault, key);
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
  await assert.rejects(decryptNote({ ...a, data: b.data }, key), /damaged/);
  await assert.rejects(decryptNote({ ...a, id: b.id }, key), /damaged/);
  await assert.rejects(unlockNoteVault({ ...vault, epoch: vault.epoch + 1 }, password), /damaged/);
  const other = await createNoteVault(password);
  const otherKey = await unlockNoteVault(other, password);
  await assert.rejects(decryptNote(a, otherKey), /different vault/);
});

test('malformed or expensive encrypted inputs are rejected before key derivation', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const sealed = await encryptNote('', vault, key);
  assert.equal(await decryptNote(sealed, key), '');
  for (const patch of [
    { version: 2 },
    { iterations: 999999999 },
    { salt: 'bad' },
    { iv: 'bad' },
    { data: '' },
    { kdf: 'SHA1' },
  ]) {
    assert.throws(() => validateNoteVault({ ...vault, ...patch }), /vault/);
  }
  assert.throws(() => validateNoteLock({ ...sealed, iv: 'bad' }), /locked note/);
  await assert.rejects(createNoteVault('short'), /12/);
  await assert.rejects(encryptNote('x'.repeat(1000001), vault, key), /1 MB/);
});
